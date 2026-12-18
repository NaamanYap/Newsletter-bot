const test = require('node:test'), assert = require('node:assert/strict');
const { load } = require('./load');
const J = (x) => JSON.parse(JSON.stringify(x));
// Made up, and assembled at run time so secret scanners don't take them for a real Google key or bot token.
const FAKE = 'FAKE_TEST_VALUE_NOT_A_SECRET';
const KEY = 'AI' + 'za' + FAKE + 'xxxxx';
const TOKEN = '1234567' + '89:' + 'AA' + FAKE + 'xxxxx';

// ---- Fix 1: a retry skips image work ----
function stubBuild(g, retry) {
  const calls = { download: 0, fill: 0, fetchAll: 0 };
  g.run('TEXT_ONLY_RUN_ = ' + retry);
  g.ctx.fetchBloombergEmails_ = () => ({ text: 'x'.repeat(200), images: [{ src: 'http://a/1.jpg' }], list: ['e'], sources: [], briefings: [], checkBriefings: false });
  g.ctx.fetchNewsFeeds_ = () => ({ text: '', images: [{ src: 'http://a/2.jpg' }], list: [] });
  g.ctx.downloadImages_ = (c) => { calls.download++; return c.map(i => Object.assign({ blob: {} }, i)); };
  g.ctx.summarizeWithGemini_ = (t, h, d, images) => { calls.images = images.length;
    return { sections: [{ title: 'S', articles: [{ headline: 'h', image: 'img1' }] }] }; };
  g.ctx.saveDigestRecord_ = () => ({ getId: () => 'f' });
  g.ctx.saveImagesToDrive_ = ((orig) => (d, im) => { calls.save = true; return orig(d, im); })(g.ctx.saveImagesToDrive_);
  g.ctx.getOrCreateImageFolder_ = () => { calls.folder = true; return { createFile() { throw new Error('skip'); } }; };
  return calls;
}
test('buildDigest_ normal run downloads candidates', () => {
  const g = load(); const c = stubBuild(g, false);
  g.run("buildDigest_('Morning')");
  assert.equal(c.download, 1); assert.equal(c.images, 2);
});
test('buildDigest_ retry run skips downloadImages_ and still finishes', () => {
  const g = load(); const c = stubBuild(g, true);
  const built = g.run("buildDigest_('Morning')");
  assert.equal(c.download, 0); assert.equal(c.images, 0);
  assert.equal(c.save, true); assert.ok(!c.folder, 'no Drive folder needed');
  assert.equal(J(built.digest).sections[0].articles[0].image, undefined, 'unknown image id is dropped');
});
function stubFeeds(g, retry) {
  const calls = { fill: 0 };
  g.run('TEXT_ONLY_RUN_ = ' + retry);
  g.ctx.UrlFetchApp = { fetchAll: (r) => r.map(() => ({ getResponseCode: () => 200, getContentText: () => '' })) };
  g.ctx.parseRssItems_ = () => [{ title: 't', text: '', date: null, link: 'http://x/a', image: '' }];
  g.ctx.fillImagesFromArticlePages_ = (im) => { calls.fill++; im.forEach(i => { i.src = 'http://x/p.jpg'; }); };
  return calls;
}
test('fetchNewsFeeds_ normal run looks up article-page images', () => {
  const g = load(); const c = stubFeeds(g, false);
  const r = g.run('fetchNewsFeeds_()');
  assert.ok(c.fill > 0); assert.ok(r.images.length > 0);
});
test('fetchNewsFeeds_ retry run skips article-page lookups', () => {
  const g = load(); const c = stubFeeds(g, true);
  const r = g.run('fetchNewsFeeds_()');
  assert.equal(c.fill, 0); assert.equal(r.images.length, 0); assert.match(r.text, /NEWS FEED/);
});
test('attachImages_ / saveImagesToDrive_ cope with no images', () => {
  const g = load(); g.ctx.getOrCreateImageFolder_ = () => { throw new Error('unused'); };
  const d = { sections: [{ articles: [{ headline: 'h', image: 'img1' }, { headline: 'k' }] }] };
  const out = g.run('saveImagesToDrive_').call(null, g.run('attachImages_')(d, []), []);
  assert.equal(J(out).sections[0].articles[0].image, undefined);
});

