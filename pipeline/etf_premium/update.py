"""
資料集 etf_premium：ETF大禮包 › ETF折溢價 → web/data/etf_premium/premium.json

用本機 PostgreSQL 的 cm.tw_etf_nav(每檔 ETF 每天的淨值與收盤折溢價)重算報告裡的圖：
  by_type  近 3 年各類 ETF「收盤折溢價超過 ±1% 的天數比例」(每檔算一個比例，取各類的中位數)
  us       美股 ETF 的收盤折溢價 vs 當晚 S&P 500 漲跌(淨值用美股當晚收盤計算，台股下午收盤時還不知道)
  newlist  剛掛牌第 1 天、第 2～5 天、第 6～20 天的平均折溢價(2018 年以後掛牌的股票型 ETF)
  exdiv    除息日前 10 天到後 5 天的平均折溢價(國內市值型、高股息；除息日用證交所除權除息計算結果表，同 etf_compare)
  crash    加權指數不同漲跌日，國內股票 ETF 收盤是溢價的比例與平均折溢價
  cases    報告引用的個案(申購暫停、國外休市、2025/4/7 大跌)
分類：代號尾碼 B、C、D = 債券，L、R、U = 槓桿反向、期貨，T(平衡型)不列；其餘(全數字、K、A)依「淨值每天漲跌和加權指數的相關係數」
  分國內、國外(國內成分的淨值和台股同一天收盤計算，相關係數 ≥ 0.71；國外的低很多)，名稱有日本、韓國、世界的一律算國外；
  國內再依名稱分市值型、高股息(名稱有「息」或「收益」)、主題型，尾碼 A 是主動式。
  名稱用股票查詢同步時累積的 ETF 名稱(~/.cache/little-trader/etf_names.json，pipeline/price_query/sync.py)，早期下市的 4 檔國內 ETF 手動補。
排除明顯錯誤的資料：沒有折溢價、淨值 ≤ 0、折價 ≤ −90%(例如 008201 在 2013/6/28 的淨值多了好幾位數)。
報告 reports/premium.md 是 QuantData/ETF大禮包/ETF折溢價.md 的網頁版(圖片寫成 premium/檔名.png，由網頁依 JSON 重畫；
  premium_arbitrage.png 是手繪的套利流程圖，放在 web/assets/img/etf-premium-arbitrage.png)；內文數字手寫，資料更新時要同步改。
研究不每天更新，手動執行：python pipeline/run_local.py etf_premium
"""
import json
import re
import sys
from pathlib import Path

import numpy as np
import pandas as pd

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from common import dataset_dir, pg_connect, write_json, write_meta  # noqa: E402

NAME = 'etf_premium'
ETF_NAMES = Path.home() / '.cache' / 'little-trader' / 'etf_names.json'
MANUAL_NAMES = {'0054': '元大台商50', '0058': '富邦發達', '0059': '富邦金融', '0060': '新台灣'}   # 早期下市、名稱快取裡沒有的國內 ETF
TYPES = ['國外股票', '槓桿反向、期貨', '債券', '國內主題型', '國內市值型', '國內高股息', '國內主動式']
DOMESTIC = TYPES[3:]
CORR_MIN = 0.71
FOREIGN_NAME = re.compile(r'日本|日經|東證|韓國|KOSPI|世界')
MCAP_NAME = re.compile(r'台灣50|臺灣50|台50|中型100|MSCI台灣|摩台|臺灣加權|富櫃50|藍籌30|旗艦50|TOP50|領袖50|市值')
US_NAME = re.compile(r'美|S&P|標普|NASDAQ|納斯達克|那斯達克|道瓊|費城|FANG|MAG7|US|北美')
US_EXCLUDE = re.compile(r'特別股|地產|不動產|REITs|黃金')


def rnd(v, nd=4):
    return None if v is None or not np.isfinite(v) else round(float(v), nd)


def load():
    with pg_connect() as c:
        nav = pd.DataFrame(c.execute('SELECT "股票代號", "日期", "折溢價(%)", "淨值", "淨值漲跌幅(%)" FROM cm.tw_etf_nav').fetchall(),
                           columns=['s', 'd', 'p', 'nav', 'r'])
        idx = pd.DataFrame(c.execute('''SELECT "代號", "日期", "漲跌幅(%)" FROM cm.intl_daily WHERE "代號" IN ('#TWII', '#GSPC')''').fetchall(),
                           columns=['k', 'd', 'm'])
    nav['d'], idx['d'] = pd.to_datetime(nav['d']), pd.to_datetime(idx['d'])
    nav = nav[nav['p'].notna() & (nav['nav'] > 0) & (nav['p'] > -90)].sort_values(['s', 'd']).reset_index(drop=True)
    tw = idx[idx['k'] == '#TWII'].set_index('d')['m']
    spx = idx[idx['k'] == '#GSPC'].set_index('d')['m']
    return nav, tw, spx


