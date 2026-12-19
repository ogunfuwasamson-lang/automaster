# Ivyward single-image post styles (1080x1350), one per kind of content. Each is drawn from the study-abroad world:
#   board     - departures board, for deadline lists
#   pass      - boarding pass, for visa and process steps
#   postcard  - postcard from a country, for country explainers
#   passport  - passport visa page with MYTH / FACT stamps, for misconceptions
#   quote     - editorial photo with a pull quote, for short advice and mood posts
#   cities    - photo mosaic with a question, for engagement posts
#   versus    - two paths side by side, for comparisons
#   countdown - big number poster with tear-off dates, for countdowns
# usage: python3 styles.py specs.json out_dir
import json, sys, os, html, re, hashlib
from carousel import FONTS, b64, gate, FIELD, BRAND, CREAM, ROSE, GOLD

INK = "#2a0a15"
def esc(s):
    t = html.escape(s)
    t = re.sub(r"\*(.+?)\*", r'<em>\1</em>', t)
    return re.sub(r"(\S+–\S+)", r'<span style="white-space:nowrap">\1</span>', t)
def img(p): return b64(p, "image/jpeg")

HEAD = f"""
@font-face {{ font-family: Frank; src: url({FONTS['f500']}); font-weight: 500; }}
@font-face {{ font-family: Frank; src: url({FONTS['f700']}); font-weight: 700; }}
@font-face {{ font-family: Flex; src: url({FONTS['flex']}); font-weight: 100 1000; font-stretch: 25% 151%; }}
@font-face {{ font-family: Cav; src: url({FONTS['cav']}); font-weight: 600; }}
* {{ margin: 0; padding: 0; box-sizing: border-box; }}
body {{ width: 1080px; height: 1350px; overflow: hidden; position: relative; font-family: Frank, Georgia, serif; }}
.mark {{ display: flex; align-items: center; gap: 12px; }}
.mark .tile {{ width: 46px; height: 46px; border-radius: 11px; display: flex; align-items: center; justify-content: center; }}
.mark .tile svg {{ width: 31px; height: 31px; }}
.mark .name {{ font-size: 32px; font-weight: 500; letter-spacing: -.3px; }}
.hand {{ font-family: Cav; font-weight: 600; }}
.grain {{ position: absolute; inset: 0; opacity: .2; mix-blend-mode: overlay; pointer-events: none;
  background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='300' height='300'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)' opacity='.9'/></svg>"); }}
"""
def mark(fg, tile_bg, logo):
    return f'<div class="mark" style="color:{fg}"><div class="tile" style="background:{tile_bg}">{gate(logo)}</div><span class="name">Ivyward</span></div>'

# ---------- 1. departures board ----------
def flaps(text, n):
    t = text.upper().ljust(n)[:n]
    return "".join(f'<span class="f">{html.escape(c) if c != " " else "&nbsp;"}</span>' for c in t)

def board(s):
    rows = "".join(f'<div class="row"><div class="cell">{flaps(r[0], s.get("w", 15))}</div><div class="cell">{flaps(r[1], 6)}</div></div>' for r in s["rows"])
    return f"""<style>{HEAD}
body {{ background: #1a060c; color: {CREAM}; }}
.photo {{ position: absolute; left: 0; right: 0; top: 0; height: 470px; background: url({img(s['photo'])}) {s.get('pos', 'center')}/cover; }}
.photo::after {{ content: ""; position: absolute; inset: 0; background: linear-gradient(180deg, rgba(26,6,12,.35) 0%, rgba(26,6,12,0) 35%, rgba(26,6,12,.75) 80%, #1a060c 100%); }}
.top {{ position: absolute; left: 60px; top: 52px; z-index: 3; }}
.head {{ position: absolute; left: 60px; right: 60px; top: 360px; z-index: 3; }}
.head .k {{ font-family: Flex; font-size: 28px; font-weight: 600; color: {GOLD}; }}
.head h1 {{ font-size: 66px; font-weight: 700; letter-spacing: -1.3px; line-height: 1.02; margin-top: 10px; }}
.board {{ position: absolute; left: 44px; right: 44px; top: {s.get('btop', 560)}px; background: #0f0306; border-radius: 18px; padding: 22px 22px 18px;
  box-shadow: inset 0 0 0 2px #3a1220, 0 20px 40px rgba(0,0,0,.4); }}
.lab {{ display: flex; justify-content: space-between; font-family: Flex; font-size: 20px; color: {ROSE}; padding: 0 4px 12px; letter-spacing: .4px; }}
.row {{ display: flex; justify-content: space-between; padding: 7px 0; }}
.row + .row {{ border-top: 1px solid #2a0c16; }}
.cell {{ display: flex; gap: 4px; }}
.f {{ width: 41px; height: 60px; position: relative; display: flex; align-items: center; justify-content: center; border-radius: 5px;
  background: linear-gradient(180deg, #33111d 0%, #2a0d18 49.5%, #1d0710 50.5%, #260b15 100%);
  font-family: Flex; font-stretch: 60%; font-weight: 750; font-size: 42px; color: {GOLD}; box-shadow: 0 2px 0 #050102; }}
.f::after {{ content: ""; position: absolute; left: 0; right: 0; top: 50%; height: 2px; margin-top: -1px; background: #0b0204; }}
.note {{ position: absolute; left: 60px; right: 60px; bottom: 118px; font-family: Flex; font-size: 27px; line-height: 1.42; color: {ROSE}; }}
.note b {{ color: {CREAM}; font-weight: 650; }}
.foot {{ position: absolute; left: 60px; right: 60px; bottom: 50px; display: flex; justify-content: space-between; align-items: center; font-family: Flex; font-size: 24px; color: {CREAM}; }}
</style><div class="photo"></div><div class="grain"></div>
<div class="top">{mark(CREAM, CREAM, BRAND)}</div>
<div class="head"><div class="k">{esc(s['kicker'])}</div><h1>{esc(s['h'])}</h1></div>
<div class="board"><div class="lab"><span>{esc(s.get('l1', 'School'))}</span><span>{esc(s.get('l2', 'Deadline'))}</span></div>{rows}</div>
<div class="note">{s['note']}</div>
<div class="foot"><span style="color:{ROSE}">{esc(s.get('src', 'Dates from official pages'))}</span><b>tryivyward.com</b></div>"""

