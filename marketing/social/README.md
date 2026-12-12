# Ivyward on X, LinkedIn and TikTok (through Buffer)

**Status (12 Dec 2026):** the X and LinkedIn calendar below ends on 13 Dec 2026. The "Ivyward social: Buffer top-up"
task is still on (every 3 hours); once every entry is in the past it writes nothing and says the calendar has
finished. A new calendar has to be written and added here for X and LinkedIn to keep posting.

**TikTok changed on 7 Dec 2026:** photo slideshows and UGC-style videos, 2 slideshows + 1 video a day, made and
scheduled by the daily task "Ivyward TikTok: daily slideshows and video". The playbook, renderers and posts live on
the `social-media` branch in `tiktok/` (start with `tiktok/README.md`). The top-up task below no longer touches TikTok.

Samson, 29 Nov 2026: two weeks of posts written in one go, loaded into Buffer, no daily drafting run. Buffer stays
on the free plan, which holds at most **10 scheduled posts per channel at a time** (drafts are unlimited). So the
posts live here, and a small scheduled task ("Ivyward social: Buffer top-up") moves the next ones into Buffer as
slots open. It never writes new posts.

## The calendar (30 Nov – 13 Dec 2026, Lagos time)

| File | Channel | Per day | Times (Lagos) |
|---|---|---|---|
| `x_posts.json` (from `x_2026-11-30.py`) | X, @use_ivyward | 15 (text, guide share card images, guide links) | 07:32 … 20:46 |
| `linkedin_posts.json` (from `linkedin_2026-11-30.py`) | LinkedIn, Ivyward company page | 3, each with the guide's share card | 08:36, 12:42, 17:18 |
| `tiktok_posts.json` (from `tiktok_2026-11-30.py`) | TikTok, @use_ivyward | **retired 7 Dec 2026** (faceless videos; the unposted ones are drafts in Buffer) | — |

Each entry has `id`, `dueAt` (ISO, +01:00), `text`, and `image` (+ `alt`) or `url` (TikTok video). Images are the
site's own share cards (`https://tryivyward.com/guides/<slug>/opengraph-image`). TikTok videos are rendered with
`marketing/video/render.mjs` (spec `"tall": true`) and served from the public Supabase Storage bucket `social`
(`https://xrgxnhaharzibuesjkix.supabase.co/storage/v1/object/public/social/tiktok/<id>.mp4`), uploaded by the
workflow on the `social-media` branch.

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
     and the asset: X/LinkedIn `{image: {url, metadata: {altText: alt}}}` when the entry has an image; TikTok
     `{video: {url}}` plus `metadata.tiktok: {title, isAiGenerated: true}` (the voiceover is AI-generated).
4. An entry whose `dueAt` passed less than 2 hours ago and that never reached Buffer: schedule it 10 minutes from
   now (then 15, 20 … for the next ones), so nothing is lost after a missed run. Older ones: skip and list them.
5. If a TikTok video URL isn't there yet (Buffer says it can't fetch it), leave that entry for the next run.
6. Message Samson only when something needs him: a channel disconnected or locked, a post in status `error`
   (say which and Buffer's error), or entries skipped because they were too late.
