# Bloomberg Newsletter Telegram Bot

A Google Apps Script that reads, in this case, Bloomberg newsletters from your Gmail inbox, adds headlines from a handful of public news feeds, summarises everything with the Gemini API, and sends you a link on Telegram twice a day to a reading page called the **Wire Room**.

Bloomberg's newsletters are long, and opening them individually from your inbox is unnecessarily tedious and inefficient. Thus, this condenses all the vital information into an automated digest that is sent to you as many times as you want (you can tweak the scheduler). I chose to run the code on Google Apps Script as it acts as a free cloud to host my code.

This entire project requires $0 and leverages Google's free API keys, Bloomberg's free newsletters and free RSS feeds.

---

## How it works

1. **Fetch** — searches Gmail for Bloomberg newsletters received since the previous scheduled run (so every email lands in exactly one digest), skips duplicate threads and older editions, and extracts the text plus any charts and photos. It also reads the RSS feeds in `CONFIG.RSS_FEEDS` (BBC, NYT, MarketWatch, FT, Al Jazeera).
2. **Summarise** — sends the text and images to Gemini, which returns JSON with `sections` (each holding articles, with an image where one matches) and quick hits. Each newsletter and each outlet gets its own section. If Gemini is busy, it retries on the lighter `GEMINI_FALLBACK_MODEL`.
3. **Save** — writes the digest as a JSON file to the `Wire Room Digest Archive` folder in your Google Drive, with its images in an `Images` subfolder.
4. **Deliver** — sends a short Telegram message (section and story count) with an **Open Wire Room** button that opens the digest as a reading page inside Telegram.
5. **Alert** — if anything fails, emails the error to `NOTIFY_EMAIL` and stops.

Two time-based triggers run it daily at about 08:30 and 21:15 in the script's timezone (set in `appsscript.json`; mine is `Asia/Singapore`), so the morning digest gets Bloomberg's Morning Briefing Asia and Evening Briefing Americas, and the evening one gets Evening Briefing Asia and Morning Briefing Americas (which lands around 19:40–20:20 Singapore time). Change `TRIGGER_HOUR` and `EVENING_TRIGGER_HOUR`/`EVENING_TRIGGER_MINUTE`, then run `setupDailyTriggers()` again: pushing code doesn't move existing triggers.

Apps Script stops any run at 6 minutes. Gemini retries leave the images out and stop in time to end with an error and an alert email. Each scheduled run also sets up a one-off `retryBloombergBrief` trigger 10 minutes later and removes it once it finishes, so a run that is killed outright is tried once more, without images and only if the first run really did not finish. If even that fails, the next scheduled run emails an alert.

Every Bloomberg newsletter comes from "Bloomberg" with a headline as its subject, so the script reads each one's name from its footer ("…subscribed to Bloomberg's Morning Briefing Americas newsletter"). The four regional briefings get their section titles from that, and any briefing section Gemini makes up is dropped or retitled. Each saved digest records where it started reading and the emails it read (`sources`).

### The Wire Room

The Wire Room is the script's web app. It shows the digest as a page with sections, stories, images and a quick-hits list (tap a quick hit to jump to its story). The evening edition leaves out stories that only repeat that morning's: they go in a closed list at the end of the page. Morning stories with a new development stay in and are tagged **Update**. From there you can:

- open **Unread** for the stories you haven't opened yet,
- open the **Archive** of past digests, and
- tap **Refresh** to build a fresh digest on the spot. A tap within `MIN_REFRESH_MINUTES` of the last digest returns that one instead of calling Gemini again.

Refresh only works from links the bot sent, which carry a secret key; anyone else who gets hold of a link can only read it.

---

## Set up

### Prerequisites

