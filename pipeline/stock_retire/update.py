"""存股退休計算機的資料檔(資料集 stock_retire)：本機 PostgreSQL 的 cm.tw_daily(ETF 收盤價)、cm.tw_etf_dividend(配息與配息來源)、
以及網站 indices 資料集的加權報酬指數(TAIEX_TR.json，證交所，含現金股利再投入，2003 起；讀 data 分支最新版，讀不到才用本機 web/data/indices/)。

輸出 web/data/stock_retire/：
  list.json        可選的 ETF：代號、名稱、上市日、最新收盤、近 12 個月配息、配息次數、是否債券 ETF
  stock/<代號>.json  單檔：日期、收盤價(已調整分割，以目前的股數為準)、配息(除息日、發放日、每股金額、五種來源占比)、分割紀錄
  taiex.json       加權報酬指數(含息)收盤，回測的比較基準
個股(上市櫃普通股，4 碼代號、近兩週有成交)：也寫在 stock/<代號>.json(stock: true)，只放 2014 年以後；日期改成 d0(第一天)＋ dd(和前一筆差幾天)，前端載入時還原成 d。
  本機資料庫沒有個股股利表，配息用 tw_daily 的 還原收盤價 ÷ 收盤價 在除權息日的變化推回：每股 = 前一日收盤 ×(1 − 前一日比值 ÷ 當日比值)；
  配股也會被換算成等值的現金配息(總報酬不變)；發放日不知道(前端用除息日 + 25 天)，來源一律當股利所得。
分割：收盤價單日變成 1/n 或 n 倍(n = 2～30)視為分割或反分割，之前的股價與每股配息都除以 n，股數就和現在一致。
只在本機手動執行：python pipeline/stock_retire/update.py
"""
import json
import sys
from datetime import timedelta
from pathlib import Path

import pandas as pd
import requests

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from common import DATA, REPO, dataset_dir, pg_connect, write_json, write_meta  # noqa: E402

NAME = 'stock_retire'
ETF_NAMES = Path.home() / '.cache' / 'little-trader' / 'etf_names.json'
SRC = ['股利所得占比(%)', '利息所得占比(%)', '收益平準金占比(%)', '已實現資本利得占比(%)', '其他所得占比(%)']
RATIOS = [(n, float(n)) for n in range(2, 31)] + [(f"1/{n}", 1 / n) for n in range(2, 31)]


def split_factor(prev, cur):
    """收盤價 prev → cur 是不是分割：回傳 n(舊股價 ÷ n = 新口徑)，不是分割回傳 None。"""
    r = prev / cur
    if 0.5 < r < 2:
        return None
    f = min((f for _, f in RATIOS), key=lambda f: abs(r / f - 1))   # 最接近的倍數
    return f if abs(r / f - 1) < 0.12 else None


def load_tr():
    """加權報酬指數：先讀 data 分支(每天更新)，失敗才用本機 web/data/indices/TAIEX_TR.json。"""
    try:
        r = requests.get(f'https://raw.githubusercontent.com/{REPO}/data/indices/TAIEX_TR.json', timeout=30)
        r.raise_for_status()
        tr = r.json()
    except Exception as e:  # noqa: BLE001
        print(f'讀 data 分支的 TAIEX_TR.json 失敗({e!r})，改用本機檔', file=sys.stderr)
        tr = json.loads((DATA / 'indices' / 'TAIEX_TR.json').read_text(encoding='utf-8'))
    return {'d': tr['d'], 'c': tr['c']}


STOCK_FROM = '2014-01-01'