# ---------- 2. boarding pass ----------
def barcode(seed, n=64):
    h = hashlib.sha256(seed.encode()).digest() * 4
    x, out = 0, []
    for i in range(n):
        w = 2 + h[i] % 5
        out.append(f'<rect x="{x}" y="0" width="{w}" height="100" />'); x += w + 2 + h[i + 64] % 4
    return f'<svg viewBox="0 0 {x} 100" preserveAspectRatio="none" fill="{INK}">{"".join(out)}</svg>'

def bpass(s):
    steps = "".join(f'<div class="st"><div class="no">{k + 1}</div><div><div class="sl">{esc(a)}</div><div class="sv">{esc(b)}</div></div></div>' for k, (a, b) in enumerate(s["steps"]))
    return f"""<style>{HEAD}
body {{ background: {ROSE}; color: {INK}; }}
.top {{ position: absolute; left: 64px; right: 64px; top: 52px; display: flex; justify-content: space-between; align-items: center; }}
.top .r {{ font-family: Flex; font-size: 24px; color: {BRAND}; font-weight: 600; }}
h1 {{ position: absolute; left: 64px; right: 64px; top: 140px; font-size: 70px; font-weight: 700; line-height: 1.0; letter-spacing: -1.4px; color: {FIELD}; }}
.pass {{ position: absolute; left: 48px; right: 48px; top: {s.get('ptop', 350)}px; background: {CREAM}; border-radius: 30px; overflow: hidden; box-shadow: 0 22px 50px rgba(61,15,31,.25); }}
.band {{ background: {FIELD}; color: {CREAM}; display: flex; justify-content: space-between; align-items: center; padding: 22px 36px; font-family: Flex; font-size: 22px; font-weight: 650; letter-spacing: 2px; }}
.band .mk {{ display: flex; align-items: center; gap: 10px; letter-spacing: 0; font-family: Frank; font-size: 28px; font-weight: 500; }}
.band svg {{ width: 30px; height: 30px; }}
.route {{ display: flex; align-items: center; justify-content: space-between; padding: 28px 36px 18px; }}
.route .lab {{ font-family: Flex; font-size: 19px; letter-spacing: 1.6px; color: {BRAND}; font-weight: 650; }}
.route .val {{ font-size: {s.get('vsize', 52)}px; font-weight: 700; letter-spacing: -1px; margin-top: 2px; }}
.route .plane {{ flex: 1; margin: 0 26px; height: 2px; background: repeating-linear-gradient(90deg, {BRAND} 0 10px, transparent 10px 18px); position: relative; }}
.route .plane svg {{ position: absolute; left: 50%; top: -19px; width: 40px; height: 40px; margin-left: -20px; background: {CREAM}; padding: 0 4px; }}
.steps {{ padding: 6px 36px 26px; display: grid; grid-template-columns: 1fr 1fr; gap: 18px 30px; }}
.st {{ display: flex; gap: 16px; align-items: flex-start; }}
.no {{ flex: none; width: 46px; height: 46px; border-radius: 50%; border: 2.5px solid {BRAND}; color: {BRAND}; font-family: Flex; font-weight: 750; font-size: 24px; display: flex; align-items: center; justify-content: center; }}
.sl {{ font-size: 32px; font-weight: 700; letter-spacing: -.4px; line-height: 1.1; }}
.sv {{ font-family: Flex; font-size: 23px; line-height: 1.35; color: #5b2a3a; margin-top: 4px; }}
.perf {{ position: relative; height: 0; border-top: 3px dashed #d9a9b8; margin: 4px 0; }}
.perf::before, .perf::after {{ content: ""; position: absolute; top: -24px; width: 46px; height: 46px; border-radius: 50%; background: {ROSE}; }}
.perf::before {{ left: -23px; }} .perf::after {{ right: -23px; }}
.stub {{ display: flex; gap: 26px; padding: 26px 36px 30px; align-items: center; }}
.stub .ph {{ flex: none; width: 200px; height: 250px; border-radius: 16px; background: url({img(s['photo'])}) {s.get('pos', 'center')}/cover; }}
.stub .tx {{ flex: 1; font-family: Flex; font-size: 23px; line-height: 1.42; color: {INK}; }}
.stub .tx b {{ display: block; font-family: Frank; font-size: 30px; font-weight: 700; margin-bottom: 6px; color: {BRAND}; }}
.bar {{ height: 64px; margin-top: 16px; opacity: .9; }}
.bar svg {{ width: 100%; height: 100%; }}
.foot {{ position: absolute; left: 64px; right: 64px; bottom: 46px; display: flex; justify-content: space-between; font-family: Flex; font-size: 23px; color: {FIELD}; }}
</style>
<div class="top">{mark(FIELD, FIELD, CREAM)}<span class="r">{esc(s['kicker'])}</span></div>
<h1>{esc(s['h'])}</h1>
<div class="pass"><div class="band"><span>BOARDING PASS</span><span>{esc(s['band'])}</span></div>
<div class="route"><div><div class="lab">FROM</div><div class="val">{esc(s['from'])}</div></div>
<div class="plane"><svg viewBox="0 0 24 24" fill="{BRAND}"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z"/></svg></div>
<div style="text-align:right"><div class="lab">TO</div><div class="val">{esc(s['to'])}</div></div></div>
<div class="steps">{steps}</div>
{('<div class="perf"></div><div class="stub"><div class="ph"></div><div class="tx"><b>' + esc(s['stub_h']) + '</b>' + esc(s['stub']) + '<div class="bar">' + barcode(s['h']) + '</div></div></div>') if s.get('stub') else ''}</div>
<div class="foot"><span>{esc(s.get('src', 'From official pages'))}</span><b>tryivyward.com</b></div>"""

