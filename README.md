<p align="center">
  <img src="docs/readme/banner.svg" alt="FollowNote" width="100%">
</p>

<p align="center">
  <i>Who unfollowed you? Your own data export already knows.</i><br>
  <sub>FollowNote for Instagram · runs in your browser · sends nothing anywhere</sub>
</p>

<p align="center">
  <img alt="network requests: 0" src="https://img.shields.io/badge/network_requests-0-1f9d55?style=flat-square">
  <img alt="runtime dependencies: 1" src="https://img.shields.io/badge/runtime_deps-1-101828?style=flat-square">
</p>

<p align="center">
  <a href="#why">Why</a> •
  <a href="#what-you-get">What you get</a> •
  <a href="#what-it-wont-tell-you">What it won't tell you</a> •
  <a href="#how-it-works">How it works</a> •
  <a href="#getting-your-data">Getting your data</a> •
  <a href="#faq">FAQ</a><br>
  [English]
  [<a href="README.ko.md">한국어</a>]
</p>

## Why

Every "who unfollowed me" app wants one of two things: your password, or permission to
scrape your profile. Some want money on top of that, usually for a "see who viewed your
profile" feature that cannot exist, because Instagram doesn't record it anywhere you can get to.

Meanwhile Instagram will happily hand you a ZIP of your own account data if you ask. Followers,
following, DMs, login history, all of it. It's just a pile of JSON nobody wants to read.

So FollowNote reads it for you. You drop the ZIP into a browser tab, the tab does the math,
and that's the whole trip. No account, no upload, no server to upload to. Close the tab and
it's gone.

It also won't pretend. If the export can't answer a question, the app says so. If an answer
is a guess, it gets a yellow **estimate** badge. I'd rather show you a badge than a confident lie.

## What you get

<img src="docs/readme/summary-en.jpg" align="right" width="240" alt="Summary tab: 57 people not following back, with follower and following tiles">

**Summary.** The number you came for: people you follow who don't follow you back, and how
that changed since last time. Below it, followers / following / mutuals, plus Instagram's
own 90-day numbers (profile visits, unfollows) if your export has them.

It also shows the date range of each data type, because it's very easy to pick "Last year"
instead of "All time" in the export dialog and then wonder where half your followers went.

**Follow.** Not following back, fans (they follow you, you don't), mutuals. Searchable, sortable.

**Vanished.** DM threads where the other person's name got replaced with Instagram's generic
placeholder. That happens when they block you *or* delete/deactivate their account, and the
export doesn't say which. So: estimate.

**DM.** Who you actually talk to, a monthly chart per person, and who drifted away
(50+ messages, then 90 days of nothing). Group chats and notes-to-self are skipped.

**Security.** Login and logout records grouped by device, devices that showed up on a single
day, a time-of-day table, and account change history. IPs aren't looked up on a map. That
would need a network request.

**Compare.** Feed it an older export, or a small record file you saved last time, and it
shows new followers, unfollowers, people gone from both lists, and newly vanished DMs.

<img src="docs/readme/card-en.jpg" align="right" width="240" alt="Result card dialog with a pastel PNG preview">

**Result card.** A 1080×1920 PNG for stories: follow-back rate, DM total, most active hour.
Numbers only. Other people's usernames stay out unless you tick a box, and then it warns
you before you share.

**Korean and English.** The app opens in your browser's language. The button in the top
right switches it and remembers your pick. Your results stay on screen when you switch.

<br clear="right">

## What it won't tell you

| You want to know | Reality |
|---|---|
| Who viewed my profile | Not in the export. Not anywhere you can get it. Apps that say otherwise are guessing. |
| Who blocked me, for sure | Blocking and account deletion look identical in the data. |
| Who liked someone else's post | Your export only contains *your* activity. |

These show up in the app as **not available**, with a one-line explanation. No upsell.

## How it works

<p align="center">
  <img src="docs/readme/flow.svg" alt="export.zip goes into the browser tab: unzip (JSON only), parse, count, screen. The arrow to the internet is crossed out." width="100%">
</p>

A few things that took longer than they should have:

- **Exports are big.** A full one can be ~155 MB, mostly photos and videos. FollowNote streams the
  ZIP with [fflate](https://github.com/101arrowz/fflate) and only inflates `.json` entries.
  The media never touches memory.
- **The text is broken.** Instagram writes UTF-8 bytes as if they were Latin-1, so Korean
  `한` arrives as `"í\u0095\u009c"`. Every string gets repaired before anything else.
- **People upload the wrong thing.** HTML exports, Facebook files, two accounts mixed together,
  and ZIPs that come out corrupted when downloaded through the Naver app on Android. Each one
  gets its own "here's how to re-download" message.
- **Safari forgets.** Snapshots for Compare live in IndexedDB (follower IDs and dates, never
  DM text), but Safari clears that after 7 days without a visit. So you can also save a record
  file and load it next time.
- **"No network requests" is enforced, not promised.** The built page ships with a CSP of
  `default-src 'none'; connect-src 'none'`, and a test scans `dist/` for `fetch`,
  `XMLHttpRequest`, `WebSocket`, `sendBeacon` and external URLs. If one sneaks in, the check fails.

No framework, no chart library. Vanilla TypeScript, SVG and one CSS file. The whole app is
about 100 KB of JS before gzip.

```text
src/
├── input/     what did you just drop? ZIP, loose JSON, or something else
├── parse/     export JSON → plain objects, text repaired
├── metrics/   follow, DM, vanished, security, compare, card (pure functions)
├── store/     IndexedDB snapshots
└── ui/        vanilla DOM
```

## Getting your data

<img src="docs/readme/start-en.jpg" align="right" width="240" alt="Start screen with a ZIP picker and the four export steps">

1. In the Instagram app, open Accounts Center → **Download your information**.
2. Format: **JSON**. Not HTML. Date range: **All time**.
3. Select **Followers and following**. Add **Messages** if you want the DM tabs.
4. Wait for the notification. The download link **expires after 4 days**.

Then drop the ZIP on the start screen. A full export takes a few seconds on a laptop and
can take tens of seconds on a phone.

<br clear="right">

## FAQ

**Does my DM text get uploaded?**
No. It isn't stored locally either. The app counts messages and keeps the text only in the
tab's memory while it's open.

**Why so many "estimate" badges?**
Because some things really can't be told apart from the export. A deactivated account and an
account that blocked you leave the same trace.

**Is there a hosted version?**
Not yet. When there is, the analyzer will live on its own origin with the CSP above, away from
anything that runs ads or third-party scripts.

**Why "FollowNote" and not something with "gram" in it?**
Because it isn't an Instagram product, and the name shouldn't suggest it is.

---

<sub>Not affiliated with, endorsed by, or connected to Meta or Instagram. "Instagram" is used only to describe which export file this reads. Screenshots use made-up test data; <code>@sleepy.coder</code> is not a real account.</sub>

<sub>No license yet. All rights reserved for now.</sub>