def classify(nav, tw, names):
    """{代號: 類型}；類型不明(資料太少、名稱不明的國外 ETF、平衡型)的不列"""
    x = nav.join(tw.rename('m'), on='d')
    x = x[x['r'].abs() < 15]
    corr = x.groupby('s').apply(lambda g: g['r'].corr(g['m']) if len(g) >= 20 else np.nan, include_groups=False)
    out = {}
    for s, c in corr.items():
        name, suf = names.get(s, ''), s[-1] if s[-1].isalpha() else ''
        if suf in 'BCD' and suf:
            out[s] = '債券'
        elif suf in ('L', 'R', 'U'):
            out[s] = '槓桿反向、期貨'
        elif suf == 'T' or not np.isfinite(c):
            continue
        elif c < CORR_MIN or FOREIGN_NAME.search(name):
            if name:
                out[s] = '國外股票'
        elif suf == 'A':
            out[s] = '國內主動式'
        elif re.search(r'息|收益', name):
            out[s] = '國內高股息'
        elif MCAP_NAME.search(name):
            out[s] = '國內市值型'
        else:
            out[s] = '國內主題型'
    return out


def by_type(nav, kind, asof):
    """近 3 年：每檔收盤折溢價超過 ±1% 的天數比例(至少 120 天)，各類取中位數(%)"""
    w = nav[nav['d'] > asof - pd.DateOffset(years=3)]
    share = w.groupby('s').filter(lambda g: len(g) >= 120).groupby('s')['p'].apply(lambda p: (p.abs() > 1).mean() * 100)
    k = share.groupby(share.index.map(kind)).agg(['median', 'size'])
    return {'from': w['d'].min().strftime('%Y-%m-%d'), 'types': TYPES,
            'v': [rnd(k.at[t, 'median'], 2) for t in TYPES], 'n': [int(k.at[t, 'size']) for t in TYPES], 'b0050': rnd(share.get('0050'), 2)}


US_BINS = [-np.inf, -2, -1, -0.3, 0.3, 1, 2, np.inf]
US_LABELS = ['跌2%以上', '跌1～2%', '跌0.3～1%', '持平', '漲0.3～1%', '漲1～2%', '漲2%以上']


def us(nav, kind, names, spx):
    """美股 ETF(2018 年起)：收盤折溢價依當晚 S&P 500 漲跌分組的平均(%)"""
    codes = [s for s, k in kind.items() if k == '國外股票' and US_NAME.search(names.get(s, '')) and not US_EXCLUDE.search(names.get(s, ''))]
    x = nav[nav['s'].isin(codes) & (nav['d'] >= '2018-01-01')].join(spx.rename('m'), on='d').dropna(subset=['m'])
    g = x.groupby(pd.cut(x['m'], US_BINS, labels=US_LABELS), observed=False)['p']
    return {'x': US_LABELS, 'v': [rnd(v, 3) for v in g.mean()], 'obs': [int(v) for v in g.size()], 'n_etf': int(x['s'].nunique())}


def newlist(nav, kind, names):
    """2018 年以後掛牌的股票型 ETF：第 1 天、第 2～5 天、第 6～20 天的平均收盤折溢價(%)與第 1 天收在溢價的比例"""
    stock = {s for s, k in kind.items() if k in DOMESTIC or k == '國外股票'}
    first = nav.groupby('s')['d'].min()
    codes = [s for s in stock if first[s] >= pd.Timestamp('2018-01-01')]
    x = nav[nav['s'].isin(codes)].copy()
    x['k'] = x.groupby('s').cumcount() + 1
    d1 = x[x['k'] == 1]
    top = d1.nlargest(3, 'p')
    return {'x': ['第1天', '第2～5天', '第6～20天'],
            'v': [rnd(x.loc[x['k'] == 1, 'p'].mean(), 3), rnd(x.loc[x['k'].between(2, 5), 'p'].mean(), 3), rnd(x.loc[x['k'].between(6, 20), 'p'].mean(), 3)],
            'pos1': rnd((d1['p'] > 0).mean(), 3), 'n_etf': len(codes),
            'top': [[s, names.get(s, ''), rnd(p, 1)] for s, p in zip(top['s'], top['p'])]}