// ---- Fix 2: zero-Bloomberg alert ----
function runStub(g, built) {
  const mails = [];
  g.ctx.GmailApp = { sendEmail: (...a) => mails.push(a) };
  g.ctx.ScriptApp = { newTrigger: () => ({ timeBased: () => ({ after: () => ({ create: () => ({ getUniqueId: () => 't' }) }) }) }), getProjectTriggers: () => [], deleteTrigger() {} };
  g.ctx.buildDigest_ = () => Object.assign({ digest: { sections: [] }, dateLabel: 'd', file: { getId: () => 'f' } }, built);
  g.ctx.getWebAppUrl_ = () => 'http://w/exec'; g.ctx.getRefreshKey_ = () => 'k'; g.ctx.sendDigestNotification_ = () => {};
  g.ctx.requireEditorOrTrigger_ = () => {};
  return mails;
}
test('scheduled run with zero emails sends one alert and does not fail', () => {
  const g = load({ props: { LAST_SCHEDULED_RUN: String(Date.parse('2026-12-18T02:00:00Z')) } }); const m = runStub(g, { emailCount: 0 });
  g.run("runBrief_({ triggerUid: 'u' }, false)");
  assert.equal(m.length, 1); assert.match(m[0][2], /No Bloomberg emails/); assert.doesNotMatch(m[0][1], /Failed/);
  assert.ok(g.props.LAST_SCHEDULED_RUN > String(Date.parse('2026-12-18T02:00:00Z')), 'run still completed');
});
test('no alert for a run with emails, a run from the editor, or a retry', () => {
  const t = { props: { LAST_SCHEDULED_RUN: String(Date.parse('2026-12-18T02:00:00Z')) } };
  let g = load(t), m = runStub(g, { emailCount: 4 });
  g.run("runBrief_({ triggerUid: 'u' }, false)"); assert.equal(m.length, 0, 'emails found, even if some are unnamed');
  g = load(t); m = runStub(g, { emailCount: 0 });
  g.run("runBrief_({}, false)"); assert.equal(m.length, 0, 'manual run');
  g = load(t); m = runStub(g, { emailCount: 0 });
  g.run("runBrief_({ triggerUid: 'u' }, true)"); assert.equal(m.length, 0, 'retry would only repeat it');
});

// ---- Fix 3: redact secrets ----
test('redactSecrets_', () => {
  const g = load();
  const r = g.redactSecrets_;
  assert.doesNotMatch(r('Exception: https://generativelanguage.googleapis.com/v1beta/models/m:generateContent?key=' + KEY + ' timed out'), /AIza/);
  assert.match(r('x?foo=1&key=' + KEY + '&b=2'), /key=<redacted>&b=2/);
  assert.doesNotMatch(r('fetch https://api.telegram.org/bot' + TOKEN + '/sendMessage failed'), /FAKE_TEST|123456789/);
  assert.match(r('https://api.telegram.org/bot' + TOKEN + '/sendMessage'), /\/sendMessage/);
  assert.doesNotMatch(r('bare ' + TOKEN + ' here ' + KEY), /FAKE_TEST/);
  assert.equal(r(null), ''); assert.equal(r(undefined), '');
  assert.equal(r('HTTP 503: model overloaded, 12:30'), 'HTTP 503: model overloaded, 12:30');
});
test('sendFailureAlert_ redacts the emailed error', () => {
  const g = load(); const m = [];
  g.ctx.GmailApp = { sendEmail: (...a) => m.push(a) };
  g.run('sendFailureAlert_')(new Error('Exception: https://x/y?key=' + KEY), '');
  assert.equal(m.length, 1); assert.doesNotMatch(m[0][2], /AIza/);
});
test('callGemini_ network exception does not leak the key into the thrown error', () => {
  const g = load({ props: { GEMINI_API_KEY: KEY } });
  g.ctx.UrlFetchApp = { fetch: (u) => { throw new Error('DNS error: ' + u); } };
  assert.throws(() => g.run('callGemini_')({}, 0), (e) => !/AIza/.test(e.message) && /redacted/.test(e.message));
});
test('telegramApi_ error does not leak the token', () => {
  const g = load();
  g.ctx.UrlFetchApp = { fetch: () => ({ getResponseCode: () => 401, getContentText: () => 'bad https://api.telegram.org/bot' + TOKEN + '/x' }) };
  assert.throws(() => g.run('telegramApi_')(TOKEN, 'x', {}), (e) => !/FAKE_TEST/.test(e.message));
});

