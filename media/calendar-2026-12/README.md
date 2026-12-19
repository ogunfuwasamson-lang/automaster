# Images for the X and LinkedIn calendar, 14 Dec 2026 - 13 Jan 2027

**Retired 19 Dec 2026:** the generated images (a01-a10, b01-b10) are no longer used by the calendar. They read as
stock filler rather than branded social posts. The calendar now uses real-photo carousels instead, in `carousels/`:

- `carousels/<post-id>/<post-id>.pdf` for LinkedIn: one PDF per deck, posted as a swipeable document.
- `carousels/<post-id>/<post-id>-<n>.jpg` for X: up to four 1080x1350 slides, posted in order.
- Public URL: https://xrgxnhaharzibuesjkix.supabase.co/storage/v1/object/public/social/calendar-2026-12/carousels/<post-id>/<file>
- Made with `tools/carousel/` on this branch. Photos are from Unsplash (Unsplash Licence); no AI images. Every fact on
  a slide is copied from that post's text, which came from official pages.

Single images (19 Dec 2026): `singles/<post-id>.jpg`, 1080x1350, replace the plain guide preview on 60 LinkedIn and 30 X
posts and add one designed X post a day; see `tools/carousel/README.md` for the styles. Some X posts reuse the LinkedIn
image on the same guide (listed in `tools/carousel/specs/reuse.json`).

The history of the retired generated images follows.


Made with Kling Image 4.0 on Monid (`kling /promo/v1/image/kling-image-4.0`), free for a limited time, at most 20
images a day per Monid workspace (shared with every other run that uses it). Series mode, 10 related images per run,
2K, 16:9, no watermark. Each image is cut to 1600x900 and saved as JPEG by `fit_images.py`, reviewed by eye (no faces,
no readable text, no logos, no real landmarks), and pushed here; the "Publish social media files" workflow uploads it
to the public bucket: https://xrgxnhaharzibuesjkix.supabase.co/storage/v1/object/public/social/calendar-2026-12/<key>.jpg

The calendar (marketing/social on main) uses each image once on X and once on LinkedIn. a03 was blurred (radius 4)
after generation because its calendar grid showed garbled numbers.

## a01-a10 (made 12 Dec 2026, run 01M9N06NQB8SW20RH9D8YSSFZD)

Prompt: "A series of 10 warm editorial photographs about an international student's university application season,
shot like a calm lifestyle magazine: soft natural window light, shallow depth of field, muted warm palette of cream,
oak wood and ink black with small deep burgundy accents, fine film grain, photorealistic. Strict rules for every image:
no human faces at all (hands are fine), no readable words, letters or numbers anywhere (any paper, screen or sign is
blank or blurred), no logos or brand marks, no real landmarks or recognisable universities. Scenes, one per image:
1) desk at night with laptop, notebook, pen and tea; 2) passport, sealed envelope, blank boarding pass on linen;
3) wall calendar with dates circled in burgundy; 4) hand writing in a notebook with a fountain pen; 5) books with a
graduation cap; 6) suitcase by an airport window at sunrise; 7) empty library reading room; 8) snowy stone campus
courtyard at dawn; 9) three envelopes, one with a burgundy wax seal; 10) desk globe with a paper aeroplane."

## b01-b10 (made 19 Dec 2026, run 01MA72481TX09CN0JZR0Y4RM8H)

Prompt (series, series_amount 10, 2k, 16:9, watermark false):

A series of 10 warm editorial photographs about an international student's year of applying to universities abroad, shot like a calm lifestyle magazine: soft natural light, shallow depth of field, muted warm palette of cream, oak wood and ink black with small deep burgundy accents, fine film grain, photorealistic. Strict rules for every image: no people and no human faces at all, no readable words, letters or numbers anywhere (any paper, screen, sign, card or board is completely blank or blurred), no logos or brand marks, no real landmarks, skylines or recognisable universities. Scenes, one per image: 1) A cosy desk at night with warm string lights, an open laptop with a blank blurred screen, a mug and a small evergreen sprig, festive but quiet. 2) Colourful fireworks over a generic city skyline at night, seen through a window, with a closed notebook on the windowsill. 3) A few coins, a plain blank bank card with no markings and a blank sheet of paper beside a simple calculator with a blank display on a wooden desk. 4) A microscope and glass laboratory flasks on a clean white laboratory bench in soft daylight. 5) An open laptop with a blank screen on a train table by the window, green countryside blurred outside. 6) An antique hourglass with sand running, beside a neat stack of blank papers and a fountain pen on a wooden desk. 7) An empty lecture hall in morning light, curved rows of wooden seats facing a blank board. 8) A corkboard with several blank cream documents and a small empty photo frame held by burgundy pins, above a tidy desk. 9) An open blank notebook, a pen and a cup of coffee on a windowsill at sunrise. 10) Empty rows of seats at an airport departure gate at sunrise, an aircraft visible through tall glass windows.

Image n of the series is b0n (b10 for the tenth). First use: LinkedIn on 21 Dec 2026, X on 24 Dec 2026.

Kling's free promo had ended by 19 Dec, so this run used the regular endpoint (`kling /v1/image/kling-image-4.0`) at $0.063 per 2K image ($0.63 for the ten, approved by the founder). b03 has a soft blur over the calculator keys (the keys showed garbled digits); everything else is as generated.
