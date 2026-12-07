# Ivyward on TikTok: slideshows and UGC videos

From 7 Dec 2026 (founder's decision): TikTok @use_ivyward posts **photo slideshows and UGC-style videos**, no more
faceless voiceover videos. Each day: **2 slideshows + 1 video**, posted automatically through Buffer.
The faceless videos still in Buffer were moved to drafts on 7 Dec; the old calendar (`marketing/social/tiktok_posts.json`
on main) is retired and the Buffer top-up task no longer touches TikTok.

## Daily slots (Lagos time)

| Slot | What |
|---|---|
| 12:40 | slideshow |
| 17:10 | video |
| 19:40 | slideshow |

## The formats (studied in ReelFarm's library on 7 Dec 2026; we make our own, ReelFarm has no plan)

ReelFarm's library (reel.farm → Browse, signed in on the founder's Chrome) holds 9,000+ slideshows that did well,
with views and saves. Any of them can be adapted, not only study-abroad ones. The layouts in `render.mjs`:

- **tips** ("8 BRUTALLY honest premed tips that no advisor will tell you", 10.9M views): photo hook in big pink
  outlined text; numbered tips, outlined heading and body on dark line boxes; one **app** slide (an Ivyward page as a
  phone card under red line boxes) placed as one of the tips, never the first slide; a last tip.
- **label** ("Where the elite educate their children", 365.8K views): one idea per real photo, serif text on white
  line boxes. Best for lists of real things (scholarships, countries, universities) with photos of those places.
- **grid** ("How to study smart...", 807.9K views): 2x2 photo grid hook in white outlined text, then clean cards
  with arrow bullets.

Videos (`video.mjs`), 15–30 s, 1080x1920, with a soft music bed:
- **hook + app demo**: a 5-second AI reaction clip (Kling 2.6 from a MiniMax still) under a "pov:" line, then
  one of our pages scrolling at phone size with a caption, then an end card.
- **AI presenter**: a person talking to camera (HeyGen Avatar 6 Turbo from a MiniMax portrait and HeyGen
  text-to-speech), giving tips, then the app demo and end card.

Voice: all lowercase, short sentences, like a friend who checked. Second person ("you"). The account is Ivyward:
"we" is fine, a made-up "i" with a story is not.

## Rules every post follows

- Facts only from Ivyward's checked data (the Ivyward connector: `scholarship_deadlines`, `find_scholarships`,
  `find_programmes`, `student_visa_steps`) or the site's guides, with the date they were checked.
- No Ivyward prices. Never promise admission. Don't name the founder or say where Ivyward is built.
  Say "application form", not "portal". Product claims only from `src/lib/features.ts` on main.
- **No testimonials and no fake students**: an AI person never says they used Ivyward, got in, or got a
  scholarship. They react to a situation ("pov: ...") or give tips; the brand speaks for itself.
- Photos of real places come from Unsplash and must really show the place named on the slide (check the photo's
  description). AI images are for people (from behind or side-on), desks, documents, rooms; never a real landmark,
  a real person, or a country's passport or emblem.
- Videos with an AI person are posted with Buffer's `isAiGenerated: true` (TikTok requires realistic AI people to
  be labelled).

## How a post is made

1. **Pick** the topics: a different format from yesterday's, subjects not covered in the last 14 days (read
   `posts/*.json` and `videos/*.json` titles), timely ones first (deadlines in the next 6 weeks).
2. **Facts** from the Ivyward connector.
3. **Images and clips** through Monid (the founder's wallet; check `monid_balance` first):
   - Unsplash search `anyapi /unsplash.search_photos` (about $0.008 for 6 results), portrait. Use `imageFull` with
     `&w=1600` added.
   - AI stills `minimax /v1/image_generation`, `image-01`, `aspect_ratio: "9:16"`, $0.0035 each. Prompts say
     "full-frame vertical, edge to edge, no borders" (one came back letterboxed), "no readable text, no logos".
     Its links expire after 24 hours: render the same day.
   - Hook clip `kling /v1/video/kling-2.6-i2v`, 720p, 5 s, audio off: $0.21. Needs the still's URL as https.
   - Presenter: `heygen /text-to-speech`, then `heygen /v1/video/heygen-avatar-6-i2v` with `heygen-avatar-6-turbo`,
     1080p: $3 a minute, but Monid holds 120 s ($6) before each run, so it needs at least $6.50 in the wallet.
   - Daily budget: images and searches under $0.15, one video under $1.50.
4. **Write** `posts/<date>-<letter>.json` (slideshows) or `videos/v-<date>.json` on the `social-media` branch and
   push. The "Render TikTok slideshows and videos" workflow renders, uploads to the bucket and puts a contact sheet
   of each on the `tiktok-previews` branch: `git fetch origin tiktok-previews && git show origin/tiktok-previews:<id>.jpg`.
5. **Look** at every contact sheet: text inside the slide, no clipped words, photo fills the frame, nothing wrong in
   the photo. To fix one, change the file under a new id (`-a2`) and push again.
6. **Schedule** in Buffer (organization 6b051792f0d9ba7876b9bf0d, TikTok channel 6b0a8af08541f09ecbd01736),
   `schedulingType: automatic`, `mode: customScheduled`, `dueAt` at the slot:
   - slideshow: `assets` = every slide as `{image: {url: <bucket>/tiktok-slides/<id>/01.jpg, metadata: {altText}}}`
     in order, `text` = the caption, `metadata.tiktok.title`.
   - video: `assets: [{video: {url: <bucket>/tiktok-videos/<id>.mp4}}]`, `metadata.tiktok: {title, isAiGenerated}`.
   Buffer's free plan holds 10 scheduled posts per channel: never more than 10 on TikTok.

Bucket: `https://xrgxnhaharzibuesjkix.supabase.co/storage/v1/object/public/social/`.

## Spec files

Slideshow (`posts/<id>.json`): `{id, format: "tips"|"label"|"grid", title, caption, accent?, facts, slides: [...]}`.
Slide types: tips `hook {text, image}`, `tip {heading, body, image}`, `app {heading, labels[], image: {shot: {url}}}`;
label `slide {text, sub, image, hook?, size?}`; grid `hook {text, images[4]}`, `card {title, items[], note?}`.
`*word*` highlights a word. Images: https URLs, or `{shot: {url}}` for one of our pages captured at phone size.

Video (`videos/<id>.json`): `{id, title, caption, segments: [...], music?: false}`. Segments: `clip {url, seconds,
text?, audio?}`, `scroll {url, seconds, text?, textPos?}`, `card {text, sub, seconds}`.