# ---------- 3. postcard ----------
def postcard(s):
    lines = "".join(f'<div class="ln">{esc(l)}</div>' for l in s["lines"])
    return f"""<style>{HEAD}
body {{ background: {FIELD}; color: {CREAM}; }}
.top {{ position: absolute; left: 64px; right: 64px; top: 52px; display: flex; justify-content: space-between; align-items: center; z-index: 5; }}
.top .r {{ font-family: Flex; font-size: 24px; color: {GOLD}; font-weight: 600; }}
.front {{ position: absolute; left: 56px; top: 140px; width: 900px; height: 560px; background: #fffaf3; padding: 16px; transform: rotate(-3.5deg); box-shadow: 0 24px 50px rgba(0,0,0,.45); z-index: 2; }}
.front .ph {{ width: 100%; height: 100%; background: url({img(s['photo'])}) {s.get('pos', 'center')}/cover; position: relative; }}
.front .ph::before {{ content: ""; position: absolute; left: 0; right: 0; top: 0; height: 62%; background: linear-gradient(180deg, rgba(20,6,12,.55), rgba(20,6,12,0)); }}
.front .ttl {{ position: absolute; left: 34px; top: 26px; font-size: 92px; font-weight: 700; color: #fff; letter-spacing: -2px; line-height: .9; text-shadow: 0 4px 24px rgba(0,0,0,.45); }}
.front .ttl small {{ display: block; font-family: Cav; font-size: 50px; font-weight: 600; letter-spacing: 0; margin-bottom: 6px; color: {GOLD}; }}
.back {{ position: absolute; left: 110px; top: 610px; width: 920px; height: 640px; background: #fbf4ef; transform: rotate(2deg); box-shadow: 0 24px 50px rgba(0,0,0,.45); z-index: 3; color: {INK};
  display: grid; grid-template-columns: 1fr 2px 1fr; gap: 0 34px; padding: 46px 44px; }}
.back .div {{ background: #e3c4cf; }}
.msg {{ font-family: Cav; font-weight: 600; font-size: 39px; line-height: 1.16; color: #2f1660; }}
.msg p + p {{ margin-top: 16px; }}
.right {{ position: relative; }}
.stamp {{ position: absolute; right: 6px; top: 6px; width: 150px; height: 180px; background: #fff; padding: 12px; box-shadow: 0 2px 6px rgba(0,0,0,.15); }}
.stamp i {{ position: absolute; background-repeat: repeat; }}
.stamp .pt, .stamp .pb {{ left: 0; right: 0; height: 12px; background-image: radial-gradient(circle at 7.5px 6px, #fbf4ef 5px, transparent 5.5px); background-size: 15px 12px; }}
.stamp .pt {{ top: -6px; }} .stamp .pb {{ bottom: -6px; }}
.stamp .pl, .stamp .pr {{ top: 0; bottom: 0; width: 12px; background-image: radial-gradient(circle at 6px 7.5px, #fbf4ef 5px, transparent 5.5px); background-size: 12px 15px; }}
.stamp .pl {{ left: -6px; }} .stamp .pr {{ right: -6px; }}
.stamp .in {{ width: 100%; height: 100%; background: url({img(s['stamp_photo'])}) {s.get('stamp_pos', 'center')}/cover; position: relative; }}
.stamp .in span {{ position: absolute; left: 8px; bottom: 6px; font-family: Flex; font-weight: 750; font-size: 20px; color: #fff; text-shadow: 0 1px 4px rgba(0,0,0,.6); }}
.pm {{ position: absolute; right: 92px; top: 96px; width: 190px; height: 190px; transform: rotate(-12deg); opacity: .82; }}
.lines {{ position: absolute; left: 0; right: 0; top: 300px; }}
.ln {{ font-family: Cav; font-weight: 600; font-size: 34px; color: #2f1660; border-bottom: 2px solid #e3c4cf; padding: 10px 0 4px; line-height: 1.1; }}
.foot {{ position: absolute; left: 64px; right: 64px; bottom: 34px; display: flex; justify-content: space-between; font-family: Flex; font-size: 22px; color: {ROSE}; z-index: 1; }}
</style><div class="grain"></div>
<div class="top">{mark(CREAM, CREAM, BRAND)}<span class="r">{esc(s['kicker'])}</span></div>
<div class="front"><div class="ph"><div class="ttl"><small>{esc(s['small'])}</small>{esc(s['title'])}</div></div></div>
<div class="back"><div class="msg">{"".join(f"<p>{esc(p)}</p>" for p in s['msg'])}</div><div class="div"></div>
<div class="right"><div class="stamp"><i class="pt"></i><i class="pb"></i><i class="pl"></i><i class="pr"></i><div class="in"><span>{esc(s['stamp'])}</span></div></div>
<svg class="pm" viewBox="0 0 200 200" fill="none" stroke="{BRAND}" stroke-width="3"><circle cx="100" cy="100" r="80"/><circle cx="100" cy="100" r="58"/>
<defs><path id="pc" d="M100 100 m-69 0 a69 69 0 1 1 138 0 a69 69 0 1 1 -138 0"/></defs>
<text font-family="Flex" font-size="15" font-weight="700" fill="{BRAND}" stroke="none" letter-spacing="2"><textPath href="#pc">{esc(s['pm_ring'])}</textPath></text>
<text x="100" y="96" text-anchor="middle" font-family="Frank" font-size="30" font-weight="700" fill="{BRAND}" stroke="none">{esc(s['pm_big'])}</text>
<text x="100" y="124" text-anchor="middle" font-family="Flex" font-size="19" font-weight="700" fill="{BRAND}" stroke="none">{esc(s['pm_small'])}</text>
<path d="M-60 60 q 20 -10 40 0 t 40 0 M-60 80 q 20 -10 40 0 t 40 0 M-60 100 q 20 -10 40 0 t 40 0" transform="translate(240 0)"/></svg>
<div class="lines">{lines}</div></div></div>
<div class="foot"><span>{esc(s.get('src', 'From official pages'))}</span><b style="color:{CREAM}">tryivyward.com</b></div>"""

