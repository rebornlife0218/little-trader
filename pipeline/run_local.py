"""
本機資料集(股價來自本機 PostgreSQL，GitHub Actions 連不到)：Windows 工作排程器「LittleTrader_local」以 pythonw.exe 執行
  等 cm 同步(工作排程器 CM_PostgreSQL_Sync)跑完 → 各資料集 update.py → 發佈到 data 分支 → 觸發一次重新部署；
  股票查詢的資料(price_query)直接同步到 Cloudflare D1
用法：python pipeline/run_local.py [資料集[:參數] ...]   (預設全部本機資料集；冒號後面是傳給 update.py 的參數，逗號分隔)；記錄寫在 ~/.cache/little-trader/local.log
需要：本機 PostgreSQL 與 pgpass.conf、gh 已登入(gh auth login)；沒有 gh 時改用 git 認證管理員存的 GitHub token
(git credential fill，要有 repo、workflow 權限)發佈與觸發部署
國安基金第 10 次護盤(topics:daily)的研究資料夾在公司電腦(連得到 CM 伺服器，沒有 PostgreSQL 與 gh)，
那台由工作排程器「LittleTrader_nsf10」每天 09:30、17:30 只跑 python pipeline/run_local.py topics:daily；
分點資料沒有新的一天時不發佈、不部署

不用 Git Bash：電腦在新式待命(睡眠)時由排程喚醒執行，msys 的 bash.exe 會啟動失敗(0xC0000142)，
所以發佈的步驟(同 publish_data.sh)也改用 Python 直接呼叫 git.exe。
"""
import base64
import hashlib
import logging
import os
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
REPO = 'rebornlife0218/little-trader'
DATASETS = ['tw_strategy', 'disposition', 'tw_research:disp', 'tw_dip:live', 'etf_compare', 'stock_retire', 'topics:daily', 'price_query']
# stock_retire 存股退休計算機的股價與配息(ETF 與個股)，每天跟著更新
# tw_research:disp 每天只重跑處置股策略(策略頁要列出隔天進場的處置股)，其他台股研究不定期手動執行 run_local.py tw_research；
# 發佈時仍是整個 web/data/tw_research/ 資料夾(其他研究用本機上次算好的檔案)
# tw_dip:live 每天只更新大跌後抄底選股近期明細的報酬(研究本身由研究資料夾所在的電腦手動執行 run_local.py tw_dip)
# topics:daily 國安基金第 10 次護盤每天重跑研究資料夾再發佈，到 pipeline/topics/update.py 的 DAILY_UNTIL 為止；
# 研究資料夾(NSF10_DIR)不在這台電腦或已過期限就略過，不算失敗
# price_query 不發佈到 data 分支：pipeline/price_query/sync.py 直接寫進 Cloudflare D1(股票查詢頁)；
# wrangler.toml 還沒填 D1 的 database_id(尚未建立資料庫)時略過
TOPICS_DAILY_UNTIL = '2026-12-31'   # 同 pipeline/topics/update.py 的 DAILY_UNTIL
LOG = Path.home() / '.cache' / 'little-trader' / 'local.log'
NO_WINDOW = getattr(subprocess, 'CREATE_NO_WINDOW', 0)
log = logging.getLogger('run_local')


def run(cmd, cwd=None, env=None, check=True):
    p = subprocess.run(cmd, cwd=cwd, env=env, capture_output=True, text=True, encoding='utf-8', errors='replace',
                       creationflags=NO_WINDOW)
    out = (p.stdout + p.stderr).strip()
    if check and p.returncode:
        raise RuntimeError(f'{cmd[0]} {cmd[1] if len(cmd) > 1 else ""} 失敗({p.returncode})：{out[-1000:]}')
    return p.returncode, out


TOAST = r"""
[void][Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime]
[void][Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime]
$e = { param($s) [Security.SecurityElement]::Escape($s) }
$x = New-Object Windows.Data.Xml.Dom.XmlDocument
$x.LoadXml("<toast><visual><binding template='ToastGeneric'><text>$(& $e $env:LT_TITLE)</text><text>$(& $e $env:LT_MSG)</text></binding></visual></toast>")
$app = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe'
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($app).Show([Windows.UI.Notifications.ToastNotification]::new($x))
"""


def notify(msg):
    """失敗時跳出 Windows 通知(睡眠中錯過的會留在通知中心)；電腦沒開時由 GitHub 的「本機排程檢查」寄信"""
    env = {**os.environ, 'LT_TITLE': 'Little Trader 本機排程失敗', 'LT_MSG': f'{msg}\n記錄：{LOG}'}
    code, out = run(['powershell', '-NoProfile', '-NonInteractive', '-Command', TOAST], env=env, check=False)
    if code:
        log.warning('Windows 通知失敗：%s', out[-300:])


