"""
資料集 tw_msci：台股其他研究「MSCI 指數調整」 → web/data/tw_msci/msci.json

研究本身在本機的研究資料夾計算(MSCI 官網歷次增刪名單 × 台股日資料，還原價；超額 = 個股 − 0050)，
這裡只把研究輸出的統計表(結果/*.csv)轉成網頁用的 JSON；不發佈 csv、png 與原始股價。
報告 reports/msci.md 是研究資料夾 README 的網頁版：研究資料夾在本機時由 readme_md() 轉成 CLAUDE.md「研究報告」的結構
(一～五；不放「檔案」、資料來源與「今天」)並存回 reports/msci.md，沒有研究資料夾的電腦就用 repo 裡存的這份。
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


def readme_md():
    """研究資料夾的 README → 網頁版報告(研究報告結構：一、研究目的 … 五、結論)"""
    s = (SRC / 'README.md').read_text(encoding='utf-8').replace('](圖/', '](msci/')
    s = s.split('\n## 檔案')[0].rstrip() + '\n'                   # 檔案、資料來源不放網站

    def rep(a, b):
        nonlocal s
        assert s.count(a) == 1, f'README 找不到：{a[:40]}'
        s = s.replace(a, b)
    rep('## 二、MSCI 指數是什麼', '### 1. MSCI 指數是什麼')
    rep('## 三、調整機制：什麼時候宣布、什麼時候生效', '### 2. 調整機制：什麼時候宣布、什麼時候生效')
    rep('## 四、如何調整：納入、剔除的規則', '### 3. 如何調整：納入、剔除的規則')
    # 五、資料處理與研究方法 → 二、資料處理 + 三、研究方法
    i, j = s.index('## 五、資料處理與研究方法'), s.index('## 六、實證結果與分析')
    rows = [r for r in s[i:j].split('\n') if r.startswith('| ') and not r.startswith('| 項目')]
    get = lambda k: next(r for r in rows if r.startswith(f'| {k} |'))  # noqa: E731
    name = get('名單').replace('MSCI 官網每次調整的增刪名單(Global Standard Indexes 的 Additions／Deletions PDF)', 'MSCI 每次調整公布的增刪名單(全球標準指數的台灣部分)') \
                      .replace('；英文名稱手動對到股票代號，再用 CM 的中文名稱核對', '；英文名稱逐一對到股票代號')
    head = ['| 項目 | 做法 |', '|---|---|']
    data = '\n'.join(['## 二、資料處理', '', *head, name, get('排除'), get('股價'), ''])
    meth = '\n'.join(['## 三、研究方法', '', *head, *[get(k) for k in ('超額', '期間', '成交量倍數', '交易', '做多、做空', '成本')], ''])
    s = s[:i] + data + '\n' + meth + '\n' + s[j:]
    rep('## 六、實證結果與分析', '## 四、實證結果與分析')
    s = re.sub(r'\n## 七、目前：', '\n### 6. 目前：', s)
    rep('## 八、結論', '## 五、結論')
    s = re.sub(r'，?\d+/\d+ 的收盤價、成交量取自證交所、櫃買中心當天的個股日成交資訊\(程式的資料只到 \d+/\d+\)，用原始收盤價', '，用原始收盤價', s)
    for w in ('今天', 'CM', '證交所', '官網'):
        assert w not in s, f'網頁版報告不能有「{w}」：' + next(ln for ln in s.split('\n') if w in ln)
    return s


def report():
    p = HERE / 'reports' / 'msci.md'
    if (SRC / 'README.md').exists():
        p.write_text(readme_md(), encoding='utf-8')
    return re.sub(r'^# .*\n+', '', p.read_text(encoding='utf-8'), count=1)   # 第一行標題由網頁顯示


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
    # 交易(宣布後做多、生效日當天以後做空；扣成本)：勝率、每筆平均、每筆中位數、同期間買 0050 的平均
    T = read('交易').assign(期間=lambda d: d['做法'].str.replace('交易_', '')).set_index(['動作', '期間'])
    trade = {'wins': WINS[1:]}
    for a in ACTS:
        t = T.loc[a].loc[WINS[1:]]
        trade[a] = {'win': arr(t['勝率%'] / 100, 3), 'avg': arr(t['每筆平均']), 'med': arr(t['每筆中位數']), 'b0050': arr(t['0050平均']),
                    'n': [int(v) for v in t['筆數']]}
    return {
        'asof': asof.strftime('%Y-%m-%d'), 'start': '2016-02', 'wins': WINS, 'n': n, 'stat': stat, 'vol': vol,
        'pathA': path('路徑_宣布日'), 'pathE': path('路徑_生效日'), 'volE': path('成交量_生效日'), 'period': period, 'trade': trade,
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