def stock_divs(c, a, dates):
    """由收盤價 c 與還原收盤價 a 推回每次除權息的每股金額：[(日期, 金額)]。
    比值隔天又變回來(資料暫時沒更新)的跳過；變大(負的配息)或一次超過股價一半(減資、分割)的也跳過。"""
    r = [x / y if x and y else None for x, y in zip(a, c)]
    q = [None] + [r[i - 1] / r[i] if r[i] and r[i - 1] else None for i in range(1, len(r))]
    out, skip = [], set()
    for i in range(1, len(q)):
        if q[i] is None or abs(q[i] - 1) < 5e-4 or i in skip:
            continue
        if i + 1 < len(q) and q[i + 1] and abs(q[i] * q[i + 1] - 1) < 5e-4:
            skip.add(i + 1)
            continue
        d = c[i - 1] * (1 - q[i])
        if 0 < d < 0.5 * c[i - 1]:
            out.append((dates[i], d))
    return out


def rnd(v, nd):
    return None if v is None or pd.isna(v) else round(float(v), nd)


def main():
    out = dataset_dir(NAME)
    (out / 'stock').mkdir(exist_ok=True)
    names = {k: v[0] for k, v in json.loads(ETF_NAMES.read_text(encoding='utf-8')).items()} if ETF_NAMES.exists() else {}
    with pg_connect() as c:
        last = pd.read_sql('select max("日期") d from cm.tw_etf_nav', c)['d'][0]
        codes = pd.read_sql('select distinct "股票代號" code from cm.tw_etf_nav where "日期" >= %(d)s', c,
                            params={'d': last - timedelta(days=14)})['code'].tolist()
        px = pd.read_sql('select "股票代號" code, "日期" d, "收盤價" c from cm.tw_daily '
                         'where "股票代號" = any(%(c)s) and "收盤價" > 0 order by 1, 2', c, params={'c': codes})
        dv = pd.read_sql(f'select "股票代號" code, "股票名稱" name, "除息日"::date ex, "收益分配發放日"::date pay, '
                         f'"每單位配發金額(元)" amt, {", ".join(chr(34) + s.replace("%", "%%") + chr(34) for s in SRC)} '
                         'from cm.tw_etf_dividend where "股票代號" = any(%(c)s) order by 1, 3', c, params={'c': codes})

    lst, warn = [], []
    asof = px['d'].max()
    for code, g in px.groupby('code'):
        g = g.reset_index(drop=True)
        if g['d'].iloc[-1] < asof - timedelta(days=30):
            continue   # 已經很久沒有成交
        cl = g['c'].astype(float).tolist()
        dates = pd.to_datetime(g['d'])
        splits, fac = [], [1.0] * len(cl)
        for i in range(1, len(cl)):
            f = split_factor(cl[i - 1], cl[i])
            if f:
                splits.append((dates[i].strftime('%Y-%m-%d'), f))
            elif not 0.5 < cl[i - 1] / cl[i] < 2:
                warn.append(f'{code} {dates[i]:%Y-%m-%d} 收盤 {cl[i - 1]} → {cl[i]}，不像分割，沒有調整')
        cum = 1.0
        for sd, f in reversed(splits):   # 由後往前，分割日以前的價格除以累積倍數
            cut = pd.Timestamp(sd)
            for i in range(len(cl)):
                if dates[i] < cut:
                    fac[i] = fac[i] * f
        adj = [v / f for v, f in zip(cl, fac)]
        d = dv[dv['code'] == code]
        divs = []
        for r in d.itertuples(index=False):
            f = 1.0
            for sd, sf in splits:
                if pd.Timestamp(r.ex) < pd.Timestamp(sd):
                    f *= sf
            src = [rnd(getattr(r, f'_{5 + k}'), 2) for k in range(5)]
            divs.append([str(r.ex), None if pd.isna(r.pay) else str(r.pay), rnd(r.amt / f, 5),
                         None if all(s is None for s in src) else src])
        name = names.get(code) or (d['name'].iloc[-1] if len(d) else code)
        last_d = dates.iloc[-1]
        t12 = [x for x in divs if last_d - timedelta(days=365) < pd.Timestamp(x[0]) <= last_d]
        bond = code.endswith('B')
        write_json(out / 'stock' / f'{code}.json', {
            'code': code, 'name': name, 'bond': bond,
            'd': [x.strftime('%Y-%m-%d') for x in dates], 'c': [round(v, 4) for v in adj],
            'div': divs, 'splits': [[s, round(f, 6)] for s, f in splits]})
        lst.append({'code': code, 'name': name, 'first': dates.iloc[0].strftime('%Y-%m-%d'),
                    'close': round(adj[-1], 4), 'div12': round(sum(x[2] for x in t12), 4), 'n12': len(t12), 'bond': bond})

    # ---- 個股 ----
    with pg_connect() as c:
        sp = pd.read_sql('select "股票代號" code, "日期" d, "收盤價" c, "還原收盤價" a from cm.tw_daily '
                         'where "日期" >= %(f)s and "收盤價" > 0 and "股票代號" ~ %(pat)s '
                         'and "股票代號" in (select distinct "股票代號" from cm.tw_daily where "日期" >= %(r)s) order by 1, 2',
                         c, params={'pat': '^[1-9][0-9]{3}$', 'f': STOCK_FROM, 'r': asof - timedelta(days=14)})
        nm = pd.read_sql('select distinct on ("股票代號") "股票代號" code, "股票名稱" name from cm.tw_company_info '
                         'order by "股票代號", "年度" desc', c)
    snames = dict(zip(nm['code'], nm['name']))
    ns = 0
    for code, g in sp.groupby('code'):
        g = g.reset_index(drop=True)
        cl = g['c'].astype(float).tolist()
        av = [None if pd.isna(x) else float(x) for x in g['a']]
        dates = pd.to_datetime(g['d'])
        splits = []
        for i in range(1, len(cl)):
            f = split_factor(cl[i - 1], cl[i])
            if f:
                splits.append((dates[i], f))
        fac = [1.0] * len(cl)
        for sd, f in splits:
            for i in range(len(cl)):
                if dates[i] < sd:
                    fac[i] *= f
        ds = [x.strftime('%Y-%m-%d') for x in dates]
        divs = [[ex, None, round(v / fac[ds.index(ex)], 2), None] for ex, v in stock_divs(cl, av, ds)]
        adj = [round(v / f, 2) for v, f in zip(cl, fac)]
        name = snames.get(code, code)
        dd = [(dates[i] - dates[i - 1]).days for i in range(1, len(dates))]
        write_json(out / 'stock' / f'{code}.json', {
            'code': code, 'name': name, 'bond': False, 'stock': True, 'd0': ds[0], 'dd': dd, 'c': adj,
            'div': divs, 'splits': [[sd.strftime('%Y-%m-%d'), round(f, 6)] for sd, f in splits]})
        last_d = dates.iloc[-1]
        t12 = [x for x in divs if last_d - timedelta(days=365) < pd.Timestamp(x[0]) <= last_d]
        lst.append({'code': code, 'name': name, 'first': ds[0], 'close': adj[-1],
                    'div12': round(sum(x[2] for x in t12), 4), 'n12': len(t12), 'bond': False, 'stock': True})
        ns += 1

    write_json(out / 'list.json', {'asof': asof.strftime('%Y-%m-%d') if hasattr(asof, 'strftime') else str(asof),
                                   'list': sorted(lst, key=lambda x: x['code'])})
    write_json(out / 'taiex.json', load_tr())
    write_meta(NAME, 'CM(本機 PostgreSQL)、臺灣證券交易所(加權報酬指數)', '', '不定期(本機手動執行)', etfs=len(lst) - ns, stocks=ns)
    print(f'ETF {len(lst) - ns} 檔、個股 {ns} 檔，資料到 {asof}；分割調整：'
          + ', '.join(f'{x["code"]}' for x in lst if json.loads((out / "stock" / f"{x['code']}.json").read_text(encoding="utf-8"))['splits']))
    for w in warn:
        print('注意：', w)


if __name__ == '__main__':
    main()
