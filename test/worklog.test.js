const test = require('node:test');
const assert = require('node:assert');
const { newLog, addLines, summary } = require('../lib/worklog');

const use = (name, input) => JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', id: `${name}-${Math.random()}`, name, input }] } });

test('the log lists each file a session changed once, with the one changed last at the end', () => {
  const log = newLog();
  addLines(log, [
    use('Write', { file_path: '/Users/sam/work/notes.md' }),
    use('Edit', { file_path: '/Users/sam/work/plan.md' }),
    use('Read', { file_path: '/Users/sam/work/other.md' }),
    use('Edit', { file_path: '/Users/sam/work/notes.md' }),
    use('NotebookEdit', { notebook_path: '/Users/sam/work/sums.ipynb' }),
  ]);
  assert.deepStrictEqual(summary(log).changed, ['/Users/sam/work/plan.md', '/Users/sam/work/notes.md', '/Users/sam/work/sums.ipynb']);
});

test('a file with no full path is counted but not listed', () => {
  const log = newLog();
  addLines(log, [use('Write', { file_path: 'notes.md' })]);
  const s = summary(log);
  assert.deepStrictEqual(s.changed, []);
  assert.strictEqual(s.tools[0].detail, 'Changed 1');
});

test('the log remembers the 40 files changed last', () => {
  const log = newLog();
  addLines(log, Array.from({ length: 45 }, (_, i) => use('Write', { file_path: `/tmp/f${i}.txt` })));
  const changed = summary(log).changed;
  assert.strictEqual(changed.length, 40);
  assert.strictEqual(changed[0], '/tmp/f5.txt');
  assert.strictEqual(changed[39], '/tmp/f44.txt');
});
