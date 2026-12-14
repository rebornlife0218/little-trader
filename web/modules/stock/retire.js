/* 存股退休計算機 › 退休試算(retire/calc；側欄最上面的獨立區塊；本機獨立測試頁 web/dev/stock-retire.html 不進版控)
   輸入多檔股票與數量(張或股)、每月定期定額、配息再投入方式、報稅條件；輸出：
   一、領息時程：最近一年實際配息＋未來一年預估(去年同期 +1 年，已公告的用公告值；股數含接下來的定期定額與配息再投入)，配息來源拆成股利、利息、免稅、海外，算二代健保與所得稅
   二、退休規劃：年齡、退休後花費、預期總報酬(預設 7%，含配息；配息比例用目前組合近十年殖利率)、通膨；每月定期定額用上面各檔合計 ＋ 跌深加碼平均；退休前、退休後每年表
   三、其他規劃(可勾選不算)：薪資、勞保勞退(估算月領)、大筆支出(買車、買房、就學貸款、旅遊…：一次付清或分期，資金來源賣股票／少扣款／不動用股票)
   四、依預期報酬推估股票資產(逐月推估資產撐到幾歲)與每年現金流量(流入、流出堆疊長條)
   backtest()(畫面不顯示，只用來算過去十年跌深加碼平均每月多扣多少；每檔可設跌深加碼：扣款日收盤低於年線 X% 以上就多扣)：從起始日買進輸入的數量，之後每月定期定額(整數股、手續費)，配息在發放日入帳(不再投入／發放日收盤買回／併入下個月定期定額)，
       所得稅隔年 6 月扣；和同樣金流投入加權報酬指數(含息)比較，報酬率、MDD
   資料集 stock_retire(pipeline/stock_retire/update.py)：list.json、stock/<代號>.json(ETF 與個股)、taiex.json；課稅參數共用 lib.js 的 LTETF.TAX、taxCase
   用法：LTRetire.mount(el, file => Promise<JSON>)；畫面是白板手繪風(仿首頁 .home-wb，濾鏡 #rtRough) */
