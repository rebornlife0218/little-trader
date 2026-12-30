# 架構與維護指南

給維護者看的細節。網站簡介見根目錄 [README.md](../README.md)，統計學教材的編輯方式見 [CONTENT.md](CONTENT.md)。

## 目錄

```
web/                                網站(部署時整個資料夾就是網站根目錄)
  index.html                        外框，在此依序載入框架與所有模組 <script defer>(平行下載、依序執行)；目前沒有會員區塊(要再設時，會員區塊的程式登入後才由 app.js 載入)。
                                    <base href="/"> 是網站根目錄(所有網址都寫相對路徑)；標題、說明、分享預覽(og:)是部署時產生各頁 HTML 的範本
  assets/
    js/app.js                       框架：側欄區塊 SECTIONS、頁面註冊、路由(一般網址，見「網址」)、麵包屑、分頁元件 LT.tabs、目錄頁 LT.catalog、資料載入、會員區塊的鎖與登入畫面
    js/auth.js                      Google 登入(不用 Firebase SDK)：Google OAuth → Firebase REST → api/session 發 cookie；api/me 取得身分
    js/firebase-config.js           Firebase 與 Google 登入的設定(apiKey、projectId、clientId，都是公開資訊)
    js/chart.js                     共用 SVG 圖表 LTChart.line / LTChart.bars(跟隨主題與寬度、滑鼠提示)
    css/components.css、layout.css  色彩變數(暗色/淺色)與元件樣式、版型(側欄是白板手繪風，配色與手畫框線同首頁的 .home-wb；手畫框線的濾鏡 #wbRoughSide 在 index.html 的側欄裡)
    vendor/                         第三方套件(放在本站以符合 CSP)：marked(Markdown)、KaTeX(公式)
    img/logo.svg                    吉祥物「小K」；img/og.png 是分享到 LINE、FB 時的預覽圖(1200×630)；img/fcn-flow.svg 是近期話題 FCN 上半部的手繪流程圖(研究的 圖/流程.svg)；img/us23h-hours.svg 是近期話題「美股 23 小時交易」的時段對照圖(scripts/figs/us23h-hours.py 產生，寫文章時參考的報導在 scripts/figs/us23h-參考資料.md)
  modules/
    home/home.js                    首頁(白板手繪風)：網站介紹、右上角近期話題與縮小的今天大盤、近期更新、各區塊入口、研究重點
    indices/core.js … render.js     指數：大盤漲跌分析、K棒型態分析，拆成 7 個檔、共用全域變數(順序不能換，見 index.html)：
                                    core(常數、state、均線、多空定義、大盤漲跌分析參數區在手機版的收合)、patterns(K棒型態偵測)、events(急跌反彈偵測、資料載入)、
                                    kchart(K 線圖，標出畫面中的最高、最低點)、myth(常見迷思)、cycle(週期性分析)、twus(台美股關係；颱風假日期手動維護在 TW_TYPHOON)、render(畫面與註冊)
                                    大盤漲跌分析是目錄頁(LT.catalog 卡片，同 ETF大禮包)：跌深反彈、常見迷思、週期性分析、台美股關係、國安基金進場與限空令、大跌反彈和融資的關係各一張卡片，網址 index/crash/<子主題>(crash、myth、cycle、twus、nsf、margin)；K棒型態分析是一般頁面
                                    大盤漲跌分析、K棒型態分析只用 1990 年以後的資料(core 的 INDEX_START)；資料檔本身保留最早的歷史，給統計學、ETF 研究用
                                    K線圖預設範圍(core 的 DEFAULT_VIEW_DAYS)：大盤漲跌分析近一年(250 個交易日，同「1年」按鈕)，K棒型態分析全部；兩頁之間切換時回到該頁的預設
    indices/nsf.js                  指數：大盤漲跌分析 › 國安基金進場與限空令(研究報告，上半部公開、完整報告要登入；資料集 index_research 的 nsf.json；和上面 7 個檔不共用變數)
    indices/margin.js               指數：大盤漲跌分析 › 大跌反彈和融資的關係(研究報告，上半部公開、完整報告要登入；資料集 index_research 的 margin.json)
    etf/lib.js                      ETF 共用(window.LTETF)：格式化、報酬統計、滾動期間比較、配息課稅試算、載入常存 ETF 資料(etf_compare)
    etf/pack.js                     ETF：ETF大禮包(目錄頁：ETF介紹、ETF折溢價、怎麼存ETF、即將發行ETF 四個子主題，網址 etf/pack/<子主題>；舊網址 etf/intro、etf/save、etf/upcoming 轉過來，更早的 etf/pack/<研究> 轉到 ETF研究)
    etf/intro.js                    ETF：ETF大禮包 › ETF介紹(頁首目錄＋四大類，每類有白板手繪風的小插圖：一、認識 ETF：是什麼、種類；二、怎麼運作：被動與主動的差別、追蹤指數；三、買賣與持有成本：內扣費用組成、折溢價(連到 ETF折溢價)；四、配息：配息與總報酬、配息來源 54C 等、收益平準金)
    etf/premium.js                  ETF：ETF大禮包 › ETF折溢價(研究報告：上半部公開，是先講結論、白話說明、各類 ETF 偏離淨值的圖與手繪套利流程圖 assets/img/etf-premium-arbitrage.png；完整報告要登入，圖依 JSON 重畫；資料集 etf_premium)
    etf/save.js                     ETF：ETF大禮包 › 怎麼存ETF(常存 ETF 比較、配息課稅試算、0050 vs 勞退基金)
    etf/research.js                 ETF：ETF研究(目錄頁：投資方式、主動式 ETF、ETF換股分組的研究卡片；ETF換股整組完整公開、不用登入(RCATS 的 open: true，項目的 report 是 false)，報告讀 content/etf/<研究>.md，換股金額圖依報告表格的前 10 名重畫；A 系列 ETF 跟單用資料集 etf_research，績效統計共用 tw-strategy.js 的 LTTW)
    etf/etf.js                      ETF：ETF大禮包 › 即將發行ETF
    stock/retire.js                 存股退休計算機(側欄最上面的獨立區塊 retire，頁面 retire/calc「退休試算」；舊網址 etf/retire 自動轉過去；白板手繪風，LTRetire)：輸入 ETF 或個股的持股與定期定額、配息再投入、跌深加碼；一、領息時程(最近一年實際＋未來一年預估，拆配息來源、算二代健保與所得稅)，二、退休規劃(年齡、花費、預期總報酬、通膨)，三、其他規劃(報稅方式建議：股利合併／分開 × 夫妻薪資合併／分開，勞保勞退一次領或月領，大筆支出的頭期與月付資金來源)，四、依預期報酬逐月推估資產與每年現金流量(大額支出標線、每年都有的支出塗淡色底、資產第一次達到投入本金 2 倍標記；資產圖預設對數刻度)；輸入有範圍檢查(負數、亂碼、超出範圍跳提示並自動修正)，持股、大筆支出、受扶養親屬各最多 10 筆
    stock/disposition.js            股票 · 台股 · 策略 › 處置股(台股策略目錄頁的「處置股」分組，項目定義在 window.LTDisp，網址 stock/tw-strategy/disp-intro、disp-kbar、disp；舊網址 stock/disposition/<intro|kbar|strategy> 由隱藏頁面轉址)：處置股介紹 = 處置條件與處置措施、新制說明、處置期間表現，資料集 disposition；處置期間的 K 棒 = 處置前後五個時點收紅 K / 黑 K 的比例，資料集 tw_research 的 disp_kbar.json，畫面在 LTTWR.dispKbar；處置股策略 = 回測與報告，資料集 tw_research 的 disp.json，畫面在 tw-research.js 的 LTTWR.disp)
    stock/tw.js                     股票 · 台股：舊網址 stock/daytrade-overnight 轉到台股策略(隔日沖已改成策略目錄頁的「隔日沖」分組，建置中)
    stock/tw-strategy.js            股票 · 台股：策略回測(目錄頁：做多、做空、處置股(disposition.js 的 LTDisp)、隔日沖(建置中)分組；做多：低波動選股、融資都沒退，算我輸嗎(需要密碼)；做空：大盤跌個股逆勢漲就是欠踹；一律和 0050 比較；資料集 tw_strategy)；績效統計與圖表函式以 window.LTTW 共用給 tw-research.js
    stock/tw-research.js            股票 · 台股：其他研究(目錄頁：營收、跳空、因子、事件、機器學習分組的研究卡片；同一系列同一個顏色；回測結果＋報告 Markdown；資料集 tw_research，跳空與隔夜報酬用資料集 tw_gap，大跌後抄底選股用資料集 tw_dip；MSCI 指數調整用資料集 tw_msci；它的近期明細第一列是加權指數同一次訊號、同樣進出場的漲跌(indices/TAIEX.json，不含成本與股息，持有中算到 live_asof))
    stock/us-strategy.js            股票 · 美股：策略(目錄頁)；S&P500 季度換股策略回測(單一策略頁裡選總覽或單一策略；資料集 sp500)
    stock/query.js                  股票 · 台股：股票查詢(不列在側欄，從 LOGO 下方的搜尋框或代號連結進入；K 線圖、法人、融資券、借券、月營收與除權息等事件；加權指數 TSE 另有台指期價差與法人期貨多空未平倉；api/prices，資料在 Cloudflare D1)
    other/calendar.js               其他 › 財經行事曆(other/calendar；舊網址 stock/earnings 由隱藏頁面轉址)：上週、本週、下週的美股財報(預設市值 ≥ 1000 億美元)，每天上方加上事件，三種顏色(沿用區塊主題色)：重要經濟數據與 FOMC(藍，資料集 earnings 的 events)、歐洲央行與日本央行利率會議(紫，同 events)、川習會等重大事件(橘，手動維護在程式裡的 BIG，美東日期與時間)；台灣只有景氣燈號與出口(藍)；時間都換成台灣時間，上方按鈕可以隱藏某一種事件
    admin/admin.js                  後台(other/admin，只給管理員，不列在側欄)：最受歡迎的主題、登入用戶分析、分享紀錄、誰在查資料、熱門股票、API 用量與效能
    option/lib.js                   選擇權共用：Black-Scholes、Greeks、策略定義 STRATEGIES、資料載入、結算日曆
    option/calculator.js            Black-Scholes 計算器元件(在市場概況的分頁裡顯示)
    option/market.js                選擇權市場概況(市場指標、T 字報價與未平倉、Black-Scholes 計算器三個分頁)
    option/strategy.js              策略損益圖
    stats/basic.js                  初級統計學(章節設定、互動模擬、台股實例；內容在 content/)
    stats/stats.js                  計量(建置中)
    other/other.js                  好用推薦(依 CATS 分類：新聞與行事曆、研究與分析、工具與追蹤)
    other/topics.js                 近期話題(目錄頁 LT.catalog，網址 other/topics/<話題>；要在 other.js 後面載入；跟上時事的金融知識，依發布時間排序、新的在前，TOPICS 的 date 是上架日期)：近期話題全部完整公開、不用登入(研究報告也是：資料集 topics、topics_static 不列進 memberDatasets，用 LT.loadJSON 載入完整資料，上半部是重點、下半部是研究報告，不放 LT.reportLock()，目錄項目不設 report)；國安基金第 10 次護盤買了什麼(nsf10，研究報告；資料集 topics 的 nsf10.json)；2026/11 台股暴跌，到底誰在賣？(whosold，研究報告，上半部是三週各買賣方的推估實際買賣超；資料集 topics_static 的 whosold.json，報告裡的圖依 JSON 重畫)；銀行熱賣的 FCN 是什麼？高配息背後的風險(fcn，研究報告，上半部是 FCN 白話介紹與手繪流程圖 assets/img/fcn-flow.svg；資料集 topics_static 的 fcn.json，報告裡的圖依 JSON 重畫)；台股、美股的聖誕行情(xmas)、美股四巫日表現怎樣？(witching)、台股、美股的元月效應(january)、1 月最強的族群，之後還會強嗎？(jansector)(研究報告，上半部是先講結論、第一張圖與解說；資料集 topics_static 的 xmas.json、witching.json、january.json、jansector.json，報告裡的圖依 JSON 重畫；聖誕行情另有白板手繪風圖示，是 topics.js 的 XMAS_ICONS(依章節標題開頭對應)與 xmasBoard(先講結論下方的示意)，樣式在 components.css 的 .sketch)；美股 23 小時交易，對我們有什麼影響？(us23h，白話文章 article: true，不是研究報告，整篇公開、不用登入：文章是公開的 web/content/topics/us23h.md，網頁 fetch 直接讀；開頭的 > **一分鐘看懂** 放到頁面最上方；時段對照圖 assets/img/us23h-hours.svg)
  content/stats/basic/              統計學各章 Markdown、圖片、產生圖片的 R 程式
  content/topics/                   近期話題的白話文章 Markdown(公開，網頁 fetch 直接讀；例如 us23h.md)
  content/etf/                      ETF研究 › ETF換股的完整報告 Markdown(公開；檔名 = 研究代碼，例如 rebalance_202612.md；新的一期加一個檔，並在 etf/research.js 的 RCATS 加一筆)
  data/                             本機執行 pipeline 的輸出(不進版控；正式資料在 data 分支)

pipeline/                           資料抓取，一個資料集一個資料夾，資料夾名稱 = 資料集名稱
  common.py                         共用：輸出資料夾、write_json、write_meta、load_published(讀回上次發佈的檔案做增量更新)
  publish_data.sh                   把 web/data/<資料集>/ 發佈到 data 分支(只替換該資料夾)
  requirements.txt
  indices/update.py、twse.py        全球指數與台灣加權(Seeking_Alpha 的 CM/國際指數，要 secret SEEKING_ALPHA_DEPLOY_KEY(Seeking_Alpha 的唯讀 Deploy key)，各從最早的資料開始)；台灣加權的成交值、加權報酬指數用證交所
  etf_upcoming/update.py            即將發行 ETF(MoneyDJ)
  options/update.py                 臺指選擇權(期交所)：IV、Put/Call 比、T 字報價；並呼叫 futures.py
  options/futures.py                台指期(期交所)：近月走勢、三大法人淨未平倉與多方、空方未平倉口數(欄位有新增時自動整段回補)、期限結構
  earnings/update.py                財經行事曆(Nasdaq)：上週、本週、下週的美股財報，以及 ECON 列出的經濟數據與 FOMC、歐洲央行、日本央行會議(Economic Calendar 的 date 參數回傳前一天的事件，所以查 D+1；日本央行利率決策的時間是暫定值，改成未定)；台灣只有景氣燈號與出口：公布時間取自主計總處國家統計發布時間表(國發會、財政部，台灣 16:00)，數值取自國發會「景氣指標及燈號」開放資料與財政部進出口貿易值，抓不到只印警告
  etf_premium/update.py             ETF大禮包「ETF折溢價」的資料：本機 PostgreSQL 的 cm.tw_etf_nav(淨值與收盤折溢價)、cm.intl_daily(加權指數、S&P 500)與證交所除權除息計算結果表(同 etf_compare)，重算報告的 5 張圖；分類用代號尾碼與「淨值漲跌和加權指數的相關係數 ≥ 0.71 = 國內」，名稱用 price_query 累積的 ~/.cache/little-trader/etf_names.json；報告 reports/premium.md 是 QuantData/ETF大禮包/ETF折溢價.md 的網頁版(內文數字手寫，重算後要同步改)；不在排程，手動 python pipeline/run_local.py etf_premium
  stock_retire/update.py            存股退休計算機的資料：本機 PostgreSQL 的 cm.tw_daily(收盤價)、cm.tw_etf_dividend(ETF 配息與配息來源，所有 ETF 都用這張)、cm.tw_dividend_policy(個股股利政策，只用在個股)、cm.tw_company_info(個股名稱)與加權報酬指數(indices/TAIEX_TR.json)；ETF 是近兩週有淨值的全部 ETF(全期間)，個股是近兩週有成交的 4 碼上市櫃股票(2014 年起；日期壓縮成 d0 ＋ dd，前端還原)。個股股利用 cm.tw_dividend_policy(Seeking_Alpha 的 CM_股利政策，cm_sync 同步)：現金股利照實際除息日、領息日(含已公告未除息)，盈餘配息當股利所得、公積配息當免稅；配股另存 `sd`(除權日、每股配幾股 = 股票股利元 ÷ 面額 10)，前端在除權日增加股數；同一檔同一天兩筆的留年季較新者；表是空的就報錯，不會改用舊算法。股價單日變成 1/n 或 n 倍(n = 2～30)視為分割，之前的股價與每股配息都除以 n。輸出 list.json、stock/<代號>.json(ETF 與個股約 2,400 檔、約 55 MB)、taiex.json；每天本機排程(run_local.py)，約 3 分鐘
  etf_compare/update.py             常存 ETF 比較、0050 vs 勞退基金(勞動基金運用局；台股 ETF 股價用本機 PostgreSQL，2016 年以前 Yahoo Finance)
  disposition/update.py             台股處置股(處置名單與股價：本機 PostgreSQL；加權指數用 indices 資料集、櫃買指數用櫃買中心；只在本機執行)
  tw_strategy/update.py             台股低波動策略回測(本機 PostgreSQL 的台股日資料；只在本機執行)，最後呼叫 events.py
  tw_strategy/events.py             台股事件型策略的共用引擎(每天選股、隔天開盤進場、持有幾天出場；漲跌停進不了場或出不了場；本金 100 萬的整數股資金模擬與交易成本，低波動也共用)：融資都沒退(做多)、大盤跌個股逆勢漲(做空)，每個策略一個 JSON
  tw_strategy/private_strategies.py 不公開的策略(條件、網頁說明、密碼；不進版控，只在本機，要自己備份)：輸出時整份加密，網頁輸入密碼後解密
  run_local.py                      本機資料集(tw_strategy、disposition、tw_research 的處置股策略、etf_compare)：等 cm 同步 → 更新 → 發佈到 data 分支 → 觸發一次部署；失敗時跳 Windows 通知
  tw_research/update.py             台股其他研究：用本機 PostgreSQL(日資料、月營收、公告股本)計算各研究的淨值、交易統計與報告(報告範本 tw_research/reports/<研究>.md，依 CLAUDE.md「研究報告」的結構，數字由程式填入；進出場、成本與資金模擬共用 tw_strategy/events.py；只在本機手動執行)
  etf_research/update.py            「ETF研究」的資料檔：把本機研究資料夾(A 系列 ETF 跟單，預設 ~/Desktop/ETF_PANEL/CLAUDE/A系列ETF跟單，環境變數 ETF_FOLLOW_DIR 可改)輸出的淨值、交易統計、統計表與報告轉成 JSON；網頁版報告依「研究報告」結構重新編排，存在 etf_research/reports/etf_follow.md(有這份就用這份，研究數字改變時要同步更新)；研究結果不每日更新，只在本機手動執行
  tw_gap/update.py                  台股其他研究「跳空與隔夜報酬」的資料檔：把本機研究資料夾(預設 ~/Desktop/ETF_PANEL/CLAUDE/其他策略/跳空隔夜報酬，環境變數 GAP_DIR 可改)輸出的統計表轉成 JSON；網頁版報告範本 tw_gap/reports/gap.md(依「研究報告」結構，表格由程式填入，內文數字手寫，研究數字改變時要同步更新)；不是回測，沒有淨值；只在本機手動執行
  tw_dip/update.py                  台股其他研究「大跌後抄底選股」的資料檔：把本機研究資料夾(預設 ~/Desktop/ETF_PANEL/CLAUDE/其他策略/大跌反彈訊號/抄底選股，環境變數 DIP_DIR 可改)的資金回測(研究資料夾的 程式/回測.py，出場、成本與資金分配用 tw_strategy/events.py 的 simulate，規則同 CLAUDE.md；進場是使用者指定的例外：隔天開盤一律買得到、開盤跌停不買)與十分位統計表轉成 JSON；網頁版報告 tw_dip/reports/dip.md 是研究資料夾 README 的網頁版(圖片寫成 dip/檔名.png，由網頁重畫；內文數字手寫，研究數字改變時要同步更新)；研究只在本機手動執行。`update.py live`(排程的 tw_dip:live)每天讀 data 分支上的 dip.json，從 cm.tw_daily 取最新一次訊號選出的股票與持有中交易的股價，算進場、出場與持有中的報酬(單筆、扣成本、不含加減碼)寫進各版本的 `live`，研究的淨值與統計不動；研究更新到最新一次訊號之後時，那次買進的股票還在持有，每筆統計與「每次大跌和 0050 比」(`sig`)都不列，改由 live 算出 `sig_live`(同 sig 的欄位＋是否全部出場，個股用 live 的單筆報酬、0050 用同樣進出場算到最新收盤)接在表格最後一列、標「持有中」；live 另外從 cm.tw_daily 的 0050 算「0050 同期大跌抄底」淨值 `b0050dip`(每次訊號隔天開盤買 0050、持有主策略的天數、其他時間持有現金，持有期間重疊時接著持有；成本同 events.py，和研究的 0050 比較一致)，網頁的報酬圖與績效卡片(上半部與完整報告；卡片的比較寫「同期抄底 0050」)拿它和主策略比(沒有這個欄位時退回 0050 買進持有；完整報告的總結句與每年報酬表也和它比，圖另畫 0050 買進持有)。網頁只放主策略(跌幅＋基本面＋投信＋融資｜持有 60 日)，不放其他版本的選單與比較表(報告裡的圖仍畫各版本)
  tw_msci/update.py                 台股其他研究「MSCI 指數調整」的資料檔：把本機研究資料夾(預設 ~/Desktop/ETF_PANEL/CLAUDE/其他策略/MSCI調整，環境變數 MSCI_DIR 可改)輸出的統計表(結果/*.csv：MSCI 台灣指數歷次納入、剔除的股票在宣布前 1 日、宣布後 1／5／10 日、生效日當天、生效後 1／5／10 日的超額(個股 − 0050)、成交量倍數、分期間、累積路徑)轉成 JSON；網頁版報告 tw_msci/reports/msci.md 由 update.py 從研究資料夾的 README 轉出並存回 repo(改成研究報告的一～五結構，去掉檔案、資料來源；圖片寫成 msci/檔名.png，由網頁重畫)，沒有研究資料夾的電腦就用 repo 裡存的這份；不是回測，沒有淨值；只在本機手動執行
  index_research/update.py          大盤漲跌分析的研究報告：國安基金進場與限空令(nsf.json；加權指數讀 data 分支的 indices/TAIEX.json，歷次進場日期與類型寫在 EVENTS、限空令生效日寫在 SHORTS；報告範本 index_research/reports/國安基金進場與限空令.md，表格由程式填入、內文數字與限空令措施手寫，國安基金再進場、金管會再發布限空令或數字改變時要同步更新)；大跌反彈和融資的關係(margin.json；報告範本 index_research/reports/大跌反彈和融資的關係.md 全部手寫，圖的資料讀本機研究資料夾，預設 ~/Desktop/ETF_PANEL/CLAUDE/其他策略/大跌反彈訊號/市值融資，環境變數 MARGIN_DIR 可改；GitHub Actions 讀不到時圖的資料沿用上一次發佈的檔，報告文字仍用 repo 裡最新的 大跌反彈和融資的關係.md)；不是回測，只在本機手動執行
  topics/update.py                  其他 › 近期話題的研究報告：國安基金第 10 次護盤買了什麼(nsf10.json)：把本機研究資料夾(預設 ~/Desktop/ETF_PANEL/CLAUDE/其他策略/國安基金第10次護盤，環境變數 NSF10_DIR 可改；研究的程式在 CM 伺服器直接撈八大行庫分點的每週累計前 10 大、區間累計前 20 大、每日合計)輸出的每日淨買與決議後累計前 10 大轉成 JSON；網頁版報告由研究資料夾的 README 轉成(圖片寫成 nsf10/檔名.png，由網頁重畫；README 由研究的 程式/報告.py 依最新資料填 報告模板.md 產生，數字、表格與判斷句都跟著資料變，改文字要改模板)；topics/reports/nsf10.md 是網頁版的存檔，研究資料夾不在時才用；研究資料夾不在時圖表資料沿用上一次發佈的檔；不是回測；2026 年底前每天更新(`topics:daily`：先依序重跑研究資料夾的 程式/抓資料.py(只算到分點資料完整的最後一天)、程式/分析.py、程式/報告.py 再轉檔；研究資料夾不在這台電腦或過了 `DAILY_UNTIL` 就略過)，報告文字跟著更新
  topics_static/update.py           其他 › 近期話題中不每天更新的研究報告：2026/11 台股暴跌，到底誰在賣？(whosold.json)、台股、美股的聖誕行情(xmas.json)、美股四巫日表現怎樣？(witching.json)、台股、美股的元月效應(january.json)、1 月最強的族群，之後還會強嗎？(jansector.json；研究在本機 pipeline/其他策略/聖誕行情、四巫日、元月效應、元月最強族群(不進版控)，程式/網頁.py 產生 reports/<話題>.json 與 .md)、銀行熱賣的 FCN 是什麼？高配息背後的風險(fcn.json；研究在本機 其他策略/銀行FCN，程式/分析.py 輸出的 網頁.json 就是 reports/fcn.json，README 去掉「FCN 是什麼」與流程圖、圖片改成 fcn/檔名.png 就是 reports/fcn.md)：把 repo 裡已算好的 topics_static/reports/<話題>.json(圖表資料)與 <話題>.md(網頁版報告，圖片寫成 <報告>/檔名.png，由網頁重畫)合成一個 JSON，不重新計算；網頁版報告不能出現資料來源；和 topics 分開成兩個資料集，因為發佈是整個資料夾替換，topics 由研究資料夾所在的電腦每天發佈，放在一起會被蓋掉；手動更新(`python pipeline/run_local.py topics_static`)
  sp500/update.py                   S&P500 季度換股回測：歷史成分股(fja05680/sp500)、Yahoo Finance、Tiingo(已下市公司)
  price_query/sync.py               股票查詢的資料：cm schema → Cloudflare D1(本機執行，只上傳有變動的部分)

functions/                          Cloudflare Pages Functions(後端，只在 Cloudflare 主站運作)
  _lib/access.json                  權限設定(唯一的設定處)：會員限定的區塊、頁面程式(目前都沒有)、研究與策略的資料集(完整報告要登入)，以及後台程式
  _lib/auth.ts                      Firebase ID token 驗證、會員 session cookie、訪客 id
  _lib/types.ts                     環境變數、股票查詢的期間與每日額度 POLICY
  _lib/security.ts                  API 的資安防護：來源檢查(CORS)、安全標頭、每分鐘次數限制
  api/                              me(目前身分)、session(登入)、logout、track(頁面瀏覽紀錄)、share(分享連結)、symbols、prices(股票查詢)、admin/stats(後台)；_middleware.ts 辨識身分並寫查詢日誌
  data/_middleware.ts               研究與策略的完整資料只給會員(meta.json 與精簡版 brief/ 公開)
  modules/_middleware.ts            會員限定的頁面程式只給會員、後台程式只給管理員
migrations/                         D1 資料表(users、guest_links、query_logs、page_views、share_links、share_views、usage_daily、rate_minute、symbols、price_chunks、meta)
scripts/build-site.mjs              部署前產生研究與策略的精簡版(scripts/briefs.mjs)、_routes.json(只有需要檢查的路徑經過 functions)、各頁面的 HTML(標題與分享預覽)、sitemap.xml、GitHub Pages 的公開版
scripts/briefs.mjs                  研究與策略的公開精簡版：每個需要登入的資料集，頁面上半部用到的欄位(白名單)與先講結論
scripts/site-map.mjs                在 Node 裡載入頁面程式，列出所有頁面與網址(build-site.mjs 與自動測試共用)
scripts/check-freshness.mjs         本機排程的資料多久沒更新(check-local.yml 呼叫)
scripts/check-cm.py                 上傳到 Seeking_Alpha 的每日資料多久沒更新(check-local.yml 呼叫)
scripts/md-figs.py                  研究報告 md 預覽用的圖(本機執行)：把網頁畫好的圖截成 PNG，放在 pipeline/*/reports/<報告>/(不進版控)
scripts/share/                      研究的 IG 圖卡(本機執行)：make-share.mjs 產生 IG/<研究>/1～5.png；ig-card.mjs 是圖卡版面、ig-topics.mjs 是各研究的圖卡內容
tests/                              自動測試(npm test，node:test)：site(頁面註冊、權限清單、defer、外部腳本、#/ 舊網址)、build(部署流程)、functions(來源檢查、會員權限)
wrangler.toml、package.json         Cloudflare 設定(D1 綁定、Firebase 專案 ID)與本機開發工具(wrangler、jose；esbuild 給自動測試打包 functions/)

.github/workflows/
  _dataset.yml                      共用流程：update.py → publish_data.sh → deploy
  data-<資料集>.yml                  各資料集的排程，只呼叫 _dataset.yml
  deploy.yml                        自動測試 → 組合 web/ 與 data 分支 → Cloudflare Pages(完整版＋functions/)＋ GitHub Pages(公開版)；測試沒過就不部署
  check-local.yml                   本機排程檢查：台北週二~六 14:00 檢查本機資料集、股票查詢與 Seeking_Alpha 每日資料(台股、美股、國際指數)的更新時間，停更就失敗(GitHub 寄信)
```

