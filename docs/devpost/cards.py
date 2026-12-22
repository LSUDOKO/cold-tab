"""Branded pictures for the Devpost page: a frame around real screenshots, and three number cards.

Run: python3 docs/devpost/cards.py   (needs Google Chrome and ffmpeg; the fonts come from Google Fonts)
Screenshots are cropped to the app and never retouched.
"""
import pathlib, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor

HERE = pathlib.Path(__file__).parent
CHROME = 'google-chrome-stable'
HUB = (264, 46, 1290, 729)      # x, y, width, height of the app area in a 1568 px screenshot
TICKET = (280, 46, 806, 729)
FULL_TICKET = (16, 46, 975, 683)  # the pictures below were taken with the sidebar closed
FULL_HUB = (16, 46, 1110, 683)
WIDE = (16, 46, 1536, 683)

CSS = '''*{margin:0;box-sizing:border-box}html,body{width:1800px;height:1200px;overflow:hidden;background:#000}
.b{position:relative;width:1800px;height:1200px;padding:64px 80px;font-family:Outfit,sans-serif;color:#eceee7;
background:radial-gradient(1100px 700px at 12% 0%,#0f5a3c 0%,#072519 42%,transparent 75%),radial-gradient(900px 600px at 100% 100%,#0b3d2a 0%,transparent 70%),#000}
.top{display:flex;align-items:center;gap:22px;color:#b8e6cc;font:500 22px 'JetBrains Mono',monospace}
.top img{width:64px;height:64px;border-radius:15px}.top b{font:600 34px Outfit;color:#fff;letter-spacing:-.02em}.top span{margin-left:auto}
h1{margin-top:34px;font-weight:600;font-size:66px;line-height:1.06;letter-spacing:-.03em;max-width:1640px;color:#fff}
.sub{margin-top:14px;font-weight:300;font-size:32px;line-height:1.3;color:#cfe0d6;max-width:1640px}
.shot{position:absolute;left:50%;transform:translateX(-50%);bottom:58px;border-radius:20px;overflow:hidden;background:#fff no-repeat;box-shadow:0 0 0 1px rgba(184,230,204,.35),0 0 120px rgba(61,187,130,.28)}
.grid{display:grid;gap:26px;margin-top:52px}.c{border-radius:26px;padding:38px 40px;background:linear-gradient(135deg,rgba(184,230,204,.13),rgba(23,116,79,.07));border:1px solid rgba(184,230,204,.22)}
.n{font:500 86px 'JetBrains Mono',monospace;letter-spacing:-.05em;color:#8fe0b4}.a .n{color:#F5A524}.t{margin-top:12px;font-size:32px;line-height:1.28;color:#eceee7}.s{margin-top:12px;font-size:23px;color:#9fb5a9}
.foot{position:absolute;left:80px;right:80px;bottom:48px;font-size:24px;line-height:1.4;color:#9fb5a9}
.bar{display:flex;height:170px;margin-top:90px;border-radius:26px;overflow:hidden;border:1px solid rgba(184,230,204,.3);font:500 30px 'JetBrains Mono',monospace;color:#04170f}.bar div{display:flex;align-items:center;justify-content:center}'''


def page(title, sub, body, tag):
    return f'''<!doctype html><meta charset=utf-8><link rel=stylesheet href="https://fonts.googleapis.com/css2?family=Outfit:wght@300;500;600&family=JetBrains+Mono:wght@500&display=swap">
<style>{CSS}</style><div class=b><div class=top><img src="{(HERE / '../brand/icon.png').resolve().as_uri()}"><b>Cold Tab</b><span>{tag}</span></div><h1>{title}</h1><p class=sub>{sub}</p>{body}</div>'''


def shot(file, crop, room=800):
    x, y, w, h = crop
    z = min(1640 / w, room / h)
    url = (HERE / file).resolve().as_uri()
    return f'<div class=shot style="width:{w*z:.0f}px;height:{h*z:.0f}px;background-image:url({url});background-size:{1568*z:.1f}px auto;background-position:{-x*z:.1f}px {-y*z:.1f}px"></div>'


def card(n, t, s, cls=''):
    return f'<div class="c {cls}"><div class=n>{n}</div><div class=t>{t}</div><div class=s>{s}</div></div>'