- A Google account subscribed to at least one Bloomberg newsletter
- A [Gemini API key](https://aistudio.google.com/apikey)
- A Telegram bot token and your chat ID

### 1. Create the Apps Script project

Go to [script.google.com](https://script.google.com), create a new project, and paste in the contents of `Code.gs` and `appsscript.json` (turn on **Show "appsscript.json" manifest file** in Project Settings to see the manifest). Or push them with [clasp](#updating-with-clasp).

### 2. Create a Telegram bot

Message [@BotFather](https://t.me/BotFather), send `/newbot`, and follow the prompts to get a bot token. Send your bot a message, then get your chat ID from a bot such as [@userinfobot](https://t.me/userinfobot).

### 3. Add credentials

In the Apps Script editor, go to **Project Settings → Script Properties** and add:

| Property | Value |
| --- | --- |
| `GEMINI_API_KEY` | Your Gemini API key |
| `TELEGRAM_BOT_TOKEN` | Token from BotFather |
| `TELEGRAM_CHAT_ID` | Your chat ID |
| `WEBAPP_URL` | The Wire Room's `/exec` URL (from step 4) |

The script adds its own properties as it runs (`REFRESH_KEY`, `WEBHOOK_SECRET`, `ARCHIVE_FOLDER_ID`, `IMAGE_FOLDER_ID`, `LATEST_FILE_ID`, `MORNING_FILE_ID`); leave those alone.

### 4. Deploy the Wire Room

**Deploy → New deployment → Web app**, Execute as **Me**, Who has access **Anyone**, then **Deploy**. Copy the Web app URL (it ends in `/exec`) into the `WEBAPP_URL` script property.

The deployment is a fixed version: after changing the code, use **Deploy → Manage deployments → Edit → New version** so the Wire Room picks up the change. Scheduled digests always run the latest code.

### 5. Configure

Edit the `CONFIG` block at the top of `Code.gs`. The main settings:

| Key | Default | What it does |
| --- | --- | --- |
| `GEMINI_MODEL` | `gemini-3.5-flash` | Model that writes the digest |
| `GEMINI_FALLBACK_MODEL` | `gemini-3.5-flash-lite` | Model used for retries when the main one is busy |
| `TRIGGER_HOUR` | `8` | Hour of the morning run |
| `LOOKBACK_HOURS` | `12` | How far back a Refresh or a run from the editor reads; scheduled digests read from the previous scheduled run |
| `EVENING_TRIGGER_HOUR` / `EVENING_TRIGGER_MINUTE` | `21` / `15` | Time of the evening run |
| `MAX_LOOKBACK_HOURS` | `14` | The furthest back a scheduled digest reads, e.g. after a missed run |
| `RETRY_AFTER_MINUTES` | `10` | When a scheduled run that didn't finish is tried again |
| `GEMINI_LAST_ATTEMPT_SECONDS` | `210` | No new Gemini request starts after this point in a run |
| `IMAGE_COPY_STOP_SECONDS` | `320` | Copying matched images to Drive stops here; the rest keep their Bloomberg links |
| `GEMINI_TEXT_ONLY_AFTER_SECONDS` | `120` | Retries after this point (or from the third attempt) leave out the images |
| `MAX_EMAILS` | `30` | Newest threads per Gmail search |
| `MAX_BODY_CHARS` | `12500` | Text kept from each newsletter |
| `NOTIFY_EMAIL` | — | Where failure alerts go |
| `MIN_REFRESH_MINUTES` | `15` | Refresh taps within this window reuse the last digest |
| `MAX_IMAGES` | `40` | Newsletter images shown to Gemini |
| `RSS_FEEDS` | 6 feeds | Other outlets to read; add or remove any |
| `MAX_FEED_ITEMS` | `8` | Newest items kept per feed |
| `MAX_IMAGES_PER_FEED` | `5` | Pictures offered to Gemini per feed. Items whose feed has no picture (e.g. Al Jazeera) get their article page's preview picture; FT pages block scripts, so FT stays without |
| `CHAT_HISTORY_DAYS` | `7` | How far back the bot looks when answering questions |
| `CHAT_MEMORY_TURNS` | `6` | Earlier questions and answers kept for follow-ups |

The rest of the image and chat limits are commented in the code.

### 6. Schedule it

Run `setupDailyTriggers()` once from the editor. Authorise the Gmail, Drive, external-request and script scopes when prompted. Run `removeDailyTriggers()` to unschedule.

To test immediately, run `generateBloombergBrief()` and watch the execution log.

### 7. Ask the bot questions (optional)

Message the bot in Telegram (e.g. *"what's the latest on oil?"*) and it answers from your saved digests: the last day's in full, plus the past week's headlines. It remembers the last few messages for follow-ups.

| Command | What it does |
| --- | --- |
| `/new` | Starts a fresh conversation |
| `/link` | Sends a link to the latest Wire Room that you can add to your phone's home screen |

With the Wire Room deployed, run `setupTelegramWebhook()` once from the editor. It refuses if the bot already delivers its messages to another project; `replaceTelegramWebhook()` overrides that. `checkTelegramWebhook()` logs the delivery status, and `removeTelegramWebhook()` turns answering off. Only messages from `TELEGRAM_CHAT_ID` are answered.

---

## Updating with clasp

[clasp](https://github.com/google/clasp) pushes the repo straight to Apps Script instead of pasting code into the editor.

```bash
npm install -g @google/clasp
```

Run `clasp login`, then create a `.clasp.json` (gitignored) holding your script ID:

```json
{ "scriptId": "<your script id>", "rootDir": "" }
```

`clasp push` uploads `Code.gs` and `appsscript.json` (`.claspignore` keeps everything else out). If you also edit settings in the online editor, `clasp pull` into a spare folder first and compare, so a push doesn't overwrite them. Redeploy the Wire Room afterwards (`clasp deploy -i <deploymentId>`, or a new version from **Manage deployments**).

Before a push, run the tests with Node 18 or later (no install needed):

```bash
node --test
```

They load the real `Code.gs` with stand-ins for Gmail, Drive and the other Apps Script services, and cover briefing titles and section fix-up, story matching, morning repeats, JSON repair, lookback cutoffs, retries, alerts and secret redaction. `.claspignore` keeps them out of Apps Script.

---

## Limitations

- Gemini decides which evening stories only repeat the morning's, and can get some wrong. Run `previewMorningRepeats` in the editor to see how it sorts the latest evening edition; it changes nothing. If the check fails or the run is short of time, the brief goes out with every story in place. A Refresh is never compared.
- Gmail search relies on Bloomberg's current sender domains and subject lines; these change occasionally.
- RSS feeds only give headlines and short summaries, and outlets sometimes move or drop their feeds.
- Summary quality is bounded by what Gemini extracts. Treat it as a reading aid, not a source of record.
- Apps Script has daily quotas on `UrlFetchApp` calls, email reads and Drive use. Two runs a day plus the odd refresh and question stay well within them.
- The Open Wire Room button opens the page as a Telegram Mini App, which only works in a private chat with the bot.

---

## Project structure

```
├── Code.gs           # All script logic, including the Wire Room page templates
├── appsscript.json   # Apps Script manifest (timezone, web app settings)
├── .claspignore      # Limits clasp push to Code.gs and appsscript.json
├── test/             # node --test suite run against the real Code.gs
├── README.md
├── LICENSE
└── .gitignore
```

---

## A note on content

This script processes the newsletters delivered to your own inbox, plus the free public RSS feeds you list, and sends the summary to a private chat. It does not go looking for any other information.

---

## Licence

MIT — see [LICENSE](LICENSE).