## 資料怎麼流動

1. `data-<資料集>.yml` 依排程觸發 `_dataset.yml`。
2. 執行 `pipeline/<資料集>/update.py`，輸出到 `web/data/<資料集>/`，一定包含 `meta.json`(更新時間、來源、排程、version)。
3. `publish_data.sh` 只替換 data 分支裡該資料集的資料夾。data 分支永遠只有一個 commit。
4. 呼叫 `deploy.yml`：`web/` ＋ data 分支 → `_site/` → 同時發佈到 Cloudflare Pages 與 GitHub Pages(見「部署」)。推送到 main 也會觸發部署(沿用 data 分支現有資料)。

網頁端用 `LT.loadJSON(資料集, 檔名)` 載入資料，網址帶 `meta.version`，資料沒更新前瀏覽器直接用快取。網頁不顯示資料來源與更新排程(統計學教材的參考資料、ETF介紹、怎麼存ETF、ETF研究的資料來源除外；頁尾固定寫「資料來源：臺灣證券交易所、證券櫃檯買賣中心、臺灣期貨交易所、公開資訊觀測站、臺灣集中保管結算所」，在 `index.html`)；`meta.json` 的來源、更新時間、排程只留在資料裡供維護參考。

## 部署

同一份 `_site/` 發佈到兩個地方：

