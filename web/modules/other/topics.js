/* ==========================================================================
   其他 › 近期話題(目錄頁 LT.catalog，網址 other/topics/<話題>)：跟上時事的金融知識，每個話題一份研究報告
   · 清單依發布時間排序(新的在前)：新增話題時在 TOPICS 加一筆，date 寫上架日期(YYYY-MM-DD)，卡片右側顯示發布日期
   · 國安基金第 10 次護盤買了什麼(other/topics/nsf10，上半部是決議後累計淨買前 10 大)：資料集 topics 的 nsf10.json(pipeline/topics/update.py)，
     八大行庫總公司每天的淨買(臺銀證券總公司／其他七家總公司)、決議後累計淨買前 10 大與報告 Markdown；不是回測，沒有淨值；2026 年底前每天更新
   · 2026/11 台股暴跌，到底誰在賣？(other/topics/whosold，上半部是三週各買賣方的推估實際買賣超)：資料集 topics_static 的 whosold.json
     (pipeline/topics_static/update.py，repo 裡已算好的資料與報告，不每天更新)；報告裡的圖依 JSON 重畫(WHOSOLD_FIGS)
   · 銀行熱賣的 FCN 是什麼？高配息背後的風險(other/topics/fcn，上半部是 FCN 白話介紹與手繪流程圖 assets/img/fcn-flow.svg)：資料集 topics_static 的 fcn.json
     (研究資料夾 程式/分析.py 輸出的 網頁.json，不每天更新)；報告裡的圖依 JSON 重畫(FCN_FIGS)
   · 台股、美股的聖誕行情(other/topics/xmas)、美股四巫日表現怎樣？(other/topics/witching)：資料集 topics_static 的 xmas.json、witching.json
     (研究資料夾 程式/網頁.py 產生，不每天更新)；上半部是先講結論＋第一張圖與解說(brief_note)，報告裡的圖依 JSON 重畫(XMAS_FIGS、WITCHING_FIGS)
   · 台股、美股的元月效應(other/topics/january)：資料集 topics_static 的 january.json，作法同上(JAN_FIGS)
   · 1 月最強的族群，之後還會強嗎？(other/topics/jansector)：資料集 topics_static 的 jansector.json，作法同上(JSEC_FIGS)
   · 美股 23 小時交易，對我們有什麼影響？(other/topics/us23h)：給一般投資人看的白話文章，不是研究報告，整篇公開(不分上下半、不用登入)；
     文章是公開的 web/content/topics/us23h.md(fetch 直接讀，不經過資料集)，開頭的 > **一分鐘看懂** 會放到頁面最上方；
     時段對照圖是手繪風靜態圖 assets/img/us23h-hours.svg(scripts/figs/us23h-hours.py 產生)
   近期話題全部完整公開(不用登入)：研究報告的話題用 LT.loadJSON 載入完整資料，上半部是重點、下半部是研究報告；白話文章(article: true)讀 content/topics/<話題>.md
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
    let B;
    try {
      ({ data: B } = await LT.loadJSON('topics', 'nsf10.json'));
    } catch (e) {
      if (ctx.alive()) el.innerHTML = `<div class="panel"><p class="mute">研究資料尚未產生：${esc(e.message)}</p></div>`;
      return;
    }
    if (!ctx.alive()) return;
    el.innerHTML = `
      ${LT.brief({ chart: 'nsf10Brief', updated: 'topics', items: [
        ['研究問題', '國安基金決議進場後，哪一天開始真正買進？買了哪些股票、大約多少錢？'],
        ['怎麼看', '國安基金透過八大行庫下單。比較八大行庫每個分點決議前後的買進，找出突然放大的分點與股票。'],
        ['怎麼比較', '和大跌前的平常日子比較；買進的股票算到最新收盤的帳面損益，並和同一天、同金額改買 0050 比較。'],
        ['期間', `2026/8 到 ${B.asof.replaceAll('-', '/')}。`]] })}
      <div class="panel"><h3>研究報告</h3><div class="doc">${md(B.report)}</div></div>`;
    top(el.querySelector('#nsf10Brief'), B);
    el.querySelector('#nsf10BriefLegend').innerHTML = `<p class="note">決議後八大行庫累計買最多的是${B.top.name.slice(0, 4).map(v => v.replace(/^\S+ /, '')).join('、')}。${esc(B.note || '')}</p>`;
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
       daily(11/5～11/30 每天：加權指數、融資餘額、外資、投信、融資增減、國安基金、跌停／鎖死／漲停家數、ETF 申購贖回、自營商避險)、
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
      withLegend(div, ss);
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
      withLegend(div, ss, '11/30 有 4 檔小型 ETF 還沒有資料。');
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
    let B;
    try {
      ({ data: B } = await LT.loadJSON('topics_static', 'whosold.json'));
    } catch (e) {
      if (ctx.alive()) el.innerHTML = `<div class="panel"><p class="mute">研究資料尚未產生：${esc(e.message)}</p></div>`;
      return;
    }
    if (!ctx.alive()) return;
    el.innerHTML = `
      ${LT.brief({ chart: 'whosoldBrief', items: [
        ['研究問題', '國安基金決議進場後三週，台股先漲、再大跌、又反彈。到底是誰在賣、誰在買？為什麼外資越賣越少，股價卻越跌越兇？'],
        ['怎麼看', '把外資、投信、自營商、融資、放空、ETF 申購贖回和國安基金的買賣放在一起比；投信和自營商扣掉替 ETF 買股票、ETF 造市商轉手的部分，看每一方真正買賣了多少。'],
        ['怎麼比較', '比較三週的買賣方結構：除了外資，還有誰在賣、誰在接。'],
        ['期間', '2026/11/9～11/27，上市＋上櫃。']] })}
      <div class="panel"><h3>研究報告</h3><div class="doc">${md(B.report)}</div></div>`;
    const ss = whoChart(el.querySelector('#whosoldBrief'), B);
    el.querySelector('#whosoldBriefLegend').innerHTML = LTChart.legend(ss) + `<p class="note">${WHO_NOTE}</p>`;
    el.querySelectorAll('.md-fig [data-fig]').forEach(div => {
      const f = div.dataset.fig.split('/').pop();   // 只看檔名(報告寫成 <報告>/xxx.png)
      if (f === '9_誰在賣.png') withLegend(div, whoChart(div, B));
      else if (WHOSOLD_FIGS[f]) WHOSOLD_FIGS[f](div, B);
      else div.parentElement.remove();
    });
  }

  /* ---------- 銀行熱賣的 FCN 是什麼？高配息背後的風險(other/topics/fcn) ----------
     資料集 topics_static 的 fcn.json(研究資料夾 程式/分析.py 輸出的 網頁.json，repo 裡已算好，不每天更新)：
       n(模擬檔數)、win／lose([檔數, 平均報酬%, 最多／最差%])、ex(10/6 股價高點成立那檔：d、nvda、tsm，成立日 = 100)、
       roll(一檔結束就再買一檔：d、fcn、spy 淨值，起點 = 1)、report(報告 Markdown)
     上半部的流程圖是手繪風格的靜態圖 assets/img/fcn-flow.svg(研究的 圖/流程.svg)，不需要資料 */
  const pct1 = v => (v > 0 ? '+' : '') + v.toFixed(1) + '%';
  const FCN_FIGS = {
    '每檔報酬.png': (div, B) => {
      const [wn, wm, wx] = B.win, [ln, lm, lx] = B.lose;
      LTChart.bars(div, { x: [`賺錢的 ${(wn / B.n * 100).toFixed(1)}%`, `賠錢的 ${(ln / B.n * 100).toFixed(1)}%`], xFmt: v => v, xAll: true, height: 240,
        label: `${B.n.toLocaleString()} 檔 6 個月 FCN：九成賺小錢，一成賠大錢`, title: '每檔平均報酬(%，含票息)',
        series: [{ name: '平均報酬', y: [wm, lm], colors: ['var(--blue)', 'var(--amber)'] }],
        refY: [{ y: 0 }, { y: wx, label: `最多 ${pct1(wx)}(票息封頂)` }, { y: lx, label: `最差 ${pct1(lx)}` }],
        yFmt: v => Math.round(v) + '%', tipFmt: (s, v) => pct1(v) });
      div.insertAdjacentHTML('afterend', `<p class="note">長條是平均報酬，虛線是最多與最差的一檔。賺錢的最多就是 6 個月票息 ${pct1(wx)}，賠錢的最差 ${pct1(lx)}。</p>`);
    },
    '實例_高點成立.png': (div, B) => {
      const E = B.ex, ss = [ser('NVDA(輝達)', E.nvda, 'var(--blue)'), ser('TSM(台積電 ADR)', E.tsm, 'var(--amber)')];
      LTChart.line(div, { ...byDay(E.d), height: 260, label: `${md2(E.d[0])} 股價高點成立的 FCN`, title: '兩檔股價(成立日 = 100)', series: ss,
        yMin: 45, yMax: 120, yFmt: v => Math.round(v), tipFmt: (s, v) => v.toFixed(1),
        refY: [{ y: 110, label: '提前出場價 110' }, { y: 100, label: '進場價 100' }, { y: 80, label: '轉換價 80' }, { y: 75, label: '下限保護價 75' }] });
      withLegend(div, ss);
    },
    '滾動淨值.png': (div, B) => {
      const R = B.roll, step = Math.ceil(R.d.length / 600), idx = R.d.map((_, i) => i).filter(i => i % step === 0 || i === R.d.length - 1);
      const meta = [['FCN 滾動(年化票息 15%)', R.fcn, 'var(--blue)'], ['SPY 買進持有', R.spy, 'var(--mute)']];
      LTChart.line(div, log => ({ x: idx.map(i => R.d[i]), xType: 'date', xFmt: (v, tip) => tip ? v : v.slice(0, 4), height: 280,
        label: '一檔結束就再買一檔的 FCN 和 SPY', title: '淨值(起點 = 1)',
        yFmt: log ? v => (10 ** v).toFixed(2) : v => v.toFixed(1), tipFmt: log ? (s, v) => (10 ** v).toFixed(2) : (s, v) => v.toFixed(2),
        yTicks: log ? () => [0.75, 1, 1.5, 2, 3, 4].map(Math.log10) : undefined, refY: [{ y: log ? 0 : 1 }],
        series: meta.map(([name, y, color]) => ({ name, color, y: idx.map(i => log ? Math.log10(y[i]) : y[i]) })) }));
      withLegend(div, meta.map(([name, , color]) => ({ name, color })));
    },
  };

  async function fcn(el, ctx) {
    el.innerHTML = `<div class="panel"><div class="page-loading"><span class="spinner"></span>載入中…</div></div>`;
    let B;
    try {
      ({ data: B } = await LT.loadJSON('topics_static', 'fcn.json'));
    } catch (e) {
      if (ctx.alive()) el.innerHTML = `<div class="panel"><p class="mute">研究資料尚未產生：${esc(e.message)}</p></div>`;
      return;
    }
    if (!ctx.alive()) return;
    el.innerHTML = `
      ${LT.brief({ chart: 'fcnBrief', items: [
        ['FCN 是什麼', '銀行代賣、國外金融機構發行的投資商品。拿 100 萬買進、綁一兩檔股票，期限半年，每個月固定領利息(年利率常見 10%～20%)。股票沒大跌就拿回 100 萬；漲超過一成會提早還錢，但上漲的錢賺不到；股票大跌就被迫用比市價高的價格接股票，本金跟著縮水。'],
        ['研究問題', '利息夠不夠補償被迫接股票的風險？一直買 FCN 和買 SPY 比如何？'],
        ['怎麼看', '用輝達、台積電的歷史股價，照常見條款模擬每天成立一檔的 6 個月 FCN。'],
        ['期間', `2016/1～${B.asof.replaceAll('-', '/')}。`]] })}
      <div class="panel"><h3>研究報告</h3><div class="doc">${md(B.report)}</div></div>`;
    el.querySelector('#fcnBrief').innerHTML = `<img src="assets/img/fcn-flow.svg" alt="買 FCN 的流程：每月領利息；股票漲一成提前還錢，到期沒大跌拿回 100 萬，大跌就被迫用高價接股票" style="display:block;width:100%;height:auto;border-radius:8px;">`;
    el.querySelectorAll('.md-fig [data-fig]').forEach(div => {
      const f = div.dataset.fig.split('/').pop();   // 只看檔名(報告寫成 fcn/xxx.png)
      if (FCN_FIGS[f]) FCN_FIGS[f](div, B);
      else div.parentElement.remove();
    });
  }

  /* ---------- 研究報告共用：載入 topics_static 的 JSON → 上半部(先講結論＋第一張圖＋解說)＋下半部報告；報告裡的圖依檔名重畫 ---------- */
  const pctS = v => (Math.abs(v) < 0.005 ? '0' : (v > 0 ? '+' : '') + v.toFixed(2)) + '%';
  const pct0 = v => Math.round(v) + '%';
  // 一張圖裡放好幾個小圖(例如勝率、平均報酬上下各一張)：回傳每個小圖的容器
  const parts = (div, n) => { div.innerHTML = Array.from({ length: n }, () => '<div style="margin-bottom:14px"></div>').join(''); return [...div.children]; };
  const UPC = 'var(--blue)', USC = 'var(--amber)', DIM = 'var(--dim)';
  // 左上角的小標會被最高的長條蓋到：縱軸上方多留一段空白
  const room = (v, k = 0.45) => { const hi = Math.max(0, ...v), lo = Math.min(0, ...v); return hi + (hi - lo) * k; };

  async function staticTopic(el, ctx, key, items, brief, FIGS, after) {   // after(選填)：畫完後再加的東西(例如手繪圖示)
    el.innerHTML = `<div class="panel"><div class="page-loading"><span class="spinner"></span>載入中…</div></div>`;
    let B;
    try {
      ({ data: B } = await LT.loadJSON('topics_static', `${key}.json`));
    } catch (e) {
      if (ctx.alive()) el.innerHTML = `<div class="panel"><p class="mute">研究資料尚未產生：${esc(e.message)}</p></div>`;
      return;
    }
    if (!ctx.alive()) return;
    el.innerHTML = `
      ${LT.brief({ chart: `${key}Brief`, items })}
      <div class="panel"><h3>研究報告</h3><div class="doc">${md(B.report)}</div></div>`;
    brief(el.querySelector(`#${key}Brief`), B);
    el.querySelector(`#${key}BriefLegend`).innerHTML = `<div class="doc">${md(B.brief_note || '')}</div>`;
    el.querySelectorAll('.md-fig [data-fig]').forEach(div => {
      const f = div.dataset.fig.split('/').pop();
      if (FIGS[f]) FIGS[f](div, B);
      else div.parentElement.remove();
    });
    if (after) after(el, B);
  }

  /* ---------- 台股、美股的聖誕行情(other/topics/xmas) ----------
     資料集 topics_static 的 xmas.json(研究資料夾 程式/網頁.py 產生，repo 裡已算好，不每天更新)：
       big(台股節前、節後、美股節前、節後的勝率 win 與平均 avg；win0、avg0 是台股、美股全年任意 5 日的水準)、
       path(聖誕節前 10 日到後 10 日的平均走勢)、year(每年節前、節後 5 日)、ma(年線上下的勝率)、sec(產業每年比大盤多賺的中位數)、
       brief_note(上半部圖下的解說)、report(報告 Markdown) */
  const XCATS = ['台股節前', '台股節後', '美股節前', '美股節後'], XCOL = [UPC, UPC, USC, USC];
  function xmasBig(div, B) {
    const [a, b] = parts(div, 2), G = B.big, base = i => (i < 2 ? G.win0[0] : G.win0[1]), baseA = i => (i < 2 ? G.avg0[0] : G.avg0[1]);
    LTChart.bars(a, { x: XCATS, xFmt: v => v, xAll: true, height: 220, label: '聖誕節前後 5 日的勝率', title: '勝率(上漲的年份比例)',
      yMin: 0, yMax: 90, yFmt: pct0, series: [{ name: '勝率', y: G.win, colors: XCOL, color: UPC }],
      refY: [{ y: G.win0[0], color: UPC }, { y: G.win0[1], color: USC }],
      tipFmt: (s, v, i) => `${pct0(v)}(全年任意 5 日 ${pct0(base(i))})` });
    LTChart.bars(b, { x: XCATS, xFmt: v => v, xAll: true, height: 220, label: '聖誕節前後 5 日的平均報酬', title: '平均報酬',
      yMin: 0, yMax: room(G.avg), yFmt: v => v.toFixed(1) + '%', series: [{ name: '平均', y: G.avg, colors: XCOL, color: UPC }],
      refY: [{ y: G.avg0[0], color: UPC }, { y: G.avg0[1], color: USC }],
      tipFmt: (s, v, i) => `${pctS(v)}(全年任意 5 日 ${pctS(baseA(i))})` });
    b.insertAdjacentHTML('afterend', LTChart.legend([{ name: '台股(加權指數)', color: UPC }, { name: '美股(S&P 500)', color: USC }]));
  }
  // 每年的漲跌：上漲用市場的顏色、下跌灰色；虛線分開每十年
  function yearBars(div, ys, v, color, title) {
    LTChart.bars(div, { x: ys, xFmt: y => String(y), height: 170, label: title, title, yMax: room(v, 0.3),
      series: [{ name: title, y: v, color, colors: v.map(x => (x > 0 ? color : DIM)) }], refY: [{ y: 0 }],
      refX: [2000, 2010, 2020].filter(y => ys.includes(y)).map(x => ({ x })), yFmt: v => Math.round(v) + '%', tipFmt: (s, x) => pctS(x) });
  }
  function sector(div, S, label) {
    const sub = parts(div, 2);
    [['pre', '聖誕節前 5 日'], ['post', '聖誕節後 5 日']].forEach(([k, head], j) => {
      const T = S[k];
      LTChart.bars(sub[j], { x: T.name.map((n, i) => n + (T.q[i] < 0.05 ? ' *' : '')), xFmt: v => v, xAll: true, height: 220,
        label: `${label}：${head}`, title: `${head}(比大盤多賺的中位數)`, yMax: room(T.v), yFmt: v => v.toFixed(1) + '%', refY: [{ y: 0 }],
        series: [{ name: '多賺(中位數)', y: T.v, color: UPC, colors: T.good.map(g => (g ? UPC : DIM)) }],
        tipFmt: (s, v, i) => `${pctS(v)}，贏大盤 ${T.win[i]}% 的年份` });
    });
    div.insertAdjacentHTML('beforeend', LTChart.legend([{ name: '前後兩個時期都贏大盤，且超過 60% 的年份贏', color: UPC }, { name: '其他', color: DIM }])
      + '<p class="note">* 是校正後 p &lt; 0.05；滑過長條可以看到贏大盤的年份比例。</p>');
  }
  /* 白板手繪風圖示：內嵌 SVG，線條用 SKETCH_DEFS 的濾鏡加一點手抖；顏色 class：沒寫是文字色、s 區塊主題色、b 台股藍、a 美股橘、f 淡淡塗色
     XMAS_ICONS 依章節標題開頭對應(報告改標題時對不到就不放圖示)；圖示只是裝飾，aria-hidden */
  const SKETCH_DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="sketchy" x="-10%" y="-10%" width="120%" height="120%">
      <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="1.8"/></filter></svg>`;
  const sketch = (w, h, body, cls = '') => `<svg class="sketch ${cls}" viewBox="0 0 ${w} ${h}" aria-hidden="true" focusable="false"><g filter="url(#sketchy)">${body}</g></svg>`;
  const XMAS_ICONS = [
    ['一、', '<circle class="f s" cx="20" cy="20" r="12"/><circle cx="20" cy="20" r="12.5"/><path d="M29 29 L42 42 M31 28 L43 40"/><path class="s" d="M13 20 q2 -7 8 -7"/>'],
    ['二、', '<path class="f s" d="M8 12 h32 v26 h-32 z"/><path d="M8 11 L40 12 L40 39 L9 38 Z M8 20 L40 20 M19 12 L19 38 M30 12 L30 38 M9 29 L40 29"/>'],
    ['三、', '<path class="f s" d="M10 38 L33 11 L39 17 L16 42 Z"/><path d="M9 41 L12 31 L33 9 L40 16 L19 38 Z M12 31 L19 38 M29 13 L36 20"/><path class="s" d="M24 43 q5 -4 9 0 t9 -1"/>'],
    ['四、', '<path d="M7 6 L8 41 L43 41"/><path class="f b" d="M13 28 h6 v13 h-6 z M23 21 h6 v20 h-6 z M33 12 h6 v29 h-6 z"/><path class="b" d="M13 41 V28 H19 V41 M23 41 V21 H29 V41 M33 41 V12 H39 V41"/>'],
    ['五、', '<path class="f a" d="M24 7 a12 12 0 0 1 7 22 v4 h-14 v-4 a12 12 0 0 1 7 -22"/><path d="M18 33 C18 28 12 26 12 19 C12 11 18 7 24 7 C30 7 36 11 36 19 C36 26 30 28 30 33 Z M18 37 H30 M20 41 H28"/><path class="a" d="M24 1 V3 M6 7 L9 9 M42 7 L39 9 M3 20 H6 M42 20 H45"/>'],
    ['1. ', '<path class="f s" d="M24 8 L39 38 H9 Z"/><path d="M24 8 L33 20 H28 L37 30 H30 L40 39 H8 L18 30 H11 L20 20 H15 Z M22 39 V45 H27 V39"/><path class="a" d="M24 2 V9 M20 5 H28"/><path class="s" d="M22 24 h1 M28 33 h1 M18 35 h1"/>'],
    ['2. ', '<path class="f s" d="M7 11 h34 v9 h-34 z"/><path d="M7 11 L41 10 L41 41 L8 41 Z M7 20 H41 M15 6 V14 M33 6 V14"/><path class="b" d="M14 31 L21 37 L34 25"/>'],
    ['3. ', '<path d="M6 6 L7 42 L43 42"/><path class="a" d="M9 25 C20 22 30 23 42 18" stroke-dasharray="4 4"/><path class="b" d="M9 17 L16 12 L22 24 L28 33 L34 29 L41 36"/>'],
    ['4. ', '<path class="f s" d="M6 24 L17 17 V24 L28 17 V24 H42 V41 H6 Z"/><path d="M6 41 V25 L17 17 V25 L28 17 V25 H33 L34 8 H39 L40 25 H42 V41 Z M12 32 h5 M22 32 h5 M32 32 h5"/><path class="s" d="M37 5 q3 -4 6 -1"/>'],
  ];
  // 上半部先講結論下方的手繪示意：美股節前先漲 → 聖誕節 → 台股節後接著漲(勝率取自 JSON)
  const xmasBoard = B => `${SKETCH_DEFS}<div class="sketch-board" role="img" aria-label="手繪示意：美股節前 5 日 ${pct0(B.big.win[2])} 的年份上漲，台股節後 5 日 ${pct0(B.big.win[1])} 的年份上漲">
      <div>${sketch(120, 84, '<path d="M10 8 L11 74 L112 73"/><path class="a" d="M18 64 L34 55 L46 59 L64 40 L76 44 L102 18"/><path class="a" d="M90 18 L103 17 L102 30"/><path class="f a" d="M18 64 L34 55 L46 59 L64 40 L76 44 L102 18 V73 H18 Z"/>')}<b>美股：節前</b><span>${pct0(B.big.win[2])} 的年份上漲</span></div>
      <div>${sketch(120, 84, '<path class="f s" d="M60 12 L86 68 H34 Z"/><path d="M60 13 L74 32 H67 L81 50 H72 L88 69 H32 L48 50 H39 L53 32 H46 Z M55 69 V80 H65 V69"/><path class="a" d="M60 2 L62 8 L68 8 L63 12 L65 18 L60 14 L55 18 L57 12 L52 8 L58 8 Z"/><path class="s" d="M50 40 Q60 47 70 39 M43 59 Q60 67 78 58"/><path class="b" d="M94 66 H112 V80 H94 Z M103 66 V80 M103 66 Q96 57 98 65 M103 66 Q111 57 108 65"/><path d="M12 22 V32 M7 27 H17 M8 23 L16 31 M16 23 L8 31 M104 18 V28 M99 23 H109 M100 19 L108 27 M108 19 L100 27"/>')}<b>聖誕節</b><span>以 12/24 為界</span></div>
      <div>${sketch(120, 84, '<path d="M10 8 L11 74 L112 73"/><path class="b" d="M18 62 L32 57 L46 46 L58 49 L78 28 L102 13"/><path class="b" d="M89 13 L103 12 L100 25"/><path class="f b" d="M18 62 L32 57 L46 46 L58 49 L78 28 L102 13 V73 H18 Z"/>')}<b>台股：節後</b><span>${pct0(B.big.win[1])} 的年份上漲</span></div>
    </div>`;
  function xmasSketch(el, B) {
    el.querySelector('.lt-brief .brief-items').insertAdjacentHTML('beforebegin', xmasBoard(B));
    el.querySelectorAll('.doc .md-h2, .doc .md-h3').forEach(h => {
      const hit = XMAS_ICONS.find(([k]) => h.textContent.trim().startsWith(k));
      if (hit) h.insertAdjacentHTML('afterbegin', sketch(48, 48, hit[1], 'ico'));
    });
  }
  const XMAS_FIGS = {
    '平均路徑.png': (div, B) => {
      const P = B.path, ss = [ser('台股', P.tw, UPC), ser('美股', P.us, USC),
        { name: '台股全年平均', y: P.tw0, color: UPC, dash: '3 4', width: 1.3 }, { name: '美股全年平均', y: P.us0, color: USC, dash: '3 4', width: 1.3 }];
      LTChart.line(div, { x: P.d, xType: 'num', xFmt: d => (d === 0 ? '聖誕節' : `${d < 0 ? '前' : '後'} ${Math.abs(d)} 日`), height: 260,
        label: '聖誕節前 10 日到後 10 日的平均走勢', title: '累積漲跌(前 10 日 = 0)', series: ss, refX: [{ x: 0, label: '聖誕節' }],
        refY: [{ y: 0 }], yFmt: v => v.toFixed(1) + '%', tipFmt: (s, v) => pctS(v) });
      withLegend(div, ss, '虛線是全年任意時間同樣天數的平均走勢。');
    },
    '每一年.png': (div, B) => {
      const Y = B.year, sub = parts(div, 4);
      [['tw_pre', '台股 節前 5 日', UPC], ['tw_post', '台股 節後 5 日', UPC], ['us_pre', '美股 節前 5 日', USC], ['us_post', '美股 節後 5 日', USC]]
        .forEach(([k, t, c], i) => { const v = Y[k]; yearBars(sub[i], Y.y, v, c, `${t}(${v.length} 次中上漲 ${v.filter(x => x > 0).length} 次)`); });
    },
    '年線上下.png': (div, B) => {
      const M = B.ma, x = ['台股節前', '台股節後', '美股節前', '美股節後'];
      const ss = [ser('年線之上', [...M['台股'].up, ...M['美股'].up], UPC), ser('年線之下', [...M['台股'].dn, ...M['美股'].dn], DIM)];
      LTChart.bars(div, { x, xFmt: v => v, xAll: true, height: 240, label: '聖誕節前一週大盤在年線上或年線下，前後 5 日的勝率', title: '勝率(上漲的年份比例)',
        yMin: 0, yMax: 115, yTicks: () => [0, 20, 40, 60, 80, 100], yFmt: pct0, series: ss, tipFmt: (s, v) => pct0(v) });
      withLegend(div, ss, `台股年線之上 ${M['台股'].nu} 年、之下 ${M['台股'].nd} 年；美股年線之上 ${M['美股'].nu} 年、之下 ${M['美股'].nd} 年。`);
    },
    '產業_台股.png': (div, B) => sector(div, B.sec['台股'], '台股各產業比加權指數多賺多少'),
    '產業_台股細分.png': (div, B) => sector(div, B.sec['台股細分'], '台股細分產業比加權指數多賺多少'),
    '產業_美股.png': (div, B) => sector(div, B.sec['美股'], '美股各產業比 S&P 500 多賺多少'),
  };
  const xmas = (el, ctx) => staticTopic(el, ctx, 'xmas', [
    ['研究問題', '聖誕節前後，台股和美股是不是真的比較會漲？哪些產業比較強？'],
    ['怎麼看', '以 12/24(含)以前最後一個交易日為分界，看前後各 5 個交易日的漲跌。'],
    ['怎麼比較', '大盤和全年任意 5 個交易日比；產業和大盤比，並考慮一次比較很多產業的影響。'],
    ['期間', '1990～2025 年，共 36 次。']], xmasBig, XMAS_FIGS, xmasSketch);

  /* ---------- 美股四巫日表現怎樣？(other/topics/witching) ----------
     資料集 topics_static 的 witching.json(研究資料夾 程式/網頁.py 產生，repo 裡已算好，不每天更新)：
       wk(3、6、9、12 月前一週與後一週的勝率、平均；win0、avg0 是非四巫週五的整體水準)、path(前後 10 日平均走勢)、
       year(每個月份每一年的後一週)、day(當天成交量倍數、收盤低於開盤的比例)、brief_note、report */
  const MO = ['3 月', '6 月', '9 月', '12 月'], MCOL = ['var(--ma20)', 'var(--ma240)', USC, UPC];
  function witchBig(div, B) {
    const [a, b] = parts(div, 2), W = B.wk, ss = [ser('前一週(結算週)', W.win_pre, DIM), ser('後一週', W.win_post, UPC)];
    LTChart.bars(a, { x: MO, xFmt: v => v, xAll: true, height: 220, label: '四巫日前後一週的勝率', title: '勝率(上漲的次數比例)',
      yMin: 0, yMax: 90, yFmt: pct0, series: ss, refY: [{ y: W.win0, color: 'var(--text)' }], tipFmt: (s, v) => `${pct0(v)}(非四巫週五 ${pct0(W.win0)})` });
    LTChart.bars(b, { x: MO, xFmt: v => v, xAll: true, height: 220, label: '四巫日前後一週的平均報酬', title: '平均報酬',
      yFmt: v => v.toFixed(1) + '%', series: [ser('前一週(結算週)', W.avg_pre, DIM), ser('後一週', W.avg_post, UPC)],
      yMax: room([...W.avg_pre, ...W.avg_post]), refY: [{ y: 0 }, { y: W.avg0, color: 'var(--text)' }], tipFmt: (s, v) => `${pctS(v)}(非四巫週五 ${pctS(W.avg0)})` });
    b.insertAdjacentHTML('afterend', LTChart.legend(ss));
  }
  const WITCHING_FIGS = {
    '平均走勢.png': (div, B) => {
      const P = B.path, ss = MO.map((m, i) => ({ name: m, y: P[`m${[3, 6, 9, 12][i]}`], color: MCOL[i], width: i === 3 ? 2.6 : 1.8 }));
      LTChart.line(div, { x: P.d, xType: 'num', xFmt: d => (d === 0 ? '四巫日' : `${d < 0 ? '前' : '後'} ${Math.abs(d)} 日`), height: 260,
        label: '四巫日前後 10 個交易日的平均走勢', title: '累積漲跌(四巫日收盤 = 0)', series: ss, refX: [{ x: 0, label: '四巫日' }],
        refY: [{ y: 0 }], yFmt: v => v.toFixed(1) + '%', tipFmt: (s, v) => pctS(v) });
      withLegend(div, ss);
    },
    '每一年.png': (div, B) => {
      const sub = parts(div, 4);
      [3, 6, 9, 12].forEach((m, i) => { const Y = B.year[`m${m}`]; yearBars(sub[i], Y.y, Y.v, UPC, `${m} 月(${Y.v.length} 次中上漲 ${Y.v.filter(x => x > 0).length} 次)`); });
    },
    '當天.png': (div, B) => {
      // 非四巫週五當成第 5 根灰色長條，比較好對照
      const [a, b] = parts(div, 2), D = B.day, x = [...MO, '非四巫週五'], cs = [UPC, UPC, UPC, UPC, DIM];
      const vol = [...D.vol, D.vol0], low = [...D.low, D.low0];
      LTChart.bars(a, { x, xFmt: v => v, xAll: true, height: 200, label: '四巫日當天成交量', title: '成交量是前 20 日平均的幾倍(中位數)',
        yMin: 0, yMax: room(vol, 0.35), yFmt: v => v.toFixed(1) + ' 倍', series: [{ name: '成交量倍數', y: vol, color: UPC, colors: cs }],
        tipFmt: (s, v) => v.toFixed(2) + ' 倍' });
      LTChart.bars(b, { x, xFmt: v => v, xAll: true, height: 200, label: '四巫日當天收盤低於開盤的比例', title: '收盤低於開盤的比例(SPY，1993 年起)',
        yMin: 0, yMax: 100, yFmt: pct0, series: [{ name: '收盤低於開盤', y: low, color: UPC, colors: cs }], tipFmt: (s, v) => pct0(v) });
    },
  };
  const witching = (el, ctx) => staticTopic(el, ctx, 'witching', [
    ['研究問題', '3、6、9、12 月的四巫日前後，美股的表現有什麼不同？12 月是不是真的比較強？'],
    ['怎麼看', '看 S&P 500 在四巫日前一週、當天、後一週與後兩週的漲跌。'],
    ['怎麼比較', '四個月份互相比，也和不是四巫日的其他週五比。'],
    ['期間', '1990～2026 年，共 148 次。']], witchBig, WITCHING_FIGS);

  /* ---------- 台股、美股的元月效應(other/topics/january) ----------
     資料集 topics_static 的 january.json(研究資料夾 程式/網頁.py 產生，repo 裡已算好，不每天更新)：
       size(小型股 − 大型股，各月份平均)、mkt(大盤各月份平均)、dec(依市值分十組，1 月比十組平均多賺多少)、
       turn(每個月底最後一天＋下個月頭 5 天，小型股比平常多賺多少；index 0 = 1→2 月)、path(跨年前後每天累計，d = -16 時為 0)、brief_note、report
     長條圖用灰底(bandX)標出 1 月或跨年；報告 PNG 是其他月份變淡，網頁版解說由 網頁.py 改寫成「灰底」 */
  const JM = Array.from({ length: 12 }, (_, i) => `${i + 1} 月`);
  const jpct = v => (Math.abs(v) < 0.05 ? '0' : (v > 0 ? '+' : '') + v.toFixed(1)) + '%';
  const janSS = (D, tw = '台股', us = '美股') => [ser(tw, D.tw, UPC), ser(us, D.us, USC)];
  function janMonths(div, D, label, title, band, x = JM) {
    const [a] = parts(div, 1), ss = janSS(D);
    LTChart.bars(a, { x, xFmt: v => v, xAll: true, height: 240, label, title, yMax: room([...D.tw, ...D.us], 0.25), yFmt: v => v.toFixed(0) + '%',
      series: ss, refY: [{ y: 0 }], bandX: [{ from: band, to: band }], tipFmt: (s, v) => jpct(v) });
    a.insertAdjacentHTML('afterend', LTChart.legend(ss));
  }
  const janBig = (div, B) => janMonths(div, B.size, '小型股比大型股多賺多少，各月份平均(2001～2025 年)', '最小 20% − 最大 20%(各月份平均)', '1 月');
  const JAN_FIGS = {
    '大盤各月.png': (div, B) => janMonths(div, B.mkt, '大盤每個月的平均漲跌(2001～2025 年)', '大盤平均漲跌(2001～2025 年，不含股息)', '1 月'),
    '規模十組.png': (div, B) => {
      const D = B.dec, x = ['最小', ...Array.from({ length: 8 }, (_, i) => String(i + 2)), '最大'];
      const ss = [ser('美股 1927～2000 年', D.us0, DIM), ser('美股 2001～2025 年', D.us, USC), ser('台股 2001～2025 年', D.tw, UPC)];
      LTChart.bars(div, { x, xFmt: v => v, xAll: true, height: 260, label: '1 月比所有股票平均多賺多少，依市值由小到大分十組', title: '1 月比平均多賺(依市值分十組)',
        yMax: room([...D.us0, ...D.us, ...D.tw], 0.2), yFmt: v => v.toFixed(0) + '%', series: ss, refY: [{ y: 0 }], tipFmt: (s, v) => jpct(v) });
      withLegend(div, ss);
    },
    '跨年路徑.png': (div, B) => {
      const P = B.path, ss = [{ name: '美股 1927～2000 年', y: P.us0, color: DIM, dash: '5 4', width: 1.8 }, ser('美股 2001～2026 年', P.us, USC), ser('台股 2001～2026 年', P.tw, UPC)];
      LTChart.line(div, { x: P.d, xType: 'num', xFmt: d => (d < 0 ? `前 ${-d} 日` : `第 ${d + 1} 天`), height: 260,
        label: '跨年前後，小型股比平常累計多賺多少', title: '小型股比平常累計多賺', series: ss, refY: [{ y: 0 }],
        yMax: room([...P.us0, ...P.us, ...P.tw], 0.2), bandX: [{ from: -1, to: 4 }], yFmt: v => v.toFixed(0) + '%', tipFmt: (s, v) => jpct(v) });
      withLegend(div, ss, '灰底是 12 月最後一個交易日(前 1 日)加新年頭 5 個交易日(第 1～5 天)。');
    },
    '各月初.png': (div, B) => janMonths(div, B.turn, '每個月底最後一天＋下個月頭 5 天，小型股比平常多賺多少(2001～2026 年)', '小型股比平常多賺(2001～2026 年)', '12→1 月',
      JM.map((_, i) => `${i + 1}→${(i + 1) % 12 + 1} 月`)),
  };
  const january = (el, ctx) => staticTopic(el, ctx, 'january', [
    ['研究問題', '1 月股票是不是特別會漲？小型股、去年跌最多的股票，1 月是不是特別強？台股和美股一樣嗎？'],
    ['怎麼看', '每個月依市值分組，看小型股比大型股多賺多少；也看跨年前後每天的變化。'],
    ['怎麼比較', '1 月和其他 11 個月比；跨年那幾天和其他月份的月底到月初比。'],
    ['期間', '美股 1927 年起、台股大盤 1972 年起、台股個股 2001 年起，到 2025 年；分成 2000 年以前、2001～2012、2013～2025 年三段。']], janBig, JAN_FIGS);

  /* ---------- 1 月最強的族群，之後還會強嗎？(other/topics/jansector) ----------
     資料集 topics_static 的 jansector.json(研究資料夾 元月最強族群/程式/網頁.py 產生，repo 裡已算好，不每天更新)：
       share(1 月最強的族群，1 月底起到各月底還贏大盤的年份比例；a = 18 類、b = 25 類)、prev(前一年最強的族群，年初起)、
       rank(1 月最強的族群全年排第 1、2～3、4～10、11 名以後的年份比例)、year(25 類每年 1 月最強的族群 g，1 月 jan 與 2～12 月 rest 比大盤多賺)、brief_note、report */
  const JSEC_SS = (D, y0a, y0b) => [ser(`18 類(${y0a}～2025 年)`, D.a, UPC), ser(`25 類(${y0b}～2025 年)`, D.b, USC)];
  function jsecShare(div, D, label, title, y0a, y0b) {
    const ss = JSEC_SS(D, y0a, y0b);
    // 每隔一個月標一次刻度(手機放得下)，提示框寫完整的「x 月底」
    LTChart.line(div, { x: D.m, xType: 'num', xAll: true, xFmt: (m, tip) => (tip ? `${m} 月底` : (m - D.m[0]) % 2 ? '' : `${m} 月`), height: 250, label, title, series: ss, yMin: 20, yMax: 80,
      refY: [{ y: 50, label: '一半' }], yFmt: pct0, tipFmt: (s, v) => pct0(v) });
    withLegend(div, ss);
  }
  const jsecBig = (div, B) => jsecShare(div, B.share, '1 月最強的族群，從 1 月底買進到各月底還贏大盤的年份比例', '還贏大盤的年份比例', 1995, 2008);
  const JSEC_FIGS = {
    '每一年.png': (div, B) => {
      const Y = B.year, ss = [ser('1 月', Y.jan, DIM), ser('2～12 月', Y.rest, UPC)];
      LTChart.bars(div, { x: Y.y, xFmt: y => String(y), xAll: true, height: 260, label: '25 類每年 1 月最強的族群，1 月和 2～12 月各比大盤多賺多少',
        title: '比大盤多賺(1 月最強的族群)', yMax: room([...Y.jan, ...Y.rest], 0.15), yFmt: v => v.toFixed(0) + '%', series: ss, refY: [{ y: 0 }],
        tipFmt: (s, v, i) => `${jpct(v)}(${Y.g[i]})` });
      withLegend(div, ss);
    },
    '全年排名.png': (div, B) => {
      const ss = JSEC_SS(B.rank, 1995, 2008);
      LTChart.bars(div, { x: ['第 1 名', '第 2～3 名', '第 4～10 名', '第 11 名以後'], xFmt: v => v, xAll: true, height: 230,
        label: '1 月最強的族群，全年漲幅排第幾(占所有年份的比例)', title: '占所有年份的比例', yMin: 0, yMax: 50, yFmt: pct0, series: ss,
        tipFmt: (s, v) => pct0(v) });
      withLegend(div, ss);
    },
    '去年最強.png': (div, B) => jsecShare(div, B.prev, '前一年最強的族群，隔年從年初買進到各月底還贏大盤的年份比例', '還贏大盤的年份比例', 1996, 2009),
  };
  const jansector = (el, ctx) => staticTopic(el, ctx, 'jansector', [
    ['研究問題', '1 月漲最多的族群，之後還會贏大盤多久？會不會是全年最強？前一年最強的族群，隔年還會強嗎？'],
    ['怎麼看', '上市類股指數每個月和大盤比，看 1 月最強的族群之後各月還贏大盤的年份比例、全年排第幾。'],
    ['怎麼比較', '和同一年的其他族群、隨便挑一個族群比；檢定做完多重比較校正。'],
    ['期間', '分 18 類 1995～2025 年、分 25 類(電子拆成 8 類) 2008～2025 年；去年(2026 年)另外列出，算到 2026/12/31。']], jsecBig, JSEC_FIGS);

  // 白話文章(整篇公開)：讀 content/topics/<話題>.md，拿掉第一行標題(頁首已有)；圖片直接寫網站上的路徑(例如 assets/img/xxx.svg)
  async function article(key, el, ctx) {
    el.innerHTML = `<div class="panel"><div class="page-loading"><span class="spinner"></span>載入中…</div></div>`;
    let src;
    try {
      const r = await fetch(`content/topics/${key}.md`, { cache: 'no-cache' });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      src = await r.text();
    } catch (e) {
      if (ctx.alive()) el.innerHTML = `<div class="panel"><p class="mute">文章載入失敗：${esc(e.message)}</p></div>`;
      return;
    }
    if (!ctx.alive()) return;
    el.innerHTML = `<div class="panel"><div class="doc topic-article">${md(src.replace(/^# .*\r?\n+/, ''))}</div></div>`;
  }

  // 近期話題：依發布時間排序(新的在前)，date 是上架日期
  // soon: '修改中'：只列出標題，點不進去，首頁不列；repo 與資料分支都是公開的，報告內容定稿前不要放進來
  const TOPICS = [
    { key: 'jansector', name: '1 月最強的族群，之後還會強嗎？', date: '2026-12-30',
      desc: '1 月漲最多的族群，之後還會贏大盤多久？會不會是全年最強？前一年最強的族群，隔年還會強嗎？',
      summary: '1 月最強的族群通常只再強 1 個月，之後和大盤差不多，也很少是全年最強；前一年最強的族群隔年也沒有延續。',
      run: (el, ctx) => jansector(el, ctx) },
    { key: 'january', name: '台股、美股的元月效應', date: '2026-12-22',
      desc: '1 月股票是不是特別會漲？小型股和去年跌最多的股票，1 月是不是特別強？台股和美股一樣嗎？',
      summary: '美股小型股 1 月比大型股強，但越來越小，現在只剩跨年那幾天；台股看不出元月效應。',
      run: (el, ctx) => january(el, ctx) },
    { key: 'xmas', name: '台股、美股的聖誕行情', date: '2026-12-15',
      desc: '聖誕節前後，台股和美股是不是真的比較會漲？哪些產業比較強？',
      summary: '台股漲在聖誕節後、美股偏向節前；產業差異多半不顯著，直接買大盤就好。',
      run: (el, ctx) => xmas(el, ctx) },
    { key: 'witching', name: '美股四巫日表現怎樣？', date: '2026-12-15',
      desc: '每年 3、6、9、12 月的四巫日前後，美股的表現有什麼不同？',
      summary: '3、6、9 月四巫日後一週偏弱，9 月最弱；12 月偏強，但比較像聖誕節前後的季節現象。',
      run: (el, ctx) => witching(el, ctx) },
    { key: 'us23h', name: '美股 23 小時交易，對我們有什麼影響？', article: true, date: '2026-12-05',
      desc: '美股多了夜盤，台灣白天也能交易：幾點能買、哪些券商開放、夜盤下單要注意什麼，以及對台灣的美股 ETF、台積電 ADR 與台股的影響',
      summary: '台灣白天也能買賣美股：複委託白天就能下單，台積電 ADR 和台股同時交易，美股 ETF 的即時淨值更準；但夜盤人少、價差大，只能掛限價單。',
      run: (el, ctx) => article('us23h', el, ctx) },
    { key: 'fcn', name: '銀行熱賣的 FCN 是什麼？高配息背後的風險', date: '2026-12-02',
      desc: 'FCN 每月配高利息，代價是股票大跌時被迫用高價接股票：用輝達、台積電的歷史股價模擬，看利息夠不夠補風險',
      summary: '九成賺錢但平均只賺 4.8%，一成賠錢平均賠 17.2%；一直買下去年化 7.7%，不如 SPY 的 12.7%。',
      run: (el, ctx) => fcn(el, ctx) },
    { key: 'whosold', name: '2026/11 台股暴跌，到底誰在賣？', date: '2026-11-29',
      desc: '國安基金進場後三週，台股先漲、再大跌、又反彈：拆開外資、投信、融資、放空、ETF 和國安基金，看每週是誰在賣、誰在接',
      summary: '外資三週都在賣，漲跌取決於外資以外的人：大跌那週融資斷頭和投信一起賣，反彈那週只剩外資在賣，買 ETF 的人和國安基金接得住。',
      run: (el, ctx) => whosold(el, ctx) },
    { key: 'nsf10', name: '國安基金第 10 次護盤買了什麼', date: '2026-11-19',
      desc: '從八大行庫的分點進出，推估國安基金哪天開始買、買了哪些股票、買了多少',
      summary: '決議後沒有馬上買，等台股再跌才大量進場，集中在臺銀證券總公司，幾乎只買台積電、聯發科等少數權值股。',
      run: (el, ctx) => nsf10(el, ctx) },
  ];
  LT.catalog({
    section: 'other', key: 'topics', name: '近期話題', desc: '跟上時事的金融知識：市場近期討論的話題，用資料看實際發生了什麼(新的在前)',
    groups: [{ name: '', items: [...TOPICS].sort((a, b) => b.date.localeCompare(a.date))
      .map(x => ({ ...x, tags: `${x.date.replaceAll('-', '/')} 發布` })) }],
  });
  return { nsf10, whosold, fcn, xmas, witching, january, jansector };
})();
