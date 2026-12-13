const test = require('node:test');
const assert = require('node:assert');
const { cleanDraft, draftResult, stillWaiting } = require('../lib/draft');

test('a draft is tidied into the shape the window uses', () => {
  const d = cleanDraft({
    title: '  Email to Priya \n about the numbers ',
    text: '\r\nHi Priya,\r\n\r\nThe numbers are ready.\n',
    details: [{ label: 'To', value: 'Priya Shah' }, { label: 'Subject', value: '' }, { label: '', value: 'x' }],
    action: 'Send',
    other_action: 'Save as a draft',
  });
  assert.deepStrictEqual(d, {
    title: 'Email to Priya about the numbers',
    text: 'Hi Priya,\n\nThe numbers are ready.',
    details: [{ label: 'To', value: 'Priya Shah' }],
    action: 'Send',
    other: 'Save as a draft',
    kind: 'message',
    path: '',
    before: '',
  });
});

test('a draft with only its text gets a title and one button', () => {
  const d = cleanDraft({ text: 'Fix the date on the invoice page' });
  assert.strictEqual(d.title, 'Draft');
  assert.strictEqual(d.action, 'Approve');
  assert.strictEqual(d.other, '');
  assert.deepStrictEqual(d.details, []);
});

test('a draft is a document when Claude says so, when it has a file to go to, or when it has headings', () => {
  assert.strictEqual(cleanDraft({ text: 'Plain words.' }).kind, 'message');
  assert.strictEqual(cleanDraft({ text: 'Plain words.', kind: 'document' }).kind, 'document');
  assert.strictEqual(cleanDraft({ text: 'Plain words.', path: '/Users/sam/notes/plan.md' }).kind, 'document');
  assert.strictEqual(cleanDraft({ text: '# Plan\n\nFirst we count.' }).kind, 'document');
  // An email with a heading in it is still an email, because it has someone to go to.
  assert.strictEqual(cleanDraft({ text: '# Plan\n\nFirst we count.', details: [{ label: 'To', value: 'Priya' }] }).kind, 'message');
  assert.strictEqual(cleanDraft({ text: '# Plan', kind: 'message', path: '/x.md' }).kind, 'message');
});

test('the text before is kept only when it differs from the draft', () => {
  assert.strictEqual(cleanDraft({ text: 'New words.', before: 'Old words.\r\n' }).before, 'Old words.');
  assert.strictEqual(cleanDraft({ text: 'Same words.', before: ' Same words. ' }).before, '');
  assert.strictEqual(cleanDraft({ text: 'New words.' }).before, '');
});

test('a second button with the same words as the first is left out', () => {
  assert.strictEqual(cleanDraft({ text: 'x', action: 'Send', other_action: 'send' }).other, '');
});

test('a draft with no text is refused in words Claude can act on', () => {
  assert.throws(() => cleanDraft({ title: 'Email', text: '   ' }), /needs its text/);
  assert.throws(() => cleanDraft({}), /needs its text/);
});

test('approving without changes tells Claude to carry on', () => {
  const r = draftResult({ action: 'Send', changed: false, text: 'Hi', details: [] });
  assert.match(r, /chose "Send"/);
  assert.match(r, /did not change it/);
  assert.doesNotMatch(r, /Hi/);
});

test('approving with changes gives Claude the user\'s version', () => {
  const r = draftResult({ action: 'Send', changed: true, text: 'Hello Priya', details: [{ label: 'To', value: 'Priya Shah' }, { label: 'Subject', value: 'Numbers' }] });
  assert.match(r, /changed the draft and then chose "Send"/);
  assert.ok(r.endsWith('To: Priya Shah\nSubject: Numbers\n\nHello Priya'));
});

test('saying what to change asks for a new draft', () => {
  const plain = draftResult({ say: 'Make it shorter', changed: false, text: 'Hi', details: [] });
  assert.match(plain, /did not approve/);
  assert.match(plain, /"Make it shorter"/);
  assert.match(plain, /show_draft/);
  assert.doesNotMatch(plain, /their version/);
  const edited = draftResult({ say: 'Make it shorter', changed: true, text: 'Hello', details: [] });
  assert.ok(edited.endsWith('Start from their version:\n\nHello'));
});

test('a wait that runs out tells Claude how to keep waiting', () => {
  const r = stillWaiting('abc123');
  assert.match(r, /has not answered yet/);
  assert.match(r, /Do not act on it/);
  assert.match(r, /draft_id "abc123"/);
});
