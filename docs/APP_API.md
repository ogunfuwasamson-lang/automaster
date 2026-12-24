# the app API

What Ivyward's phone apps read from this server, send to it, and need set up around it. The iPhone app lives in a
repository of its own; the Android app will use the same contract.

The rule behind all of it: **one brain**. The apps hold no rules of their own about deadlines, whose turn it is, credits or
what may be sent. They ask the same libraries the website asks, and draw the answer.

| | where |
| --- | --- |
| one answer per screen | `src/lib/app/`, routes under `src/app/api/app/v1/` |
| the shape of every answer | `src/lib/app/contract.ts` |
| signing in without cookies | `src/lib/bearer.ts`, `requireUser()` in `src/lib/supabase/server.ts` |
| alerts and the Lock Screen card | `src/lib/push.ts`, `src/lib/push-rules.ts` |
| buying through Apple | `src/lib/apple-store.ts` |
| finishing a form on the phone | `phone/`, `src/lib/phone.ts`, `src/app/api/runner/engine/route.ts` |
| the tables | `supabase/migrations/0059_phone_apps.sql` |

## signing in

The app talks to Supabase itself and sends its access token on every request: `Authorization: Bearer <token>`. Only
something shaped like a JWT counts, so a Chrome extension key never passes for one. A route that works for the website
works for the app with no change.

1. `GET /api/app/v1/config` (no sign-in): where Supabase is, which sign-ins are on, what's for sale, the legal pages, and
   `oldest`. An app older than `oldest` asks to be updated and does nothing else.
2. one of three ways in:
   - **email**: `POST /api/auth/email-code {email}` sends six digits; the app checks them with Supabase. The answer is the
     same whether or not the address has an account, with the website's limits. The reviewers' address
     (`APP_REVIEW_EMAIL`) gets `{with: "password"}`.
   - **Apple**: the phone's own sheet, then Supabase's `id_token` grant with a nonce.
   - **Google**: the phone's browser sheet with PKCE, back on `ivyward://`. Offered only with `APP_GOOGLE_SIGNIN` set.
3. `POST /api/app/v1/session {ref?, creator?, timezone?, name?, appleCode?}` once after every sign-in: a new account gets its
   welcome credits, whoever invited them is credited, and Apple's code is kept (sealed) so the account can be given back to
   Apple when it's deleted. It answers `{user, isNew, needsSetup, agreed}`.
4. `POST /api/app/v1/agree {ai: true}` when `agreed` is false. Apple wants a clear yes before anything personal goes to an
   AI, so the app shows nothing else until it has one. It's asked once per account and kept in `profiles.ai_agreed_at`.

## reading

`GET /api/app/v1/…` answers with everything one screen shows. Dates are `YYYY-MM-DD` or ISO times, never sentences, except
where the sentence is the point. An `href` is a website path; the app knows which screen that is.

Every answer has an `ETag`. The app opens on its saved copy and asks again with `If-None-Match`, so most answers are an
empty `304`.

| path | what it draws |
| --- | --- |
| `home`, `journey`, `updates`, `agents` | the first screen, the map of the whole way, what happened, who's working on what |
| `applications`, `applications/{id}` | the passes; one application, with its essays, documents, fee, questions and form |
| `applications/{id}/packet`, `/plan`, `/record` | what they read before signing; the angle behind the essays; what the school received |
| `essays/{id}`, `drafts/{id}` | one essay; one letter, with what sending it costs |
| `messages`, `messages/{id}` | the talks with schools; one of them |
| `shortlist`, `programmes/{id}`, `scholarships/{id}` | what fits, and why |
| `move` | offers first; then money, visa, travel, the city |
| `practice` | practice interviews: all, or `?application=` one |
| `profile`, `profile/chapters/{id}`, `cvs`, `documents`, `documents/{id}` | what every form gets filled in from; `cvs` is the CV made for each school |
| `credits`, `logins`, `settings`, `reports`, `reports/{id}` | the rest of their own things. `credits` has no prices: on a phone those are the store's |
| `onboarding`, `onboarding/first` | setting up, and the first matches |
| `widget` | the Home Screen widget |

## when something's wrong

`{error, code?}`. `error` is written for the person and shown as it is. `code` is for the app: `credits` opens the credits
page, `expired` starts a sign-in again.

`400` it doesn't read · `401` sign in again · `402` not enough credits, or a plan's limit · `403` Google wasn't allowed
enough · `404` not theirs, or gone · `409` already being done · `410` too late · `500`, `502`, `503` ours, or a service we use

## writing

Almost everything goes through the website's own routes: signing an application is `POST /api/approvals/{id}`, answering a
question `POST /api/questions`, a letter `POST /api/messages/{id}`, and so on. Nothing is submitted without a signed packet,
whoever asks: the database refuses it too.