| 網址 | 角色 | 部署方式 |
|---|---|---|
| https://little-trader.pages.dev/ (Cloudflare Pages，專案 `little-trader`) | 主要網址：完整版＋後端(登入、會員權限、股票查詢) | `deploy.yml` 的 `cloudflare-pages` 工作，在 repo 根目錄用 wrangler 直接上傳(Direct Upload)，一起上傳 `functions/` |
| https://rebornlife0218.github.io/little-trader/ | 備援，保留不刪：公開版(沒有後端、不能登入，研究與策略只有上半部，下半部顯示「到主站登入」) | `deploy.yml` 的 `github-pages` 工作，用 `scripts/build-site.mjs` 拿掉會員限定的程式與完整資料(保留精簡版) |

- 觸發點不變：推送到 main、資料集排程、`run_local.py`(`gh workflow run deploy.yml`)都會一次部署兩邊。只改網站內容的話，照舊 commit + push 即可，不用碰 Cloudflare。
- 部署前先跑自動測試(`deploy.yml` 的 `test` 工作，同本機的 `npm test`)，沒過就不部署；改程式後 push 前請先在本機跑 `npm test`。
- 不用 Cloudflare 的「連接 GitHub 自動建置」：網站是 main 的 `web/` 加上 data 分支組合而成，資料更新只推 data 分支，用 Git 連接會漏掉資料更新。
- Cloudflare 沒設定好(缺 secrets)時，`cloudflare-pages` 會顯示警告並略過，不影響 GitHub Pages。
- 網頁一律用相對路徑(GitHub Pages 在 `/little-trader/` 子路徑、Cloudflare 在根目錄，兩邊都能用)；新增檔案或連結時不要寫 `/` 開頭的絕對路徑。
- Cloudflare Pages 單一檔案上限 25 MB、總檔案數上限 20,000，資料檔要控制在這之內。

**第一次設定(只做一次)**

1. 登入 Cloudflare → My Profile → API Tokens → Create Token → 用「Edit Cloudflare Workers」範本，或自訂權限 Account › Cloudflare Pages › Edit。
2. Cloudflare 首頁右側(或任一網址列 `dash.cloudflare.com/<帳戶 ID>`)複製 Account ID。
3. GitHub repo → Settings → Secrets and variables → Actions：新增 secrets `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`。也可以用 `gh secret set CLOUDFLARE_API_TOKEN`(會提示貼上，不會留在指令紀錄)。
4. (選填)專案名稱預設 `little-trader`，要改就新增 variable `CLOUDFLARE_PROJECT`。
5. Actions → 部署網站 → Run workflow。第一次會自動建立 Cloudflare Pages 專案，完成後網址顯示在 Cloudflare 的 Workers & Pages。

目前已設定完成(2026-10-23)：token 名稱 `little-trader-pages`，權限 Account › Cloudflare Pages › Edit。

**日後維護**

- API token 到期或被撤銷：重新建立後更新 `CLOUDFLARE_API_TOKEN` 即可。
- 綁自己的網域：Cloudflare → Workers & Pages → 專案 → Custom domains。
- 回復舊版：Cloudflare 專案的 Deployments 可以對任一次部署 Rollback；GitHub Pages 則重跑舊 commit 的部署。
- 不想再部署 GitHub Pages：刪掉 `deploy.yml` 的 `github-pages` 工作，並到 repo Settings → Pages 停用。

## 會員與權限

| 身分 | 看得到 |
|---|---|
| 訪客 | 所有區塊；研究與策略只看得到上半部(精簡版：先講結論、策略說明、績效卡片、累積報酬圖；近期明細要登入)，下半部是「登入 Google 看完整報告」；股票查詢不限期間、每天 10 次；上鎖的策略(融資都沒退、處置股策略)要密碼 |
| 登入 Google(程式裡稱 member) | 全部，含研究與策略的完整報告；設有密碼的策略仍要另外輸入密碼(JSON 整份加密，不受登入影響) |
| 管理員(`users.role = 'admin'`) | 另外有後台 `other/admin`；後台統計(含分享紀錄)不計入管理員與測試帳號(`functions/_lib/exclude.ts`：管理員，以及列在裡面的 email；repo 公開，只放 email 小寫的 SHA-256)，連同這些帳號登入前在同一個瀏覽器用訪客身分的紀錄(登入的人開網頁時把瀏覽器的訪客代號記到 `guest_links`)；這些帳號點開分享連結也不算點開次數 |

**怎麼運作**

- 登入(`assets/js/auth.js`)：轉到 Google 登入頁 → 回來時用 Firebase REST API(`accounts:signInWithIdp`)換成 Firebase ID token → `POST api/session`，後端驗證 token(`jose`，Google 公開金鑰)後發 `lt_sess` cookie(HttpOnly、HMAC 簽章、30 天)。不用 Firebase SDK，因為它會從 Google 載入外部腳本，違反 CSP 只允許同源的規則；CSP 只為登入多開 `connect-src https://identitytoolkit.googleapis.com`。
- 開網頁時 `app.js` 先呼叫 `api/me` 知道是不是登入的人(目前沒有會員區塊，`memberSections`、`memberScripts` 是空的；要再設時，會員才拿到會員區塊的程式清單並載入，訪客在側欄與首頁看到「登入 Google 看更多」)。網頁上不用「會員」這個詞。第一次來訪會跳出「用 Google 登入 / 以訪客身分繼續瀏覽」(選訪客會記在 localStorage `lt.guest`，不再詢問；這個標記只控制畫面)。
- 真正的權限在後端：`functions/data/_middleware.ts`、`functions/modules/_middleware.ts` 擋訪客下載會員限定的資料與程式(回 401)，畫面上的鎖只是提示。
- **研究與策略的完整報告**：`memberDatasets`(etf_research、sp500、tw_strategy、tw_research、tw_gap、tw_dip、tw_msci、index_research、etf_premium)的檔案要登入(其他 › 近期話題全部公開，資料集 topics、topics_static 不列進來；ETF研究 › ETF換股也全部公開，報告放 web/content/etf/，不放進 etf_research)；部署時 `scripts/build-site.mjs` 用 `scripts/briefs.mjs` 從每個檔拆出精簡版 `data/<資料集>/brief/<檔名>`，只放頁面上半部用到的欄位(白名單，新欄位預設不公開；研究報告只帶開頭的 `> **先講結論**`，存成 `hero`)，精簡版公開、不經過 functions(`_routes.json` 的 exclude)。
  - 頁面用 `LT.loadReport(資料集, 檔名)` 載入：登入的人拿完整版、訪客拿精簡版，回傳 `{ meta, data, full }`；`full = false` 時只畫上半部，下半部放 `LT.reportLock()`(登入提示)。近期明細也要登入：`LT.brief` 對訪客直接顯示登入提示(沒有 recent 的容器)，頁面在 `full` 時才填；精簡版也不放近期明細用的資料(持股、選股、交易的代號名稱與日期)。完整報告用到的調整欄(例如借券費、回測起點)在下半部，訪客用預設值算上半部。
  - 上鎖的策略：打開直接看得到精簡版(上半部)，完整報告的資料整份加密(PBKDF2-SHA256 + AES-GCM)放在 `full_enc`。下半部對訪客是登入提示；登入的人先看到「看完整報告」按鈕，按了才出現密碼欄(`LTTW.unlockLater`，tw-strategy.js；提示一律寫「6 位數密碼」，同一個分頁輸入過就直接解開)。目錄頁卡片與頁首不標示要密碼(項目設 `locked: true`)，不能分享(`functions/api/share.ts` 的 `PRIVATE`)，首頁研究重點不列。
    - 融資都沒退(`tw_strategy/margin.json`，events.py 的 `locked()`)：條件不公開，明文只有淨值、持有檔數與拿掉代號名稱日期的交易(績效卡片用)，策略說明寫「不公開」；近期明細也在加密資料裡，解開後整頁換成完整版。
    - 處置股策略(`tw_research/disp.json`，tw_research/update.py 的 `LOCKED`，密碼在 `private_strategies.py` 的 `RESEARCH_PASSWORDS`)：精簡版與近期明細的欄位是明文、先講結論在 `hero`，解開後在下半部畫完整報告。
  - 直接寫在頁面裡的研究(ARKK、單筆 vs 定期定額)沒有需要保護的資料，用 `LT.isMember()` 判斷，訪客一樣只畫上半部(報告文字在公開的頁面程式裡，只是畫面上不顯示)。策略的完整報告大多是用上半部同一份資料(淨值、交易)算出來的，後端保護的是只有下半部用到的欄位(參數、敏感度、報告文字)。
  - 目錄頁(`LT.catalog`)設 `report: true`(整個目錄頁或個別項目)：訪客打開時，瀏覽紀錄記為 locked，後台顯示「訪客看到登入提示」的次數。
  - 新增研究或策略：資料集加到 `memberDatasets`，`scripts/briefs.mjs` 加這個檔的精簡版規則(上半部改用到新欄位時也要一起改)；`tests/site.test.mjs` 檢查需要登入的資料集都用 `LT.loadReport` 載入、都有精簡版規則。
