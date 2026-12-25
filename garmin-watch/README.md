# Wire Room for Garmin

A Venu 4 45mm app that shows the Wire Room's newest edition: sections, then headlines, then a story's text.

It is separate from the newsletter bot. Nothing in the folder above this one is used or changed by it.

| Part | What it is |
|---|---|
| `feed/` | A small Google Apps Script project of its own. It reads the digests the bot saves in Drive (read-only) and sends them to the watch as short JSON. |
| `source/`, `resources/`, `manifest.xml` | The watch app, written in Monkey C. |
| `test/` | Tests for the feed: `node --test test/feed.test.js` |

The watch app has not been compiled or run yet. That needs Garmin's SDK, which is step 2.

## 1. Set up the feed (about 5 minutes)

Do this in the browser. Don't run `clasp` inside this folder: it would find the newsletter's `.clasp.json` one folder up and act on the newsletter instead.

1. Go to <https://script.google.com>, signed in to the Google account that owns the digest archive, and choose **New project**. Name it `Wire Room watch feed`.
2. In **Project Settings**, tick **Show "appsscript.json" manifest file in editor**.
3. Replace the contents of `Code.gs` with `feed/Feed.gs`, and `appsscript.json` with `feed/appsscript.json`. Save.
4. Choose the function `setUpFeed` and press **Run**. Google asks for permission to see your Drive files (read-only). The log then shows a `FEED_KEY` and the name of the newest digest.
5. **Deploy → New deployment → Web app**. Execute as **Me**, access **Anyone**. Copy the URL ending in `/exec`.
6. Put the URL and the key in `source/Config.mc`.

To check it, open `<the /exec URL>?t=<the key>` in a browser. You should see the headlines as JSON.

"Anyone" is needed because the watch can't sign in to Google. Without the key the feed sends only an error, so keep the key private. To replace it, delete `FEED_KEY` in Script Properties, run `setUpFeed` again and update `source/Config.mc`.

## 2. Install Garmin's tools (about 20 minutes, mostly downloads)

1. Install a Java runtime, version 11 or later.
2. Download the **Connect IQ SDK Manager** from <https://developer.garmin.com/connect-iq/sdk/>, sign in with your Garmin account, and use it to get the newest SDK and the **Venu 4 45mm** device.
3. In VS Code, install Garmin's **Monkey C** extension, then run **Monkey C: Verify Installation** from the command palette (Ctrl+Shift+P).
4. Run **Monkey C: Generate a Developer Key** and save it outside this repository. Keep it: updates to the app must be signed with the same key.

## 3. Try it in the simulator

Open this `garmin-watch` folder by itself in VS Code, open any `.mc` file, press **F5** and choose the Venu 4 45mm.

The first thing to look at is whether the headlines arrive.

## 4. Put it on the watch

1. Run **Monkey C: Build for Device**, choose the Venu 4 45mm and an output folder. This makes a `.prg` file.
2. Connect the watch by USB. It appears in File Explorer.
3. Copy the `.prg` into the watch's `GARMIN/Apps` folder and unplug the watch.
4. Open **Wire Room** from the app list. Your phone needs to be nearby with Garmin Connect running. You can add the app to your glances too.

**Check this on the watch early, even if the simulator works.** Google answers with a redirect before the JSON, and Garmin's forum has reports of redirects that work in the simulator and fail on a real watch. Codes `302`, `0` or `-300` on the first screen point to that. The fix would be a small relay between the watch and the feed; the watch app itself would only need a new address in `source/Config.mc`.

## How it behaves

- Opening the app fetches the newest edition and saves its headlines on the watch.
- With no phone nearby it opens the last saved edition, marked **Saved**. Headlines and quick hits still show, but a story's full text needs the phone.
- Any other problem is shown on the first screen. A tap then opens the saved edition, or tries again if there is none.
- Swipe up or down in a story to move through it. Swipe right or press back to leave.
- The glance shows the top headline of the edition last opened. It doesn't update by itself.
- No pictures, and at most 15 stories per section.
