<p align="center">
  <img src="icon-512.png" width="96" alt="ZEUS Protocol logo">
</p>

<h1 align="center">ZEUS Protocol</h1>

<p align="center">
  <b>Personal wellness tracker – agenda, routines, supplements, calendar and biomarkers in one place.</b><br>
  A single self-contained HTML file, installable on the iPhone home screen.
</p>

<p align="center">
  <a href="https://sax7lab.github.io/Zeus-Protocol/"><b>Live app</b></a> ·
  <a href="ROADMAP.md">Roadmap</a> ·
  <a href="https://www.linkedin.com/in/alexander-stelzer-3b62881a0/">LinkedIn</a>
</p>

---

## About

ZEUS Protocol is a personal wellness tracker built as a single self-contained
HTML file — no build step, no framework — served from GitHub Pages and added
to the iPhone home screen as a web app.

**Agenda** merges routines, supplement blocks and calendar events into one
timeline, with a live eating-window countdown. **Routines** support optional
items you switch on per day, weekday scheduling and streak counters.
**Supplements** are grouped into timed blocks with doses. **Tasks** track
one-off and dated to-dos with overdue tracking, separate from the daily
routine. **Count** tracks water against a daily goal, and shows as an all-day
row in the agenda. **Calendar** subscribes to iCal feeds through a Cloudflare Worker
proxy, with month, week and day views. **Bio** reads biomarkers from lab
PDFs — including scanned reports with no text layer, via an in-browser OCR
fallback (Tesseract.js) — and compares them against previous panels,
alongside blood pressure tracking. **Integrations** shows Whoop
recovery/sleep/strain as rings and 30-day trend charts (synced on demand or
automatically twice daily), and Apple Health data (steps, workout minutes)
delivered through an Apple Shortcut. The Nexus view visualises the day's
completion across every domain at a glance, as an orbiting constellation
rather than a list — an always-on right rail at desktop width, a full-screen
overlay on phones. A spoken daily briefing (built-in browser text-to-speech,
no external service) can read the day back to you.

Accounts run on Supabase (hosted in the EU), with local-first sync: the app
works fully offline from local storage and syncs on sign-in. A GDPR consent
gate, privacy page and account-deletion flow are built in. **Biomarker data
never leaves the device** — it stays in local storage only, whether or not
you're signed in. A full JSON export/import covers backup and portability
regardless of sign-in state. Each account can personalise which tabs are
shown and rename the app to their own "___'s Protocol".

Live at `https://sax7lab.github.io/Zeus-Protocol/`.

## Status

Actively developed. Core tracking (Agenda/Routines/Supplements/Count/
Tasks/Calendar/Bio) and the Supabase backend (accounts, sync, GDPR) are deployed.
Whoop and Apple Health integrations are deployed and verified against real
connected accounts, including a scheduled Whoop sync (twice daily via GitHub
Actions, in addition to the in-app "Sync now"); Whoop is currently gated by
its developer test-user cap for anyone other than the maintainer, until the
app is approved for production by Whoop. Apple Health still relies on the
Shortcut being run manually on-device — it isn't yet a background
automation.

See `ROADMAP.md` for what's shipped, in progress, and deliberately deferred
(a native app shell, home-screen widgets), and `CLAUDE.md` for the
constraints and conventions the codebase follows.

## Home Screen widget

A medium/small Home Screen widget and Lock Screen widgets (progress ring and
next items), drawn by the free **Scriptable** app from `widget/zeus-widget.js`.
The app saves a small 7-day summary (`widget_summary`) after every sync; the
read-only `widget` Edge Function serves it to the script with a device token.
No calendar events or lab values are included. Setup:

1. Install **Scriptable** from the App Store.
2. In Zeus, signed in to your account: Settings → **Home Screen widget** →
   Generate widget token → Copy (it is shown only once). Widget tokens are
   read-only and separate from Apple Health tokens.
3. In Scriptable: **+** → paste the contents of
   `https://sax7lab.github.io/Zeus-Protocol/widget/zeus-widget.js` → name it
   `Zeus` → run it once (▶) and paste the token when asked.
4. Home Screen: long-press → **Edit → Add Widget → Scriptable** → Medium →
   tap the widget → Script: `Zeus`, When Interacting: `Run Script`.
5. Optional Lock Screen: long-press the Lock Screen → Customise → add a
   Scriptable widget (rectangular or circular) → Script: `Zeus`.

To revoke access, revoke the token in the Home Screen widget card.
