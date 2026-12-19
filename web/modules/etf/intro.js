/* ETF · ETF大禮包 › ETF介紹(etf/pack/intro，目錄頁在 pack.js)：頁首目錄＋四大類(各有白板手繪風小插圖) —— 一、認識 ETF(是什麼、種類)；二、怎麼運作(被動與主動的差別、怎麼追蹤指數)；三、買賣與持有成本(內扣費用組成、折溢價)；四、配息(配息與總報酬、配息來源 54C 等、收益平準金)(靜態內容，共用函式在 lib.js) */
(() => {
  const { esc } = LTETF;
  const PREMIUM_REFS = [
    { name: '臺灣證券交易所 · ETF 盤中預估淨值與折溢價', desc: '各檔國內 ETF 的市價、預估淨值與折溢價率，盤中即時揭露',
      url: 'https://mis.twse.com.tw/stock/various-areas/etf-price/indicator-disclosure-etf?lang=zhHant' },
  ];
  // 四大類：一、認識 ETF；二、怎麼運作；三、買賣與持有成本；四、配息。頁首目錄點了捲到該類的小標題
  const PARTS = [['pk-know', '認識 ETF', '它是什麼、有哪幾種'], ['pk-work', 'ETF 怎麼運作', '持股由誰決定、怎麼貼近指數'],
    ['pk-cost', '買賣與持有成本', '持有要付多少、買賣會不會買貴'], ['pk-div', '配息', '配息是什麼、錢從哪來']];
  // 白板手繪風的小插圖(和首頁同一種做法：SVG 線條套 #pkRough 濾鏡畫出手畫的抖動；aria-hidden 純裝飾)
  // 一、一籃子股票；二、ETF(虛線)貼著指數(實線)走；三、價格標籤＋%；四、存錢筒接住掉下來的配息
  const PK_FILTER = '<svg class="wb-defs" width="0" height="0" aria-hidden="true" focusable="false"><filter id="pkRough"><feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="2" seed="3"/><feDisplacementMap in="SourceGraphic" scale="2.5"/></filter></svg>';
  const DOODLES = [
    '<circle cx="21" cy="17" r="5"/><circle cx="32" cy="13" r="6"/><circle cx="43" cy="17" r="5" class="pk-acc"/><path d="M7 21 H57 L51 40 H13 Z"/><path d="M22 25 L24 36 M32 25 V36 M42 25 L40 36"/>',
    '<path d="M5 40 H60 M5 40 V5" class="pk-thin"/><polyline points="8,34 17,27 26,30 35,18 44,22 52,10 59,12"/><polyline points="8,37 17,30 26,33 35,21 44,25 52,14 59,16" class="pk-acc pk-dash"/>',
    '<path d="M8 10 H32 L47 24 L32 38 H8 Z"/><circle cx="14" cy="24" r="2.5"/><path d="M21 31 L32 17" class="pk-acc"/><circle cx="22" cy="18.5" r="2" class="pk-acc"/><circle cx="31" cy="29.5" r="2" class="pk-acc"/><circle cx="55" cy="32" r="6"/><path d="M55 28.5 V35.5"/>',
    '<circle cx="32" cy="6" r="4" class="pk-acc"/><path d="M32 12 V16 M29 14 L32 17 L35 14" class="pk-acc pk-thin"/><path d="M12 30 Q12 19 30 19 Q48 19 50 27 L56 27 L56 33 L50 34 Q47 40 40 40 L40 43 L34 43 L34 40 L26 40 L26 43 L20 43 L20 39 Q12 36 12 30 Z"/><path d="M27 23 H37"/><circle cx="44" cy="25" r="1.2"/>',
  ];
  const doodle = (i, cls) => `<svg class="pk-doodle ${cls}" viewBox="0 0 64 44" aria-hidden="true" focusable="false"><g filter="url(#pkRough)">${DOODLES[i]}</g></svg>`;
  const part = i => `<h2 class="pk-part" id="${PARTS[i][0]}">${doodle(i, 'pk-doodle-l')}<span><b>${'一二三四'[i]}、</b>${PARTS[i][1]}<small>${PARTS[i][2]}</small></span></h2>`;
  LTETF.pages.intro = {
    run(el) {
      el.innerHTML = `
        <div class="pk-pane" data-pane="intro">
          ${PK_FILTER}
          <nav class="pk-toc" aria-label="本頁目錄">${PARTS.map(([id, t], i) => `<a href="#${id}">${doodle(i, 'pk-doodle-s')}<span><b>${'一二三四'[i]}</b> ${t}</span></a>`).join('')}</nav>
          ${part(0)}
          <div class="panel doc">
            <h3>什麼是 ETF</h3>
            <p><b>ETF</b>(Exchange Traded Fund，交易所交易基金，台灣常稱「指數股票型基金」)是在證券交易所掛牌、可以像股票一樣在盤中隨時買賣的基金。基金依指數規則(被動式)或經理人判斷(主動式)持有一籃子資產：多數是股票等權益證券或債券；也有主要持有期貨、搭配現金與保證金的期貨型 ETF(例如黃金、原油期貨)；槓桿型與反向型則用期貨、交換契約等衍生性商品，放大或反向追蹤指數的單日漲跌。</p>
            <ul>
              <li><b>分散風險</b>：一次持有很多檔標的，單一公司或單一債券出問題的影響較小。</li>
              <li><b>成本低</b>：被動式 ETF 依指數規則持股，經理費通常比主動型基金低；交易稅也比個股低(下方說明)。</li>
              <li><b>透明</b>：持股與淨值每天公布，盤中也有預估淨值。</li>
              <li><b>門檻低</b>：可以零股或定期定額買進，小額也能開始。</li>
            </ul>
          </div>
          <div class="panel">
            <h3>ETF 的種類與分類</h3>
            <div class="doc">
              <p>台股 ETF 可以從三個角度分類：<b>管理方式</b>(被動或主動)、<b>投資標的</b>(股票、債券、期貨、槓桿反向、股債平衡)、<b>成分證券在國內或國外</b>。證券代號的第六碼(尾碼)就能看出前兩項；股票型再依指數的選股規則分成市值型、高股息、主題／產業等：</p>
            </div>
            <div class="tablewrap"><table class="stattable pk-track pk-cls">
              <thead><tr><th>類型</th><th>代號尾碼<small>(台幣 / 外幣)</small></th><th>例子</th><th>特色與要注意</th></tr></thead>
              <tbody>
                <tr class="pk-grp"><td colspan="4">被動式<small>追蹤指數</small></td></tr>
                <tr><td>股票型｜市值型</td><td data-label="代號尾碼">全數字 / K</td><td data-label="例子">0050、006208</td><td data-label="特色與要注意">依市值挑選大型股，跟著大盤走，最適合長期持有、定期定額；台股權值集中在少數大型股(如台積電)，產業集中度高</td></tr>
                <tr><td>股票型｜高股息</td><td data-label="代號尾碼">全數字</td><td data-label="例子">0056、00878、00713、00919、00929、00918、00939、00940</td><td data-label="特色與要注意">挑選殖利率高的股票，配息較多、部分月配或季配；配息不等於多賺(見下方「配息與總報酬」)，選股規則、換股頻率各檔差異大</td></tr>
                <tr><td>股票型｜主題、產業、因子</td><td data-label="代號尾碼">全數字 / K</td><td data-label="例子">半導體、AI、ESG、低波動；00625K(國外成分)</td><td data-label="特色與要注意">集中投資某個產業、題材或因子；題材熱門時容易追高，產業集中、波動大(見「怎麼存ETF」的 ARKK 研究)</td></tr>
                <tr><td>債券型</td><td data-label="代號尾碼">B / C</td><td data-label="例子">00679B；00687C</td><td data-label="特色與要注意">價格波動通常比股票小，與股市的相關性較低，可用來平衡資產；利率上升時債券價格下跌，長天期債券波動並不小。交易稅目前為 0(見下方「持有 ETF 的成本」)</td></tr>
                <tr><td>槓桿型／反向型</td><td data-label="代號尾碼">L / R</td><td data-label="例子">00631L(台灣50正2)<br>00632R(台灣50反1)</td><td data-label="特色與要注意">追蹤指數單日漲跌的 2 倍或反向，適合短線操作；每日重新平衡，長期持有的報酬不等於指數的 2 倍或 −1 倍，盤整時會耗損</td></tr>
                <tr><td>期貨型</td><td data-label="代號尾碼">U</td><td data-label="例子">00635U</td><td data-label="特色與要注意">用期貨追蹤商品或指數；有轉倉成本，期貨價格與現貨會有價差</td></tr>
                <tr><td>平衡型<small>(股債多資產)</small></td><td data-label="代號尾碼">T</td><td data-label="例子">00980T</td><td data-label="特色與要注意">同時持有股票、債券等多種資產</td></tr>
                <tr class="pk-grp"><td colspan="4">主動式<small>經理人選股</small></td></tr>
                <tr><td>股票型／債券型</td><td data-label="代號尾碼">A / D</td><td data-label="例子">00981A(股票型)<br>00980D(債券型)</td><td data-label="特色與要注意">經理人主動選股或選債、目標是打敗指數；費用通常較高，持股會揭露但可能隨時調整(見「ETF研究」的主動式 ETF 跟單)</td></tr>
              </tbody>
            </table></div>
            <div class="doc" style="margin-top:12px;">
              <ul>
                <li><b>國內成分 vs 國外成分</b>：尾碼看不出來，要看追蹤的指數或投資範圍。國外成分 ETF(例如美國股票、美國公債)多了<b>匯率風險</b>與時差，淨值以國外收盤計算，台股盤中的價格比較容易出現折溢價。</li>
                <li><b>風險由低到高</b>(證交所投資人教育的排列)：一般台股 ETF → 海外股債 ETF(跨市場、匯率) → 期貨 ETF(期現貨價差、轉倉風險) → 槓桿/反向 ETF(長期報酬偏離倍數，限制較多)。期貨與槓反 ETF 屬於需要簽署風險預告書的商品。</li>
              </ul>
              <p class="mute" style="font-size:12px;">備註：新類型持續推出，以證交所公告為準。</p>
            </div>
          </div>
          ${part(1)}
          <div class="panel doc">
            <h3>被動型與主動型 ETF 的差別</h3>
            <p>兩者都在交易所掛牌、像股票一樣買賣，差別在<b>持股由誰決定</b>：被動型照指數規則買，主動型由經理人挑。</p>
            <div class="tablewrap"><table class="stattable pk-track pk-cmp">
              <thead><tr><th>項目</th><th>被動型</th><th>主動型</th></tr></thead>
              <tbody>
                <tr><td>目標</td><td data-label="被動型">報酬盡量貼近追蹤的指數</td><td data-label="主動型">打敗設定的績效指標(benchmark)，沒有追蹤指數的義務</td></tr>
                <tr><td>誰決定持股</td><td data-label="被動型">指數的選股與權重規則，ETF 照著買</td><td data-label="主動型">經理人與研究團隊依自己的判斷選股、選債</td></tr>
                <tr><td>換股時機</td><td data-label="被動型">跟著指數定期審核(例如每季、每半年)，規則公開、可以預期</td><td data-label="主動型">隨時可以換，換多少由經理人決定，事先無法預期</td></tr>
                <tr><td>費用</td><td data-label="被動型">較低：經理費市值型常見約 0.1%～0.3%／年，高股息、主題型稍高</td><td data-label="主動型">較高：經理費常見約 0.7%～1% 以上／年；換股頻繁，交易成本(手續費、交易稅)也較高</td></tr>
                <tr><td>透明度</td><td data-label="被動型">指數規則與成分股都公開，每天公布持股</td><td data-label="主動型">每天公布持股，但看到的是已經做完的調整</td></tr>
                <tr><td>主要風險</td><td data-label="被動型">跟著指數漲跌，市場下跌時一起跌；指數規則本身可能有缺陷(例如追高、產業過度集中)</td><td data-label="主動型">除了市場風險，還多了<b>經理人風險</b>：選錯股、操作風格改變、經理人換人</td></tr>
                <tr><td>代號尾碼</td><td data-label="被動型">全數字、K、B、C、L、R、U、T</td><td data-label="主動型">A(股票型)、D(債券型)</td></tr>
                <tr><td>適合</td><td data-label="被動型">想拿到市場平均報酬、長期持有或定期定額</td><td data-label="主動型">相信經理人的選股能力、願意付較高費用換取可能超越指數的報酬</td></tr>
              </tbody>
            </table></div>
            <ul>
              <li><b>費用差距會累積</b>：主動型每年多付約 0.5%～1%，經理人每年都要多賺這麼多才打平被動型。國外的長期統計顯示，扣掉費用後，多數主動型基金的長期報酬落後指數。</li>
              <li><b>績效要看長期、看同類比較</b>：主動型 ETF 在台灣多數上市時間還短，短期勝過指數不代表經理人能長期維持，要和它的績效指標、同類被動型 ETF 一起比總報酬。</li>
            </ul>
          </div>
          <div class="panel doc">
            <h3>被動型 ETF 怎麼追蹤指數</h3>
            <p>被動型 ETF 的目標是讓報酬盡量貼近指數，常見的做法有三種：</p>
            <div class="tablewrap"><table class="stattable pk-track pk-meth">
              <thead><tr><th>方法</th><th>做法</th><th>適用</th><th>例子</th><th>優缺點</th></tr></thead>
              <tbody>
                <tr><td>完全複製法</td><td data-label="做法">依指數權重買進<b>全部</b>成分股</td><td data-label="適用">成分股少、流動性好的指數，例如臺灣 50 指數</td><td data-label="例子"><div class="pk-eg"><b>台股 0050</b> 元大台灣50<span>照指數權重持有全部 50 檔成分股</span></div><div class="pk-eg"><b>美股 SPY</b> SPDR S&amp;P 500<span>持有 S&amp;P 500 指數全部約 500 檔成分股</span></div></td><td data-label="優缺點">追蹤誤差最小、最透明；成分股很多或流動性差時成本高</td></tr>
                <tr><td>抽樣複製法<small>(最佳化複製法)</small></td><td data-label="做法">只買具代表性的<b>部分</b>成分，讓產業、市值、存續期間等特徵與指數相近</td><td data-label="適用">成分數量很多的指數，例如全球股票、債券指數</td><td data-label="例子"><div class="pk-eg"><b>台股 00720B</b> 元大投資級公司債<span>指數有上千檔公司債，只挑部分債券，讓存續期間、信用評等、產業接近指數</span></div><div class="pk-eg"><b>美股 VTI</b> Vanguard 美國整體股市<span>指數有三、四千檔股票，許多小型股流動性差，採抽樣，實際持股數接近指數</span></div></td><td data-label="優缺點">交易成本較低；與指數的差距較大</td></tr>
                <tr><td>合成複製法</td><td data-label="做法">用<b>期貨</b>或交換契約取得指數報酬，不直接持有成分</td><td data-label="適用">期貨 ETF(商品、指數期貨)、槓桿與反向 ETF</td><td data-label="例子"><div class="pk-eg"><b>台股 00635U</b> 元大S&amp;P黃金<span>不買實體黃金，持有黃金期貨追蹤 S&amp;P GSCI 黃金指數</span></div><div class="pk-eg"><b>美股 TQQQ</b> ProShares 三倍做多那斯達克100<span>用交換契約和期貨做到指數單日漲跌的 3 倍</span></div></td><td data-label="優缺點">可以做到槓桿、反向或投資商品；有期貨轉倉成本、交易對手風險，期貨價格與現貨會有價差</td></tr>
              </tbody>
            </table></div>
            <ul>
              <li><b>指數怎麼決定權重</b>：市值加權(最常見，大公司權重高，例如臺灣 50 指數)、等權重、股利率加權(高股息指數常用)、因子或規則加權(低波動、品質)，並常設單一成分股的權重上限。ETF 的特性其實是由它追蹤的<b>指數規則</b>決定的。</li>
              <li><b>定期調整</b>：指數會定期審核成分股(例如每季或每半年)，ETF 跟著換股；換股頻率越高、週轉率越大，交易成本越高。</li>
              <li><b>追蹤誤差與追蹤差距</b>：追蹤差距是一段期間 ETF 報酬與指數報酬的差(主要來自費用)；追蹤誤差是兩者每日報酬差異的標準差(衡量貼得穩不穩)。</li>
            </ul>
          </div>
          ${part(2)}
          <div class="panel doc">
            <h3>持有 ETF 的成本</h3>
            <p>持有 ETF 的成本分成兩類：<b>內扣費用</b>從基金資產裡扣，不會出現在你的帳單上；<b>交易成本</b>是你自己買賣時付的。</p>
            <p><b>內扣費用</b>每天從基金資產扣除、已經反映在淨值裡，不會另外收費。組成如下：</p>
            <div class="tablewrap"><table class="stattable pk-track pk-cost">
              <thead><tr><th>項目</th><th>付給誰</th><th>說明</th></tr></thead>
              <tbody>
                <tr><td>經理費</td><td data-label="付給誰">投信</td><td data-label="說明">管理基金的費用，是內扣費用的大宗。年費率寫在公開說明書，每天按 年費率 ÷ 365 從淨值計提；不少 ETF 採級距費率，規模越大、費率越低</td></tr>
                <tr><td>保管費</td><td data-label="付給誰">保管銀行</td><td data-label="說明">保管基金資產、交割、計算淨值的費用，年費率通常比經理費低很多，也常採級距費率</td></tr>
                <tr><td>指數授權費</td><td data-label="付給誰">指數公司</td><td data-label="說明">被動型 ETF 使用指數要付授權費；有的由投信從經理費支付，有的另外從基金資產扣</td></tr>
                <tr><td>上市費、年費</td><td data-label="付給誰">交易所</td><td data-label="說明">ETF 掛牌交易的費用</td></tr>
                <tr><td>其他費用</td><td data-label="付給誰">會計師、律師等</td><td data-label="說明">查核簽證、召開受益人會議、資訊揭露、匯款手續費等雜項</td></tr>
                <tr><td>基金的交易成本</td><td data-label="付給誰">券商、政府</td><td data-label="說明">基金換股時付的手續費和交易稅，一樣從基金資產扣；<b>通常不算在「總費用率」裡</b>，換股越頻繁(週轉率越高)越多，主動型、高股息 ETF 要特別留意</td></tr>
              </tbody>
            </table></div>
            <ul>
              <li><b>看總費用率</b>：前五項加總除以基金平均規模，就是投信每年公告的「總費用率」，比只看經理費更準確。費用率每年差 0.3%，存 20 年後的差距就很明顯，同樣追蹤臺灣 50 指數的 0050 與 006208 就常被拿來比較費用。</li>
              <li><b>交易成本</b>：買賣時的券商手續費(上限 0.1425%，通常有折扣)；賣出時的證券交易稅，股票型 ETF 為 0.1%，比個股的 0.3% 低。<b>債券型 ETF</b>(被動式，尾碼 B、C)目前停徵證券交易稅，交易稅為 0；但<b>主動式債券 ETF</b>(尾碼 D)不適用停徵，賣出時仍要繳 0.1%。</li>
              <li><b>費用會反映在追蹤差距</b>：ETF 報酬落後指數的部分主要來自內扣費用，追蹤差距與追蹤誤差的定義見<a href="#pk-work">二、ETF 怎麼運作</a>。</li>
            </ul>
          </div>
          <div class="panel">
            <h3>ETF 折溢價</h3>
            ${PREMIUM_REFS.map(r => `<a class="linkcard" href="${r.url}" target="_blank" rel="noopener">
              <div><b>${esc(r.name)}</b><small>${esc(r.desc)}</small><small>${esc(r.url)}</small></div><span class="go">前往 ↗</span></a>`).join('')}
            <div class="doc" style="margin-top:12px;">
              <p>ETF 在交易所買賣的價格(市價)由買賣雙方決定，不一定等於它實際持有資產的價值(淨值)。兩者的差距就是折溢價：</p>
              <div class="formula">折溢價率 ＝ (市價 − 淨值) ÷ 淨值</div>
              <ul>
                <li><b>溢價(正值)</b>：市價高於淨值，買進等於用比實際價值更貴的價格買。熱門 ETF 搶購時容易出現。</li>
                <li><b>折價(負值)</b>：市價低於淨值，賣出等於用比實際價值更便宜的價格賣。市場恐慌或流動性差時容易出現。</li>
                <li><b>為什麼大型 ETF 的折溢價通常很小</b>：參與券商可以用一籃子成分股向投信換 ETF(實物申購)，或反過來把 ETF 換回成分股(實物買回)，市價偏離淨值時就有套利空間，價格會被拉回淨值附近。</li>
              </ul>
              <p>盤中看的是「預估淨值」，由投信依成分股即時報價推算。折溢價過大時，日後價格可能向淨值靠攏，追高溢價的 ETF 要特別留意這個風險。</p>
              <p>自營商怎麼把價格拉回淨值、哪些 ETF 與哪些時候容易買貴，見 <a href="etf/pack/premium">ETF折溢價</a>。</p>
            </div>
          </div>
          ${part(3)}
          <div class="panel doc">
            <h3>配息與總報酬</h3>
            <p>ETF 配息時，<b>淨值會同時扣掉配出去的金額</b>(除息)，所以配息本身不是額外賺到的錢，而是把基金裡的錢拿一部分給你。真正的報酬要看<b>總報酬</b>(股價漲跌 + 配息)：</p>
            <div class="formula">總報酬 ＝ 價格報酬 ＋ 配息報酬　　(配息再投入時，用「還原股價」計算)</div>
            <ul>
              <li><b>填息</b>：除息後股價漲回除息前的價格。沒有填息時，拿到的配息被股價下跌抵銷。</li>
              <li>配息在台灣可能要繳二代健保補充保費與所得稅；長期累積資產時，把配息再投入才能發揮複利。</li>
              <li>比較 ETF 績效時，一定要用總報酬比較，只看股價會低估高股息 ETF，只看殖利率則會忽略股價下跌。</li>
            </ul>
          </div>
          <div class="panel doc">
            <h3>配息來源的組成(54C 是什麼)</h3>
            <p>ETF 每次配息，投信會公告這筆錢來自哪裡，常見的組成如下。年初收到的扣繳憑單或股利憑單上，也會依「所得類別代號」分開列出，報稅時照著填：</p>
            <div class="tablewrap"><table class="stattable pk-track pk-src">
              <thead><tr><th>來源</th><th>代號</th><th>錢從哪來</th><th>稅與二代健保(個人)</th></tr></thead>
              <tbody>
                <tr><td>股利所得</td><td data-label="代號">54C</td><td data-label="錢從哪來">國內成分股配給 ETF 的現金股利，再轉配給你。台股股票型 ETF 的配息通常以這項為主</td><td data-label="稅與二代健保(個人)">併入綜合所得稅，可選「併入綜所稅、股利的 8.5% 抵減稅額(每戶上限 8 萬元)」或「28% 單一稅率分開計稅」；單次 54C 金額達 2 萬元，扣 2.11% 二代健保補充保費</td></tr>
                <tr><td>利息所得</td><td data-label="代號">—</td><td data-label="錢從哪來">國內債券、存款的利息</td><td data-label="稅與二代健保(個人)">併入綜合所得稅，可用儲蓄投資特別扣除額(每戶 27 萬元，和存款利息合計)；單次達 2 萬元扣二代健保</td></tr>
                <tr><td>海外所得</td><td data-label="代號">—</td><td data-label="錢從哪來">國外成分 ETF(例如美股、美債 ETF)收到的國外股利、債息</td><td data-label="稅與二代健保(個人)">不計入綜合所得稅，改算最低稅負制：個人一年海外所得未達 100 萬元不必計入；不扣二代健保</td></tr>
                <tr><td>收益平準金</td><td data-label="代號">76</td><td data-label="錢從哪來">投資人申購 ETF 時一起付進來的「已累積收益」(見下一段)</td><td data-label="稅與二代健保(個人)">屬財產交易所得，證券交易所得目前停徵，不課所得稅、不扣二代健保</td></tr>
                <tr><td>已實現資本利得</td><td data-label="代號">76</td><td data-label="錢從哪來">基金賣出持股賺到的價差</td><td data-label="稅與二代健保(個人)">同上，目前不課所得稅、不扣二代健保</td></tr>
                <tr><td>其他所得</td><td data-label="代號">—</td><td data-label="錢從哪來">上面幾項以外的收入，例如把持股借出去收的借券收入。占比通常很小，少數幾次會到一、兩成以上</td><td data-label="稅與二代健保(個人)">依投信開立的憑單上列的所得類別申報，各檔做法不同，以投信的收益分配公告為準</td></tr>
              </tbody>
            </table></div>
            <ul>
              <li><b>不課稅不等於多賺</b>：平準金、資本利得的配息雖然免稅，但和其他配息一樣會從淨值扣掉；尤其平準金本質上是投資人付進來的本金，不是基金這段期間賺到的收益。</li>
              <li><b>看組成判斷配息撐不撐得住</b>：54C、利息這類「真的收到的收益」占比高，配息比較有基礎；平準金、資本利得占比高，代表配息有一部分是靠新資金或賣股價差撐起來，未來配息可能變動較大。</li>
              <li>配息組成可以在投信官網的「收益分配公告」查到，每次都不一樣，看單次不準，最好看一整年的比例。</li>
            </ul>
          </div>
          <div class="panel doc">
            <h3>收益平準金制度</h3>
            <p>收益平準金是為了<b>公平分配收益</b>而設計的。ETF 在兩次配息之間會陸續收到股利、利息，這些「還沒配出去的收益」已經算在淨值裡。如果有人在配息前申購新單位，就會和舊的投資人一起分這筆收益，舊投資人每單位能分到的錢就被稀釋了。</p>
            <div class="formula">申購價款 ＝ 本金 ＋ 每單位已累積的可分配收益 × 申購單位數　→　後者提列到「收益平準金」</div>
            <ul>
              <li><b>怎麼運作</b>：投資人申購時，投信把申購價款裡「每單位已累積的可分配收益」那一部分，另外記到收益平準金帳戶；有人贖回時，反向從帳戶扣回。這樣不論規模怎麼變，每單位可分配的收益都維持不變。</li>
              <li><b>舉例</b>：某 ETF 這一期每單位已累積 0.5 元可分配收益，有人申購 100 萬單位，其中 50 萬元會記入收益平準金；配息時，這 50 萬元可以和股利一起配出去。</li>
              <li><b>為什麼要注意</b>：規模快速成長的 ETF(例如熱門高股息 ETF)平準金會很多，即使成分股配的股利不夠，也能靠平準金維持高配息。但平準金就是新投資人付進來的錢，配出去之後淨值同步下降，等於<b>把本金還給投資人</b>；一旦資金停止流入，就沒有平準金可以補，配息可能明顯下降。</li>
              <li><b>不是每檔 ETF 都有</b>：只有信託契約訂有收益平準金機制的配息型 ETF 才會提列；不配息的 ETF 沒有這個問題。</li>
              <li><b>怎麼看</b>：投信公告配息時會列出平準金的比例。判斷一檔 ETF 的配息能力，要看扣掉平準金之後的配息，以及長期的總報酬，而不是只看殖利率。</li>
            </ul>
          </div>
        </div>`;
    },
  };
})();
