const test = require('node:test');
const assert = require('node:assert');
const { buildTree } = require('../renderer/tree');

const panel = (number, extra = {}) => ({ number, cwd: `/work/${number}`, inBackground: false, openedBy: null, agents: [], ...extra });
const job = (id, owner, members, extra = {}) => ({ id, owner, members: new Set(members), parents: new Map(), ...extra });
const listed = (nodes) => new Set(nodes.filter((n) => n.panel).map((n) => n.panel.number));
const keys = (nodes) => nodes.map((n) => n.key);

test('every open terminal is listed once when there are no jobs', () => {
  const nodes = buildTree([panel(1), panel(2, { inBackground: true }), panel(3)], []);
  assert.deepStrictEqual(keys(nodes), ['g:background', 'p2', 'g:screen', 'p1', 'p3']);
});

test('a job card stands for its owner, with its sessions under it', () => {
  const panels = [panel(1), panel(2, { inBackground: true, openedBy: 1 }), panel(3, { inBackground: true, openedBy: 1 })];
  const nodes = buildTree(panels, [job(1, 1, [2, 3])]);
  assert.deepStrictEqual(keys(nodes), ['g:jobs', 'j1', 'j1:p2', 'j1:p3']);
});

test('two owners that are each in the other\'s job both keep their cards', () => {
  // This used to empty the whole list: each owner counted as "in a job", so neither card was drawn.
  const panels = [
    panel(2),
    panel(12),
    panel(5, { inBackground: true, openedBy: 2 }),
    panel(7, { inBackground: true, openedBy: 12 }),
  ];
  const nodes = buildTree(panels, [job(1, 2, [5, 12]), job(2, 12, [7, 2])]);
  assert.deepStrictEqual(keys(nodes), ['g:jobs', 'j1', 'j1:p5', 'j1:p12', 'j2', 'j2:p7', 'j2:p2']);
  assert.deepStrictEqual([...listed(nodes)].sort((a, b) => a - b), [2, 5, 7, 12]);
});

test('an owner that another job uses keeps its own job card', () => {
  const panels = [panel(1), panel(2), panel(3, { inBackground: true, openedBy: 2 })];
  const nodes = buildTree(panels, [job(1, 1, [2]), job(2, 2, [3])]);
  assert.deepStrictEqual(keys(nodes), ['g:jobs', 'j1', 'j1:p2', 'j2', 'j2:p3']);
});

test('no terminal with a folder is ever left out', () => {
  const panels = [];
  for (let n = 1; n <= 12; n++) panels.push(panel(n, { inBackground: n > 3, openedBy: n > 3 ? ((n % 3) + 1) : null }));
  const jobs = [job(1, 1, [4, 5, 2]), job(2, 2, [6, 1, 3]), job(3, 3, [7, 2]), job(4, 9, [])];
  const nodes = buildTree(panels, jobs);
  assert.strictEqual(listed(nodes).size, 12);
});

test('a session hangs under the member that asked it', () => {
  const panels = [panel(1), panel(2, { inBackground: true }), panel(3, { inBackground: true })];
  const j = job(1, 1, [2, 3]);
  j.parents.set(3, 2);
  const nodes = buildTree(panels, [j]);
  const three = nodes.find((n) => n.key === 'j1:p3');
  assert.strictEqual(three.parent, 'j1:p2');
  assert.strictEqual(three.depth, 2);
});

test('a background session hangs under the on-screen terminal that opened it', () => {
  const nodes = buildTree([panel(1), panel(2, { inBackground: true, openedBy: 1 })], []);
  assert.deepStrictEqual(keys(nodes), ['g:screen', 'p1', 'p2']);
  assert.strictEqual(nodes[2].parent, 'p1');
});

test('subagents are listed under their terminal, and the line is lit while a question is open', () => {
  const panels = [panel(1), panel(2, { inBackground: true, openedBy: 1, agents: [{ id: 'x', description: 'Look' }], ask: { from: 1, open: true } })];
  const nodes = buildTree(panels, [job(1, 1, [2])]);
  assert.deepStrictEqual(keys(nodes), ['g:jobs', 'j1', 'j1:p2', 'j1:a2:x']);
  assert.strictEqual(nodes[2].lit, true);
});

test('a terminal with no folder yet is not listed', () => {
  assert.deepStrictEqual(buildTree([{ number: 1, cwd: null }], []), []);
});
