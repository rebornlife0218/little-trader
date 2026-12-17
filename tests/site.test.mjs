// 網站前端的自動測試(npm test)：每個頁面註冊得起來、網址不重複、權限清單和 index.html 一致、沒有外部腳本、沒有殘留的 #/ 舊網址
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { ACCESS, loadSite, routes, scriptList } from '../scripts/site-map.mjs';

const WEB = new URL('../web/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(d => d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)]);
const rel = f => relative(WEB, f).replace(/\\/g, '/');
const site = loadSite(WEB);
const { html, pub } = scriptList(WEB);

test('所有頁面程式都載入得起來(沒有語法錯誤、載入時不出錯)', () => {
  assert.deepEqual(site.errors, []);
  assert.ok(site.pages.length >= 15, `只註冊了 ${site.pages.length} 個頁面`);
});

test('每個頁面的區塊都存在，同一區塊裡的網址不重複', () => {
  const keys = new Set(site.sections.map(s => s.key));
  const seen = new Set();
  for (const p of site.pages) {
    assert.ok(keys.has(p.section), `${p.name}：未知區塊 ${p.section}`);
    assert.ok(p.key && /^[a-z0-9-]+$/.test(p.key), `${p.name}：網址 key 只能用小寫英數與 -(${p.key})`);
    const k = `${p.section}/${p.key}`;
    assert.ok(!seen.has(k), `網址重複：${k}`);
    seen.add(k);
  }
});

test('目錄頁(LT.catalog)的項目 key 不重複，每個可以點的項目都有 run()', () => {
  for (const p of site.pages.filter(x => x.catalog)) {
    const items = p.catalog.groups.flatMap(g => g.items);
    const keys = items.map(i => i.key);
    assert.equal(new Set(keys).size, keys.length, `${p.name} 的項目 key 重複：${keys}`);
    for (const it of items) if (!it.soon) assert.equal(typeof it.run, 'function', `${p.name} › ${it.name} 沒有 run()`);
  }
});

test('有網址的頁面不重複，也不會和網站的資料夾撞名', () => {
  const R = routes(site), paths = R.map(r => r.path);
  assert.equal(new Set(paths).size, paths.length, '網址重複');
  for (const r of R) {
    assert.ok(!['api', 'assets', 'content', 'data', 'modules'].includes(r.path.split('/')[0]), `撞名：${r.path}`);
    assert.ok(r.title && r.desc, `${r.path} 沒有標題或說明(分享預覽用)`);
  }
});

test('後台熱門主題的子項目(topics)都是名稱字串或 {name, items}', () => {
  const ok = t => typeof t === 'string' ? t.length > 0 : t && typeof t.name === 'string' && (t.items || []).every(ok);
  for (const p of site.pages) {
    for (const t of p.topics || []) assert.ok(ok(t), `${p.name} 的 topics 格式不對`);
    if (p.catalog) for (const it of p.catalog.groups.flatMap(g => g.items)) for (const t of it.topics || []) assert.ok(ok(t), `${it.name} 的 topics 格式不對`);
  }
});

test('權限清單(access.json)：會員、管理員程式都存在，而且不寫在 index.html', () => {
  for (const f of [...ACCESS.memberScripts, ...ACCESS.adminScripts]) {
    assert.ok(existsSync(join(WEB, f)), `access.json 列的檔案不存在：${f}`);
    assert.ok(!pub.includes(f), `會員程式不能寫在 index.html：${f}`);
  }
  const sectionKeys = site.sections.map(s => s.key);
  for (const s of ACCESS.memberSections) assert.ok(sectionKeys.includes(s), `memberSections 有未知區塊：${s}`);
});

test('研究與策略：需要登入的資料集一律用 LT.loadReport 載入(訪客拿精簡版)，每個都有精簡版規則；研究、策略的目錄頁標 report', async () => {
  const { BRIEFS } = await import('../scripts/briefs.mjs');
  for (const d of ACCESS.memberDatasets) assert.equal(typeof BRIEFS[d], 'function', `${d} 沒有精簡版規則(scripts/briefs.mjs 的 BRIEFS)`);
  for (const f of walk(join(WEB, 'modules')).filter(f => f.endsWith('.js'))) {
    const s = readFileSync(f, 'utf8');
    for (const m of s.matchAll(/LT\.loadJSON\(\s*'(\w+)'/g))
      assert.ok(!ACCESS.memberDatasets.includes(m[1]), `${rel(f)} 用 LT.loadJSON 載入需要登入的 ${m[1]}，訪客會拿不到；改用 LT.loadReport`);
  }
  const cat = (sec, key) => site.pages.find(p => p.section === sec && p.key === key);
  for (const [sec, key] of [['stock', 'tw-strategy'], ['stock', 'tw-research'], ['stock', 'us-strategy'], ['etf', 'research']])
    assert.equal(cat(sec, key).catalog.report, true, `${sec}/${key} 是研究或策略，LT.catalog 要設 report: true`);
  const tw = cat('stock', 'tw-strategy').catalog.groups.flatMap(g => g.items);
  for (const k of ['disp-kbar', 'disp']) assert.equal(tw.find(i => i.key === k).report, true, `台股策略 › 處置股 › ${k} 要設 report: true`);
  assert.equal(tw.find(i => i.key === 'disp-intro').report, false, '處置股介紹不是研究，report: false');
  for (const k of ['disposition', 'daytrade-overnight']) assert.ok(cat('stock', k).hidden && cat('stock', k).redirect, `舊網址 stock/${k} 要保留轉址`);
});

test('精簡版的先講結論：只取報告開頭的 > 引言', async () => {
  const { heroOf, BRIEFS } = await import('../scripts/briefs.mjs');
  assert.equal(heroOf('\n> **先講結論**：甲\n> 乙\n\n## 一、研究目的\n內容'), '> **先講結論**：甲\n> 乙');
  assert.equal(heroOf('## 標題\n> 不是開頭'), '');
  const b = BRIEFS.tw_gap('gap.json', { asof: 'x', start: 'y', n: 1, bins: [], all: { n: [1], ov: [2], intra: [3] }, nl: { n: [1], ov: [2], intra: [3] }, fill: {}, vol: {}, report: '> **先講結論**：丙\n\n## 一、研究目的\n機密' });
  assert.equal(b.hero, '> **先講結論**：丙');
  assert.ok(!('report' in b) && !('fill' in b) && !('intra' in b.all), '精簡版不能有完整報告的欄位');
  const ms = BRIEFS.tw_msci('msci.json', { asof: 'x', start: 'y', wins: ['a'], n: { 納入: 1 }, stat: { 納入: { avg: [1], med: [2], win: [0.5], t: [3] } }, vol: {}, pathA: {}, pathE: {}, volE: {}, period: {}, report: '> **先講結論**：辛\n\n## 一、研究目的\n機密' });
  assert.equal(ms.hero, '> **先講結論**：辛');
  assert.deepEqual(Object.keys(ms).sort(), ['asof', 'hero', 'n', 'start', 'stat', 'wins'], 'MSCI 指數調整：精簡版只有 8 個期間的平均超額');
  assert.deepEqual(Object.keys(ms.stat.納入).sort(), ['avg', 'win']);
  const dp = BRIEFS.tw_dip('dip.json', { asof: 'x', d: [], b0050: [1], b0050dip: [1], signals: [], current: 'y', live_asof: 'z', dec: {}, top: {}, ctl: {}, report: '> **先講結論**：庚\n\n## 一、研究目的\n機密',
    strats: [{ key: 'fim_60', name: 'a', h: 60, nav: [1], ts: {}, sig: [], sig_live: ['y'], trades: [['2330', '台積電']], upcoming: [['2330', '台積電']], live: [['2330', '台積電']] }, { key: 'fi_20', nav: [1] }] });
  assert.equal(dp.hero, '> **先講結論**：庚');
  assert.deepEqual(Object.keys(dp).sort(), ['asof', 'b0050', 'b0050dip', 'd', 'hero', 'strats'], '大跌後抄底選股：精簡版只有主策略與 0050');
  assert.deepEqual(Object.keys(dp.strats[0]).sort(), ['h', 'key', 'name', 'nav', 'sig', 'ts'], '大跌後抄底選股：交易明細與即將進場的股票要登入');
  const n = BRIEFS.index_research('nsf.json', { asof: 'x', x: [0], paths: [], events: [{ b240: -0.2 }], report: '> **先講結論**：丁\n\n## 一、研究目的\n機密' });
  assert.equal(n.hero, '> **先講結論**：丁');
  assert.ok(!('report' in n) && !('events' in n), '國安基金進場：精簡版只有走勢圖');
  const mg = BRIEFS.index_research('margin.json', { asof: 'x', key: {}, last: 'y', d: [], c: [], z: [], sig: [], path: {}, report: '> **先講結論**：戊\n\n## 一、研究目的\n機密' });
  assert.equal(mg.hero, '> **先講結論**：戊');
  assert.deepEqual(Object.keys(mg).sort(), ['asof', 'hero', 'key', 'last'], '大跌反彈和融資：精簡版只有重點圖與最近一次訊號日');
  // 近期明細要登入：精簡版不能有股票代號、名稱、日期與選股
  const t = BRIEFS.tw_strategy('rev20.json', { d: [], nav: {}, trades: [['2330', '台積電', '2026-01-02', '2026-01-10', 0.1, 'time', 5, 0, 0, 8]], recent: [{ d: 'x', p: [['2330']] }], cols: [], skipped: [] });
  assert.deepEqual(t.trades[0].slice(0, 4), ['', '', '', '2026']);
  assert.ok(!('recent' in t) && !('cols' in t) && !('skipped' in t));
  assert.ok(!('picks' in BRIEFS.tw_strategy('backtest.json', { d: [], picks: { lv10p: [['2330']] } })));
  assert.ok(!('picks' in BRIEFS.sp500('backtest.json', { d: [], nav: {}, q: [{ q: '2026Q1', picks: { s1: [['AAPL']] } }] }).q[0]));
  const enc = { enc: { iter: 1, salt: 'a', iv: 'b', ct: 'c' } };
  assert.deepEqual(BRIEFS.tw_research('disp.json', enc), enc, '舊格式(整份加密)：精簡版就是整份加密檔');
  const m = BRIEFS.tw_strategy('margin.json', { locked: true, d: [], nav: {}, trades: [], full_enc: enc.enc });
  assert.ok(m.locked && !('full_enc' in m), '不公開的策略：精簡版不能有加密的完整資料');
  const d = BRIEFS.tw_research('disp.json', { d: [], asof: 'x', b0050: [], hero: '> 結論', cols: ['c'], upcoming: [['2330']], strat: { nav: [], ts: {}, trades: [['2330']] }, full_enc: enc.enc });
  assert.equal(d.hero, '> 結論');
  assert.ok(!('full_enc' in d) && !('upcoming' in d) && !('trades' in d.strat), '上鎖的研究：精簡版不能有加密的完整報告與近期明細');
});

test('訪客載入的程式(index.html)只註冊訪客能看的區塊', () => {
  const pubSite = loadSite(WEB, { only: 'public' });
  assert.deepEqual(pubSite.errors, []);
  for (const p of pubSite.pages) assert.ok(!ACCESS.memberSections.includes(p.section), `${p.name}(${p.section})在會員區塊，程式要放到 access.json 的 memberScripts`);
});

test('每個頁面程式都有被載入(寫在 index.html 或 access.json)', () => {
  const loaded = new Set(site.files);
  for (const f of walk(join(WEB, 'modules')).map(rel).filter(f => f.endsWith('.js'))) assert.ok(loaded.has(f), `沒有被載入的程式：${f}`);
});

test('index.html：<script> 都加 defer、只載入本站的檔案', () => {
  for (const m of html.matchAll(/<script\b([^>]*)>/g)) {
    const attrs = m[1];
    if (!/\bsrc=/.test(attrs)) continue;
    assert.match(attrs, /\bdefer\b/, `沒有 defer：${m[0]}`);
    assert.doesNotMatch(attrs, /src="(https?:)?\/\//, `外部腳本：${m[0]}`);
  }
  assert.match(html, /<base href="\/">/, 'index.html 要有 <base href="/">(部署時改寫成備援站的子目錄)');
});

test('app.js 裡沒有同名的函式或變數遮蔽 LT 的公開函式(例如搜尋框裡另宣告 go，會讓換頁失效)', () => {
  const s = readFileSync(join(WEB, 'assets/js/app.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');   // 去掉註解
  const exported = s.match(/return \{ get auth\(\)[^\n]*\};/)[0].match(/\b[a-zA-Z_]\w*\b/g);
  for (const name of new Set(exported)) {
    const decl = s.match(new RegExp(`(?:\\b(?:const|let|var|function)\\s+${name}\\b)|(?:[,(]\\s*${name}\\s*(?:=[^=>]|[,)]\\s*=>))`, 'g')) || [];
    assert.ok(decl.length <= 1, `app.js 宣告了 ${decl.length} 次 ${name}：${decl.join(' / ')}`);
  }
});

test('文字對比：次要文字、強調色在暗色與淺色主題都 ≥ 4.5:1', () => {
  const css = readFileSync(join(WEB, 'assets/css/components.css'), 'utf8');
  const block = sel => { const i = css.indexOf(sel + '{'); return css.slice(i, css.indexOf('}', i)); };
  const tok = (b, name) => (b.match(new RegExp(`--${name}:(#[0-9A-Fa-f]{6})`)) || [])[1];
  const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(x => x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  for (const [theme, b] of [['暗色', block('  :root')], ['淺色', block('  :root[data-theme="light"]')]]) {
    for (const fg of ['mute', 'dim', 'text', 'amber']) for (const bg of ['bg', 'panel']) {
      const r = ratio(tok(b, fg), tok(b, bg));
      assert.ok(r >= 4.5, `${theme} --${fg} 對 --${bg} 只有 ${r.toFixed(2)}:1`);
    }
  }
});

test('網頁程式沒有 CDN 或外部腳本', () => {
  for (const f of walk(WEB).filter(f => /\.(js|html)$/.test(f) && !f.includes('vendor'))) {
    const s = readFileSync(f, 'utf8');
    assert.doesNotMatch(s, /<script[^>]+src=["'`]https?:/i, `${rel(f)} 載入外部腳本`);
    assert.doesNotMatch(s, /\b(cdn\.jsdelivr|cdnjs|unpkg)\./, `${rel(f)} 用到 CDN`);
  }
});

test('站內連結用一般網址，不再用 #/ 舊網址', () => {
  for (const f of walk(WEB).filter(f => /\.(js|html|md)$/.test(f) && !f.includes('vendor'))) {
    const s = readFileSync(f, 'utf8');
    assert.doesNotMatch(s, /href=["'`]#\/|\]\(#\/|location\.hash\s*=/, `${rel(f)} 還有 #/ 舊網址`);
  }
});

test('新策略、研究上線：events.py 的每個台股事件型策略都列在策略頁(後台熱門主題依目錄頁自動列出)；IG 圖卡的網址都對得到頁面', async () => {
  const items = sec => new Map(site.pages.filter(p => p.catalog && p.section === sec).flatMap(p => p.catalog.groups.flatMap(g => g.items.map(it => [`${p.section}/${p.key}/${it.key}`, it]))));
  const all = new Map([...items('stock'), ...items('etf'), ...items('index'), ...items('stats'), ...items('option'), ...items('other')]);
  const py = readFileSync(new URL('../pipeline/tw_strategy/events.py', import.meta.url), 'utf8');
  const keys = [...py.slice(py.indexOf('STRATEGIES = [')).matchAll(/\{'key': '(\w+)', 'side'/g)].map(m => m[1]);
  assert.ok(keys.length >= 2, 'events.py 找不到策略');
  for (const k of keys) assert.ok(all.has(`stock/tw-strategy/${k}`), `策略 ${k} 沒有列在台股策略頁(web/modules/stock/tw-strategy.js 的 SIDES)`);
  const { TOPICS } = await import('../scripts/share/ig-topics.mjs');
  for (const t of TOPICS) assert.ok(all.has(t.path), `IG 圖卡 ${t.key} 的網址 ${t.path} 沒有對應的頁面`);
});

test('研究報告 md 的圖寫成 <報告>/檔名.png，每份有圖的報告都列在 scripts/md-figs.py 的 REPORTS、網址對得到頁面', () => {
  const ROOT = join(WEB, '..');
  const py = readFileSync(join(ROOT, 'scripts/md-figs.py'), 'utf8');
  const reports = new Map([...py.matchAll(/^\s*'(pipeline\/[^']+\.md)': '([^']+)',/gm)].map(m => [m[1], m[2]]));
  assert.ok(reports.size >= 10, `md-figs.py 的 REPORTS 只讀到 ${reports.size} 筆`);
  const pages = new Set(site.pages.filter(p => p.catalog).flatMap(p => p.catalog.groups.flatMap(g => g.items.map(it => `${p.section}/${p.key}/${it.key}`))));
  for (const [md, url] of reports) {
    assert.ok(existsSync(join(ROOT, md)), `md-figs.py 的 ${md} 不存在`);
    assert.ok(pages.has(url), `md-figs.py 的 ${md} 網址 ${url} 沒有對應的頁面`);
  }
  const mds = readdirSync(join(ROOT, 'pipeline'), { withFileTypes: true }).filter(d => d.isDirectory() && existsSync(join(ROOT, 'pipeline', d.name, 'reports')))
    .flatMap(d => readdirSync(join(ROOT, 'pipeline', d.name, 'reports')).filter(f => f.endsWith('.md')).map(f => `pipeline/${d.name}/reports/${f}`));
  for (const md of mds) {
    const stem = md.split('/').pop().replace(/\.md$/, '');
    const figs = [...readFileSync(join(ROOT, md), 'utf8').matchAll(/^!\[[^\]]*\]\(([^()\s]+\.png)\)[ \t]*$/gm)].map(m => m[1]);
    if (!figs.length) continue;
    assert.ok(reports.has(md), `${md} 有圖，要加到 scripts/md-figs.py 的 REPORTS`);
    for (const f of figs) assert.match(f, new RegExp(`^${stem}/[^/]+\\.png$`), `${md}：圖片路徑要寫成 ${stem}/檔名.png(${f})`);
  }
});

test('近期話題全部完整公開：資料集不列進 memberDatasets、不用 LT.loadReport／LT.reportLock、目錄項目不設 report', () => {
  for (const d of ['topics', 'topics_static']) assert.ok(!ACCESS.memberDatasets.includes(d), `近期話題全部公開，${d} 不能列進 memberDatasets`);
  const s = readFileSync(join(WEB, 'modules', 'other', 'topics.js'), 'utf8');
  assert.ok(!/LT\.loadReport|LT\.reportLock/.test(s), 'other/topics.js 不能用 LT.loadReport／LT.reportLock(近期話題全部公開，用 LT.loadJSON)');
  for (const m of s.matchAll(/LT\.loadJSON\(\s*'(\w+)'/g)) assert.ok(!ACCESS.memberDatasets.includes(m[1]), `近期話題用到的 ${m[1]} 不能需要登入`);
  const cat = site.pages.find(p => p.section === 'other' && p.key === 'topics').catalog;
  assert.ok(!cat.report, '近期話題的目錄頁不設 report');
  for (const it of cat.groups.flatMap(g => g.items)) assert.ok(!it.report, `近期話題 ${it.key} 不設 report(全部公開)`);
});

test('ETF研究 › ETF換股整組完整公開：項目 report: false、報告在 web/content/etf/、不用登入提示；其他分組維持要登入', () => {
  const groups = site.pages.find(p => p.section === 'etf' && p.key === 'research').catalog.groups;
  const g = groups.find(x => x.name === 'ETF換股');
  assert.ok(g && g.items.length >= 1, '找不到 ETF換股 分組');
  for (const it of g.items) {
    assert.equal(it.report, false, `${it.key} 要設 report: false(全部公開)`);
    const f = join(WEB, 'content', 'etf', `${it.key}.md`);
    assert.ok(existsSync(f), `缺少 web/content/etf/${it.key}.md`);
    const md = readFileSync(f, 'utf8');
    assert.match(md, /^# .+(\r?\n)+> \*\*先講結論\*\*/, `${it.key}：第一行是標題，接著是先講結論`);
    assert.ok(!/\bCM\b/.test(md), `${it.key}：報告不寫內部資料來源`);
    for (const t of ['納入股票', '剔除股票']) assert.match(md, new RegExp(`^### \\d+\\. ${t}`, 'm'), `${it.key}：換股金額圖要用「${t}」表格`);
  }
  for (const it of groups.filter(x => x !== g).flatMap(x => x.items)) assert.equal(it.report, true, `${it.key} 的完整報告要登入`);
  const js = readFileSync(join(WEB, 'modules', 'etf', 'research.js'), 'utf8');
  const fn = js.slice(js.indexOf('async function rebalance('), js.indexOf('// 單一研究：'));
  assert.ok(fn.length > 200 && !/reportLock|loadReport|isMember/.test(fn), 'ETF換股的畫面不能要求登入');
});

test('近期話題的白話文章(article: true)：web/content/topics/<話題>.md 存在、引用的圖片都在，文章不寫資料來源', () => {
  const ROOT = join(WEB, '..');
  const topics = site.pages.find(p => p.section === 'other' && p.key === 'topics').catalog.groups.flatMap(g => g.items).filter(it => it.article);
  assert.ok(topics.length >= 1, '找不到白話文章');
  for (const it of topics) {
    const f = join(WEB, 'content', 'topics', `${it.key}.md`);
    assert.ok(existsSync(f), `${it.key}：缺少 web/content/topics/${it.key}.md`);
    const md = readFileSync(f, 'utf8');
    assert.ok(!it.report, `${it.key}：白話文章整篇公開，不設 report`);
    assert.match(md, /^# .+\r?\n+> \*\*/, `${it.key}：第一行是標題，接著是開頭的 > 引言(放到頁面最上方)`);
    for (const w of ['證交所', '櫃買中心', '期交所', 'TWSE', 'TPEx', 'http://', 'https://', '撰寫參考'])
      assert.ok(!md.includes(w), `${it.key}：文章不寫資料來源(${w})`);
    for (const m of md.matchAll(/!\[[^\]]*\]\(([^()\s]+)\)/g)) assert.ok(existsSync(join(WEB, m[1])), `${it.key}：圖片 ${m[1]} 不存在`);
  }
});
