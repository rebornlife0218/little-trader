/* ETF · ETF大禮包 › ETF折溢價(etf/pack/premium，目錄頁在 pack.js)：資料集 etf_premium 的 premium.json(pipeline/etf_premium/update.py)
   上半部(公開)：先講結論 → 白話說明 → 各類 ETF 偏離淨值超過 1% 的天數比例；下半部(完整報告，要登入)：報告 Markdown，
   圖片 ![說明](premium/xxx.png) 依 JSON 重畫(PREMIUM_FIGS)，套利流程是手繪的靜態圖 assets/img/etf-premium-arbitrage.png */
(() => {
  const { esc } = LTETF;
  const PRE = 'var(--amber)', DIS = 'var(--sec)';               // 溢價(正) / 折價(負)、國內股票 / 其他
  const pc = (v, n = 2) => (v > 0 ? '+' : '') + v.toFixed(n) + '%';
  const sign = v => v >= 0 ? PRE : DIS;
  const ARB_IMG = '<img src="assets/img/etf-premium-arbitrage.png" alt="自營商怎麼把價格拉回淨值：溢價時申購 ETF 在市場賣出，折價時在市場買進 ETF 交給投信贖回，各賺約 2 元" style="display:block;width:100%;height:auto;border-radius:8px;">';
  const SHORT = { '槓桿反向、期貨': '槓反、期貨', 國內主題型: '國內主題', 國內市值型: '國內市值', 國內主動式: '國內主動' };

  // 報告(Markdown)：同 ETF研究(research.js)，## → h3、### → h4；圖片換成依 JSON 畫的圖
  function md(src) {
    const box = document.createElement('div');
    src = src.replace(/^!\[([^\]]*)\]\(([^()\s]+\.png)\)[ \t]*$/gm, (_, cap, f) => `
<figure class="md-fig twr-fig"><div data-fig="${esc(f)}"></div><figcaption>${esc(cap)}</figcaption></figure>
`);
    box.innerHTML = marked.parse(src);
    LT.mdTables(box);
    const retag = (s, tagName, c) => box.querySelectorAll(s).forEach(h => { const e = document.createElement(tagName); e.className = c; e.innerHTML = h.innerHTML; h.replaceWith(e); });
    retag('h3', 'h4', 'md-h3');
    retag('h2', 'h3', 'md-h2');
    box.querySelectorAll('a').forEach(a => { if (!/^https?:/.test(a.getAttribute('href') || '')) a.replaceWith(...a.childNodes); });
    return box.innerHTML;
  }

  // 各類 ETF：近 3 年收盤偏離淨值超過 ±1% 的天數比例(各類中位數)；國內股票用 ETF 區的主題色
  function byType(div, B, legend) {
    const T = B.by_type, dom = t => t.startsWith('國內');
    LTChart.bars(div, { x: T.types, xAll: true, xFmt: v => SHORT[v] || v, height: 260, label: '收盤折溢價超過 ±1% 的天數比例(各類中位數)',
      yFmt: v => v.toFixed(0) + '%', tipFmt: (s, v, i) => `${T.types[i]}：${v.toFixed(1)}%(${T.n[i]} 檔)`,
      series: [{ name: '天數比例', y: T.v, colors: T.types.map(t => dom(t) ? DIS : PRE), color: PRE }] });
    const html = LTChart.legend([{ name: '國內股票', color: DIS }, { name: '其他', color: PRE }])
      + `<p class="note">近 3 年(${T.from.slice(0, 7).replace('-', '/')}～${B.asof.slice(0, 7).replace('-', '/')})每檔算一個比例，取同類的中位數；0050 是 ${T.b0050.toFixed(1)}%。國外股票的數字大多是時差造成的。</p>`;
    if (legend) legend.innerHTML = html; else div.insertAdjacentHTML('afterend', html);
  }

  const PREMIUM_FIGS = {
    '各類ETF.png': (div, B) => byType(div, B),
    '套利流程.png': div => { div.innerHTML = ARB_IMG; },
    '美股時差.png': (div, B) => {
      const U = B.us;
      LTChart.bars(div, { x: U.x, xAll: true, xFmt: v => v, height: 260, xLabel: '當天晚上美股(S&P 500)的漲跌', label: '台股收盤的平均折溢價',
        yFmt: v => pc(v, 0), tipFmt: (s, v, i) => `${pc(v)}(${U.obs[i].toLocaleString()} 筆)`, refY: [{ y: 0 }],
        series: [{ name: '平均折溢價', y: U.v, colors: U.v.map(sign), color: PRE }] });
      div.insertAdjacentHTML('afterend', `<p class="note">2018 年以來 ${U.n_etf} 檔美股 ETF；淨值用美股當晚收盤價計算，台股下午收盤時還不知道。</p>`);
    },
    '剛掛牌.png': (div, B) => {
      const N = B.newlist;
      LTChart.bars(div, { x: N.x, xAll: true, xFmt: v => v, height: 240, label: '平均收盤折溢價',
        yFmt: v => pc(v, 1), tipFmt: (s, v) => pc(v), refY: [{ y: 0 }], series: [{ name: '平均折溢價', y: N.v, colors: N.v.map(sign), color: PRE }] });
      div.insertAdjacentHTML('afterend', `<p class="note">2018 年以後掛牌的股票型 ETF，${N.n_etf} 檔；第一天收在溢價的比例 ${(N.pos1 * 100).toFixed(0)}%。</p>`);
    },
    '除息前後.png': (div, B) => {
      const E = B.exdiv, ss = [{ name: '國內市值型', color: PRE, width: 2, y: E['國內市值型'] }, { name: '國內高股息', color: DIS, width: 2, y: E['國內高股息'] }];
      LTChart.line(div, { x: E.x, xType: 'num', xFmt: v => (v > 0 ? '+' : '') + v, height: 260, xLabel: '距離除息日的交易日', label: '平均收盤折溢價',
        yFmt: v => pc(v, 2), tipFmt: (s, v) => `${s.name}：${pc(v, 3)}`, refY: [{ y: 0 }], refX: [{ x: 0 }], series: ss });
      div.insertAdjacentHTML('afterend', LTChart.legend(ss) + `<p class="note">2018 年以來國內市值型 ${E.n['國內市值型']} 次、高股息 ${E.n['國內高股息']} 次除息；0 = 除息日，−1 = 除息前最後一天。</p>`);
    },
    '漲跌日.png': (div, B) => {
      const C = B.crash, y = C.share.map(v => v * 100);
      LTChart.bars(div, { x: C.x, xAll: true, xFmt: v => v, height: 250, xLabel: '加權指數當天的漲跌', label: '收盤是溢價的比例',
        yMin: 0, yFmt: v => v.toFixed(0) + '%', tipFmt: (s, v, i) => `收在溢價 ${v.toFixed(0)}%，平均折溢價 ${pc(C.mean[i])}(${C.days[i].toLocaleString()} 天)`,
        series: [{ name: '收在溢價的比例', y, colors: C.x.map(x => x.includes('3%以上') ? PRE : DIS), color: PRE }] });
      div.insertAdjacentHTML('afterend', `<p class="note">2008 年以來國內股票 ETF(${C.n_etf} 檔)，每天先算收盤是溢價的比例，再依加權指數漲跌分組平均。</p>`);
    },
  };

  LTETF.pages.premium = {
    async run(el, ctx) {
      el.innerHTML = `<div class="panel"><div class="page-loading"><span class="spinner"></span>載入中…</div></div>`;
      let B, full;
      try {
        ({ data: B, full } = await LT.loadReport('etf_premium', 'premium.json'));
      } catch (e) {
        if (ctx.alive()) el.innerHTML = `<div class="panel"><p class="mute">研究資料尚未產生：${esc(e.message)}</p></div>`;
        return;
      }
      if (!ctx.alive()) return;
      el.innerHTML = `
        ${LT.brief({ hero: !full && B.hero ? md(B.hero) : '', chart: full ? '' : 'epBrief', items: [
          ['折溢價是什麼', 'ETF 有兩個價格：淨值是手上資產實際值多少錢，市價是你在交易所買賣的價格。市價比淨值高叫溢價(買貴了)，比淨值低叫折價。'],
          ['誰把價格拉回來', '價格偏離淨值時，自營商可以向投信申購或贖回 ETF 賺價差，一直這樣做，價格就被拉回淨值附近。'],
          ['怎麼看', '用每天的收盤價和淨值比較，看哪些 ETF、哪些時候比較容易偏離。'],
          ['期間', `${B.start.slice(0, 7).replace('-', '/')}～${B.asof.slice(0, 7).replace('-', '/')}，${B.n_etf} 檔 ETF(含已下市)。`]] })}
        ${full ? `<div class="panel"><h3>研究報告</h3><div class="doc">${md(B.report)}</div></div>` : LT.reportLock()}`;
      if (!full) {   // 訪客：只有上半部(先講結論的圖＋手繪套利流程)；登入的人這兩張圖在報告裡
        byType(el.querySelector('#epBrief'), B, el.querySelector('#epBriefLegend'));
        el.querySelector('#epBriefLegend').insertAdjacentHTML('afterend', `<div style="margin-top:16px;">${ARB_IMG}</div>`);
        return;
      }
      el.querySelectorAll('.twr-fig [data-fig]').forEach(div => {
        const f = PREMIUM_FIGS[div.dataset.fig.split('/').pop()];
        if (f) f(div, B); else div.parentElement.remove();
      });
    },
  };
})();