window.LTRetire = (() => {
  const { esc, TAX, taxCase, best, bestTax, rateOf } = LTETF;
  const money = v => Number.isFinite(v) ? Math.round(v).toLocaleString('zh-TW') : '—';
  const wan = v => Number.isFinite(v) ? (Math.abs(v) >= 1e12 ? (v / 1e12).toFixed(1) + ' 兆' : Math.abs(v) >= 1e8 ? (v / 1e8).toFixed(2) + ' 億' : Math.abs(v) >= 1e4 ? (v / 1e4).toFixed(Math.abs(v) >= 1e6 ? 0 : 1) + ' 萬' : money(v)) : '—';
  const money2 = v => Number.isFinite(v) ? v.toLocaleString('zh-TW', { maximumFractionDigits: 2 }) : '—';   // 股價：最多兩位小數
  const pct = (v, d = 1) => Number.isFinite(v) ? (v * 100).toFixed(d) + '%' : '—';
  const spct = (v, d = 1) => Number.isFinite(v) ? (v > 0 ? '+' : '') + (v * 100).toFixed(d) + '%' : '—';
  const addDays = (s, n) => { const t = new Date(s + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const addYear = s => (+s.slice(0, 4) + 1) + s.slice(4);
  const addMonth = (ym, k) => { const t = new Date(ym + '-01T00:00:00Z'); t.setUTCMonth(t.getUTCMonth() + k); return t.toISOString().slice(0, 7); };
  const STT = 0.001, STT_STOCK = 0.003, STT_BOND = 0;   // 證券交易稅(賣出)：ETF 0.1%、個股 0.3%、債券 ETF 停徵(0)
  // 對數座標：資料取 log10，刻度用 1、2、5 × 10ⁿ(跨太多位數時只標 10ⁿ)
  const lg = v => v > 0 ? Math.log10(v) : NaN;
  const logTicks = (lo, hi) => { const out = [], ms = hi - lo > 4 ? [1] : [1, 2, 5]; for (let e = Math.floor(lo); e <= Math.ceil(hi); e++) ms.forEach(m => out.push(Math.log10(m * 10 ** e))); return out; };
  // 勞保、勞退(2026 年數額)
  const LABOR = { insCap: 45800, rate1: 0.0155, rate2: 0.00775, plus: 3000, minYears: 15, adjPerYear: 0.04, pensionCap: 150000, employer: 0.06, annRate: 0.017 };

  /* ---------- 配息拆解與稅 ---------- */
  // 一筆配息(元)依來源拆成：div 股利、intD 國內利息、free 免稅(收益平準金、資本利得)、over 海外所得
  function parts(gross, src, bond, bondOver) {
    const s = src.map(v => (v || 0) / 100), tot = s.reduce((a, b) => a + b, 0) || 1;
    const f = s.map(v => v / tot), intOver = bond && bondOver;
    return { div: gross * f[0], intD: intOver ? 0 : gross * f[1], free: gross * (f[2] + f[3]), over: gross * (f[4] + (intOver ? f[1] : 0)) };
  }
  // 二代健保：每次給付的股利、利息分別判斷是否達 2 萬
  const nhiOf = p => (p.div >= TAX.nhiMin ? p.div * TAX.nhi : 0) + (p.intD >= TAX.nhiMin ? p.intD * TAX.nhi : 0);
  // 這一年的股票股利 D、國內利息 I 讓全戶所得稅多繳多少(合併、分開計稅取較省者；負數 = 退稅)
  // 推估第 yrs 年的報稅條件：受扶養親屬與本人、配偶的年齡都加 yrs 歲(滿 70 歲改用 1.5 倍免稅額)；退休後沒有薪資
  const taxAt = (o, yrs, pre) => { const ages = (o.depAges || []).map(a => a + yrs), me = (o.myAge || 0) + yrs;
    return { ...o, deps: ages.filter(a => a < 70).length, deps70: ages.filter(a => a >= 70).length, self70: me >= 70 ? (o.married ? 2 : 1) : 0, ...(pre ? {} : { sal1: 0, sal2: 0 }) }; };
  const extraTax = (o, D, I) => bestTax({ ...o, int: o.int + I }, D).tax - bestTax(o, 0).tax;   // 各自取最省的報稅方式
  // 個股配股：{ 除權日: 1 + 配股率 }(E.sd = [[除權日, 每股配幾股]]；ETF 沒有)
  const sdMap = E => { const m = {}; (E.sd || []).forEach(x => { m[x[0]] = (m[x[0]] || 1) * (1 + x[1]); }); return m; };
  // 某檔股票第 i 次配息的來源：該次沒有公布時，用最近一次有公布的；都沒有時股票型當股利、債券型當利息
  function srcOf(E, i) {
    if (E.div[i][3]) return { src: E.div[i][3], est: false };
    for (let k = E.div.length - 1; k >= 0; k--) if (E.div[k][3]) return { src: E.div[k][3], est: true };
    return { src: E.bond ? [0, 100, 0, 0, 0] : [100, 0, 0, 0, 0], est: true };
  }

  /* ---------- 一、領息時程：最近一年(實際) ＋ 未來一年(預估) ---------- */
  // 未來一年的股數：目前持有 ＋ 接下來每月扣款日用最新收盤價定期定額(整數股、手續費) ＋ 配息再投入(發放日用同一價格買回)
  function schedule(holds, D, asof, o, bondOver, opt = {}) {
    const ev = [], from = addDays(asof, -365), end = addDays(asof, 365);
    const fee = opt.feeRate || 0, dayOf = h => String(Math.min(28, Math.max(1, h.day || opt.day || 5))).padStart(2, '0');   // 每檔自己的扣款日
    // 年終加碼：依各檔每月定額的比例分配(都沒設定額時依市值)，在領年終那個月的扣款日買
    const B = opt.bonus && opt.bonus.amt > 0 ? opt.bonus : null, live = holds.filter(h => D[h.code]);
    const dTot = live.reduce((a, h) => a + (h.dca || 0), 0), mTot = live.reduce((a, h) => a + (h.shares || 0) * D[h.code].c[D[h.code].c.length - 1], 0);
    const bShare = h => !B ? 0 : B.amt * (dTot > 0 ? (h.dca || 0) / dTot : mTot > 0 ? (h.shares || 0) * D[h.code].c[D[h.code].c.length - 1] / mTot : 0);
    holds.forEach(h => {
      const E = D[h.code]; if (!E || !(h.shares > 0 || h.dca > 0 || bShare(h) > 0)) return;
      const fut = E.div.map((x, i) => [x, i]).filter(([x]) => x[0] > asof && x[0] <= end);   // 已公告、還沒除息
      const past = E.div.map((x, i) => [x, i]).filter(([x]) => x[0] > from && x[0] <= asof);
      const fe = [];
      past.forEach(([x, i]) => {
        if (h.shares > 0) ev.push({ h, E, i, ex: x[0], pay: x[1] || addDays(x[0], 25), amt: x[2], phase: 'past', sh: h.shares });
        const ex = addYear(x[0]);   // 去年同期 + 1 年；同一個月已經有公告的就用公告
        if (!fut.some(([y]) => y[0].slice(0, 7) === ex.slice(0, 7))) fe.push({ h, E, i, ex, pay: x[1] ? addYear(x[1]) : addDays(ex, 25), amt: x[2], phase: 'fut', ann: false });
      });
      fut.forEach(([x, i]) => fe.push({ h, E, i, ex: x[0], pay: x[1] || addDays(x[0], 25), amt: x[2], phase: 'fut', ann: true }));
      // 依日期推算每次除息時持有的股數(同一天先除息、再扣款、再發放)
      const p = E.c[E.c.length - 1], acts = [];
      let sh = h.shares || 0, left = 0;
      for (let k = 0; k <= 12; k++) {
        const ym = addMonth(asof.slice(0, 7), k), d = ym + '-' + dayOf(h);
        if (d <= asof || d > end) continue;
        const add = (h.dca || 0) + (B && +ym.slice(5) === B.m ? bShare(h) : 0);
        if (add > 0) acts.push({ d, t: 1, add });
      }
      fe.forEach(e => { acts.push({ d: e.ex, t: 0, e }); if ((h.re || 'pay') !== 'none') acts.push({ d: e.pay, t: 2, e }); });
      acts.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : a.t - b.t);
      acts.forEach(a => {
        if (a.t === 0) { a.e.sh = sh; return; }
        let add = a.add;
        if (a.t === 2) { const g = a.e.sh * a.e.amt; add = g - nhiOf(parts(g, srcOf(E, a.e.i).src, E.bond, bondOver)); }
        const budget = add + left;
        let n = Math.floor(budget / (p * (1 + fee)));
        while (n > 0 && n * p + Math.max(1, Math.round(n * p * fee)) > budget + 1e-9) n--;
        if (n > 0) { sh += n; left = budget - n * p - Math.max(1, Math.round(n * p * fee)); } else left = budget;
      });
      fe.filter(e => e.sh > 0).forEach(e => ev.push(e));
    });
    const sum = (L, k) => L.reduce((a, e) => a + e.p[k], 0);
    const one = list => {
      list.forEach(e => { const s = srcOf(e.E, e.i); e.src = s.src; e.est = s.est; e.gross = e.sh * e.amt; e.gross0 = (e.h.shares || 0) * e.amt; e.p = parts(e.gross, e.src, e.E.bond, bondOver); e.nhi = nhiOf(e.p); });
      const G = list.reduce((a, e) => a + e.gross, 0), Dv = sum(list, 'div'), I = sum(list, 'intD');
      const tax = extraTax(o, Dv, I), nhi = list.reduce((a, e) => a + e.nhi, 0), base = Dv + I;
      list.forEach(e => { e.tax = base ? tax * (e.p.div + e.p.intD) / base : 0; e.net = e.gross - e.nhi - e.tax; });
      return { list, G, G0: list.reduce((a, e) => a + e.gross0, 0), Dv, I, free: sum(list, 'free'), over: sum(list, 'over'), tax, nhi, net: G - tax - nhi };
    };
    const byPay = (a, b) => a.pay < b.pay ? -1 : a.pay > b.pay ? 1 : 0;
    return { past: one(ev.filter(e => e.phase === 'past').sort(byPay)), fut: one(ev.filter(e => e.phase === 'fut').sort(byPay)) };
  }
  // 目前組合近十年(上市未滿十年的用上市以來，未滿一年的不算)：年化總報酬(配息在除息日以收盤價再投入)與平均殖利率；各檔依目前市值(沒有持股時用每月定額)加權
  function tenYear(holds, D, asof) {
    const from = addDays(asof, -3653), oneY = addDays(asof, -365);
    let w = 0, sr = 0, sy = 0; const skip = [], short = [];
    holds.forEach(h => {
      const E = D[h.code]; if (!E) return;
      const n = E.d.length - 1, wt = (h.shares || 0) * E.c[n] + (h.dca || 0) * 12;
      if (!wt) return;
      if (E.d[0] > oneY) { skip.push(h.code); return; }
      let i0 = 0; for (let i = n; i >= 0; i--) if (E.d[i] <= from) { i0 = i; break; }
      if (E.d[i0] > from) short.push(h.code);
      const ex = {}; E.div.forEach(x => { if (x[0] > E.d[i0] && x[0] <= E.d[n]) ex[x[0]] = (ex[x[0]] || 0) + x[2]; });
      const sdm = sdMap(E);
      let f = 1, yl = 0;
      for (let t = i0 + 1; t <= n; t++) { const dv = ex[E.d[t]] || 0; f *= (E.c[t] * (sdm[E.d[t]] || 1) + dv) / E.c[t - 1]; if (dv) yl += dv / E.c[t - 1]; }
      const yrs = (Date.parse(E.d[n]) - Date.parse(E.d[i0])) / 31557600000;
      sr += wt * (f ** (1 / yrs) - 1); sy += wt * yl / yrs; w += wt;
    });
    return { r: w ? sr / w : NaN, y: w ? sy / w : NaN, skip, short };
  }

  /* ---------- 過去的定期定額模擬(只用來算跌深加碼平均) ---------- */
  // 每檔的 h.re：'none' 不再投入(放現金)、'pay' 發放當日收盤再投入(買回同一檔)、'dca' 併入下個月定期定額一起買；h.day 每檔的扣款日
  function backtest(holds, D, TX, opt) {
    const t0 = TX.d.findIndex(d => d >= opt.start);
    if (t0 < 0) return null;
    const dates = TX.d.slice(t0), tx = TX.c.slice(t0), fee = opt.feeRate;
    const st = holds.filter(h => D[h.code]).map(h => {
      const E = D[h.code], idx = {}; E.d.forEach((d, i) => { idx[d] = i; });
      // 年線(240 日均線，含當天)：跌深加碼用；上市未滿 240 個交易日沒有年線
      const ma = new Array(E.c.length).fill(NaN); let sum = 0;
      for (let i = 0; i < E.c.length; i++) { sum += E.c[i]; if (i >= 240) sum -= E.c[i - 240]; if (i >= 239) ma[i] = sum / 240; }
      // 含息報酬指數：除息日把每股配息加回去(等於除息當天收盤再投入)，用來算每一筆加碼、定額買進到今天的價值
      const exAmt = {}; E.div.forEach(x => { exAmt[x[0]] = (exAmt[x[0]] || 0) + (x[2] || 0); });
      const sdm = sdMap(E);   // 配股：除權日持有 1 股變成 1 + 配股率 股
      const tr = [1]; for (let i = 1; i < E.c.length; i++) tr.push(tr[i - 1] * (E.c[i] * (sdm[E.d[i]] || 1) + (exAmt[E.d[i]] || 0)) / E.c[i - 1]);
      return { h, E, idx, ma, tr, sh: 0, left: 0, last: null, started: false, dcaMonth: '', divs: E.div.filter(x => x[0] >= opt.start), sds: (E.sd || []).filter(x => x[0] >= opt.start), dipLots: [], dcaLots: [] };
    });
    let dips = 0, dipSum = 0;
    let cash = 0, invested = 0, units = 0, prevV = 0, twr = 1, twrB = 1, peak = 1, peakB = 1, divNet = 0, nhiSum = 0, taxSum = 0;
    const pend = [], yr = {}, out = { d: [], v: [], b: [], inv: [], dd: [], ddB: [], twr: [], flows: [] };
    const Y = y => (yr[y] = yr[y] || { inv: 0, gross: 0, nhi: 0, tax: 0, D: 0, I: 0, free: 0, over: 0 });
    const feeOf = amt => Math.max(1, Math.round(amt * fee));
    const buy = (s, budget, p) => {   // 整數股，手續費最低 1 元；回傳花掉的錢
      let n = Math.floor(budget / (p * (1 + fee)));
      while (n > 0 && n * p + feeOf(n * p) > budget + 1e-9) n--;
      if (n <= 0) return 0;
      s.sh += n; return n * p + feeOf(n * p);
    };
    dates.forEach((d, t) => {
      const y = d.slice(0, 4), m = d.slice(0, 7);
      let flow = 0;
      st.forEach(s => {
        const i = s.idx[d], p = i === undefined ? null : s.E.c[i];
        if (p) s.last = p;
        while (s.divs.length && s.divs[0][0] <= d) {   // 除息：前一個交易日收盤持有的股數
          const x = s.divs.shift();
          if (s.sh > 0) pend.push({ s, pay: x[1] || addDays(x[0], 25), gross: s.sh * x[2], k: s.E.div.indexOf(x) });
        }
        while (s.sds.length && s.sds[0][0] <= d) { const x = s.sds.shift(); s.sh += Math.floor(s.sh * x[1]); }   // 配股(個股)：除權日依前一天持有的股數配發，不足 1 股的捨去
        if (!p) return;
        if (!s.started) {   // 起始日(或上市日)買進輸入的數量
          s.started = true; s.dcaMonth = m;
          if (s.h.shares > 0) { const c = s.h.shares * p + feeOf(s.h.shares * p); s.sh += s.h.shares; flow += c; Y(y).inv += c; }
          return;
        }
        // 每月定期定額(配息併入定額時，沒有設定額的也會把配息拿去買)
        const re = s.h.re || 'pay';
        if (s.dcaMonth !== m && +d.slice(8) >= (s.h.day || 5) && (s.h.dca > 0 || s.h.dipAmt > 0 || (re === 'dca' && s.left >= p))) {
          const dip = s.h.dip > 0 && s.h.dipAmt > 0 && p <= s.ma[i] * (1 - s.h.dip / 100) ? s.h.dipAmt : 0;   // 跌深加碼：扣款日收盤在年線下 X% 以上
          if (dip) { dips++; dipSum += dip; s.dipLots.push([d, i, dip]); }
          if (s.h.dca > 0) s.dcaLots.push([d, i, s.h.dca]);
          s.dcaMonth = m; flow += s.h.dca + dip; Y(y).inv += s.h.dca + dip;
          const budget = s.h.dca + dip + s.left; s.left = budget - buy(s, budget, p);
        }
      });
      for (let j = pend.length - 1; j >= 0; j--) {   // 配息發放
        const e = pend[j]; if (e.pay > d) continue;
        pend.splice(j, 1);
        const p = parts(e.gross, srcOf(e.s.E, e.k).src, e.s.E.bond, opt.bondOver), nhi = nhiOf(p), net = e.gross - nhi;
        const Yy = Y(y); Yy.gross += e.gross; Yy.nhi += nhi; Yy.D += p.div; Yy.I += p.intD; Yy.free += p.free; Yy.over += p.over;
        divNet += net; nhiSum += nhi;
        const re = e.s.h.re || 'pay';
        if (re === 'pay') {
          const i = e.s.idx[d], px = i === undefined ? null : e.s.E.c[i], budget = net + e.s.left;
          e.s.left = px ? budget - buy(e.s, budget, px) : budget;
        } else if (re === 'dca') e.s.left += net;
        else cash += net;
      }
      if (d.slice(5, 7) >= '06') {   // 所得稅：隔年 6 月第一個交易日扣(5 月申報)
        const py = String(+y - 1);
        if (yr[py] && !yr[py].settled) { yr[py].settled = true; const x = extraTax(opt.tax, yr[py].D, yr[py].I); yr[py].tax = x; taxSum += x; cash -= x; }
      }
      const V = st.reduce((a, s) => a + s.sh * (s.last || 0) + s.left, 0) + cash;
      invested += flow; units += flow / tx[t];
      if (prevV > 0) twr *= (V - flow) / prevV;
      if (t > 0) twrB *= tx[t] / tx[t - 1];
      prevV = V; peak = Math.max(peak, twr); peakB = Math.max(peakB, twrB);
      out.d.push(d); out.v.push(V); out.b.push(units * tx[t]); out.inv.push(invested); out.twr.push(twr);
      out.dd.push(twr / peak - 1); out.ddB.push(twrB / peakB - 1); out.flows.push(flow);
    });
    Object.values(yr).forEach(r => { if (!r.settled) { r.tax = extraTax(opt.tax, r.D, r.I); r.est = true; } });   // 還沒到申報的只估算、不扣
    const n = out.d.length, yrs = n > 1 ? (Date.parse(out.d[n - 1]) - Date.parse(out.d[0])) / 31557600000 : 0;
    const years = []; let i0 = 0;
    out.d.forEach((d, i) => {
      if (i === n - 1 || out.d[i + 1].slice(0, 4) !== d.slice(0, 4)) {
        const y = d.slice(0, 4), a = i0 ? out.twr[i0 - 1] : 1, b = i0 ? tx[i0 - 1] : tx[0];
        years.push({ y, v: out.v[i], b: out.b[i], r: out.twr[i] / a - 1, rB: tx[i] / b - 1, ...Y(y) });
        i0 = i + 1;
      }
    });
    const ann = v => v ** (1 / Math.max(yrs, 1e-9)) - 1;
    // 跌深加碼的過去績效：每一筆加碼(和一般定額)各自用含息報酬指數算到最後一天的價值，再算資金加權年化(IRR)
    const end = out.d[n - 1];
    const lotStat = (pairs) => {   // pairs：[[s, lots]...]
      const all = []; let inv = 0, val = 0;
      pairs.forEach(([x, lots]) => lots.forEach(([d, i, amt]) => { const v = amt * x.tr[x.tr.length - 1] / x.tr[i]; inv += amt; val += v; all.push([d, amt]); }));
      all.sort((a, b) => a[0] < b[0] ? -1 : 1);
      const ds = all.map(a => a[0]).concat(end), fl = all.map(a => a[1]).concat(0);
      return { n: all.length, inv, val, irr: all.length ? xirr(ds, fl, val) : NaN, first: all.length ? all[0][0] : '' };
    };
    const dipBT = { rows: st.filter(x => x.h.dip > 0 && x.h.dipAmt > 0).map(x => ({ code: x.h.code, name: x.E.name, dip: x.h.dip, amt: x.h.dipAmt, ...lotStat([[x, x.dipLots]]), dca: lotStat([[x, x.dcaLots]]) })),
      tot: lotStat(st.map(x => [x, x.dipLots])), dca: lotStat(st.map(x => [x, x.dcaLots])) };
    return { ...out, dipBT, years, yrs, divNet, nhiSum, taxSum, dips, dipSum, dipMonthly: yrs > 0 ? dipSum / (yrs * 12) : 0, irr: xirr(out.d, out.flows, out.v[n - 1]), irrB: xirr(out.d, out.flows, out.b[n - 1]),
      cagr: ann(twr), cagrB: ann(twrB), mdd: Math.min(...out.dd), mddB: Math.min(...out.ddB) };
  }
  // 內部報酬率(年化)：每日投入 flows、最後一天的價值 end
  function xirr(dates, flows, end) {
    const t0 = Date.parse(dates[0]), cf = [];
    dates.forEach((d, i) => { if (flows[i]) cf.push([(Date.parse(d) - t0) / 31557600000, -flows[i]]); });
    cf.push([(Date.parse(dates[dates.length - 1]) - t0) / 31557600000, end]);
    const npv = r => cf.reduce((a, [t, v]) => a + v / (1 + r) ** t, 0);
    let lo = -0.99, hi = 2;
    if (npv(lo) * npv(hi) > 0) return NaN;
    for (let k = 0; k < 100; k++) { const mid = (lo + hi) / 2; if (npv(lo) * npv(mid) <= 0) hi = mid; else lo = mid; }
    return (lo + hi) / 2;
  }

  /* ---------- 三、退休規劃 ---------- */
  // 勞保老年年金(今天的幣值)：平均月投保薪資 × 年資 × 1.55%，或 × 0.775% ＋ 3,000，取高；提前或延後請領每年 ∓4%(最多 5 年)；年資未滿 15 年只能一次領
  function laborIns(P) {
    const ins = Math.min(P.wage, LABOR.insCap), yrs = P.liYears + Math.max(0, Math.min(P.retire, P.pensionAge) - P.age);
    if (yrs < LABOR.minYears) return { m: 0, yrs, ins, lump: true, months: yrs, forced: true };
    // 滿 15 年選一次領(限 98 年以前就有勞保年資的人)：年資 15 年以內每年 1 個月、超過的每年 2 個月，最多 45 個月
    if (P.liWay === 'lump') return { m: 0, yrs, ins, lump: true, months: Math.min(45, Math.min(yrs, 15) + 2 * Math.max(0, yrs - 15)), forced: false };
    const base = Math.max(ins * yrs * LABOR.rate1, ins * yrs * LABOR.rate2 + LABOR.plus);
    const adj = Math.max(-0.2, Math.min(0.2, (P.pensionAge - 65) * LABOR.adjPerYear));
    return { m: base * (1 + adj), yrs, ins, lump: false };
  }
  // 未來支出 → 每個月要付的錢：lump(頭期款、一次付清，賣股票付)、inst(分期月付，本息平均攤還)；金額是今天的幣值，依通膨換算到付款那年，分期金額之後固定
  const EXP_KINDS = { 買車: { amt: 0, every: 0, pay: 'loan', down: 25, n: 60, rate: 2.5 }, 買房: { amt: 0, every: 0, pay: 'loan', down: 25, n: 360, rate: 2.2 },
    就學貸款: { amt: 0, every: 0, pay: 'loan', down: 0, n: 96, rate: 1.775 },
    旅遊: { amt: 0, every: 0.5, pay: 'once', down: 0, n: 12, rate: 0 }, 裝潢款: { amt: 0, every: 0, pay: 'loan', down: 25, n: 6, rate: 0 }, 修繕款: { amt: 1e6, every: 10, pay: 'once', down: 0, n: 12, rate: 0 }, 醫療: { amt: 0, every: 1, pay: 'once', down: 0, n: 12, rate: 0 }, 其他: { amt: 0, every: 0, pay: 'once', down: 0, n: 12, rate: 0 } };
  // 大筆支出的資金來源：賣出股票、少扣款(從每月定期定額撥出，不夠的之後繼續少扣)、不動用股票(用自己的錢付)
  const EXP_SRC = [['sell', '賣出股票'], ['dca', '少扣款'], ['cash', '不動用股票']];
  const EXP_SRC_DEF = { 買車: 'dca', 買房: 'sell', 就學貸款: 'cash', 旅遊: 'cash', 裝潢款: 'cash', 修繕款: 'sell', 醫療: 'dca', 其他: 'cash' };
  // 分期的月付另外選資金來源(預設用自己的錢)：sell 每月賣股票付；dca 每月從定期定額少扣(定額不夠的往後延，退休後改賣股票)；cash 不動用股票
  const EXP_SRC2 = [['cash', '不動用股票'], ['dca', '少扣款'], ['sell', '賣出股票']];   // 少扣款：每月最多少扣到整筆定額
  // 一筆支出的預設值：賣出股票預設賣頭期款(一次付清就是全額，跟著金額與頭期款 % 變，直到自己改)，少扣款預設每月少扣 1 萬
  // sellWant、cutWant 是使用者要的金額；實際用的 sellAmt、cutM 每次重算時取「要的金額」和上限的較小者
  const expItem = (kind, age) => ({ kind, age, ...EXP_KINDS[kind], src: EXP_SRC_DEF[kind], src2: 'cash', sellAuto: true, cutWant: 10000, cutM: 10000 });
  const sellCap = v => Math.floor(v / 1000 + 1e-9) * 1000;   // 賣出股票的上限取到 0.1 萬(往下取)，畫面顯示的「最多」和實際上限一致
  const syncSell = e => { if (e.sellAuto) e.sellWant = e.pay === 'loan' ? e.amt * e.down / 100 : e.amt; e.sellAmt = e.sellWant; e.cutM = e.cutWant; return e; };
  // 資金來源：sell 賣出股票(每次最多賣 it.sellAmt，今天的幣值，其餘用自己的錢付)；dca 少扣款(每月最多少扣 it.cutM 元，付不完的往後延，退休時剩下的賣股票)；cash 不動用股票
  function expenseFlows(items, P) {
    const months = Math.round((P.end - P.age) * 12), mi = (1 + P.inf) ** (1 / 12) - 1, tRet = Math.round((P.retire - P.age) * 12);
    const lump = new Float64Array(months + 1), inst = new Float64Array(months + 1);
    const by = { sell: new Float64Array(months + 1), dca: new Float64Array(months + 1), cash: new Float64Array(months + 1) };   // 依資金來源分開
    const info = items.map(it => {
      const out = { occ: 0, first: null, hits: [], total: 0, interest: 0, sell: 0, sell2: 0, cut: 0, cut2: 0, own2: 0, cutEnd: null };
      if (!(it.amt > 0)) return out;
      const src = by[it.src] ? it.src : 'sell', owe = src === 'dca' ? new Float64Array(months + 1) : null;
      const src2 = by[it.src2] ? it.src2 : 'cash';   // 月付的資金來源
      const step = it.every > 0 ? it.every : Infinity;
      for (let a = Math.max(it.age, P.age); a < P.end - 1e-9; a += step) {
        const t0 = Math.round((a - P.age) * 12), f = (1 + mi) ** t0, price = it.amt * f;
        let pmt = 0, down = price, n = 0, interest = 0;
        if (it.pay === 'loan') {
          down = price * Math.min(100, Math.max(0, it.down)) / 100; n = Math.max(1, Math.round(it.n));
          const P0 = price - down, i = it.rate / 100 / 12;
          pmt = i ? P0 * i / (1 - (1 + i) ** -n) : P0 / n; interest = pmt * n - P0;
        }
        let budget = src === 'sell' ? Math.max(0, it.sellAmt ?? Infinity) * f : 0;
        const put = (t, v) => {   // 一筆付款依資金來源分配
          if (t > months || v <= 0) return;
          if (src === 'sell') { const x = Math.min(v, budget); budget -= x; by.sell[t] += x; by.cash[t] += v - x; out.sell += x; }
          else if (src === 'dca') owe[t] += v;
          else by.cash[t] += v;
        };
        const put2 = (t, v) => {   // 月付：賣股票/ 少扣款(每月最多少扣到整筆定額，超過的用自己的錢；退休後沒有定額，改賣股票) / 自己的錢
          if (t > months || v <= 0) return;
          if (src2 === 'sell' || (src2 === 'dca' && t >= tRet)) { by.sell[t] += v; out.sell2 += v; }
          else if (src2 === 'dca') { const c = Math.min(v, P.dca || 0); by.dca[t] += c; out.cut2 += c; by.cash[t] += v - c; out.own2 += v - c; }
          else by.cash[t] += v;
        };
        if (t0 <= months) lump[t0] += down;
        put(t0, down);
        for (let m = 0; m < n; m++) { if (t0 + m <= months) inst[t0 + m] += pmt; put2(t0 + m, pmt); }
        out.occ++; out.total += price + interest; out.interest += interest; out.hits.push({ age: a, down });
        if (!out.first) out.first = { age: a, price, down, pmt, n, interest, endAge: a + n / 12 };
        if (step === Infinity) break;
      }
      if (owe) {   // 少扣款：每月最多少扣 cutM，扣不完的往後延；退休後還沒付的改賣股票
        let left = 0; const cap = Math.max(0, it.cutM || 0);
        for (let t = 0; t <= months; t++) {
          left += owe[t];
          if (left <= 0) continue;
          if (t < tRet) { const c = Math.min(left, cap); by.dca[t] += c; left -= c; out.cut += c; if (c > 0) out.cutEnd = P.age + (t + 1) / 12; }
          else { by.sell[t] += left; out.sell += left; left = 0; }
        }
      }
      return out;
    });
    return { lump, inst, ...by, info };
  }

  // 逐月推估：資產 A(股票組合)、勞退專戶 Lb；退休前定期定額與自提，退休後花費先用月領、再用配息、不夠賣股。
  // 大筆支出依資金來源：賣出股票；少扣款(從定額撥出，扣不完的之後繼續少扣，退休時還沒扣完的改賣股票)；不動用股票(退休前用自己的錢，退休後用月領，不夠記為「缺口」)。
  // 現金流量(每年)：流入 = 可用收入、稅後配息、勞保勞退月領、賣股票、缺口；流出 = 勞退自提、投入股票(定額＋配息再投入)、大筆支出、生活花費、月領沒用完的結餘
  function plan(P, mix) {
    const months = Math.round((P.end - P.age) * 12), mr = (1 + P.r) ** (1 / 12) - 1, my = P.y / 12, pg = mr - my;
    const mi = (1 + P.inf) ** (1 / 12) - 1, rl = (1 + P.rL) ** (1 / 12) - 1, sellCost = (P.stt ?? STT) + P.feeRate;
    const dca = P.dca, tRet = Math.round((P.retire - P.age) * 12);
    const lpStart = Math.max(60, P.retire), tLp = Math.round((lpStart - P.age) * 12);
    const tLi = Math.round((P.pensionAge - P.age) * 12);   // 勞保年資未滿 15 年：請領年齡一次領(平均月投保薪資 × 年資)，放進股票
    const lpYrs = (P.lpYears || 0) + Math.max(0, Math.min(P.retire, lpStart) - P.age), lpLump = lpYrs < 15 || P.lpWay === 'lump';   // 勞退年資(工作年資)
    const contrib = Math.min(P.wage, LABOR.pensionCap) * (LABOR.employer + P.selfPct);
    let A = P.A0, cost = P.A0, Lb = P.L0, LbRet = 0, lpM = 0, owe = 0, pendLump = 0, depleted = null, tau = 0, acc = null;
    const rows = [], ser = { age: [], A: [], real: [], C: [] };   // C：累計投入的本金(目前市值＋定額、年終、一次領放進來的錢；賣出依比例扣掉，配息再投入不算)
    // 年底結算：領現金的配息(退休前)或月領的結餘(退休後)，扣掉賣不到的股票與「不動用股票」的支出還剩多少；負的是缺口
    const close = a => { if (a.pre) a.spend += Math.max(0, a.free); else a.spare += Math.max(0, a.free); a.gap += Math.max(0, -a.free); return a; };
    for (let t = 0; t <= months; t++) {
      const age = P.age + t / 12, pre = t < tRet, infl = (1 + mi) ** t;
      if (t === tLp) {   // 勞退：年資滿 15 年，專戶餘額依平均餘命(約活到 84 歲、至少 10 年)攤成月領、之後固定；未滿 15 年一次領，放進股票
        LbRet = Lb;
        if (lpLump) pendLump = Lb;
        else { const N = Math.max(10, 84 - lpStart) * 12, i = LABOR.annRate / 12; lpM = Lb * i / (1 - (1 + i) ** -N); }
        Lb = 0;
      }
      if (t % 12 === 0) {   // 每年重估一次稅率：配息規模 × 配息來源比例
        const G = A * P.y, o = taxAt(P.tax, t / 12, pre);
        const Dv = G * mix.div, I = G * mix.intD, per = mix.payN ? 1 / mix.payN : 1;
        const nhi = (Dv * per >= TAX.nhiMin ? Dv * TAX.nhi : 0) + (I * per >= TAX.nhiMin ? I * TAX.nhi : 0);
        tau = G > 0 ? Math.max(-0.5, (extraTax(o, Dv, I) + nhi) / G) : 0;
        if (acc) rows.push(close(acc));
        acc = { age: Math.floor(age + 1e-9), pre, A0: A, gain: 0, div: 0, save: 0, self: 0, spend: 0, other: 0, sell: 0, sellIn: 0, exp: 0, lump: 0, L: 0, n: 0, inc: 0, gap: 0, invest: 0, spare: 0, cut: 0, free: 0, bonus: 0, lpLump: 0, liLump: 0 };
      }
      if (t === months) break;
      if (pendLump) { A += pendLump; cost += pendLump; acc.lpLump += pendLump; acc.invest += pendLump; pendLump = 0; }
      if (t === tLi && P.pensionAuto && P.liLump > 0) { const v = P.liLump * infl; A += v; cost += v; acc.liLump += v; acc.invest += v; }
      const net = A * my * (1 - tau);
      acc.gain += A * mr; acc.div += net; acc.n++;
      A *= 1 + pg;
      if (t < tLp) Lb = Lb * (1 + rl) + (pre ? contrib * infl : 0);
      const self = pre ? Math.min(P.wage, LABOR.pensionCap) * P.selfPct * infl : 0;
      const X = P.exp, eS = X ? X.sell[t] : 0, eD = X ? X.dca[t] : 0, eC = X ? X.cash[t] : 0;
      acc.lump += X ? X.lump[t] : 0;
      // 賣股票付 amt(實拿)，資產不夠時賣光，付不出的記為缺口
      // 賣股票拿 amt(實拿)：最多賣到當下的資產，賣不到的改用領現金的配息(退休後是月領)，年底結算不夠的才是缺口
      const sellFor = amt => { if (amt <= 0) return; let s = amt / (1 - sellCost); if (s > A) { acc.free -= amt - A * (1 - sellCost); s = Math.max(A, 0); if (depleted === null) depleted = age; }
        if (A > 0) cost *= Math.max(0, 1 - s / A);
        A -= s; acc.sell += s; acc.sellIn += s * (1 - sellCost); };
      if (pre) {
        owe += eD;
        const cut = Math.min(dca, owe), inv = dca - cut; owe -= cut;
        const incT = dca + self + eC;   // 自己的錢(薪水、存款)：付定期定額、勞退自提與「不動用股票」的支出
        A += inv; cost += inv; acc.save += inv; acc.cut += cut; acc.self += self; acc.inc += incT;
        if (P.bonusAmt > 0 && (((P.m0 || 1) - 1 + t) % 12) + 1 === P.bonusM) {   // 年終加碼的月份(領年終當月或下月)：加碼固定金額(最多整筆年終，年終隨通膨調高)
          const b = Math.min(P.bonusAmt, P.bonus * infl); A += b; cost += b; acc.save += b; acc.invest += b; acc.bonus += b;
        }
        const rf = P.rf ?? 1;   // 配息再投入的比例(各檔設定不同時，依市值與定額加權)
        acc.invest += inv + net * rf;
        A += net * rf;
        acc.free += net * (1 - rf);   // 不再投入的配息領現金；賣股票賣不到的部分會從這裡扣，年底結算不夠的才是缺口
        acc.exp += cut + eS + eC;
        sellFor(eS);
      } else {
        const spend = P.spend * infl, etf = eS + eD + owe; owe = 0;
        // 勞保年金(隨物價調整)＋勞退月領(自動估算時名目固定；自己填的當今天的幣值)
        const other = (age >= P.pensionAge ? (P.pensionAuto ? P.liM : P.liManual || 0) * infl : 0) + (t >= tLp ? (P.pensionAuto ? lpM : (P.lpManual || 0) * infl) : 0);
        let o = other;
        const u1 = Math.min(o, spend + etf); o -= u1;
        const need = spend + etf - u1;
        acc.free += o - eC;   // 不動用股票的支出只用月領付(一整年合計)
        acc.spend += spend; acc.other += other; acc.exp += etf + eC;
        if (net >= need) { A += net - need; acc.invest += net - need; }
        else sellFor(need - net);
      }
      A = Math.max(A, 0);
      acc.L = Lb;
      ser.age.push(age + 1 / 12); ser.A.push(A); ser.real.push(A / (1 + mi) ** (t + 1)); ser.C.push(cost);
    }
    if (acc && acc.n) rows.push(close(acc));
    rows.forEach((r, k) => { r.A1 = k + 1 < rows.length ? rows[k + 1].A0 : A; });
    return { rows, ser, depleted, final: A, Aret: tRet > 0 ? ser.A[tRet - 1] : P.A0, lpM, LbRet, lpStart, lpYrs, lpLump, lpToday: lpM / (1 + P.inf) ** (lpStart - P.age), contrib };
  }
  /* ---------- 畫面(白板手繪風) ---------- */
  const DEFAULT_ROWS = [['0050', 0, 10000], ['2330', 0, 0]].map(([code, qty, dca]) => ({ code, qty, unit: 'lot', dca, day: 5, re: 'pay', dip: 10, dipAmt: dca }));
  const ROUGH = '<svg class="wb-defs" width="0" height="0" aria-hidden="true" focusable="false"><filter id="rtRough"><feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="2" seed="5"/><feDisplacementMap in="SourceGraphic" scale="4"/></filter></svg>';
  const ARROW = '<svg viewBox="0 0 64 30" aria-hidden="true"><path d="M3 22 C 18 6, 38 4, 56 14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M47 7 L57 14 L46 20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5 L14.6 9 L21.5 9.4 L16.1 13.7 L18 20.6 L12 16.7 L6 20.6 L7.9 13.7 L2.5 9.4 L9.4 9 Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
  // 手繪插圖(線稿，套 #rtRough 抖動)；class="a" 的線條用強調色
  const DOODLES = {
    coins: '<ellipse cx="30" cy="50" rx="17" ry="5"/><path d="M13 50v-6M47 50v-6"/><ellipse cx="30" cy="44" rx="17" ry="5"/><path d="M13 44v-6M47 44v-6"/><ellipse cx="30" cy="38" rx="17" ry="5"/><circle class="a" cx="46" cy="18" r="10"/><path class="a" d="M46 12v12M43 15h5a2.5 2.5 0 0 1 0 5h-5"/>',
    piggy: '<ellipse cx="30" cy="38" rx="19" ry="13"/><ellipse cx="50" cy="38" rx="4" ry="5"/><path d="M21 27l3-8 6 6M20 50v6M38 50v6M11 35q-6-2-3-7M26 28h8"/><circle cx="42" cy="33" r="1.3" fill="currentColor"/><circle class="a" cx="30" cy="12" r="6"/>',
    calendar: '<rect x="9" y="14" width="46" height="40" rx="4"/><path d="M9 25h46M21 8v11M43 8v11M17 33h6M29 33h6M41 33h6M17 43h6M29 43h6"/><circle class="a" cx="44" cy="44" r="6"/>',
    sprout: '<path d="M32 56V30"/><path class="a" d="M32 38C20 38 13 30 13 21c12 0 19 7 19 17zM32 31c0-11 8-18 19-18 0 11-8 18-19 18z"/><path d="M20 56h24l-3-7H23z"/>',
    beach: '<path class="a" d="M8 30Q32 4 56 30Q46 24 40 30Q34 24 28 30Q22 24 16 30Q12 26 8 30z"/><path d="M32 22l4 34M6 56q6-4 12 0t12 0 12 0 12 0"/><circle cx="52" cy="10" r="4"/>',
    house: '<path d="M8 32L32 12l24 20"/><path d="M14 28v26h36V28"/><path class="a" d="M28 54V40h8v14"/><path d="M44 21v-8h5v12"/>',
    roller: '<rect x="10" y="10" width="38" height="14" rx="4"/><path d="M48 17h6v14H30v8"/><path class="a" d="M27 39h6v17h-6z"/>',
    med: '<rect x="10" y="16" width="44" height="36" rx="6"/><path d="M24 16v-5h16v5"/><path class="a" d="M32 25v18M23 34h18"/>',
    car: '<path d="M6 44v-9l9-11h24l11 11h8v9z"/><path d="M17 25l-2 10h33"/><circle class="a" cx="18" cy="45" r="5"/><circle class="a" cx="46" cy="45" r="5"/>',
    plane: '<path d="M6 30L58 10 44 54 33 37z"/><path class="a" d="M33 37L58 10M33 37l-3 12 8-7"/>',
    cap: '<path d="M6 24l26-12 26 12-26 12z"/><path d="M16 29v12q16 9 32 0V29"/><path class="a" d="M54 26v14"/>',
    chart: '<path d="M10 8v46h48"/><path class="a" d="M15 46l11-13 9 7 18-22"/><path class="a" d="M45 18h8v8"/>',
  };
  const DOOD = (k, cls = '') => `<span class="rt-doodle ${cls}" aria-hidden="true"><svg viewBox="0 0 64 64">${DOODLES[k]}</svg></span>`;
  const ICON = k => `<svg class="rt-ico" viewBox="0 0 64 64" aria-hidden="true">${DOODLES[k]}</svg>`;
  const KIND_ICON = { 買車: 'car', 買房: 'house', 就學貸款: 'cap', 旅遊: 'plane', 裝潢款: 'roller', 修繕款: 'roller', 醫療: 'med', 其他: 'coins' };
  const CSS = `
    .rt-wb{--wb-board:#161B23;--wb-frame:#3A4152;--wb-frame2:#566074;--wb-ink:#E7EAEE;--wb-dim:#A9B1BE;--wb-line:#4F5868;--wb-hl:rgba(253,224,71,.26);--wb-shadow:rgba(0,0,0,.45);
      --wb-font:'Ink Free','DFKai-SB','BiauKai','Kaiti TC','TW-Kai','標楷體','KaiTi','STKaiti',var(--font-body);--wb-hand:255px 14px 225px 14px / 14px 225px 14px 255px;
      --text:var(--wb-ink);--dim:var(--wb-dim);--mute:var(--wb-dim);--border:var(--wb-line);--panel:var(--wb-board);--panel2:var(--wb-board);
      position:relative;padding:30px 30px 40px;border-radius:16px;color:var(--wb-ink);background:var(--wb-board);
      box-shadow:inset 0 0 0 10px var(--wb-frame),inset 0 0 0 12px var(--wb-frame2),inset 0 14px 18px -10px var(--wb-shadow),0 20px 40px -30px var(--shadow);}
    :root[data-theme="light"] .rt-wb{--wb-board:#FFFFFF;--wb-frame:#C9CED6;--wb-frame2:#A3ABB7;--wb-ink:#1F2937;--wb-dim:#4B5563;--wb-line:#B4BBC6;--wb-hl:rgba(253,224,71,.72);--wb-shadow:rgba(20,25,35,.10);}
    .rt-wb::after{content:'';position:absolute;left:12%;right:12%;bottom:-9px;height:10px;border-radius:0 0 10px 10px;background:var(--wb-frame);box-shadow:inset 0 3px 4px -2px var(--wb-shadow);}
    .rt-wb .wb-defs{position:absolute;width:0;height:0;overflow:hidden;}
    .rt-wb .panel{position:relative;background:transparent;border:none;border-radius:8px;padding:18px 20px;margin-bottom:22px;}
    .rt-wb .panel::before{content:'';position:absolute;inset:0;border:2px solid var(--wb-line);border-radius:inherit;filter:url(#rtRough);pointer-events:none;}
    .rt-title{display:flex;align-items:center;gap:14px;margin:0 0 6px;}
    .rt-title h2{margin:0;font-family:var(--wb-font);font-weight:400;font-size:clamp(28px,3vw,38px);position:relative;}
    .rt-title h2 span{color:var(--amber);}
    .rt-title .ar{width:64px;height:30px;color:var(--amber);transform:rotate(8deg);}
    .rt-title h2{white-space:nowrap;} .rt-mob{display:none;}
    .rt-wb h3{font-family:var(--wb-font);font-weight:400;font-size:22px;text-transform:none;letter-spacing:0;color:var(--wb-ink);margin:0 0 12px;display:flex;align-items:center;gap:8px;}
    .rt-wb h3 svg{width:20px;height:20px;color:var(--amber);filter:url(#rtRough);flex:0 0 20px;}
    .rt-wb h4.subhead{font-family:var(--wb-font);font-weight:400;font-size:17px;margin:18px 0 10px;}
    .rt-hl{background:linear-gradient(transparent 58%,var(--wb-hl) 58%);padding:0 2px;}
    .rt-wb .stat{position:relative;background:transparent;border:none;border-radius:var(--wb-hand);}
    .rt-wb .stat::before{content:'';position:absolute;inset:0;border:1.6px solid var(--wb-line);border-radius:inherit;filter:url(#rtRough);pointer-events:none;}
    .rt-wb .stat .l{font-size:12px;line-height:1.55;}
    .rt-wb .stat.key .v{background:linear-gradient(transparent 58%,var(--wb-hl) 58%);display:inline-block;padding:0 3px;}
    .rt-rows{width:100%;border-collapse:collapse;font-size:13px;}
    .rt-rows th{color:var(--dim);font-weight:500;font-size:12px;text-align:left;padding:4px 6px;}
    .rt-rows td{padding:4px 6px;}
    .rt-wb input,.rt-wb select{background:transparent;color:var(--wb-ink);border:1.5px solid var(--wb-line);border-radius:8px 3px 9px 4px / 4px 9px 3px 8px;padding:6px 8px;font:inherit;width:100%;box-sizing:border-box;}
    .rt-wb input:focus,.rt-wb select:focus{outline:none;border-color:var(--amber);}
    .rt-wb input[readonly]{border-style:dashed;color:var(--wb-dim);}
    .rt-wb select option{background:var(--bg);color:var(--text);}
    .rt-rows .dip{display:flex;align-items:center;gap:4px;font-size:11.5px;color:var(--dim);white-space:nowrap;}
    .rt-rows .dip input{width:58px;}
    .rt-rows .dip input.amt{width:84px;}
    .rt-wb a{color:var(--amber);}
    .rt-rows td.nm{color:var(--dim);font-size:12px;min-width:120px;}
    .rt-rows .x{background:none;border:none;color:var(--mute);cursor:pointer;font-size:16px;width:auto;}
    .rt-deps{display:flex;flex-wrap:wrap;gap:6px;align-items:center;} .rt-dep{display:inline-flex;align-items:center;gap:3px;white-space:nowrap;} .rt-dep input{width:56px;} .rt-dep .x{background:none;border:none;color:var(--mute);cursor:pointer;font-size:14px;padding:0 2px;} .rt-deps .rt-btn{padding:3px 10px;font-size:14px;}
    .rt-win{background:rgba(240,180,41,.22);font-weight:700;}
    .rt-disc{margin-top:14px;padding:10px 14px;border:1.5px dashed var(--amber);border-radius:var(--wb-hand);font-size:13px;line-height:1.7;color:var(--wb-ink);} .rt-disc ul{margin:4px 0 0;padding-left:20px;}
    #rtNow tr>:nth-child(2),#rtNow tr>:last-child,#rtFut tr>:nth-child(2),#rtFut tr>:nth-last-child(2){background:rgba(91,155,213,.15);font-weight:600;}
    .rt-wb input:disabled{opacity:.45;cursor:not-allowed;}
    .rt-form.rt-six{grid-template-columns:repeat(6,minmax(0,1fr));} @media (max-width:980px){ .rt-form.rt-six{grid-template-columns:repeat(auto-fit,minmax(150px,1fr));} }
    .rt-advice{padding:10px 14px;border:1.5px solid rgba(91,155,213,.6);border-radius:var(--wb-hand);background:rgba(91,155,213,.08);font-size:13.5px;line-height:1.7;} .rt-best td{background:rgba(240,180,41,.18);font-weight:700;}
    /* 手機：我的持股、大筆支出改成一列一張卡片；表單兩欄 */
    @media (max-width:600px){
      .rt-wb .rt-form{grid-template-columns:repeat(2,minmax(0,1fr)) !important;gap:10px 12px;}
      .rt-wb .rt-form>div[style*="span 2"],.rt-wb .rt-form>div[style*="1/-1"]{grid-column:1/-1 !important;}
      #rtRows thead,#rtExp thead{display:none;}
      #rtRows,#rtRows tbody,#rtExp,#rtExp tbody{display:block;width:100%;}
      #rtRows tr,#rtExp tr{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 12px;padding:12px 0;border-bottom:1px dashed var(--wb-dim);position:relative;}
      #rtRows td,#rtExp td{display:block;width:auto !important;min-width:0 !important;padding:0 !important;border:none !important;background:none !important;}
      #rtRows td[data-l]::before,#rtExp td[data-l]::before{content:attr(data-l);display:block;font-size:11.5px;color:var(--dim);margin-bottom:2px;}
      #rtRows td input,#rtRows td select,#rtExp td input,#rtExp td select{width:100% !important;max-width:100%;}
      #rtRows .dip input{width:52px !important;} #rtRows .dip input.amt{width:76px !important;} #rtRows .dip{white-space:nowrap;font-size:13px;}
      #rtRows td.c-code{grid-column:1;} #rtRows .rt-nm{white-space:normal;} #rtRows td.c-nm{grid-column:2;align-self:end;white-space:normal;padding-right:24px !important;} #rtRows td.c-full,#rtExp td.c-full{grid-column:1/-1;}
      #rtRows td.c-x{position:absolute;top:8px;right:0;}
      #rtExp td.c-na{display:none;}
      #rtTaxInfo td,#rtTaxInfo th{white-space:normal !important;padding-left:6px !important;padding-right:6px !important;}
      #rtExp td[data-l="幾歲"] input{width:70% !important;display:inline-block;}
      /* 版面放大：白板外框與區塊內距縮小，字大一點 */
      .rt-wb{padding:20px 8px 28px !important;box-shadow:inset 0 0 0 5px var(--wb-frame),inset 0 0 0 6px var(--wb-frame2),0 20px 40px -30px var(--shadow);}
      .rt-wb .panel{padding:20px 9px 14px;}
      .rt-title{gap:8px;} .rt-title .ar{display:none;} .rt-title .big{width:52px;height:52px;margin-right:4px;}
      .rt-wb .rt-hint{font-size:12px;} .rt-wb .rt-form label{font-size:13px;} .rt-wb .stat .l{font-size:12.5px;} .rt-wb table.stattable{font-size:12.5px;} .rt-wb table.stattable th{font-size:12px;}
      .rt-wb .rt-form .chk{min-height:44px;margin-top:0;} .rt-wb .rt-form .chk input{width:20px;height:20px;flex:0 0 20px;}
      .rt-advice{padding:8px 6px;font-size:13.5px;} .rt-advice td,.rt-advice th{white-space:normal !important;padding-left:5px !important;padding-right:5px !important;}
      #rtBonusAuto{white-space:nowrap;}
      /* 股票卡片：右邊放名稱與最新收盤 */
      #rtRows .c-code .rt-nm{display:none;} #rtRows td.c-nm::before{display:none !important;} #rtRows td.c-nm{align-self:center;font-size:13px;color:var(--dim);} #rtRows .rt-mob{display:inline;} #rtRows div.rt-mob{display:block;font-size:14px;margin-bottom:2px;}
      /* 跌深加碼試算：一檔一張卡片，直向排列 */
      .rt-bt thead{display:none;} .rt-bt,.rt-bt tbody,.rt-bt tr,.rt-bt td{display:block;width:100%;box-sizing:border-box;}
      .rt-bt tr{padding:8px 0;border-bottom:1px dashed var(--wb-line);}
      .rt-bt td{display:flex;justify-content:space-between;gap:10px;border:none !important;padding:2px 4px !important;text-align:right;}
      .rt-bt td.l{font-weight:600;text-align:left;}
      .rt-bt td[data-l]::before{content:attr(data-l);color:var(--dim);text-align:left;}
    }
    .rt-how{color:var(--dim);white-space:normal !important;font-size:12.5px;}
    .rt-taxdue td{background:rgba(240,180,41,.2);}
    /* 各主題區塊：外框與標題底色用不同顏色區分 */
    .rt-wb .rt-c1{--pc:240,180,41;} .rt-wb .rt-c2{--pc:91,155,213;} .rt-wb .rt-c3{--pc:76,175,80;} .rt-wb .rt-c4{--pc:156,110,220;} .rt-wb .rt-c5{--pc:230,110,90;}
    .rt-wb .panel[class*="rt-c"]::before{border-color:rgba(var(--pc),.85);}
    .rt-wb .panel[class*="rt-c"]>h3{background:rgba(var(--pc),.2);border-left:4px solid rgba(var(--pc),.9);padding:4px 14px 4px 10px;border-radius:6px;width:fit-content;max-width:100%;}
    .rt-wb .panel[class*="rt-c"]>h3 svg{color:rgb(var(--pc));}
    .rt-wb .rt-px{font-size:12px;color:var(--mute);margin-top:3px;padding-left:2px;white-space:nowrap;}
    .rt-wb .rt-mv{width:0;overflow:visible;}   /* 市值文字可以延伸到右邊單位欄下方，不撐寬庫存欄 */
    #rtRows tbody td{vertical-align:top;} #rtRows tbody td.c-nm{padding-top:15px;}   /* 代號、庫存底下有小字：整列靠上對齊，選單不會往下掉蓋到市值 */
    .rt-wb .rt-nm{white-space:nowrap;font-size:12.5px;color:var(--text);opacity:.85;} .rt-wb .rt-nm.warn{color:var(--up);opacity:1;}
    .rt-wb input.rt-bad{border-color:var(--up) !important;box-shadow:0 0 0 2px rgba(239,83,80,.25);}
    .rt-tip{position:fixed;z-index:50;background:var(--up);color:#fff;font-size:12px;padding:3px 8px;border-radius:5px;pointer-events:none;opacity:0;transition:opacity .15s;white-space:nowrap;}
    .rt-tip.on{opacity:1;}
    .rt-btn:disabled{opacity:.45;cursor:not-allowed;}
    .rt-wb .rt-save{background:rgba(240,180,41,.25);padding:1px 6px;border-radius:4px;font-weight:600;}
    .rt-btn{background:transparent;color:var(--wb-ink);border:1.5px solid var(--wb-ink);border-radius:var(--wb-hand);padding:6px 16px;cursor:pointer;font-family:var(--wb-font);font-size:16px;}
    .rt-btn:hover{color:var(--amber);border-color:var(--amber);}
    .rt-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px 18px;}
    .rt-form label{display:block;font-size:12px;color:var(--dim);margin-bottom:5px;}
    .rt-form .chk{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--wb-ink);margin-top:22px;}
    .rt-form .chk input{width:auto;}
    .rt-taxgrid{display:grid;grid-template-columns:minmax(0,760px) 220px;gap:14px;align-items:start;} @media (max-width:980px){ .rt-taxgrid{grid-template-columns:1fr;} }
    .rt-form.rt-budget{grid-template-columns:repeat(4,minmax(120px,170px));} @media (max-width:600px){ .rt-form.rt-budget{grid-template-columns:repeat(2,minmax(0,1fr));} }
    .rt-form.rt-one{grid-template-columns:84px 84px 84px minmax(150px,1.2fr) minmax(180px,1.8fr) 84px;}
    @media (max-width:860px){ .rt-form.rt-one{grid-template-columns:repeat(auto-fit,minmax(120px,1fr));} }
    .rt-wb .tablewrap{overflow-x:auto;}
    .rt-tagline{font-family:var(--wb-font);font-size:15px;color:var(--wb-dim);margin:-6px 0 12px;}
    .rt-src{display:flex;height:12px;border-radius:6px;overflow:hidden;margin:6px 0 4px;}
    .rt-src i{display:block;height:100%;}
    .rt-leg{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:12px;color:var(--dim);}
    .rt-leg b{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:5px;vertical-align:-1px;}
    .rt-tag{font-size:10.5px;padding:1px 6px;border-radius:8px;background:var(--amber-soft);color:var(--amber);margin-left:4px;white-space:nowrap;}
    .rt-tag.past{background:rgba(91,141,239,.14);color:var(--blue);}
    .rt-warn{color:var(--up);} .rt-ok{color:var(--down);}
    .rt-hint{font-size:11px;color:var(--mute);margin-top:3px;line-height:1.5;}
    .rt-hint.warn{color:var(--up);}
    .rt-note{position:relative;margin-top:8px;padding:14px 16px;font-size:12px;line-height:1.75;color:var(--wb-dim);background:rgba(253,224,71,.06);border-radius:4px;transform:rotate(-.3deg);}
    .rt-note::before{content:'';position:absolute;inset:0;border:1.5px dashed var(--wb-line);border-radius:inherit;filter:url(#rtRough);pointer-events:none;}
    .rt-wb table.stattable{border:none;}
    .rt-wb table.stattable th{background:transparent;border-bottom:1.5px solid var(--wb-line);}
    .rt-wb table.stattable td.l{text-align:left;}
    .rt-wb tr.past td{color:var(--wb-dim);}
    .rt-doodle{position:absolute;top:-26px;right:22px;width:62px;height:62px;color:var(--wb-dim);filter:url(#rtRough);pointer-events:none;transform:rotate(-6deg);}
    .rt-doodle.r{transform:rotate(7deg);right:96px;}
    .rt-doodle svg,.rt-ico{width:100%;height:100%;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round;}
    .rt-doodle .a,.rt-ico .a{stroke:var(--amber);}
    .rt-ico{width:22px;height:22px;flex:0 0 22px;color:var(--wb-dim);}
    .rt-kind{display:flex;align-items:center;gap:6px;}
    .rt-kind-ic{display:flex;flex-direction:column;align-items:center;gap:0;} .rt-kind-ic .x{font-size:12px;padding:0;line-height:1;}
    #rtExp select{min-width:0;width:auto;padding-left:6px;padding-right:18px;} #rtExp td,#rtExp th{padding-left:3px;padding-right:3px;} #rtExp tr>:nth-child(6),#rtExp tr>:nth-child(7),#rtExp .g-down{background:rgba(91,155,213,.13);} #rtExp tr>:nth-child(n+8),#rtExp .g-inst{background:rgba(240,180,41,.11);} #rtExp tr.rt-grp>th{background:none;} #rtExp tr.rt-grp>th.g-down{background:rgba(91,155,213,.28);border-radius:6px 6px 0 0;} #rtExp tr.rt-grp>th.g-inst{background:rgba(240,180,41,.26);border-radius:6px 6px 0 0;} #rtExp tr>:nth-child(6){border-left:2px solid rgba(91,155,213,.6);} #rtExp tr>:nth-child(8){border-left:2px solid rgba(240,180,41,.6);} #rtExp tr.rt-grp>th{border-left:none;} #rtExp input{padding-left:5px;padding-right:3px;}
    .rt-src2{display:flex;flex-direction:column;gap:4px;} .rt-sub{display:flex;align-items:center;gap:4px;font-size:11.5px;color:var(--dim);white-space:nowrap;}
    .rt-title .big{width:74px;height:74px;margin-left:auto;margin-right:110px;color:var(--wb-dim);filter:url(#rtRough);}
    .rt-wb .panel{padding-top:22px;}
    .rt-title .big .rt-ico{width:100%;height:100%;}
    .rt-wb h4.subhead .rt-ico{vertical-align:-5px;margin-right:4px;}
    @media (max-width:860px){ .rt-wb{padding:22px 14px 30px;} }
  `;

  async function mount(el, load) {
    el.innerHTML = `<div class="panel"><div class="empty"><p>正在載入資料…</p></div></div>`;
    let L, TX;
    try { [L, TX] = await Promise.all([load('list.json'), load('taiex.json')]); }
    catch (e) { el.innerHTML = `<div class="panel"><div class="empty"><h3>資料載入失敗</h3><p>${esc(e.message)}</p></div></div>`; return; }
    const byCode = Object.fromEntries(L.list.map(x => [x.code, x]));
    const D = {};
    // 個股檔的日期壓縮成 d0(第一天)＋ dd(和前一筆差幾天)，這裡還原成 d
    const unpack = E => { if (!E.d && E.d0) { const t = new Date(E.d0 + 'T00:00:00Z'), d = [E.d0]; E.dd.forEach(k => { t.setUTCDate(t.getUTCDate() + k); d.push(t.toISOString().slice(0, 10)); }); E.d = d; } return E; };
    const getE = async code => D[code] || (D[code] = unpack(await load(`stock/${code}.json`)));
    const rows = DEFAULT_ROWS.map(r => ({ ...r }));
    const tenY = String(+L.asof.slice(0, 4) - 10) + L.asof.slice(4);

    el.innerHTML = `<style>${CSS}</style><div class="rt-wb">${ROUGH}
      <div class="rt-title"><h2>存股<span>退休</span>計算機</h2><span class="ar">${ARROW}</span><span class="big">${ICON('beach').replace('rt-ico', 'rt-ico big-i')}</span></div>
      <p class="rt-tagline">每個月領多少息、什麼時候領？定期定額存到退休，夠不夠花？(資料到 ${esc(L.asof)})</p>

      <div class="panel rt-c1">${DOOD('coins')}
        <h3>${STAR}我的持股</h3>
        <h4 class="subhead" style="margin-top:4px">${ICON('coins')} 每月收支</h4>
        <div class="rt-form rt-budget">
          <div><label>月薪(稅前，元)</label><input type="number" id="rtWage" min="0" step="1000" value="50000"></div>
          <div><label>固定支出(元/月)</label><input type="number" id="rtFix" min="0" step="1000" value="0"></div>
          <div><label>變動支出(元/月)</label><input type="number" id="rtVar" min="0" step="1000" value="0"></div>
          <div><label>其他(元/月)</label><input type="number" id="rtOth" min="0" step="1000" value="0"></div>
        </div>
        <p class="rt-hint" style="margin-top:4px">固定支出：房租或房貸、水電瓦斯、電信、保險等每月差不多的錢；變動支出：餐費、交通、購物、娛樂；其他：孝親費、捐款等。月薪也用來算勞保投保薪資、勞退提繳工資與所得稅(三、其他規劃有勾選時)。</p>
        <p class="rt-hint" id="rtBudget" style="margin-top:2px"></p>
        <h4 class="subhead">${ICON('coins')} 領年終加碼</h4>
        <div class="rt-form">
          <div><label>年終獎金(元)</label><input type="number" id="rtBonus" min="0" step="10000" placeholder="自動"><div class="rt-hint" id="rtBonusAuto">空白 = 月薪 × 2 個月</div></div>
          <div><label>幾月領年終</label><select id="rtBonusM">${Array.from({ length: 12 }, (_, k) => `<option value="${k + 1}"${k === 1 ? ' selected' : ''}>${k + 1} 月</option>`).join('')}</select></div>
          <div><label>什麼時候投入</label><select id="rtBonusWhen"><option value="0">當月投入</option><option value="1">下月投入</option><option value="none" selected>不投入</option></select></div>
          <div><label>每年加碼(元)</label><input type="number" id="rtBonusAmt" min="0" step="10000" value="50000"><div class="rt-hint" id="rtBonusHint"></div></div>
        </div>
        <h4 class="subhead">${ICON('chart')} 持有與定期定額</h4>
        <div class="tablewrap"><table class="rt-rows" id="rtRows"></table></div>
        <datalist id="rtList">${L.list.map(x => `<option value="${x.code} ${esc(x.name)}">`).join('')}</datalist>
        <div style="margin-top:10px;"><button class="rt-btn" id="rtAdd">＋ 新增一檔</button></div>
        <p class="rt-hint" style="margin-top:6px">跌深加碼：扣款日的收盤價低於年線(240 日均線)設定的 % 以上，那個月多扣設定的金額。退休推估沒有下跌可以觸發，改用過去十年照目前設定、平均每月多扣的金額加進每月定期定額。</p>
        <p class="rt-hint" id="rtDcaHint" style="margin-top:2px"></p>
        <div id="rtDipBT" style="margin-top:8px"></div>
        <p class="rt-hint" style="margin-top:2px">手續費以 0.1425% × 3 折計算(最低 1 元)。配息再投入：「發放當日收盤再投入」是入帳當天用收盤價買回同一檔；「併入下月定額」是配息先留著，下個月扣款日和定額一起買；「不再投入」是領現金。</p>
      </div>

      <div class="panel rt-c2">${DOOD('calendar')}<h3>${STAR}一、每月領息與領息時程(最近一年＋未來一年)</h3><div id="rtSched"></div></div>
      <div class="panel rt-c3">${DOOD('sprout')}${DOOD('beach', 'r')}
        <h3>${STAR}二、退休規劃</h3>
        <div class="rt-form rt-one">
          <div><label>現在年齡</label><input type="number" id="rtAge" min="18" max="80" value="28"></div>
          <div><label>預計退休年齡</label><input type="number" id="rtRet" min="30" max="85" value="65"></div>
          <div><label>規劃到幾歲</label><input type="number" id="rtEnd" min="60" max="110" value="90"></div>
          <div><label>退休後每月花費(今天的幣值，元)</label><input type="number" id="rtSpend" min="0" step="1000" value="40000"></div>
          <div><label>預期股票年化總報酬(%)</label><input type="number" id="rtR" min="-5" max="30" step="0.1" value="8"></div>
          <div><label>通膨(%/年)</label><input type="number" id="rtInf" min="0" max="10" step="0.1" value="2"></div>
        </div>
        <div id="rtNow" style="margin-top:14px"></div>
        <div id="rtFut" style="margin-top:14px"></div>
      </div>
      <div class="panel rt-c4">${DOOD('house')}${DOOD('piggy', 'r')}<h3>${STAR}三、其他規劃(可不填)</h3>
        <h4 class="subhead" style="margin-top:4px">${ICON('calendar')} 報稅條件(算二代健保與所得稅，不論有沒有勾選其他規劃都會用)</h4>
        <div class="rt-form">
          <div><label>申報方式</label><select id="rtMar"><option value="0">單身</option><option value="1">夫妻合併申報</option></select></div>
          <div><label>本人年薪(元/年)</label><input type="number" id="rtSal1" min="0" step="10000" placeholder="自動"><div class="rt-hint" id="rtSal1Hint">空白 = 月薪 × 12 ＋ 年終</div></div>
          <div><label>配偶年薪(元/年)</label><input type="number" id="rtSal2" min="0" step="10000" value="0"><div class="rt-hint">夫妻合併申報才會用</div></div>
          <div style="grid-column:span 2"><label>受扶養親屬(每人一格年齡)</label><div class="rt-deps" id="rtDepList"></div><div class="rt-hint">滿 70 歲的免稅額 1.5 倍；本人、配偶不用填，用「現在年齡」</div></div>
          <div><label>列舉扣除額(元/年)</label><input type="number" id="rtItem" min="0" step="1000" value="0"><div class="rt-hint">捐贈、人身保險費、醫藥生育費、購屋借款利息等合計；比標準扣除額高才會改用列舉</div></div>
          <div><label>其他特別扣除額(元/年)</label><input type="number" id="rtSpec" min="0" step="1000" value="0"><div class="rt-hint">身心障礙、幼兒學前、教育學費、長期照顧、房屋租金支出等合計(薪資、儲蓄投資會自動算，不用填)</div><div class="rt-hint" style="margin-top:4px"><b>長照</b>：每人 18 萬，需符合長照資格；稅率 20% 以上不能扣。<a href="https://1966.gov.tw/LTC/" target="_blank" rel="noopener">長照 2.0</a></div></div>
          <div><label>其他利息所得(元/年)</label><input type="number" id="rtInt" min="0" step="1000" value="0"><div class="rt-hint">全戶一年的國內利息：銀行活存、定存、郵局存款利息、國內債券利息等(看扣繳憑單或國稅局所得資料)。和配息的國內利息共用每戶 27 萬的儲蓄投資特別扣除額，沒有或很少可以填 0</div></div>
          <div><label class="chk"><input type="checkbox" id="rtBond" checked>債券 ETF 的利息當海外所得</label><div class="rt-hint">國內投信發行、投資海外債券的 ETF，利息屬海外所得：不併入綜所稅、不扣補充保費</div></div>
        </div>
        <p class="rt-hint" style="margin-top:6px">各項扣除額的條件與每年金額，請看<a href="https://www.etax.nat.gov.tw/" target="_blank" rel="noopener">財政部稅務入口網</a>(綜合所得稅)。</p>
        <div id="rtTaxInfo" style="margin-top:10px"></div>
        <div id="rtTaxAdvice" style="margin-top:10px"></div>
        <div class="rt-form" style="margin-top:16px"><div style="grid-column:1/-1"><label class="chk" style="margin-top:0"><input type="checkbox" id="rtOther">納入其他規劃：勞保勞退、大筆支出</label><div class="rt-hint">不勾就只算股票和年終加碼：退休後每月花費全部從股票付，沒有勞保勞退月領與大筆支出。</div></div></div>
        <div id="rtOtherBody">
        <h4 class="subhead">${ICON('piggy')} 勞保(勞工保險老年年金)</h4>
        <div class="rt-form rt-six">
          <div><label>勞保年資(年)</label><input type="number" id="rtLiY" min="0" max="50" step="1" value="5"><div class="rt-hint"><a href="https://edesk.bli.gov.tw/me/" target="_blank" rel="noopener">勞保局 e 化服務系統</a>可查</div></div>
          <div><label>勞保從幾歲開始領</label><input type="number" id="rtPenAge" min="60" max="70" value="65"><div class="rt-hint">法定 65 歲；每早／晚 1 年 −／＋4%</div></div>
          <div><label>年資滿 15 年時</label><select id="rtLiWay"><option value="month" selected>每月領(老年年金)</option><option value="lump">一次領(老年一次金)</option></select><div class="rt-hint">一次領限 98 年前就有年資者</div></div>
          <div><label>勞保年金月領(今天的幣值，元)</label><input type="number" id="rtLiM" min="0" step="1000" value="0" readonly><div class="rt-hint" id="rtLiHint"></div></div>
        </div>
        <div id="rtLI" style="margin-top:12px"></div>
        <h4 class="subhead">${ICON('piggy')} 勞退(新制個人專戶)</h4>
        <div class="rt-form rt-six">
          <div><label>勞退年資(年)</label><input type="number" id="rtLpY" min="0" max="50" step="1" value="5"><div class="rt-hint">滿 15 年才能月領</div></div>
          <div><label>勞退自提(%)</label><input type="number" id="rtSelf" min="0" max="6" step="1" value="0"><div class="rt-hint">0～6%，可從當年所得扣除</div></div>
          <div><label>勞退專戶目前餘額(元)</label><input type="number" id="rtL0" min="0" step="10000" value="300000"><div class="rt-hint">到<a href="https://edesk.bli.gov.tw/me/" target="_blank" rel="noopener">勞保局 e 化服務系統</a>可查</div></div>
          <div><label>勞退專戶年報酬(%)</label><input type="number" id="rtRL" min="0" max="10" step="0.1" value="4"><div class="rt-hint">長期平均約 4%</div></div>
          <div><label>年資滿 15 年時</label><select id="rtLpWay"><option value="month" selected>每月領(月退休金)</option><option value="lump">一次領(一次退休金)</option></select><div class="rt-hint">一次領的錢放進股票</div></div>
          <div><label>勞退月領(今天的幣值，元)</label><input type="number" id="rtLpM" min="0" step="1000" value="0" readonly><div class="rt-hint" id="rtLpHint"></div></div>
        </div>
        <div id="rtLP" style="margin-top:12px"></div>
        <div class="rt-form" style="margin-top:10px"><div style="grid-column:1/-1"><label class="chk" style="margin-top:0"><input type="checkbox" id="rtPenAuto" checked>勞保、勞退月領依月薪、年資、專戶餘額自動估算(取消勾選可以自己填，例如勞保局試算的結果)</label></div></div>
        <h4 class="subhead">${ICON('house')} 大筆支出</h4>
        <div class="tablewrap"><table class="rt-rows" id="rtExp"></table></div>
        <div style="margin-top:10px;"><button class="rt-btn" id="rtExpAdd">＋ 新增支出</button></div>
        <div id="rtExpSum" style="margin-top:10px"></div>
        </div>
      </div>
      <div class="panel rt-c5">${DOOD('chart')}<h3>${STAR}四、依預期報酬推估股票資產與現金流量</h3>
        <div id="rtPlan"></div>
      </div>

      <div class="rt-note">說明與限制：股價用每日收盤價(已調整分割)，配息在發放日入帳；配息來源用投信公布的收益分配組成，還沒公布的用該檔最近一次的比例估。課稅依 ${TAX.year} 年度數額：股利二選一(合併計稅抵減 8.5%、每戶上限 8 萬，或分開計稅 28%)取較省者；收益平準金與資本利得不課稅；國內利息併入綜所稅(儲蓄投資特別扣除額 27 萬)；海外所得全戶未達 100 萬不計入最低稅負。二代健保：單次給付股利或利息達 2 萬元扣 2.11%。勞保年金依投保薪資(上限 ${money(LABOR.insCap)} 元)與年資估算，假設退休後不再投保；勞退專戶每月提繳雇主 6% ＋ 自提(提繳工資上限 ${money(LABOR.pensionCap)} 元)，60 歲(或退休時，取晚者)起依平均餘命攤成月領，月領金額固定、不隨通膨調整。股票資產用固定的預期報酬與殖利率推估，沒有考慮每年漲跌。</div>
      <div class="rt-disc"><b>⚠ 警語</b><ul>
        <li>本計算機僅供試算與學習參考，不構成任何投資建議，也不是推薦買賣特定股票或 ETF。</li>
        <li>過去績效不代表未來報酬。投資有市場風險，可能虧損本金；配息金額會變動，也可能來自收益平準金(等於拿回自己的錢)。</li>
        <li>推估結果取決於你輸入的假設(報酬率、通膨、薪資、支出等)，實際情況一定會不同，請保守設定並定期重新檢視。</li>
        <li>ETF 的配息金額、除息日、發放日與配息來源(收益平準金、資本利得等)，一律以各檔<b>發行投信官網</b>公告為準；本頁資料可能有延遲或尚未公告的部分是用估算。</li>
        <li>個股的股利用公司公告的股利政策：現金股利依實際除息日與發放日(還沒公告發放日的以除息日後 25 天估)，盈餘配息當股利所得、公積配息當免稅；配股在除權日增加股數(面額 10 元)，配股本身的所得稅與補充保費沒有算進去；實際以公司公告與<a href="https://mops.twse.com.tw/" target="_blank" rel="noopener">公開資訊觀測站</a>為準。賣出證交稅：個股 0.3%、ETF 0.1%、債券 ETF 0(停徵，依財政部公告為準)。</li>
        <li>所得稅、二代健保、勞保、勞退與長照都是簡化估算，實際以官方公告與核定為準：<a href="https://www.etax.nat.gov.tw/" target="_blank" rel="noopener">財政部稅務入口網</a>(所得稅、扣除額)、<a href="https://www.nhi.gov.tw/" target="_blank" rel="noopener">健保署</a>(二代健保補充保費)、<a href="https://www.bli.gov.tw/" target="_blank" rel="noopener">勞保局</a>(勞保年金、勞退專戶；個人資料可到<a href="https://edesk.bli.gov.tw/me/" target="_blank" rel="noopener">勞保局 e 化服務系統</a>查)、<a href="https://1966.gov.tw/LTC/" target="_blank" rel="noopener">衛福部長照 2.0 專區</a>。</li>
        <li>投資前請自行評估風險承受度，必要時諮詢合格的專業人士。</li>
      </ul></div>
    </div>`;

    const $ = s => el.querySelector(s);
    const num = id => { const x = $(id); let v = +x.value || 0; if (x.min !== '' && v < +x.min && x.value !== '') v = +x.min; if (x.max !== '' && v > +x.max) v = +x.max; return v; };   // 讀數字(超出範圍的拉回範圍內)

    // 庫存市值 = 股數 × 最新收盤
    const mvOf = r => byCode[r.code] ? `市值 ${money(r.qty * (r.unit === 'lot' ? 1000 : 1) * byCode[r.code].close)} 元` : '';
    function drawRows() {
      $('#rtRows').innerHTML = `<thead><tr><th>股票(代號或名稱)</th><th>最新收盤(元)</th><th colspan="2">目前庫存</th><th>每月定額(元)</th><th>扣款日</th><th>配息再投入</th><th>跌深加碼</th><th></th></tr></thead><tbody>${rows.map((r, i) => `
        <tr><td class="c-code" data-l="股票" style="min-width:110px"><input list="rtList" data-k="code" data-i="${i}" value="${esc(r.code)}"><div class="rt-px rt-nm${byCode[r.code] ? '' : ' warn'}">${esc(byCode[r.code]?.name || '找不到這檔')}</div></td>
        <td class="nm c-nm" data-l="最新收盤(元)"><div class="rt-mob rt-nm${byCode[r.code] ? '' : ' warn'}">${esc(byCode[r.code]?.name || '找不到這檔')}</div><span class="rt-mob">收盤 </span>${byCode[r.code] ? money2(byCode[r.code].close) : '—'}<span class="rt-mob"> 元</span></td>
        <td data-l="目前庫存" style="width:90px"><input type="number" min="0" step="1" data-k="qty" data-i="${i}" value="${r.qty}"><div class="rt-px rt-mv" data-mv="${i}">${mvOf(r)}</div></td>
        <td data-l="單位" style="width:100px"><select data-k="unit" data-i="${i}"><option value="lot"${r.unit === 'lot' ? ' selected' : ''}>張</option><option value="sh"${r.unit === 'sh' ? ' selected' : ''}>股(零股)</option></select></td>
        <td data-l="每月定額(元)" style="width:110px"><input type="number" min="0" step="1000" data-k="dca" data-i="${i}" value="${r.dca}"></td>
        <td data-l="扣款日" style="width:70px"><input type="number" min="1" max="28" step="1" data-k="day" data-i="${i}" value="${r.day ?? 5}"></td>
        <td class="c-full" data-l="配息再投入" style="min-width:178px"><select data-k="re" data-i="${i}">${[['pay', '發放當日收盤再投入'], ['dca', '併入下月定額'], ['none', '不再投入']].map(([v, t]) => `<option value="${v}"${(r.re || 'pay') === v ? ' selected' : ''}>${t}</option>`).join('')}</select></td>
        <td class="c-full" data-l="跌深加碼"><div class="dip">年線下<input type="number" min="0" max="90" step="1" data-k="dip" data-i="${i}" value="${r.dip ?? 0}">%，多扣<input class="amt" type="number" min="0" step="1000" data-k="dipAmt" data-i="${i}" value="${r.dipAmt ?? 0}">元</div></td>
        <td class="c-x"><button class="x" data-del="${i}" title="移除">✕</button></td></tr>`).join('')}</tbody>`;
      $('#rtRows').querySelectorAll('[data-k]').forEach(inp => {
        inp.onchange = () => {
          const r = rows[+inp.dataset.i], k = inp.dataset.k;
          r[k] = k === 'code' ? inp.value.trim().split(/\s+/)[0].toUpperCase() : k === 'unit' || k === 're' ? inp.value : k === 'day' ? Math.min(28, Math.max(1, Math.round(+inp.value || 5))) : Math.max(0, +inp.value || 0);
          if (k === 'code') drawRows();
          else if (k === 'qty' || k === 'unit') { const m = $(`#rtRows [data-mv="${inp.dataset.i}"]`); if (m) m.textContent = mvOf(r); }
          run();
        };
      });
      $('#rtRows').querySelectorAll('[data-del]').forEach(b => { b.onclick = () => { rows.splice(+b.dataset.del, 1); drawRows(); run(); }; });
    }
    const exps = [['就學貸款', 28], ['旅遊', 28], ['買車', 30], ['買房', 35], ['裝潢款', 35], ['修繕款', 45], ['醫療', 60]].map(([kind, age]) => syncSell(expItem(kind, age)));
    let EXPINFO = [], EXPMAX = [], expSig = '';
    // 受扶養親屬：每人一格年齡(空白的不算)
    const deps = [];
    function drawDeps() {
      $('#rtDepList').innerHTML = deps.map((a, i) => `<span class="rt-dep"><input type="number" min="0" max="119" step="1" data-dep="${i}" value="${a}" placeholder="幾歲"> 歲<button class="x" data-depdel="${i}" title="移除">✕</button></span>`).join('')
        + `<button class="rt-btn" id="rtDepAdd">＋ 新增一位</button>`;
      $('#rtDepList').querySelectorAll('[data-dep]').forEach(x => { x.onchange = () => { deps[+x.dataset.dep] = x.value.trim() === '' ? '' : Math.max(0, Math.min(119, Math.round(+x.value) || 0)); run(); }; });
      $('#rtDepList').querySelectorAll('[data-depdel]').forEach(b => { b.onclick = () => { deps.splice(+b.dataset.depdel, 1); drawDeps(); run(); }; });
      $('#rtDepAdd').onclick = () => { if (deps.length >= 10) return; deps.push(70); drawDeps(); run(); $('#rtDepList').querySelector(`[data-dep="${deps.length - 1}"]`).select(); };
    }
    drawDeps();

    function drawExp() {
      const W = 1e4, w2 = v => Number.isFinite(v) ? (v / W).toFixed(v >= 1e6 ? 0 : v >= 1e5 ? 1 : 2) : '—';   // 金額都用萬
      const sel = (i, k, v, opts) => `<select data-e="${k}" data-i="${i}">${opts.map(([val, t]) => `<option value="${val}"${String(v) === String(val) ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
      const inp = (i, k, v, w, step = 1, type = 'number', scale = 1) => `<input type="${type}" ${type === 'number' ? `min="0" step="${step}"` : ''} data-e="${k}" data-i="${i}" data-s="${scale}" value="${esc(type === 'number' ? +(v / scale).toFixed(4) : v)}" style="width:${w}px">`;
      $('#rtExp').innerHTML = `<thead><tr class="rt-grp"><th colspan="5"></th><th colspan="2" class="g-down">頭期(一次付清就是整筆)</th><th colspan="5" class="g-inst">分期月付</th></tr><tr><th>項目</th><th>頻率</th><th>幾歲</th><th title="填今天的幣值，發生那年會依通膨自動調高">金額(萬)<br><span style="font-weight:400;color:var(--dim)">今天幣值</span></th><th>付款</th><th>頭期%</th><th title="一次付清的項目就是整筆的資金來源">頭期資金</th><th>期數(月)</th><th>利率%</th><th>月付(萬)</th><th>月付資金</th><th>總利息(萬)</th></tr></thead><tbody>${exps.map((e, i) => {
        const f = EXPINFO[i] && EXPINFO[i].first, loan = e.pay === 'loan';
        const mx = EXPMAX[i];
        const extra = e.src === 'sell' ? `<span class="rt-sub">賣 ${inp(i, 'sellAmt', e.sellAmt, 58, 0.1, 'number', W)} 萬</span>${mx ? `<span class="rt-sub">最多 ${+(sellCap(mx.sell) / W).toFixed(1)} 萬(${mx.age} 歲股票)</span>` : ''}`
          : e.src === 'dca' ? `<span class="rt-sub">每月少扣 ${inp(i, 'cutM', e.cutM, 52, 0.1, 'number', W)} 萬</span>${mx ? `<span class="rt-sub">最多 ${w2(mx.cut)} 萬(每月定額)</span>` : ''}` : '';
        return `<tr><td class="c-full"><div class="rt-kind"><div class="rt-kind-ic">${ICON(KIND_ICON[e.kind] || 'coins')}<button class="x" data-edel="${i}" title="移除">✕</button></div>${sel(i, 'kind', e.kind, Object.keys(EXP_KINDS).map(k => [k, k]))}</div></td>
          <td data-l="頻率">${sel(i, 'every', e.every, [[0.5, '每半年'], [1, '每年'], [10, '每 10 年'], [20, '每 20 年'], [0, '一次']])}</td>
          <td data-l="幾歲" style="white-space:nowrap">${inp(i, 'age', e.age, 48).replace('min="0"', `min="0" max="${num('#rtEnd')}"`)} 歲</td><td data-l="金額(萬)">${inp(i, 'amt', e.amt, 66, 1, 'number', W).replace(/value="0"/, 'value="" placeholder="0"')}</td>
          <td data-l="付款">${sel(i, 'pay', e.pay, [['once', '一次付清'], ['loan', '分期']])}</td>
          <td data-l="頭期%" class="${loan ? '' : 'c-na'}">${loan ? inp(i, 'down', e.down, 46).replace('min="0"', 'min="0" max="100"') : '—'}</td><td data-l="${loan ? '頭期資金' : '資金來源'}"><div class="rt-src2">${sel(i, 'src', e.src, EXP_SRC)}${extra}</div></td><td data-l="期數(月)" class="${loan ? '' : 'c-na'}">${loan ? inp(i, 'n', e.n, 56, 1) : '—'}</td><td data-l="利率%" class="${loan ? '' : 'c-na'}">${loan ? inp(i, 'rate', e.rate, 48, 0.1) : '—'}</td>
          <td data-l="月付(萬)" class="${loan ? '' : 'c-na'}" style="white-space:nowrap">${f && loan ? w2(f.pmt) : '—'}</td>
          <td data-l="月付資金" class="${loan ? '' : 'c-na'}">${loan ? `<div class="rt-src2">${sel(i, 'src2', e.src2 || 'cash', EXP_SRC2)}${e.src2 === 'dca' ? '<span class="rt-sub">超過定額的用自己的錢</span>' : ''}</div>` : '—'}</td>
          <td data-l="總利息(萬)" class="${loan ? '' : 'c-na'}" style="white-space:nowrap">${f && loan ? w2(f.interest) : '—'}</td>
</tr>`; }).join('')}</tbody>`;
      $('#rtExp').querySelectorAll('[data-e]').forEach(x => {
        x.onchange = () => {
          const e = exps[+x.dataset.i], k = x.dataset.e;
          if (k === 'kind') Object.assign(e, expItem(x.value, e.age));
          else if (['pay', 'src', 'src2'].includes(k)) e[k] = x.value;
          else e[k] = Math.max(0, +x.value || 0) * (+x.dataset.s || 1);
          if (k === 'sellAmt') { e.sellAuto = false; e.sellWant = e.sellAmt; }
          if (k === 'cutM') e.cutWant = e.cutM;
          syncSell(e);
          expSig = ''; drawExp(); run();   // 重算後一定重畫一次，顯示套用上限後的金額
        };
      });
      $('#rtExp').querySelectorAll('[data-edel]').forEach(b => { b.onclick = () => { exps.splice(+b.dataset.edel, 1); drawExp(); run(); }; });
    }
    $('#rtExpAdd').onclick = () => { if (exps.length >= 10) return; exps.push(syncSell(expItem('其他', num('#rtAge') + 5))); drawExp(); run(); };
    $('#rtAdd').onclick = () => { if (rows.length >= 10) return; rows.push({ code: '', qty: 0, unit: 'lot', dca: 0, day: 5, re: 'pay', dip: 10, dipAmt: 0 }); drawRows(); capAll(); };
    drawRows();
    // 年終選「不投入」：每年加碼股票變 0、不能改；改回投入時還原原本的金額
    const syncBonus = () => {
      const b = $('#rtBonusAmt'), off = $('#rtBonusWhen').value === 'none';
      if (off && !b.disabled) { b.dataset.prev = b.value; b.value = 0; b.disabled = true; }
      else if (!off && b.disabled) { b.disabled = false; b.value = b.dataset.prev ?? b.value; }
    };
    const syncRO = () => { syncBonus(); $('#rtLiM').readOnly = $('#rtLpM').readOnly = $('#rtPenAuto').checked; $('#rtOtherBody').style.display = $('#rtOther').checked ? '' : 'none'; };
    el.querySelectorAll('.rt-form input, .rt-form select').forEach(x => x.addEventListener('change', () => { syncRO(); run(); }));
    // 第一次點進每個輸入格時先清空(原本的值留在灰字提示)，方便直接輸入；沒輸入就離開會還原原本的值。之後再點同一格不再清空
    // 表格會重畫，所以用 id 或 data-* 當作「同一格」的識別
    const touched = new Set();
    const keyOf = x => x.id || ['k', 'e', 'i', 'dep'].map(k => x.dataset[k] ?? '').join('|');
    el.addEventListener('focusin', ev => {
      const x = ev.target;
      if (!(x instanceof HTMLInputElement) || !['number', 'text'].includes(x.type) || x.readOnly || x.disabled) return;
      const k = keyOf(x); if (touched.has(k)) return;
      touched.add(k);
      if (x.value === '') return;
      const old = x.value, ph = x.placeholder;
      x.placeholder = old; x.value = '';
      x.addEventListener('blur', () => { if (x.value === '') x.value = old; x.placeholder = ph; }, { once: true });
    });

    // 輸入檢查：亂碼、負數、超出範圍時在格子下方跳小提示並標紅框；離開格子(change)時自動改回範圍內(亂碼還原成原本的值)
    const tip = document.createElement('div'); tip.className = 'rt-tip'; document.body.appendChild(tip);
    let tipT = 0;
    const showTip = (x, msg) => { const b = x.getBoundingClientRect(); tip.textContent = msg; tip.style.left = Math.max(4, b.left) + 'px'; tip.style.top = (b.bottom + 4) + 'px'; tip.classList.add('on'); clearTimeout(tipT); tipT = setTimeout(() => tip.classList.remove('on'), 2600); };
    const badOf = x => { const v = x.validity;
      if (v.badInput) return '請輸入數字';
      if (v.rangeUnderflow) return +x.min === 0 ? '不能是負數' : `不能小於 ${x.min}`;
      if (v.rangeOverflow) return `最多 ${x.max}`;
      return ''; };
    el.addEventListener('input', ev => { const x = ev.target; if (!(x instanceof HTMLInputElement) || x.type !== 'number') return;
      const m = badOf(x); x.classList.toggle('rt-bad', !!m); if (m) showTip(x, m); else tip.classList.remove('on'); }, true);
    el.addEventListener('change', ev => { const x = ev.target; if (!(x instanceof HTMLInputElement) || x.type !== 'number') return;
      const m = badOf(x); x.classList.remove('rt-bad'); if (!m) { x.dataset.prev = x.value; return; }
      if (x.validity.badInput) { ev.stopImmediatePropagation(); x.value = x.dataset.prev ?? x.placeholder ?? ''; showTip(x, m + '，已還原'); return; }
      const v = x.validity.rangeUnderflow ? x.min : x.max; x.value = v; x.dataset.prev = v; showTip(x, `${m}，已改成 ${v}`); }, true);
    el.addEventListener('focusin', ev => { const x = ev.target; if (x instanceof HTMLInputElement && x.type === 'number' && x.dataset.prev == null) x.dataset.prev = x.value; }, true);
    // 新增的列(持股、大筆支出、受扶養親屬)先限制最多 10 個
    const MAX_N = 10;
    const capAdd = (btn, n) => { if (!btn) return; btn.disabled = n >= MAX_N; btn.title = n >= MAX_N ? `最多 ${MAX_N} 個` : ''; btn.textContent = btn.textContent.replace(/(（已達上限 \d+ 個）)?$/, n >= MAX_N ? `（已達上限 ${MAX_N} 個）` : ''); };
    const capAll = () => { capAdd($('#rtAdd'), rows.length); capAdd($('#rtExpAdd'), exps.length); capAdd($('#rtDepAdd'), deps.length); };
    capAll();

    let seq = 0;
    async function run() {
      const my = ++seq;
      capAll();
      // 大筆支出的年齡不能超過「規劃到幾歲」：改小規劃年齡時，超過的支出拉回來並重畫
      const endA = num('#rtEnd');
      if (exps.some(e => e.age > endA)) { exps.forEach(e => { e.age = Math.min(e.age, endA); }); expSig = ''; drawExp(); }
      else $('#rtExp').querySelectorAll('[data-e="age"]').forEach(x => { x.max = endA; });
      const holds = rows.filter(r => byCode[r.code]).map(r => ({ ...r, shares: r.qty * (r.unit === 'lot' ? 1000 : 1) }));
      await Promise.all(holds.map(h => getE(h.code)));
      if (my !== seq) return;
      // 三、其他規劃沒勾：薪資、勞保勞退、大筆支出都不算
      const other = $('#rtOther').checked;
      const wageIn = num('#rtWage'), wage = other ? wageIn : 0, selfPct = other ? Math.min(6, Math.max(0, num('#rtSelf'))) / 100 : 0;
      const selfYear = Math.min(wage, LABOR.pensionCap) * selfPct * 12;
      const depAges = deps.filter(a => a !== '').map(Number).filter(v => Number.isFinite(v) && v >= 0 && v < 120);
      // 年終獎金：空白 = 月薪 × 2 個月
      const bonusAuto = wageIn * 2, bonusIn = $('#rtBonus').value.trim() === '' ? bonusAuto : num('#rtBonus');
      $('#rtBonus').placeholder = `自動 ${money(bonusAuto)}`;
      const sal1Auto = wageIn * 12 + bonusIn, sal1In = $('#rtSal1').value.trim() === '' ? sal1Auto : num('#rtSal1');
      $('#rtSal1').placeholder = `自動 ${money(sal1Auto)}`;
      const married = num('#rtMar') === 1, myAge = num('#rtAge');
      const tax = { married, depAges, myAge, deps: depAges.filter(a => a < 70).length, deps70: depAges.filter(a => a >= 70).length, self70: myAge >= 70 ? (married ? 2 : 1) : 0,
        item: num('#rtItem'), spec: num('#rtSpec'), basic: true, selfY: selfYear, sal1: Math.max(0, sal1In - selfYear), sal2: num('#rtSal2'), int: num('#rtInt') };
      drawTaxInfo(tax);
      const bondOver = $('#rtBond').checked, feeRate = 0.001425 * 0.3;   // 手續費固定 3 折
      // 推估用的配息再投入比例：各檔依目前市值 ＋ 一年定額加權
      const wOf = h => h.shares * byCode[h.code].close + h.dca * 12, wSum = holds.reduce((a, h) => a + wOf(h), 0);
      const sttMix = wSum > 0 ? holds.reduce((a, h) => a + wOf(h) * (byCode[h.code].stock ? STT_STOCK : byCode[h.code].bond ? STT_BOND : STT), 0) / wSum : STT;   // 賣出的證交稅：依組合裡個股、ETF、債券 ETF 的比重平均
      const rf = wSum > 0 ? holds.reduce((a, h) => a + ((h.re || 'pay') !== 'none' ? wOf(h) : 0), 0) / wSum : 1;
      const mv = holds.reduce((a, h) => a + h.shares * byCode[h.code].close, 0);
      // 年終加碼：每年加碼金額(最多整筆年終)，當月或下月的扣款日投入
      const bWhen = $('#rtBonusWhen').value, bonusInv = bWhen !== 'none' ? Math.min(Math.max(0, num('#rtBonusAmt')), bonusIn) : 0;
      const bonusMonth = ((num('#rtBonusM') || 2) - 1 + (+bWhen || 0)) % 12 + 1;
      const bonusNow = bonusInv > 0 ? { amt: bonusInv, m: bonusMonth } : null;
      const SC = schedule(holds, D, L.asof, tax, bondOver, { feeRate, bonus: bonusNow });
      drawTaxAdvice(tax, SC.fut.Dv || 0, SC.fut.I || 0);
      drawSched(holds, SC, mv);
      // 過去十年照目前設定定期定額(不顯示)：只用來算跌深加碼平均每月多扣多少
      const BT = backtest(holds, D, TX, { start: tenY, feeRate, bondOver, tax });
      // 預期總報酬已含配息；其中以配息發放的比例(殖利率)用目前組合近十年平均，只影響補充保費、所得稅與配息夠不夠花
      const Y3 = tenYear(holds, D, L.asof), yld = Number.isFinite(Y3.y) ? Y3.y : 0;
      // 每月定期定額 = 各檔定額合計 ＋ 過去十年跌深加碼平均每月多扣的金額
      const dcaSum = holds.reduce((a, h) => a + h.dca, 0), dipM = BT ? Math.round(BT.dipMonthly) : 0;
      const dcaM = dcaSum + dipM;
      $('#rtDcaHint').innerHTML = `退休推估的每月定期定額：各檔合計 ${money(dcaSum)} 元 ＋ 跌深加碼平均每月 ${money(dipM)} 元 ＝ <b>${money(dcaM)} 元</b>(過去 ${BT ? BT.yrs.toFixed(0) : '—'} 年照目前設定共加碼 ${BT ? BT.dips : 0} 次、${wan(BT ? BT.dipSum : 0)})`;
      drawDipBT(BT);
      // 每月收支：月薪 − 勞健保自付(約 5%：勞保 2.5%、健保 1.55%，粗估) − 勞退自提 − 支出 − 每月定期定額
      const outM = num('#rtFix') + num('#rtVar') + num('#rtOth'), lhM = Math.round(wageIn * 0.05), selfM0 = other ? Math.round(selfYear / 12) : 0;
      const leftM = wageIn - lhM - selfM0 - outM - dcaM;
      $('#rtBudget').className = 'rt-hint' + (wageIn > 0 && leftM < 0 ? ' warn' : '');
      $('#rtBudget').innerHTML = !wageIn ? '填入月薪後會算每月結餘(月薪 − 勞健保自付 − 支出 − 定期定額)。' : `每月結餘：月薪 ${money(wageIn)} − 勞健保自付約 ${money(lhM)}${selfM0 ? ` − 勞退自提 ${money(selfM0)}` : ''} − 支出 ${money(outM)} − 定期定額 ${money(dcaM)} ＝ <b>${money(leftM)} 元</b>${leftM < 0 ? '。不夠付，定期定額或支出要調整' : ''}`;
      const G = SC.fut.G || 1, mix = { div: SC.fut.Dv / G, intD: SC.fut.I / G, payN: SC.fut.list.length || 4 };
      const P = { age: num('#rtAge'), retire: Math.max(num('#rtRet'), num('#rtAge')), end: Math.max(num('#rtEnd'), num('#rtRet') + 1), A0: mv,
        dca: dcaM, wage, selfPct, L0: other ? num('#rtL0') : 0, liYears: other ? num('#rtLiY') : 0, rL: num('#rtRL') / 100,
        spend: num('#rtSpend'), liManual: other ? num('#rtLiM') : 0, lpManual: other ? num('#rtLpM') : 0, pensionAge: num('#rtPenAge') || 65, liWay: $('#rtLiWay').value, lpWay: $('#rtLpWay').value, pensionAuto: other && $('#rtPenAuto').checked,
        r: num('#rtR') / 100, y: yld, inf: num('#rtInf') / 100, rf, feeRate, stt: sttMix, tax, selfYear, other,
        bonus: bonusIn, bonusM: bonusMonth, bonusRecv: num('#rtBonusM') || 2, bonusWhen: bWhen, bonusAmt: bonusInv > 0 ? Math.max(0, num('#rtBonusAmt')) : 0, lpYears: num('#rtLpY'), m0: +L.asof.slice(5, 7) };
      const LI = other ? laborIns(P) : { m: 0, yrs: 0, lump: false }; P.liM = LI.m; P.liLump = LI.lump ? LI.ins * LI.months : 0;
      const EXS = other ? exps : [];
      // 大筆支出的上限：賣出股票不能超過那時的股票資產(換回今天的幣值、扣賣出成本)，每月少扣不能超過每月定期定額；超過的拉回上限再算一次
      const sc = sttMix + feeRate;
      EXS.forEach(e => { e.sellAmt = e.sellWant ?? e.sellAmt; e.cutM = e.cutWant ?? e.cutM; });   // 先回到使用者要的金額，再依這次的上限往下拉
      for (let k = 0; k < 4; k++) {
        P.exp = expenseFlows(EXS, P);
        const R0 = plan(P, mix);
        EXPMAX = EXS.map((e, i) => { const f = P.exp.info[i].first; if (!f) return null;
          const t0 = Math.round((f.age - P.age) * 12), Ab = t0 > 0 ? R0.ser.A[Math.min(t0, R0.ser.A.length) - 1] : P.A0;
          return { sell: Math.max(0, Ab * (1 - sc) / (1 + P.inf) ** (t0 / 12)), cut: P.dca, age: f.age }; });
        let fix = false;
        exps.forEach((e, i) => { const m = EXPMAX[i]; if (!m) return;
          if (e.src === 'sell' && e.sellAmt > sellCap(m.sell)) { e.sellAmt = sellCap(m.sell); fix = true; }
          if (e.src === 'dca' && e.cutM > m.cut + 1e-9) { e.cutM = m.cut; fix = true; } });
        if (!fix) break;
      }
      const sig = JSON.stringify([P.exp.info.map(f => f.first && f.first.pmt), EXPMAX.map(m => m && [Math.round(m.sell), m.cut]), exps.map(e => [e.sellAmt, e.cutM])]);
      EXPINFO = P.exp.info; if (sig !== expSig) { expSig = sig; drawExp(); }
      drawPlan(P, mix, LI);
    }

    // 報稅條件：依人數列出免稅額、扣除額，沒有配息時的所得淨額與稅率
    // 跌深加碼的過去十年試算：每一筆加碼買進到今天的價值與年化報酬，對照同期間一般定額
    function drawExtraBT(sel, X, yrs, title, lbl, none) {
      if (!X || !X.rows.length) { $(sel).innerHTML = none ? `<p class="rt-hint" style="margin-top:6px">${none}</p>` : ''; return; }
      const td = (v, l) => `<td data-l="${l}">${money(v)}</td>`, gain = x => x.inv ? x.val / x.inv - 1 : NaN;
      const row = (k, x, cmp) => `<tr><td class="l">${k}</td><td data-l="加碼次數">${x.n}</td>${td(x.inv, '加碼投入(元)')}${td(x.val, '到今天的價值(元)')}<td data-l="累積報酬" class="${x.val >= x.inv ? 'up' : 'down'}">${x.n ? pct(gain(x)) : '—'}</td><td data-l="加碼年化(IRR)"${x.n && cmp && cmp.n && x.irr > cmp.irr ? ' class="rt-win" title="加碼年化高於一般定額"' : ''}>${x.n ? pct(x.irr) : '—'}</td><td data-l="${lbl[1]}">${cmp && cmp.n ? pct(cmp.irr) : '—'}</td></tr>`;
      const T = X.tot, D0 = X.dca, diff = T.irr - D0.irr;
      $(sel).innerHTML = `<h4 class="subhead" style="margin-top:6px">${ICON('chart')} ${title}：過去 ${yrs.toFixed(0)} 年照目前設定的試算</h4>
        <div class="tablewrap"><table class="stattable rt-bt" style="max-width:860px"><thead><tr><th class="l">${lbl[0]}</th><th>加碼次數</th><th>加碼投入(元)</th><th>到今天的價值(元)</th><th>累積報酬</th><th>加碼年化(IRR)</th><th>${lbl[1]}</th></tr></thead><tbody>
        ${X.rows.map(r => row(`${esc(r.code)} ${esc(r.name)}(${lbl[2](r)})`, r, r.dca)).join('')}
        ${X.rows.length > 1 ? row('<b>合計</b>', T, D0) : ''}
        </tbody></table></div>
        <p class="rt-hint" style="margin-top:4px">${T.n ? `加碼的錢年化 ${pct(T.irr)}，一般定額 ${pct(D0.irr)}，${Math.abs(diff) < 0.005 ? '差不多' : diff > 0 ? `加碼部分高 ${pct(diff)}` : `加碼部分低 ${pct(-diff)}`}。` : '過去這段期間沒有加碼過。'}
        <span class="rt-win" style="padding:0 4px">底色</span> = 加碼年化高於同檔一般定額。算法：每一筆加碼(或定額)在扣款日收盤買進，配息在除息日再投入，算到資料最後一天；年化是資金加權(IRR)，每筆錢放的時間不同，晚買的錢時間短、年化容易波動。沒有扣手續費、所得稅與補充保費。過去績效不代表未來。</p>`;
    }
    function drawDipBT(BT) {
      drawExtraBT('#rtDipBT', BT && BT.dipBT, BT ? BT.yrs : 0, '跌深加碼', ['股票(年線下 % / 多扣)', '同檔一般定額年化', r => `${r.dip}% / ${money(r.amt)}`]);
    }

    // 報稅方式建議：未來一年(薪資＋預估股利、國內利息)用哪種方式全戶稅最少
    function drawTaxAdvice(o, Dv, I) {
      const o2 = { ...o, int: o.int + I }, R = bestTax(o2, Dv);
      const SEP = ['夫妻所得全部合併', '本人薪資分開計稅', '配偶薪資分開計稅'], DIV = { A: '股利合併計稅(可抵減 8.5%)', B: '股利分開計稅(28%)' };
      const alt = R.list.filter(x => x.sep === R.sep && x.div !== R.div)[0];
      const name = x => o.married ? `${DIV[x.div]}＋${SEP[x.sep]}` : DIV[x.div];
      const rows = R.list.map(x => `<tr${x.sep === R.sep && x.div === R.div ? ' class="rt-best"' : ''}><td class="l">${name(x)}</td><td>${money(x.tax)}</td><td>${x.sep === R.sep && x.div === R.div ? '← 建議' : x.tax - R.tax < 1 ? '一樣' : `多 ${money(x.tax - R.tax)}`}</td></tr>`).join('');
      $('#rtTaxAdvice').innerHTML = `<div class="rt-advice"><b>報稅建議：${name(R)}</b>，未來一年全戶所得稅約 ${money(R.tax)} 元${alt && alt.tax - R.tax >= 1 ? `，<span class="rt-save">比另一種${o.married ? '股利計稅' : ''}方式節省 ${money(alt.tax - R.tax)} 元</span>` : ''}${alt && Math.abs(alt.tax - R.tax) < 1 ? '(兩種股利計稅方式一樣)' : ''}。
        <span style="color:var(--dim)">依目前薪資與未來一年預估股利 ${money(Dv)}、國內利息 ${money(I)} 試算；${o.married ? '夫妻可以選薪資分開計稅，' : ''}每年報稅時財政部系統也會幫你比較。</span>
        <div class="tablewrap" style="margin-top:6px"><table class="stattable" style="max-width:560px"><thead><tr><th class="l">報稅方式</th><th>全戶所得稅(元)</th><th></th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
    }

    function drawTaxInfo(o) {
      const c = taxCase(o, 0), n = o.married ? 2 : 1, net = c.netB, s70 = Math.min(n, o.self70 || 0);
      const it = (k, v, note) => `<tr><td class="l">${k}</td><td>${money(v || 0)}</td><td class="l rt-how">${note}</td></tr>`;
        const ex70 = s70 + o.deps70;
      const tax0 = LTETF.progTax(net);
      const w = v => (v / 1e4).toLocaleString('zh-TW');
      const br = TAX.brackets.map(([hi, r], k) => { const lo = k ? TAX.brackets[k - 1][0] : 0, on = (k === 0 || net > lo) && net <= hi;
        return `<tr${on ? ' style="background:rgba(240,180,41,.16);font-weight:700"' : ''}><td>${hi === Infinity ? `${w(lo)} 以上` : `${w(lo)} ～ ${w(hi)}`}</td><td>${pct(r, 0)}${on ? ' ← 你' : ''}</td></tr>`; }).join('');
      $('#rtTaxInfo').innerHTML = `<div class="rt-taxgrid"><div class="tablewrap"><table class="stattable" style="max-width:760px"><thead><tr><th class="l">項目(${TAX.year} 年度)</th><th>金額(元)</th><th class="l">怎麼算</th></tr></thead><tbody>
        ${it('薪資所得', o.sal1 + (o.married ? o.sal2 : 0), `本人${o.married ? '＋配偶' : ''}${o.selfY > 0 ? '(已扣自提)' : ''}`)}
        ${it('免稅額', -c.exempt, `${n - s70 + o.deps ? `${n - s70 + o.deps} 人 × ${money(TAX.exempt)}` : ''}${ex70 ? `${n - s70 + o.deps ? '＋' : ''}${ex70} 人 × ${money(TAX.exempt70)}(70 歲以上)` : ''}`)}
        ${it(c.useItem ? '列舉扣除額' : '標準扣除額', -c.std, c.useItem ? '自行輸入，比標準高' : `${o.married ? '夫妻' : '單身'}${o.item ? '(列舉較低不用)' : ''}`)}
        ${it('薪資特別扣除額', -c.salDed, `每人最多 ${money(TAX.salary)}`)}
        ${c.savDed ? it('儲蓄投資特別扣除額', -c.savDed, `每戶最多 ${money(TAX.savings)}`) : ''}
        ${c.specDed ? it('其他特別扣除額', -c.specDed, '自行輸入') : ''}
        ${it('基本生活費差額', -c.basicDiff, `${c.people} 人 × ${money(TAX.basic)}，超過扣除額的部分`)}
        <tr><td class="l"><b>所得淨額(不含股票配息)</b></td><td><b>${money(net)}</b></td><td class="l rt-how">稅率 ${pct(rateOf(net), 0)}</td></tr>
        <tr class="rt-taxdue"><td class="l"><b>應納稅額(不含股票配息)</b></td><td><b>${money(tax0)}</b></td><td class="l rt-how">淨額 × 稅率 − 累進差額</td></tr>
      </tbody></table></div>
      <div class="tablewrap"><table class="stattable"><thead><tr><th>所得淨額(萬)</th><th>稅率</th></tr></thead><tbody>${br}</tbody></table></div></div>
      <p class="note">只是試算：沒有算進財產、租賃、執行業務等其他所得，也沒有算投資抵減或扣繳退稅。推估未來時，受扶養親屬與本人的年齡每年加一歲(滿 70 歲改用 1.5 倍免稅額)，退休後沒有薪資。</p>`;
    }

    function drawSched(holds, S, mv) {
      if (!holds.length) { $('#rtSched').innerHTML = '<p class="note">請先輸入股票。</p>'; return; }
      const a = L.asof.slice(0, 7), months = []; for (let k = -11; k <= 13; k++) months.push(addMonth(a, k));
      const by = (list, m) => list.filter(e => e.pay.slice(0, 7) === m).reduce((x, e) => x + e.net, 0);
      const P = S.past, F = S.fut, tot = F.G || 1, seg = [F.Dv, F.I, F.free, F.over];
      const segN = ['股利所得', '國內利息', '收益平準金＋資本利得(免稅)', '海外所得'], segC = ['var(--amber)', 'var(--blue)', 'var(--down)', 'var(--ma20)'];
      const all = [...P.list, ...F.list].sort((x, y) => x.pay < y.pay ? -1 : 1);
      $('#rtSched').innerHTML = `
        <div class="statgrid">
          <div class="stat"><div class="v">${money(P.net)}</div><div class="l">最近一年實際實領(稅後)<br>稅前 ${money(P.G)}，殖利率 ${pct(mv ? P.G / mv : NaN, 2)}</div></div>
          <div class="stat"><div class="v">${money(F.G)}</div><div class="l">未來一年預估配息(稅前)<br>只算目前持股 ${money(F.G0)}，殖利率 ${pct(mv ? F.G0 / mv : NaN, 2)}</div></div>
          <div class="stat"><div class="v">${money(F.nhi)}</div><div class="l">未來一年二代健保補充保費</div></div>
          <div class="stat"><div class="v ${F.tax < 0 ? 'rt-ok' : ''}">${money(F.tax)}</div><div class="l">未來一年因配息多繳的所得稅<br>${F.tax < 0 ? '負數 = 可以退稅' : '合併、分開計稅取較省者'}</div></div>
        </div>
        <div style="margin:14px 0 4px;font-size:12px;color:var(--dim)">未來一年配息來源</div>
        <div class="rt-src">${seg.map((v, k) => v > 0 ? `<i style="width:${v / tot * 100}%;background:${segC[k]}" title="${segN[k]} ${money(v)}"></i>` : '').join('')}</div>
        <div class="rt-leg">${seg.map((v, k) => `<span><b style="background:${segC[k]}"></b>${segN[k]} ${pct(v / tot, 0)}(${money(v)})</span>`).join('')}</div>
        <div id="rtCal" style="margin-top:14px"></div>
        <div class="tablewrap" style="margin-top:10px;max-height:380px;overflow:auto"><table class="stattable"><thead><tr><th>發放日</th><th></th><th>股票</th><th>除息日</th><th>每股(元)</th><th>股數</th><th>稅前</th><th>來源(股利/利息/免稅/海外)</th><th>補充保費</th><th>所得稅(分攤)</th><th>實領</th></tr></thead><tbody>
          ${all.map(e => `<tr class="${e.phase}"><td>${e.pay}</td><td>${e.phase === 'past' ? '<span class="rt-tag past">實際</span>' : e.ann ? '<span class="rt-tag">已公告</span>' : '<span class="rt-tag">預估</span>'}</td><td class="l">${e.h.code} ${esc(e.E.name)}</td><td>${e.ex}</td><td>${e.amt}</td><td>${money(e.sh)}</td><td>${money(e.gross)}</td>
            <td>${[e.p.div, e.p.intD, e.p.free, e.p.over].map(v => pct(v / (e.gross || 1), 0)).join(' / ')}${e.est ? '<span class="rt-tag" title="這次的來源還沒公布，用最近一次的比例估">估</span>' : ''}</td>
            <td>${money(e.nhi)}</td><td>${money(e.tax)}</td><td><b>${money(e.net)}</b></td></tr>`).join('') || '<tr><td colspan="11">沒有配息</td></tr>'}
        </tbody></table></div>
        <p class="note">「實際」用<b>目前輸入的股數</b>算最近一年真正的除息與發放(每股金額是實際配發)。「預估」是去年同期 ＋ 1 年(標「已公告」的是投信已公布的金額)，股數用目前持有，再加上接下來每月扣款日的定期定額${$('#rtOther').checked && num('#rtBonusAmt') > 0 ? '、領年終那個月的加碼(依各檔定額比例分配)' : ''}${rows.some(r => (r.re || 'pay') !== 'none') ? '與配息再投入' : ''}買進的整數股(用最新收盤價、扣手續費，不含跌深加碼)，除息日前一天持有的才領得到。所得稅是「有這些配息」和「沒有這些配息」的稅額差，兩段各算一年，依股利與國內利息的比例分攤到每一次。</p>`;
      const wide = $('#rtCal').clientWidth > 560;   // 手機：月份刻度只標幾個，「今天」寫進標題，不和標題重疊
      LTChart.bars($('#rtCal'), { x: months.map(m => m.replace('-', '/')), xAll: wide, xFmt: v => v, height: 230, title: wide ? '每月實領(依發放月份，稅後)' : '每月實領(稅後，虛線 = 今天)',
        refX: [{ x: a.replace('-', '/'), label: wide ? '今天' : '', color: 'var(--dim)' }],
        series: [{ name: '最近一年(實際)', y: months.map(m => by(P.list, m)), color: 'var(--blue)' }, { name: '未來一年(預估)', y: months.map(m => by(F.list, m)), color: 'var(--amber)' }], yFmt: v => wan(v) });
    }

    function drawPlan(P, mix, LI) {
      const R = plan(P, mix);
      // 資產第一次達到投入本金的 2 倍：在曲線上標 💰
      const dbl = R.ser.A.findIndex((a, k) => R.ser.C[k] > 0 && a >= 2 * R.ser.C[k]);
      const infAt = age => (1 + P.inf) ** (age - P.age);
      if (P.pensionAuto) { $('#rtLiM').value = Math.round(LI.m); $('#rtLpM').value = Math.round(R.lpToday); }
      const first = R.rows.find(r => r.pre);
      const selfM = Math.min(P.wage, LABOR.pensionCap) * P.selfPct;
      // 自提省下的所得稅(以目前薪資)
      const tNo = bestTax({ ...P.tax, sal1: P.tax.sal1 + P.selfYear }, 0).tax, tYes = bestTax(P.tax, 0).tax;
      // ---- 年終加碼、勞保、勞退 ----
      const empM = Math.min(P.wage, LABOR.pensionCap) * LABOR.employer, lpY = Math.max(10, 84 - R.lpStart);
      {
      const bon = P.bonus, inv = num('#rtBonusAmt');
      $('#rtBonusHint').textContent = !(bon > 0) ? '年終獎金是 0，不加碼(填月薪或年終獎金後才會加碼)' : P.bonusWhen === 'none' ? `年終 ${P.bonusRecv} 月領，不投入股票` : `每年 ${P.bonusM} 月的扣款日加碼 ${money(Math.min(inv, bon))} 元${inv > bon ? '(超過年終獎金，以整筆年終為上限)' : ''}，退休後停止；依各檔定額比例買進，也算進「一、領息時程」；年終獎金之後隨通膨調高`;
      }
      if (P.other) {
        $('#rtLiHint').textContent = LI.lump ? `${LI.forced ? '未滿 15 年，' : ''}${P.pensionAge} 歲一次領約 ${wan(P.liLump)}(${money(LI.ins)} × ${LI.months} 個月)` : `${money(LI.ins)} × ${LI.yrs} 年 × 1.55%`;
        $('#rtLpHint').textContent = R.lpLump ? `${R.lpYrs < 15 ? '未滿 15 年，' : ''}${R.lpStart} 歲一次領 ${wan(R.LbRet)}(名目)` : `${R.lpStart} 歲起每月名目 ${money(R.lpM)} 元，固定不調`;
        $('#rtLI').innerHTML = `<div class="statgrid">
          <div class="stat"><div class="v">${money(LI.ins)}</div><div class="l">月投保薪資<br>上限 ${money(LABOR.insCap)}</div></div>
          <div class="stat"><div class="v">${LI.yrs} 年</div><div class="l">到 ${Math.min(P.retire, P.pensionAge)} 歲的勞保年資<br>目前 ${P.liYears} 年 ＋ 之後繼續投保</div></div>
          <div class="stat key"><div class="v">${LI.lump && P.pensionAuto ? '一次領 ' + wan(P.liLump) : money(P.pensionAuto ? LI.m : P.liManual)}</div><div class="l">${LI.lump && P.pensionAuto ? '勞保老年一次金(今天的幣值)' : '勞保年金月領(今天的幣值)'}<br>${LI.lump && P.pensionAuto ? `${P.pensionAge} 歲一次領，放進股票` : `${P.pensionAge} 歲起，隨物價調整`}</div></div>
        </div>`;
        $('#rtLP').innerHTML = `<div class="statgrid">
          <div class="stat"><div class="v">${money(selfM)}</div><div class="l">每月自提 ${pct(P.selfPct, 0)}<br>一年節稅約 ${money(tNo - tYes)}</div></div>
          <div class="stat"><div class="v">${money(empM)}</div><div class="l">雇主每月提繳 6%<br>提繳工資 ${money(Math.min(P.wage, LABOR.pensionCap))}</div></div>
          <div class="stat"><div class="v">${wan(R.LbRet)}</div><div class="l">${R.lpStart} 歲專戶餘額(名目)<br>約今天的 ${wan(R.LbRet / infAt(R.lpStart))}</div></div>
          <div class="stat key"><div class="v">${R.lpLump && P.pensionAuto ? '一次領' : money(P.pensionAuto ? R.lpToday : P.lpManual)}</div><div class="l">${R.lpLump && P.pensionAuto ? `${R.lpYrs < 15 ? `勞退年資 ${R.lpYrs} 年未滿 15 年` : '選一次領'}<br>${R.lpStart} 歲一次領 ${wan(R.LbRet)}，放進股票` : `勞退月領(今天的幣值)<br>${R.lpStart} 歲起，勞退年資 ${R.lpYrs} 年`}</div></div>
        </div>`;
      }
      // ---- 現在 ----
      $('#rtNow').innerHTML = `
        ${first ? `<h4 class="subhead">退休前每年(每月平均，名目金額)</h4>
        <div class="tablewrap"><table class="stattable"><thead><tr><th>年齡</th><th>年初資產</th><th>投資每月賺</th><th>稅後配息</th><th>自提</th><th>投入股票</th><th>未來支出</th><th>配息領現金</th><th>賣股票</th><th>勞退專戶</th><th>年底資產</th></tr></thead><tbody>
          ${R.rows.filter(r => r.pre).filter((r, k) => k === 0 || r.age % 5 === 0).map(r => `<tr><td>${r.age}</td><td>${wan(r.A0)}</td><td>${money(r.gain / r.n)}</td><td>${money(r.div / r.n)}</td><td>${money(r.self / r.n)}</td><td>${money(r.save / r.n)}</td>
            <td>${money(r.exp / r.n)}</td><td>${money(r.spend / r.n)}</td><td class="${r.sell > 0 ? 'rt-warn' : ''}">${money(r.sell / r.n)}</td><td>${wan(r.L)}</td><td>${wan(r.A1)}</td></tr>`).join('')}
        </tbody></table></div>
        <p class="note">收入、自提每年隨通膨 ${pct(P.inf)} 調高；定期定額金額固定。「不動用股票」的支出用自己的薪水或存款付，不影響股票；「配息領現金」是不再投入的稅後配息；「投入股票」是定期定額扣掉「少扣款」後實際買進的金額，加上年終加碼；「賣股票」付「賣出股票」的支出。列出現在年齡和每 5 歲。</p>` : ''}`;
      // ---- 未來 ----
      $('#rtFut').innerHTML = `
        <h4 class="subhead">退休後每年(每月平均，名目金額)</h4>
        <div class="tablewrap"><table class="stattable"><thead><tr><th>年齡</th><th>年初資產</th><th>每月花費</th><th>未來支出</th><th>勞保勞退</th><th>稅後配息</th><th>要賣股</th><th>年底資產</th><th>今天幣值</th></tr></thead><tbody>
          ${R.rows.filter(r => !r.pre).filter((r, k) => k === 0 || r.age % 5 === 0).map(r => `<tr><td>${r.age}</td><td>${wan(r.A0)}</td><td>${money(r.spend / r.n)}</td><td>${money(r.exp / r.n)}</td><td>${money(r.other / r.n)}</td><td>${money(r.div / r.n)}</td>
            <td class="${r.sell > 0 ? 'rt-warn' : ''}">${money(r.sell / r.n)}</td><td>${wan(r.A1)}</td><td>${wan(r.A1 / infAt(r.age + 1))}</td></tr>`).join('')}
        </tbody></table></div>
        <p class="note">花費每月先用勞保勞退月領，不夠用配息，再不夠賣股(扣證交稅 0.1% 與手續費)；配息有多的就再投入。退休後薪資當 0 計算配息的所得稅。</p>`;
      const EI = P.exp.info, tot = EI.reduce((a, f) => a + f.total, 0), intr = EI.reduce((a, f) => a + f.interest, 0);
      $('#rtExpSum').innerHTML = `<ul class="insight" style="margin-top:4px">${(P.other ? exps : []).map((e, i) => { const f = EI[i].first; if (!f) return '';
        return `<li><b>${esc(e.kind)}</b>：${f.age} 歲時約 ${wan(f.price)}(名目)，${e.pay === 'loan' ? `頭期 ${wan(f.down)}，分 ${f.n} 期每月付 ${money(f.pmt)} 元，到 ${f.endAge.toFixed(1)} 歲付清，利息共 ${wan(f.interest)}` : '一次付清'}${EI[i].occ > 1 ? `；共 ${EI[i].occ} 次` : ''}；${e.pay === 'loan' ? '頭期' : ''}${e.src === 'sell' ? `賣股票共 ${wan(EI[i].sell)}${EI[i].sell + 1 < (e.pay === 'loan' ? f.down * EI[i].occ : EI[i].total) ? '，其餘用自己的錢' : ''}` : e.src === 'dca' ? `每月少扣 ${money(e.cutM)} 元${EI[i].cutEnd ? `，到 ${EI[i].cutEnd.toFixed(1)} 歲扣完` : ''}${EI[i].sell > 1 ? `；退休時還沒扣完的 ${wan(EI[i].sell)} 賣股票` : ''}` : '不動用股票'}${e.pay === 'loan' ? `；月付${e.src2 === 'sell' ? `每月賣股票，共 ${wan(EI[i].sell2)}` : e.src2 === 'dca' ? `每月從定額少扣，共 ${wan(EI[i].cut2)}${EI[i].own2 > 1 ? `(超過每月定額的 ${wan(EI[i].own2)} 用自己的錢)` : ''}${EI[i].sell2 > 1 ? `，退休後 ${wan(EI[i].sell2)} 改賣股票` : ''}` : '用自己的錢(不動用股票)'}` : ''}。</li>`; }).join('')}
        <li>到 ${P.end} 歲為止，未來支出合計約 <b>${wan(tot)}</b>(名目，含利息 ${wan(intr)})。</li></ul>`;
      const gapTot = R.rows.reduce((a, r) => a + r.gap, 0), gapAge = (R.rows.find(r => r.gap > 1) || {}).age;
      // 缺口的白話說明：分成「退休前要賣股票時股票不夠」、「退休後股票用完」、「退休後不動用股票的支出只能靠月領、月領不夠」
      const gapRows = R.rows.filter(r => r.gap > 1), ages = rs => [...new Set(rs.map(r => r.age))];
      const span = a => a.length === 1 ? `${a[0]} 歲` : a.length <= 3 ? `${a.join('、')} 歲` : `${a[0]}～${a[a.length - 1]} 歲`;
      const preG = gapRows.filter(r => r.pre), postG = gapRows.filter(r => !r.pre);
      let lastA = -1; R.rows.forEach((r, k) => { if (r.A1 > 1) lastA = k; });
      const goneAge = R.final < 1 && lastA < R.rows.length - 1 ? R.rows[lastA + 1].age : null;   // 之後就一直是 0
      const cashKinds = [...new Set((P.other ? exps : []).filter(e => (e.src === 'cash' && (e.every > 0 || e.age >= P.retire)) || (e.pay === 'loan' && (e.src2 || 'cash') === 'cash' && e.age + e.n / 12 > P.retire)).map(e => e.kind))];
      const gapMsg = [`到 ${P.end} 歲總共差 ${wan(gapTot)}(名目)，這筆錢要另外準備。`,
        preG.length ? `<br>・退休前 ${span(ages(preG))}：要賣股票付的錢(例如頭期款)比當時的股票還多，賣光了還不夠，差的部分要用自己的錢補，共 ${wan(preG.reduce((x, r) => x + r.gap, 0))}。` : '',
        postG.length && goneAge !== null ? `<br>・股票在 ${goneAge} 歲左右用完，之後的生活費和支出沒有錢付，共差 ${wan(postG.reduce((x, r) => x + r.gap, 0))}。可以晚一點退休、每月多存一點，或降低退休後的花費。` : '',
        postG.length && goneAge === null ? `<br>・退休後(${span(ages(postG))})沒有薪水了，設成「不動用股票」的支出${cashKinds.length ? `(${cashKinds.map(esc).join('、')})` : ''}只能用勞保勞退月領付，月領不夠，共差 ${wan(postG.reduce((x, r) => x + r.gap, 0))}。股票還有錢，可以把這些支出的資金來源改成「賣出股票」。` : ''].join('');
      $('#rtPlan').innerHTML = `<h4 class="subhead" style="margin-top:4px">${ICON('chart')}股票資產變化</h4><div id="rtAsset"></div>
        <h4 class="subhead" style="margin-top:26px">${ICON('coins')} 每年資產及現金淨流入流出(今天的幣值；流入在上、流出在下)</h4>
        ${gapTot > 1 ? `<p class="rt-hint warn"><b>錢不夠付(缺口)：</b>${gapMsg}</p>` : ''}
        <div id="rtCash"></div><div id="rtCashLeg" style="margin-top:6px"></div>
        <ul class="insight">
          <li>推估方式：股票資產每年以總報酬 <b>${pct(P.r)}</b> 成長，其中 <b>${pct(P.y)}</b> 以配息發放(扣補充保費與所得稅，稅率每年依配息規模與未來一年的配息來源比例重算)；總報酬低於殖利率時，代表股價長期往下、配息是從資產裡拿出來。</li>
          ${dbl >= 0 ? `<li>💰 翻倍：約 ${Math.floor(R.ser.age[dbl])} 歲時，資產第一次達到投入本金的 2 倍(本金 ${wan(R.ser.C[dbl])} → 資產 ${wan(R.ser.A[dbl])}，名目金額；本金含目前市值、定期定額、年終加碼，賣出時依比例扣掉，配息再投入不算本金)。</li>` : ''}
          <li>實際報酬每年起伏很大，報酬順序不同(例如剛退休就遇到大跌)結果會差很多，建議用比過去保守的報酬再算一次。</li>
        </ul>`;
      // 退休與大額支出(一次付出 20 萬以上，重複發生的每次都標)：在資產曲線上標紅色虛線與紅點
      const markAt = (age, label) => { const k = Math.max(0, Math.min(R.ser.A.length - 1, Math.round((age - P.age) * 12) - 1)); return { age, x: R.ser.age[k], v: R.ser.A[k], label }; };
      const marks = [markAt(P.retire, '退休'), ...(P.other ? exps : []).flatMap((e, i) => e.every > 0 && e.every <= 1 ? [] : (EI[i].hits || []).filter(h => h.down >= 2e5).map(h => markAt(h.age, e.kind)))]
        .reduce((acc, m) => { const o = acc.find(z => z.x === m.x); if (o) { if (!o.label.split('、').includes(m.label)) o.label += '、' + m.label; } else acc.push({ ...m }); return acc; }, []);   // 同一時間點的標記合併成一個標籤，避免字重疊
      // 每年(或更頻繁)都有的大額支出(例如醫療)：不逐次畫線，從第一次到最後一次塗一塊淡色底、標一次名稱
      const bands = (P.other ? exps : []).map((e, i) => { const h = (EI[i].hits || []).filter(x => x.down >= 2e5); return e.every > 0 && e.every <= 1 && h.length ? { kind: e.kind, a0: h[0].age, a1: h[h.length - 1].age } : null; }).filter(Boolean);
      const ageX = a => R.ser.age[Math.max(0, Math.min(R.ser.age.length - 1, Math.round((a - P.age) * 12) - 1))];
      LTChart.line($('#rtAsset'), log => ({ x: R.ser.age, xType: 'num', height: 300, xFmt: v => Math.floor(v) + ' 歲',
        yFmt: v => wan(log ? 10 ** v : v), tipFmt: (sr, v) => wan(log ? 10 ** v : v), yTicks: log ? logTicks : undefined,
        refX: marks.map(m => ({ x: m.x, label: m.label, color: 'var(--up)' })), bandX: bands.map(b => ({ from: ageX(b.a0), to: ageX(b.a1 + 1), label: b.kind, color: 'var(--ma20)' })),
        points: [...marks.map(m => ({ x: m.x, y: log ? lg(m.v) : m.v, color: 'var(--up)' })), ...(dbl >= 0 ? [{ x: R.ser.age[dbl], y: log ? lg(R.ser.A[dbl]) : R.ser.A[dbl], color: 'var(--amber)', label: '💰 翻倍' }] : [])],
        series: [{ name: '資產(名目)', y: R.ser.A, color: 'var(--amber)', width: 2 }, { name: '資產(今天的幣值)', y: R.ser.real, color: 'var(--blue)', width: 1.6, dash: '5 3' }]
          .map(x => ({ ...x, y: log ? x.y.map(lg) : x.y })) }));   // 資產跨好幾個數量級，用對數刻度
      // 現金流量：流入往上、流出往下，每年合計(今天的幣值)
      const rr = R.rows, d = r => infAt(r.age);
      const CF = [['自己的錢(付定額、自提、不動用股票的支出)', 'inc', 'var(--blue)', 1], ['年終加碼', 'bonus', 'var(--ma5)', 1], ['稅後配息', 'div', 'var(--amber)', 1], ['勞保勞退月領', 'other', 'var(--ma20)', 1], ['勞保一次領', 'liLump', 'var(--ma10)', 1], ['勞退一次領', 'lpLump', 'var(--ma10)', 1], ['賣股票', 'sellIn', 'var(--ma240)', 1], ['缺口(要另外準備)', 'gap', 'var(--up)', 1],
        ['勞退自提', 'self', 'var(--ma60)', -1], ['投入股票(定額＋年終＋配息＋勞保勞退一次領)', 'invest', 'var(--down)', -1], ['大筆支出', 'exp', 'var(--ma120)', -1], ['生活花費與結餘', r => r.spend + r.spare, '#3BB3A9', -1]];
      const cfS = CF.map(([name, k, color, sg]) => ({ name, color, y: rr.map(r => sg * (typeof k === 'function' ? k(r) : r[k]) / d(r)) })).filter(x => x.y.some(v => Math.abs(v) > 1));
      // 退休與大額支出也標在現金流量圖：紅色虛線＋紅點(點在那一年流入長條的頂端)
      const posTop = i => cfS.reduce((t, x) => t + Math.max(0, x.y[i] || 0), 0);
      const cMarks = marks.map(m => { const i = rr.findIndex(r => r.age === Math.floor(m.age + 1e-9)); return i < 0 ? null : { x: String(rr[i].age), label: m.label, y: posTop(i) }; }).filter(Boolean)
        .reduce((acc, m) => { const o = acc.find(z => z.x === m.x); if (o) o.label += '、' + m.label; else acc.push(m); return acc; }, []);
      const cAge = a => { const i = rr.findIndex(r => r.age >= Math.floor(a + 1e-9)); return String(rr[i < 0 ? rr.length - 1 : i].age); };
      LTChart.bars($('#rtCash'), { refX: cMarks.map(m => ({ x: m.x, label: m.label, color: 'var(--up)' })), bandX: bands.map(b => ({ from: cAge(b.a0), to: cAge(b.a1), label: b.kind, color: 'var(--ma20)' })), points: cMarks.map(m => ({ x: m.x, y: m.y, color: 'var(--up)' })), x: rr.map(r => String(r.age)), xFmt: v => v + ' 歲', height: 300, stack: true,
        yFmt: v => wan(v), tipFmt: (sr, v) => (v < 0 ? '流出 ' : '流入 ') + money(Math.abs(v)),
        series: cfS });
      $('#rtCashLeg').innerHTML = LTChart.legend(cfS) + `<p class="note">每年合計，換算成今天的幣值。流入：自己的錢(退休前付定期定額、勞退自提與「不動用股票」的支出)、年終加碼、稅後配息、勞保勞退月領、賣股票，以及錢不夠付的缺口；流出：勞退自提、投入股票、大筆支出、生活花費(退休前是領現金的配息，退休後是設定的每月花費加上月領沒用完的結餘)。每年流入 ＝ 流出。</p>`;
    }

    syncRO();
    drawExp();
    run();
  }

  return { mount, schedule, backtest, plan, parts, extraTax, laborIns, tenYear, expenseFlows };
})();

// 網站頁面：側欄最上面的「存股退休計算機」區塊 › 退休試算(retire/calc)；資料集 stock_retire(本機 PostgreSQL，手動 python pipeline/run_local.py stock_retire 更新)
if (typeof LT !== 'undefined') {   // 本機獨立測試頁沒有載入 app.js(LT)
  LT.register({
    section: 'retire', key: 'calc', name: '退休試算', desc: '輸入持股與定期定額，推估每月領息、報稅方式與退休資產撐到幾歲',
    async mount(el) { await LTRetire.mount(el, f => LT.loadJSON('stock_retire', f).then(r => r.data)); },
  });
  // 舊網址 etf/retire(第一版放在 ETF 區塊)轉到新位置
  LT.register({ section: 'etf', key: 'retire', name: '存股退休計算機', hidden: true, redirect: true, mount() { LT.go('retire/calc', { replace: true }); } });
}
