const test = require('node:test');
const assert = require('node:assert');
const { cleanResult, resultShown, cleanWait, waitShown } = require('../lib/result');

test('a result is tidied into the shape the window uses', () => {
  const r = cleanResult({
    title: ' The third quarter numbers \n are with Priya ',
    made: [
      { name: 'Q3 summary.xlsx', note: 'Board pack folder', path: '/Users/sam/work/board-pack/Q3 summary.xlsx' },
      { name: 'Email to Priya Shah', note: 'Sent at 14:02' },
      { name: '', note: 'nothing' },
    ],
    checked: ['The totals match the ledger export.', '  '],
    not_done: ['Headcount is from the September payroll run.'],
  });
  assert.deepStrictEqual(r, {
    title: 'The third quarter numbers are with Priya',
    made: [
      { name: 'Q3 summary.xlsx', note: 'Board pack folder', path: '/Users/sam/work/board-pack/Q3 summary.xlsx', url: '' },
      { name: 'Email to Priya Shah', note: 'Sent at 14:02', path: '', url: '' },
    ],
    checked: ['The totals match the ledger export.'],
    notDone: ['Headcount is from the September payroll run.'],
  });
});

test('a result with only a title is allowed', () => {
  assert.deepStrictEqual(cleanResult({ title: 'The tests pass' }), { title: 'The tests pass', made: [], checked: [], notDone: [] });
});

test('a result with no title is refused in words Claude can act on', () => {
  assert.throws(() => cleanResult({ made: [{ name: 'x' }] }), /needs a title/);
  assert.throws(() => cleanResult({ title: '  ' }), /needs a title/);
});

test('something made with no name is named after its file or its link', () => {
  const r = cleanResult({ title: 't', made: [{ path: '/Users/sam/notes/plan.md' }, { url: 'https://example.com/pull/7' }] });
  assert.deepStrictEqual(r.made.map((m) => m.name), ['plan.md', 'https://example.com/pull/7']);
});

test('only web links are kept as links', () => {
  const r = cleanResult({ title: 't', made: [{ name: 'a', url: 'javascript:alert(1)' }, { name: 'b', url: 'file:///etc/passwd' }, { name: 'c', url: 'https://example.com' }] });
  assert.deepStrictEqual(r.made.map((m) => m.url), ['', '', 'https://example.com']);
});

test('a single line given as text is taken as a list of one', () => {
  assert.deepStrictEqual(cleanResult({ title: 't', not_done: 'The email is not sent.' }).notDone, ['The email is not sent.']);
});

test('the tool tells Claude what happens next', () => {
  assert.match(resultShown(false), /showing in the app/);
  assert.match(resultShown(false), /short reply/);
  assert.match(resultShown(true), /report back/);
});

test('what Claude needs when it stops is tidied, with up to three replies', () => {
  assert.deepStrictEqual(cleanWait({ need: '  I need the login for\n the staging site.  ', replies: ['Use the test account', '', 'Skip staging', 'Skip staging', 'A', 'B'] }), {
    need: 'I need the login for the staging site.',
    replies: ['Use the test account', 'Skip staging', 'A'],
  });
  assert.deepStrictEqual(cleanWait({ need: 'x' }), { need: 'x', replies: [] });
  assert.deepStrictEqual(cleanWait({}), { need: '', replies: [] });
  assert.ok(/End your turn now/.test(waitShown()));
});
