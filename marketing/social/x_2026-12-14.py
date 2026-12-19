# One month of X posts for @use_ivyward, 14 Dec 2026 - 13 Jan 2027 (Lagos time), 15 a day, and one month of LinkedIn
# posts for the Ivyward company page, 3 a day. Run: python3 x_2026-12-14.py  -> x_posts.json, linkedin_posts.json
# The posts are in x_days_2026-12-14_{a,b}.py and linkedin_days_2026-12-14_{a,b}.py. Generated images (Kling Image 4.0,
# free on Monid) are uploaded from the social-media branch (media/calendar-2026-12/) to the public "social" bucket.
import json, os, re, sys
from datetime import date, timedelta

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from x_days_2026_12_14_a import DAYS_A as XA  # noqa: E402
from x_days_2026_12_14_b import DAYS_B as XB  # noqa: E402
from linkedin_days_2026_12_14_a import DAYS_A as LA  # noqa: E402
from linkedin_days_2026_12_14_b import DAYS_B as LB  # noqa: E402

START = date(2026, 12, 14)
X_TIMES = ["07:32", "08:14", "08:57", "09:41", "10:26", "11:18", "12:09", "13:03", "13:56", "14:48", "15:42", "16:37", "17:51", "19:24", "20:46"]
L_TIMES = ["08:36", "12:42", "17:18"]
G = "https://tryivyward.com/guides/"
BUCKET = "https://xrgxnhaharzibuesjkix.supabase.co/storage/v1/object/public/social/calendar-2026-12/"
# 19 Dec 2026: the generated photos are retired. List posts get carousels (real Unsplash photos, built by
# media/calendar-2026-12/carousels on the social-media branch); the X "ai" mood posts go out as plain text.
# carousels.json: post id -> {"images": [up to 4 urls], "alt": [...]} (X or LinkedIn), or {"document": {"url", "title"}} (LinkedIn).
# Images also replace the plain guide preview, and add a designed image to chosen X text posts (19 Dec 2026).
_CAR_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "carousels.json")
CAROUSELS = json.load(open(_CAR_PATH)) if os.path.exists(_CAR_PATH) else {}
L_END = "Ivyward's agents prepare and submit university applications for international students, and you sign everything before it's sent. Start free at tryivyward.com"

# generated images: key -> alt text (no faces, no readable text, no logos or real landmarks)
IMAGES = {
    "a01": "A wooden desk at night under a warm lamp, with an open laptop, a notebook, a pen and a mug of tea",
    "a02": "A passport, a sealed cream envelope and a blank boarding pass on a linen tablecloth in morning light",
    "a03": "A paper wall calendar with several dates circled in burgundy ink and two sticky notes",
    "a04": "A hand writing in a lined notebook with a fountain pen, a laptop out of focus behind",
    "a05": "A stack of hardback books with a black graduation cap on top, beside a sunny window",
    "a06": "A hard-shell suitcase by a large airport window at sunrise, a plane on the tarmac outside",
    "a07": "An empty university library reading room with long oak tables, green-shaded lamps and tall bookshelves",
    "a08": "An old stone campus courtyard dusted with fresh snow at dawn, arched windows glowing",
    "a09": "Three cream envelopes, one sealed with burgundy wax, on a dark wooden desk with a fountain pen",
    "a10": "A small desk globe beside a folded paper aeroplane and an open notebook in warm afternoon light",
    "b01": "A cosy desk with string lights, an open laptop, a mug and a small evergreen sprig",
    "b02": "Fireworks over a city skyline at night, seen through a window with a notebook on the sill",
    "b03": "Coins, a bank card and a blank bank statement beside a calculator on a desk",
    "b04": "A microscope and lab glassware on a clean laboratory bench in soft light",
    "b05": "An open laptop on a train table, with green countryside passing outside the window",
    "b06": "An hourglass running beside a stack of papers and a pen on a wooden desk",
    "b07": "An empty lecture hall in morning light, rows of wooden seats facing a blank board",
    "b08": "A corkboard with blank documents, a passport photo frame and coloured pins above a desk",
    "b09": "An open notebook, a pen and a cup of coffee by a window at sunrise",
    "b10": "Empty seats at an airport departure gate at sunrise, a plane visible through the glass",
}

# X counts each URL as 23 characters; characters outside these ranges (emoji, CJK) count twice
LIGHT = [(0, 0x10FF), (0x2000, 0x200D), (0x2010, 0x201F), (0x2032, 0x2037)]
URL = re.compile(r"https?://\S+")


def x_len(text: str) -> int:
    n = 0
    for part in URL.split(text):
        for ch in part:
            o = ord(ch)
            if 0xFE00 <= o <= 0xFE0F:
                continue  # variation selectors
            n += 1 if any(a <= o <= b for a, b in LIGHT) else 2
    return n + 23 * len(URL.findall(text))


BANNED = [r"\bportal\b", r"\bguarantee(d)? (your )?admission", r"\bfounder\b", r"\bLagos-based\b", r"built in Lagos", r"₦", r"\$20 a month", r"\bper submission\b"]


def check_text(text: str, where: str) -> list[str]:
    bad = []
    text = URL.sub("<url>", text)
    for pat in BANNED:
        for m in re.finditer(pat, text, re.I):
            ctx = text[max(0, m.start() - 20): m.end() + 20]
            # "guarantee" is allowed only in "can't/nobody can guarantee" warnings; Lagos only as a time zone
            if "guarantee" in pat and re.search(r"(nobody|no one|can't|cannot|nobody legitimate|isn't)", text[max(0, m.start() - 60): m.start()], re.I):
                continue
            bad.append(f"{where}: banned '{m.group(0)}' in …{ctx}…")
    return bad


