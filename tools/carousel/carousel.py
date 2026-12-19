# Ivyward carousel renderer: 1080x1350 slides (4:5).
# usage: python3 carousel.py deck.json out_dir
# A deck: cover (real photo, hook headline, swipe cue), list slides (numbered items, each with its own photo),
# and a closing slide (photo, what Ivyward does, where to start).
import json, sys, os, html, base64, re

HERE = os.path.dirname(os.path.abspath(__file__))
def b64(p, mime): return f"data:{mime};base64," + base64.b64encode(open(p, "rb").read()).decode()
FONTS = {k: b64(os.path.join(HERE, f), m) for k, f, m in [
    ("f500", "frank-ruhl-libre-latin-500-normal.woff2", "font/woff2"), ("f700", "frank-ruhl-libre-latin-700-normal.woff2", "font/woff2"),
    ("flex", "roboto-flex-latin-full-normal.woff2", "font/woff2"), ("cav", "caveat-latin-600-normal.woff2", "font/woff2")]}
FIELD, BRAND, CREAM, ROSE, GOLD = "#3d0f1f", "#9b2c4e", "#fbf4ef", "#ecc8d4", "#f2c86b"

def gate(c, w=2.6):
    return (f'<svg viewBox="0 0 32 32" fill="none"><path d="M5 28V11l3-4 3 4v17M21 28V11l3-4 3 4v17" stroke="{c}" stroke-width="{w}" '
            f'stroke-linejoin="round"/><path d="M11 28V19a5 5 0 0 1 10 0v9" stroke="{c}" stroke-width="{w}"/><path d="M3 28h26" stroke="{c}" '
            f'stroke-width="{w}" stroke-linecap="round"/><path d="M11 14h10" stroke="{c}" stroke-width="{w}"/></svg>')
CAL = (f'<svg viewBox="0 0 24 24" fill="none" stroke="{ROSE}" stroke-width="1.8"><rect x="3" y="5" width="18" height="16" rx="2"/>'
       f'<path d="M3 10h18M8 3v4M16 3v4"/></svg>')
ICONS = {
 "cal": '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
 "check": '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16.5 9"/>',
 "money": '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.8"/><path d="M6 9.5v5M18 9.5v5"/>',
 "doc": '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
 "clock": '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
 "pin": '<path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
 "cross": '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
}
def icon(name): return f'<svg viewBox="0 0 24 24" fill="none" stroke="{ROSE}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">{ICONS[name]}</svg>'
MARK = {"yes": '<svg viewBox="0 0 24 24" fill="none" stroke="#3d0f1f" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
        "no": '<svg viewBox="0 0 24 24" fill="none" stroke="#3d0f1f" stroke-width="3.2" stroke-linecap="round"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>'}
ARROW = (f'<svg viewBox="0 0 220 90" fill="none" stroke="{CREAM}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">'
         f'<path d="M8 70 C 40 20, 70 95, 105 55 S 160 30, 205 28"/><path d="M182 12 L206 28 L184 46"/></svg>')

def esc(s):
    t = html.escape(s)
    t = re.sub(r"\*(.+?)\*", r'<em>\1</em>', t)  # *word* -> highlighted
    return re.sub(r"(\S+–\S+)", r'<span style="white-space:nowrap">\1</span>', t)

