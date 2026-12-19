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
