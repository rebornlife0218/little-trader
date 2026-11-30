"""
資料集 tw_msci：台股其他研究「MSCI 指數調整」 → web/data/tw_msci/msci.json

研究本身在本機的研究資料夾計算(MSCI 官網歷次增刪名單 × 台股日資料，還原價；超額 = 個股 − 0050)，
這裡只把研究輸出的統計表(結果/*.csv)轉成網頁用的 JSON；不發佈 csv、png 與原始股價。
報告 reports/msci.md 是研究資料夾 README 的網頁版(依 CLAUDE.md「研究報告」的結構重新編排；內文與表格的數字手寫，研究數字改變時要同步更新)。
報告裡的圖片 ![說明](msci/xxx.png) 由網頁依 JSON 重畫(tw-research.js 的 msci；md 預覽用的 PNG：scripts/md-figs.py)。
不是回測，沒有淨值。研究結果不每日更新，研究改版後手動執行：
  python pipeline/run_local.py tw_msci        (轉檔、發佈到 data 分支並重新部署)
另外成一個資料集(不放 tw_research)：tw_research 由另一台電腦每天發佈整個資料夾，放在裡面會被覆蓋。
研究資料夾預設為 ~/Desktop/ETF_PANEL/CLAUDE/其他策略/MSCI調整，可用環境變數 MSCI_DIR 指定。
"""
import os
import re
import sys
from pathlib import Path

import numpy as np
import pandas as pd

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from common import dataset_dir, write_json, write_meta  # noqa: E402

NAME = 'tw_msci'
SRC = Path(os.environ.get('MSCI_DIR', Path.home() / 'Desktop' / 'ETF_PANEL' / 'CLAUDE' / '其他策略' / 'MSCI調整'))
WINS = ['宣布前1日', '宣布後1日', '宣布後5日', '宣布後10日', '生效日當天', '生效後1日', '生效後5日', '生效後10日']
ACTS = ['納入', '剔除']


def read(name, **kw):
    return pd.read_csv(SRC / '結果' / f'{name}.csv', encoding='utf-8-sig', **kw)


def rnd(v, nd=5):
    return None if v is None or not np.isfinite(v) else round(float(v), nd)


def arr(values, nd=5):
    return [rnd(v, nd) for v in values]


def report():
    s = (HERE / 'reports' / 'msci.md').read_text(encoding='utf-8')
    return re.sub(r'^# .*\n+', '', s, count=1)                    # 第一行標題由網頁顯示


def msci():
    ev = read('事件明細', parse_dates=['生效日'])
    asof = pd.Timestamp(ev['生效日'].max())
    done = (ev['生效日'] < ev['生效日'].max()).values               # 最新一次調整還沒有生效後的資料，研究另外列
    S = read('期間超額').set_index(['動作', '期間'])
    stat, vol, n = {}, {}, {}
    for a in ACTS:
        t = S.loc[a].loc[WINS]
        stat[a] = {'avg': arr(t['平均']), 'med': arr(t['中位數']), 'win': arr(t['贏0050%'] / 100, 3), 't': arr(t['t'], 2)}
        vol[a] = arr(S.loc[a].loc[[f'成交量倍數_{w}' for w in WINS], '中位數'], 3)
        n[a] = int(t['筆數'].iloc[0])

    def path(name):
        d = read(name, dtype={'代號': str})[done]
        cols = [c for c in d.columns if c not in ('動作', 'review', '代號')]
        out = {'x': [int(c) for c in cols]}
        for a in ACTS:
            g = d[d['動作'] == a][cols]
            out[a] = arr(g.dropna().mean() * 1 if name.startswith('路徑') else g.median())
        return out

    P = read('分期間')
    pers = sorted(P['期間'].unique())
    period = {'pers': pers}
    for a in ACTS:
        g = P[P['動作'] == a].set_index(['期間', '項目'])
        period[a] = {p: arr(g.loc[p].loc[WINS, '平均']) for p in pers}
        period['n_' + a] = {p: int(g.loc[p].loc[WINS[0], '筆數']) for p in pers}
    return {
        'asof': asof.strftime('%Y-%m-%d'), 'start': '2016-02', 'wins': WINS, 'n': n, 'stat': stat, 'vol': vol,
        'pathA': path('路徑_宣布日'), 'pathE': path('路徑_生效日'), 'volE': path('成交量_生效日'), 'period': period,
        'report': report(),
    }


def main():
    out = dataset_dir(NAME)
    B = msci()
    write_json(out / 'msci.json', B)
    write_meta(NAME, 'MSCI 增刪名單與台股日資料(本機計算)', '', '不定期(研究更新時手動執行)', asof=B['asof'])
    print(f"msci：納入 {B['n']['納入']} 筆、剔除 {B['n']['剔除']} 筆(資料到 {B['asof']})")


if __name__ == '__main__':
    main()
