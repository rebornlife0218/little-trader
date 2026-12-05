/* 股票 · 台股：舊網址轉址。隔日沖已搬到台股策略目錄頁的「隔日沖」分組(tw-strategy.js)，舊網址 stock/daytrade-overnight 轉到策略頁 */
LT.register({ section: 'stock', key: 'daytrade-overnight', name: '隔日沖', hidden: true, redirect: true,
  mount() { LT.go('stock/tw-strategy', { replace: true }); } });
