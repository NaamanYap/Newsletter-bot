const test = require('node:test'), assert = require('node:assert/strict');
const { load } = require('./load');
const G = load();
const art = (h, q) => ({ headline: h, quickHit: q || '' });
const sec = (title, arts) => ({ emoji: 'x', title, byline: '', articles: arts });

test('parseBriefingTitle_', () => {
  assert.equal(G.parseBriefingTitle_('Morning Briefing Americas'), 'MORNING BRIEFING — AMERICAS');
  assert.equal(G.parseBriefingTitle_('🌅 Morning Briefing - Asia'), 'MORNING BRIEFING — ASIA');
  assert.equal(G.parseBriefingTitle_('EVENING BRIEFING — EUROPE'), 'EVENING BRIEFING — EUROPE');
  assert.equal(G.parseBriefingTitle_('Evening Briefing: US'), 'EVENING BRIEFING — US');
  assert.equal(G.parseBriefingTitle_('Markets Wrap'), '');
  assert.equal(G.parseBriefingTitle_(null), '');
  assert.equal(G.parseBriefingTitle_('Morning Briefing'), '');
});
test('parseBriefingTitle_ is idempotent on its output', () => {
  const t = G.parseBriefingTitle_('Morning Briefing Americas');
  assert.equal(G.parseBriefingTitle_(t), t);
});
test('briefingTitle_ wraps parse', () => assert.equal(G.briefingTitle_('Evening Briefing Asia'), 'EVENING BRIEFING — ASIA'));

test('newsletterName_', () => {
  assert.equal(G.newsletterName_('You received this message because you are subscribed to Bloomberg’s Morning Briefing Americas newsletter.'), 'Morning Briefing Americas');
  assert.equal(G.newsletterName_("subscribed to Bloomberg's Evening Briefing Asia newsletter"), 'Evening Briefing Asia');
  assert.equal(G.newsletterName_('subscribed to Bloomberg’s Morning Briefing\n  Europe newsletter'), 'Morning Briefing Europe');
  assert.equal(G.newsletterName_('subscribed to Bloomberg Five Things newsletter'), 'Five Things');
  assert.equal(G.newsletterName_('nothing'), '');
  assert.equal(G.newsletterName_(undefined), '');
});

const J = (x) => JSON.parse(JSON.stringify(x));
const A = 'MORNING BRIEFING — ASIA', B = 'EVENING BRIEFING — AMERICAS';
test('fix: check=false only blanks placeholder byline', () => {
  const d = { sections: [{ title: 'Whatever Briefing X', byline: '<name>', articles: [] }] };
  G.fixBriefingSections_(d, [A], false);
  assert.equal(d.sections[0].byline, ''); assert.equal(d.sections[0].title, 'Whatever Briefing X');
});
test('fix: null digest safe', () => assert.equal(G.fixBriefingSections_(null, [], true), null));
test('fix: canonicalises title + emoji', () => {
  const d = { sections: [sec('🌅 Morning Briefing - Asia', [art('a')])] };
  G.fixBriefingSections_(d, [A], true);
  assert.equal(d.sections[0].title, A); assert.equal(d.sections[0].emoji, '🌅');
});
test('fix: renames the one missing briefing (largest stray)', () => {
  const d = { sections: [sec(A, [art('one')]), sec('Evening Briefing Europe', [art('x')]), sec('Evening Briefing Wrong', [art('p'), art('q')])] };
  G.fixBriefingSections_(d, [A, B], true);
  const titles = d.sections.map(s => s.title);
  assert.deepEqual(J(titles.slice(0, 2)), [A, B]);
  assert.equal(d.sections[1].articles.length, 2);
  assert.equal(d.sections[1].emoji, '🌙');
  // the smaller stray is not renamed; its unique story goes to MORE FROM BLOOMBERG
  assert.equal(d.sections[2].title, 'MORE FROM BLOOMBERG');
});
test('fix: duplicate section for same briefing merges unique stories only', () => {
  const dup = art('Fed holds rates steady as inflation cools slightly', 'Treasury yields fall after decision');
  const d = { sections: [
    sec(A, [dup]),
    sec(A, [art('Fed holds rates steady as inflation cools slightly', 'Treasury yields fall after decision'), art('Toyota recalls vehicles over airbag defect worldwide')]),
  ] };
  G.fixBriefingSections_(d, [A], true);
  assert.equal(d.sections.length, 1);
  assert.equal(d.sections[0].articles.length, 2);
  assert.match(d.sections[0].articles[1].headline, /Toyota/);
});
test('fix: stray with no home goes to MORE FROM BLOOMBERG; repeats dropped', () => {
  const d = { sections: [sec(A, [art('Oil prices surge after pipeline outage in Libya')]), sec(B, [art('Wall Street rallies on tech earnings beat')]),
    sec('Evening Briefing Mars', [art('Oil prices surge after pipeline outage in Libya'), art('Chipmaker unveils record quarterly revenue forecast')])] };
  G.fixBriefingSections_(d, [A, B], true);
  assert.equal(d.sections.length, 3);
  assert.equal(d.sections[2].title, 'MORE FROM BLOOMBERG');
  assert.equal(d.sections[2].articles.length, 1);
});
test('fix: stray with only repeats vanishes', () => {
  const x = 'Oil prices surge after pipeline outage in Libya';
  const d = { sections: [sec(A, [art(x)]), sec('Morning Briefing Mars', [art(x)])] };
  G.fixBriefingSections_(d, [A], true);
  assert.equal(d.sections.length, 1);
});
test('fix: non-briefing sections untouched and keep order', () => {
  const d = { sections: [sec('Markets', [art('m')]), sec(A, [art('a')])] };
  G.fixBriefingSections_(d, [A], true);
  assert.deepEqual(J(d.sections.map(s => s.title)), ['Markets', A]);
});
test('fix: two missing briefings -> no rename, strays to MORE', () => {
  const d = { sections: [sec('Morning Briefing Mars', [art('Unique story about lithium mining expansion plans')])] };
  G.fixBriefingSections_(d, [A, B], true);
  assert.equal(d.sections[0].title, 'MORE FROM BLOOMBERG');
});

