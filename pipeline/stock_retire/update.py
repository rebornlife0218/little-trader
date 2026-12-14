"""存股退休計算機的資料檔(資料集 stock_retire)：本機 PostgreSQL 的 cm.tw_daily(ETF 收盤價)、cm.tw_etf_dividend(配息與配息來源)、
以及網站 indices 資料集的加權報酬指數(TAIEX_TR.json，證交所，含現金股利再投入，2003 起；讀 data 分支最新版，讀不到才用本機 web/data/indices/)。

輸出 web/data/stock_retire/：
  list.json        可選的 ETF：代號、名稱、上市日、最新收盤、近 12 個月配息、配息次數、是否債券 ETF
  stock/<代號>.json  單檔：日期、收盤價(已調整分割，以目前的股數為準)、配息(除息日、發放日、每股金額、五種來源占比)、分割紀錄
  taiex.json       加權報酬指數(含息)收盤，回測的比較基準
個股(上市櫃普通股，4 碼代號、近兩週有成交)：也寫在 stock/<代號>.json(stock: true)，只放 2014 年以後；日期改成 d0(第一天)＋ dd(和前一筆差幾天)，前端載入時還原成 d。
  股利用 cm.tw_dividend_policy(Seeking_Alpha 的 CM_股利政策)：div = 現金股利(除息日、領息日期、每股元、來源 [盈餘配息%, 0, 0, 公積配息%, 0]，
  公積配息當免稅)；sd = 配股 [除權日, 每股配幾股 = 股票股利(元) ÷ 面額 10 元]，前端在除權日把股數加上去。含已公告、還沒除息的。
  同一檔同一天有兩筆的(舊資料，極少)留年季較新的那筆。ETF 的配息一律用 cm.tw_etf_dividend(CM_ETF配息)。
分割：收盤價單日變成 1/n 或 n 倍(n = 2～30)視為分割或反分割，之前的股價與每股配息都除以 n，股數就和現在一致。
本機排程每天執行(run_local.py)；手動：python pipeline/run_local.py stock_retire
"""
import bisect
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
PAR = 10.0   # 股票面額(元)：股票股利(元) ÷ 面額 = 每股配幾股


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
        dates = list(pd.to_datetime(g['d']))   # 先轉成 list：逐筆取 pandas Series 的值很慢(每天排程跑，原本 2 千檔要十幾分鐘)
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
        last_d = dates[-1]
        t12 = [x for x in divs if last_d - timedelta(days=365) < pd.Timestamp(x[0]) <= last_d]
        bond = code.endswith('B')
        write_json(out / 'stock' / f'{code}.json', {
            'code': code, 'name': name, 'bond': bond,
            'd': [x.strftime('%Y-%m-%d') for x in dates], 'c': [round(v, 4) for v in adj],
            'div': divs, 'splits': [[s, round(f, 6)] for s, f in splits]})
        lst.append({'code': code, 'name': name, 'first': dates[0].strftime('%Y-%m-%d'),
                    'close': round(adj[-1], 4), 'div12': round(sum(x[2] for x in t12), 4), 'n12': len(t12), 'bond': bond})

    # ---- 個股 ----
    with pg_connect() as c:
        sp = pd.read_sql('select "股票代號" code, "日期" d, "收盤價" c, "還原收盤價" a from cm.tw_daily '
                         'where "日期" >= %(f)s and "收盤價" > 0 and "股票代號" ~ %(pat)s '
                         'and "股票代號" in (select distinct "股票代號" from cm.tw_daily where "日期" >= %(r)s) order by 1, 2',
                         c, params={'pat': '^[1-9][0-9]{3}$', 'f': STOCK_FROM, 'r': asof - timedelta(days=14)})
        nm = pd.read_sql('select distinct on ("股票代號") "股票代號" code, "股票名稱" name from cm.tw_company_info '
                         'order by "股票代號", "年度" desc', c)
        pol = pd.read_sql('select "股票代號" code, "年季" yq, "除息日"::date ex, "領息日期"::date pay, "現金股利合計(元)" cash, '
                          '"盈餘配息(元)" e, "公積配息(元)" r, "除權日"::date exr, "股票股利合計(元)" sd '
                          'from cm.tw_dividend_policy where "股票代號" ~ %(pat)s and (coalesce("除息日", "除權日") >= %(f)s)',
                          c, params={'pat': '^[1-9][0-9]{3}$', 'f': STOCK_FROM})
    # 現金股利與配股各自整理；同一檔同一天兩筆的留年季較新的
    cd = pol[pol['ex'].notna() & (pol['cash'] > 0)].sort_values('yq').drop_duplicates(['code', 'ex'], keep='last')
    sdv = pol[pol['exr'].notna() & (pol['sd'] > 0)].sort_values('yq').drop_duplicates(['code', 'exr'], keep='last')
    cash_by = {k: g for k, g in cd.groupby('code')}
    sd_by = {k: g for k, g in sdv.groupby('code')}
    if not len(cd):
        raise RuntimeError('cm.tw_dividend_policy 沒有個股現金股利資料(cm_sync 有同步 CM_股利政策 嗎？)')
    snames = dict(zip(nm['code'], nm['name']))
    ns = 0
    for code, g in sp.groupby('code'):
        g = g.reset_index(drop=True)
        cl = g['c'].astype(float).tolist()
        dates = list(pd.to_datetime(g['d']))   # 先轉成 list：逐筆取 pandas Series 的值很慢(每天排程跑，原本 2 千檔要十幾分鐘)
        gs = sd_by.get(code)
        exr_days = set() if gs is None else {pd.Timestamp(x) for x in gs['exr']}
        splits = []
        for i in range(1, len(cl)):
            f = split_factor(cl[i - 1], cl[i])
            if f and dates[i] not in exr_days:   # 配股造成的價格跳動不是分割
                splits.append((dates[i], f))
        fac = [1.0] * len(cl)
        for sd, f in splits:
            for i in range(len(cl)):
                if dates[i] < sd:
                    fac[i] *= f
        ds = [x.strftime('%Y-%m-%d') for x in dates]
        def fac_at(d):   # 分割前的金額換成現在的股數口徑：除息日(或之後第一個交易日)的累積分割倍數；未來的除息日 = 1
            k = bisect.bisect_left(dates, pd.Timestamp(d))
            return fac[k] if k < len(fac) else 1.0

        def src(x):   # 來源占比：盈餘配息當股利所得、公積配息當免稅(放在「資本利得」那格)
            e, r = (0.0 if pd.isna(v) else float(v) for v in (x.e, x.r))
            if e + r <= 0:
                return [100, 0, 0, 0, 0]
            return [round(100 * e / (e + r), 2), 0, 0, round(100 * r / (e + r), 2), 0]
        gc = cash_by.get(code)
        divs = [] if gc is None else [
            [str(x.ex), None if pd.isna(x.pay) else str(x.pay), round(float(x.cash) / fac_at(x.ex), 4),
             src(x)]
            for x in gc.itertuples(index=False)]
        sds = [] if gs is None else [[str(x.exr), round(float(x.sd) / PAR, 6)] for x in gs.itertuples(index=False)]
        adj = [round(v / f, 2) for v, f in zip(cl, fac)]
        name = snames.get(code, code)
        dd = [(dates[i] - dates[i - 1]).days for i in range(1, len(dates))]
        write_json(out / 'stock' / f'{code}.json', {
            'code': code, 'name': name, 'bond': False, 'stock': True, 'd0': ds[0], 'dd': dd, 'c': adj,
            'div': divs, 'sd': sds, 'splits': [[sd.strftime('%Y-%m-%d'), round(f, 6)] for sd, f in splits]})
        last_d = dates[-1]
        t12 = [x for x in divs if last_d - timedelta(days=365) < pd.Timestamp(x[0]) <= last_d]
        lst.append({'code': code, 'name': name, 'first': ds[0], 'close': adj[-1],
                    'div12': round(sum(x[2] for x in t12), 4), 'n12': len(t12), 'bond': False, 'stock': True})
        ns += 1

    write_json(out / 'list.json', {'asof': asof.strftime('%Y-%m-%d') if hasattr(asof, 'strftime') else str(asof),
                                   'list': sorted(lst, key=lambda x: x['code'])})
    write_json(out / 'taiex.json', load_tr())
    write_meta(NAME, 'CM(本機 PostgreSQL：ETF 配息 cm.tw_etf_dividend、個股股利 cm.tw_dividend_policy)、臺灣證券交易所(加權報酬指數)', '', '每天(本機排程)', etfs=len(lst) - ns, stocks=ns)
    print(f'ETF {len(lst) - ns} 檔、個股 {ns} 檔，資料到 {asof}；分割調整：'
          + ', '.join(f'{x["code"]}' for x in lst if json.loads((out / "stock" / f"{x['code']}.json").read_text(encoding="utf-8"))['splits']))
    for w in warn:
        print('注意：', w)


if __name__ == '__main__':
    main()
