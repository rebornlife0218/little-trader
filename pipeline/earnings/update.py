"""
資料集 earnings：財經行事曆(上週、本週、下週的美股財報、重要經濟數據與央行會議) → web/data/earnings/
  - 來源：Nasdaq Earnings Calendar API、Nasdaq Economic Calendar API(各每天一次請求)
  - 經濟數據只留 ECON 列出的項目(美國重要數據與 FOMC、歐洲央行、日本央行的利率會議)，時間是美東時間；
    Economic Calendar 的 date 參數回傳的是「前一天」的事件(2025/12/10 的 FOMC 要查 12/11)，所以查 D+1 當作 D 的事件
  - 川習會這類重大事件不在這裡，寫在網頁程式(web/modules/other/calendar.js 的 BIG)
  - 已公布的公司有實際 EPS 與驚喜幅度(% Surprise)；未公布的有市場預估 EPS
  - 日期以美東時間計算；盤前 BMO = 開盤(美東 9:30)前公布，盤後 AMC = 收盤(16:00)後公布
排程：.github/workflows/data-earnings.yml；本機手動：python pipeline/earnings/update.py
"""
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

import requests

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from common import dataset_dir, write_json, write_meta  # noqa: E402

DATASET = 'earnings'
API = 'https://api.nasdaq.com/api/calendar/earnings'
ECON_API = 'https://api.nasdaq.com/api/calendar/economicevents'
HEADERS = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36',
           'Accept': 'application/json, text/plain, */*', 'Origin': 'https://www.nasdaq.com', 'Referer': 'https://www.nasdaq.com/'}
NY = ZoneInfo('America/New_York')
TIME = {'time-pre-market': 'bmo', 'time-after-hours': 'amc'}
# 經濟數據：(國家, Nasdaq 的事件名稱) → (類別, 中文名稱)；類別 econ = 美國經濟數據、fomc = FOMC、cb = 歐洲央行與日本央行
ECON = {
    ('United States', 'Nonfarm Payrolls'): ('econ', '非農就業人數'),
    ('United States', 'Unemployment Rate'): ('econ', '失業率'),
    ('United States', 'Average Hourly Earnings'): ('econ', '平均時薪'),
    ('United States', 'CPI'): ('econ', 'CPI 消費者物價'),
    ('United States', 'Core CPI'): ('econ', '核心 CPI'),
    ('United States', 'PPI'): ('econ', 'PPI 生產者物價'),
    ('United States', 'Core PPI'): ('econ', '核心 PPI'),
    ('United States', 'PCE Price index'): ('econ', 'PCE 物價'),
    ('United States', 'Core PCE Price Index'): ('econ', '核心 PCE 物價'),
    ('United States', 'GDP'): ('econ', 'GDP'),
    ('United States', 'Retail Sales'): ('econ', '零售銷售'),
    ('United States', 'Core Retail Sales'): ('econ', '核心零售銷售'),
    ('United States', 'ISM Manufacturing PMI'): ('econ', 'ISM 製造業 PMI'),
    ('United States', 'ISM Non-Manufacturing PMI'): ('econ', 'ISM 服務業 PMI'),
    ('United States', 'JOLTS Job Openings'): ('econ', 'JOLTS 職缺'),
    ('United States', 'Initial Jobless Claims'): ('econ', '初領失業救濟金人數'),
    ('United States', 'Michigan Consumer Sentiment'): ('econ', '密大消費者信心'),
    ('United States', 'Fed Interest Rate Decision'): ('fomc', 'FOMC 利率決策'),
    ('United States', 'FOMC Press Conference'): ('fomc', 'Fed 主席記者會'),
    ('United States', 'FOMC Meeting Minutes'): ('fomc', 'FOMC 會議紀錄'),
    ('Euro Zone', 'Deposit Facility Rate'): ('cb', '歐洲央行利率決策(存款利率)'),
    ('Euro Zone', 'ECB Press Conference'): ('cb', '歐洲央行記者會'),
    ('Japan', 'BoJ Interest Rate Decision'): ('cb', '日本央行利率決策'),
    ('Japan', 'BoJ Press Conference'): ('cb', '日本央行記者會'),
}


def money(s):
    """'$1,234.5' / '($0.12)' / 'N/A' → float 或 None"""
    if s is None:
        return None
    s = str(s).strip().replace('$', '').replace(',', '')
    neg = s.startswith('(') and s.endswith(')')
    s = s.strip('()')
    try:
        v = float(s)
    except ValueError:
        return None
    return -v if neg else v


