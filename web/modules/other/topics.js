/* ==========================================================================
   其他 › 近期話題(目錄頁 LT.catalog，網址 other/topics/<話題>)：跟上時事的金融知識，每個話題一份研究報告
   · 清單依發布時間排序(新的在前)：新增話題時在 TOPICS 加一筆，date 寫上架日期(YYYY-MM-DD)，卡片右側顯示發布日期
   · 國安基金第 10 次護盤買了什麼(other/topics/nsf10，上半部是決議後累計淨買前 10 大)：資料集 topics 的 nsf10.json(pipeline/topics/update.py)，
     八大行庫總公司每天的淨買(臺銀證券總公司／其他七家總公司)、決議後累計淨買前 10 大與報告 Markdown；不是回測，沒有淨值；2026 年底前每天更新
   · 2026/11 台股暴跌，到底誰在賣？(other/topics/whosold，上半部是三週各買賣方的推估實際買賣超)：資料集 topics_static 的 whosold.json
     (pipeline/topics_static/update.py，repo 裡已算好的資料與報告，不每天更新)；報告裡的圖依 JSON 重畫(WHOSOLD_FIGS)
   上半部(精簡版)公開，下半部(完整報告)要登入(LT.loadReport)
   ========================================================================== */
window.LTTopics = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const TW = 'var(--sec)', OTHER = 'var(--mute)';
  const md2 = d => { const [, m, dd] = d.split('-'); return `${+m}/${+dd}`; };
  const yi = v => (v > 0 ? '+' : '') + v.toFixed(1) + ' 億';

  // 報告(Markdown)：同 margin.js，圖片 ![說明](nsf10/xxx.png) 換成依 JSON 畫的圖
  function md(src) {
    const box = document.createElement('div');
    src = src.replace(/^!\[([^\]]*)\]\(([^()\s]+\.png)\)[ \t]*$/gm, (_, cap, f) => `
<figure class="md-fig"><div data-fig="${esc(f)}"></div><figcaption>${esc(cap)}</figcaption></figure>
`);
    box.innerHTML = marked.parse(src);
    LT.mdTables(box);
    const retag = (s, tagName, c) => box.querySelectorAll(s).forEach(h => { const e = document.createElement(tagName); e.className = c; e.innerHTML = h.innerHTML; h.replaceWith(e); });
    retag('h3', 'h4', 'md-h3');
    retag('h2', 'h3', 'md-h2');
    return box.innerHTML;
  }

  // 每日淨買：臺銀證券總公司 vs 其他七家總公司(並排長條)
  function daily(div, B, legend) {
    const ss = [{ name: '臺銀證券總公司', y: B.tw, color: TW }, { name: '其他七家總公司', y: B.other, color: OTHER }];
    const i0 = B.d.indexOf(B.ev0);
    LTChart.bars(div, { x: B.d, xFmt: md2, height: 280, label: '八大行庫總公司每日淨買金額', title: '八大行庫總公司每日淨買金額(億元)',
      yMax: Math.max(...B.tw, ...B.other) * 1.15, yFmt: v => Math.round(v).toLocaleString(), series: ss, refY: [{ y: 0 }],
      tipFmt: (sr, v) => yi(v) });
    const html = LTChart.legend(ss) + (i0 >= 0 ? `<p class="note">${md2(B.ev0)} 是國安基金決議後的第一個交易日。</p>` : '');
    if (legend) legend.innerHTML = html; else div.insertAdjacentHTML('afterend', html);
  }

  // 決議後累計淨買前 10 大(八大行庫所有分點合計)
  function top(div, B) {
    const T = B.top;
    LTChart.bars(div, { x: T.name, xAll: true, xFmt: v => v.replace(/^\S+ /, ''), height: 280,
      label: `八大行庫 ${md2(T.from)}～${md2(T.to)} 累計淨買前 10 大`, title: '累計淨買(億元)',
      yMax: Math.max(...T.v) * 1.15, yFmt: v => Math.round(v).toLocaleString(), series: [{ name: '累計淨買', y: T.v, color: TW }], tipFmt: (sr, v) => yi(v) });
  }

  async function nsf10(el, ctx) {
    el.innerHTML = `<div class="panel"><div class="page-loading"><span class="spinner"></span>載入中…</div></div>`;
    let B, full;
    try {
      ({ data: B, full } = await LT.loadReport('topics', 'nsf10.json'));
    } catch (e) {
      if (ctx.alive()) el.innerHTML = `<div class="panel"><p class="mute">研究資料尚未產生：${esc(e.message)}</p></div>`;
      return;
    }
    if (!ctx.alive()) return;
    el.innerHTML = `
      ${LT.brief({ hero: full ? '' : (B.hero ? md(B.hero) : ''), chart: 'nsf10Brief', updated: 'topics', items: [
        ['研究問題', '國安基金決議進場後，哪一天開始真正買進？買了哪些股票、大約多少錢？'],
        ['怎麼看', '國安基金透過八大行庫下單。比較八大行庫每個分點決議前後的買進，找出突然放大的分點與股票。'],
        ['怎麼比較', '和大跌前的平常日子比較；買進的股票算到最新收盤的帳面損益，並和同一天、同金額改買 0050 比較。'],
        ['期間', `2026/8 到 ${B.asof.replaceAll('-', '/')}。`]] })}
      ${full ? `<div class="panel"><h3>研究報告</h3><div class="doc">${md(B.report)}</div></div>` : LT.reportLock()}`;
    top(el.querySelector('#nsf10Brief'), B);
    el.querySelector('#nsf10BriefLegend').innerHTML = `<p class="note">決議後八大行庫累計買最多的是${B.top.name.slice(0, 4).map(v => v.replace(/^\S+ /, '')).join('、')}。${esc(B.note || '')}</p>`;
    if (!full) return;   // 訪客：只有上半部
    el.querySelectorAll('.md-fig [data-fig]').forEach(div => {
      const f = div.dataset.fig.split('/').pop();   // 只看檔名(報告寫成 <報告>/xxx.png，同其他研究)
      if (f === '每日淨買.png') daily(div, B, null);
      else if (f === '事件期前10大.png') top(div, B);
      else div.parentElement.remove();
    });
  }

  /* ---------- 2026/11 台股暴跌，到底誰在賣？(other/topics/whosold) ----------
     資料集 topics_static 的 whosold.json(pipeline/topics_static/update.py，repo 裡已算好的資料，不每天更新)：
       weeks(三週的名稱、起訖、指數漲跌%)、who(各買賣方三週推估的實際買賣超，lo～hi 億元)、
       daily(11/5～11/27 每天：加權指數、融資餘額、外資、投信、融資增減、國安基金、跌停／鎖死／漲停家數、ETF 申購贖回、自營商避險)、
       fut(9/1 起外資台指期淨未平倉，萬口，與加權指數)、report(報告 Markdown) */
  const yi0 = v => (v > 0 ? '+' : '') + Math.round(v).toLocaleString() + ' 億';
  const ser = (name, y, color) => ({ name, y, color });
  // 日期當類別(只畫交易日，不留週末空白)：x 用序號，刻度顯示月/日
  const byDay = ds => ({ x: ds.map((_, i) => i), xFmt: i => md2(ds[Math.round(i)] || ds[0]), xType: 'num' });
  const withLegend = (div, ss, note) => div.insertAdjacentHTML('afterend', LTChart.legend(ss) + (note ? `<p class="note">${note}</p>` : ''));

  // 三週誰在賣、誰在買：每週一組，每個買賣方一根(有範圍的畫中間值，提示框顯示範圍)
  function whoChart(div, B) {
    const ss = B.who.map(w => ({ name: w.name, color: w.color, lo: w.lo, hi: w.hi, y: w.lo.map((v, i) => (v + w.hi[i]) / 2) }));
    LTChart.bars(div, { x: B.weeks.map(w => `${w.name} ${w.ret > 0 ? '+' : ''}${w.ret.toFixed(1)}%`), xFmt: v => v, xAll: true, height: 300,
      label: '國安基金進場後的三週，誰在賣、誰在買', title: '推估的實際買賣超(億元)', series: ss, refY: [{ y: 0 }],
      yFmt: v => Math.round(v).toLocaleString(),
      tipFmt: (s, v, i) => s.lo[i] === s.hi[i] ? yi0(v) : `${yi0(s.lo[i])}～${yi0(s.hi[i])}` });
    return ss;
  }
  const WHO_NOTE = '每一組是一週，每根長條是一個買賣方，往上是買、往下是賣(有範圍的取中間值，滑過去可以看到範圍)。外資三週都往下，而且一週比一週長；第二週往下的還多了融資戶和投信，所以大跌；第三週往下的幾乎只剩外資，買 ETF 的人和國安基金接得住，所以反彈。';

  // 報告裡的其他圖：依檔名對應
  const WHOSOLD_FIGS = {
    '1_指數與融資.png': (div, B) => {
      const D = B.daily;
      LTChart.line(div, { ...byDay(D.d), height: 240, label: '加權指數與上市櫃融資餘額', yLabel: '加權指數',
        series: [ser('加權指數', D.idx, 'var(--text)')], yFmt: v => Math.round(v).toLocaleString(),
        refX: [{ x: D.d.indexOf('2026-11-06'), label: '國安基金決議' }, { x: D.d.indexOf('2026-11-16'), label: '第二週' }, { x: D.d.indexOf('2026-11-23'), label: '第三週' }],
        tipFmt: (s, v) => Math.round(v).toLocaleString(),
        lower: { height: 110, label: '上市櫃融資餘額(億元)', series: [ser('融資餘額', D.mbal, 'var(--ma120)')], yFmt: v => Math.round(v).toLocaleString(),
          tipFmt: (s, v) => Math.round(v).toLocaleString() + ' 億' } });
    },
    '2_每日買賣.png': (div, B) => {
      const D = B.daily, k = D.d.indexOf('2026-11-09'), cut = a => a.slice(k);
      const ss = [ser('外資(股票＋ETF)', cut(D.f), 'var(--blue)'), ser('投信', cut(D.t), 'var(--ma240)'),
        ser('融資增減', cut(D.m), 'var(--ma120)'), ser('國安基金(推估)', cut(D.nsf), 'var(--amber)')];
      LTChart.bars(div, { x: cut(D.d), xFmt: md2, xAll: true, height: 280, label: '每天誰在買、誰在賣', title: '億元(上市＋上櫃)',
        series: ss, refY: [{ y: 0 }], yFmt: v => Math.round(v).toLocaleString(), tipFmt: (s, v) => yi(v) });
      withLegend(div, ss, '國安基金 11/27 還沒有資料。');
    },
    '6_外資期貨.png': (div, B) => {
      const F = B.fut;
      LTChart.line(div, { ...byDay(F.d), height: 220, label: '外資台指期淨未平倉與加權指數', title: '外資台指期淨未平倉(萬口，換算大台)',
        series: [ser('外資淨未平倉', F.oi, 'var(--blue)')], yFmt: v => v.toFixed(1), tipFmt: (s, v) => v.toFixed(2) + ' 萬口',
        refX: [{ x: F.d.indexOf('2026-11-09'), label: '國安基金決議後' }],
        lower: { height: 110, label: '加權指數', series: [ser('加權指數', F.idx, 'var(--text)')], yFmt: v => Math.round(v).toLocaleString(),
          tipFmt: (s, v) => Math.round(v).toLocaleString() } });
    },
    '5_跌停家數.png': (div, B) => {
      const D = B.daily, k = D.d.indexOf('2026-11-09'), cut = a => a.slice(k);
      const ss = [ser('跌停', cut(D.lim), 'var(--down)'), ser('跌停且收盤鎖死(沒有買單)', cut(D.lock), 'var(--dim)'), ser('漲停', cut(D.up), 'var(--up)')];
      LTChart.bars(div, { x: cut(D.d), xFmt: md2, xAll: true, height: 260, label: '上市普通股跌停與漲停家數', title: '檔數',
        series: ss, yFmt: v => Math.round(v), tipFmt: (s, v) => v + ' 檔' });
      withLegend(div, ss);
    },
    '4_ETF申購贖回.png': (div, B) => {
      const D = B.daily;
      const ss = [ser('申購', D.cre, 'var(--sec-etf)'), ser('贖回', D.red, 'var(--ma120)'), ser('台指、台灣50 正2反1淨申購(乘上倍數)', D.lev, 'var(--amber)')];
      LTChart.bars(div, { x: D.d, xFmt: md2, xAll: true, height: 260, label: '國內股票型 ETF 的申購與贖回', title: '億元',
        series: ss, refY: [{ y: 0 }], yFmt: v => Math.round(v).toLocaleString(), tipFmt: (s, v) => yi(v) });
      withLegend(div, ss, '11/27 有 3 檔 ETF 還沒有資料。');
    },
    '7_自營商避險.png': (div, B) => {
      const D = B.daily;
      const ss = [ser('在市場上賣出的 ETF(含正2反1)', D.h_etf, 'var(--sec-etf)'), ser('買進的上市股票', D.h_stk, 'var(--ma20)')];
      LTChart.bars(div, { x: D.d, xFmt: md2, xAll: true, height: 260, label: '自營商(避險)每天的買賣', title: '億元',
        series: ss, refY: [{ y: 0 }], yFmt: v => Math.round(v).toLocaleString(), tipFmt: (s, v) => yi(v) });
      withLegend(div, ss, '11/20 以前賣出的 ETF 越多，買進的股票也越多；第三週賣出很多 ETF，卻幾乎不買股票。');
    },
  };

  async function whosold(el, ctx) {
    el.innerHTML = `<div class="panel"><div class="page-loading"><span class="spinner"></span>載入中…</div></div>`;
    let B, full;
    try {
      ({ data: B, full } = await LT.loadReport('topics_static', 'whosold.json'));
    } catch (e) {
      if (ctx.alive()) el.innerHTML = `<div class="panel"><p class="mute">研究資料尚未產生：${esc(e.message)}</p></div>`;
      return;
    }
    if (!ctx.alive()) return;
    el.innerHTML = `
      ${LT.brief({ hero: full ? '' : (B.hero ? md(B.hero) : ''), chart: 'whosoldBrief', items: [
        ['研究問題', '國安基金決議進場後三週，台股先漲、再大跌、又反彈。到底是誰在賣、誰在買？為什麼外資越賣越少，股價卻越跌越兇？'],
        ['怎麼看', '把外資、投信、自營商、融資、放空、ETF 申購贖回和國安基金的買賣放在一起比；投信和自營商扣掉替 ETF 買股票、ETF 造市商轉手的部分，看每一方真正買賣了多少。'],
        ['怎麼比較', '比較三週的買賣方結構：除了外資，還有誰在賣、誰在接。'],
        ['期間', '2026/11/9～11/27，上市＋上櫃。']] })}
      ${full ? `<div class="panel"><h3>研究報告</h3><div class="doc">${md(B.report)}</div></div>` : LT.reportLock()}`;
    const ss = whoChart(el.querySelector('#whosoldBrief'), B);
    el.querySelector('#whosoldBriefLegend').innerHTML = LTChart.legend(ss) + `<p class="note">${WHO_NOTE}</p>`;
    if (!full) return;   // 訪客：只有上半部
    el.querySelectorAll('.md-fig [data-fig]').forEach(div => {
      const f = div.dataset.fig.split('/').pop();   // 只看檔名(報告寫成 <報告>/xxx.png)
      if (f === '9_誰在賣.png') withLegend(div, whoChart(div, B));
      else if (WHOSOLD_FIGS[f]) WHOSOLD_FIGS[f](div, B);
      else div.parentElement.remove();
    });
  }

  // 近期話題：依發布時間排序(新的在前)，date 是上架日期
  const TOPICS = [
    { key: 'whosold', name: '2026/11 台股暴跌，到底誰在賣？', report: true, date: '2026-11-29',
      desc: '國安基金進場後三週，台股先漲、再大跌、又反彈：拆開外資、投信、融資、放空、ETF 和國安基金，看每週是誰在賣、誰在接',
      summary: '外資三週都在賣，漲跌取決於外資以外的人：大跌那週融資斷頭和投信一起賣，反彈那週只剩外資在賣，買 ETF 的人和國安基金接得住。',
      run: (el, ctx) => whosold(el, ctx) },
    { key: 'nsf10', name: '國安基金第 10 次護盤買了什麼', report: true, date: '2026-11-19',
      desc: '從八大行庫的分點進出，推估國安基金哪天開始買、買了哪些股票、買了多少',
      summary: '決議後沒有馬上買，等台股再跌才大量進場，集中在臺銀證券總公司，幾乎只買台積電、聯發科等少數權值股。',
      run: (el, ctx) => nsf10(el, ctx) },
  ];
  LT.catalog({
    section: 'other', key: 'topics', name: '近期話題', desc: '跟上時事的金融知識：市場近期討論的話題，用資料看實際發生了什麼(新的在前)',
    groups: [{ name: '', items: [...TOPICS].sort((a, b) => b.date.localeCompare(a.date))
      .map(x => ({ ...x, tags: `${x.date.replaceAll('-', '/')} 發布` })) }],
  });
  return { nsf10, whosold };
})();
