const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { readSaved, writeSaved, saveChanged, editedFiles } = require('../lib/settings-file');

const folder = () => fs.mkdtempSync(path.join(os.tmpdir(), 'panels-settings-'));

test('what was saved is what is read back, so an update keeps a limit you raised', () => {
  const file = path.join(folder(), 'settings.json');
  writeSaved(file, { maxOpens: 10, maxTerminals: 20, harnesses: [{ name: 'manage', path: '/x' }] });
  assert.deepStrictEqual(readSaved(file), { maxOpens: 10, maxTerminals: 20, harnesses: [{ name: 'manage', path: '/x' }] });
  assert.ok(!fs.existsSync(file + '.tmp'));
});

test('no settings file reads as nothing saved', () => {
  assert.strictEqual(readSaved(path.join(folder(), 'settings.json')), null);
});

test('a settings file that cannot be read is kept under another name', () => {
  const file = path.join(folder(), 'settings.json');
  fs.writeFileSync(file, '{"maxOpens": 10, "harnesses": [');
  assert.strictEqual(readSaved(file), null);
  assert.strictEqual(fs.readFileSync(file.replace(/\.json$/, '.unreadable.json'), 'utf8'), '{"maxOpens": 10, "harnesses": [');
});

test('edited files are listed for the update, without package-lock.json', () => {
  assert.deepStrictEqual(editedFiles(' M main.js\n M package-lock.json\nM  renderer/styles.css\nR  old.js -> lib/new.js\n'), ['main.js', 'renderer/styles.css', 'lib/new.js']);
  assert.deepStrictEqual(editedFiles(''), []);
  assert.deepStrictEqual(editedFiles(' M package-lock.json'), []);
});

test('a second copy of the app does not put its older values back', () => {
  const file = path.join(folder(), 'settings.json');
  const fill = (saved) => ({ maxOpens: 4, theme: 'claude', workspace: [], ...saved });
  writeSaved(file, fill({}));
  // Two copies start and read the same file.
  let first = fill(readSaved(file));
  let firstSynced = structuredClone(first);
  let second = fill(readSaved(file));
  let secondSynced = structuredClone(second);
  // You raise the limit in the first copy.
  first.maxOpens = 10;
  first = saveChanged(file, first, firstSynced, fill);
  firstSynced = structuredClone(first);
  // The second copy, which still holds 4, saves something else.
  second.workspace = [{ cwd: '/x' }];
  second = saveChanged(file, second, secondSynced, fill);
  assert.strictEqual(readSaved(file).maxOpens, 10);
  assert.deepStrictEqual(readSaved(file).workspace, [{ cwd: '/x' }]);
  // It also takes up the newer value, so it works to the limit you set.
  assert.strictEqual(second.maxOpens, 10);
  // The first copy keeps both when it saves again.
  first.theme = 'blue';
  first = saveChanged(file, first, firstSynced, fill);
  assert.deepStrictEqual({ maxOpens: first.maxOpens, theme: first.theme, workspace: first.workspace }, { maxOpens: 10, theme: 'blue', workspace: [{ cwd: '/x' }] });
});

test('a setting that is cleared is cleared in the file', () => {
  const file = path.join(folder(), 'settings.json');
  writeSaved(file, { updateNote: { tag: 'v1' }, maxOpens: 10 });
  const memory = { updateNote: null, maxOpens: 10 };
  saveChanged(file, memory, { updateNote: { tag: 'v1' }, maxOpens: 10 });
  assert.deepStrictEqual(readSaved(file), { updateNote: null, maxOpens: 10 });
});

test('with no file yet, everything in memory is saved', () => {
  const file = path.join(folder(), 'settings.json');
  const next = saveChanged(file, { maxOpens: 4, theme: 'claude' }, { maxOpens: 4, theme: 'claude' });
  assert.deepStrictEqual(readSaved(file), { maxOpens: 4, theme: 'claude' });
  assert.deepStrictEqual(next, { maxOpens: 4, theme: 'claude' });
});
