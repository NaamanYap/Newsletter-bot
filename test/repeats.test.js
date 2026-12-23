const test = require('node:test'), assert = require('node:assert/strict');
const { load } = require('./load');
const story = (headline, quickHit, body) => ({ headline, quickHit: quickHit || '', body: body || '' });
const digest = (...articles) => ({ sections: [{ title: 'MARKETS', articles }] });
const plain = (x) => JSON.parse(JSON.stringify(x)); // drops the vm's own prototypes

const MORNING = digest(
  story('Zorvex Threatens Strike at Quillan Copper Mine', 'Zorvex union sets a Friday strike deadline at Quillan'),
  story('Drummer Pell Marrow Passes Away at Age 62', 'Pell Marrow died at 62 after a long illness'),
  story('Harbour Tunnel Toll Rises Next Spring', 'Harbour tunnel toll climbs to 14 dollars from April'));
const evening = () => ({ sections: [
  { title: 'MARKETS', articles: [
    story('Quillan Copper Mine Shut as Zorvex Walks Out', 'Zorvex workers began their strike at Quillan'),
    story('Lithium Prices Slide on Oversupply', 'Lithium fell 9% to a two-year low')] },
  { title: 'CITIES', articles: [story('Drivers Face Higher Harbour Tunnel Toll', 'Harbour tunnel toll goes up to 14 dollars')] }] });

// Answers every Gemini request with these verdicts, and keeps the prompts.
function withVerdicts(...verdicts) {
  const g = load(); g.prompts = [];
  g.ctx.callGemini_ = (payload, retries, models) => {
    g.models = models;
    g.prompts.push(payload.contents[0].parts[0].text);
    return JSON.stringify({ verdicts: verdicts.map((verdict, i) => ({ pair: i + 1, verdict })) });
  };
  return g;
}

test('each evening story is paired with its closest morning story, and unrelated ones with none', () => {
  const pairs = load().run('matchMorningStories_')(evening(), MORNING);
  assert.deepEqual(plain(pairs.map((p) => [p.evening.headline.slice(0, 7), p.morning.headline.slice(0, 7)])),
    [['Quillan', 'Zorvex '], ['Drivers', 'Harbour']]);
});

test('repeats leave their section, updates are marked, and an emptied section goes', () => {
  const g = withVerdicts('update', 'repeat'), d = evening();
  g.run('separateMorningRepeats_')(d, MORNING);
  assert.deepEqual(plain(d.sections.map((s) => s.title)), ['MARKETS']);
  assert.deepEqual(plain(d.sections[0].articles.map((a) => !!a.update)), [true, false]);
  assert.deepEqual(plain(d.repeats.map((a) => a.headline)), ['Drivers Face Higher Harbour Tunnel Toll']);
  assert.deepEqual(plain(g.models), [g.CONFIG.GEMINI_FALLBACK_MODEL]);
  assert.match(g.prompts[0], /PAIR 2 ===\nMORNING: Harbour Tunnel Toll[\s\S]*EVENING: Drivers Face/);
});

test('"different", missing and out-of-range verdicts leave the story where it is, unmarked', () => {
  for (const g of [withVerdicts('different', 'different'), withVerdicts(), withVerdicts('different', 'different', 'repeat')]) {
    const d = evening();
    g.run('separateMorningRepeats_')(d, MORNING);
    assert.deepEqual(plain(d), evening());
  }
});

test('the brief keeps every story when Gemini fails, answers nonsense, or time is short', () => {
  const failing = load();
  failing.ctx.callGemini_ = () => { throw new Error('busy'); };
  const nonsense = load();
  nonsense.ctx.callGemini_ = () => 'sorry';
  const late = withVerdicts('repeat', 'repeat');
  late.setNow(Date.parse('2026-12-18T10:03:20Z')); // 200 seconds into the run
  for (const g of [failing, nonsense, late]) {
    const d = evening();
    g.run('separateMorningRepeats_')(d, MORNING);
    assert.deepEqual(plain(d), evening());
  }
  assert.equal(late.prompts.length, 0);
});

test('Gemini is not asked when nothing is close to a morning story', () => {
  const g = withVerdicts();
  g.run('separateMorningRepeats_')(digest(story('Lithium Prices Slide on Oversupply', 'Lithium fell 9%')), MORNING);
  g.run('separateMorningRepeats_')({}, MORNING);
  assert.equal(g.prompts.length, 0);
});