- 權限清單只寫在 `functions/_lib/access.json`：後端檢查、部署時的 `_routes.json`、GitHub Pages 公開版、網頁要載入的程式都從這裡來。
  - **新增會員區塊的頁面**(目前沒有)：程式放在 `web/modules/<區塊>/`，路徑加到 `memberScripts`(依側欄順序，同一小組要連續)，**不要**寫進 `index.html`。
  - **新增要登入的資料集**：名稱加到 `memberDatasets`，並在 `scripts/briefs.mjs` 寫精簡版規則。
  - 要把整個區塊改成公開或會員限定：改 `memberSections`，並把該區塊的程式在 `index.html` 與 `memberScripts` 之間搬動。
- 頁面瀏覽紀錄：每次換頁網頁送一筆 `POST api/track`(區塊、頁面、是否登入、訪客是否看到登入提示 locked：打開研究、策略只看得到上半部，或以前點進需要登入的區塊被擋下)，存在 `page_views`；頁面裡切換分頁、研究、下拉選單時，頁面呼叫 `LT.view(第一層, 第二層, 第三層)` 再記一筆細項(`l1`～`l3`，例如 ETF研究 › 主動式ETF › A 系列 ETF 跟單)，0.6 秒內連續切換只記最後停下來的畫面。後台的「最受歡迎的主題」是可一層一層展開的樹狀表：區塊 › 頁面 › 細項，區塊與頁面算進入次數，細項算切換次數(上層是底下所有細項的加總)。同一頁重新整理會再記一筆。後台的「登入用戶分析」列出登入用戶最常看的主題(依人數)與每位會員看了哪些主題(主題 = 頁面 › 看到的最深一層細項，只算登入後的瀏覽)；Google 登入只拿 email 與名稱(scope `openid email profile`)，沒有年齡、性別。`api/track` 有自己的每分鐘上限 30 次(`PER_MINUTE_TRACK`)，不佔一般 API 的額度。
- 每個 `/api` 請求都寫一筆 `query_logs`(`/api/me`、`/api/track` 除外)：會員 uid 或訪客 id、股票代號、查詢期間、狀態碼、耗時、IP、國家、User-Agent。日誌含個資(IP、email)，要定期清理(例如保留 180 天)：`npx wrangler d1 execute little-trader --remote --command "DELETE FROM query_logs WHERE ts < datetime('now', '-180 days'); DELETE FROM page_views WHERE ts < datetime('now', '-180 days'); DELETE FROM usage_daily WHERE day < date('now', '-30 days')"`。
- API 的資安防護(`functions/_lib/security.ts`，由 `api/_middleware.ts` 套用到所有 `/api`)：
  - **來源檢查(CORS)**：只有 `wrangler.toml` 的 `ALLOWED_ORIGINS`(目前是 `little-trader.pages.dev` 與本機開發)能從瀏覽器呼叫；`Origin` 不在清單內、或 `Sec-Fetch-Site: cross-site` 一律 403，連登入、登出的 POST 也擋(順便防 CSRF)。允許的來源才回 `Access-Control-Allow-Origin`(是那個來源本身，不是 `*`)。綁自己的網域時要加進 `ALLOWED_ORIGINS`。CORS 只擋得了別人的網頁，擋不了程式直接呼叫，那部分靠次數限制。
  - **每分鐘次數限制**：訪客每個 IP 10 次、會員每個帳號 60 次(`PER_MINUTE`)，超過回 429 與 `Retry-After`；`api/me`、`api/logout` 不計。用 D1 的 `rate_minute` 原子計數(Workers 的記憶體不共用、KV 不即時，都算不準；Pages Functions 不能直接用 Durable Objects)。另外股票查詢還有每日額度(`POLICY`)。
  - **需要登入的資料檔也限流**：`data/<需要登入的資料集>/` 每個帳號每分鐘最多 100 個檔(`PER_MINUTE_DATA`，`functions/data/_middleware.ts`)，防止登入後用程式整批下載；頁面程式(`modules/`)與 `meta.json` 不計。公開區塊的檔案(指數、選擇權資料等)沒有限流，由 Cloudflare CDN 提供。
  - **驗證**：`Authorization: Bearer <Firebase ID token>` 或網頁登入後的 session cookie 都算會員；token 不合法回 401，不降級成訪客。
  - **資料在後端過濾**：查詢期間在後端截到 `POLICY` 允許的範圍(目前訪客、會員都不限期間)，只讀那幾年的資料區塊、逐日篩選後才回傳。
  - **安全標頭**：API 回應加上 `X-Content-Type-Options: nosniff`、`X-Frame-Options: DENY`、`Content-Security-Policy: default-src 'none'`、`Referrer-Policy: no-referrer`、`Cache-Control: private, no-store`；靜態檔的安全標頭在 `web/_headers`(只有 Cloudflare 會套用)。
- Functions 用量：免費方案每天 10 萬次請求；`_routes.json` 讓只有 `/api/*` 與會員限定的檔案(研究與策略的完整資料)經過 functions，精簡版與其他靜態檔不計。

**第一次設定(只做一次)**

1. Firebase 主控台(console.firebase.google.com)建立專案 → Authentication → Sign-in method 啟用 Google。
   - 專案設定 › 一般：複製 Web API Key(`apiKey`)與專案 ID(`projectId`)。
   - Google 登入的「網頁 SDK 設定」：複製網路用戶端 ID(`clientId`)。
   - Authentication › Settings › Authorized domains：加上 `little-trader.pages.dev`。
2. Google Cloud Console(同一個專案)› API 和服務 › 憑證 › 上面那個 OAuth 用戶端：
   - 已授權的 JavaScript 來源：`https://little-trader.pages.dev`、`http://localhost:8788`。
   - 已授權的重新導向 URI：`https://little-trader.pages.dev/`、`http://localhost:8788/`(結尾的斜線要有)。
3. 把 `apiKey`、`projectId`、`clientId` 填進 `web/assets/js/firebase-config.js`，`projectId` 也填進 `wrangler.toml` 的 `FIREBASE_PROJECT_ID`。
4. 本機登入 Cloudflare：`npx wrangler login`(瀏覽器授權)。
5. 建立 D1：`npx wrangler d1 create little-trader`，把輸出的 `database_id` 填進 `wrangler.toml`；再 `npm run db:migrate:remote` 建資料表。
6. 設定簽 cookie 的金鑰(隨機產生，不進 repo)：
   `node -e "process.stdout.write(require('crypto').randomBytes(32).toString('base64url'))" | npx wrangler pages secret put SESSION_SECRET --project-name little-trader`
7. 第一次上傳股價：`python pipeline/price_query/sync.py`(約 92 MB，之後每天由 `run_local.py` 只上傳變動的部分)。
8. 推送後部署，用 Google 登入一次，再把自己設成管理員：
   `npx wrangler d1 execute little-trader --remote --command "UPDATE users SET role = 'admin' WHERE email = '你的 Gmail'"`

**本機測試**：`npm run dev` 開 http://localhost:8788(含 functions 與本機 D1)。本機的 `SESSION_SECRET` 寫在 `.dev.vars`(不進版控)；本機 D1 要先 `npm run db:migrate:local`、`python pipeline/price_query/sync.py --local`。

## 股票查詢

- 網頁：左側 LOGO 下方的搜尋框(`app.js` 的 `initSearch`，輸入代號或名稱，Enter 或選建議清單)跳到 `stock/query/<代號>`(`modules/stock/query.js`，訪客也能用，期間不限、每天 10 次；不列在側欄)。查詢頁也可以改代號、選期間：
  - 標題列：代號、名稱、上市／上櫃／創新板、股本(億元，實收資本額；ETF 沒有股本)。
  - K 線圖(canvas)：左上角切換原始價、還原價(開高低乘上當天的還原收盤價 ÷ 收盤價)；5、20、60、120MA；點一下出現十字線(左側價格軸標收盤價)，資訊列列出開高低收、各 MA(後面 ↑↓ 是當天斜率)、成交量、外資與投信買賣超、融資券餘額、借券賣出餘額、當天的事件；滾輪縮放、拖曳平移、← → 移動。為了讓 120MA 從第一天就有值，查詢時多抓前 200 個日曆天(圖一開始只顯示查詢期間)。
  - 事件：月營收在公告日的 K 棒上方畫小菱形(紅色 = 單月營收年成長、綠色 = 年衰退，點 K 棒在資訊列看年成長 %)；「息」除權息、「分割」分割或減資、「停」暫停交易標在 K 棒下方；處置期間畫淡色底。
  - 下方小圖(可隱藏)：成交量、外資買賣超、投信買賣超、融資餘額、融券餘額、借券賣出餘額(都是張)。
  - 統計卡(最新收盤、含息報酬、年化、外資與投信累計買賣超)。
  - 從其他頁面連過來：網址 `stock/query/<代號>` 會直接查這一檔(換代號時網址跟著改，可以分享)，上方出現「← 返回(原頁面)」按鈕，按了回到原本的頁面與捲動位置。
- 資料：`cm.tw_daily` 2016 年起所有有成交的日子(上市櫃股票與 ETF，含已下市櫃)：開高低收(原始價格)、還原收盤價、成交量、外資與投信買賣超、融資(`資餘`)與融券(`券餘`)餘額、借券賣出餘額，單位都已用 2330 核對(都是張)。事件來自 `cm.tw_monthly_revenue`(公告日、單月合併營收年成長，沒有合併數字時用單月營收)、`cm.tw_trading_halt`、`cm.tw_disposition`；除權息、分割或減資沒有現成欄位，由「還原收盤價 ÷ 收盤價」的跳動推算(超過四捨五入誤差才算；跳動超過 25% 視為分割或減資)，日期對到該股票的交易日(公告日沒交易就放在下一個交易日)。加權指數的代號是 `TSE`(市場「指數」，2002 年起)：讀 data 分支的 `indices/TAIEX.json`，開高低收、還原(= 收盤)與成交金額(`v`，億元)；2016 年起另有證交所的大盤統計(`pipeline/price_query/twse_market.py`：MI_MARGN 信用交易統計、BFI82U 三大法人買賣金額)：`f` 外資及陸資(不含外資自營商)、`t` 投信、`p` 自營商(自行買賣＋避險)買賣超與 `m` 融資餘額(融資金額)都是億元，`s` 融券餘額是張；沒有事件與借券。證交所資料存在本機快取 `~/.cache/little-trader/twse_market.json`，每個交易日 2 次請求、間隔 3 秒，`sync.py` 每次最多補 30 天；快取不見時先手動執行 `python pipeline/price_query/twse_market.py` 回補(約 4～5 小時)。查詢頁不顯示還原價切換與事件圖例，法人卡片改成外資、投信、自營商的累計買賣超(億元)。查 TSE 時，網頁另外載入 `data/options/futures.json`(台指期，隨選擇權資料每天更新，約近一年)依日期併進去，多出下方小圖：台指期現貨價差(近月收盤 − 加權指數，點)、轉倉價差(次月 − 近月，點)、外資／投信／自營商的台指期多方與空方未平倉(口，所有月份合計，紅 = 多方、綠 = 空方)；統計卡加上最新的期現貨價差(含 %、正逆價差)與轉倉價差，資訊列列出當天的價差與多空口數。原本指數區塊的「台指期貨」頁已拿掉。代號 3～6 碼(搜尋框、`api/prices`、查詢頁一致)。2002～2014 年間停止交易的封閉型基金(0001、0015、0023、0025、0029，資料庫沒有名稱)不放進查詢(`sync.py` 的 `SKIP`)；不再列入的股票，同步時一併刪除 D1 的區塊與 symbols 列。名稱、市場、股本來自 `cm.tw_company_info`(上市上櫃代碼：1 上市、2 上櫃、7 創新板)；資料庫沒有 ETF，改用證交所(上市)、櫃買中心(上櫃)當天的收盤行情補名稱與市場(累積在 `~/.cache/little-trader/etf_names.json`)。
- 儲存：D1 的 `price_chunks` 每檔每年一筆(gzip 的 JSON，欄位與事件都在裡面)，全部約 2.2 萬筆、92 MB；查 10 年只讀約 11 列。
- 同步：`pipeline/price_query/sync.py` 每次在本機重算全部，只上傳內容有變的區塊(新的交易日、除權息後整段還原股價改變、資料修正)；已上傳的內容記在 `~/.cache/little-trader/d1_prices.json`，刪掉就會全部重傳(約 4 分鐘)。`run_local.py` 每天在 cm 同步後執行。
- 權限與額度(`functions/_lib/types.ts` 的 `POLICY`)：訪客、會員都不限期間；訪客每天 10 次、會員每天 500 次。網頁不顯示剩下的次數，只有會員當天查到 400 次以後，查詢結果下方才顯示「今天還可以查詢 N 次(每天 500 次)」；訪客用完時提示登入 Google 繼續查詢。額度以台北日期計，登入的人依帳號、訪客依 IP；另有每分鐘上限(見「會員與權限」)。

