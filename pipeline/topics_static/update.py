"""
資料集 topics_static：其他 › 近期話題裡「不再每天更新」的研究報告 → web/data/topics_static/<話題>.json
  whosold.json  2026/11 台股暴跌，到底誰在賣？(國安基金決議後三週，2026/11/9～11/27，另列 11/30；資料到 11/30 為止，之後不再更新)
  fcn.json      銀行熱賣的 FCN 是什麼？高配息背後的風險(研究在本機 ~/Desktop/ETF_PANEL/CLAUDE/其他策略/銀行FCN：
                程式/分析.py 輸出的 網頁.json 就是 reports/fcn.json；README 去掉標題下的「FCN 是什麼」與流程圖(放在網頁上半部)、
                圖片改成 fcn/檔名.png 就是 reports/fcn.md；流程圖 圖/流程.svg 複製成 web/assets/img/fcn-flow.svg)
  xmas.json     台股、美股的聖誕行情(研究在 pipeline/其他策略/聖誕行情，本機、不進版控)
  witching.json 美股四巫日表現怎樣？(研究在 pipeline/其他策略/四巫日，本機、不進版控)
  january.json  台股、美股的元月效應(研究在 pipeline/其他策略/元月效應，本機、不進版控)
  jansector.json 1 月最強的族群，之後還會強嗎？(研究在 pipeline/其他策略/元月最強族群，本機、不進版控)
                這四份由研究資料夾的 程式/網頁.py 產生 reports/<話題>.json(圖表資料與上半部圖下解說 brief_note)和 <話題>.md
                (README 去掉先講結論下的第一張圖與解說，圖片改成 <話題>/檔名.png)

報告與圖表資料都已經算好、存在 repo 的 reports/：
  reports/<話題>.md    網頁版報告(第一行標題由這裡拿掉；圖片寫成 <報告>/檔名.png，由網頁 other/topics.js 依 JSON 重畫)
  reports/<話題>.json  圖表資料
這裡只把兩者合成一個 JSON 發佈，不重新計算。

和 topics(國安基金第 10 次護盤，每天由研究資料夾所在的電腦更新)分開成兩個資料集：
發佈時是整個資料夾替換，分開才不會被另一台電腦的每日更新蓋掉。
手動更新：python pipeline/run_local.py topics_static
"""
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from common import dataset_dir, write_json, write_meta  # noqa: E402

NAME = 'topics_static'
REPORTS = HERE / 'reports'
TOPICS = ['whosold', 'fcn', 'xmas', 'witching', 'january', 'jansector']
BANNED = ('證交所', '櫃買中心', '期交所', 'TWSE', 'TPEx', 'CM')   # 網頁不寫資料來源(CLAUDE.md)


def build(key):
    B = json.loads((REPORTS / f'{key}.json').read_text(encoding='utf-8'))
    md = re.sub(r'^# .*\n+', '', (REPORTS / f'{key}.md').read_text(encoding='utf-8'), count=1)
    bad = [w for w in BANNED if w in md]
    if bad:
        sys.exit(f'{key}：網頁版報告不該出現資料來源({"、".join(bad)})，請改 reports/{key}.md')
    if not md.lstrip().startswith('> **先講結論**'):
        sys.exit(f'{key}：報告要以「> **先講結論**」開頭')
    B['report'] = md
    return B


def main():
    out = dataset_dir(NAME)
    asof = []
    for key in TOPICS:
        B = build(key)
        write_json(out / f'{key}.json', B)
        asof.append(B['asof'])
        print(f'{key}：資料到 {B["asof"]}，報告 {len(B["report"]):,} 字')
    write_meta(NAME, '近期話題的研究報告(repo 內已算好的資料)', '', '不定期(手動)', asof=max(asof))


if __name__ == '__main__':
    main()
