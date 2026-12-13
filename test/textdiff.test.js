const test = require('node:test');
const assert = require('node:assert');
const { tokens, diffWords, kept, changed } = require('../renderer/textdiff.js');

// The parts written out in one line: [-words that went-] and {+words that came+}.
const marked = (a, b) => diffWords(a, b).map((p) => (p.type === 'same' ? p.text : p.type === 'del' ? `[-${p.text}-]` : `{+${p.text}+}`)).join('');
const after = (parts) => parts.filter((p) => p.type !== 'del').map((p) => p.text).join('');
const before = (parts) => parts.filter((p) => p.type !== 'add').map((p) => p.text).join('');

test('a text splits into words, spaces and punctuation, and joins back to itself', () => {
  const text = "Hi Priya,\n\nRevenue was £4.82m, which isn't 6% above.";
  assert.strictEqual(tokens(text).join(''), text);
  assert.ok(tokens(text).includes("isn't"));
});

test('a replaced phrase is struck through as one phrase, with the new words after it', () => {
  assert.strictEqual(
    marked('Revenue saw an uplift of 6% in the third quarter.', 'Revenue rose by 6% in the third quarter.'),
    'Revenue [-saw an uplift of-]{+rose by+} 6% in the third quarter.'
  );
});

test('words added at the end of a sentence are marked without touching the full stop', () => {
  assert.strictEqual(marked('It includes a contract of £210k.', 'It includes a contract of £210k, shown below.'), 'It includes a contract of £210k{+, shown below+}.');
});

test('a sentence that was removed is struck through and leaves the paragraphs as they were', () => {
  assert.strictEqual(
    marked('Hi Priya,\n\nThe numbers are ready. Costs were £3.97m.\n\nThanks,\nSam', 'Hi Priya,\n\nThe numbers are ready.\n\nThanks,\nSam'),
    'Hi Priya,\n\nThe numbers are ready.[- Costs were £3.97m.-]\n\nThanks,\nSam'
  );
});

test('a sentence removed from the end of a paragraph is struck through as a whole sentence', () => {
  assert.strictEqual(
    marked('I have shown it on its own line. The headcount is from September.', 'I have shown it on its own line.'),
    'I have shown it on its own line.[- The headcount is from September.-]'
  );
  assert.strictEqual(marked('One. Two.', 'One. Two. Three.'), 'One. Two.{+ Three.+}');
});

test('the parts always give back both versions exactly', () => {
  const pairs = [
    ['Going forward, we expect costs to stay level.', 'We expect costs to stay level.'],
    ['one two three', 'four five six'],
    ['', 'A new line.'],
    ['An old line.', ''],
    ['Same\n\ntext', 'Same\n\ntext'],
    ['a  b\tc', 'a b c d'],
    ['I have shown it on its own line. The headcount is from September.', 'I have shown it on its own line.'],
    ['One. Two.', 'One. Two. Three.'],
    ['Wait... what?', 'Wait. What?'],
  ];
  for (const [a, b] of pairs) {
    const parts = diffWords(a, b);
    assert.strictEqual(before(parts), a);
    assert.strictEqual(after(parts), b);
  }
});

test('two texts that are the same have nothing changed', () => {
  const parts = diffWords('Hi Priya,\n\nThanks', 'Hi Priya,\n\nThanks');
  assert.strictEqual(changed(parts), false);
  assert.strictEqual(kept(parts), 1);
});

test('kept says how much of the new text was in the old one', () => {
  assert.strictEqual(kept(diffWords('one two three four', 'one two three four five six seven eight')), 0.5);
  assert.strictEqual(kept(diffWords('one two three', 'four five six')), 0);
  // Taking words out keeps everything that is left.
  assert.strictEqual(kept(diffWords('one two three four', 'one four')), 1);
});

test('texts too long to compare give no parts, so the window shows no marks', () => {
  const a = Array.from({ length: 3000 }, (_, i) => `a${i}`).join(' ');
  const b = Array.from({ length: 3000 }, (_, i) => `b${i}`).join(' ');
  assert.strictEqual(diffWords(a, b), null);
});

test('a long text with one small change is still compared, because the rest is the same', () => {
  const base = Array.from({ length: 6000 }, (_, i) => `word${i}`).join(' ');
  const parts = diffWords(base, base.replace('word3000', 'changed'));
  assert.deepStrictEqual(parts.filter((p) => p.type !== 'same'), [{ type: 'del', text: 'word3000' }, { type: 'add', text: 'changed' }]);
});