## 資料集

| 資料集 | 來源 | 排程(台北) | 主要檔案 |
|---|---|---|---|
| indices | Seeking_Alpha 的 `CM/國際指數`(本機排程 `CM_INTL_Daily_Update` 上傳)；台灣加權成交值、`TAIEX_TR` 用臺灣證券交易所 | 週二~六 11:00、週一~五 18:30 | 每個指數一個 JSON(`d/o/h/l/c/v` 陣列)；另有 `TAIEX_TR.json`(發行量加權股價報酬指數，含股息，2003 起，`d/c`；不列在指數頁，給怎麼存ETF、ETF研究的長期回測) |
| etf_upcoming | MoneyDJ 新基金一覽表 | 週一~五 08:30、17:30 | `upcoming.json` |
| etf_compare | 勞動基金運用局；台股 ETF 股價：本機 PostgreSQL `cm.tw_daily`(2016 年起)，之前用 Yahoo Finance(0050、0056、006208，從上市日起)；ARKK：Yahoo Finance；臺灣證券交易所(除權除息計算結果表) | 週一~五 23:45、週二~六 12:15(本機排程) | `compare.json`(每月：勞退基金報酬、0050 價格與總報酬，用下面每日資料的月底值)、`etfs.json`(常存 ETF 與 ARKK 的每日收盤、股利再投入還原股價、每股配息；排除沒有成交的日子；台股 ETF 的還原股價用證交所除息資料自己算，Yahoo 的還原股價缺 2013 年以前的配息、2014 年的除息也算錯) |
| earnings | Nasdaq Earnings Calendar、Economic Calendar；主計總處國家統計發布時間表、國發會、財政部 | 每天 07:30(含週日)、週一~五 20:00 | `earnings.json`(上週、本週、下週每天的公司、盤前/盤後、預估與實際 EPS、驚喜幅度；`events` 每天的經濟數據與央行會議：`k` 類別 econ／fomc／cb、`n` 中文名稱、`t` 美東時間 HH:MM 或 null、`v` [公布值, 預估, 前值] 的清單(同一項可能有月增、年增兩筆，順序不固定)) |
| disposition | 本機 PostgreSQL `cm.tw_disposition`(處置名單)、`cm.tw_daily`(股價)；櫃買中心(櫃買指數) | 週一~五 23:45、週二~六 12:15(本機排程) | `events.json`(2026/7 起每個處置事件：期間、新制/舊制、處置第一天的開收(網頁算處置後第一天報酬 = 開盤 → 收盤)、處置前 5 日、處置期間、出關後 5 日與同期大盤報酬) |
| tw_research | 本機 PostgreSQL `cm.tw_daily`、`cm.tw_monthly_revenue`、`cm.tw_company_info`、`cm.tw_disposition` | `disp.json` 週一~五 23:45、週二~六 12:15(本機排程)；其他研究不定期(研究更新時手動執行) | 每個研究一個 JSON：`rev_pre.json` 營收公告前布局(不限市值與市值四分位 Q1～Q4 的前 10、前 5 檔與全部合格股票淨值、交易統計、進場日敏感度、綜合分數十分位、因子 IC)、`rev_growth.json` 營收成長特徵(3 種持有期 × 3 種分數組合的淨值與持有檔數、特徵 IC t 值、公告前後累積超額報酬)、`rev_drop.json` 營收衰退開低(日內 / T+1 × 全部 / 均額 ≥ 1 千萬的淨值與持有檔數、分組報酬)、`disp.json` 處置股策略(處置第一天收盤買進「融資使用率 ≥ 20%、投信持股比率近 20 日增加」的處置股、處置結束後一天開盤賣；`strat` 是主策略，回測期間是新制 2026/8/10 起，含淨值、持有檔數、交易統計與交易明細(條件欄位見 `cols`)；`upcoming` 是已公告、還沒開始且符合條件的處置；報告另含 2016 年起的融資門檻 × 有沒有投信條件 × 兩種出場的敏感度、依融資使用率／投信持股增減／處置措施／新舊制分組的每筆報酬；資金是使用者指定的例外：有新股票進場時總資產平均分散到所有持股、不設上限，收盤進場的模擬寫在 update.py 的 disp_simulate；用 `cm.tw_disposition` 與 `cm.tw_daily` 的 `資使用率`、`投信持股比率(%)`)、`disp_kbar.json` 處置期間的 K 棒(2016 年起的處置，同一檔重疊或相連的處置合併成一檔；處置前一天、第一天、第二天、最後一天、出關後第一天的紅 K / 黑 K / 平盤比例(原始開盤、收盤)與開盤跳空、收盤 ÷ 開盤、當天漲跌的中位數，`rows` 依新舊制 × 全部 / 沒有當沖條件 / 有當沖條件(處置條件或處置內容提到沖銷、第四條第一項第十三款)；`info` 各組檔數與處置期間中位數；不是回測，沒有淨值；計算在 `disp_kbar_calc`，輸入是交易日、原始開收與成交量、處置名單，方便用其他資料來源核對)、`rev_turn.json` 營收由負轉正(5 日 / 10 日 / 20 日 × 各種門檻與持續成長對照組的淨值與持有檔數、四種營收變化的累積超額報酬與每筆報酬)；都含 `d`(日期，第一天 = 期初)、`b0050`(0050 淨值)、`report`(報告 Markdown，不含建議)；淨值期初 = 1，本金 100 萬整數股、已扣成本，資金規則同 tw_strategy(有新股票進場時再平衡；寫明檔數的用 1/N 上限)。不發佈 csv、png 與原始股價 |
| etf_premium | 本機 PostgreSQL(`cm.tw_etf_nav`、`cm.intl_daily`)、~/.cache/little-trader/etf_names.json、臺灣證券交易所(除權除息計算結果表) | 不定期(手動 run_local.py etf_premium) | `premium.json` ETF折溢價：`asof`、`start`、`n_etf`、`by_type`(近 3 年各類收盤偏離淨值超過 ±1% 的天數比例中位數 `v`、檔數 `n`、0050 的 `b0050`、起日 `from`)、`us`(美股 ETF 依當晚 S&P 500 漲跌分組的平均折溢價 `v`、筆數 `obs`、檔數 `n_etf`)、`newlist`(掛牌第 1、2～5、6～20 天平均折溢價 `v`、第一天溢價比例 `pos1`、檔數、第一天溢價最高的 `top`)、`exdiv`(除息日 −10～+5 天，市值型、高股息的平均折溢價與次數 `n`)、`crash`(加權指數漲跌分組：收在溢價比例 `share`、平均折溢價 `mean`、天數 `days`、2025/4/7 `apr7`)、`cases`(00642U、00887 的最高溢價)、`report`(報告 Markdown)。精簡版只有 `by_type` 與期間 |
| stock_retire | 本機 PostgreSQL(`cm.tw_daily`、`cm.tw_etf_dividend`(ETF)、`cm.tw_dividend_policy`(個股)、`cm.tw_company_info`)、indices 的 `TAIEX_TR.json` | 週一~五 23:45、週二~六 12:15(本機排程) | `list.json`(代號、名稱、上市日、最新收盤、近 12 個月配息 `div12` 與次數 `n12`、`bond`、個股 `stock`)、`stock/<代號>.json`(`d` 或 `d0`＋`dd` 日期、`c` 收盤(已調整分割)、`div`：[除息日, 發放日, 每股金額, 五種來源占比]、個股 `sd`：[除權日, 每股配幾股]、`splits`)、`taiex.json`(加權報酬指數 `d`、`c`) |
| etf_research | 本機研究資料夾(ETF持股明細、ETF折溢價、台股日資料) | 不定期(研究更新時手動執行) | `etf_follow.json` A 系列 ETF 跟單：`d`(日期，第一天 = 期初)、`b0050`(0050 淨值，報告的總報酬圖用)、`b0050s`(每組訊號自己的 0050，期初和該組策略相同)、`strats`(模式 × 範圍 × 出場的策略：從第一個訊號前一天 `i0` 開始的淨值(期初 = 1，本金 100 萬整數股、已扣成本)、交易統計 `ts`、每日持有檔數 `npos`)、`etfs`(10 檔 ETF 與持股資料起點)、報告用的統計表(`holding` 持有期、`by_etf` 各檔、`consensus` 多家同時、`entry` 進場時點、`flow` 申贖調整、`ex81` 拿掉 00981A、`cexit` 多家同時的出場規則：每筆平均超額報酬與日期聚類 t 值)、`report`(報告 Markdown)。網頁的夏普值用日報酬平均 ÷ 標準差 × √252(研究指定)。不發佈 csv、png 與原始股價 |
| tw_gap | 本機研究資料夾(台股日資料) | 不定期(研究更新時手動執行) | `gap.json` 跳空與隔夜報酬(依跳空倍數 = 跳空 ÷ 20 日日報酬標準差分 13 組)：`bins`(組名)、`down`／`up`(往下跳、往上跳的組，回補與成交量的圖不含沒跳空那一組)、`all`／`nl`(全部、排除跳空當天收漲跌停：各組筆數、跳空、盤中、隔夜平均與中位數、勝率)、`fill`(`out` 開在前一天 K 棒外、`in` 開在 K 棒內實體外：當天與到隔天收盤前回到實體 K 棒內、回到 K 棒最低／最高的比例)、`fillOv`(開在 K 棒外，當天有沒有回到 K 棒內的隔夜平均)、`vol`(各組內量比三等分：量縮、中等、爆量的隔夜平均(排除收漲跌停)、勝率與回到實體 K 棒內的比例)、`report`(報告 Markdown)。不到 30 筆的組是 null。不發佈 csv、png 與原始股價 |
| tw_dip | 本機研究資料夾(台股日資料、月營收、投信持股比率、融資使用率)；近期明細的股價用本機 PostgreSQL | 研究不定期(研究更新或出現新的融資大減訊號時手動執行)；近期明細的報酬每天(本機排程 tw_dip:live) | `dip.json` 大跌後抄底選股(融資大減訊號日收盤，依 20 日乖離、近 3 個月營收年增率平均、投信持股比率、5 個交易日前的融資使用率四個因子的百分位平均排名取前 10%)：`d`(日期，第一天 = 第一次訊號日收盤 = 期初)、`b0050`(0050 淨值)、`signals`／`current`(有報酬的訊號日、最新一次訊號日)、`strats`(跌幅＋基本面＋投信＋融資／跌幅＋基本面＋投信 × 持有 60／20 日：淨值(本金 100 萬整數股、已扣成本，資金規則同 tw_strategy)、交易統計 `ts`(`fail` = 隔天開盤跌停不買的筆數)、交易明細 `trades`(代號、名稱、訊號日、進場日、出場日、報酬、出場原因)、最新一次訊號下個交易日要買進的 `upcoming`(代號、名稱、訊號日、20 日乖離)、每天更新的 `live`(最新一次訊號選出的股票與持有中的交易：代號、名稱、訊號日、進場日、出場日、報酬、狀態 wait／fail／hold／sell／done，股價到 `live_asof`)、每次大跌 vs 0050 `sig`(訊號日、實際買進檔數、勝率、每筆平均、最好、最差、0050 同樣進出場扣成本含股息的報酬))、`b0050dip`(0050 同期大跌抄底的淨值，live 每天算)、`names`(8 種條件)、`dec`(20／60 日，各條件第 1～10 組的超額)、`top`(5／20／60／120 日，各條件第 10 組的超額)、`ctl`(只看指數跌深的 60 日十分位)、`report`(報告 Markdown)。不發佈 csv、png 與原始股價 |
| tw_msci | 本機研究資料夾(MSCI 歷次增刪名單、台股日資料) | 不定期(研究更新時手動執行) | `msci.json` MSCI 指數調整：`wins`(8 個期間)、`n`(納入、剔除筆數)、`stat`(各期間超額的平均 `avg`、中位數 `med`、贏 0050 比例 `win`、t 值 `t`)、`vol`(各期間最後一天成交量 ÷ 前一天 20 日均量的中位數)、`pathA`／`pathE`(以宣布日、生效日對齊的平均累積超額)、`volE`(生效日前 15 日到後 10 日的成交量倍數中位數)、`period`(2016～2020、2021～2026 各期間的平均超額與筆數)、`trade`(宣布後做多、生效日當天以後做空的每筆報酬，扣成本：勝率 `win`、平均 `avg`、中位數 `med`、同期間買 0050 的平均 `b0050`、筆數 `n`)、`report`(報告 Markdown)。精簡版只有各期間的平均超額與贏 0050 比例。不發佈 csv、png 與原始股價 |
| index_research | indices 資料集的 `TAIEX.json`(data 分支) | 週一~五 19:30(GitHub Actions `data-index_research.yml`，indices 更新之後) | `nsf.json` 國安基金進場與限空令：`events`(歷次決議前最後一個收盤日 `base`、進場日 `entry`、類型(預防／跌破均線／急跌)、護盤結束日、決議前收盤、近 20 日跌幅 `r20`、離一年高點 `hi250`、季線到五年線的乖離 `b60`～`b1200`、進場日開盤起算 5／20／60／200 日的漲跌 `y5`～`y200`、200 日內最低與第幾天)、`x`／`paths`(決議前 120 日到之後 200 日的加權指數，決議前收盤 = 100，報告的走勢圖)、`report`(報告 Markdown)。精簡版只有走勢圖。`margin.json` 大跌反彈和融資的關係：`key`(訊號與任意一天買進後 5／20／60 日的上漲機率 `u5`～`u60`、平均 `m5`～`m60`)、`d`／`c`／`z`(2002 年起每天的加權指數與單日融資金額 z)、`sig`(訊號日與收盤)、`last`(最近一次訊號日)、`path`(訊號後 1～60 日的平均、25／75 百分位與任意一天平均)、`report`。精簡版只有 `key`、`last` |
| topics | 本機研究資料夾(八大行庫分點進出、收盤價) | 每天(研究資料夾所在電腦的排程 LittleTrader_nsf10，09:30、17:30，到 2026/12/31；資料沒變不發佈) | `nsf10.json` 國安基金第 10 次護盤買了什麼：`d`(日期，11/2 起)、`tw`(臺銀證券總公司每日淨買，億元)、`other`(其他七家總公司每日淨買)、`ev0`(決議後第一個交易日)、`top`(決議後累計淨買前 10 大：`from`、`to`、`name`、`v`)、`note`(精簡版圖下「誰買的」一句)、`report`(報告 Markdown) |
| topics_static | repo 裡已算好的資料與報告(pipeline/topics_static/reports/) | 不定期(手動；whosold 資料到 11/30 為止，不再更新) | `whosold.json` 2026/11 台股暴跌，到底誰在賣？：`asof`、`weeks`(三週的 `name`、`from`、`to`、`ret` 指數漲跌%)、`who`(各買賣方的 `name`、`color`、三週推估實際買賣超 `lo`～`hi`，億元)、`daily`(11/5～11/30 每天：`d`、`idx` 加權指數、`mbal` 上市櫃融資餘額、`f` 外資(股票＋ETF＋正2反1曝險)、`t` 投信、`m` 融資增減、`nsf` 國安基金(臺銀證券總公司淨買)、`lim`/`lock`/`up` 上市普通股跌停／鎖死／漲停家數、`cre`/`red` ETF 申購／贖回、`lev` 正2反1淨申購曝險、`h_etf`/`h_stk` 自營商避險賣出的 ETF／買進的上市股票)、`fut`(9/1 起 `d`、`oi` 外資台指期淨未平倉萬口、`idx`)、`report`(報告 Markdown)；`fcn.json` 銀行熱賣的 FCN 是什麼？高配息背後的風險：`asof`、`n`(模擬檔數)、`win`／`lose`(賺錢／賠錢的 [檔數, 平均報酬%, 最多／最差%])、`ex`(10/6 股價高點成立那檔：`d`、`nvda`、`tsm`，成立日 = 100)、`roll`(一檔結束就再買一檔：`d`、`fcn`、`spy` 淨值，起點 = 1)、`report`(報告 Markdown) |
| sp500 | fja05680/sp500 歷史成分股、Yahoo Finance、Tiingo | 週二~六 07:00(美股每個交易日收盤後) | `backtest.json`(四種策略、全部成分股等權重、SPY 的每日淨值(未扣成本)；每季的成分股數、可取得股價數、換手率、無風險利率、持股) |
| options | 臺灣期貨交易所 期貨、選擇權每日交易行情、三大法人 | 週一~五 06:00、16:00 | `history.json`(每日 30 天 IV、P/C 比)、`chain.json`(最新 T 字報價)、`futures.json`(台指期近月走勢、三大法人淨未平倉與多空口數、各月份契約；股票查詢的 TSE 與選擇權頁面用)、`spot.json`(加權指數近 300 日收盤，選擇權頁面用) |
| tw_strategy | 本機 PostgreSQL `cm.tw_daily`(台股日資料) | 週一~五 23:45、週二~六 12:15(本機排程) | `backtest.json`(低波動 10 檔、低波動 10%、全部合格股票等權重、0050 的每日淨值(本金 100 萬、整數股，已扣手續費、交易稅、滑價)；每日持有檔數 `npos`、交易統計 `tstat`(筆數、勝率、平均與中位數報酬、平均持倉天期)；每月換股日、合格股票數、換手率(買賣合計)；最新一次選股的持股)；事件型策略各一個 `<策略>.json`(`margin` 融資都沒退(加密：`{enc: {iter, salt, iv, ct}}`，解密後另含網頁說明 `info`)、`against` 大盤跌個股逆勢漲、`rev20` 月營收年增率長期以來第一次破20%(做多，另讀 `cm.tw_monthly_revenue` 與 `cm.tw_daily` 的 `買分價家數`、`分價買張1～5`、`分價賣張1～5`)、`boss` 老闆回頭發動了(做多，另讀 `cm.tw_open_close_vol` 的開盤量(2020/3/2 起，回測從 2020/3 開始)與 `cm.tw_daily` 的外資買賣超、買／賣分價家數、資買、券增減、券買)、`longma` 還敢站上長均啊冰鳥(2026-11-21 下架：不在 `STRATEGIES`、策略頁目錄、首頁與 IG 圖卡，`longma_signal` 與網頁說明保留；做空，另讀 `cm.tw_company_info` 與 `cm.tw_delisted_company` 的交易所公告股本，以及 qdata(ClickHouse)`tw.broker_trade` 的券商分點買賣(2021/6/30 起，回測從 2021/7 開始)；連線網址與帳密讀環境變數 `QDATA_URL`、`QDATA_USER`、`QDATA_PASSWORD`，不寫進程式)：每日淨值(已扣成本、未扣借券費)、0050 淨值、持有檔數、做空另有每天放空比例 `expo`(網頁扣借券費)、每筆交易(含漲跌停延後天數、持有日曆天數)、進不了場而放棄的訊號 `skipped`、連一股都買不起而放棄的筆數 `nocash`(有新股票進場時所有部位再平衡到 min(上限, 1/持有檔數)，現金不夠時新股票平分剩下的現金)、每筆資金上限 `cap`、最近 20 個交易日的選股與欄位) |