def guide_slugs() -> set[str]:
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "src", "content", "guides")
    s = set()
    for f in os.listdir(root):
        s.update(re.findall(r'^\s*slug:\s*"([^"]+)"', open(os.path.join(root, f), encoding="utf-8").read(), re.M))
    return s


def build():
    slugs = guide_slugs()
    problems: list[str] = []
    xdays, ldays = XA + XB, LA + LB
    assert len(xdays) == 31 and len(ldays) == 31, (len(xdays), len(ldays))
    x, li = [], []
    for d, posts in enumerate(xdays):
        day = START + timedelta(days=d)
        if len(posts) != len(X_TIMES):
            problems.append(f"X {day}: {len(posts)} posts, want {len(X_TIMES)}")
        for i, (kind, ref, text) in enumerate(posts):
            pid = f"x-{day.isoformat()}-{i + 1:02d}"
            e = {"id": pid, "dueAt": f"{day.isoformat()}T{X_TIMES[i]}:00+01:00", "kind": kind, "slug": None, "text": text, "image": None}
            if kind == "link":
                e["slug"] = ref
                e["text"] = f"{text}\n\n{G}{ref}"
            elif kind == "image":
                e["slug"] = ref
                e["image"] = f"{G}{ref}/opengraph-image"
                e["alt"] = f"Ivyward guide: {ref.replace('-', ' ')}"
            elif kind == "ai":
                car = CAROUSELS.get(pid, {})
                if car.get("images"):
                    e["kind"] = "images"
                    e["images"], e["alts"] = car["images"][:4], car.get("alt", [])[:4]
                else:
                    e["kind"] = "text"
            elif kind != "text":
                problems.append(f"{pid}: unknown kind {kind}")
            car = CAROUSELS.get(pid, {})
            if car.get("images") and kind in ("text", "image"):
                e["kind"], e["image"] = "images", None
                e.pop("alt", None)
                e["images"], e["alts"] = car["images"][:4], car.get("alt", [])[:4]
            if kind in ("link", "image") and ref not in slugs:
                problems.append(f"{pid}: no guide '{ref}'")
            if kind == "ai" and ref not in IMAGES:
                problems.append(f"{pid}: no image '{ref}'")
            n = x_len(e["text"])
            if n > 280:
                problems.append(f"{pid}: {n} characters")
            problems += check_text(e["text"], pid)
            x.append(e)
    for d, posts in enumerate(ldays):
        day = START + timedelta(days=d)
        if len(posts) != len(L_TIMES):
            problems.append(f"LinkedIn {day}: {len(posts)} posts, want {len(L_TIMES)}")
        for i, (img, slug, text) in enumerate(posts):
            pid = f"li-{day.isoformat()}-{i + 1}"
            body = f"{text.strip()}\n\n{L_END}"
            e = {"id": pid, "dueAt": f"{day.isoformat()}T{L_TIMES[i]}:00+01:00", "slug": slug, "text": body}
            if img:
                if img not in IMAGES:
                    problems.append(f"{pid}: no image '{img}'")
                car = CAROUSELS.get(pid, {})
                e["image"] = None
                if car.get("document"):
                    e["document"] = car["document"]
            else:
                e["image"], e["alt"] = f"{G}{slug}/opengraph-image", f"Ivyward guide: {slug.replace('-', ' ')}"
            car = CAROUSELS.get(pid, {})
            if car.get("images") and not e.get("document"):
                e["image"] = None
                e.pop("alt", None)
                e["images"], e["alts"] = car["images"][:4], car.get("alt", [])[:4]
            if slug not in slugs:
                problems.append(f"{pid}: no guide '{slug}'")
            for u in re.findall(r"tryivyward\.com/guides/([a-z0-9-]+)", text):
                if u not in slugs:
                    problems.append(f"{pid}: links to missing guide '{u}'")
            if len(body) > 3000:
                problems.append(f"{pid}: {len(body)} characters (LinkedIn allows 3,000)")
            problems += check_text(text, pid)
            li.append(e)
    # carousels: X at most 4 images; every carousel id must match a calendar post
    ids = {e["id"] for e in x + li}
    for pid, car in CAROUSELS.items():
        if pid not in ids:
            problems.append(f"carousels.json: no post '{pid}'")
        if len(car.get("images", [])) > 4:
            problems.append(f"{pid}: {len(car['images'])} images (X allows 4)")
    texts = [e["text"] for e in x]
    for t in set(texts):
        if texts.count(t) > 1:
            problems.append(f"duplicate X post: {t[:60]}")
    return x, li, problems


if __name__ == "__main__":
    x, li, problems = build()
    here = os.path.dirname(os.path.abspath(__file__))
    if problems:
        print("\n".join(problems))
        sys.exit(1)
    json.dump(x, open(os.path.join(here, "x_posts.json"), "w"), ensure_ascii=False, indent=1)
    json.dump(li, open(os.path.join(here, "linkedin_posts.json"), "w"), ensure_ascii=False, indent=1)
    print(f"X: {len(x)} posts ({sum(1 for e in x if e.get('image') or e.get('images'))} with images), LinkedIn: {len(li)} posts ({sum(1 for e in li if e.get('document'))} carousels, {sum(1 for e in li if e.get('images'))} designed images); {x[0]['dueAt']} to {x[-1]['dueAt']}")
