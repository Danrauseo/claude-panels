const test = require('node:test');
const assert = require('node:assert');
const { tokens, diffWords, kept, changed, blocks, inline, diffBlocks, keptOfDocument, separate } = require('../renderer/textdiff.js');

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

// ---------- Documents ----------

const doc = [
  '# Board paper',
  '',
  '## Results',
  '',
  'Revenue saw an uplift of 6%.',
  'Costs were level.',
  '',
  '- the October payroll run',
  '  which is late',
  '- the renewal',
  '1. first',
  '',
  '> a quoted line',
  '',
  '| Region | Revenue |',
  '|---|---|',
  '| North | £1.9m |',
  '',
  '```',
  'code here',
  '```',
  '',
  '---',
].join('\n');

test('a document splits into headings, paragraphs, list lines, quotes, tables and code', () => {
  const b = blocks(doc);
  assert.deepStrictEqual(b.map((x) => x.kind), ['heading', 'heading', 'para', 'item', 'item', 'item', 'quote', 'table', 'code', 'rule']);
  assert.deepStrictEqual([b[0].level, b[0].text, b[1].level], [1, 'Board paper', 2]);
  assert.strictEqual(b[2].text, 'Revenue saw an uplift of 6%.\nCosts were level.');
  assert.strictEqual(b[3].text, 'the October payroll run which is late');
  assert.deepStrictEqual([b[3].ordered, b[5].ordered], [false, true]);
  assert.strictEqual(b[6].text, 'a quoted line');
  assert.strictEqual(b[8].text, 'code here');
});

test('each block knows the lines it came from', () => {
  const lines = doc.split('\n');
  for (const b of blocks(doc)) assert.ok(b.from <= b.to && b.to < lines.length);
  const item = blocks(doc)[3];
  assert.deepStrictEqual(lines.slice(item.from, item.to + 1), ['- the October payroll run', '  which is late']);
});

test('the words of a block leave out the marks for bold, italic, code and links', () => {
  const text = 'the **Northern** contract, see `code` and [a link](http://x.y) and *this*';
  const shown = inline(text).map((p) => [text.slice(p.from, p.to), p.style]);
  assert.deepStrictEqual(shown, [['the ', ''], ['Northern', 'strong'], [' contract, see ', ''], ['code', 'code'], [' and ', ''], ['a link', 'link'], [' and ', ''], ['this', 'em']]);
  // An underscore inside a word is not italic.
  assert.deepStrictEqual(inline('file_name_here').map((p) => p.style), ['']);
});

const kinds = (entries) => entries.map((e) => `${e.type}:${(e.block || e.old).kind}`);

test('a document that did not change has every block the same', () => {
  assert.ok(diffBlocks(doc, doc).every((e) => e.type === 'same'));
  assert.strictEqual(keptOfDocument(diffBlocks(doc, doc)), 1);
});

test('a paragraph with some words changed is marked word by word', () => {
  const e = diffBlocks('# T\n\nRevenue saw an uplift of 6%.\n\nSame.', '# T\n\nRevenue rose by 6%.\n\nSame.');
  assert.deepStrictEqual(kinds(e), ['same:heading', 'changed:para', 'same:para']);
  assert.deepStrictEqual(e[1].parts.filter((p) => p.type !== 'same'), [{ type: 'del', text: 'saw an uplift of' }, { type: 'add', text: 'rose by' }]);
});

test('a paragraph with a sentence added is changed, not rewritten', () => {
  const e = diffBlocks('Costs rose.', 'Costs rose. This was because of the October payroll run, which came in late and was larger than planned.');
  assert.deepStrictEqual(kinds(e), ['changed:para']);
});

test('a paragraph that keeps little of the old one is rewritten', () => {
  const e = diffBlocks('Intro.\n\nWe will keep the board informed as things develop over the coming weeks.', 'Intro.\n\nThe board should decide in January whether to renew the contract.');
  assert.deepStrictEqual(kinds(e), ['same:para', 'rewritten:para']);
  assert.strictEqual(e[1].old.text, 'We will keep the board informed as things develop over the coming weeks.');
});