# ---------- 4. passport page ----------
def guilloche():
    paths = []
    for k in range(26):
        a, ph = 14 + (k % 5) * 3, k * 0.5
        d = "M0 %d " % (60 + k * 50) + " ".join(f"Q {x * 90 + 45} {60 + k * 50 + (a if (x + k) % 2 else -a)} {x * 90 + 90} {60 + k * 50}" for x in range(13))
        paths.append(f'<path d="{d}"/>')
    return f'<svg style="position:absolute;inset:0" viewBox="0 0 1080 1350" fill="none" stroke="#e7c0cc" stroke-width="1.4" opacity=".9">{"".join(paths)}</svg>'

ROUGH = """<svg width="0" height="0" style="position:absolute"><filter id="rough"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="3" result="t"/>
<feDisplacementMap in="SourceGraphic" in2="t" scale="3"/></filter>
<filter id="ink"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="1" seed="8" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.3 1.3" result="m"/>
<feComposite in="SourceGraphic" in2="m" operator="in"/></filter></svg>"""

def passport(s):
    return f"""<style>{HEAD}
body {{ background: #f7e9ec; color: {INK}; }}
.wm {{ position: absolute; left: 50%; top: 52%; width: 640px; height: 640px; margin: -320px 0 0 -320px; opacity: .045; }}
.top {{ position: absolute; left: 64px; right: 64px; top: 52px; display: flex; justify-content: space-between; align-items: center; }}
.top .r {{ font-family: Flex; font-size: 22px; color: {BRAND}; letter-spacing: 2px; font-weight: 650; }}
h1 {{ position: absolute; left: 64px; right: 360px; top: 150px; font-size: 74px; font-weight: 700; line-height: 1.0; letter-spacing: -1.5px; color: {FIELD}; }}
.pol {{ position: absolute; right: 70px; top: 128px; width: 260px; background: #fff; padding: 12px 12px 40px; transform: rotate(4deg); box-shadow: 0 14px 30px rgba(61,15,31,.25); }}
.pol .ph {{ width: 236px; height: 260px; background: url({img(s['photo'])}) {s.get('pos', 'center')}/cover; }}
.clip {{ position: absolute; top: -26px; left: 40px; width: 34px; height: 80px; border: 5px solid #9a8f93; border-radius: 17px; }}
.stamp {{ position: absolute; filter: url(#rough); }}
.stamp .big {{ filter: url(#ink); }}
.s1 {{ left: 70px; top: 470px; width: 600px; transform: rotate(-5deg); color: #c23d62; }}
.s1 .inner {{ border: 6px solid currentColor; outline: 2px solid currentColor; outline-offset: 6px; padding: 22px 30px; border-radius: 10px; }}
.big {{ font-family: Flex; font-stretch: 75%; font-weight: 900; font-size: 92px; letter-spacing: 6px; line-height: .9; }}
.txt {{ font-family: Flex; font-weight: 650; font-size: 31px; line-height: 1.3; margin-top: 10px; }}
.s2 {{ left: 120px; top: 760px; width: 860px; transform: rotate(2.2deg); color: {BRAND}; }}
.s2 .inner {{ border: 7px double currentColor; padding: 24px 34px; border-radius: 6px; }}
.s3 {{ right: 52px; top: {s.get('s3top', 500)}px; width: {s.get('s3w', 290)}px; height: {s.get('s3w', 290)}px; transform: rotate(10deg); color: #5a2a8a; }}
.s3 .inner {{ width: 100%; height: 100%; border-radius: 50%; border: 5px solid currentColor; outline: 2px solid currentColor; outline-offset: -16px;
  display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 40px; }}
.s3 .big {{ font-size: 40px; letter-spacing: 3px; }}
.s3 .txt {{ font-size: {s.get('s3size', 21)}px; margin-top: 6px; }}
.note {{ position: absolute; left: 64px; right: 64px; bottom: 116px; font-family: Flex; font-size: 26px; line-height: 1.4; color: #5b2a3a; }}
.foot {{ position: absolute; left: 64px; right: 64px; bottom: 48px; display: flex; justify-content: space-between; font-family: Flex; font-size: 23px; color: {FIELD}; }}
.pg {{ position: absolute; right: 64px; bottom: 116px; font-family: Flex; font-size: 22px; color: #c89aaa; }}
</style>{ROUGH}{guilloche()}<div class="wm">{gate(BRAND, 1.2)}</div>
<div class="top">{mark(FIELD, FIELD, CREAM)}<span class="r">{esc(s['kicker'])}</span></div>
<h1>{esc(s['h'])}</h1>
<div class="pol"><div class="clip"></div><div class="ph"></div></div>
<div class="stamp s1"><div class="inner"><div class="big">MYTH</div><div class="txt">{esc(s['myth'])}</div></div></div>
<div class="stamp s3"><div class="inner"><div class="big">{esc(s['s3_h'])}</div><div class="txt">{esc(s['s3'])}</div></div></div>
<div class="stamp s2"><div class="inner"><div class="big">FACT</div><div class="txt">{esc(s['fact'])}</div></div></div>
<div class="note">{esc(s['note'])}</div>
<div class="foot"><span>{esc(s.get('src', 'From official pages'))}</span><b>tryivyward.com</b></div>"""