test('storyWords_', () => {
  assert.deepEqual(J(G.storyWords_({ headline: 'The Fed says 25% cut', quickHit: 'Rates were $5.5 trillion' })), ['25%', 'rates', '5.5', 'trillion']);
  assert.deepEqual(J(G.storyWords_({})), []);
});
test('isRepeatStory_', () => {
  const a = art('Fed holds rates steady as inflation cools slightly');
  const sections = [sec('x', [art('Fed holds rates steady while inflation cools slightly this month')])];
  assert.equal(G.isRepeatStory_(a, sections), true);
  assert.equal(G.isRepeatStory_(art('Toyota recalls vehicles over airbag defect worldwide'), sections), false);
  assert.equal(G.isRepeatStory_(art('Short one'), sections), false);
  const self = art('Fed holds rates steady as inflation cools slightly');
  assert.equal(G.isRepeatStory_(self, [sec('x', [self])]), false, 'not a repeat of itself');
});

test('parseGeminiJson_ valid / fenced', () => {
  assert.deepEqual(J(G.parseGeminiJson_('```json\n{"a":1}\n```')), { a: 1 });
  assert.deepEqual(J(G.parseGeminiJson_('{"a":"b"}')), { a: 'b' });
});
test('parseGeminiJson_ stray unescaped quotes', () => {
  const r = G.parseGeminiJson_('{"body":"He said "hold steady" and left","n":2}');
  assert.equal(r.body, 'He said "hold steady" and left'); assert.equal(r.n, 2);
});
test('parseGeminiJson_ raw newline/tab in string', () => {
  assert.equal(G.parseGeminiJson_('{"a":"x\ny\tz"}').a, 'x\ny\tz');
});
test('parseGeminiJson_ quote followed by comma-word', () => {
  const r = G.parseGeminiJson_('{"a":"he called it "great", then left","b":1}');
  assert.equal(r.a, 'he called it "great", then left');
});
test('parseGeminiJson_ quote before colon inside string (edge)', { todo: 'known heuristic limit' }, () => {
  const r = G.parseGeminiJson_('{"a":"the "Note": was clear","b":1}');
  assert.equal(r.a, 'the "Note": was clear');
});
test('parseGeminiJson_ truncated JSON throws original error', () => {
  assert.throws(() => G.parseGeminiJson_('{"sections":[{"title":"A","articles":[{"headline":"x'), SyntaxError);
});
test('parseGeminiJson_ already-escaped quotes preserved', () => {
  assert.equal(G.parseGeminiJson_('{"a":"say \\"hi\\""}').a, 'say "hi"');
});

test('scheduledCutoff_ uses last run', () => {
  const g = load({ now: Date.parse('2026-12-18T10:00:00Z'), props: { LAST_SCHEDULED_RUN: String(Date.parse('2026-12-18T02:00:00Z')) } });
  assert.equal(g.scheduledCutoff_().toISOString(), '2026-12-18T02:00:00.000Z');
});
test('scheduledCutoff_ no record -> 13h', () => {
  const g = load({});
  assert.equal(g.scheduledCutoff_().toISOString(), '2026-12-17T21:00:00.000Z');
});
test('scheduledCutoff_ future last -> 13h', () => {
  const g = load({ props: { LAST_SCHEDULED_RUN: String(Date.parse('2026-12-19T00:00:00Z')) } });
  assert.equal(g.scheduledCutoff_().toISOString(), '2026-12-17T21:00:00.000Z');
});
test('scheduledCutoff_ capped by MAX_LOOKBACK_HOURS', () => {
  const g = load({ props: { LAST_SCHEDULED_RUN: String(Date.parse('2026-11-01T00:00:00Z')) } });
  const exp = Date.parse('2026-12-18T10:00:00Z') - g.CONFIG.MAX_LOOKBACK_HOURS * 3600e3;
  assert.equal(g.scheduledCutoff_().getTime(), exp);
});
test('scheduledCutoff_ garbage property -> 13h', () => {
  const g = load({ props: { LAST_SCHEDULED_RUN: 'abc' } });
  assert.equal(g.scheduledCutoff_().toISOString(), '2026-12-17T21:00:00.000Z');
});
test('lookbackCutoff_', () => {
  const g = load({});
  assert.equal(g.lookbackCutoff_().getTime(), Date.parse('2026-12-18T10:00:00Z') - g.CONFIG.LOOKBACK_HOURS * 3600e3);
});