test('new blocks, and blocks that went, are told apart from changed ones', () => {
  const e = diffBlocks('A stays.\n\nGone paragraph here.\n\n- one\n- two\n\nB stays.', 'A stays.\n\n- one\n- two\n- three is new\n\nB stays.\n\nA new closing paragraph.');
  assert.deepStrictEqual(kinds(e), ['same:para', 'del:para', 'same:item', 'same:item', 'add:item', 'same:para', 'add:para']);
});

test('when one paragraph is removed between two that changed, each is matched to its own', () => {
  const before = 'The first paragraph talks about revenue in the quarter.\n\nThe second paragraph is going to be removed entirely.\n\nThe third paragraph talks about costs in the quarter.';
  const after = 'The first paragraph talks about revenue for the quarter.\n\nThe third paragraph talks about costs for the quarter.';
  const e = diffBlocks(before, after);
  assert.deepStrictEqual(kinds(e), ['changed:para', 'del:para', 'changed:para']);
  assert.ok(e[2].old.text.startsWith('The third'));
});

test('a table that changed is rewritten as a whole', () => {
  const e = diffBlocks('| a | b |\n|---|---|\n| 1 | 2 |', '| a | b |\n|---|---|\n| 1 | 3 |');
  assert.deepStrictEqual(kinds(e), ['rewritten:table']);
});

test('how much of a document was kept is counted in words', () => {
  const e = diffBlocks('one two three four\n\nfive six seven eight', 'one two three four\n\nnine ten eleven twelve');
  assert.strictEqual(keptOfDocument(e), 0.5);
});

// ---------- A whole page ----------

// A board update of about 500 words, and the same document after a real Claude session was asked to make
// it plainer and shorter. It is here so that the rules for marking can be tuned against a real edit.
const fs = require('fs');
const path = require('path');
const fixture = (name) => fs.readFileSync(path.join(__dirname, 'fixtures', name), 'utf8').trim();
const count = (entries) => entries.reduce((by, e) => ({ ...by, [e.type]: (by[e.type] || 0) + 1 }), {});

test('a one-page document edited by Claude is compared quickly and in full', () => {
  const before = fixture('board-update-before.md');
  const after = fixture('board-update-after.md');
  const started = Date.now();
  const entries = diffBlocks(before, after);
  assert.ok(Date.now() - started < 500, 'comparing one page took too long');
  assert.deepStrictEqual(count(entries), { same: 6, add: 4, changed: 10, rewritten: 2, del: 2 });
  // Every block of the new version is there once, in order.
  assert.deepStrictEqual(entries.filter((e) => e.block).map((e) => e.block.from), blocks(after).map((b) => b.from));
  assert.strictEqual(keptOfDocument(entries).toFixed(2), '0.53');
});

test('a limit on separate changes shows the most heavily edited paragraphs whole', () => {
  const entries = diffBlocks(fixture('board-update-before.md'), fixture('board-update-after.md'), { maxChanges: 5 });
  assert.deepStrictEqual(count(entries), { same: 6, add: 4, changed: 6, rewritten: 6, del: 2 });
  // The words those paragraphs kept still count, so the document is not taken for a rewrite.
  assert.strictEqual(keptOfDocument(entries).toFixed(2), '0.53');
  // The four that turned were the ones with eleven or more separate changes.
  const turned = entries.filter((e) => e.type === 'rewritten' && e.parts).map((e) => separate(e.parts));
  assert.deepStrictEqual(turned.sort((x, y) => x - y), [11, 12, 14, 16]);
});

test('a paragraph with five separate changes is marked, and one with six is shown whole', () => {
  // Forty words, with every sixth one swapped for another, up to the number asked for.
  const base = Array.from({ length: 40 }, (_, i) => `word${i}`);
  const edited = (n) => base.map((w, i) => (i % 6 === 2 && i / 6 < n ? `new${i}` : w)).join(' ');
  const five = diffBlocks(base.join(' '), edited(5), { maxChanges: 5 });
  const six = diffBlocks(base.join(' '), edited(6), { maxChanges: 5 });
  assert.deepStrictEqual([five[0].type, separate(five[0].parts)], ['changed', 5]);
  assert.deepStrictEqual([six[0].type, separate(six[0].parts)], ['rewritten', 6]);
});
