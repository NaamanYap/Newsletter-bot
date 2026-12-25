// Wire Room watch feed: serves the newest saved digest to the Garmin app as small JSON.
//
// This is its own Apps Script project, separate from the newsletter bot. It only reads the digests the bot saves in
// Drive (its one permission is read-only Drive access), so nothing here can affect the newsletter.
//
//   ?t=KEY                 the edition: sections, each with its stories' headlines and quick hits
//   ?t=KEY&id=ID&s=2-5     one story's text: story 5 of section 2 in digest ID (both count from 0)
//
// Apps Script can't set an HTTP status, so a failure is a normal reply with an "e" message in it.

const ARCHIVE_FOLDER_NAME = 'Wire Room Digest Archive';
const DIGEST_NAME = /^digest_\d{4}-\d{2}-\d{2}_\d{4}_/; // sorts by date and time as text
const RECENT_DAYS = 4;
// Limits that keep a reply small enough for the watch, which receives it over Bluetooth.
const MAX_STORIES  = 15;   // per section
const MAX_HEADLINE = 110;
const MAX_HIT      = 160;
const MAX_BODY     = 1600;

// Run once from the editor. Makes the key, asks for Drive access, and logs what the watch app needs.
function setUpFeed() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('FEED_KEY')) props.setProperty('FEED_KEY', Utilities.getUuid().replace(/-/g, ''));
  const file = newestDigestFile_();
  Logger.log('FEED_KEY: ' + props.getProperty('FEED_KEY'));
  Logger.log(file ? 'Newest digest: ' + file.getName() : 'No digest found in "' + ARCHIVE_FOLDER_NAME + '".');
}

function doGet(e) {
  let reply;
  try {
    reply = answer_((e && e.parameter) || {});
  } catch (err) {
    Logger.log('Feed error: ' + err.message);
    reply = { e: 'The feed had a problem' };
  }
  return ContentService.createTextOutput(JSON.stringify(reply)).setMimeType(ContentService.MimeType.JSON);
}

function answer_(params) {
  const key = PropertiesService.getScriptProperties().getProperty('FEED_KEY');
  if (!key) return { e: 'Feed not set up yet' };
  if (params.t !== key) return { e: 'Wrong feed key' };
  if (params.s) return storyReply_(String(params.id || ''), String(params.s));

  const file = newestDigestFile_();
  if (!file) return { e: 'No edition yet' };
  const edition = editionReply_(file.getId(), readDigest_(file.getId(), file));
  return edition.sec.length ? edition : { e: 'The latest edition is empty' };
}

// ── REPLIES ──────────────────────────────────────────────────────

function editionReply_(id, record) {
  const sections = ((record.digest || {}).sections || []).map(function(s, si) {
    return {
      t: sectionName_(s.title),
      n: si, // the section's place in the digest, as sections without stories are left out below
      s: (s.articles || []).slice(0, MAX_STORIES).map(function(a) {
        return [shorten_(a.headline, MAX_HEADLINE), (a.update ? 'Update: ' : '') + shorten_(a.quickHit, MAX_HIT)];
      }),
    };
  }).filter(function(s) { return s.s.length; });
  return {
    id: id,
    ed: String(record.edition || ''),
    date: String(record.dateLabel || '').replace(/,? \d{4}$/, ''),
    sec: sections,
  };
}

function storyReply_(id, place) {
  const m = place.match(/^(\d{1,3})-(\d{1,3})$/);
  if (!m || !/^[\w-]{10,80}$/.test(id)) return { e: 'Story not found' };
  const record = readDigest_(id, null);
  const section = record && ((record.digest || {}).sections || [])[Number(m[1])];
  const story = section && (section.articles || [])[Number(m[2])];
  return story ? { b: shorten_(story.body, MAX_BODY) } : { e: 'Story not found' };
}

// ── DIGESTS IN DRIVE ─────────────────────────────────────────────

function newestDigestFile_() {
  const since = new Date(Date.now() - RECENT_DAYS * 24 * 3600 * 1000).toISOString().slice(0, 10);
  let best = null;
  function consider(files) {
    while (files.hasNext()) {
      const f = files.next();
      if (DIGEST_NAME.test(f.getName()) && (!best || f.getName() > best.getName())) best = f;
    }
  }
  const folders = DriveApp.getFoldersByName(ARCHIVE_FOLDER_NAME);
  const list = [];
  while (folders.hasNext()) list.push(folders.next());
  list.forEach(function(folder) { consider(folder.searchFiles('trashed = false and modifiedDate > "' + since + '"')); });
  // Nothing in the last few days (the bot was paused, say): look through the whole archive.
  if (!best) list.forEach(function(folder) { consider(folder.searchFiles('trashed = false')); });
  return best;
}

function isArchivedDigest_(file) {
  if (!DIGEST_NAME.test(file.getName())) return false;
  const parents = file.getParents();
  while (parents.hasNext()) {
    if (parents.next().getName() === ARCHIVE_FOLDER_NAME) return true;
  }
  return false;
}

// Saved digests never change, so opening several stories reads the file from Drive once. Without a file, the id came
// from the request: it is only read if it is a digest in the archive folder, and null is returned otherwise. Nothing
// else is ever cached, so a cached copy needs no second check.
function readDigest_(id, file) {
  const cacheKey = 'digest_' + id;
  let text = null;
  try { text = CacheService.getScriptCache().get(cacheKey); } catch (err) { /* read Drive instead */ }
  if (!text) {
    if (!file) {
      try { file = DriveApp.getFileById(id); } catch (err) { return null; } // deleted, or never existed
      if (!isArchivedDigest_(file)) return null;
    }
    text = file.getBlob().getDataAsString();
    try { CacheService.getScriptCache().put(cacheKey, text, 21600); } catch (err) { /* over 100 KB: not cached */ }
  }
  return JSON.parse(text);
}

// ── TEXT ─────────────────────────────────────────────────────────

function shorten_(text, max) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return (space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.–—-]+$/, '') + '…';
}

const SMALL_WORDS = ['a', 'and', 'for', 'in', 'of', 'on', 'the', 'to'];
const NAME_WORDS = { bbc: 'BBC', marketwatch: 'MarketWatch' };

// "📰 BBC NEWS" → "BBC News"; "EVENING BRIEFING — AMERICAS" → "Americas PM", as in the Wire Room's tabs.
function sectionName_(title) {
  const plain = String(title || '')
    .replace(/^[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\uFE0F\u200D\s]+/u, '');
  const m = plain.match(/^(MORNING|EVENING) BRIEFING *— *(.+)$/i);
  if (m) return titleCase_(m[2]) + (m[1].toUpperCase() === 'MORNING' ? ' AM' : ' PM');
  return titleCase_(plain);
}

function titleCase_(text) {
  return text.toLowerCase().split(' ').map(function(w, i) {
    if (Object.prototype.hasOwnProperty.call(NAME_WORDS, w)) return NAME_WORDS[w];
    if (!w || (i > 0 && SMALL_WORDS.indexOf(w) !== -1)) return w;
    return w.charAt(0).toUpperCase() + w.slice(1);
  }).join(' ');
}
