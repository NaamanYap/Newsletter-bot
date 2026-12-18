// Loads the real Code.gs into a vm context with Apps Script stubs. Nothing is copied by hand.
const fs = require('fs'), path = require('path'), vm = require('vm');
const SRC = process.env.CODE_GS || path.join(__dirname, '..', 'Code.gs');
function load(opts = {}) {
  const props = Object.assign({}, opts.props || {});
  const logs = [];
  let now = opts.now || Date.parse('2026-12-18T10:00:00Z');
  const RealDate = Date;
  class FakeDate extends RealDate {
    constructor(...a) { if (a.length) super(...a); else super(now); }
    static now() { return now; }
  }
  const ctx = vm.createContext({
    Date: FakeDate, console, JSON, Math,
    Logger: { log: (m) => logs.push(String(m)) },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: (k) => (k in props ? props[k] : null),
      setProperty: (k, v) => { props[k] = String(v); } }) },
    CacheService: { getScriptCache: () => ({ get() { return null; }, put() {} }) },
    Utilities: { formatDate: (d) => d.toISOString(), sleep() {} },
    Session: { getScriptTimeZone: () => 'Asia/Singapore' },
    UrlFetchApp: {}, DriveApp: {}, GmailApp: {}, HtmlService: {}, ScriptApp: {}, ContentService: {},
  });
  vm.runInContext(fs.readFileSync(SRC, 'utf8'), ctx, { filename: 'Code.gs' });
  // const/let globals aren't context properties; expose via a second script in the same context.
  const names = ['redactSecrets_','keywordMatcher_','endsJsonString_','parseBriefingTitle_','newsletterName_','briefingTitle_','fixBriefingSections_','storyWords_','isRepeatStory_',
    'parseGeminiJson_','repairGeminiJson_','scheduledCutoff_','lookbackCutoff_','CONFIG','renderDigestHtml_','WIRE_ROOM_TEMPLATE','ARCHIVE_TEMPLATE'];
  const api = vm.runInContext('({' + names.map(n => n + ': typeof ' + n + " === 'undefined' ? undefined : " + n).join(',') + '})', ctx);
  api.props = props; api.logs = logs; api.setNow = (t) => { now = t; }; api.ctx = ctx; api.run = (code) => vm.runInContext(code, ctx);
  return api;
}
module.exports = { load };