# ---------- 5. editorial quote ----------
def quote(s):
    return f"""<style>{HEAD}
body {{ background: #000; }}
.bg {{ position: absolute; inset: 0; background: url({img(s['photo'])}) {s.get('pos', 'center')}/cover; }}
.bg::after {{ content: ""; position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0,0,0,.35) 0%, rgba(0,0,0,0) 22%); }}
.top {{ position: absolute; left: 60px; top: 52px; z-index: 2; }}
.card {{ position: absolute; left: 0; bottom: 0; width: {s.get('cw', 860)}px; background: {CREAM}; color: {FIELD}; padding: 54px 64px 50px 60px; border-top-right-radius: 4px; }}
.card .lbl {{ font-size: 44px; color: {BRAND}; margin-bottom: 10px; }}
.q1 {{ font-size: 62px; font-weight: 700; line-height: 1.04; letter-spacing: -1.2px; }}
.q2 {{ font-size: 62px; font-weight: 700; line-height: 1.04; letter-spacing: -1.2px; color: {BRAND}; margin-top: 10px; }}
.q3 {{ font-family: Flex; font-size: 30px; color: #6b3a4a; margin-top: 22px; }}
.rule {{ width: 90px; height: 6px; background: {GOLD}; margin: 28px 0 22px; }}
.q1, .q2 {{ font-size: {s.get('qsize', 62)}px; }}
.bl {{ list-style: none; margin-top: 20px; }}
.bl li {{ font-family: Flex; font-size: 27px; line-height: 1.35; color: {INK}; padding-left: 34px; position: relative; margin-top: 10px; }}
.bl li::before {{ content: ""; position: absolute; left: 0; top: 12px; width: 16px; height: 16px; border-radius: 50%; background: {GOLD}; }}
.foot {{ display: flex; justify-content: space-between; align-items: center; font-family: Flex; font-size: 23px; color: {FIELD}; }}
</style><div class="bg"></div>
<div class="top">{mark('#fff', CREAM, BRAND)}</div>
<div class="card"><div class="lbl hand">{esc(s['label'])}</div><div class="q1">{esc(s['q1'])}</div><div class="q2">{esc(s['q2'])}</div>
{('<div class="q3">' + esc(s['q3']) + '</div>') if s.get('q3') else ''}{('<ul class="bl">' + ''.join('<li>' + esc(b) + '</li>' for b in s['bullets']) + '</ul>') if s.get('bullets') else ''}<div class="rule"></div><div class="foot"><span>Ivyward</span><b>tryivyward.com</b></div></div>"""

# ---------- 6. city mosaic ----------
def cities(s):
    c = s["cities"]; six = len(c) >= 6
    def tile(i, cls):
        it = c[i]; name, p, pos = it[0], it[1], it[2]; sub = it[3] if len(it) > 3 else ""
        sub_html = f'<em>{esc(sub)}</em>' if sub else ""
        return f'<div class="t {cls}" style="background-image:url({img(p)}); background-position:{pos}"><span>{esc(name)}{sub_html}</span></div>'
    four = len(c) == 4
    tiles = "".join(tile(i, "") for i in range(6)) if six else ("".join(tile(i, "") for i in range(4)) if four else tile(0, "a") + "".join(tile(i, "") for i in range(1, 5)))
    cols = "1fr 1fr 1fr" if six else ("1fr 1fr" if four else "1.15fr 1fr 1fr")
    return f"""<style>{HEAD}
body {{ background: {CREAM}; color: {FIELD}; }}
.top {{ position: absolute; left: 60px; right: 60px; top: 52px; display: flex; justify-content: space-between; align-items: center; }}
.top .r {{ font-family: Flex; font-size: 24px; color: {BRAND}; font-weight: 600; }}
h1 {{ position: absolute; left: 60px; right: 60px; top: 136px; font-size: {s.get('hsize', 76)}px; font-weight: 700; line-height: 1.0; letter-spacing: -1.6px; }}
.grid {{ position: absolute; left: 44px; right: 44px; top: {s.get('gtop', 370)}px; height: {s.get('gh', 790)}px; display: grid; grid-template-columns: {cols}; grid-template-rows: 1fr 1fr; gap: 14px; }}
.t {{ border-radius: 22px; background-size: cover; position: relative; overflow: hidden; }}
.t::after {{ content: ""; position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0,0,0,0) {s.get('fade', 45)}%, rgba(30,6,14,.82) 100%); }}
.t span {{ position: absolute; left: 20px; right: 16px; bottom: 16px; z-index: 2; color: #fff; font-size: {s.get('tsize', 44)}px; font-weight: 700; letter-spacing: -.6px; line-height: 1.05; }}
.t span em {{ display: block; font-style: normal; font-family: Flex; font-size: {s.get('ssize', 23)}px; font-weight: 550; letter-spacing: 0; line-height: 1.3; margin-top: 6px; color: {GOLD}; }}
.a {{ grid-row: span 2; }}
.ask {{ position: absolute; left: 60px; right: 60px; bottom: 54px; display: flex; justify-content: space-between; align-items: flex-end; gap: 30px; }}
.ask .hand {{ font-size: {s.get('asize', 50)}px; color: {BRAND}; line-height: 1.0; max-width: {s.get('amax', 640)}px; }}
.ask .plain {{ font-family: Flex; font-size: 25px; line-height: 1.35; color: {INK}; max-width: 760px; }}
.ask b {{ font-family: Flex; font-size: 23px; white-space: nowrap; }}
</style>
<div class="top">{mark(FIELD, FIELD, CREAM)}<span class="r">{esc(s['kicker'])}</span></div>
<h1>{esc(s['h'])}</h1>
<div class="grid">{tiles}</div>
<div class="ask"><div class="{'plain' if s.get('plain') else 'hand'}">{esc(s['ask'])}</div><b>tryivyward.com</b></div>"""

