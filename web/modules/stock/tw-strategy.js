/* 股票 · 台股 · 策略：台股策略回測(資料集 tw_strategy，pipeline/tw_strategy/update.py，資料來自本機 PostgreSQL 的台股日資料)
   目錄頁(LT.catalog)：依做多、做空分組的策略卡片，點進去是單一策略；淨值已在 pipeline 依整數股與交易成本算好，網頁端只做：扣借券費(做空，可調整)、計算績效統計與畫圖(版型同美股策略 us-strategy.js)。
   新增策略：pipeline 加一種選股規則，這裡的 STRATS 加一筆 */
(() => {
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const STRATS = [
    { key: 'lv10', name: '低波動 10 檔', short: '過去半年波動最小的 10 檔，等權重', idea: '低波動異常：波動小的股票，長期風險調整後報酬不一定比較差。', color: 'var(--amber)' },
    { key: 'lv10p', name: '低波動 10%', short: '過去半年波動最小的 10%(約一百多檔)，等權重', idea: '同樣的規則、持股分散到一百多檔，降低個股風險。', color: 'var(--up)' },
  ];
  const BENCH = [
    { key: 'b0050', name: '0050 買進持有', short: '元大台灣50(含股息再投入)，比較基準', color: 'var(--blue)' },
    { key: 'ew', name: '全部合格股票等權重', short: '每月把所有符合流動性條件的股票等權重買進(本回測自算)', color: '#94a3b8' },
  ];
  const VIEW_KEY = 'lt.twView';
  const COST_NOTE = '績效都已扣除交易成本：手續費 0.1425% 打 3 折(買賣都收)、證交稅 0.3%(賣出時收，同一天進出的當沖 0.15%)、滑價買賣各一個升降單位(依成交價的級距)。';
  const MONEY_NOTE = '本金 100 萬元，每筆進場金額除以進場價(含滑價與手續費)無條件捨去到整數股，剩下的錢留在現金(不計利息)。';
  const pct = (v, d = 2) => Number.isFinite(v) ? (v > 0 ? '+' : '') + (v * 100).toFixed(d) + '%' : '—';
  const cls = v => v > 0 ? 'up' : v < 0 ? 'down' : '';
  const isStrat = k => k === 'ew' || STRATS.some(s => s.key === k);   // 有換股的組合
  const meta = k => STRATS.find(s => s.key === k) || BENCH.find(s => s.key === k);
  const short = k => meta(k).name;
  const LOG_TICKS = [0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500];
  const mulFmt = v => v >= 10 ? v.toFixed(0) + '×' : v >= 1 ? (+v.toFixed(1)) + '×' : (+v.toFixed(2)) + '×';

  /* 淨值的績效統計(淨值已扣成本)；ddDays = 最長連續回撤天期(從前一個高點跌下來到重新站回高點的交易日數，還沒站回就算到最後一天) */
  function stats(nav) {
    const r = []; for (let i = 1; i < nav.length; i++) r.push(nav[i] / nav[i - 1] - 1);
    const yrs = r.length / 252, cagr = nav[nav.length - 1] ** (1 / yrs) - 1;
    const m = r.reduce((a, b) => a + b, 0) / r.length, vol = Math.sqrt(r.reduce((a, b) => a + (b - m) ** 2, 0) / (r.length - 1) * 252);
    const down = Math.sqrt(r.reduce((a, b) => a + Math.min(b, 0) ** 2, 0) / r.length * 252);   // 下檔波動：只算虧損的日子(目標報酬 0)
    let peak = -Infinity, mdd = 0, run = 0, ddDays = 0;
    nav.forEach(x => { if (x >= peak) { peak = x; run = 0; } else ddDays = Math.max(ddDays, ++run); mdd = Math.min(mdd, x / peak - 1); });
    return { ret: cagr, vol, sharpe: cagr / vol, sortino: cagr / down, mdd, ddDays, mult: nav[nav.length - 1] };
  }
  /* 交易統計：net = 每筆扣成本後的報酬(已出場)，days = 每筆持有交易日數，npos = 每日持有檔數(只算有部位的日子) */
  function tradeStats(net, days, npos) {
    const s = net.slice().sort((a, b) => a - b), n = s.length, held = npos.filter(v => v > 0);
    const mean = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
    return { n, win: net.filter(v => v > 0).length / Math.max(1, n), mean: mean(net), median: n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : NaN,
      days: mean(days), pos: mean(held), heldPct: held.length / Math.max(1, npos.length) };
  }

  /* ---------- 共用：台股策略一律和 0050 比較 ---------- */
  const beat = (v, b, hi = true) => (hi ? v > b : v < b) ? 'beat' : '';
  const card = (v, label, sub, c = '', key = false) => `<div class="stat${key ? ' key' : ''}"><div class="v ${c}">${v}</div><div class="l">${label}${sub ? `<br>${sub}` : ''}</div></div>`;
  const heat = (v, beatIt) => { const c = v >= 0 ? 'var(--up)' : 'var(--down)', a = Math.min(55, Math.abs(v) * 110);
    return `<td class="${beatIt ? 'beat' : ''}" style="background:color-mix(in srgb, ${c} ${a.toFixed(0)}%, transparent)">${pct(v, 1)}</td>`; };
  const totalRet = x => pct(x.mult - 1, 0);
  // key = 手機精簡版預設顯示的卡片(勝率、總報酬、年化報酬、最大回撤)
  // 勝率(有交易統計 t 時，單獨一張放最前面)、總報酬、年化報酬、年化波動、夏普值、索提諾比率、最大回撤、最長連續回撤天期(x = 策略，S = 0050，皆為 stats() 的結果)
  const winCard = t => card(`${(t.win * 100).toFixed(1)}%`, '勝率', '', t.win >= 0.5 ? 'up' : '', true);
  const vs0050Cards = (x, S, t) => [
    t ? winCard(t) : '',
    card(totalRet(x), '總報酬', `0050：${totalRet(S)}`, `${cls(x.mult - 1)} ${beat(x.mult, S.mult)}`, true),
    card(pct(x.ret), '年化報酬', `0050：${pct(S.ret)}`, `${cls(x.ret)} ${beat(x.ret, S.ret)}`, true),
    card((x.vol * 100).toFixed(1) + '%', '年化波動', `0050：${(S.vol * 100).toFixed(1)}%`, beat(x.vol, S.vol, false)),
    card(x.sharpe.toFixed(2), '夏普值', `0050：${S.sharpe.toFixed(2)}`, beat(x.sharpe, S.sharpe)),
    card(x.sortino.toFixed(2), '索提諾比率', `0050：${S.sortino.toFixed(2)}`, beat(x.sortino, S.sortino)),
    card(pct(x.mdd, 1), '最大回撤', `0050：${pct(S.mdd, 1)}`, `down ${beat(x.mdd, S.mdd)}`, true),
    card(`${x.ddDays} 天`, '最長連續回撤', `0050：${S.ddDays} 天`, beat(x.ddDays, S.ddDays, false)),
  ].join('');
  // 交易筆數、每筆平均報酬、每筆中位數報酬、平均一天持有檔數、平均一檔持倉天期(t = tradeStats() 的結果；勝率在 vs0050Cards 的第一張)
  const tradeCards = t => [
    card(`${t.n.toLocaleString()} 筆`, '交易筆數', '已出場'),
    card(pct(t.mean), '每筆平均報酬', '扣成本', cls(t.mean)),
    card(pct(t.median), '每筆中位數報酬', '扣成本', cls(t.median)),
    card(`${t.pos.toFixed(1)} 檔`, '平均一天持有檔數', t.heldPct < 0.995 ? `只算有部位的日子(占 ${(t.heldPct * 100).toFixed(0)}%)` : '每天都有部位'),
    card(`${t.days.toFixed(1)} 天`, '平均一檔持倉天期', '交易日'),
  ].join('');
  const STAT_NOTE = '夏普值 = 年化報酬 ÷ 年化波動；索提諾比率 = 年化報酬 ÷ 年化下檔波動(只計虧損日，上漲的波動不算風險)；無風險利率以 0 計。最長連續回撤 = 淨值從前一個高點跌下來、到重新站回高點經過的交易日數(還沒站回就算到最新一天)。';
  const vs0050Txt = (from, to, x, S) => `${from.replace(/-/g, '/')} 到 ${to.replace(/-/g, '/')}，總報酬 ${totalRet(x)}(0050 ${totalRet(S)})，年化報酬${x.ret > S.ret ? '高於' : '低於'} 0050；最大回撤 ${pct(x.mdd, 1)}(0050 ${pct(S.mdd, 1)})`;
  /* 每年報酬：d = 日期，i0 = 期初位置，a、b = 從期初開始的淨值(策略、0050)；回傳 [{ yr, r, b, label }] */
  function yearTable(d, i0, a, b) {
    const rows = [], asof = d[d.length - 1];
    for (let i = 1, k = 0; i < a.length; i++) {
      const day = d[i0 + i], nx = d[i0 + i + 1];
      if (nx && nx.slice(0, 4) === day.slice(0, 4)) continue;
      const yr = day.slice(0, 4), partial = !nx || (k === 0 && !d[i0 + 1].slice(5).startsWith('01'));
      rows.push({ yr, r: a[i] / a[k] - 1, b: b[i] / b[k] - 1,
        label: yr + (partial ? `<br><small class="mute">${yr === asof.slice(0, 4) ? '至 ' + asof.slice(5).replace('-', '/') : d[i0 + 1].slice(5).replace('-', '/') + ' 起'}</small>` : '') });
      k = i;
    }
    return rows;
  }
  /* 累積報酬(上)與回撤(下)畫在同一張圖：navs = { key: 淨值 }，meta = { key: { name, color } }，main = 主角(線條較粗)；xFmt 可省略(預設只標年份)
     縱軸刻度由圖左上角的「對數｜一般」切換(LTChart，全站共用) */
  function navCharts({ d, i0, navs, meta, main, chart, legend, xFmt: xf }) {
    const keys = Object.keys(meta), n = navs[keys[0]].length;
    const step = Math.max(1, Math.floor(n / 700)), idx = [];
    for (let i = 0; i < n; i += step) idx.push(i);
    if (idx[idx.length - 1] !== n - 1) idx.push(n - 1);
    const xs = idx.map(i => d[i0 + i]), xFmt = xf || ((v, tip) => tip ? v : v.slice(0, 4));
    const D = Object.fromEntries(keys.map(k => { let pk = -Infinity; return [k, navs[k].map(v => { pk = Math.max(pk, v); return v / pk - 1; })]; }));
    LTChart.line(chart, log => ({ x: xs, xType: 'date', label: '累積報酬與回撤', title: '報酬', height: 320, xFmt,
      yFmt: log ? v => mulFmt(10 ** v) : v => mulFmt(v), tipFmt: log ? (s, v) => pct(10 ** v - 1, 1) : (s, v) => pct(v - 1, 1),
      yTicks: log ? () => LOG_TICKS.map(Math.log10) : undefined, refY: [{ y: log ? 0 : 1 }],
      series: keys.map(k => ({ name: meta[k].name, color: meta[k].color, width: k === main ? 2.6 : 1.5, y: idx.map(i => log ? Math.log10(navs[k][i]) : navs[k][i]) })),
      lower: { height: 130, label: '回撤', yMax: 0, fill: true, yFmt: v => (v * 100).toFixed(0) + '%', tipFmt: (s, v) => (v * 100).toFixed(1) + '%',
        series: keys.map(k => ({ name: meta[k].name + ' 回撤', color: meta[k].color, width: k === main ? 1.6 : 1.2, y: idx.map(i => D[k][i]) })) } }));
    legend.innerHTML = LTChart.legend(keys.map(k => meta[k]));
  }

  // 策略清單(依做多 / 做空分組)：新增策略時在 strats 加一筆(run = 畫面函式)，尚未完成的設 soon: true(卡片顯示「努力建置中」)
  const SIDES = [
    { key: 'long', name: '做多', desc: '買進股票，賺上漲的錢', strats: [
      { key: 'lowvol', name: '低波動選股', desc: '每月挑選過去一段時間波動最小的股票，持有到下次換股', summary: '波動和回撤都比 0050 低，但報酬遠遠落後 0050', run: (...a) => lowvol(...a),
        topics: ['總覽比較', ...STRATS.map(s => s.name)] },   // 後台熱門主題列出的子項目(同策略頁裡的分頁)
      { key: 'rev20', name: '月營收年增率長期以來第一次破20%', desc: '營收年增率長期以來第一次大幅成長，買進分點少、少數分點集中買超時，隔天開盤買進，設有停損、短線持有', summary: '營收剛轉強、少數分點集中買進的公司短線做多，總報酬贏過 0050，但交易少、持股集中', run: eventStrat('rev20') },
      { key: 'boss', name: '老闆回頭發動了', desc: '外資連賣後轉買、賣出的券商分點比買進的多，融資與融券同時增加時，隔天開盤買進，設有停利停損、短線持有', summary: '外資回頭、籌碼集中的股票短線做多，總報酬贏過 0050，但回測從 2020 年才開始', run: eventStrat('boss') },
      { key: 'margin', name: '融資都沒退，算我輸嗎', desc: '條件不公開的短線做多策略，和 0050 比較報酬與風險', summary: '條件不公開的短線做多策略', locked: true, run: eventStrat('margin') },
    ] },
    { key: 'short', name: '做空', desc: '放空股票，賺下跌的錢', strats: [
      { key: 'against', name: '大盤跌個股逆勢漲就是欠踹', desc: '大盤大跌時逆勢大漲、借券賣出創新高的股票，隔天開盤放空、當天收盤回補', summary: '隔天放空、當天回補能賺到錢，但總報酬遠輸 0050', run: eventStrat('against') },
    ] },
  ];

  // 目錄頁(LT.catalog)：做多、做空、處置股(disposition.js 的 LTDisp)、隔日沖分組，點進去是單一策略或研究(網址 stock/tw-strategy/<項目>)
  const D = window.LTDisp;
  LT.catalog({
    section: 'stock', group: '台股', key: 'tw-strategy', name: '策略', title: '台股策略',
    desc: '做多、做空，以及處置股、隔日沖的策略與研究，一律與買進持有 0050 比較報酬與風險', report: true,
    list: true,   // 條列：處置股介紹不是研究(沒有 summary)，寫 desc
    groups: [
      ...SIDES.map(sd => ({ name: sd.name, desc: sd.desc, items: sd.strats.map(f => ({
        key: f.key, name: f.name, desc: f.desc, summary: f.summary, locked: f.locked, run: f.run, topics: f.topics,
      })) })),
      ...(D ? [{ name: D.name, desc: D.desc, items: D.items }] : []),
      { name: '隔日沖', desc: '今日買進、隔日賣出的短線交易', items: [
        { key: 'overnight', name: '隔日沖', desc: '隔日沖券商分點進出與個股隔日表現', soon: true },
      ] },
    ],
  });

  /* ---------- 低波動選股 ---------- */
  async function lowvol(el, ctx) {
    el.innerHTML = `<div id="twBody"><div class="panel"><div class="page-loading"><span class="spinner"></span>載入中…</div></div></div>`;
    let B, full;
    try { ({ data: B, full } = await LT.loadReport('tw_strategy', 'backtest.json')); }
    catch (e) { if (ctx.alive()) el.querySelector('#twBody').innerHTML = `<div class="panel"><p class="mute">回測資料尚未產生：${esc(e.message)}</p></div>`; return; }
    if (!ctx.alive()) return;
    const P = B.params || {};   // 參數只在完整報告裡用到(訪客的精簡版沒有)
    let view = 'all';
    const tabs = LT.tabs({ cls: 'tw-tabs', remember: VIEW_KEY, view: ctx.view, onChange: k => { view = k; draw(); },
      items: [{ key: 'all', name: '總覽比較', desc: '兩種低波動組合與 0050 並列' }, ...STRATS.map(s => ({ key: s.key, name: s.name, desc: s.short }))] });

    // 精簡版(先講結論、策略說明、累積報酬圖) → 報告(CLAUDE.md「研究報告」)：一、研究目的 → 二、資料處理 → 三、研究方法 → 四、實證結果與分析 → 五、結論
    el.querySelector('#twBody').innerHTML = `
      ${LT.brief({ updated: 'tw_strategy', hero: '<blockquote><p id="twHero"></p></blockquote>', stats: 'twBriefStats', chart: 'twBrief', recent: 'twRecent', items: [
        ['邏輯', '波動小的股票不一定賺得比較少：每月挑過去一段時間漲跌最平穩的股票，等權重持有，想用較小的起伏賺到報酬。'],
        ['進出場', '每月最後一個交易日收盤後選股，隔天開盤換股：先賣出落選的、再買進新入選的。'],
        ['停利停損', '不設停利停損，到下次換股才調整。'],
        ['持有期間', '到下次換股為止(每月換股)。']] })}
      ${!full ? LT.reportLock() : `<div class="panel">
        <div class="doc">
          <h3 class="md-h2">一、研究目的</h3>
          <p>研究上常說「低波動異常」：波動小的股票，長期報酬不一定比較差，風險調整後反而更好。這份回測要看：在台股每月挑出波動最小的股票，報酬和風險跟買進持有 0050 比起來如何？</p>
          <h3 class="md-h2">二、資料處理</h3>
          <ul>
            <li><b>範圍</b>：上市櫃普通股(不含 ETF、存託憑證)，包含期間內已下市櫃的公司；持有期間下市，以最後收盤價轉為現金(不計利息)。</li>
            <li><b>流動性條件</b>：選股日當天有成交、過去半年至少 ${P.min_traded * 100}% 的日子有成交、每日成交金額中位數至少 ${(P.min_value / 1000).toFixed(0)} 百萬元。沒成交的日子價格不變，這種股票的波動「看起來」很低，不加條件會選到一堆幾乎買不到的冷門股。</li>
            <li><b>報酬</b>：用還原股價計算(含現金股利再投入)，0050 採股息再投入、期初以整數股買進後持有。</li>
            <li><b>期間</b>：資料從 2016 年 1 月開始，需要先累積半年的資料計算波動，回測從 ${esc(B.m[0].start)} 開始到最新交易日。</li>
          </ul>
          <h4 class="md-h3">每月合格股票數</h4>
        </div>
        <div id="twCov"></div>
        <div class="doc">
          <h3 class="md-h2">三、研究方法</h3>
          <ul>
            <li><b>選股</b>：每月最後一個交易日收盤後，計算每檔普通股過去 ${P.lookback} 個交易日(約半年)<b>5 日報酬的標準差</b>，由小到大排序，取最小的 ${P.top_n} 檔或 ${P.top_pct * 100}%，等權重。</li>
            <li><b>進出場</b>：下一個交易日<b>開盤</b>先賣出不再入選的股票、再買進新入選的股票，持有到下個月第一個交易日開盤換股。</li>
            <li><b>資金分配</b>：每檔的目標金額 = 換股前一天收盤的總資產 ÷ 選到的檔數(低波動 10 檔每檔 10%、低波動 10% 每檔約 1%)；續抱的股票也調整到目標金額(多的賣掉、少的補買)。持有期間不再平衡，權重隨股價漂移。</li>
            <li><b>漲跌停與沒有成交</b>：以原始價格判斷。要賣出時開盤是跌停價或當天沒有成交，視為賣不掉，延到下一個交易日開盤再賣(可能連續延後)；要買進時開盤是漲停價或沒有成交，延後一天，隔天仍買不到就放棄，這個月少一檔、資金留在現金。續抱股票的調整當天做不到就不調整。</li>
          </ul>
          <p class="note">${COST_NOTE}${MONEY_NOTE}</p>
        </div>
      </div>
      <h2 class="sec-h">四、實證結果與分析</h2>
      <div class="panel">
        ${tabs.html}
      </div>
      <div id="twView"></div>
      <div class="panel">
        <div class="doc">
          <h3 class="md-h2" style="margin-top:4px;">五、結論</h3>
          <ul id="twConcl"></ul>
          <p><b>限制</b>：仍未計入處置股的分盤交易、零股與整股的價差；換股以開盤價(加減一個升降單位)成交，實際成交價可能不同。歷史回測不代表未來。</p>
        </div>
      </div>`}`;

    const $ = s => el.querySelector(s);
    // 淨值已在 pipeline 扣除成本，期間固定為資料開始到最新交易日(期初 = 第一個選股日收盤)
    const calc = () => {
      const i0 = 0, M = B.m, navs = {}, st = {}, ts = {};
      [...STRATS, ...BENCH].forEach(s => { navs[s.key] = B.nav[s.key]; st[s.key] = stats(navs[s.key]); });
      Object.entries(B.tstat).forEach(([k, t]) => { const np = B.npos[k].slice(1), held = np.filter(v => v > 0);
        ts[k] = { ...t, pos: held.reduce((a, b) => a + b, 0) / Math.max(1, held.length), heldPct: held.length / Math.max(1, np.length) }; });
      const mIdx = M.map(m => B.d.indexOf(m.start) - 1 - i0).concat([B.d.length - 1 - i0]);
      const mret = k => mIdx.slice(0, -1).map((a, j) => navs[k][mIdx[j + 1]] / navs[k][a] - 1);
      const turnAvg = k => M.slice(1).reduce((a, m) => a + m.turn[k], 0) / Math.max(1, M.length - 1);
      return { i0, M, navs, st, ts, mret, bQ: mret('b0050'), turnAvg };
    };
    const periodTxt = C => `${B.d[C.i0 + 1].replace(/-/g, '/')} 到 ${B.asof.replace(/-/g, '/')}`;

    function charts(C, keys, ddKeys, main) {
      const { i0, navs } = C;
      const step = Math.max(1, Math.floor((B.d.length - i0) / 700)), idx = [];
      for (let i = 0; i < B.d.length - i0; i += step) idx.push(i);
      if (idx[idx.length - 1] !== B.d.length - 1 - i0) idx.push(B.d.length - 1 - i0);
      const xs = idx.map(i => B.d[i0 + i]), xFmt = (d, tip) => tip ? d : d.slice(0, 4);
      const dd = k => { let pk = -Infinity; return navs[k].map(v => { pk = Math.max(pk, v); return v / pk - 1; }); };
      const D = Object.fromEntries(ddKeys.map(k => [k, dd(k)]));
      LTChart.line($('#twChart'), log => ({ x: xs, xType: 'date', label: '累積報酬與回撤', title: '報酬', height: 320, xFmt,
        yFmt: log ? v => mulFmt(10 ** v) : v => mulFmt(v), tipFmt: log ? (s, v) => pct(10 ** v - 1, 1) : (s, v) => pct(v - 1, 1),
        yTicks: log ? () => LOG_TICKS.map(Math.log10) : undefined, refY: [{ y: log ? 0 : 1 }],
        series: keys.map(k => ({ name: meta(k).name, color: meta(k).color, width: k === main ? 2.6 : 1.5, dash: k === 'ew' ? '5 4' : undefined,
          y: idx.map(i => log ? Math.log10(navs[k][i]) : navs[k][i]) })),
        lower: { height: 130, label: '回撤', yMax: 0, fill: true, yFmt: v => (v * 100).toFixed(0) + '%', tipFmt: (s, v) => (v * 100).toFixed(1) + '%',
          series: ddKeys.map(k => ({ name: meta(k).name + ' 回撤', color: meta(k).color, width: k === main ? 1.6 : 1.2, y: idx.map(i => D[k][i]) })) } }));
      $('#twLegend').innerHTML = LTChart.legend(keys.map(meta));
    }
    /* 每年報酬：每年最後一個交易日的淨值比 */
    function yearRows(C, keys) {
      const { i0, navs } = C, ends = [], rows = [];
      for (let i = 0; i < B.d.length - i0; i++) {
        const yr = B.d[i0 + i].slice(0, 4), nx = B.d[i0 + i + 1];
        if (!nx || nx.slice(0, 4) !== yr) ends.push({ yr, i });
      }
      ends.forEach((e, j) => {
        if (e.i === 0) return;   // 期初就是年底(起點為年初時)
        const a = j ? ends[j - 1].i : 0;
        rows.push({ yr: e.yr, partial: (!B.d[i0 + e.i + 1] && !B.d[i0 + e.i].endsWith('12-31')) || a === 0 && !B.d[i0 + 1].slice(5).startsWith('01'),
          r: Object.fromEntries(keys.map(k => [k, navs[k][e.i] / navs[k][a] - 1])) });
      });
      return rows;
    }
    const yrLabel = (C, r) => `${r.yr}${r.partial ? `<br><small class="mute">${r.yr === B.asof.slice(0, 4) ? '至 ' + B.asof.slice(5).replace('-', '/') : B.d[C.i0 + 1].slice(5).replace('-', '/') + ' 起'}</small>` : ''}`;
    const chartBlock = title => `
      <h4>${title}</h4>
      <div id="twChart"></div>
      <div id="twLegend"></div>
      <p class="note">上方為累積報酬(期初 = 1)，下方為回撤(從前一個高點下跌的幅度)，已扣除交易成本。對數刻度下，同樣的垂直距離代表同樣的報酬率(例如 1→2 和 5→10 都是翻倍)。</p>`;

    /* ---------- 總覽比較 ---------- */
    function renderAll(C) {
      const { st, ts, mret, bQ, turnAvg } = C, S = st.b0050;
      const row = (s, strat) => { const x = st[s.key];
        const mr = strat ? mret(s.key) : null, w = mr ? mr.filter((v, j) => v > bQ[j]).length / mr.length : null;
        return `<tr class="${strat ? 'click' : 'allrow'}" ${strat ? `data-go="${s.key}"` : ''}><td>${esc(s.name)}</td><td style="text-align:left">${esc(s.short)}</td>
          <td>${ts[s.key] ? `${(ts[s.key].win * 100).toFixed(0)}%` : '—'}</td><td class="${cls(x.ret)} ${strat ? beat(x.ret, S.ret) : ''}">${pct(x.ret)}</td><td class="${strat ? beat(x.vol, S.vol, false) : ''}">${(x.vol * 100).toFixed(1)}%</td>
          <td class="${strat ? beat(x.sharpe, S.sharpe) : ''}">${x.sharpe.toFixed(2)}</td><td class="${strat ? beat(x.sortino, S.sortino) : ''}">${x.sortino.toFixed(2)}</td><td class="down ${strat ? beat(x.mdd, S.mdd) : ''}">${pct(x.mdd, 1)}</td><td class="${strat ? beat(x.ddDays, S.ddDays, false) : ''}">${x.ddDays} 天</td>
          <td class="${cls(x.mult - 1)}">${totalRet(x)}</td><td>${ts[s.key] ? `${ts[s.key].n.toLocaleString()} 筆` : '—'}</td><td class="${ts[s.key] ? cls(ts[s.key].mean) : ''}">${ts[s.key] ? `${pct(ts[s.key].mean, 1)} / ${pct(ts[s.key].median, 1)}` : '—'}</td><td>${ts[s.key] ? `${ts[s.key].pos.toFixed(0)} 檔 / ${ts[s.key].days.toFixed(0)} 天` : '—'}</td><td>${w == null ? '—' : (w * 100).toFixed(0) + '%'}</td><td>${isStrat(s.key) ? (turnAvg(s.key) / 2 * 100).toFixed(0) + '%' : '—'}</td></tr>`; };
      const keys = [...STRATS.map(s => s.key), 'b0050', 'ew'], rows = yearRows(C, keys);
      const wins = k => rows.filter(r => r.r[k] > r.r.b0050).length;
      const E = st.ew, lv = st.lv10p;
      const topInd = (P, n) => { const c = {}; P.forEach(p => { const k = (p[2] || '其他').replace(/^OTC/, '').replace(/類$/, ''); c[k] = (c[k] || 0) + 1; });
        return Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => esc(k)).join('、'); };
      $('#twView').innerHTML = `
        <div class="panel">
          <h3>低波動 vs 0050</h3>
          <div class="tablewrap"><table class="stattable us-strat"><thead><tr><th>組合</th><th>選股規則</th><th>勝率</th><th>年化報酬</th><th>年化波動</th><th>夏普值</th><th>索提諾比率</th><th>最大回撤</th><th>最長連續回撤</th><th>總報酬</th><th>交易筆數</th><th>每筆平均 / 中位數報酬</th><th>平均持有檔數 / 持倉天期</th><th>贏 0050 的月數</th><th>每月換手率(單邊)</th></tr></thead>
            <tbody>${STRATS.map(s => row(s, true)).join('')}${BENCH.map(s => row(s, false)).join('')}</tbody></table></div>
          <p class="note">粗體底線表示優於 0050；點選策略列可切換到該策略的分析。${STAT_NOTE}換手率(單邊) = 每月賣出加買進金額占資產比例的一半。一筆交易 = 一檔股票從買進到全部賣出(中間的調整併在同一筆)；報酬 = 收回金額 ÷ 投入金額 − 1(扣成本)，持倉天期以交易日計。</p>
          <ul class="insight">
            <li>${periodTxt(C)}，0050 年化 ${pct(S.ret)}、年化波動 ${(S.vol * 100).toFixed(1)}%、最大回撤 ${pct(S.mdd, 1)}。</li>
            <li><b>波動確實比較低</b>：低波動 10% 的年化波動 ${(lv.vol * 100).toFixed(1)}%，${lv.vol < S.vol ? '低於' : '高於'} 0050；最大回撤 ${pct(lv.mdd, 1)}${lv.mdd > S.mdd ? '，比 0050 淺' : ''}。</li>
            <li>${lv.ret < S.ret ? `<b>報酬落後 0050</b>：0050 總報酬 ${totalRet(S)}、低波動 10% ${totalRet(lv)}。0050 以台積電等大型電子股為主，低波動 10% 目前持股以${topInd(B.picks.lv10p, 3)}為主，${E.ret < S.ret ? '連全部股票等權重也落後 0050，代表這段期間是少數大型權值股領漲' : '漲勢參與得比較少'}。` : `<b>報酬贏過 0050</b>：低波動 10% 總報酬 ${totalRet(lv)}，0050 ${totalRet(S)}。`}</li>
            <li><b>和等權重比</b>：全部合格股票等權重年化 ${pct(E.ret)}、夏普值 ${E.sharpe.toFixed(2)}；低波動 10% 夏普值 ${lv.sharpe.toFixed(2)}，${lv.sharpe > E.sharpe ? '風險調整後比等權重好，低波動因子在台股有一些效果' : '風險調整後也沒有比等權重好，這段期間台股的低波動因子沒有超額報酬'}。</li>
          </ul>
        </div>
        <div class="panel">
          <h3>走勢比較</h3>
          ${chartBlock('累積報酬與回撤')}
          <h4>每年報酬</h4>
          <div class="tablewrap"><table class="stattable us-year"><thead><tr><th>年度</th>${keys.map(k => `<th>${esc(short(k))}</th>`).join('')}</tr></thead><tbody>
            ${rows.slice().reverse().map(r => `<tr><td>${yrLabel(C, r)}</td>${keys.map(k => heat(r.r[k], k !== 'b0050' && r.r[k] > r.r.b0050)).join('')}</tr>`).join('')}
            <tr class="allrow"><td>贏 0050 的年數</td>${keys.map(k => `<td>${k === 'b0050' ? '—' : `${wins(k)} / ${rows.length}`}</td>`).join('')}</tr></tbody></table></div>
          <p class="note">紅色越深代表漲越多、綠色越深代表跌越多；粗體底線表示當年贏過 0050。</p>
        </div>`;
      charts(C, [...STRATS.map(s => s.key), 'b0050', 'ew'], [...STRATS.map(s => s.key), 'b0050'], 'b0050');
      el.querySelectorAll('#twView tr[data-go]').forEach(tr => { tr.onclick = () => tabs.set(tr.dataset.go, { scroll: true }); });
    }

    /* ---------- 單一策略 ---------- */
    function renderOne(C, k) {
      const { st, ts, mret, bQ, turnAvg, M } = C, s = meta(k), x = st[k], S = st.b0050;
      const d = mret(k).map((v, j) => v - bQ[j]), win = d.filter(v => v > 0).length;
      const rows = yearRows(C, [k, 'b0050', 'ew']), yWin = rows.filter(r => r.r[k] > r.r.b0050).length;
      const bi = d.indexOf(Math.max(...d)), wi = d.indexOf(Math.min(...d)), dMean = d.reduce((a, b) => a + b, 0) / d.length;
      const pk = B.picks, picks = pk[k];
      const ind = {}; picks.forEach(p => { ind[p[2] || '其他'] = (ind[p[2] || '其他'] || 0) + 1; });
      const indTop = Object.entries(ind).sort((a, b) => b[1] - a[1]);
      $('#twView').innerHTML = `
        <div class="panel">
          <h3>${esc(s.name)}</h3>
          <p><b>選股規則</b>：每月最後一個交易日收盤後，${esc(s.short)}，隔天開盤進場、持有一個月。<b>想法</b>：${esc(s.idea)}</p>
          <div class="statgrid" style="margin:12px 0;">
            ${vs0050Cards(x, S, ts[k])}
            ${card(`${(win / d.length * 100).toFixed(0)}%`, '贏 0050 的月數', `${win} / ${d.length} 個月，年度 ${yWin} / ${rows.length}`)}
            ${card(`${(turnAvg(k) / 2 * 100).toFixed(0)}%`, '每月換手率(單邊)', '賣出加買進金額的一半')}
            ${tradeCards(ts[k])}
          </div>
          <p class="note">${STAT_NOTE}一筆交易 = 一檔股票從買進到全部賣出(中間的調整併在同一筆)；報酬 = 收回金額 ÷ 投入金額 − 1(扣成本)。</p>
          <ul class="insight">
            <li>${periodTxt(C)}，總報酬 ${totalRet(x)}(0050 ${totalRet(S)})；年化報酬${x.ret > S.ret ? '高於' : '低於'} 0050 ${pct(Math.abs(x.ret - S.ret)).replace('+', '')}，年化波動${x.vol < S.vol ? '低於' : '高於'} 0050(${(x.vol * 100).toFixed(1)}% vs ${(S.vol * 100).toFixed(1)}%)。</li>
            <li>每月平均比 0050 ${dMean >= 0 ? '多' : '少'} ${pct(Math.abs(dMean)).replace('+', '')}；表現最好的一個月 ${M[bi].m} 贏 ${pct(d[bi], 1)}，最差的一個月 ${M[wi].m} 輸 ${pct(d[wi], 1)}。</li>
            <li>最大回撤 ${pct(x.mdd, 1)}，${x.mdd < S.mdd ? `比 0050 的 ${pct(S.mdd, 1)} 更深` : `比 0050 的 ${pct(S.mdd, 1)} 淺：低波動的好處主要在跌勢`}。</li>
          </ul>
        </div>
        <div class="panel">
          <h3>走勢</h3>
          ${chartBlock(`累積報酬與回撤：${esc(short(k))} vs 0050 vs 全部合格股票等權重`)}
          <h4>每年報酬</h4>
          <div class="tablewrap"><table class="stattable us-year"><thead><tr><th>年度</th><th>${esc(short(k))}</th><th>0050</th><th>差距</th><th>全部合格股票等權重</th></tr></thead><tbody>
            ${rows.slice().reverse().map(r => `<tr><td>${yrLabel(C, r)}</td>${heat(r.r[k], r.r[k] > r.r.b0050)}${heat(r.r.b0050, false)}<td class="${cls(r.r[k] - r.r.b0050)}">${pct(r.r[k] - r.r.b0050, 1)}</td>${heat(r.r.ew, false)}</tr>`).join('')}
          </tbody></table></div>
          <p class="note">紅色越深代表漲越多、綠色越深代表跌越多；粗體底線表示當年贏過 0050。</p>
        </div>
        <div class="panel">
          <h3>${pk.entered ? '本月持股' : '下個月持股'}(${esc(pk.signal)} 收盤選股，${picks.length} 檔)</h3>
          <p class="mute">產業分布：${indTop.slice(0, 8).map(([n, c]) => `${esc(n)} ${c}`).join('、')}${indTop.length > 8 ? '…' : ''}</p>
          <div class="tablewrap"><table class="stattable"><thead><tr><th>代號</th><th>名稱</th><th style="text-align:left">產業</th><th>年化波動</th><th>每日成交金額(中位數)</th></tr></thead><tbody>
            ${picks.map(([c, n, i, v, m]) => `<tr><td>${LT.stockLink(c)}</td><td>${esc(n)}</td><td style="text-align:left">${esc(i)}</td><td>${(v * 100).toFixed(1)}%</td><td>${m >= 1 ? m.toFixed(1) + ' 億' : (m * 100).toFixed(0) + ' 百萬'}</td></tr>`).join('')}
          </tbody></table></div>
          <p class="note">資料到 ${esc(B.asof)}，當月合格股票 ${pk.n} 檔。年化波動 = 過去半年 5 日報酬標準差 × √(252/5)。歷史回測不代表未來，這裡的持股只是策略規則的結果，不是投資建議。</p>
        </div>`;
      charts(C, [k, 'b0050', 'ew'], [k, 'b0050'], k);
    }

    // 先講結論與結論：依回測數字產生(資料更新時自動跟著變)
    function conclude(C) {
      const S = C.st.b0050, lv = C.st.lv10p, t10 = C.st.lv10, E = C.st.ew;
      $('#twHero').innerHTML = `<b>先講結論</b>：每月買過去一段時間波動最小的股票，${lv.vol < S.vol ? '波動確實比 0050 低' : '波動沒有比 0050 低'}(年化 ${(lv.vol * 100).toFixed(1)}% vs ${(S.vol * 100).toFixed(1)}%)，`
        + `但總報酬 ${totalRet(lv)}，${lv.mult > S.mult ? '贏過' : '落後'} 0050 的 ${totalRet(S)}(低波動 10%，${periodTxt(C)})。`;
      if (!full) return;
      $('#twConcl').innerHTML = `
        <li><b>風險較低</b>：低波動 10% 年化波動 ${(lv.vol * 100).toFixed(1)}%、最大回撤 ${pct(lv.mdd, 1)}；0050 是 ${(S.vol * 100).toFixed(1)}%、${pct(S.mdd, 1)}。</li>
        <li><b>報酬${lv.mult > S.mult ? '較高' : '落後'}</b>：低波動 10% 總報酬 ${totalRet(lv)}、低波動 10 檔 ${totalRet(t10)}，0050 ${totalRet(S)}；夏普值 ${lv.sharpe.toFixed(2)}、${t10.sharpe.toFixed(2)} vs 0050 ${S.sharpe.toFixed(2)}。</li>
        <li><b>和全部股票等權重比</b>：等權重夏普值 ${E.sharpe.toFixed(2)}，低波動 10% ${lv.sharpe > E.sharpe ? '風險調整後比較好' : '風險調整後沒有比較好'}。</li>`;
    }
    function draw() {
      const C = calc();
      conclude(C);
      if (view === 'all') renderAll(C); else renderOne(C, view);
      LTChart.bars($('#twCov'), { x: C.M.map(m => m.m), label: '合格股票數', height: 180, yMin: 0,
        xFmt: (v, tip) => tip ? v : v.endsWith('-01') ? v.slice(0, 4) : '', yFmt: v => v.toFixed(0), tipFmt: (s, v) => `${v} 檔`,
        series: [{ name: '合格股票數', y: C.M.map(m => m.n), color: 'var(--blue)' }] });
    }
    {   // 精簡版的績效卡片(低波動 10%)與累積報酬圖：兩種低波動組合 vs 0050
      const C0 = calc(), K = [...STRATS.map(s => s.key), 'b0050'];
      $('#twBriefStats').innerHTML = vs0050Cards(C0.st.lv10p, C0.st.b0050, C0.ts.lv10p) + tradeCards(C0.ts.lv10p);
      if (full) {   // 近期明細要登入(訪客的精簡版沒有持股)
      const pk = B.picks, P = pk.lv10p;   // 近期明細：低波動 10% 最新一次選股的持股(波動由小到大)；還沒進場時下個交易日開盤換股，全部框起來
      $('#twRecentNote').textContent = `低波動 10% 的${pk.entered ? '本月持股' : '下個月持股'}：${pk.signal} 收盤選股，共 ${P.length} 檔，波動由小到大排列。${pk.entered ? '' : '框起來的是下個交易日開盤要換進的持股。'}`;
      LT.moreTable($('#twRecent'), ['代號', '名稱', '產業', '年化波動', '每日成交金額(中位數)'],
        P.map(([c, n, i, v, m]) => `<tr${pk.entered ? '' : ' class="next-act"'}><td>${LT.stockLink(c)}</td><td>${esc(n)}${pk.entered ? '' : '<span class="next-tag">下個交易日換股</span>'}</td><td style="text-align:left">${esc(i)}</td><td>${(v * 100).toFixed(1)}%</td><td>${m >= 1 ? m.toFixed(1) + ' 億' : (m * 100).toFixed(0) + ' 百萬'}</td></tr>`));
      }
      navCharts({ d: B.d, i0: 0, navs: Object.fromEntries(K.map(k => [k, C0.navs[k]])), meta: Object.fromEntries(K.map(k => [k, { name: meta(k).name, color: meta(k).color }])),
        main: 'lv10p', chart: $('#twBrief'), legend: $('#twBriefLegend') });
    }
    if (full) tabs.bind(el);   // 套用上次看的分頁並畫出來
    else conclude(calc());   // 訪客：只有上半部(先講結論)
  }

  /* ---------- 事件型策略(資料集 tw_strategy 的 <key>.json，pipeline/tw_strategy/events.py)：每天收盤選股、隔天開盤進場、持有幾天出場 ----------
     新增策略：events.py 的 STRATEGIES 加一筆，這裡的 EVENTS 加一筆說明，SIDES 加一筆 run: eventStrat('<key>')。
     不公開的策略(本機 private_strategies.py)：JSON 整份加密，說明文字(同 EVENTS 的格式)在解密後的 info 裡，這裡不用加 EVENTS。
     網頁端只做：做空策略依每天的放空部位比例扣借券費(年利率，可調整)、計算績效統計(一律和 0050 比較)與畫圖 */
  const EVENTS = {
    rev20: {
      name: '月營收年增率第一次破20%', title: '月營收年增率長期以來第一次破20%',
      idea: '營收年增率一整年都沒超過 20% 的公司，突然出現大幅成長，可能是營運剛轉強；在市場還沒充分反應、買進的券商分點還不多，但少數分點已經集中買進的時候先跟著買，持有三週左右。',
      brief: '營收長期沒有明顯成長的公司，突然出現大幅成長，可能是營運剛轉強；在市場還沒充分反應、少數券商分點已經集中買進的時候先跟著買，短線持有。',
      conds: ['最新公布的單月營收年增率 > 20%，而且<b>前 12 個月都沒有超過 20%</b>(合併營收缺值時用單月營收)；從公告日到公告當月月底(或下個月營收公布前)每天檢查', '近 2 日平均成交量 > 500 張', '當天買進的券商分點家數 < 200 家', '前五大分點買超比例 > 15%(買進最多的 5 個分點合計買進張數，減掉賣出最多的 5 個分點合計賣出張數，占當天成交量的比例)', '收盤價 > 11 元'],
      exclude: ['近 2 日跌幅超過 10%'],
      caveat: '月營收多在收盤後公告，這裡假設公告當天收盤後就能拿到、隔天開盤下單；分點家數在收盤後公布。',
    },
    boss: {
      name: '老闆回頭發動了', title: '老闆回頭發動了',
      idea: '外資連賣兩天後突然轉買，像是「老闆」回頭了；同時賣出的券商分點比買進的多，代表股票集中到少數買方手上，融資有人追、融券也在增加(之後有回補的買盤)。在這種籌碼開始集中的時候跟著買，持有兩週左右。',
      brief: '外資連賣幾天後突然轉買，像是「老闆」回頭了；同時賣出的券商分點比買進的多，代表股票集中到少數買方手上，融資、融券也都在增加。在籌碼開始集中的時候跟著買，短線持有。',
      conds: ['外資連續 2 天賣超後，當天轉為買超', '近 2 天<b>每天</b>賣出的券商分點家數都比買進的多 50 家以上', '融資買進張數 > 當天成交量的 8%', '融券增加 > 20 張', '近 5 日平均成交量 > 1,000 張'],
      exclude: ['開盤量創 3 日新低(比前 2 天都低)', '融券買進(回補) > 20 張'],
      notes: ['<b>回測期間</b>：開盤量從 2020 年 3 月才有資料，所以這個策略從 2020 年 3 月開始回測，比其他策略短。'],
      caveat: '外資買賣超、分點家數、融資融券與開盤量都在收盤後公布，這裡假設當晚就能拿到、隔天開盤下單。',
    },
    longma: {   // 2026-11-21 下架：目錄(上方 short 的 strats)與 events.py 的 STRATEGIES 都拿掉了，說明留著，重新上架時加回目錄項目
      name: '還敢站上長均啊冰鳥', title: '還敢站上長均啊冰鳥',
      idea: '股價在長期均線下面待了很久，突然大漲站上去，很多券商分點跟著搶進、當天振幅又很大，常是短線追價過熱；剛站上的頭一兩天放空，賭它站不穩、拉回均線附近，持有一週左右。',
      brief: '股價在長期均線下面待了很久，突然大漲站上去，很多券商分點跟著搶進、振幅又很大，常是短線追價過熱；剛站上時放空，賭它站不穩拉回，短線持有。',
      conds: ['交易所公告股本 > 10 億元', '收盤價站上 120 日均線(高於均線 0.1% 以上)，而且<b>近 30 個交易日只有 1～2 天</b>收在均線之上(剛站上第 1、2 天)', '當天買進金額大於賣出金額的券商分點 > 300 家', '真實範圍波幅 > 5%(最高價與最低價的距離，跳空時算到前一天收盤，÷ 前一天收盤)'],
      exclude: ['連續 3 天收盤價都是漲停價', '成交量 > 4 日均量(含當天)的 3.5 倍', '進場日(隔天)開盤價等於漲停價(空在漲停價不合理，這筆不放空)'],
      notes: ['<b>回測期間</b>：券商分點的逐筆買賣資料從 2021 年 7 月才有，所以這個策略從 2021 年 7 月開始回測，比其他策略短。',
        '<b>放空的限制</b>：借券費依上方設定的年利率扣除，未計入保證金利息；假設每檔股票都借得到券、可以在平盤以下放空，實際上有些股票不能融券，或券源不足。'],
      caveat: '券商分點買賣資料在收盤後公布，這裡假設當晚就能拿到、隔天開盤下單。',
    },
    against: {
      name: '大盤跌個股逆勢漲', title: '大盤跌個股逆勢漲就是欠踹',
      idea: '大盤重挫時還逆勢大漲的股票，常是短線被拉抬、追價買盤過熱；借券賣出餘額同時創新高，代表法人與大戶也在放空。隔天開盤放空、當天收盤回補，賺短線漲多回檔的錢。',
      brief: '大盤重挫時還逆勢大漲的股票，常是短線被拉抬、追價買盤過熱；借券賣出也在增加，代表法人與大戶在放空。隔天開盤放空、當天收盤回補，賺短線漲多回檔的錢。',
      conds: ['加權指數當天下跌 1% 以上', '個股當天上漲 3% 以上', '收盤價在 60 日均線之上，而且 60 日均線的<b>線性迴歸斜率為正</b>(最近 60 天的 60 日均線做線性迴歸，同 XQ 的 LinearRegSlope)', '借券賣出餘額張數創 3 日新高'],
      exclude: ['選股日開盤價等於漲停價', '進場日(隔天)開盤價等於漲停價(空在漲停價不合理，這筆不放空)'],
      notes: ['<b>放空的限制</b>：借券費依上方設定的年利率扣除，未計入保證金利息；假設每檔股票都借得到券、可以在平盤以下放空，實際上有些股票不能融券，或券源不足。'],
      caveat: '借券賣出餘額在收盤後才公布，這裡假設當晚就能拿到、隔天開盤下單。',
    },
  };
  const WHY = { tp: '停利', sl: '停損', open: '持有中', delist: '下市櫃' };
  const SKIP_TXT = { up: '連兩天開盤漲停買不到', down: '開盤跌停空不到', upshort: '開盤漲停不放空', halt: '進場日沒有成交' };
  const SIDE_TXT = { long: { in: '買進', out: '賣出', inLock: '漲停', lock: '跌停', lockOut: '賣不掉' },
    short: { in: '放空', out: '回補', inLock: '跌停', lock: '漲停', lockOut: '買不回來' } };
  const NAV_COLOR = { s: 'var(--amber)', b0050: 'var(--blue)' };
  // 欄位格式(events.py 的 cols)：pct = ×100%、chg = 帶正負號的 ×100%、num = 數字%、int = 整數
  const COL_FMT = { pct: v => (v * 100).toFixed(0) + '%', chg: v => pct(v, 1), num: v => v.toFixed(1) + '%', int: v => Math.round(v).toLocaleString() };

  // 加密的策略(events.py 的 encrypt)：PBKDF2-SHA256 推導金鑰 + AES-GCM 解密；密碼錯誤時 AES-GCM 驗證失敗，回傳 null
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function decrypt(E, pw) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: unb64(E.salt), iterations: E.iter },
      base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    try { return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(E.iv) }, key, unb64(E.ct)))); }
    catch (e) { return null; }
  }
  // 解鎖畫面：密碼記在 sessionStorage(關掉分頁就要重新輸入)；回傳解密後的資料，切換到別的策略時回傳 null
  const PW_KEY = 'lt.twPw.';
  async function unlock(el, ctx, key, E, prompt = '這個策略不公開，請輸入 6 位數密碼。') {
    let saved = null;
    try { saved = sessionStorage.getItem(PW_KEY + key); } catch (e) { /* 無法使用 sessionStorage */ }
    const B = saved && await decrypt(E, saved);
    if (B || !ctx.alive()) return B || null;
    el.innerHTML = `
      <div class="panel">
        <h3>需要密碼</h3>
        <p>${prompt}</p>
        <form class="paramgrid opt-form" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr));align-items:end;">
          <div class="paramitem"><label for="evPw">密碼</label><input id="evPw" type="password" inputmode="numeric" autocomplete="off"></div>
          <div class="paramitem"><button type="submit">解鎖</button></div>
        </form>
        <p class="note" id="evPwMsg"></p>
      </div>`;
    const input = el.querySelector('#evPw'), msg = el.querySelector('#evPwMsg'), btn = el.querySelector('button[type=submit]');
    input.focus({ preventScroll: true });   // 處置股策略的密碼欄在頁面下半部，不要一打開就捲下去
    return new Promise(resolve => {
      el.querySelector('form').onsubmit = async e => {
        e.preventDefault();
        btn.disabled = true; msg.textContent = '解密中…';
        const R = await decrypt(E, input.value);
        if (!ctx.alive()) return resolve(null);
        btn.disabled = false;
        if (!R) { msg.textContent = '密碼錯誤'; input.select(); return; }
        try { sessionStorage.setItem(PW_KEY + key, input.value); } catch (err) { /* 無法使用 sessionStorage */ }
        resolve(R);
      };
    });
  }

  /* 不公開的策略(locked)：精簡版不用密碼，只有先講結論、績效卡片與累積報酬圖(條件與近期明細不公開)；
     登入的人在下半部輸入密碼，解開後(回傳完整資料)整頁換成完整版；訪客的下半部是登入提示(回傳 null) */
  async function lockedBrief(el, ctx, key, B, full) {
    const name = (SIDES.flatMap(s => s.strats).find(s => s.key === key) || {}).name || key;
    const long = B.side === 'long', fee = long ? 0 : 0.001, DAY = 864e5;   // 借券費用預設 0.1%(調整欄在完整報告裡)
    const navs = { s: [1], b0050: B.nav.b0050 };
    for (let i = 1; i < B.d.length; i++)
      navs.s.push(navs.s[i - 1] * (B.nav.s[i] / B.nav.s[i - 1] - (long ? 0 : fee * B.expo[i - 1] * (Date.parse(B.d[i]) - Date.parse(B.d[i - 1])) / DAY / 365)));
    const done = B.trades.filter(t => t[5] !== 'open');
    const ts = tradeStats(done.map(t => t[4] - fee * t[9] / 365), done.map(t => t[6]), B.npos.slice(1));
    const x = stats(navs.s), S = stats(navs.b0050), rows = yearTable(B.d, 0, navs.s, navs.b0050), yWin = rows.filter(r => r.r > r.b).length;
    el.innerHTML = `
      ${LT.brief({ updated: 'tw_strategy', stats: 'evStats', chart: 'evChart',
        hero: `<blockquote><p><b>先講結論</b>：${esc(name)}${long ? '' : '(放空)'}的總報酬 ${totalRet(x)}、夏普值 ${x.sharpe.toFixed(2)}，${x.mult > S.mult ? '贏過' : '輸給'}同期 0050 的 ${totalRet(S)}(夏普值 ${S.sharpe.toFixed(2)})；${rows.length} 年中有 ${yWin} 年贏 0050。</p></blockquote>`,
        items: [['邏輯', '不公開；選股條件與出場規則在完整報告裡，輸入密碼後查看。'], ['進出場', `每天收盤後選股，隔天開盤${long ? '買進' : '放空'}。`]] })}
      ${full ? '<div id="evLocked"></div>' : LT.reportLock()}`;
    el.querySelector('#evStats').innerHTML = vs0050Cards(x, S, ts) + tradeCards(ts);
    navCharts({ d: B.d, i0: 0, navs, meta: { s: { name, color: NAV_COLOR.s }, b0050: { name: '0050 買進持有', color: NAV_COLOR.b0050 } },
      main: 's', chart: el.querySelector('#evChart'), legend: el.querySelector('#evChartLegend') });
    if (!full) return null;
    const R = await unlockLater(el.querySelector('#evLocked'), ctx, key, B.full_enc, '完整報告與近期明細需要密碼，請輸入 6 位數密碼。');
    if (R) { const y = window.scrollY; requestAnimationFrame(() => window.scrollTo(0, y)); }   // 換成完整版時停在原來的位置
    return R;
  }

  // 下半部先放「看完整報告」按鈕，使用者按了才出現密碼欄(同一個分頁輸入過密碼就直接解開)
  async function unlockLater(box, ctx, key, E, prompt) {
    let saved = null;
    try { saved = sessionStorage.getItem(PW_KEY + key); } catch (e) { /* 無法使用 sessionStorage */ }
    const R = saved && await decrypt(E, saved);
    if (R || !ctx.alive()) return R || null;
    box.innerHTML = `<div class="panel lock-panel"><h2>完整報告</h2>
      <p class="mute">研究目的、資料處理、研究方法、完整的實證結果、結論與近期明細。</p>
      <button type="button" class="login-btn">看完整報告</button></div>`;
    await new Promise(res => { box.querySelector('button').onclick = res; });
    return ctx.alive() ? unlock(box, ctx, key, E, prompt) : null;
  }

  function eventStrat(key) { return async (el, ctx) => {
    el.innerHTML = `<div class="panel"><div class="page-loading"><span class="spinner"></span>載入中…</div></div>`;
    let B, full;
    try { ({ data: B, full } = await LT.loadReport('tw_strategy', key + '.json')); }
    catch (e) { if (ctx.alive()) el.innerHTML = `<div class="panel"><p class="mute">回測資料尚未產生：${esc(e.message)}</p></div>`; return; }
    if (!ctx.alive()) return;
    if (B.locked && !(B = await lockedBrief(el, ctx, key, B, full))) return;   // 不公開的策略：精簡版直接看，下半部輸入密碼
    if (B.enc && !(B = await unlock(el, ctx, key, B.enc))) return;   // 舊格式(整份加密)：先輸入密碼
    const cfg = B.info || EVENTS[key];
    const P = B.params, T0 = SIDE_TXT[B.side], long = B.side === 'long';
    const exitTxt = P.exit === 'open' ? `第 ${P.hold + 1} 個交易日開盤${T0.out}` : P.hold === 1 ? `當天收盤${T0.out}` : `第 ${P.hold} 個交易日收盤${T0.out}`;
    WHY.time = P.exit === 'close' && P.hold === 1 ? `收盤${T0.out}` : '持有期滿';
    const meta = { s: { name: cfg.name, color: NAV_COLOR.s }, b0050: { name: '0050 買進持有', color: NAV_COLOR.b0050 } };
    // 精簡版(先講結論、策略說明、累積報酬圖) → 報告：一、研究目的 → 二、資料處理 → 三、研究方法 → 四、實證結果與分析 → 五、結論 → 六、延伸(每日選股)
    const [up, dn] = long ? ['漲', '跌'] : ['跌', '漲'];
    const stopTxt = P.tp != null && P.sl != null ? `${up}到 ${P.tp * 100}% 停利、${dn}到 ${P.sl * 100}% 停損` : P.sl != null ? `${dn}到 ${P.sl * 100}% 停損，不設停利` : P.tp != null ? `${up}到 ${P.tp * 100}% 停利，不設停損` : '不設停利停損';
    const holdTxt = P.exit === 'close' && P.hold === 1 ? '同一天進出' : `最多 ${P.hold} 個交易日`;
    // 精簡版的說明不寫門檻與天數(數字留在完整報告)
    const briefStop = P.tp != null && P.sl != null ? '設有停利與停損' : P.sl != null ? '只設停損，不設停利' : P.tp != null ? '只設停利，不設停損' : '不設停利停損';
    const briefOut = P.exit === 'close' && P.hold === 1 ? `當天收盤${T0.out}` : `碰到停利停損或持有期滿就${T0.out}`;
    el.innerHTML = `
      ${LT.brief({ updated: 'tw_strategy', hero: '<blockquote><p id="evHero"></p></blockquote>', stats: 'evStats', chart: 'evChart', recent: 'evRecent', items: [
        ['邏輯', cfg.brief || cfg.idea], ['進出場', `每天收盤後選股，隔天開盤${T0.in}；${P.tp != null || P.sl != null ? briefOut : briefOut.replace('碰到停利停損或', '')}`], ['停利停損', briefStop],
        ['持有期間', P.exit === 'close' && P.hold === 1 ? '同一天進出' : '短線，最多持有幾個交易日']] })}
      ${!full ? LT.reportLock() : `<div class="panel">
        <div class="doc">
          <h3 class="md-h2">一、研究目的</h3>
          <p>${cfg.idea}這份回測要看：照這個規則操作，扣掉成本後能不能贏過買進持有 0050？</p>
          <h3 class="md-h2">二、資料處理</h3>
          <ul>
            <li><b>範圍與價格</b>：上市櫃普通股(不含 ETF、存託憑證)，包含已下市櫃的公司；報酬${P.tp != null ? '與停利停損' : ''}都用還原股價(含除權息)，0050 採股息再投入。</li>
            <li><b>期間</b>：資料從 2016 年 1 月開始，回測從第一個訊號 ${esc(B.d[0])} 開始到最新交易日。</li>
            ${cfg.caveat ? `<li><b>資料時點</b>：${cfg.caveat}</li>` : ''}
          </ul>
          <h3 class="md-h2">三、研究方法</h3>
          <p><b>選股規則</b>：每天收盤後，以下 ${cfg.conds.length} 個條件<b>同時</b>成立${cfg.exclude ? `，並排除${cfg.exclude.join('、')}` : ''}：</p>
          <ol>${cfg.conds.map(c => `<li>${c}</li>`).join('')}</ol>
          <p><b>進出場</b>：隔一個交易日<b>開盤</b>${T0.in}；${P.tp != null && P.sl != null ? `盤中${long ? '漲' : '跌'}到 ${P.tp * 100}% 停利、${long ? '跌' : '漲'}到 ${P.sl * 100}% 停損(跳空越過則以開盤價出場，同一天兩者都碰到以停損計)；否則持有 ${P.hold} 個交易日，`
            : P.sl != null ? `盤中${long ? '跌' : '漲'}到 ${P.sl * 100}% 停損(跳空越過則以開盤價出場)；否則持有 ${P.hold} 個交易日，` : ''}${exitTxt}。同一檔股票同時只持有一筆。</p>
          <p><b>資金分配</b>：本金 100 萬元。每檔上限 = 1 ÷ 平均一天持有檔數，只用進場日之前的持股紀錄(只算有部位的日子；之前有部位的日子不到 20 個交易日時上限 20%，避免用到未來才知道的持股數量；目前約 ${(B.cap * 100).toFixed(0)}%)。有新股票進場的那天，新股票的目標金額 = 前一天收盤總資產 × min(上限, 1 ÷ 持有檔數)(含新進場的，不含當天要出場的)：先用現金買，現金不夠時差額由舊持股平均分攤(每檔開盤減碼相等的金額)，舊持股不另外補足；開盤漲跌停或沒有成交的部位不減碼；還是不夠時新股票平分剩下的現金，訊號全部進場${B.nocash ? `(連一股都買不起而放棄的有 ${B.nocash.toLocaleString()} 筆)` : ''}。買賣都以一股的價格(含滑價與手續費)無條件捨去到整數股；沒有新股票進場的日子不調整，沒用到的資金持有現金(不計利息)。有加減碼時，每筆報酬 = 這檔收回的錢 ÷ 投入的錢 − 1。${long ? '' : '放空時視為拿出同樣金額當保證金，損益 = −股價漲跌幅 × 放空金額。'}</p>
        </div>
        <div class="doc">
          <ul>
            <li><b>淨值計算</b>：每天收盤的總資產 = 現金 ＋ 各部位市值${long ? '' : '(放空部位的市值 = 放空金額 × (1 − 股價漲跌幅))'}，期初 = 第一個訊號日收盤的 100 萬元；同一天先處理開盤出場、再進場，最後處理盤中停利停損與收盤出場。${long ? '' : '借券費依每天收盤放空部位占總資產的比例扣除。'}</li>
            <li><b>漲跌停</b>：${long ? '進場日開盤就是漲停價，視為<b>買不到</b>，延後一天開盤買進；隔天開盤仍是漲停價就放棄這筆' : '進場日開盤就是跌停價，視為<b>空不到</b>，這筆放棄；開盤是<b>漲停價</b>也不放空、這筆取消(空在漲停價不合理)'}。要${T0.out}時(開盤或收盤)剛好是${T0.lock}價，視為<b>${T0.lockOut}</b>，延到下一個交易日同一時點再${T0.out}(可能連續延後)。漲停價 = 前一日收盤 × 1.1、跌停價 = × 0.9，依升降單位取到可成交的價格；以原始價格判斷。</li>
            <li><b>沒有成交</b>：沒有成交的日子不能當作進出場價格。進場日沒有成交${long ? '同樣延後一天，隔天仍沒有成交就放棄' : '就放棄'}；要出場時沒有成交就延到下一個交易日；持有期間下市櫃，以最後收盤價轉為現金。</li>
            ${(cfg.notes || []).map(n => `<li>${n}</li>`).join('')}
          </ul>
          <p class="note">${COST_NOTE}${long ? '' : '借券費 = 放空金額 × 年利率 × 持有日曆天數 ÷ 365，可在下方調整。'}</p>
        </div>
      </div>
      <h2 class="sec-h">四、實證結果與分析</h2>
      ${long ? '' : `<div class="panel">
        <div class="paramgrid opt-form" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr));">
          <div class="paramitem"><label for="evFee">借券費(年利率，%)</label><input id="evFee" type="number" min="0" max="20" step="0.1" value="0.1"></div>
        </div>
      </div>`}
      <div id="evView"></div>
      <div class="panel">
        <div class="doc">
          <h3 class="md-h2" style="margin-top:4px;">五、結論</h3>
          <ul id="evConcl"></ul>
          <p><b>限制</b>：仍未計入盤中漲跌停鎖死時的停利停損成交、處置股的分盤交易。歷史回測不代表未來。</p>
        </div>
      </div>
      <h2 class="sec-h">六、延伸：最近的訊號</h2>
      <div id="evPicks"></div>`}`;
    const $ = s => el.querySelector(s);
    // pipeline 的淨值與單筆報酬已扣手續費、交易稅、滑價；做空再依年利率扣借券費(淨值依前一天收盤的放空比例 × 日曆天數)
    const DAY = 864e5, cd = i => (Date.parse(B.d[i]) - Date.parse(B.d[i - 1])) / DAY;
    const calc = () => {
      const fee = long ? 0 : Math.max(0, +($('#evFee') ? $('#evFee').value : 0.1) || 0) / 100, i0 = 0;   // 訪客沒有調整欄(在完整報告裡)，用預設 0.1%
      const navs = { s: [1], b0050: B.nav.b0050 };
      for (let i = 1; i < B.d.length; i++)
        navs.s.push(navs.s[i - 1] * (B.nav.s[i] / B.nav.s[i - 1] - (long ? 0 : fee * B.expo[i - 1] * cd(i) / 365)));
      const T = B.trades.map(t => ({ c: t[0], n: t[1], e: t[2], x: t[3], why: t[5], days: t[6], delay: t[7], edelay: t[8], net: t[4] - fee * t[9] / 365 }));
      return { i0, fee, navs, st: { s: stats(navs.s), b0050: stats(navs.b0050) }, T };
    };
    const tradeRow = t => `<tr><td>${LT.stockLink(t.c)}</td><td>${esc(t.n)}</td><td>${esc(t.e)}${t.edelay ? `<br><small class="mute">${T0.inLock}延後 ${t.edelay} 天</small>` : ''}</td><td>${t.x ? esc(t.x) : '—'}</td><td>${t.days}</td><td class="${cls(t.net)}">${pct(t.net, 1)}</td><td>${WHY[t.why]}${t.delay ? `<br><small class="mute">${T0.lock}延後 ${t.delay} 天</small>` : ''}</td></tr>`;

    function draw() {
      const C = calc(), { i0, navs, st, T } = C, x = st.s, S = st.b0050;
      const done = T.filter(t => t.why !== 'open'), open = T.filter(t => t.why === 'open');
      const ts = tradeStats(done.map(t => t.net), done.map(t => t.days), B.npos.slice(1));
      const by = k => done.filter(t => t.why === k).length;
      const held = ts.heldPct, avgPos = ts.pos;
      const sk = k => (B.skipped || []).filter(b => b[3] === k).length;
      const rows = yearTable(B.d, i0, navs.s, navs.b0050).map(r => { const yt = done.filter(t => t.x.startsWith(r.yr)); return { ...r, n: yt.length, w: yt.filter(t => t.net > 0).length }; });
      const yWin = rows.filter(r => r.r > r.b).length;
      // 先講結論與結論：依回測數字產生
      $('#evHero').innerHTML = `<b>先講結論</b>：${esc(cfg.name)}${long ? '' : '(放空)'}的總報酬 ${totalRet(x)}、夏普值 ${x.sharpe.toFixed(2)}，${x.mult > S.mult ? '贏過' : '輸給'}同期 0050 的 ${totalRet(S)}(夏普值 ${S.sharpe.toFixed(2)})；${rows.length} 年中有 ${yWin} 年贏 0050。`;
      if (full) $('#evConcl').innerHTML = `
        <li><b>${x.mult > S.mult ? '贏過' : '輸給'} 0050</b>：總報酬 ${totalRet(x)} vs ${totalRet(S)}，最大回撤 ${pct(x.mdd, 1)} vs ${pct(S.mdd, 1)}。</li>
        <li><b>每筆交易</b>：${ts.n.toLocaleString()} 筆，勝率 ${(ts.win * 100).toFixed(0)}%，每筆平均 ${pct(ts.mean, 2)}、中位數 ${pct(ts.median, 2)}(扣成本${long ? '' : '與借券費'})。</li>
        <li><b>資金使用</b>：${(held * 100).toFixed(0)}% 的交易日有部位，有部位時平均 ${avgPos.toFixed(1)} 檔。</li>`;
      $('#evStats').innerHTML = vs0050Cards(x, S, ts) + tradeCards(ts);
      navCharts({ d: B.d, i0, navs, meta, main: 's', chart: $('#evChart'), legend: $('#evChartLegend') });
      if (!full) return;   // 訪客：只有上半部(近期明細也要登入)
      $('#evRecentNote').textContent = `最新進場的在最前面；持有中的報酬以 ${B.asof} 收盤計，已扣進場成本${long ? '' : '與借券費'}。`;
      // 下個交易日要進出場的框起來、排在最前面：進場 = 最新一個交易日收盤的選股；出場 = 持有中、下個交易日持有期滿(含漲跌停延後中的)
      const due = P.exit === 'open' ? P.hold : P.hold - 1, tag = t => `<span class="next-tag">${t}</span>`;
      const last = B.recent[0], entries = last && last.d === B.asof ? last.p : [];
      const exiting = open.filter(t => t.days >= due);
      $('#evRecentNote').textContent += entries.length || exiting.length ? `框起來的是下個交易日要${T0.in}(開盤)或${T0.out}(${P.exit === 'open' ? '開盤' : '收盤'})的股票(停損另計)。` : '';
      LT.moreTable($('#evRecent'), ['代號', '名稱', '進場日', '出場日', '持有天數', '報酬(扣成本)', '出場原因'], [
        ...entries.map(p => `<tr class="next-act"><td>${LT.stockLink(p[0])}</td><td>${esc(p[1])}${tag('下個交易日' + T0.in)}</td><td>—</td><td>—</td><td>—</td><td>—</td><td>—</td></tr>`),
        ...exiting.map(t => tradeRow(t).replace('<tr>', '<tr class="next-act">').replace(`<td>${esc(t.n)}</td>`, `<td>${esc(t.n)}${tag('下個交易日' + T0.out)}</td>`)),
        ...T.filter(t => !exiting.includes(t)).sort((a, b) => b.e.localeCompare(a.e) || a.c.localeCompare(b.c)).map(tradeRow)]);
      $('#evView').innerHTML = `
        <div class="panel">
          <h3>回測績效</h3>
          <p class="note">${STAT_NOTE}每筆報酬 = 出場收回金額 ÷ 投入金額 − 1(扣手續費、交易稅、滑價${long ? '' : '與借券費'})；持倉天期以交易日計，當天進出算 1 天。</p>
          <ul class="insight">
            <li>${vs0050Txt(B.d[i0 + 1], B.asof, x, S)}，${yWin} / ${rows.length} 年贏過 0050。</li>
            <li><b>持股天數</b>：${(held * 100).toFixed(0)}% 的交易日有部位，有部位時平均 ${avgPos.toFixed(1)} 檔，其餘時間持有現金。${avgPos < 3 ? '資金常常集中在一兩檔，單筆交易的好壞對淨值影響很大。' : ''}</li>
            ${B.nocash ? `<li><b>現金不夠</b>：舊部位遇到跌停賣不掉、無法減碼時，新股票分到的現金可能連一股都買不起，這種訊號放棄，共 ${B.nocash.toLocaleString()} 筆。</li>` : ''}
            <li><b>出場原因</b>：${P.tp != null ? `停利 ${by('tp')} 筆、停損 ${by('sl')} 筆、` : ''}${WHY.time} ${by('time')} 筆${by('delist') ? `、下市櫃 ${by('delist')} 筆` : ''}${open.length ? `，目前持有中 ${open.length} 筆` : ''}。</li>
            <li><b>漲跌停與沒有成交</b>：${long ? `開盤漲停買不到、延後一天買進 ${T.filter(t => t.edelay).length} 筆；` : ''}放棄的訊號：${Object.keys(SKIP_TXT).filter(sk).map(k => `${SKIP_TXT[k]} ${sk(k)} 筆`).join('、') || '沒有'}；${T0.lock}${T0.lockOut}、延後${T0.out} ${done.filter(t => t.delay).length} 筆。</li>
          </ul>
        </div>
        <div class="panel">
          <h3>每年報酬</h3>
          <div class="tablewrap"><table class="stattable us-year"><thead><tr><th>年度</th><th>勝率</th><th>${esc(cfg.name)}</th><th>0050</th><th>差距</th><th>出場筆數</th></tr></thead><tbody>
            ${rows.slice().reverse().map(r => `<tr><td>${r.label}</td><td>${r.n ? (r.w / r.n * 100).toFixed(0) + '%' : '—'}</td>${heat(r.r, r.r > r.b)}${heat(r.b, false)}<td class="${cls(r.r - r.b)}">${pct(r.r - r.b, 1)}</td><td>${r.n}</td></tr>`).join('')}
          </tbody></table></div>
          <p class="note">紅色越深代表漲越多、綠色越深代表跌越多；粗體底線表示當年贏過 0050。出場筆數與勝率以出場日所在年度計。</p>
        </div>`;
    }

    if (!full) { draw(); return; }
    // 每日選股：最新一個交易日＋最近幾個交易日
    const R = B.recent, last = R[0];
    const pickRow = p => `<tr><td>${LT.stockLink(p[0])}</td><td>${esc(p[1])}</td><td style="text-align:left">${esc(p[2])}</td><td>${p[3]}</td>${B.cols.map(([, f], i) => { const v = p[4 + i]; return `<td class="${f === 'chg' ? cls(v) : ''}">${v == null ? '—' : COL_FMT[f](v)}</td>`; }).join('')}</tr>`;
    $('#evPicks').innerHTML = `
      <div class="panel">
        <h3>每日選股</h3>
        <h4>${esc(last.d)} 收盤選股(下一個交易日開盤${T0.in})：${last.p.length} 檔</h4>
        ${last.p.length ? `<div class="tablewrap"><table class="stattable"><thead><tr><th>代號</th><th>名稱</th><th style="text-align:left">產業</th><th>收盤價</th>${B.cols.map(([h]) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${last.p.map(pickRow).join('')}</tbody></table></div>`
          : '<p class="mute">這一天沒有股票符合全部條件。</p>'}
        <h4>最近 ${R.length} 個交易日</h4>
        <div class="tablewrap"><table class="stattable"><thead><tr><th>選股日</th><th>檔數</th><th style="text-align:left">股票</th></tr></thead><tbody>
          ${R.map(r => `<tr><td>${esc(r.d)}</td><td>${r.p.length}</td><td style="text-align:left;white-space:normal">${r.p.length ? r.p.map(p => LT.stockLink(p[0], `${p[0]} ${p[1]}`)).join('、') : '<span class="mute">—</span>'}</td></tr>`).join('')}
        </tbody></table></div>
        <p class="note">資料到 ${esc(B.asof)}。歷史回測不代表未來，這裡的選股只是策略規則的結果，不是投資建議。</p>
      </div>`;
    if (!long) $('#evFee').oninput = draw;
    draw();
  }; }

  // 共用給其他台股頁面(tw-research.js)：績效統計與圖表的算法和這頁一致
  window.LTTW = { unlock, unlockLater, stats, card, winCard, vs0050Cards, tradeCards, vs0050Txt, navCharts, yearTable, heat, pct, cls, beat, totalRet, STAT_NOTE, COST_NOTE };
})();