// ---- Fix 4: chat keywords ----
test('keywordMatcher_ keeps capitalised 2-letter acronyms only', () => {
  const g = load();
  const m = g.keywordMatcher_('What is the AI impact on the US and EU?');
  assert.ok(m('AI chips boom')); assert.ok(m('US stocks')); assert.ok(m('EU rules'));
  assert.ok(!m('Is it so'), '"is" stays out');
  assert.ok(!g.keywordMatcher_('What is the story of it')('this is of note'));
  const allCaps = g.keywordMatcher_('WHAT IS GOING ON IN THE US');
  assert.ok(!allCaps('is of in'), 'all-caps question adds no short words');
  assert.ok(!g.keywordMatcher_('Who IS the PM?')('is'), 'IS is excluded even in capitals');
  assert.ok(g.keywordMatcher_('UK inflation')('UK gilts'));
  assert.ok(!g.keywordMatcher_('us')('US stocks'), 'lower-case "us" is still dropped');
  assert.ok(g.keywordMatcher_('tariff')('new tariffs plan'), 'existing behaviour');
});

// ---- Fix 5: JSON repair ----
test('endsJsonString_ needs a whole-word true/false/null after a comma', () => {
  const g = load();
  assert.equal(g.endsJsonString_(', then left","b":1}', 0), false);
  assert.equal(g.endsJsonString_(', null}', 0), true);
  assert.equal(g.endsJsonString_(',"b":1}', 0), true);
  assert.equal(g.endsJsonString_(', true}', 0), true);
  assert.equal(g.endsJsonString_(', false]', 0), true);
  assert.equal(g.endsJsonString_(', fine words', 0), false);
});
test('parseGeminiJson_ comma-word edge, and real true/false/null still parse', () => {
  const g = load();
  const r = g.parseGeminiJson_('{"a":"he called it "great", then left","b":1}');
  assert.equal(r.a, 'he called it "great", then left'); assert.equal(r.b, 1);
  assert.equal(g.parseGeminiJson_('{"a":"x","b":true,"c":null,"d":false}').b, true);
  assert.equal(g.parseGeminiJson_('{"a":"x" ,"b":"y"}').b, 'y');
});

// ---- Fix 6: commands ----
test('setupTelegramWebhook lists /link', () => {
  const g = load({ props: { TELEGRAM_BOT_TOKEN: TOKEN, WEBHOOK_SECRET: 's' } });
  const sent = [];
  g.ctx.telegramApi_ = (t, method, p) => { sent.push([method, p]); return { result: {} }; };
  const src = require('fs').readFileSync(process.env.CODE_GS || require('path').join(__dirname, '..', 'Code.gs'), 'utf8');
  const m = src.match(/'setMyCommands', \{ commands: \[([\s\S]*?)\] \}/)[1];
  const cmds = [...m.matchAll(/command: '(\w+)'/g)].map(x => x[1]);
  assert.deepEqual(cmds, ['new', 'help', 'link']);
});