# ---------- 9. stamps: a passport page of awards (eligibility lists) ----------
STAMP_INKS = ["#c23d62", BRAND, "#5a2a8a", "#1f5f6b", "#9a5b12"]
def stamps(s):
    items = s["stamps"]; n = len(items)
    shapes = ["rect", "oval", "rect2", "circle", "rect", "oval2"]
    out = []
    for k, it in enumerate(items):
        name, small = (it, "") if isinstance(it, str) else (it[0], it[1])
        ink = STAMP_INKS[k % len(STAMP_INKS)]; sh = shapes[k % len(shapes)]
        if sh == "circle" and len(name) > 9: sh = "rect"
        rot = [-7, 4, -3, 6, -5, 3, -2, 7, -6, 2][k % 10]
        out.append(f'<div class="st {sh}" style="color:{ink}; transform: rotate({rot}deg)"><div class="nm">{esc(name)}</div>{f"<div class=sm>{esc(small)}</div>" if small else ""}</div>')
    return f"""<style>{HEAD}
body {{ background: #f7e9ec; color: {INK}; }}
.top {{ position: absolute; left: 64px; right: 64px; top: 52px; display: flex; justify-content: space-between; align-items: center; z-index: 3; }}
.top .r {{ font-family: Flex; font-size: 22px; color: {BRAND}; letter-spacing: 2px; font-weight: 650; }}
h1 {{ position: absolute; left: 64px; right: 380px; top: 140px; font-size: {s.get('hsize', 64)}px; font-weight: 700; line-height: 1.02; letter-spacing: -1.3px; color: {FIELD}; z-index: 3; }}
.pol {{ position: absolute; right: 70px; top: 122px; width: 270px; background: #fff; padding: 12px 12px 40px; transform: rotate(4deg); box-shadow: 0 14px 30px rgba(61,15,31,.25); z-index: 3; }}
.pol .ph {{ width: 246px; height: 250px; background: url({img(s['photo'])}) {s.get('pos', 'center')}/cover; }}
.clip {{ position: absolute; top: -26px; left: 40px; width: 34px; height: 80px; border: 5px solid #9a8f93; border-radius: 17px; }}
.wall {{ position: absolute; left: 76px; right: 76px; top: {s.get('wtop', 475)}px; bottom: {s.get('wbot', 255 if s.get('note') else 140)}px; display: flex; flex-wrap: wrap; justify-content: center; align-content: center; align-items: center; gap: {s.get('gap', '26px 22px')}; z-index: 2; }}
.st {{ filter: url(#rough); font-family: Flex; text-align: center; padding: 18px 28px; }}
.st .nm {{ font-stretch: 80%; font-weight: 850; font-size: {s.get('ssize', 36)}px; line-height: 1.05; letter-spacing: .5px; text-transform: uppercase; filter: url(#ink); }}
.st .sm {{ font-weight: 650; font-size: 22px; margin-top: 6px; }}
.rect {{ border: 4px solid currentColor; border-radius: 6px; }}
.rect2 {{ border: 6px double currentColor; border-radius: 3px; }}
.oval {{ border: 4px solid currentColor; border-radius: 50%; padding: 22px 34px; }}
.oval2 {{ border: 3px solid currentColor; outline: 2px solid currentColor; outline-offset: 4px; border-radius: 50%; padding: 22px 34px; }}
.circle {{ border: 4px solid currentColor; border-radius: 50%; width: 200px; height: 200px; display: flex; flex-direction: column; justify-content: center; padding: 18px; }}
.circle .nm {{ font-size: {int(s.get('ssize', 36)) - 2}px; }}
.note {{ position: absolute; left: 64px; right: 64px; bottom: 112px; font-family: Flex; font-size: {s.get('notesize', 25)}px; line-height: 1.42; color: #5b2a3a; background: rgba(255,255,255,.65); border-radius: 16px; padding: 18px 24px; z-index: 3; }}
.note b {{ color: {FIELD}; }}
.foot {{ position: absolute; left: 64px; right: 64px; bottom: 48px; display: flex; justify-content: space-between; font-family: Flex; font-size: 23px; color: {FIELD}; }}
</style>{ROUGH}{guilloche()}
<div class="top">{mark(FIELD, FIELD, CREAM)}<span class="r">{esc(s['kicker'])}</span></div>
<h1>{esc(s['h'])}</h1>
<div class="pol"><div class="clip"></div><div class="ph"></div></div>
<div class="wall">{"".join(out)}</div>
{f'<div class="note">{s["note"]}</div>' if s.get('note') else ''}
<div class="foot"><span>{esc(s.get('src', 'From official pages'))}</span><b>tryivyward.com</b></div>"""

