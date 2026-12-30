/* 首頁：網站介紹＋加權指數近 60 日迷你 K 線、近期更新、各區塊入口(依區塊主題色與圖樣)、研究重點(各研究與策略的先講結論)
   白板手繪風(components.css 的 .home-wb)：整頁是一塊白板，框線用 SVG 濾鏡 #wbRough 畫出手畫的抖動，手寫箭頭、星號等塗鴉都是 aria-hidden 的裝飾
   K 線資料是公開的 indices 資料集；最新研究取自已載入的目錄頁(LT.catalog)項目的 summary(所有區塊都公開；沒有任何研究時才顯示登入提示) */
(() => {
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // 自我介紹前的線條小圖示(顏色跟著主題色)
  const ICON = {
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    ban: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>',
    bulb: '<path d="M9 18h6"/><path d="M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  };
  const icon = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;
  // 白板塗鴉(裝飾，aria-hidden)：手畫的抖動濾鏡、箭頭、星號、底線；線條顏色跟著 currentColor
  const WB_FILTER = '<svg class="wb-defs" width="0" height="0" aria-hidden="true" focusable="false"><filter id="wbRough"><feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="2" seed="7"/><feDisplacementMap in="SourceGraphic" scale="4"/></filter></svg>';
  const DOODLE = {
    arrow: '<svg viewBox="0 0 96 44" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8c18-6 44-4 62 10 6 5 11 11 14 18"/><path d="M68 30l12 7 3-14"/></svg>',
    star: '<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3l3 7.6 8 .6-6.2 5.2 2 7.8L14 20l-6.8 4.2 2-7.8L3 11.2l8-.6z"/></svg>',
    line: '<svg viewBox="0 0 220 14" preserveAspectRatio="none" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M3 9c40-6 80-7 120-4s66 3 94-2"/></svg>',
  };
  const doodle = (k, cls) => `<span class="wb-doodle ${cls}" aria-hidden="true">${DOODLE[k]}</span>`;
  const INTRO = [
    ['eye', '用法人的眼睛看市場，用白話的語言聊發現。'],
    ['ban', '不報明牌，只拆市場的真相。'],
    ['bulb', '相信最厲害的洞見，往往藏在最意想不到的角落。'],
    ['mail', '有酷酷的想法或新發現？歡迎寄信交流：<br><a href="mailto:rebornlife0218@gmail.com">rebornlife0218@gmail.com</a>'],
  ];

  // 近期更新：只列新的研究或策略(CLAUDE.md)，新的放最上面；首頁預設顯示 3 則，展開後最多 10 則
  // href 寫站內相對網址，沒有單一頁面可連的(全站改版)留空
  const NEWS = [
    ['12/30', 'other', '近期話題', '新研究「1 月最強的族群，之後還會強嗎？」', '1 月漲最多的族群，通常只再強 1 個月，之後和大盤差不多，也很少是全年最強；前一年最強的族群隔年也沒有延續。', 'other/topics/jansector', '看研究'],
    ['12/22', 'other', '近期話題', '新研究「台股、美股的元月效應」', '1 月股票是不是特別會漲？美股小型股 1 月比大型股強，但越來越小，現在只剩跨年那幾天；台股看不出元月效應。', 'other/topics/january', '看研究'],
    ['12/17', 'etf', 'ETF研究', '新研究「2026/12 ETF 換股名單」', '12 月有 18 檔台股 ETF 換股：納入、剔除哪些股票，各要買賣多少張、多少錢。賣壓集中在金融股和長榮，中信金最多。', 'etf/research/rebalance_202612', '看研究'],
    ['12/15', 'other', '近期話題', '新研究「台股、美股的聖誕行情」', '聖誕節前後 5 個交易日，台股和美股是不是真的比較會漲？台股漲在節後、美股偏向節前，產業差異多半不顯著。', 'other/topics/xmas', '看研究'],
    ['12/15', 'other', '近期話題', '新研究「美股四巫日表現怎樣？」', '3、6、9、12 月四巫日前後，S&P 500 的表現有什麼不同：3、6、9 月後一週偏弱，12 月偏強。', 'other/topics/witching', '看研究'],
    ['12/05', 'other', '近期話題', '新文章「美股 23 小時交易，對我們有什麼影響？」', '美股多了夜盤，台灣白天也能買賣：幾點能交易、哪些券商開放、夜盤下單要注意什麼，以及對台灣的美股 ETF、台積電 ADR 的影響。', 'other/topics/us23h', '看文章'],
    ['12/05', 'etf', 'ETF大禮包', '新研究「ETF折溢價」', '買 ETF 付的價格不一定等於它真正的價值：自營商怎麼把價格拉回淨值，哪些 ETF、哪些時候最容易買貴。', 'etf/pack/premium', '看研究'],
    ['12/05', 'stock', '台股研究', '修正「大跌後抄底選股」', '報酬圖與績效卡片改和同期大跌抄底 0050(每次訊號同樣進出場買 0050)比較；每次大跌和 0050 比的表格加上 2026/11 這次(持有中)；只保留跌幅＋基本面＋投信＋融資的版本。', 'stock/tw-research/dip', '看研究'],
    ['11/30', 'stock', '台股研究', '新研究「MSCI 指數調整」', 'MSCI 怎麼決定納入、剔除哪些台股？被納入的股票在宣布後、生效前後怎麼走，生效日尾盤爆量之後會不會回落。', 'stock/tw-research/msci', '看研究'],
    ['11/29', 'other', '近期話題', '新研究「2026/11 台股暴跌，到底誰在賣？」', '國安基金進場後三週，台股先漲、再大跌、又反彈。拆開外資、投信、融資、放空、ETF 和國安基金的買賣，看每週是誰在賣、誰在接。', 'other/topics/whosold', '看研究'],
    ['11/19', 'other', '近期話題', '新研究「國安基金第 10 次護盤買了什麼」', '從八大行庫的分點進出，推估國安基金哪天開始買、買了哪些股票、買了多少，以及每天八大行庫買超最多的前 20 檔。', 'other/topics/nsf10', '看研究'],
    ['11/12', 'stock', '台股研究', '新研究「大跌後抄底選股」', '指數跌深、融資被大量砍掉時，該買跌最多的、營收成長的、投信抱著的，還是融資用得最滿的股票？附資金回測與最新一次訊號的選股。', 'stock/tw-research/dip', '看研究'],
    ['11/09', 'index', '大盤漲跌分析', '新研究「大跌反彈和融資的關係」', '指數跌深、融資被大量砍掉之後買進，加權指數是不是比較容易反彈；和任意一天、只看跌深的日子比較。', 'index/crash/margin', '看研究'],
    ['11/07', 'index', '大盤漲跌分析', '新研究「國安基金進場與限空令」', '國安基金每次救市時，大盤跌破哪些長期均線、離高點多遠，進場之後怎麼走；也整理了歷次限空令。', 'index/crash/nsf', '看研究'],
    ['11/02', 'index', '大盤漲跌分析', '新研究「台美股關係」', '那斯達克大漲或大跌，隔天台股平均跳空多少、最後收紅還是收黑。', 'index/crash/twus', '看研究'],
    ['10/31', 'index', '大盤漲跌分析', '「均線的支撐與壓力」改版', '「初次」跌破、突破改用均線天數的一半來判斷，新增 2 日內站回、跌回均線，以及紅K／黑K的 20 日內最大續跌、續漲。', 'index/crash/myth', '看分析'],
    ['10/30', 'stock', '台股研究', '新研究「跳空與隔夜報酬」', '開盤跳空越大，收盤買、隔天賣就越賺嗎？關鍵其實是收盤有沒有鎖漲跌停。', 'stock/tw-research/gap', '看研究'],
    ['10/30', 'stock', '處置股', '新研究「處置期間的 K 棒」', '處置股在處置前後收紅 K 還是黑 K，新制上路前後差很多。', 'stock/tw-strategy/disp-kbar', '看研究'],
    ['10/27', 'etf', 'ETF 研究', '「A 系列 ETF 跟單」報告更新', '新增「跟著 ETF 分批賣」和「一次全賣」的比較，表格改得在手機上也好讀。', 'etf/research/etf_follow', '看報告'],
    ['10/26', 'stock', '台股策略', '新策略「老闆回頭發動了」', '做多策略，附完整回測與最近的進出場明細。', 'stock/tw-strategy/boss', '看策略'],
    ['10/26', 'stock', '台股策略', '新策略「月營收年增率長期以來第一次破 20%」', '營收突然轉強的公司，之後股價怎麼走。', 'stock/tw-strategy/rev20', '看策略'],
  ];
  const NEWS_SHOW = 3, NEWS_MAX = 10;
  function news() {
    const rows = NEWS.slice(0, NEWS_MAX).map(([d, sec, tag, title, text, href, go], i) => {
      const inner = `<time>${esc(d)}</time><span class="news-tag${sec ? '' : ' all'}">${esc(tag)}</span>
        <span class="news-t"><b>${esc(title)}</b><span>${esc(text)}</span></span><span class="news-go">${href ? esc(go) + ' ›' : ''}</span>`;
      return `<li${i >= NEWS_SHOW ? ' class="more"' : ''}${sec ? ` data-sec="${sec}"` : ''}>${href ? `<a href="${href}">${inner}</a>` : `<div class="nolink">${inner}</div>`}</li>`;
    });
    const more = rows.length - NEWS_SHOW;
    return `<section class="home-news">
      <h2 class="home-h2">近期更新${doodle('star', 'wb-star')}</h2>
      <ul class="home-news-list">${rows.join('')}</ul>
      ${more > 0 ? `<button type="button" class="news-toggle" aria-expanded="false" data-more="${more}">看更早的更新(${more})</button>` : ''}
    </section>`;
  }

  // 右上角的近期話題：其他 › 近期話題目錄頁的項目，依發布日期取最新 n 則
  function topics(n = 4) {
    const P = LT.listPages().find(p => p.section === 'other' && p.key === 'topics' && p.catalog);
    const items = P ? P.catalog.groups.flatMap(g => g.items).filter(it => it.date && !it.soon).sort((a, b) => b.date.localeCompare(a.date)).slice(0, n) : [];
    if (!items.length) return '';
    return `<div class="home-topics" data-sec="other">${items.map(it => `<a href="other/topics/${encodeURIComponent(it.key)}"><time>${esc(it.date.slice(5).replace('-', '/'))}</time><b>${esc(it.name)}</b></a>`).join('')}
      <div class="home-topics-f"><a href="other/topics">看全部近期話題</a></div></div>`;
  }

  // 加權指數近 n 日的迷你 K 線(SVG；紅漲綠跌，顏色用 CSS 變數，主題切換不用重畫)
  function miniK(T, n = 60) {
    const i0 = Math.max(0, T.d.length - n), W = 600, H = 150, pad = 4;
    const rows = T.d.slice(i0).map((d, k) => ({ o: T.o[i0 + k], h: T.h[i0 + k], l: T.l[i0 + k], c: T.c[i0 + k] }));
    const hi = Math.max(...rows.map(r => r.h)), lo = Math.min(...rows.map(r => r.l));
    const y = v => pad + (hi - v) / (hi - lo || 1) * (H - pad * 2), step = W / rows.length, bw = Math.max(2, step * 0.6);
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="加權指數近 ${rows.length} 個交易日的 K 線">${rows.map((r, k) => {
      const x = k * step + step / 2, up = r.c >= r.o, col = up ? 'var(--candle-up)' : 'var(--candle-down)';
      const top = y(Math.max(r.o, r.c)), h = Math.max(1, Math.abs(y(r.o) - y(r.c)));
      return `<line x1="${x}" x2="${x}" y1="${y(r.h)}" y2="${y(r.l)}" stroke="${col}" stroke-width="1" vector-effect="non-scaling-stroke"/><rect x="${x - bw / 2}" y="${top}" width="${bw}" height="${h}" fill="${col}"/>`;
    }).join('')}</svg>`;
  }
  async function market(box, ctx) {
    try {
      const { data: T } = await LT.loadJSON('indices', 'TAIEX.json');
      if (!ctx.alive()) return;
      const n = T.c.length, c = T.c[n - 1], p = T.c[n - 2], ch = c / p - 1;
      box.innerHTML = `
        <div class="home-mkt-h"><b>今天的大盤 · 加權指數</b><small>${esc(T.d[n - 1])}</small></div>
        <div class="home-mkt-v"><strong>${Math.round(c).toLocaleString()}</strong>
          <span class="${ch >= 0 ? 'up' : 'down'}">${ch >= 0 ? '+' : ''}${Math.round(c - p).toLocaleString()}(${ch >= 0 ? '+' : ''}${(ch * 100).toFixed(2)}%)</span></div>
        ${miniK(T)}
        <div class="home-mkt-f"><a href="index/crash">看大盤漲跌分析</a></div>`;
    } catch (e) {
      if (ctx.alive()) box.remove();
    }
  }

  // 最新研究：目錄頁裡有先講結論(summary)的項目
  function latest() {
    const items = [];
    LT.listPages().filter(p => p.catalog).forEach(p => p.catalog.groups.forEach(g => g.items.forEach(it => {
      // 不公開(要密碼)的策略不列
      if (it.summary && !it.soon && !it.locked) items.push({ ...it, href: `${p.section}/${p.key}/${encodeURIComponent(it.key)}`, sec: p.section, page: p.name });
    })));
    return items;
  }

  LT.setHome({
    name: '首頁',
    async mount(el, ctx) {
      const pages = LT.listPages();
      const link = p => p.href
        ? `<a href="${p.href}" target="_blank" rel="noopener">${esc(p.name)} ↗</a>`
        : `<a href="${p.section}/${p.key}">${esc(p.name)}${p.mount ? '' : '<span class="soon-tag">建置中</span>'}</a>`;
      const studies = latest();
      el.innerHTML = `<div class="home-wb">${WB_FILTER}
        <section class="home-hero">
          <div>
            <div class="home-brand"><img src="assets/img/logo.svg" alt="">
              <div><h1>Little <span>Trader</span>${doodle('line', 'wb-under')}</h1><p>小交易員的研究室</p></div></div>
            <ul class="home-intro">${INTRO.map(([k, t]) => `<li>${icon(k)}<span>${t}</span></li>`).join('')}</ul>
          </div>
          <div class="home-mkt-col">
            <div class="wb-note" aria-hidden="true"><span>近期話題</span>${DOODLE.arrow}</div>
            ${topics()}
            <div class="home-mkt" id="homeMkt"><div class="page-loading"><span class="spinner"></span>載入中…</div></div>
          </div>
        </section>

        ${news()}

        <h2 class="home-h2">所有內容</h2>
        <div class="home-secs">
          ${LT.SECTIONS.map(sec => {
            const list = pages.filter(p => p.section === sec.key && !p.hidden);
            const body = LT.locked(sec.key)
              ? `<div class="home-links">${LT.loginButton('登入 Google 看更多')}</div>`
              : `<div class="home-links">${LT.groupPages(list).map(([g, ps]) => (g ? `<span class="home-sub">${esc(g)}</span>` : '') + ps.map(link).join('')).join('') || '<span class="mute">建置中</span>'}</div>`;
            return `<section class="home-sec" data-sec="${sec.key}"><span class="wb-pin" aria-hidden="true"></span>
              <h2>${esc(sec.name)}${LT.locked(sec.key) ? ' <span class="lock-tag">需要登入</span>' : ''}</h2>
              <p>${esc(sec.desc || '')}</p>
              ${body}
            </section>`;
          }).join('')}
        </div>

        <section class="home-latest">
          <h2 class="home-h2">研究重點</h2>
          ${studies.length
            ? `<div class="cat-grid is-list">${studies.map(s => `<a class="cat-row" href="${s.href}" data-sec="${s.sec}"><b>${esc(s.name)}</b><span>${esc(s.summary)}</span><em>${esc(s.page)}</em></a>`).join('')}</div>`
            : `<div class="home-lock"><span>ETF、股票的研究與策略，登入 Google 就能看每份研究的結論。</span>${LT.loginButton('用 Google 登入')}</div>`}
        </section></div>`;
      const tg = el.querySelector('.news-toggle');
      if (tg) tg.addEventListener('click', () => {
        const open = tg.closest('.home-news').classList.toggle('open');
        tg.setAttribute('aria-expanded', open);
        tg.textContent = open ? '收起' : `看更早的更新(${tg.dataset.more})`;
      });
      market(el.querySelector('#homeMkt'), ctx);
    },
  });
})();
