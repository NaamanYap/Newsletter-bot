// A closed story keeps its picture: only its body waits for a tap.
const test = require('node:test'), assert = require('node:assert');
const { load } = require('./load');

test('page: closed stories hide their body but not their picture', () => {
  const css = load().WIRE_ROOM_TEMPLATE;
  assert.match(css, /\.article\.has-hit:not\(\.expanded\) \.body\{display:none;\}/);
  assert.doesNotMatch(css, /:not\(\.expanded\) \.art-fig\{display:none;\}/);
});
