# Carousel renderer

Builds the Ivyward carousels in `media/calendar-2026-12/carousels/`: 1080×1350 slides with real photos, a cover with
the hook, list slides (numbered items, each with its own photo), optional note slides, and a closing slide.
LinkedIn decks are published as one PDF (a swipeable document post); X decks as up to four JPGs.

- `make_decks.py` writes `decks/<post-id>.json`. The facts on the slides are copied from each post's text.
- `carousel.py deck.json out_dir` renders a deck (Playwright + Chrome); with `"pdf": true` it also writes the PDF.
- Photos come from Unsplash (Unsplash Licence). `photo_ids.json` maps each photo name to its Unsplash id; download
  one with `https://images.unsplash.com/<id>?w=1400&q=85&fm=jpg&fit=max` into `photos/<name>.jpg` (next to `decks/`).
- Fonts: Frank Ruhl Libre, Roboto Flex and Caveat (all SIL Open Font Licence).

No AI-generated images: the brand uses real photos only.

## Single-image styles (`styles.py`)

Approved 19 Dec 2026 for the posts that used to show the plain guide preview, plus one designed X post a day.
Each style comes from the study-abroad world and fits one kind of content:

- `pass` (boarding pass): visa and application steps
- `postcard`: country explainers
- `passport` (MYTH / FACT stamps): misconceptions and scams
- `stamps` (a passport page of award stamps): who is eligible for what
- `quote` (editorial photo): short advice and mood posts
- `cities` (photo mosaic): questions to followers and country comparisons
- `versus` (side by side): comparisons
- `countdown` (big number poster): days to a deadline, or one big figure
- `listcard` (the approved carousel list, as one image): dated lists
- `board` (departures board) was not approved; don't use it.

`make_specs.py` writes `specs/rollout.json` (one design per post id, facts copied from that post) and `specs/reuse.json`
(posts that reuse another post's image because they carry the same facts). `python3 styles.py specs/rollout.json out_dir [ids…]`
renders them. Output goes to `media/calendar-2026-12/singles/<post-id>.jpg`.