def exdiv(nav, kind):
    """國內市值型、高股息(2018 年起的除息)：除息日前 10 天到後 5 天的平均收盤折溢價(%)"""
    sys.path.insert(0, str(HERE.parent / 'etf_compare'))
    from update import fetch_exdiv  # noqa: E402  (etf_compare/update.py：證交所除權除息計算結果表)
    ev = fetch_exdiv('20180101')
    sys.path.pop(0)
    sys.modules.pop('update', None)
    off = list(range(-10, 6))
    rows = {t: [] for t in ('國內市值型', '國內高股息')}
    for s, t in kind.items():
        if t not in rows or s not in ev:
            continue
        g = nav[nav['s'] == s]
        D, P = g['d'].dt.strftime('%Y-%m-%d').to_numpy(), g['p'].to_numpy()
        for day, *_ in ev[s]:
            i = int(np.searchsorted(D, day))
            if i < len(D) and D[i] == day and i >= 10 and i + 5 < len(D):
                rows[t].append(P[i - 10:i + 6])
    return {'x': off, **{t: [rnd(v, 3) for v in np.mean(r, axis=0)] for t, r in rows.items()},
            'n': {t: len(r) for t, r in rows.items()}}


CR_BINS = [-np.inf, -3, -1, 1, 3, np.inf]
CR_LABELS = ['跌3%以上', '跌1～3%', '漲跌1%內', '漲1～3%', '漲3%以上']


def crash(nav, kind, tw):
    """國內股票 ETF(2008 年起)：每天先算收盤是溢價的比例與平均折溢價，再依加權指數當天漲跌分組取平均(每天權重相同)"""
    x = nav[nav['s'].map(kind).isin(DOMESTIC) & (nav['d'] >= '2008-01-01')].join(tw.rename('m'), on='d').dropna(subset=['m'])
    daily = x.groupby('d').agg(share=('p', lambda p: (p > 0).mean()), mean=('p', 'mean'), m=('m', 'first'))
    g = daily.groupby(pd.cut(daily['m'], CR_BINS, labels=CR_LABELS), observed=False)
    day = x[x['d'] == '2025-04-07']
    return {'x': CR_LABELS, 'share': [rnd(v, 3) for v in g['share'].mean()], 'mean': [rnd(v, 3) for v in g['mean'].mean()],
            'days': [int(v) for v in g.size()], 'n_etf': int(x['s'].nunique()),
            'apr7': {'taiex': rnd(tw.get(pd.Timestamp('2025-04-07')), 2), 'mean': rnd(day['p'].mean(), 2)}}


def cases(nav):
    def peak(s, a, b):
        g = nav[(nav['s'] == s) & nav['d'].between(a, b)]
        r = g.loc[g['p'].idxmax()]
        return {'s': s, 'd': r['d'].strftime('%Y-%m-%d'), 'p': rnd(r['p'], 1)}
    return {'oil': peak('00642U', '2020-03-01', '2020-04-30'), 'china': peak('00887', '2024-10-01', '2024-10-31')}


def build():
    nav, tw, spx = load()
    names = {k: (v[0] if isinstance(v, list) else v) for k, v in json.loads(ETF_NAMES.read_text(encoding='utf-8')).items()}
    names.update(MANUAL_NAMES)
    kind = classify(nav, tw, names)
    asof = nav['d'].max()
    out = {'asof': asof.strftime('%Y-%m-%d'), 'start': nav['d'].min().strftime('%Y-%m-%d'), 'n_etf': int(nav['s'].nunique()),
           'by_type': by_type(nav, kind.get, asof), 'us': us(nav, kind, names, spx), 'newlist': newlist(nav, kind, names),
           'exdiv': exdiv(nav, kind), 'crash': crash(nav, kind, tw), 'cases': cases(nav)}
    out['report'] = (HERE / 'reports' / 'premium.md').read_text(encoding='utf-8').split('\n', 1)[1].lstrip()   # 第一行標題由網頁顯示
    return out, kind


def main():
    B, kind = build()
    write_json(dataset_dir(NAME) / 'premium.json', B)
    write_meta(NAME, 'ETF 淨值與折溢價、除權除息、加權指數與 S&P 500(本機計算)', '', '不定期(手動)', asof=B['asof'])
    print(f"etf_premium：{B['start']}～{B['asof']}，{B['n_etf']} 檔；分類 {pd.Series(kind).value_counts().to_dict()}")


if __name__ == '__main__':
    main()
