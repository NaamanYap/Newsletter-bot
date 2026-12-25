// Section titles reach the page without a leading emoji, including those in digests saved with one.
const test = require('node:test'), assert = require('node:assert');
const { load } = require('./load');

const G = load();
const titles = (list) => {
  G.ctx.__record = { digest: { sections: list.map((title) => ({ title, articles: [] })) } };
  return JSON.parse(JSON.stringify(G.run('pageData_(__record, false).sections.map(function(s) { return s.title; })')));
};

test('page: leading emojis are dropped from section titles', () => {
  assert.deepEqual(titles(['📰 BBC BUSINESS', '📰 NEW YORK TIMES', '⚖️ BALANCE OF POWER', '🗣️  OPINION', '🇸🇬 SINGAPORE']),
    ['BBC BUSINESS', 'NEW YORK TIMES', 'BALANCE OF POWER', 'OPINION', 'SINGAPORE']);
});
test('page: titles without an emoji are unchanged', () => {
  const plain = ['EVENING BRIEFING — AMERICAS', 'BUSINESSWEEK', '5 THINGS TO KNOW', '#MARKETS', ''];
  assert.deepEqual(titles(plain), plain);
});
test('page: the saved digest itself is not changed', () => {
  titles(['📰 BBC NEWS']);
  assert.equal(G.ctx.__record.digest.sections[0].title, '📰 BBC NEWS');
});
test('page: outlet names keep their own capitals', () => {
  const page = G.WIRE_ROOM_TEMPLATE;
  const from = page.indexOf('var SMALL_WORDS'), to = page.indexOf('function tabLabel');
  assert.ok(from > 0 && to > from);
  const titleCase = new Function(page.slice(from, to) + '; return titleCase;')();
  assert.deepEqual(['BBC NEWS', 'BBC BUSINESS', 'MARKETWATCH', 'NEW YORK TIMES', 'AL JAZEERA', 'BALANCE OF POWER'].map(titleCase),
    ['BBC News', 'BBC Business', 'MarketWatch', 'New York Times', 'Al Jazeera', 'Balance of Power']);
});