Only the apps send these:

| | |
| --- | --- |
| `POST programmes {text}` | a programme they found, by name or by its page. a credit |
| `POST goals {next?, later?, why?, budget?}` | what they're aiming for, in their words |
| `POST onboarding/first {pass: [id]}` | the first matches they passed on |
| `POST connect {what, challenge}`, then `POST connect/finish {trip, verifier, code?}` | Gmail or the calendar. see below |
| `POST devices`, `DELETE devices` | this copy of the app is signed in, or no longer is |
| `POST activities {install, application, token, on}` | an application's progress is on this phone's Lock Screen |
| `PATCH alerts {kinds?, quiet?}` | which alerts, and the quiet hours |
| `POST purchases/apple {transactions}` | what they bought |

**Connecting Gmail or a calendar.** Google's screen opens in the phone's browser sheet, which isn't signed in to Ivyward.
So the trip carries a sealed note of who started it, and the app keeps a secret and sends only its fingerprint, as in PKCE.
Whoever picks up the link on the way back can't finish without that secret and the same account. It comes back to
`/auth/app/connected`, which opens `ivyward://connected`.

**What the agents ask.** `home` and `messages/{id}` carry the questions waiting for an answer (`approvals` on the server): what a
school decided, whether a form from an email may be filled in, which of two papers is right. Each is worded once, in
`src/lib/app/decide.ts`, and opens by its own address, `/dashboard?decide={id}`. The answer is
`POST /api/approvals/{id} {decision: "approve" | "reject", choice?}`. `choice` is one of the question's `options`, or their own
words when it's `free`. A `409` means it was answered somewhere else first.

**Documents** go straight to Supabase storage, to `documents/{user}/{document}/{file}`, then `POST /api/documents` says what
they are. Ten megabytes at most, as on the website.

## alerts

`pushDue()` runs with the worker and sends what `notifications` already holds: the app adds no notices of its own.
`push-rules.ts` decides which go to a phone, and is where to add a new kind.

- each kind can be turned off (`yours`, `sent`, `replies`, `matches`, `deadlines`, `money`, `news`). `news` is off until they
  ask for it. Anything that asks them to pay is never an alert (App Store rule 4.5.4).
- quiet from 22:00 to 7:00 where they are, unless they change it. What waited goes in the morning, as one alert when there
  are more than two.
- an alert says what happened, never an essay, a letter, a number or a document.

```json
{
  "aps": {
    "alert": { "title": "Eastmere wants to meet you", "body": "Pick one of three times." },
    "sound": "default", "badge": 2, "thread-id": "<application id>", "category": "OPEN",
    "interruption-level": "time-sensitive", "mutable-content": 1
  },
  "href": "/messages?t=…",
  "ids": ["<notification id>"],
  "look": "dome"
}
```

`category` is the set of buttons: `SIGN`, `ANSWER`, `DRAFT`, `FORM` (fill in a form from an email, or look first), `OPEN`. `look`
is the school's landmark, for the picture on it. The app swaps in the times to pick from when an alert is an invitation. An
address Apple says is dead is forgotten.

When a school writes, `src/lib/reply-notice.ts` words the notice. It says who wrote and never what: a decision reads the same
whether it's a yes or a no, because it shows on a locked phone.

**The Lock Screen card.** The app starts it when a form is on its way, and sends its address to `activities`. `pushActivities()`
keeps it current: `{state: working | yours | waiting | sent | ended, line, at, of, page}`.

## buying through Apple

`com.ivyward.app.credits.60` (used up) and `com.ivyward.app.pro.monthly` (a subscription). The names are in `apple-store.ts`
and have to match App Store Connect.

- the phone sends each purchase as Apple signed it, with the person's own id inside (`appAccountToken`). We check the
  signature against Apple's root, then grant it once: `store_purchases` is keyed by Apple's id. The phone finishes a purchase
  only after our yes, so one that failed comes back by itself.
- `POST /api/billing/apple` hears about renewals and refunds from Apple. A refund takes the unspent credits back
  (`store_refund`).
- **a pack bought here never expires**: rule 3.1.1 says bought credits may not. The website's pack lasts 30 days.
- test purchases count only for the reviewers' account and for staff.
- Pro bought with Apple can only be cancelled with Apple. Deleting an account says so.

## finishing a form on the phone

The cloud goes first wherever a school allows it. When a site only opens on the applicant's own device, the form goes to the
app, even if their Chrome is open: `ownBrowser()` in `src/lib/phone.ts` is the one place that decides. Chrome is for people
without the app, for a site that turns phones away too, and for anyone who chose it.