BASE = f"""
@font-face {{ font-family: Frank; src: url({FONTS['f500']}); font-weight: 500; }}
@font-face {{ font-family: Frank; src: url({FONTS['f700']}); font-weight: 700; }}
@font-face {{ font-family: Flex; src: url({FONTS['flex']}); font-weight: 100 1000; }}
@font-face {{ font-family: Cav; src: url({FONTS['cav']}); font-weight: 600; }}
* {{ margin: 0; padding: 0; box-sizing: border-box; }}
body {{ width: 1080px; height: 1350px; overflow: hidden; position: relative; background: {FIELD}; color: {CREAM}; font-family: Frank, Georgia, serif; }}
.grain {{ position: absolute; inset: 0; opacity: .22; mix-blend-mode: overlay; pointer-events: none;
  background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='300' height='300'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)' opacity='.9'/></svg>"); }}
.brand {{ position: absolute; left: 72px; top: 64px; display: flex; align-items: center; gap: 14px; z-index: 5; }}
.brand .tile {{ width: 52px; height: 52px; border-radius: 12px; background: {CREAM}; display: flex; align-items: center; justify-content: center; }}
.brand .tile svg {{ width: 35px; height: 35px; }}
.brand .name {{ font-size: 36px; font-weight: 500; letter-spacing: -0.4px; }}
.count {{ position: absolute; right: 72px; top: 76px; font-family: Flex; font-size: 24px; color: {ROSE}; z-index: 5; letter-spacing: .5px; }}
em {{ font-style: normal; color: {GOLD}; }}
.hand {{ font-family: Cav; font-weight: 600; }}
"""

def cover(s, deck, i, n):
    return f"""<style>{BASE}
.bg {{ position: absolute; inset: 0; background: url({b64(s['photo'], 'image/jpeg')}) {s.get('pos', 'center')}/cover; }}
.shade {{ position: absolute; inset: 0; background: linear-gradient(180deg, rgba(20,5,10,.55) 0%, rgba(20,5,10,.05) 30%, rgba(40,8,20,.55) 55%, rgba(45,10,22,.96) 100%); }}
.text {{ position: absolute; left: 72px; right: 72px; bottom: 96px; }}
.kick {{ font-family: Flex; font-size: 30px; font-weight: 600; color: {GOLD}; letter-spacing: .3px; margin-bottom: 18px; }}
h1 {{ font-weight: 700; font-size: {s.get('size', 104)}px; line-height: .98; letter-spacing: -2px; }}
.swipe {{ display: flex; align-items: center; gap: 18px; margin-top: 34px; font-size: 46px; color: {CREAM}; }}
.swipe svg {{ width: 150px; height: 62px; }}
</style><div class="bg"></div><div class="shade"></div>
<div class="brand"><div class="tile">{gate(BRAND)}</div><span class="name">Ivyward</span></div>
<div class="text"><div class="kick">{esc(s.get('kicker', ''))}</div><h1>{esc(s['h'])}</h1>
<div class="swipe hand"><span>{esc(s.get('swipe', 'Swipe to see them'))}</span>{ARROW}</div></div>"""