def wait_cm_sync(max_min=60):
    """cm 同步還在跑就等它，避免讀到一半的資料"""
    for i in range(max_min * 2):
        _, st = run(['powershell', '-NoProfile', '-Command', '(Get-ScheduledTask CM_PostgreSQL_Sync).State'], check=False)
        if st.strip() != 'Running':
            return
        if i == 0:
            log.info('cm 同步中，等待…')
        time.sleep(30)


def gh_token():
    """GitHub token：先用 gh，沒有 gh 時用 git 認證管理員存的 token"""
    if shutil.which('gh'):
        return run(['gh', 'auth', 'token'])[1]
    p = subprocess.run(['git', 'credential', 'fill'], input='protocol=https\nhost=github.com\n\n', capture_output=True, text=True,
                       creationflags=NO_WINDOW, env={**os.environ, 'GIT_TERMINAL_PROMPT': '0'})
    token = next((x[9:] for x in p.stdout.splitlines() if x.startswith('password=')), '')
    if not token:
        raise RuntimeError('沒有 gh，git 認證管理員也沒有 GitHub token')
    return token


def deploy(token):
    """觸發重新部署(deploy.yml)：有 gh 用 gh，沒有就直接呼叫 GitHub API"""
    if shutil.which('gh'):
        run(['gh', 'workflow', 'run', 'deploy.yml', '--ref', 'main', '--repo', REPO])
        return
    import requests
    r = requests.post(f'https://api.github.com/repos/{REPO}/actions/workflows/deploy.yml/dispatches', json={'ref': 'main'}, timeout=30,
                      headers={'Authorization': f'Bearer {token}', 'Accept': 'application/vnd.github+json'})
    if r.status_code != 204:
        raise RuntimeError(f'觸發部署失敗({r.status_code})：{r.text[:300]}')


def digest(ds):
    """web/data/<ds>/ 除了 meta.json 以外的內容雜湊，用來判斷資料有沒有變"""
    h = hashlib.sha256()
    for f in sorted((ROOT / 'web' / 'data' / ds).glob('*')):
        if f.is_file() and f.name != 'meta.json':
            h.update(f.name.encode() + f.read_bytes())
    return h.hexdigest()


def publish(ds, token):
    """把 web/data/<ds>/ 發佈到 data 分支(只替換該資料夾、單一 commit)，邏輯同 publish_data.sh"""
    src = ROOT / 'web' / 'data' / ds
    if not (src / 'meta.json').exists():
        raise RuntimeError(f'找不到 {src}/meta.json')
    work = Path(tempfile.mkdtemp(prefix='lt-publish-'))
    try:
        git = lambda *a, check=True: run(['git', '-C', str(work), *a], check=check)  # noqa: E731
        git('init', '-q', '-b', 'data')
        git('config', 'user.name', 'github-actions[bot]')
        git('config', 'user.email', '41898283+github-actions[bot]@users.noreply.github.com')
        git('remote', 'add', 'origin', f'https://github.com/{REPO}.git')
        # token 用 header 傳(同 actions/checkout)，不寫進網址，出錯時才不會印進記錄
        auth = ['-c', 'http.extraheader=AUTHORIZATION: basic ' + base64.b64encode(f'x-access-token:{token}'.encode()).decode()]
        for attempt in range(1, 6):
            for p in work.iterdir():
                if p.name != '.git':
                    shutil.rmtree(p) if p.is_dir() else p.unlink()
            git('read-tree', '--empty')
            base = ''
            if git(*auth, 'fetch', '-q', '--depth=1', 'origin', 'data', check=False)[0] == 0:
                base = git('rev-parse', 'FETCH_HEAD')[1]
                git('checkout', '-q', 'FETCH_HEAD', '--', '.', check=False)
            shutil.rmtree(work / ds, ignore_errors=True)
            shutil.copytree(src, work / ds)
            git('add', '-A')
            tree = git('write-tree')[1]
            commit = git('commit-tree', tree, '-m', f'data: {ds} {time.strftime("%Y-%m-%dT%H:%MZ", time.gmtime())}')[1]
            if git(*auth, 'push', '-q', 'origin', f'{commit}:refs/heads/data', f'--force-with-lease=refs/heads/data:{base}', check=False)[0] == 0:
                log.info('已發佈 %s 到 data 分支', ds)
                return
            log.info('data 分支剛被其他資料集更新，重試(%d/5)…', attempt)
            time.sleep(attempt * 5)
        raise RuntimeError('發佈失敗')
    finally:
        shutil.rmtree(work, ignore_errors=True)