LIVE = 'Live Jira · sample data'
P = '../proof/'
CARDS = {
    'problem': page('Medicine that got warm leaves someone with a decision', 'Use it, or throw it away. These are published cases, not our results.',
        '<div class=grid style="grid-template-columns:1fr 1fr">' + card('398,336', 'vaccine doses had a temperature change in one health region of Brazil', '58.6% were given, 41.4% were lost · Rev Bras Enferm')
        + card('23,000', 'people were offered repeat vaccination in Ventura County, California', '13 months of deliveries that got too cold · VC Star, 2019')
        + card('£3.4M', 'of vaccine lost in reported primary care incidents in England in one year', 'Most of it avoidable · Public Health England')
        + card('$384B', 'was the 2021 market for medicines that need the cold chain', 'IQVIA') + '</div>', 'Why it matters'),
    'gap': page('Each incident passes. The batch has 58 minutes left.', 'One vaccine batch may spend 12 hours above 8 °C in its whole life. Every ticket sees only its own part.',
        '<div class=bar><div style="width:66.7%;background:#3dbb82">8 h on earlier trips</div><div style="width:19.4%;background:#F5A524">2 h 20 min</div><div style="width:5.8%;background:#ffcf7a;font-size:20px">42 min</div><div style="width:8.1%;background:#0b1f16;color:#fff;font-size:20px">58 min</div></div>'
        '<div class=grid style="grid-template-columns:1fr 1fr 1fr;margin-top:70px">' + card('140 min', 'at the airport', 'Checked alone: pass') + card('42 min', 'in the last van', 'Checked alone: pass') + card('Hold', 'on the running tab', 'Less than a quarter is left, so a person decides', 'a') + '</div><p class=foot>Sample case. This is the batch the app loads as sample data.</p>', 'The gap'),
    'real-data': page('We ran it on 526 real vaccine carrier recordings', 'Public logger files from Nepal. The temperatures are real; which batch travelled in each box is our assumption.',
        '<div class=grid style="grid-template-columns:1fr 1fr">' + card('37 of 236', 'assumed batches were stopped only by their earlier trips', 'With the 12 h total limit on the US Comirnaty syringe label', 'a')
        + card('14 of 239', 'releases change if the logger is off by up to ±0.5 °C', 'Eight-hour trips, our sample limits')
        + card('0 to 353', 'files the app can assess, after these files broke our parser', '224 as they are, 129 once a person confirms °C')
        + card('1 and 0', 'batches stopped with the 72 h and 96 h label limits, same test', 'Up to 22 of 327 over longer trips. Every result is published') + '</div><p class=foot>Data: PATH and BP Koirala Institute, CC BY 4.0. They took no part in this work. The carriers did not hold these products.</p>', 'Tested on real data'),
    'overview': page('The overview opens on what needs a decision', 'Most urgent first, each with its reason in plain words.', shot('src/hub.jpg', HUB), LIVE),
    'stress-test': page('No alarm would sound. 0.21 °C turns Release into Hold.', 'The rules run again with every reading shifted, so the signer sees how fragile the answer is.', shot('src/stress.jpg', TICKET), LIVE),
    'judged-alone': page('Every incident passed. The batch did not.', 'Judged one at a time, both incidents pass. On the running tab, the same file is a Hold.', shot('src/alone.jpg', TICKET), LIVE),
    'signature-expires': page('New evidence takes back the signature', 'A late file on another ticket put the batch over budget. The signed release needs a fresh review.', shot(P + '53-release-needs-fresh-review.jpg', FULL_TICKET), LIVE),
    'signer-is-told': page('The person who signed is told', 'Cold Tab comments on the signed ticket when a late file overtakes it.', shot(P + '59-signed-ticket-told-about-late-file.jpg', TICKET), LIVE),
    'jira-refuses': page('Jira refuses the move until a person has signed', 'A Forge workflow validator guards the release step.', shot(P + '40-workflow-validator-blocks-done.jpg', FULL_TICKET), LIVE),
    'signed-on-both': page('The new decision covers both files', 'This time the reviewer rejects, with a reason. The earlier signature stays as history.', shot('src/signed.jpg', TICKET), LIVE),
    'logger-recheck': page('One failed logger, traced to every past decision', 'The logger read 0.3 °C low. One release is at risk. Stored readings are never rewritten.', shot(P + '55-logger-recheck-release-at-risk.jpg', FULL_HUB), LIVE),
    'dispatch-plan': page('Warm time is stock. Plan it.', 'The batch with the least time left that still arrives safely goes on each route.', shot('src/dispatch.jpg', HUB), LIVE),
    'rovo': page('Rovo explains. It cannot sign.', 'The Excursion Analyst quotes stored numbers through eight read-only tools.', shot(P + '34-rovo-impact-assessment.jpg', WIDE), LIVE),
    'impact-tab': page('Impact, counted from stored decisions', 'Files caught by the tab, time to decide, overrides and releases to review again. Nothing is estimated.', shot('src/impact.jpg', HUB), LIVE),
}


def render(name):
    src, png = HERE / f'{name}.tmp.html', HERE / f'{name}.tmp.png'
    src.write_text(CARDS[name])
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as profile:  # its own profile, or a running Chrome blocks it
        subprocess.run([CHROME, '--headless=new', f'--user-data-dir={profile}', '--no-first-run', '--allow-file-access-from-files', '--hide-scrollbars', '--timeout=5000', '--window-size=1800,1200', f'--screenshot={png}', src.resolve().as_uri()], check=True, capture_output=True, timeout=40)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', png, '-q:v', '3', HERE / f'{name}.jpg'], check=True)
    src.unlink(), png.unlink()


with ThreadPoolExecutor(4) as pool:
    list(pool.map(render, sys.argv[1:] or CARDS))