def listing(s, deck, i, n):
    rows = ""
    for k, it in enumerate(s["items"]):
        rot = [-3, 2.5, -2, 3, -2.5][k % 5]
        tile = (f'<div class="num mark {it["mark"]}">{MARK[it["mark"]]}</div>' if it.get("mark") else f'<div class="num">{it["n"]:02d}</div>')
        ic = icon(it.get("icon", s.get("icon", "cal")))
        rows += f"""<div class="item">{tile}
<div class="body"><div class="name">{esc(it['name'])}</div><div class="when">{ic}<span>{esc(it['when'])}</span></div></div>
<div class="pol" style="transform: rotate({rot}deg)"><div class="ph" style="background-image:url({b64(it['photo'], 'image/jpeg')}); background-position:{it.get('pos', 'center')}"></div><div class="tape"></div></div></div>"""
    title = f'<h2>{esc(s["title"])}</h2>' if s.get("title") else ""
    return f"""<style>{BASE}
.wrap {{ position: absolute; left: 72px; right: 60px; top: {200 if s.get('title') else 160}px; bottom: 120px; display: flex; flex-direction: column; justify-content: space-between; }}
h2 {{ position: absolute; left: 72px; top: 140px; right: 72px; font-weight: 700; font-size: 54px; letter-spacing: -1px; line-height: 1.02; }}
.item {{ display: flex; align-items: center; gap: 26px; flex: 1; }}
.item + .item {{ border-top: 2px solid rgba(236,200,212,.16); }}
.num {{ flex: none; width: 82px; height: 64px; background: {GOLD}; color: {FIELD}; font-family: Frank; font-weight: 700; font-size: 38px;
  display: flex; align-items: center; justify-content: center; border-radius: 6px; transform: rotate(-3deg); box-shadow: 0 6px 14px rgba(0,0,0,.25); }}
.num.mark {{ width: 70px; height: 70px; border-radius: 50%; transform: none; }}
.num.mark.no {{ background: {ROSE}; }}
.num.mark svg {{ width: 38px; height: 38px; }}
.body {{ flex: 1; min-width: 0; }}
.name {{ font-weight: 700; font-size: {s.get('nsize', 44)}px; line-height: 1.05; letter-spacing: -.6px; }}
.when {{ display: flex; align-items: center; gap: 12px; margin-top: 12px; font-family: Flex; font-size: 27px; color: {ROSE}; line-height: 1.25; }}
.when svg {{ width: 30px; height: 30px; flex: none; align-self: flex-start; margin-top: 2px; }}
.pol {{ flex: none; width: 250px; background: #fffaf3; padding: 12px 12px 30px; box-shadow: 0 14px 30px rgba(0,0,0,.38); position: relative; }}
.ph {{ width: 226px; height: {s.get('ph', 150)}px; background-size: cover; }}
.tape {{ position: absolute; top: -14px; left: 50%; width: 92px; height: 30px; margin-left: -46px; background: rgba(242,200,107,.75); transform: rotate(-4deg); }}
.foot {{ position: absolute; left: 72px; right: 72px; bottom: 54px; display: flex; justify-content: space-between; font-family: Flex; font-size: 24px; color: {ROSE}; }}
.foot b {{ color: {CREAM}; font-weight: 650; }}
</style><div class="grain"></div>
<div class="brand"><div class="tile">{gate(BRAND)}</div><span class="name">Ivyward</span></div><div class="count">{i} / {n}</div>
{title}<div class="wrap">{rows}</div>
<div class="foot"><span>{esc(s.get('note', 'Dates from official pages'))}</span><b>tryivyward.com</b></div>"""

def closing(s, deck, i, n):
    return f"""<style>{BASE}
.bg {{ position: absolute; inset: 0; background: url({b64(s['photo'], 'image/jpeg')}) {s.get('pos', 'center')}/cover; }}
.shade {{ position: absolute; inset: 0; background: linear-gradient(180deg, rgba(20,5,10,.5) 0%, rgba(20,5,10,.1) 28%, rgba(45,10,22,.75) 52%, rgba(45,10,22,.97) 100%); }}
.text {{ position: absolute; left: 72px; right: 72px; bottom: 90px; }}
h1 {{ font-weight: 700; font-size: 84px; line-height: 1; letter-spacing: -1.6px; }}
p {{ font-family: Flex; font-size: 32px; line-height: 1.4; color: {ROSE}; margin-top: 26px; max-width: 900px; }}
.cta {{ display: inline-flex; align-items: center; gap: 14px; margin-top: 40px; background: {CREAM}; color: {FIELD}; padding: 20px 30px; border-radius: 14px;
  font-family: Flex; font-weight: 700; font-size: 32px; }}
.save {{ margin-top: 26px; font-size: 40px; color: {GOLD}; }}
</style><div class="bg"></div><div class="shade"></div>
<div class="brand"><div class="tile">{gate(BRAND)}</div><span class="name">Ivyward</span></div><div class="count">{i} / {n}</div>
<div class="text"><h1>{esc(s['h'])}</h1><p>{esc(s['p'])}</p><div class="cta">{esc(s.get('cta', 'Start free at tryivyward.com'))}</div>
<div class="save hand">{esc(s.get('save', 'Save this post so you don’t miss a deadline'))}</div></div>"""