增量更新：證交所與期交所一次只能查一個月，所以 indices 與 options 都用 `common.load_published()` 讀回 data 分支上的舊檔，只補最近的資料；沒有舊檔時才完整回補(options 回補 1 年)。

本機資料集(tw_strategy、disposition、tw_research 的處置股策略、etf_compare)：
- 資料庫在本機(localhost:9457)，GitHub Actions 連不到，所以沒有 `data-<資料集>.yml`；由 Windows 工作排程器「LittleTrader_local」在 cm 同步(`CM_PostgreSQL_Sync`：週一~五 23:30、週二~六 12:00；台股日資料約 21:30 進 repo)之後以 `pythonw.exe` 執行 `pipeline/run_local.py`，cm 同步還在跑會先等它結束。不能用 Git Bash：電腦睡眠(新式待命)時排程會在背景執行，msys 的 bash.exe 在這個狀態下啟動失敗(0xC0000142)，所以發佈步驟(同 `publish_data.sh`)在 run_local.py 裡用 Python 呼叫 git.exe。輸出記錄在 `~/.cache/little-trader/local.log`。
- 失敗通知：run_local.py 有資料集失敗時跳出 Windows 通知(睡眠中錯過的留在通知中心)；電腦沒開、排程根本沒跑時，由 GitHub 的「本機排程檢查」(`check-local.yml`，台北週二~六 14:00)發現：本機資料集的 `updated_at` 超過 20 小時沒更新，或股票查詢 D1 的 `meta.last_date` 比 tw_strategy 的 `asof` 舊，workflow 就失敗，GitHub 會寄信(帳號 Settings › Notifications › Actions 要開失敗通知)。Cloudflare 金鑰沒有 D1 讀取權限時，股票查詢那項只顯示警告、不算失敗。
- 兩個排程都設定「喚醒電腦執行」與「錯過時間就補跑」(2026-10-17 實測)：插電睡眠時會在背景準時執行、螢幕不會亮，執行完自動回到睡眠；用電池時，從開始功能表選「睡眠」後排程不會執行，要等下次喚醒電腦才補跑(補跑正常)；但閒置自動關閉螢幕(Windows 記為「閒置逾時」進入新式待命)時，程式與排程都照常執行。所以本機的電源設定為：睡眠「永不」、閒置關閉螢幕(電池 5 分鐘、插電 10 分鐘)、電源鍵 =「關閉顯示器」、闔上螢幕 =「不執行任何動作」；離開時按電源鍵或放著讓螢幕自己關，不要選睡眠。建立排程時要取消「只在插電時才啟動」(`New-ScheduledTaskSettingsSet` 預設是勾選的)。
- 排程跑完(不論成功失敗)讓電腦睡眠：run_local.py 沒指定資料集(排程)時，結束前看使用者多久沒動滑鼠鍵盤，超過 5 分鐘就關閉螢幕(這台是新式待命，關螢幕就是睡眠，同按電源鍵)；有人在用就不動。不用 SetSuspendState(會變成休眠，排程可能叫不醒)。手動指定資料集執行時不會睡眠。
- 連線(`common.pg_connect()`)用環境變數 PGHOST/PGPORT/PGUSER/PGDATABASE(有預設值)，密碼由 libpq 讀 `%APPDATA%\postgresql\pgpass.conf`，不進 repo；需要 `psycopg`(只有本機需要，不在 requirements.txt)。
- 處置股的加權指數讀 data 分支的 `indices/TAIEX.json`(GitHub Actions 週一~五 18:30 更新)。
- 只發佈回測結果，不發佈原始股價。
- etf_research(ETF研究)不在排程裡：研究在本機的研究資料夾計算(不在 repo 內)，研究改版後執行 `python pipeline/run_local.py etf_research`(轉檔、發佈到 data 分支並重新部署)。
- stock_retire(存股退休計算機)在本機每日排程裡(run_local.py 的 DATASETS)，約 3 分鐘；要馬上更新就手動執行 `python pipeline/run_local.py stock_retire`。
- tw_gap(台股其他研究「跳空與隔夜報酬」)不在排程裡：研究在本機的研究資料夾計算，研究改版後執行 `python pipeline/run_local.py tw_gap`。另外成一個資料集、不放進 tw_research，因為 tw_research 每天由排程整個資料夾發佈，放在裡面會被覆蓋。
- tw_dip(台股其他研究「大跌後抄底選股」)的研究同 tw_gap，不在排程裡(排程只跑 tw_dip:live 更新近期明細的報酬)：出現新的融資大減訊號或研究改版時，先在研究資料夾依序重跑(建資料、分析、十分位、回測、交易明細、補充)，更新 README 與 tw_dip/reports/dip.md，再執行 `python pipeline/run_local.py tw_dip`。
- tw_msci(台股其他研究「MSCI 指數調整」)同 tw_gap，不在排程裡：MSCI 調整後在研究資料夾依序重跑(名單、分析、圖)，更新 README 與 tw_msci/reports/msci.md，再執行 `python pipeline/run_local.py tw_msci`。
- index_research(大盤漲跌分析的研究報告)在 GitHub Actions 排程裡(`data-index_research.yml`，週一~五 19:30，排在 indices 之後)：表格與走勢圖每天跟著加權指數更新(例如新進場的進場後報酬)，但報告內文的數字與限空令措施是手寫的，不會跟著變。國安基金再進場、退場、金管會再發布限空令或研究改版時，先核對內文與 `EVENTS`、`SHORTS`，再執行 `python pipeline/run_local.py index_research`(產生、發佈到 data 分支並重新部署)。大跌反彈和融資的關係(`margin.json`)的圖表資料在本機研究資料夾，排程讀不到，沿用上一次發佈的資料(報告文字每次都用 repo 裡的 `大跌反彈和融資的關係.md`，只改文字時 push 後等排程即可)；研究資料更新後在本機執行同一個指令。
- topics(其他 › 近期話題)：國安基金第 10 次護盤到 2026/12/31 前每天由 `run_local.py` 的 `topics:daily` 更新(依序重跑研究資料夾的 程式/抓資料.py、程式/分析.py、程式/報告.py，本機 README 和網頁版報告一起更新，再轉檔發佈)；研究資料夾不在的電腦會略過。研究資料夾在公司電腦(連得到 CM 伺服器，沒有 PostgreSQL 與 gh)，由那台的工作排程器「LittleTrader_nsf10」每天 09:30、17:30 只跑 `python pipeline/run_local.py topics:daily`(以 pythonw.exe 執行，錯過會在開機後補跑)；沒有 gh 時用 git 認證管理員存的 GitHub token 發佈並呼叫 GitHub API 觸發部署；分點資料沒有新的一天(web/data/topics 除了 meta.json 都沒變)就不發佈、不部署。報告文字的數字是手寫的，要改時更新 README 與 topics/reports/nsf10.md，再執行 `python pipeline/run_local.py topics`。
- topics_static(其他 › 近期話題中不每天更新的報告)：資料與報告都存在 repo 的 `pipeline/topics_static/reports/`，改完執行 `python pipeline/run_local.py topics_static` 發佈；不在每日排程裡。
- tw_research(台股其他研究)：`pipeline/tw_research/update.py` 直接用本機 PostgreSQL 計算(規則同 tw_strategy，共用 `events.py`)，報告文字在 `pipeline/tw_research/reports/`。處置股策略(`disp.json`)每天在排程裡重跑(run_local.py 的 `tw_research:disp`，處置股更新之後)，策略頁才能列出已公告、隔天要進場的處置股；其他研究不在排程裡，研究更新後手動執行 `python pipeline/run_local.py tw_research`(全部重跑、發佈到 data 分支並重新部署)。發佈時是整個 `web/data/tw_research/` 資料夾，每天只重跑 disp 時其他研究沿用本機上次算好的檔案；本機排程檢查(`check-local.yml`)也檢查 tw_research 的 `updated_at`。
- 台股回測的規則(進出場、漲跌停、資金分配、交易成本、績效指標)以根目錄 `CLAUDE.md` 的「選股回測原則」為準，實作在 `events.py`(事件型)與 `update.py`(低波動，共用 events.py 的成本與漲跌停函式)；績效統計在網頁 `tw-strategy.js` 的 `stats`、`tradeStats` 計算。