# ---------- 10. list card: the approved carousel list slide, as one image ----------
def listcard(s):
    import carousel
    items = []
    for k, it in enumerate(s["items"]):
        d = dict(n=k + 1, name=it[0], when=it[1], photo=it[2])
        if len(it) > 3: d.update(it[3])
        items.append(d)
    sl = dict(kind="list", title=s["h"], icon=s.get("icon", "cal"), note=s.get("note", "Dates from official pages"), items=items,
              ph=s.get("ph", 150), nsize=s.get("nsize", 44))
    body = carousel.listing(sl, {}, 1, 1)
    extra = f"""<style>.count {{ display: none; }}
h2 {{ top: 132px !important; font-size: {s.get('hsize', 60)}px !important; right: 72px !important; }}
.wrap {{ top: {s.get('wtop', 300)}px !important; }}
.when {{ font-size: {s.get('wsize', 27)}px !important; }}
.pol {{ width: {s.get('pw', 250)}px !important; }} .ph {{ width: {s.get('pw', 250) - 24}px !important; }}
</style>"""
    return body + extra

# ---------- 7. versus ----------
def versus(s):
    L, R = s["left"], s["right"]
    def col(c):
        rows = "".join(f'<div class="r"><div class="rl">{esc(k)}</div><div class="rv">{esc(v)}</div></div>' for k, v in c["rows"])
        return f'<div class="col"><div class="ph" style="background-image:url({img(c["photo"])}); background-position:{c.get("pos", "center")}"><span>{esc(c["name"])}</span></div><div class="sub">{esc(c["sub"])}</div>{rows}</div>'
    return f"""<style>{HEAD}
body {{ background: {CREAM}; color: {FIELD}; }}
.top {{ position: absolute; left: 60px; right: 60px; top: 50px; display: flex; justify-content: space-between; align-items: center; }}
.top .r {{ font-family: Flex; font-size: 24px; color: {BRAND}; font-weight: 600; }}
h1 {{ position: absolute; left: 60px; right: 60px; top: 128px; font-size: 68px; font-weight: 700; line-height: 1.0; letter-spacing: -1.4px; }}
h1 small {{ display: block; font-family: Flex; font-size: 30px; font-weight: 500; letter-spacing: 0; color: #6b3a4a; margin-top: 12px; }}
.cols {{ position: absolute; left: 44px; right: 44px; top: {s.get('ctop', 320)}px; display: grid; grid-template-columns: 1fr 1fr; gap: 24px; }}
.col {{ background: #fff; border-radius: 24px; overflow: hidden; box-shadow: 0 10px 28px rgba(61,15,31,.1); padding-bottom: 14px; }}
.ph {{ height: {s.get('phh', 390)}px; background-size: cover; position: relative; }}
.ph::after {{ content: ""; position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0,0,0,0) 45%, rgba(40,8,20,.8) 100%); }}
.ph span {{ position: absolute; left: 26px; bottom: 14px; z-index: 2; color: #fff; font-size: {s.get('nsize', 82)}px; font-weight: 700; letter-spacing: -2px; line-height: 1; }}
.sub {{ padding: 20px 26px 6px; font-size: 30px; font-weight: 700; line-height: 1.12; color: {BRAND}; }}
.r {{ padding: 14px 26px 6px; }}
.r + .r {{ border-top: 2px solid #f1e2e7; }}
.rl {{ font-family: Flex; font-size: 19px; font-weight: 650; color: #a2687b; letter-spacing: .3px; }}
.rv {{ font-family: Flex; font-size: 25px; line-height: 1.36; margin-top: 4px; color: {INK}; }}
.vs {{ position: absolute; left: 50%; top: {s.get('ctop', 320) + s.get('phh', 390) - 44}px; width: 86px; height: 86px; margin-left: -43px; border-radius: 50%; background: {GOLD}; color: {FIELD};
  display: flex; align-items: center; justify-content: center; font-size: 38px; font-weight: 700; z-index: 3; box-shadow: 0 0 0 8px {CREAM}; }}
.both {{ position: absolute; left: 44px; right: 44px; bottom: 112px; background: {FIELD}; color: {CREAM}; border-radius: 20px; padding: 24px 30px; font-family: Flex; font-size: 25px; line-height: 1.4; }}
.both b {{ color: {GOLD}; font-weight: 700; }}
.foot {{ position: absolute; left: 60px; right: 60px; bottom: 50px; display: flex; justify-content: space-between; font-family: Flex; font-size: 23px; color: {FIELD}; }}
</style>
<div class="top">{mark(FIELD, FIELD, CREAM)}<span class="r">{esc(s['kicker'])}</span></div>
<h1>{esc(s['h'])}<small>{esc(s['sub'])}</small></h1>
<div class="cols">{col(L)}{col(R)}</div><div class="vs">or</div>
<div class="both"><b>{esc(s['both_h'])}</b> {esc(s['both'])}</div>
<div class="foot"><span>{esc(s.get('src', 'From official pages'))}</span><b>tryivyward.com</b></div>"""

