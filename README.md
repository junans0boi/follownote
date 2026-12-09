<p align="center">
  <img src="docs/readme/banner.svg" alt="FollowNote for Instagram: 0 network requests" width="100%">
</p>

<p align="center">
  <b>English</b> · <a href="README.ko.md">한국어</a>
</p>

<p align="center">
  <img alt="network requests: 0" src="https://img.shields.io/badge/network_requests-0-1f9d55?style=flat-square">
  <img alt="servers: none" src="https://img.shields.io/badge/servers-none-101828?style=flat-square">
  <img alt="frameworks: also none" src="https://img.shields.io/badge/frameworks-also_none-cfe0ff?style=flat-square">
  <img alt="runtime deps: 1" src="https://img.shields.io/badge/runtime_deps-1-ffec8a?style=flat-square">
  <img alt="tests: 142 passing" src="https://img.shields.io/badge/tests-142_passing-c6eed8?style=flat-square">
</p>

---

```console
$ whoami
someone who wants to know who unfollowed them

$ give-password-to-random-app.sh
nope.

$ open follownote
> drop export.zip
> reading 155 MB in your browser .......... done
> network requests sent: 0
> not following you back: 57   (some may be deactivated: estimate)
```

**FollowNote** reads the official data export that Instagram already lets you download, and
does all the math **inside your browser tab**. No login, no password, no server, no
"we value your privacy" banner followed by eleven trackers. The ZIP goes in, numbers come out,
and the bytes never leave your device.

It also refuses to lie. If something can't be known from the export, the app says
**"not available"** instead of selling you a "see who viewed your profile" button.
If something is a guess, it wears an **estimate** badge.

> [!NOTE]
> Not affiliated with, endorsed by, or connected to Meta or Instagram.
> "Instagram" is used here only to describe what kind of file this reads.

## Screenshots

<p align="center">
  <img src="docs/readme/start.jpg" width="260" alt="Start screen: pick your export ZIP">
  &nbsp;
  <img src="docs/readme/summary.jpg" width="260" alt="Summary: 57 people not following back, follower and following tiles">
  &nbsp;
  <img src="docs/readme/card.jpg" width="260" alt="Shareable result card with numbers only">
</p>

<p align="center"><sub>All screenshots use made-up fixture data. <code>@sleepy.coder</code> is not a real account (probably).</sub></p>

## What it can tell you

Honesty legend: ✅ straight from the export · 🔎 combined, so it's an **estimate** · ❌ not in the data, so **not available**

| Tab | What you get | |
|---|---|---|
| **Summary** | People not following you back, with the change since last time. Follower / following / mutual tiles. Instagram's own 90-day numbers (profile visits, unfollows) when the export includes them. Date range per data type, so you know if you picked "Last year" instead of "All time" (everybody does). | ✅ |
| **Follow** | Not following back, fans (they follow you, you don't), mutuals. Search and sort. | ✅ 🔎 |
| **Vanished** | 1:1 DMs whose partner turned into "Instagram 사용자" (Instagram User). Blocked you, or deleted / deactivated: the export can't tell which. | 🔎 |
| **DM** | Who you talk to most, monthly graph, who drifted away (50+ messages, then 90 days of silence). Group chats and notes-to-self are left out. | ✅ 🔎 |
| **Security** | Login / logout records grouped by device, devices seen on only one day, time-of-day table, account change history. IPs are not geolocated (that would need a network request, see above). | ✅ 🔎 |
| **Compare** | Drop an older export or a saved record file: new followers, unfollowers, people gone from both lists, newly vanished DMs. | ✅ 🔎 |
| **Result card** | A 1080×1920 PNG with numbers only (follow-back rate, DM total, most active hour). No usernames unless you tick a box, and then it warns you. | ✅ |

### What it can't tell you (and neither can anyone else)

| Question | Answer |
|---|---|
| Who viewed my profile? | ❌ Not in the export. Apps that claim this are guessing or scamming. |
| Who blocked me, for sure? | ❌ Blocking and deleting look the same in the data. Hence **estimate**. |
| Who liked someone else's post? | ❌ Your export only has your own activity. |

## How it works

<p align="center">
  <img src="docs/readme/flow.svg" alt="export.zip goes into the browser tab: unzip JSON only, parse, count, screen. Arrow to the internet is crossed out." width="100%">
</p>

- **Streaming unzip** with [`fflate`](https://github.com/101arrowz/fflate). Only `.json` entries are inflated; your 150 MB of photos and videos are skipped, not loaded into memory.
- **Mojibake repair.** Instagram's export stores UTF-8 text as if it were Latin-1, so `í\u0095\u009c` has to become `한`. Every string gets fixed.
- **Format sniffing.** Full export, follow-only export, several ZIPs at once, or loose JSON files: all accepted. An HTML export, a Facebook file, a corrupted ZIP or a mix of two accounts gets a specific "here's how to re-download" message instead of a stack trace.
- **Snapshots** go to IndexedDB: follower and following IDs plus dates, nothing else. Safari wipes that after 7 days of not visiting, so you can also save it as a small JSON record file.
- **CSP** in the built HTML: `default-src 'none'; connect-src 'none'`. The browser itself would block a request even if we wrote one by accident.
- **A test that greps the build** for `fetch`, `XMLHttpRequest`, `WebSocket`, `sendBeacon` and external URLs. If one sneaks into `dist/`, `npm run check:dist` fails.

## Get your export

1. Instagram app → Accounts Center → **Download your information**.
2. Format **JSON** (not HTML), date range **All time**.
3. Pick **Followers and following**. Add **Messages** if you want the DM tabs.
4. Wait for the notification. The download link **expires in 4 days**, so grab it.

## Project layout

```text
src/
├── input/     # what did the user just drop? ZIP / JSON / nonsense. Streaming unzip.
├── parse/     # export JSON → plain objects, mojibake fixed
├── metrics/   # follow, DM, vanished, security, compare, card: pure functions
├── store/     # IndexedDB snapshots
└── ui/        # vanilla DOM, one CSS file, zero frameworks
tests/
└── fixtures/  # builds fake export ZIPs that mimic the real key structure
```

No React, no state library, no chart library. Charts are SVG and CSS. The only runtime
dependency is `fflate`, because writing an inflate implementation is where fun goes to die.

## FAQ

**Is my DM text uploaded anywhere?**
No. It isn't even saved locally. The app counts messages and forgets the text when you close the tab.

**Why does it say "estimate" so much?**
Because the export genuinely can't distinguish some cases, and we'd rather show a yellow badge than a confident lie.

**Why vanilla TypeScript?**
Six tabs don't need a framework. The whole app is about 80 KB of JS before gzip.

**Is it deployed?**
Not yet. It's local-only for now. When it ships, the analyzer will live on its own origin with the CSP above.

## License

No license file yet, so all rights reserved for now.