sp500 的特殊處理：
- 已下市、被併購公司的股價 Yahoo 沒有，改用 Tiingo(需要 API 金鑰：本機放在 `~/.tiingo_key`，GitHub Actions 用 Secret `TIINGO_API_KEY`；`data-sp500.yml` 要 `secrets: inherit`)。Tiingo 的原始股價只快取在本機 `~/.cache/little-trader/tiingo/`，**不發佈**(授權不允許轉載)，data 分支只放回測結果。
- 完整重算(從 2000 年)只在本機執行：`python pipeline/sp500/update.py --full`(加 `--offline` 只用快取)；免費方案每小時 50 次請求，第一次下載約 3～4 小時。
- 每週的增量更新讀回已發佈的結果，從倒數第 3 季重算並接上，最近的成分股 Yahoo 幾乎都有，偶爾才需向 Tiingo 查幾檔。
- Yahoo 的代號可能已被別家公司沿用(例如 EP 原為 El Paso，現在是 Empire Petroleum)：成分股期間每日成交金額中位數低於 200 萬美元就視為沿用，改找 Tiingo。

## 新增頁面

在 `web/modules/<區塊>/` 新增 JS，並在 `web/index.html` 的「研究模組」處加上 `<script defer src="...">`(一律加 defer，網頁才會平行下載、不會卡住畫面)。目前所有區塊都公開；要設會員區塊時，該區塊的頁面改加到 `functions/_lib/access.json` 的 `memberScripts`，不寫進 `index.html`(見「會員與權限」)；研究、策略的資料用 `LT.loadReport`(見「會員與權限」的完整報告)：

```js
LT.register({ section: 'etf', key: 'x', name: '外部網站', href: 'https://...' });       // 側欄直接開新分頁
LT.register({ section: 'stock', key: 'new-page', name: '新頁面', desc: '一句話說明' }); // 建置中頁面(沒有 mount)

LT.register({
  section: 'stock',            // 區塊 key(app.js 的 SECTIONS)
  key: 'my-study',             // 網址：stock/my-study
  name: '我的研究',             // 側欄顯示名稱
  async mount(el, ctx) {       // el 是內容區；ctx.alive() 為 false 代表使用者已切到別頁
    const { meta, data } = await LT.loadJSON('my_dataset', 'items.json');
    if (!ctx.alive()) return;
    el.innerHTML = `<header class="top"><div><h1>我的研究</h1></div></header>
      <div class="panel"><div id="myChart"></div></div>`;
    LTChart.line(document.getElementById('myChart'), {
      x: data.d, xType: 'date', series: [{ name: '收盤', y: data.c, color: 'var(--amber)' }],
    });
  },
});
```

- **新增側欄區塊**：在 `app.js` 的 `SECTIONS` 加一筆(`desc` 會顯示在首頁)；會員限定的區塊另外加到 `access.json` 的 `memberSections`。
- **目錄頁(研究、策略這類「一份一份」的內容)**：用 `LT.catalog`，不要自己寫類別按鈕和下拉選單：

  ```js
  LT.catalog({
    section: 'stock', group: '台股', key: 'tw-research', name: '其他研究', title: '台股其他研究', desc: '一句話說明',
    groups: [{ name: '營收', desc: '分組說明', items: [
      { key: 'rev_pre', name: '營收公告前布局', desc: '卡片上的一句話', tags: '(選填，卡片下方的小字)', run: (el, ctx) => { ... } },
      { key: 'x', name: '還沒做好的', soon: true },   // 也可以寫成文字(soon: '修改中')：卡片改顯示這段文字；點不進去，首頁、後台、sitemap 都不列。repo 是公開的，內容定稿前不要一起推
    ] }],
  });
  ```

  項目可以加 `summary`(研究的先講結論精簡版，不寫會隨資料變動的數字)：分組裡有 summary 時改成條列，標題下面直接寫結論。整個目錄頁要條列時設 `list: true`(例如處置股)，沒有 summary 的項目顯示 desc；沒有 summary 也沒設 list 的是卡片(例如 ETF大禮包、大盤漲跌分析)。研究內容畫完後，報告開頭的先講結論(`> **先講結論**：…`)如果不在第一個區塊，會自動搬到內容最上方(app.js 的 `hoistConclusion`)。

  `<區塊>/<頁面>` 是分組的卡片列表，`<區塊>/<頁面>/<項目>` 是單一內容(上方的麵包屑可以回到列表，可分享、加書籤)；`run(el, ctx)` 畫內容，`ctx.alive()` 同一般頁面，內容裡還有分頁時呼叫 `ctx.view('分頁名稱')`。後台的熱門主題自動記到「分組 › 項目」。目前用在 ETF研究、台股其他研究、台股策略、美股策略、近期話題。