def sleep_if_idle(min_idle=300):
    """排程跑完後讓電腦睡眠：使用者超過 min_idle 秒沒有動滑鼠鍵盤(沒人在用)才關閉螢幕。
    這台是新式待命(S0)，關閉螢幕就是進入睡眠，和按電源鍵一樣；不用 SetSuspendState(會變成休眠，排程也可能叫不醒)。"""
    if os.name != 'nt':
        return
    import ctypes

    class LASTINPUTINFO(ctypes.Structure):
        _fields_ = [('cbSize', ctypes.c_uint), ('dwTime', ctypes.c_uint)]
    li = LASTINPUTINFO(ctypes.sizeof(LASTINPUTINFO), 0)
    if not ctypes.windll.user32.GetLastInputInfo(ctypes.byref(li)):
        return
    idle = ((ctypes.windll.kernel32.GetTickCount() - li.dwTime) & 0xFFFFFFFF) / 1000
    if idle < min_idle:
        log.info('使用者 %d 秒前還在用電腦，不睡眠', idle)
        return
    log.info('閒置 %d 秒，關閉螢幕進入睡眠', idle)
    ctypes.windll.user32.PostMessageW(0xFFFF, 0x0112, 0xF170, 2)   # HWND_BROADCAST、WM_SYSCOMMAND、SC_MONITORPOWER、關閉


def main():
    LOG.parent.mkdir(parents=True, exist_ok=True)
    handlers = [logging.FileHandler(LOG, encoding='utf-8')]
    if sys.stdout is not None:      # pythonw 沒有 stdout
        handlers.append(logging.StreamHandler(sys.stdout))
    logging.basicConfig(level=logging.INFO, format='%(asctime)s %(message)s', handlers=handlers)
    datasets = sys.argv[1:] or DATASETS
    if not sys.argv[1:]:   # 排程(沒有指定資料集)：不論成功失敗，結束時沒人在用就讓電腦睡眠
        import atexit
        atexit.register(sleep_if_idle)
    log.info('開始：%s', '、'.join(datasets))
    python = str(Path(sys.executable).with_name('python.exe'))    # 用 pythonw 啟動時，子程序改用 python.exe
    env = {**os.environ, 'PYTHONIOENCODING': 'utf-8'}
    failed, published = [], 0
    try:
        wait_cm_sync()
        token = gh_token()
        for spec in datasets:
            ds, _, args = spec.partition(':')
            if ds == 'price_query':
                if '00000000-0000-0000-0000-000000000000' in (ROOT / 'wrangler.toml').read_text(encoding='utf-8'):
                    log.info('price_query：D1 尚未建立，略過')
                    continue
                try:
                    log.info('price_query：\n%s', run([python, str(ROOT / 'pipeline' / 'price_query' / 'sync.py')], cwd=ROOT, env=env)[1])
                except Exception as e:  # noqa: BLE001
                    log.error('price_query 失敗：%s', e)
                    failed.append(ds)
                continue
            if ds == 'topics' and 'daily' in args.split(','):
                nsf10 = Path(os.environ.get('NSF10_DIR', Path.home() / 'Desktop/ETF_PANEL/CLAUDE/其他策略/國安基金第10次護盤'))
                if time.strftime('%Y-%m-%d') > TOPICS_DAILY_UNTIL or not (nsf10 / '程式' / '抓資料.py').exists():
                    log.info('topics：研究資料夾不在這台電腦或已過每日更新期限，略過')
                    continue
            try:
                before = digest(ds)
                out = run([python, str(ROOT / 'pipeline' / ds / 'update.py'), *filter(None, args.split(','))], cwd=ROOT, env=env)[1]
                log.info('%s：\n%s', ds, out)
                if ds == 'topics' and digest(ds) == before:     # 一天跑兩次，分點資料沒有新的一天就不重新發佈、部署
                    log.info('topics：資料沒有變，不發佈')
                    continue
                publish(ds, token)
                published += 1
            except Exception as e:  # noqa: BLE001
                log.error('%s 失敗：%s', ds, e)
                failed.append(ds)
        if published:
            deploy(token)
            log.info('已觸發重新部署')
    except Exception as e:  # noqa: BLE001
        log.exception('執行失敗')
        notify(f'執行失敗：{str(e)[:150]}')
        sys.exit(1)
    if failed:
        log.error('失敗：%s', '、'.join(failed))
        notify(f'更新失敗：{"、".join(failed)}')
        sys.exit(1)
    log.info('完成')


if __name__ == '__main__':
    main()
