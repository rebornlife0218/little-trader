"""
美股 23 小時交易：美股各時段換成台灣時間(冬令)，和台股、台指期對照的手繪風靜態圖(同 FCN 的流程圖 web/assets/img/fcn-flow.svg 的畫法)。
用法：python scripts/figs/us23h-hours.py   → web/assets/img/us23h-hours.svg(近期話題 other/topics/us23h 的文章 web/content/topics/us23h.md 引用)
寫文章時參考的報導在同一個資料夾的 us23h-參考資料.md(網頁不寫資料來源，不放進文章)。
時段(台灣時間，冬令)：美東 21:00～04:00 夜盤 = 台灣 10:00～17:00；夏令全部提早 1 小時。
"""
import random
from pathlib import Path

W, H = 900, 470
X0, X1 = 118, 872                     # 0 點與 24 點的 x
FONT = "'jf-openhuninn','Kaiti TC','DFKai-SB','KaiTi','標楷體',cursive"
INK, DIM = '#2d3748', '#5a6577'
rnd = random.Random(23)
x = lambda h: X0 + (X1 - X0) * h / 24
out = []


def text(tx, ty, s, size=14, fill=INK, anchor='middle', weight=None):
    w = f' font-weight="{weight}"' if weight else ''
    out.append(f'<text x="{tx:.1f}" y="{ty:.1f}" font-family="{FONT}" font-size="{size}" fill="{fill}" '
               f'text-anchor="{anchor}" dominant-baseline="central"{w}>{s}</text>')


def wobble(pts, amp=1.2):
    return [(px + rnd.uniform(-amp, amp), py + rnd.uniform(-amp, amp)) for px, py in pts]