def note(s, deck, i, n):
    return f"""<style>{BASE}
.pol {{ position: absolute; left: 50%; top: 170px; width: 800px; margin-left: -400px; background: #fffaf3; padding: 18px 18px 52px;
  box-shadow: 0 18px 40px rgba(0,0,0,.4); transform: rotate({s.get('rot', -2)}deg); }}
.ph {{ width: 764px; height: {s.get('ph', 520)}px; background: url({b64(s['photo'], 'image/jpeg')}) {s.get('pos', 'center')}/cover; }}
.tape {{ position: absolute; top: -18px; left: 50%; width: 130px; height: 38px; margin-left: -65px; background: rgba(242,200,107,.75); transform: rotate(3deg); }}
.text {{ position: absolute; left: 72px; right: 72px; bottom: 130px; }}
h2 {{ font-weight: 700; font-size: {s.get('size', 76)}px; line-height: 1.02; letter-spacing: -1.4px; }}
p {{ font-family: Flex; font-size: 34px; line-height: 1.4; color: {ROSE}; margin-top: 22px; }}
.foot {{ position: absolute; left: 72px; right: 72px; bottom: 54px; display: flex; justify-content: flex-end; font-family: Flex; font-size: 24px; color: {CREAM}; font-weight: 650; }}
</style><div class="grain"></div>
<div class="brand"><div class="tile">{gate(BRAND)}</div><span class="name">Ivyward</span></div><div class="count">{i} / {n}</div>
<div class="pol"><div class="ph"></div><div class="tape"></div></div>
<div class="text"><h2>{esc(s['h'])}</h2><p>{esc(s['p'])}</p></div><div class="foot">tryivyward.com</div>"""

KINDS = {"cover": cover, "list": listing, "closing": closing, "note": note}

if __name__ == "__main__":
    from playwright.sync_api import sync_playwright
    deck = json.load(open(sys.argv[1])); out = sys.argv[2]; os.makedirs(out, exist_ok=True)
    base = os.path.dirname(os.path.abspath(sys.argv[1]))
    def P(p): return p if os.path.isabs(p) else os.path.join(base, p)
    for s in deck["slides"]:
        if "photo" in s: s["photo"] = P(s["photo"])
        for it in s.get("items", []): it["photo"] = P(it["photo"])
    n = len(deck["slides"]); files = []
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        pg = br.new_page(viewport={"width": 1080, "height": 1350})
        for i, s in enumerate(deck["slides"], 1):
            pg.set_content("<!doctype html><html><head><meta charset='utf-8'></head><body>" + KINDS[s["kind"]](s, deck, i, n) + "</body></html>", wait_until="load")
            pg.evaluate("document.fonts.ready"); pg.wait_for_timeout(150)
            over = pg.evaluate("""(() => { const bad = [];
  document.querySelectorAll('.item,.body,.wrap').forEach(e => { if (e.scrollHeight > e.clientHeight + 2) bad.push(e.className); });
  const b = document.querySelector('.brand').getBoundingClientRect().bottom;
  document.querySelectorAll('.text,h2,.wrap').forEach(e => { const r = e.getBoundingClientRect(); if (r.top < b + 8) bad.push('top:' + e.className); if (r.bottom > innerHeight - 40) bad.push('bottom:' + e.className); });
  const pol = document.querySelector('body > .pol'), t = document.querySelector('.text');
  if (pol && t && pol.getBoundingClientRect().bottom > t.getBoundingClientRect().top - 10) bad.push('note overlap');
  return bad; })()""")
            dst = os.path.join(out, f"{deck['id']}-{i}.jpg"); pg.screenshot(path=dst, type="jpeg", quality=92); files.append(dst)
            print(dst, ("CHECK " + ",".join(over)) if over else "")
        br.close()
    if deck.get("pdf"):
        from PIL import Image
        ims = [Image.open(f).convert("RGB") for f in files]
        pdf = os.path.join(out, f"{deck['id']}.pdf")
        ims[0].save(pdf, save_all=True, append_images=ims[1:], resolution=150, quality=90)
        print(pdf, os.path.getsize(pdf) // 1024, "KB")
