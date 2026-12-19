# Ivyward on X, LinkedIn and TikTok (through Buffer)

**Status (12 Dec 2026):** a new one-month calendar runs from 14 Dec 2026 to 13 Jan 2027 (below). The first one
(30 Nov – 13 Dec) is kept in `archive/`. The next calendar is needed by 13 Jan 2027.

**TikTok changed on 7 Dec 2026:** photo slideshows and UGC-style videos, 2 slideshows + 1 video a day, made and
scheduled by the daily task "Ivyward TikTok: daily slideshows and video". The playbook, renderers and posts live on
the `social-media` branch in `tiktok/` (start with `tiktok/README.md`). The top-up task below no longer touches TikTok.

Samson, 29 Nov 2026: two weeks of posts written in one go, loaded into Buffer, no daily drafting run. Buffer stays
on the free plan, which holds at most **10 scheduled posts per channel at a time** (drafts are unlimited). So the
posts live here, and a small scheduled task ("Ivyward social: Buffer top-up") moves the next ones into Buffer as
slots open. It never writes new posts.

## The calendar (14 Dec 2026 – 13 Jan 2027, Lagos time)

| File | Channel | Per day | Times (Lagos) |
|---|---|---|---|
| `x_posts.json` | X, @use_ivyward | 15: text, guide links, designed images and carousels (465 in all; from 20 Dec, 61 with designed media) | 07:32 … 20:46 |
| `linkedin_posts.json` | LinkedIn, Ivyward company page | 3, each with a designed image or a PDF carousel (93 in all) | 08:36, 12:42, 17:18 |

Both files are built by `python3 x_2026-12-14.py` from `x_days_2026_12_14_{a,b}.py` and
`linkedin_days_2026_12_14_{a,b}.py`. The build checks every post before it writes anything: X's 280-character limit
(a link counts as 23), each guide link against `src/content/guides`, the rules below, and that each generated image is
in `carousels.json` belongs to a calendar post. Edit the `*_days_*` files (or `carousels.json`) and build again; never edit the post JSON by hand.

Each entry has `id`, `dueAt` (ISO, +01:00) and `text`, and may have `image` (+ `alt`), `images` (+ `alts`: one
designed image or an X carousel of up to 4) or `document` (`{url, title}`, LinkedIn PDF carousels). Since 19 Dec 2026
the generated photos below are retired, and `carousels.json` decides the media (built on the `social-media` branch):
- list posts get real-photo carousels, under `media/calendar-2026-12/carousels/`;
- the posts that used the plain guide share card (60 on LinkedIn, 30 on X) get a designed single image, and one X
  text post a day gets one too, under `media/calendar-2026-12/singles/` (styles in `tools/carousel/README.md`);
- the X mood posts that used a generated photo go out as plain text.
Images used before 19 Dec:
- the site's own share cards: `https://tryivyward.com/guides/<slug>/opengraph-image`;
- 20 generated images (Kling Image 4.0, free on Monid for a limited time, 20 images a day per workspace): scenes and
  objects only, with no faces, no readable text, no logos and no real landmarks. They're in `media/calendar-2026-12/` on
  the `social-media` branch, which uploads them to the public Supabase Storage bucket `social`:
  `https://xrgxnhaharzibuesjkix.supabase.co/storage/v1/object/public/social/calendar-2026-12/<key>.jpg`. The keys and
  alt texts are in `IMAGES` in `x_2026-12-14.py`.

Dated facts in this calendar come from the site's guides as checked on 11–12 Dec 2026 (scholarship rounds, the UK
Graduate visa change on 1 Jan 2027, January MBA rounds, UCAS on 13 Jan, Sweden on 15 Jan). If a guide changes before a
post goes out, change the post too.

The first calendar (30 Nov – 13 Dec 2026, with the retired TikTok videos) is in `archive/`, built by `x_2026-11-30.py`,
`linkedin_2026-11-30.py` and `tiktok_2026-11-30.py`.

Rules the posts follow (and any edit must keep): facts only from official sources or the site's checked guides; no
Ivyward prices; never promise admission; no testimonials or made-up students; don't name the founder or say where
Ivyward is built; say "application form", not "portal". The X voice follows the "Ivyward X Tweet Generator" brief
(warm, slightly playful, light Nigerian flavour, ≤280 characters).

## Buffer

- Organization "My organization" `6b051792f0d9ba7876b9bf0d`, time zone Africa/Lagos.
- Channels: X `6b0a89088541f09ecbcfec94`, LinkedIn page `6b0b99ea8541f09ecbde1b18`, TikTok `6b0a8af08541f09ecbd01736`.
- Loaded by hand on 29 Nov: X 10 scheduled (30 Nov 07:32–14:48) + 14 drafts (to 1 Dec 15:42); LinkedIn 10 scheduled
  (30 Nov–3 Dec 08:36); TikTok 10 scheduled (30 Nov 07:05–1 Dec 21:10).

## What the top-up run does (every 3 hours, 06:xx–21:xx Lagos)

1. `get_account` for the current time. For each channel, `list_posts` (organization above, that channel) with
   status `scheduled`, `draft`, `sending` and `sent`, dueAt from now − 1 day to the end of the calendar.
2. A calendar entry is **already in Buffer** when a post on that channel has the same `dueAt` (compare in UTC).
   Never create a second post for an entry that's already there.
3. Count the channel's `scheduled` posts. While it's under 10, take the next entries by `dueAt` that are not in
   Buffer, or that are in Buffer only as a draft, and whose `dueAt` is at least 10 minutes from now:
   - a **draft** with that `dueAt`: `edit_post` with `postId`, `mode: "customScheduled"`, the same `dueAt` and
     `saveToDraft: false` (if Buffer refuses, `create_post` with `draftId` = the draft's id and the same fields);
   - **not in Buffer**: `create_post` with `schedulingType: "automatic"`, `mode: "customScheduled"`, `dueAt`, `text`,
     and the media, uploading each file first with `upload_asset` (from its URL) and attaching it by id:
     - `image` (+ `alt`): one `{image: {id, metadata: {altText: alt}}}`;
     - `images` (+ `alts`), on X or LinkedIn: each image in order, up to 4, `{image: {id, metadata: {altText: alts[i]}}}`;
     - `document` (`{url, title}`), LinkedIn carousels: one `{document: {id, title}}` (a swipeable PDF);
     - none of these: a text-only post.
     TikTok `{video: {url}}` plus `metadata.tiktok: {title, isAiGenerated: true}` (the voiceover is AI-generated).
4. An entry whose `dueAt` passed less than 2 hours ago and that never reached Buffer: schedule it 10 minutes from
   now (then 15, 20 … for the next ones), so nothing is lost after a missed run. Older ones: skip and list them.
5. If a TikTok video URL isn't there yet (Buffer says it can't fetch it), leave that entry for the next run.
6. Message Samson only when something needs him: a channel disconnected or locked, a post in status `error`
   (say which and Buffer's error), or entries skipped because they were too late.
