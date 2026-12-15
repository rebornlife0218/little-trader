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

  async function staticTopic(el, ctx, key, items, brief, FIGS) {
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
    ['期間', '1990～2025 年，共 36 次。']], xmasBig, XMAS_FIGS);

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
    ['期間', '1990～2026 年，共 147 次。']], witchBig, WITCHING_FIGS);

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
  return { nsf10, whosold, fcn, xmas, witching };
})();