- **研究與策略的精簡版**：每份研究、策略的內容最上方用 `LT.brief({ hero, items, chart })` 產生精簡版：先講結論 → 策略說明(`items`：邏輯、進出場、停利停損、持有期間，研究可改成「怎麼比較、資料、期間」，每項一兩句、不用術語；邏輯的小卡佔兩格寬，第三項之後合併成一張) → 績效卡片(`stats`，前 3 張依序是勝率、總報酬、年化報酬；手機只顯示勝率、總報酬、年化報酬、最大回撤，其餘按「顯示更多績效」展開。用 `LTTW.card(…, key = true)` 標記手機要顯示的卡片(`.stat.key`)；沒有標 key 的卡片組，手機只顯示前 4 張) → 累積報酬與回撤圖(容器 id = `chart`，圖例 = `chart + 'Legend'`，由頁面自己畫，通常是主要版本 vs 0050) → 策略的近期明細(`recent`，用 `LT.moreTable(容器, 表頭, 列, 20)` 先顯示最新 20 筆、按鈕展開)。下面才是完整報告；兩者之間由樣式區隔(漸層底色、漸層分隔線)，網頁上不寫說明文字。先講結論由網頁產生時放進 `hero`，否則報告開頭的 `> **先講結論**` 會自動放進來(訪客拿不到報告，頁面改用精簡版的 `hero` 欄位)。策略說明的小卡、目錄頁卡片說明與先講結論講策略邏輯時不寫具體門檻與天數(例如「設有停利與停損」「融資使用率大增和投信加碼」)，績效數字照寫，門檻留在完整報告(研究報告開頭的引言寫在 `pipeline/*/reports/*.md`)。近期明細只給登入的人。訪客只畫到這裡，下面放 `LT.reportLock()`(見「會員與權限」)。每天自動更新的策略傳 `updated: '<資料集>'`，精簡版右上角顯示該資料集 `meta.json` 的最近更新時間(月/日 時:分；台股策略 tw_strategy、處置股策略 tw_research、大跌後抄底選股 tw_dip(近期明細的報酬每天更新)、美股策略 sp500)。
- **股票代號連結**：表格裡的台股代號用 `LT.stockLink(代號, 顯示文字)`，點了跳到股票查詢並直接查那一檔，查詢頁有按鈕可以跳回來(目前用在處置股、策略)。
- **後台熱門主題的完整清單**：後台的「最受歡迎的主題」會先列出網站上所有主題(還沒人看過的顯示 0)，來源是側欄的頁面、目錄頁的分組與項目，以及註冊時的 `topics`(頁面裡的分頁、指數、章節等子項目，字串或 `{ name, items }`，名稱要和 `LT.view` 記錄的一樣；目錄頁的項目也可以加 `topics`)。新增分頁或子項目時記得一起加。
- **後台的熱門主題細項**：頁面裡有分頁、下拉選單時，在切換的地方呼叫 `LT.view('分頁名稱', '類別', '研究名稱')`(最多三層，名稱用畫面上看到的文字)，後台就能一層一層看各細項的瀏覽次數。目錄頁會自動記錄；其他頁面目前用在選擇權市場概況(分頁)、大盤漲跌分析(目錄頁的子主題 › 指數，用 ctx.view)與 K棒型態分析(指數)、初級統計學(章)，以及目錄頁裡的低波動選股、美股策略(分頁)。
- **頁面裡的分頁**：用 `LT.tabs`，不要自己寫按鈕：`const tabs = LT.tabs({ items: [{ key, name, desc }], remember: 'lt.xxx', view: ctx.view, onChange: key => … })`，模板放 `${tabs.html}`，畫面放好後 `tabs.bind(el)`(套用上次的分頁並呼叫一次 onChange)，程式裡切換用 `tabs.set(key, { scroll: true })`。切換時自動記到後台熱門主題(目錄頁裡傳 `view: ctx.view`)。目前用在選擇權市場概況、低波動選股、美股策略。
- **麵包屑**：每頁上方自動顯示「首頁 › 區塊 › (小組) › 頁面」，每一層都能點；頁面裡還有更深一層時呼叫 `LT.crumbs('名稱')` 補上(目錄頁的單一內容自動補；股票查詢補代號、統計學補章)。
- **網址**：一般網址(不用 #)，例如 `stock/tw-strategy/lowvol`。站內連結一律寫相對網址(`href="stock/query/2330"`、首頁 `href="./"`，不要以 `/` 或 `#/` 開頭)，點了由 app.js 攔下來換頁、不重新載入；頁面讀網址用 `LT.path()`(例如 `['stock', 'query', '2330']`)，程式換頁用 `LT.go('etf/pack/intro')`。舊的 `#/…` 網址(書籤、分享出去的連結)會自動轉成新網址。
  - 部署時 `scripts/build-site.mjs` 依頁面清單產生每頁一份 HTML(例如 `stock/tw-strategy/lowvol.html`，內容同 index.html，只換標題、說明、canonical、og: 分享預覽)，搜尋引擎與 LINE、FB 的預覽才看得到各頁的標題；清單包含側欄頁面、目錄頁的項目，以及註冊時的 `routes`(例如統計學各章：`routes: [{ path: '1', name: '第 1 章 …' }]`)。沒有列出的網址(例如 `stock/query/2330`)由 Cloudflare Pages 回傳 index.html。
  - GitHub Pages 備援站放在 `/little-trader/` 子目錄：部署時把 `<base href="/">` 改成子目錄，並複製一份 `404.html`。
  - 頁面的 key 不要和網站資料夾撞名(`api`、`assets`、`content`、`data`、`modules`)，自動測試會檢查。
- **不列在側欄的頁面**：註冊時加 `hidden: true`(例如後台)，只能用網址開。
- **區塊內分小組**：註冊頁面時加上 `group: '台股'`，側欄與首頁會顯示小組標題(同組頁面要連續註冊)，例如股票區塊的台股、美股。
- **區塊主題**：app.js 換頁時設定 `<html data-sec="區塊">`，`components.css` 的「區塊主題」依此給 `--sec`(主題色)與 `--motif`(頁首右側的主題圖樣，SVG 遮罩)；側欄每個區塊也有 `data-sec`。頁面裡要用區塊色時寫 `var(--sec)`。頁首右側有選單等元件時不顯示圖樣。個別頁面可以換圖樣：app.js 也設定 `<html data-page="頁面 key">`，例如財報是行事曆、ETF研究與台股其他研究是研究報告。
- **無障礙**：次要文字 `--mute` 在暗色、淺色主題對底色與面板都 ≥ 4.5:1(自動測試會檢查)；全站有 `:focus-visible` 焦點框；觸控裝置與手機寬度下，按鈕、連結、輸入框、展開列至少 44px 高；尊重「減少動態效果」。
- **首頁**(`modules/home/home.js`)：白板手繪風(`components.css` 的 `.home-wb`，沿用 IG 白板圖卡的視覺：整頁是一塊有鋁框的素面白板，標題用系統字型手寫(英數字 Windows 內建的 Ink Free，中文標楷體／楷體，沒有時退回內文字型)、螢光筆畫過；卡片框線用 SVG 濾鏡 `#wbRough` 畫出手畫的抖動、用磁鐵貼著並微微歪斜(手機與減少動態時不歪)；暗色主題是深色玻璃白板；手寫箭頭、星號、底線都是 `aria-hidden` 的裝飾)。開場左邊是網站介紹(線條小圖示)，右上角是「近期話題」(其他 › 近期話題目錄頁依發布日期最新 4 則，連到各話題與目錄頁)，下面是縮小的今天大盤(加權指數收盤、漲跌與近 60 日迷你 K 線，K 線高 42px，公開的 indices 資料集)；接著是「近期更新」(每則是區塊色手畫框的小卡片；`NEWS` 陣列，手動維護：只列新的研究或策略，新的放最上面；預設顯示 3 則，展開後最多 10 則，沒有單一頁面可連的不給連結)；再來是各區塊的入口，套用各自的主題色與圖樣；最後的「研究重點」列出目錄頁項目的 `summary`(所有人都看得到，不公開的策略不列)。
- **策略頁**：低波動選股、事件型策略(tw-strategy.js 的 eventStrat)、S&P500 季度換股也照研究報告的結構(先講結論 → 研究目的 → 資料處理 → 研究方法 → 四、實證結果與分析 → 五、結論；事件型另有六、延伸：最近的訊號)；先講結論與結論由網頁依回測數字產生。章節標題在面板之間用 `<h2 class="sec-h">`。
- **字型**：用 CSS 變數 `--font-body`(內文，中文優先的 Noto Sans TC)、`--font-display`(標題，Space Grotesk)、`--font-num`(數字)，不要直接寫字型名稱；數字預設等寬(`tabular-nums`)。canvas 圖表的座標字用 IBM Plex Mono。
- **研究報告**：結構見 CLAUDE.md「研究報告」；報告是 Markdown(資料集的 `report`)時，開頭的 `> ` 引言就是先講結論(樣式 `.doc blockquote`)；直接寫在頁面裡的研究(ARKK、單筆 vs 定期定額)用 `<blockquote>` 與 `<h3 class="md-h2">` 照同樣的結構寫。
- **報告 Markdown 的表格**(`LT.mdTables`)：包進 `.tablewrap`(放不下就左右捲動)；看得到的字 ≤ 12 個的格子不換行(`nw`)，較長的至少 8 個字寬。有格子是一整段說明(> 60 個字，例如國安基金報告的「時空背景」)的表格標 `md-stack`：**只在手機(≤ 640px)**把每一列改成卡片，短的格子前面加欄名排在上面，長的說明佔滿整行(只有一欄長說明時不顯示它的欄名)；電腦版仍是一般表格。
- **分享研究**：目錄頁的單一內容(研究、策略)在頁首有「分享」按鈕(app.js 的 `share`；登入的會員才有，要密碼的策略沒有)，呼叫 `POST api/share`(`functions/api/share.ts`)產生專屬連結 `/s/<8 碼代碼>`(同一個人分享同一份報告是同一個連結，存在 D1 的 `share_links`)。手機用系統分享選單，電腦複製連結。
  打開連結(`functions/s/[code].ts`)：點開次數 +1(社群網站抓預覽不算)、存 `lt_ref` cookie(30 天)、轉到報告頁；沒登入的人看得到上半部，完整報告的位置是登入提示。登入後看報告時，`api/track` 依 `lt_ref` 記到 `share_views`(誰、看了幾次；分享的人自己不算)。後台「分享紀錄」列出誰分享了哪份報告、點開次數、登入後看的人與新會員(點了連結才第一次登入)。`_routes.json` 已包含 `/s/*`。
- **IG 圖卡**：`node scripts/share/make-share.mjs [研究 key …]`，在本機開網站並截出圖卡；新增研究時在 `scripts/share/ig-topics.mjs` 加一筆。
- **報告 Markdown 的圖**：寫成 `![說明](<報告>/檔名.png)`(`<報告>` = md 檔名，例如 `rev_drop/cum_return.png`；同一個資料夾的報告圖檔名重複也不會互蓋)。網頁不用 PNG：遇到這行就依 JSON 重畫(只看檔名，各頁面的 `figs` / `drawFigs`)。要在 VS Code、GitHub 預覽 md 時看到圖，在本機執行 `python scripts/md-figs.py [報告 …] [--local] [--light]`：用 Playwright 打開本機網頁的完整報告(請求都被攔截，不啟動伺服器；`api/me` 當作會員，資料預設讀 data 分支上已發佈的版本，`--local` 改用本機 `web/data`；處置股策略的密碼從 `private_strategies.py` 讀進 sessionStorage，不寫進檔案)，把每張圖截成 PNG 放在 md 旁邊的 `<報告>/`，不進版控(`.gitignore`)，重跑時覆蓋、報告不再用到的圖會刪掉。新增研究報告時在 `md-figs.py` 的 `REPORTS` 加一筆(md 路徑 → 網址)，`tests/site.test.mjs` 會檢查。
- **圖表**：用 `LTChart.line` / `LTChart.bars`(選項見 `chart.js` 開頭註解；垂直參考線 `refX` 與區間底色 `bandX` 的標籤會自動錯開，靠右邊界時放到線的左邊；長條圖類別太多時刻度文字斜放 45°，還太擠就改直排；滑鼠提示依左右空間決定放哪邊，都放不下就拆兩行)，顏色用 CSS 變數，主題切換不用重畫。累積報酬、資產這類跨好幾個數量級的圖用 `LTChart.line(el, log => ({ … }))`(傳函式)：一律用對數刻度(呼叫時 log = true)，全站統一，不提供「對數｜一般」切換。
- **公式**：KaTeX 已全域載入，`katex.renderToString('\\sigma^2')`。

## 自動測試

`npm test`(Node 內建的 node:test，第一次先 `npm install`)，部署前 GitHub Actions 也會跑，沒過就不部署：

- `tests/site.test.mjs`：在 Node 裡載入全部頁面程式(`scripts/site-map.mjs`，假的瀏覽器環境)，檢查都註冊得起來、網址不重複、目錄頁的項目有 `run()`、`topics` 格式；`access.json` 的會員與後台程式都存在且不寫在 index.html、訪客載入的程式只註冊訪客區塊、每個頁面程式都有被載入；`<script>` 都加 defer、沒有 CDN 與外部腳本、沒有殘留的 `#/` 舊網址。
- `tests/build.test.mjs`：在暫存資料夾跑一次 `build-site.mjs`，檢查 `_routes.json`(精簡版不經過 functions)、精簡版拆得出來且不含完整報告、各頁 HTML 的標題與分享預覽、公開版拿掉會員檔案(保留精簡版)並改成子目錄。
- `tests/functions.test.mjs`：用 esbuild 把 `functions/` 打包後直接呼叫：別的網站來的請求 403、不回 `Access-Control-Allow-Origin: *`、會員程式與資料集訪客 401(meta.json、精簡版 brief/ 公開，編碼過的路徑繞不過)、登入後可下載、簽章不對的 cookie 視同訪客、後台程式一般會員不能下載。

新增頁面或改權限時通常不用改測試；新的規則(例如 CLAUDE.md 新增的網站原則)能自動檢查的，就加一個 test。

## 新增資料集

1. 建立 `pipeline/<資料集>/update.py`：用 `common.dataset_dir()` 取得輸出資料夾、`common.write_json()` 寫資料、最後 `common.write_meta(名稱, 來源名稱, 來源網址, 排程說明)`。
2. 複製 `.github/workflows/data-options.yml` 為 `data-<資料集>.yml`，修改名稱、排程(cron 為 UTC，台北時間減 8 小時)與 `dataset:`。
3. (網頁不顯示資料來源與更新時間，不用在網頁登記資料集。)
4. 有新的 Python 套件就加到 `pipeline/requirements.txt`。

## 選擇權的計算

- **遠期價格**：買賣權平價 $F = K + e^{rT}(C - P)$，取 $|C - P|$ 最小的履約價，不需要現貨價。
- **隱含波動率**：以結算價反推 Black-76 的 σ(二分法)，r = 1.7%。
- **30 天 IV**：各到期契約的價平 IV 換成總變異數 σ²T，在 30 天前後兩個到期日之間線性內插。
- **Put/Call 比**：成交量含一般與盤後時段；未平倉量不含當日到期契約(與期交所公布的數字一致)。
- **台指期近月**：到期日(第 3 個週三)在交易日之後、最早到期的月契約，到期當天換到下一個月份；成交量為全部月份(含盤後)，未平倉不含當日到期契約。
- **轉倉**：另存次月契約的收盤(`code2`、`c2`)與近月/次月的成交量、未平倉(`v1`、`v2`、`oi1`、`oi2`)，網頁畫出轉倉價差(次月 − 近月)與未平倉從近月移到次月的過程；次月未平倉超過近月的那天標為主力換月日。
- **結算日曆**：取自期交所的契約到期日(含假日順延)，選擇權有月選(第 3 個週三)與週選(每週三 W、週五 F)，月選與台指期同日結算。
- **期現貨價差**：在網頁端用台指期近月收盤減去加權指數收盤(indices 資料集)。
- **策略損益圖的標的部位**：以小台計(每點 50 元，與選擇權相同)，價格帶入與選擇權同月份的台指期收盤價。
- **策略**：定義在 `web/modules/option/lib.js` 的 `STRATEGIES`，新增策略只要加一筆(腳的買賣方向、口數、使用第幾個履約價、預設履約價相對價平的檔數)。

## 本機預覽

```bash
pip install -r pipeline/requirements.txt
python pipeline/indices/update.py
python pipeline/etf_upcoming/update.py
python pipeline/options/update.py
python -m http.server 8000 -d web
```

開啟 http://localhost:8000。這樣只有靜態檔、沒有後端，網頁會當作訪客(研究與策略的下半部顯示「到主站登入」；本機的 web/data 沒有精簡版，先執行 `node scripts/briefs.mjs web` 產生)，而且只能從首頁點進去(http.server 不認得 `stats/basic/8` 這類網址，在子頁面重新整理會 404)；要測登入、會員區塊與股票查詢，改用 `npm install` 後 `npm run dev`(見「會員與權限」的本機測試)。

## 手動更新資料

GitHub repo → Actions → 選擇「資料 · 指數」「資料 · 即將發行ETF」或「資料 · 選擇權」→ Run workflow。