test("morningEdition_ only accepts the same day's brief, and copes with none or an unreadable one", () => {
  const g = load({ props: { MORNING_FILE_ID: 'm' } });
  g.ctx.loadDigestRecord_ = (id) => ({ id, dateLabel: 'December 18, 2026' });
  assert.equal(g.run("morningEdition_('December 18, 2026')").id, 'm');
  assert.equal(g.run("morningEdition_('December 19, 2026')"), null);
  g.ctx.loadDigestRecord_ = () => { throw new Error('trashed'); };
  assert.equal(g.run("morningEdition_('December 18, 2026')"), null);
  assert.equal(load().run("morningEdition_('December 18, 2026')"), null);
});

function buildWith(edition) {
  const g = withVerdicts('update', 'repeat'), out = { g, copied: null };
  g.ctx.fetchBloombergEmails_ = () => ({ text: 'x'.repeat(200), images: [], list: ['e'], sources: [], briefings: [], checkBriefings: false });
  g.ctx.fetchNewsFeeds_ = () => ({ text: '', images: [], list: [] });
  g.ctx.summarizeWithGemini_ = evening;
  g.ctx.morningEdition_ = () => ({ digest: MORNING });
  g.ctx.saveImagesToDrive_ = (d) => { out.copied = plain(d); return d; };
  g.ctx.getOrCreateArchiveFolder_ = () => ({ createFile: (n, text) => { out.saved = JSON.parse(text); return { getId: () => 'f' }; } });
  g.ctx.MimeType = { PLAIN_TEXT: 'text/plain' };
  g.run(`buildDigest_('${edition}')`);
  return out;
}
test('only the evening edition is compared, before pictures are copied', () => {
  const e = buildWith('Evening');
  assert.equal(e.saved.digest.repeats.length, 1);
  assert.equal(e.copied.sections.length, 1, 'no copies made for repeats');
  for (const edition of ['Morning', 'Live']) {
    const o = buildWith(edition);
    assert.equal(o.g.prompts.length, 0);
    assert.deepEqual(o.saved.digest.sections, evening().sections);
  }
});

test('only a scheduled morning run that finishes becomes the edition to compare with', () => {
  function run(iso, event, dies) {
    const g = load({ now: Date.parse(iso), props: { MORNING_FILE_ID: 'old' } });
    Object.assign(g.ctx, { requireEditorOrTrigger_() {}, sendFailureAlert_() {}, scheduleRetry_: () => '', warnIfPreviousRunMissed_() {},
      getWebAppUrl_: () => 'http://w/exec', getRefreshKey_: () => 'k',
      sendDigestNotification_() { if (dies) throw new Error('died after saving'); },
      buildDigest_: () => ({ digest: { sections: [] }, dateLabel: 'd', emailCount: 3, file: { getId: () => 'new' } }) });
    try { g.ctx.runBrief_(event, false); } catch (e) { if (!dies) throw e; }
    return g.props.MORNING_FILE_ID;
  }
  const at = (hour) => { const d = new Date(2026, 11, 18, hour, 30); return d.toISOString(); }; // the script reads local hours
  const trigger = { triggerUid: 'u' };
  assert.equal(run(at(8), trigger), 'new');
  assert.equal(run(at(21), trigger), 'old');
  assert.equal(run(at(8), {}), 'old', 'run from the editor');
  assert.equal(run(at(8), trigger, true), 'old');
});

test('previewMorningRepeats logs a verdict per pair, including stories already moved, and changes nothing', () => {
  const g = withVerdicts('update', 'repeat'), d = evening();
  d.repeats = d.sections.pop().articles;
  const records = [{ edition: 'Live', dateLabel: 'A', digest: {} }, { edition: 'Evening', dateLabel: 'B', digest: d },
    { edition: 'Morning', dateLabel: 'B', digest: MORNING }];
  const before = JSON.stringify(records);
  g.ctx.requireEditor_ = () => {};
  g.ctx.recentDigestRecords_ = () => records;
  g.run('previewMorningRepeats()');
  assert.equal(JSON.stringify(records), before);
  assert.match(g.logs.join('\n'), /UPDATE\n[\s\S]*REPEAT\n.*Harbour Tunnel/);
});

test('the page scripts parse', () => {
  const g = load();
  g.ctx.getWebAppUrl_ = () => 'http://w/exec';
  const html = g.renderDigestHtml_({ digest: MORNING, edition: 'Morning', dateLabel: 'd', generatedAt: '2026-12-18T00:31:00Z' }, 'k');
  const scripts = html.match(/<script>[\s\S]*?<\/script>/g);
  assert.ok(scripts.length >= 2);
  scripts.forEach((s) => new Function(s.replace(/<\/?script>/g, '')));
});