def rough_line(a, b, stroke=INK, width=1.6, n=8, amp=1.0, dash=None):
    for _ in range(2):          # 畫兩次、每次抖一點，像白板筆描了兩遍
        pts = wobble([(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(n + 1)], amp)
        d = 'M' + ' L'.join(f'{px:.1f},{py:.1f}' for px, py in pts)
        da = f' stroke-dasharray="{dash}"' if dash else ''
        out.append(f'<path d="{d}" fill="none" stroke="{stroke}" stroke-width="{width}" stroke-linecap="round"{da} opacity="0.9"/>')


def rough_rect(x0, y0, x1, y1, fill, stroke=INK, hatch=False):
    edge = lambda a, b, n: [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(n)]
    nx = max(2, int((x1 - x0) / 24))
    poly = wobble(edge((x0, y0), (x1, y0), nx) + edge((x1, y0), (x1, y1), 2) + edge((x1, y1), (x0, y1), nx) + edge((x0, y1), (x0, y0), 2), 1.0)
    out.append('<path d="M' + ' L'.join(f'{px:.1f},{py:.1f}' for px, py in poly) + f' Z" fill="{fill}"/>')
    if hatch:                   # 斜線：暫停交易
        k = x0 - (y1 - y0)
        while k < x1:
            a, b = (max(k, x0), y1 - max(0, x0 - k)), (min(k + (y1 - y0), x1), y0 + max(0, k + (y1 - y0) - x1))
            out.append(f'<line x1="{a[0]:.1f}" y1="{a[1]:.1f}" x2="{b[0]:.1f}" y2="{b[1]:.1f}" stroke="{DIM}" stroke-width="1.2" opacity="0.7"/>')
            k += 8
    for a, b in [((x0, y0), (x1, y0)), ((x1, y0), (x1, y1)), ((x1, y1), (x0, y1)), ((x0, y1), (x0, y0))]:
        rough_line(a, b, stroke, 1.5, n=max(2, int(abs(b[0] - a[0] + b[1] - a[1]) / 30)), amp=0.9)


def seg(h0, h1, y, label, fill, sub=None, hatch=False, size=14, bold=False):
    rough_rect(x(h0), y, x(h1), y + 40, fill, hatch=hatch)
    if label:
        text((x(h0) + x(h1)) / 2, y + (13 if sub else 20), label, size, weight='600' if bold else None)
    if sub:
        text((x(h0) + x(h1)) / 2, y + 29, sub, 11, DIM)


out.append(f'<rect width="{W}" height="{H}" fill="#fffdf7"/>')
text(20, 28, '美股 23 小時交易，換成台灣時間(冬令)', 22, anchor='start', weight='600')
text(20, 56, '美股新增的夜盤，剛好疊在台股盤中與台指期夜盤的開頭', 13, DIM, anchor='start')

# 重疊的時段：螢光筆底色
ov0, ov1 = x(10), x(13.5)
out.append(f'<rect x="{ov0:.1f}" y="92" width="{ov1 - ov0:.1f}" height="262" fill="#fde047" opacity="0.28"/>')

# 列標題
ROWS = [(108, '美股'), (188, '台股'), (268, '台指期')]
for y, name in ROWS:
    text(62, y + 20, name, 17, anchor='middle', weight='600')

U, T, F = ROWS[0][0], ROWS[1][0], ROWS[2][0]
seg(0, 5, U, '正規盤', '#bfdbfe', '～05:00')
seg(5, 9, U, '盤後', '#e2e8f0', '05:00～09:00')
seg(9, 10, U, '', '#f1f5f9', hatch=True)
seg(10, 17, U, '夜盤(新增)', '#fde68a', '10:00～17:00', size=16, bold=True)
seg(17, 22.5, U, '盤前', '#e2e8f0', '17:00～22:30')
seg(22.5, 24, U, '正規盤', '#bfdbfe', '22:30～')
seg(9, 13.5, T, '台股盤中', '#c7d2fe', '09:00～13:30')
seg(0, 5, F, '夜盤', '#e9d5ff', '～05:00')
seg(8.75, 13.75, F, '日盤', '#e9d5ff', '08:45～13:45')
seg(15, 24, F, '夜盤', '#e9d5ff', '15:00～隔天 05:00')

# 暫停的說明(在格子上方)
text(x(9.5), 98, '全部暫停', 11, DIM)

# 時間軸
AY = 336
rough_line((X0, AY), (X1, AY), INK, 1.6, n=30, amp=0.6)
for h in range(0, 25, 3):
    rough_line((x(h), AY - 5), (x(h), AY + 5), INK, 1.4, n=2, amp=0.3)
    text(x(h), AY + 18, f'{h:02d}:00' if h < 24 else '24:00', 12, DIM)
text(X1, AY + 36, '台灣時間', 12, DIM, anchor='end')

# 說明：重疊 3.5 小時(箭頭指向螢光筆區)；夏令時間的提醒；圖例
cx = (ov0 + ov1) / 2
text(20, 402, '台股開盤時，美股也在交易：重疊 3.5 小時', 15, anchor='start', weight='600')
rough_line((356, 396), (cx - 6, 360), INK, 1.8, n=6, amp=0.8)
rough_line((cx - 6, 360), (cx - 19, 361), INK, 1.8, n=2, amp=0.3)
rough_line((cx - 6, 360), (cx - 13, 371), INK, 1.8, n=2, amp=0.3)
text(20, 428, '夏令時間(3 月中～11 月初)全部提早 1 小時：', 12.5, DIM, anchor='start')
text(20, 448, '夜盤變成 09:00～16:00，和台股整個盤中重疊', 12.5, DIM, anchor='start')
rough_rect(650, 394, 676, 412, '#f1f5f9', hatch=True)
text(684, 403, '每天暫停 1 小時', 12.5, DIM, anchor='start')
rough_rect(650, 424, 676, 442, '#fde68a')
text(684, 433, '這次新增的夜盤', 12.5, DIM, anchor='start')

svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">\n' + '\n'.join(out) + '\n</svg>\n'
p = Path(__file__).resolve().parents[2] / 'web' / 'assets' / 'img' / 'us23h-hours.svg'
p.write_text(svg, encoding='utf-8')
print(p)