# ---------- 8. countdown ----------
def countdown(s):
    leaves = "".join(f'<div class="leaf" style="transform:rotate({r}deg)"><div class="rings"><i></i><i></i></div><div class="d">{esc(d)}</div><div class="m">{esc(m)}</div><div class="w">{esc(w)}</div></div>'
                     for (d, m, w), r in zip(s.get("dates", []), [-3, 2.5, -1.5]))
    return f"""<style>{HEAD}
body {{ background: {GOLD}; color: {FIELD}; }}
.ph {{ position: absolute; right: 0; top: 0; width: 520px; height: {s.get('phh', 760)}px; background: url({img(s['photo'])}) {s.get('pos', 'center')}/cover; border-bottom-left-radius: 260px; }}
.top {{ position: absolute; left: 60px; top: 52px; }}
.num {{ position: absolute; left: 36px; top: {s.get('ntop', 120)}px; font-size: {s.get('nsize', 470)}px; font-weight: 700; line-height: .82; letter-spacing: -24px; color: {FIELD}; }}
.unit {{ position: absolute; left: 66px; top: {s.get('utop', 470)}px; font-size: {s.get('usize', 92)}px; font-weight: 700; letter-spacing: -2px; }}
.lead {{ position: absolute; left: 66px; right: 560px; top: {s.get('ltop', 585)}px; font-family: Flex; font-size: 30px; line-height: 1.3; font-weight: 600; color: #4a1426; }}
.leaves {{ position: absolute; left: 60px; right: 60px; top: 840px; display: flex; gap: 30px; }}
.leaf {{ flex: 1; background: #fffaf3; border-radius: 10px 10px 16px 16px; padding: 34px 26px 26px; position: relative; box-shadow: 0 16px 30px rgba(61,15,31,.22); }}
.rings {{ position: absolute; top: -14px; left: 0; right: 0; display: flex; justify-content: center; gap: 90px; }}
.rings i {{ width: 18px; height: 34px; border-radius: 9px; background: #8b7a80; box-shadow: inset 0 -4px 0 #5f5258; }}
.leaf .d {{ font-size: 118px; font-weight: 700; line-height: .9; color: {BRAND}; letter-spacing: -3px; }}
.leaf .m {{ font-family: Flex; font-weight: 750; font-size: 26px; letter-spacing: 3px; margin-top: 4px; }}
.leaf .w {{ font-size: 33px; font-weight: 700; line-height: 1.12; margin-top: 16px; letter-spacing: -.4px; }}
.ask {{ position: absolute; left: 60px; right: 60px; bottom: 50px; display: flex; justify-content: space-between; align-items: flex-end; }}
.ask .hand {{ font-size: 56px; color: {FIELD}; }}
.facts {{ position: absolute; left: 60px; right: 60px; top: {s.get('ftop', 800)}px; background: #fffaf3; border-radius: 20px; padding: 18px 34px; box-shadow: 0 16px 30px rgba(61,15,31,.18); }}
.fa {{ font-family: Flex; font-size: {s.get('fsize', 28)}px; line-height: 1.36; color: {INK}; padding: 14px 0 14px 44px; position: relative; }}
.fa + .fa {{ border-top: 2px solid #f1e2e7; }}
.fa::before {{ content: ""; position: absolute; left: 4px; top: 22px; width: 18px; height: 18px; border-radius: 50%; background: {BRAND}; }}
.ask b {{ font-family: Flex; font-size: 23px; }}
</style><div class="ph"></div>
<div class="top">{mark(FIELD, FIELD, GOLD)}</div>
<div class="num">{esc(s['num'])}</div><div class="unit">{esc(s['unit'])}</div>
<div class="lead">{esc(s['lead'])}</div>
{('<div class="leaves">' + leaves + '</div>') if s.get('dates') else ''}{('<div class="facts">' + ''.join('<div class="fa">' + esc(f) + '</div>' for f in s['facts']) + '</div>') if s.get('facts') else ''}
<div class="ask"><div class="hand">{esc(s['ask'])}</div><b>tryivyward.com</b></div>"""

STYLES = {"stamps": stamps, "listcard": listcard, "board": board, "pass": bpass, "postcard": postcard, "passport": passport, "quote": quote, "cities": cities, "versus": versus, "countdown": countdown}

if __name__ == "__main__":
    from playwright.sync_api import sync_playwright
    specs = json.load(open(sys.argv[1])); out = sys.argv[2]; os.makedirs(out, exist_ok=True)
    base = os.path.dirname(os.path.abspath(sys.argv[1]))
    def P(p): return p if os.path.isabs(p) else os.path.join(base, p)
    only = set(sys.argv[3:])
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        pg = br.new_page(viewport={"width": 1080, "height": 1350})
        for s in specs:
            if only and s["id"] not in only: continue
            for k in ("photo", "stamp_photo"):
                if k in s: s[k] = P(s[k])
            for c in s.get("cities", []): c[1] = P(c[1])
            for it in s.get("items", []): it[2] = P(it[2])
            for side in ("left", "right"):
                if side in s: s[side]["photo"] = P(s[side]["photo"])
            pg.set_content("<!doctype html><html><head><meta charset='utf-8'></head><body>" + STYLES[s["style"]](s) + "</body></html>", wait_until="load")
            pg.evaluate("document.fonts.ready"); pg.wait_for_timeout(200)
            dst = os.path.join(out, f"{s['id']}.jpg"); pg.screenshot(path=dst, type="jpeg", quality=92)
            print(dst)
        br.close()
