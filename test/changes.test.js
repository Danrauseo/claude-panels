const test = require('node:test');
const assert = require('node:assert');
const { scanChanges, typedByUser } = require('../lib/changes');

const FILE = '/Users/sam/Documents/Board pack/Paper.md';
const say = (text, at) => JSON.stringify({ type: 'user', timestamp: at, message: { role: 'user', content: text } });
const result = (toolUseResult, at) => JSON.stringify({ type: 'user', timestamp: at, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't', content: 'ok' }] }, toolUseResult });
const write = (filePath, content, originalFile, at) => result({ type: originalFile === null ? 'create' : 'update', filePath, content, originalFile, structuredPatch: [] }, at);
const edit = (filePath, originalFile, oldString, newString, at, replaceAll = false) => result({ filePath, originalFile, oldString, newString, replaceAll, structuredPatch: [] }, at);

// A session: the user asks, Claude writes the file and edits it, the user asks again, Claude edits it again.
const session = [
  say('Write the paper.', '2026-12-13T10:00:00.000Z'),
  write(FILE, '# Paper\n\nRevenue saw an uplift of 6%.', null, '2026-12-13T10:00:10.000Z'),
  write('/Users/sam/other.md', 'Another file.', null, '2026-12-13T10:00:11.000Z'),
  edit(FILE, '# Paper\n\nRevenue saw an uplift of 6%.', 'saw an uplift of', 'rose by', '2026-12-13T10:00:20.000Z'),
  say('Now add the costs.', '2026-12-13T11:00:00.000Z'),
  edit(FILE, '# Paper\n\nRevenue rose by 6%.', '6%.', '6%. Costs were level.', '2026-12-13T11:00:10.000Z'),
];
const scan = (scope, lines = session) => {
  const s = scanChanges({ file: FILE, ...scope });
  for (const l of lines) s.line(l);
  return s.done();
};

test('over the whole session, a file starts from nothing and ends as Claude left it', () => {
  assert.deepStrictEqual(scan({}), { edits: 3, before: '', after: '# Paper\n\nRevenue rose by 6%. Costs were level.', created: true });
});

test('for the last turn, it starts from how it was when the user last spoke', () => {
  assert.deepStrictEqual(scan({ lastTurn: true }), { edits: 1, before: '# Paper\n\nRevenue rose by 6%.', after: '# Paper\n\nRevenue rose by 6%. Costs were level.', created: false });
});

test('since a time, it starts from how it was at that time', () => {
  const r = scan({ since: Date.parse('2026-12-13T10:00:15.000Z') });
  assert.deepStrictEqual([r.edits, r.before, r.created], [2, '# Paper\n\nRevenue saw an uplift of 6%.', false]);
});

test('a file the session never changed, or did not change in that time, gives nothing', () => {
  const s = scanChanges({ file: '/Users/sam/never.md' });
  for (const l of session) s.line(l);
  assert.strictEqual(s.done(), null);
  assert.strictEqual(scan({ since: Date.parse('2026-12-13T12:00:00.000Z') }), null);
  assert.strictEqual(scan({ lastTurn: true }, [...session, say('Thanks.', '2026-12-13T12:00:00.000Z')]), null);
});

test('a tool result does not count as the user speaking', () => {
  const lines = [say('Edit it twice.', '2026-12-13T10:00:00.000Z'), edit(FILE, 'a b', 'a', 'x', '2026-12-13T10:00:01.000Z'), edit(FILE, 'x b', 'b', 'y', '2026-12-13T10:00:02.000Z')];
  assert.deepStrictEqual(scan({ lastTurn: true }, lines), { edits: 2, before: 'a b', after: 'x y', created: false });
});

test('an edit that replaces every match, and a file written over, are both followed', () => {
  assert.strictEqual(scan({}, [edit(FILE, 'we utilise it and utilise that', 'utilise', 'use', '', true)]).after, 'we use it and use that');
  assert.strictEqual(scan({}, [edit(FILE, 'cost $5 and $5', '$5', '$&9', '')]).after, 'cost $&9 and $5');
  assert.deepStrictEqual(scan({}, [write(FILE, 'new text', 'old text', '')]), { edits: 1, before: 'old text', after: 'new text', created: false });
});

test('only a message the user typed starts a new turn', () => {
  const entry = (content, more = {}) => ({ type: 'user', message: { content }, ...more });
  assert.strictEqual(typedByUser(entry('Hello')), true);
  assert.strictEqual(typedByUser(entry([{ type: 'text', text: 'Hello' }])), true);
  assert.strictEqual(typedByUser(entry('<system-reminder>note</system-reminder>')), false);
  assert.strictEqual(typedByUser(entry('[Request interrupted by user]')), false);
  assert.strictEqual(typedByUser(entry('Hello', { isMeta: true })), false);
  assert.strictEqual(typedByUser(entry([{ type: 'tool_result', content: 'x' }])), false);
});
