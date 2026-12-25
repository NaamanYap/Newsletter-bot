// Runs the real feed/Feed.gs with stand-ins for Google's services. From this folder's parent: node --test garmin-watch/test/feed.test.js
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path'), vm = require('vm');

const iter = (list) => { let i = 0; return { hasNext: () => i < list.length, next: () => list[i++] }; };
const KEY = 'test-key-not-a-secret';

function digestFile(id, name, record, folderName = 'Wire Room Digest Archive') {
  const f = { reads: 0, getId: () => id, getName: () => name, getParents: () => iter([{ getName: () => folderName }]),
    getBlob: () => { f.reads++; return { getDataAsString: () => JSON.stringify(record) }; } };
  return f;
}
function load(files, { key = KEY, recent = files } = {}) {
  const cache = {};
  const folder = { searchFiles: (q) => { assert.match(q, /trashed = false/); return iter(/modifiedDate/.test(q) ? recent : files); } };
  const ctx = vm.createContext({
    Logger: { log() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => key }) },
    CacheService: { getScriptCache: () => ({ get: (k) => cache[k] || null, put: (k, v) => { cache[k] = v; } }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (t) => ({ setMimeType: () => t }) },
    DriveApp: { getFoldersByName: () => iter([folder]),
      getFileById: (id) => { const f = files.find((x) => x.getId() === id); if (!f) throw new Error('no such file'); return f; } },
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'feed', 'Feed.gs'), 'utf8'), ctx);
  return (parameter) => JSON.parse(ctx.doGet({ parameter }));
}
const story = (n, extra) => Object.assign({ headline: 'Headline ' + n, quickHit: 'Hit ' + n, body: 'Body ' + n }, extra);
const record = { edition: 'Morning', dateLabel: 'December 25, 2026', digest: { sections: [
  { title: 'MARKETS', articles: [] },
  { title: 'EVENING BRIEFING — AMERICAS', articles: [story(1), story(2, { update: true })] },
  { title: '📰 BBC NEWS', articles: [story(3)] },
] } };
const ID = 'digest-file-id-1';
const newest = () => digestFile(ID, 'digest_2026-12-25_0829_Morning.json', record);

test('edition: names, stories and places', () => {
  assert.deepEqual(load([newest()])({ t: KEY }), { id: ID, ed: 'Morning', date: 'December 25', sec: [
    { t: 'Americas PM', n: 1, s: [['Headline 1', 'Hit 1'], ['Headline 2', 'Update: Hit 2']] },
    { t: 'BBC News', n: 2, s: [['Headline 3', 'Hit 3']] },
  ] });
});
test('edition: the newest digest wins, whatever order Drive lists them in', () => {
  const old = digestFile('digest-file-id-0', 'digest_2026-12-24_2119_Evening.json', record);
  const other = digestFile('digest-file-id-9', 'zz notes.txt', record);
  assert.equal(load([old, newest(), other])({ t: KEY }).id, ID);
  assert.equal(load([newest(), old])({ t: KEY }).id, ID);
});
test('edition: falls back to the whole archive when nothing is recent', () => {
  assert.equal(load([newest()], { recent: [] })({ t: KEY }).id, ID);
  assert.deepEqual(load([])({ t: KEY }), { e: 'No edition yet' });
});
test('edition: one without stories says so', () => {
  const empty = { edition: 'Morning', dateLabel: 'December 25, 2026', digest: { sections: [] } };
  assert.deepEqual(load([digestFile(ID, 'digest_2026-12-25_0829_Morning.json', empty)])({ t: KEY }), { e: 'The latest edition is empty' });
});
test('story: the place in the edition reply opens the matching story', () => {
  const file = newest(), get = load([file]);
  assert.deepEqual(get({ t: KEY, id: ID, s: '1-1' }), { b: 'Body 2' });
  assert.deepEqual(get({ t: KEY, id: ID, s: '2-0' }), { b: 'Body 3' });
  assert.equal(file.reads, 1);
});
test('story: bad places and files outside the archive are refused', () => {
  const outside = digestFile('digest-file-id-2', 'digest_2026-12-25_0829_Morning.json', record, 'Private');
  const wrongName = digestFile('digest-file-id-3', 'Passport scan.pdf', record);
  const get = load([newest(), outside, wrongName]);
  for (const q of [{ id: ID, s: '9-9' }, { id: ID, s: 'x' }, { s: '1-1' }, { id: 'digest-file-id-2', s: '1-1' }, { id: 'digest-file-id-3', s: '1-1' },
    { id: 'digest-file-id-none', s: '1-1' }]) {
    assert.deepEqual(get(Object.assign({ t: KEY }, q)), { e: 'Story not found' });
  }
});
test('key: a missing or wrong key gets nothing', () => {
  assert.deepEqual(load([newest()])({}), { e: 'Wrong feed key' });
  assert.deepEqual(load([newest()])({ t: 'nope', id: ID, s: '1-0' }), { e: 'Wrong feed key' });
  assert.deepEqual(load([newest()], { key: null })({}), { e: 'Feed not set up yet' });
});
test('text: long text is cut at a word with an ellipsis', () => {
  const long = { edition: 'Morning', dateLabel: 'December 25, 2026', digest: { sections: [{ title: 'MARKETS', articles: [story(1, { headline: 'word '.repeat(60) })] }] } };
  const headline = load([digestFile(ID, 'digest_2026-12-25_0829_Morning.json', long)])({ t: KEY }).sec[0].s[0][0];
  assert.ok(headline.length <= 110 && /word…$/.test(headline), headline);
});