def fetch_day(d, retries=3):
    for i in range(retries):
        try:
            r = requests.get(API, params={'date': d.isoformat()}, headers=HEADERS, timeout=30)
            r.raise_for_status()
            data = (r.json() or {}).get('data') or {}
            return data.get('rows') or []
        except Exception as e:  # noqa: BLE001
            print(f'{d} 下載失敗({i + 1}/{retries})：{e!r}', file=sys.stderr)
            time.sleep(3 * (i + 1))
    raise RuntimeError(f'無法下載 {d} 的財報行事曆')


def fetch_econ(d, retries=3):
    """d 這天(美東)的經濟數據：API 的 date 參數回傳前一天的事件，所以查 d + 1 天"""
    for i in range(retries):
        try:
            r = requests.get(ECON_API, params={'date': (d + timedelta(days=1)).isoformat()}, headers=HEADERS, timeout=30)
            r.raise_for_status()
            rows = ((r.json() or {}).get('data') or {}).get('rows') or []
            break
        except Exception as e:  # noqa: BLE001
            print(f'{d} 經濟數據下載失敗({i + 1}/{retries})：{e!r}', file=sys.stderr)
            time.sleep(3 * (i + 1))
    else:
        raise RuntimeError(f'無法下載 {d} 的經濟數據')
    out = {}
    for row in rows:
        hit = ECON.get(((row.get('country') or '').strip(), (row.get('eventName') or '').strip()))
        if not hit:
            continue
        t = (row.get('gmt') or '').strip()
        t = t if len(t) == 5 and t[2] == ':' else None   # 美東時間 HH:MM；沒有確定時間的是 None
        if hit[1] == '日本央行利率決策':
            t = None   # Nasdaq 給的是暫定時間(例如 11:38)，日本央行公布時間不固定
        val = lambda k: (lambda v: None if not v or v == '&nbsp;' else v)((row.get(k) or '').strip())
        e = out.setdefault((hit[1], t), {'k': hit[0], 'n': hit[1], 't': t, 'v': []})
        # 同一項有兩筆(例如 CPI 的月增率與年增率)：公布值、預估、前值各存一組
        e['v'].append([val('actual'), val('consensus'), val('previous')])
    return sorted(out.values(), key=lambda e: (e['t'] or '99:99', e['n']))


def clean(row):
    cap = money(row.get('marketCap'))
    return {
        's': row.get('symbol', '').strip(),
        'n': (row.get('name') or '').strip(),
        't': TIME.get(row.get('time'), 'na'),
        'cap': int(cap) if cap else None,
        'q': row.get('fiscalQuarterEnding') or '',
        'est': money(row.get('epsForecast')),
        'nest': int(row['noOfEsts']) if str(row.get('noOfEsts', '')).isdigit() else None,
        'eps': money(row.get('eps')),
        'sur': money(row.get('surprise')),
        'ly': money(row.get('lastYearEPS')),
    }


def main():
    today = datetime.now(NY).date()
    monday = today - timedelta(days=today.weekday())
    if today.weekday() >= 5:   # 週末時「本週」指即將到來的一週
        monday += timedelta(days=7)
    weeks = {k: [(monday + timedelta(days=7 * off + i)).isoformat() for i in range(5)]
             for k, off in (('prev', -1), ('this', 0), ('next', 1))}
    days, events = {}, {}
    for d in weeks['prev'] + weeks['this'] + weeks['next']:
        day = datetime.fromisoformat(d).date()
        rows = [clean(r) for r in fetch_day(day)]
        days[d] = sorted([r for r in rows if r['s']], key=lambda r: -(r['cap'] or 0))
        time.sleep(1)
        events[d] = fetch_econ(day)
        print(f'{d}：{len(days[d])} 家財報、{len(events[d])} 項經濟數據')
        time.sleep(1)
    out = dataset_dir(DATASET)
    write_json(out / 'earnings.json', {'today': today.isoformat(), 'weeks': weeks, 'days': days, 'events': events})
    write_meta(DATASET, 'Nasdaq Earnings Calendar、Economic Calendar', 'https://www.nasdaq.com/market-activity/earnings',
               '每天 07:30、20:00(台北時間)', companies=sum(len(v) for v in days.values()),
               updated_utc=datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%MZ'))


if __name__ == '__main__':
    main()