It's one engine with three homes. `runEngine()` in `src/lib/cloud-engine.ts` knows nothing about browsers; `phone/src/phone-page.ts`
gives it the app's own, as Playwright does in the cloud and `extension/src/chrome-page.ts` does in Chrome.

- **`phone/dist/engine.js` is the brain.** It runs in the phone's JavaScript engine, inside the app, away from the school's page.
- **`phone/dist/hands.js` are the hands.** They run beside the school's page, in a world its scripts can't see.
- the app gives the brain one function, `__send(id, name, json)`, and answers with `__done(id, ok, json)`. What happens on the
  phone goes in through `__event(json)`. The names are listed in `phone/src/app.ts`.
- it asks this server for the rest through `POST /api/runner/engine`, as the extension does, with `on: "phone"`.

What it will never do:

- press the last Submit. The applicant reads every answer in a list first, then presses the school's own button themselves.
- learn a passport or ID number. Those stay in the phone's safe, are typed in by the app, and the app masks them in
  everything that leaves it. The server hears "filled in", with an empty value (`src/lib/never-fill.ts`).
- read or send anything from a page that asks for a card.
- solve a check that asks if they're human, hide what it is, or go round a block. A person's step is the person's.
- carry on while they're touching the page. Their hands win, and what they changed is read back.
- type anything into a site it can't place. A page outside the school's own site stops the run. The app asks this server if the
  site is the school's (`school_site`), and only then the applicant.

The questions go to this server, never the page. A list of more than 300 choices goes as a plain question, and the answer is
looked for on the phone, in the whole list (`toSend` in `src/lib/runner-map.ts`, `sameOption` in `src/lib/same-answer.ts`).

A step that needed the phone once, such as a sign-in, goes back to the cloud afterwards (`to_cloud`), so the phone can be put
down.

**Trying it.** `phone/demo/` is a made-up school with a whole application to fill in, and a stand-in for this server. The app
ships it as its practice form, `tests/phone-engine.test.ts` runs it, and Apple's reviewers can use it with nobody's details.

## links that open the app

`/.well-known/apple-app-site-association` lists the pages that open in the app when it's there (`appLinks()` in
`src/lib/app-store.ts`). It answers `404` until `APPLE_TEAM_ID` is set. An email's links stay ordinary website links: they work
with or without the app.

## what the app carries from here

Built here, copied into the app's repository, never edited there:

```bash
node scripts/app-models.mjs ../ivyward-ios/Packages/IvywardCore/Sources/IvywardCore/API.swift
```

```bash
node tests/app-samples.ts ../ivyward-ios/Packages/IvywardCore/Sources/IvywardCore/Samples
```

```bash
npm run build:phone && cp phone/dist/{engine,hands,demo}.js ../ivyward-ios/FormEngine/
```

The first writes the Swift types from `contract.ts`. The second writes a made-up applicant's whole season, through the same
code that answers a real one: it's what the app shows its reviewers and what its pictures are taken from. The third is the
form engine.

Changing an answer: add fields freely, since an app that doesn't know one ignores it. Don't rename or remove one while an
app that reads it is still out there; raise `APP_OLDEST_VERSION` first.

## setting it up

1. **the database**: apply `0059_phone_apps.sql` by hand, with the founder's yes, before deploying.
2. **Apple** (developer.apple.com, Certificates, Identifiers & Profiles):
   - an app id `com.ivyward.app` with Sign in with Apple, push notifications, associated domains, app groups and
     time-sensitive notifications; and ids ending `.widgets`, `.notices` and `.share` with app groups. The group is
     `group.com.ivyward.app`.
   - a key with Sign in with Apple on: `APPLE_SIGNIN_KEY_ID`, `APPLE_SIGNIN_KEY`.
   - a key with Apple Push Notifications on: `APPLE_PUSH_KEY_ID`, `APPLE_PUSH_KEY`.
   - `APPLE_TEAM_ID`. A key is its `.p8` file as one line of base64; both are kept as deploy secrets.
3. **Supabase** (Authentication): turn on Apple with the client id `com.ivyward.app`; allow `ivyward://**` as a redirect if
   Google is offered.
4. **Google Cloud**: `https://tryivyward.com/auth/app/connected` as an authorised redirect, if Gmail is connected directly.
5. **App Store Connect**: the two products above; the server address for notices, version 2,
   `https://tryivyward.com/api/billing/apple`; a review account in `APP_REVIEW_EMAIL`, holding made-up data only.
6. **the rest**: `NEXT_PUBLIC_CONTACT_EMAIL` if a person answers there (Help hides that row without it).
7. **once Apple approves the app**: `APP_STORE_URL`. From then on the website offers the app before Chrome.

Nothing here changes for people without the app until step 7.
