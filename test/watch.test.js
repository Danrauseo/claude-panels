// Checks the rule for when a check finds something, and the command runner. Run with: npm test
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { cleanCheck, describeCheck, everyWords, outputLines, readRun, foundText, runCommand } = require('../lib/watch');
const { createTaskStore } = require('../lib/tasks');

const place = { harness: 'manage', folder: '/tmp' };
const ok = (stdout) => ({ code: 0, stdout, stderr: '' });

function setup() {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'checks-')), 'tasks.json');
  const clock = { t: new Date(2026, 11, 14, 10).getTime() };
  const store = createTaskStore({ file, now: () => clock.t });
  const add = (check) => store.add(store.draft({ title: 'Checks on PR 12', prompt: 'Fix the failing check', check: { command: 'gh pr checks 12', every: 10, ...check } }, place));
  return { file, clock, store, add };
}

test('a check needs a command and a whole number of minutes from 1 to a day', () => {
  assert.throws(() => cleanCheck({ every: 5 }), /command/);
  assert.throws(() => cleanCheck({ command: 'ls', every: 0 }), /1 to 1440/);
  assert.throws(() => cleanCheck({ command: 'ls', every: 2.5 }), /whole number/);
  assert.deepEqual(cleanCheck({ command: ' ls ', every: 5, start: 'yes' }), { command: 'ls', every: 5, looksFor: '', tell: false, start: false, once: false });
  // What it looks for is kept as words that finish "looks for ...".
  assert.equal(cleanCheck({ command: 'ls', every: 5, looksFor: ' Looks for a failed  check on pull request 12. ', tell: true }).looksFor, 'a failed check on pull request 12');
  assert.equal(cleanCheck({ command: 'ls', every: 5, tell: true }).tell, true);
  assert.equal(everyWords(1440), 'day');
  assert.equal(describeCheck({ every: 1 }), 'Checks every minute');
  assert.equal(describeCheck({ every: 120, once: true }), 'Checks every 2 hours, and stops when it finds something');
});

test('output is read as plain lines, each once, with colour codes and blank lines removed', () => {
  assert.deepEqual(outputLines('\x1b[31mlint failed\x1b[0m\n\n  \nlint failed\r\nbuild failed  \n'), ['lint failed', 'build failed']);
  assert.equal(outputLines('x'.repeat(900))[0].length, 300);
});

test('only a line that the run before did not print counts as new', () => {
  const first = readRun(ok('lint\nbuild\n'));
  assert.deepEqual(first.fresh, ['lint', 'build']);
  assert.deepEqual(readRun(ok('build\nlint\n'), first.marks).fresh, [], 'the same lines in another order are not new');
  assert.deepEqual(readRun(ok('build\n'), first.marks).fresh, [], 'a line that went away is not new');
  assert.deepEqual(readRun(ok('build\ndeploy\n'), first.marks).fresh, ['deploy']);
  assert.deepEqual(readRun(ok(''), first.marks), { marks: [], fresh: [] });
});

test('an error code with no output and a reason is a failure, and one with no reason is not', () => {
  assert.deepEqual(readRun({ code: 1, stdout: '', stderr: '' }), { marks: [], fresh: [] }, 'grep that found nothing');
  assert.equal(readRun({ code: 127, stdout: '', stderr: 'zsh: command not found: gh\n' }).error, 'zsh: command not found: gh');
  assert.deepEqual(readRun({ code: 1, stdout: 'lint fail\n', stderr: 'some checks failed' }).fresh, ['lint fail']);
  assert.match(readRun({ timedOut: true, stdout: '' }).error, /30 seconds/);
});

test('the text passed on is capped, and says how many lines were left out', () => {
  const lines = Array.from({ length: 45 }, (_, i) => `line ${i}`);
  const text = foundText(lines).split('\n');
  assert.equal(text.length, 31);
  assert.equal(text[30], 'and 15 more lines');
  assert.ok(foundText(Array.from({ length: 20 }, (_, i) => `${i}`.padEnd(300, 'x'))).length <= 2100);
});

test('the runner returns what the command printed, without what the shell printed first', async () => {
  // The shell here prints a line of its own before the command runs, as a start-up file can.
  const run = await runCommand({ shell: '/bin/sh', shellArgs: ['-c'], command: 'echo found; echo why >&2; exit 3', cwd: os.tmpdir() });
  assert.equal(run.code, 3);
  assert.deepEqual(outputLines(run.stdout), ['found']);
  assert.match(run.stderr, /why/);
  const noisy = await runCommand({ shell: '/bin/sh', shellArgs: ['-c', 'echo from a start-up file; exec /bin/sh -c "$0"'], command: 'echo real', cwd: os.tmpdir() });
  assert.deepEqual(outputLines(noisy.stdout), ['real']);
});

test('the runner stops a command that takes too long, and reports a missing shell', async () => {
  const slow = await runCommand({ shell: '/bin/sh', shellArgs: ['-c'], command: 'sleep 5', cwd: os.tmpdir(), timeoutMs: 200 });
  assert.equal(slow.timedOut, true);
  const none = await runCommand({ shell: '/no/such/shell', command: 'true', cwd: os.tmpdir() });
  assert.ok(none.error);
});

test('a check is due when saved, tells the user once, and waits while its card is unanswered', () => {
  const { clock, store, add, file } = setup();
  const t = add();
  assert.equal(t.scheduleText, 'Checks every 10 minutes');
  assert.equal(store.check().length, 0, 'the clock does not make a check due');
  assert.equal(store.dueChecks().length, 1);
  assert.equal(store.checked(t.id, ok('')), null, 'nothing printed, nothing to tell');
  assert.equal(store.dueChecks().length, 0);
  clock.t += 10 * 60000;
  assert.equal(store.dueChecks().length, 1);
  const found = store.checked(t.id, ok('lint FAILURE\n'));
  assert.equal(found.pending.found, 'lint FAILURE');
  assert.equal(found.pending.count, 1);
  assert.equal(found.known, undefined, 'the marks are not sent to the window');
  clock.t += 60 * 60000;
  assert.equal(store.dueChecks().length, 0, 'it waits for the answer');
  // The file keeps the card and the marks, so a restart neither loses the card nor finds the same line again.
  const again = createTaskStore({ file, now: () => clock.t });
  assert.equal(again.pending().length, 1);
  again.resolve(t.id, 'skip');
  clock.t += 10 * 60000;
  assert.equal(again.checked(t.id, ok('lint FAILURE\n')), null);
  assert.equal(again.list()[0].lastCheck.found, 0);
});

test('a check that stops at the first find finishes when its card is answered', () => {
  const { store, add } = setup();
  const t = add({ once: true });
  store.checked(t.id, ok('finished\n'));
  const done = store.resolve(t.id, 'accept');
  assert.equal(done.status, 'finished');
  assert.equal(done.nextRun, null);
  assert.equal(store.dueChecks().length, 0);
  assert.throws(() => store.resolve(t.id, 'accept'), /already been answered/);
});

test('three failed runs in a row tell the user, and a good run in between starts the count again', () => {
  const { clock, store, add } = setup();
  const t = add();
  const bad = { code: 1, stdout: '', stderr: 'gh: not logged in\n' };
  const step = (run) => {
    clock.t += 10 * 60000;
    return store.checked(t.id, run);
  };
  assert.equal(step(bad), null);
  assert.equal(step(bad), null);
  assert.equal(step(ok('')), null);
  assert.equal(step(bad), null);
  assert.equal(step(bad), null);
  const told = step(bad);
  assert.equal(told.pending.failing, 'gh: not logged in');
  assert.equal(told.runs, 'bb.bbb', 'each run leaves a mark for the row of dots');
  // Try again clears the card and the count, and the check carries on.
  const after = store.resolve(t.id, 'skip');
  assert.equal(after.status, 'active');
  assert.equal(after.fails, 0);
  assert.equal(after.lastRun, null);
});

test('a failed run does not forget the lines from the last good run', () => {
  const { clock, store, add } = setup();
  const t = add();
  store.checked(t.id, ok('lint FAILURE\n'));
  store.resolve(t.id, 'skip');
  clock.t += 10 * 60000;
  store.checked(t.id, { code: 1, stdout: '', stderr: 'network down' });
  clock.t += 10 * 60000;
  assert.equal(store.checked(t.id, ok('lint FAILURE\n')), null);
});

test('a new timer or command runs a check again straight away, and a new command starts with nothing known', () => {
  const { clock, store, add } = setup();
  const t = add();
  store.checked(t.id, ok('a\n'));
  store.resolve(t.id, 'skip');
  // Changing only what happens at a find leaves the timer alone.
  const same = store.update(t.id, { title: 'Renamed', prompt: 'p', check: { command: 'gh pr checks 12', every: 10, tell: true, start: true } }, place);
  assert.equal(same.check.tell, true);
  assert.equal(store.dueChecks().length, 0);
  store.update(t.id, { title: 'Renamed', prompt: 'p', check: { command: 'gh pr checks 12', every: 30, start: true } }, place);
  assert.equal(store.dueChecks().length, 1);
  assert.equal(store.checked(t.id, ok('a\n')), null, 'the same command keeps what it knew');
  store.update(t.id, { title: 'Renamed', prompt: 'p', check: { command: 'gh pr checks 13', every: 30 } }, place);
  clock.t += 1000;
  assert.equal(store.checked(t.id, ok('a\n')).pending.found, 'a');
  assert.throws(() => store.update(t.id, { title: 'x', prompt: 'p', check: { command: '', every: 5 } }, place), /command/);
});

test('the marks for the dots keep the last twelve runs', () => {
  const { clock, store, add } = setup();
  const t = add();
  for (let i = 0; i < 15; i++) {
    clock.t += 10 * 60000;
    store.checked(t.id, ok(''));
  }
  clock.t += 10 * 60000;
  assert.equal(store.checked(t.id, ok('x\n')).runs, '...........h');
});

test('scheduled tasks still work beside checks', () => {
  const { clock, store, add } = setup();
  add();
  const daily = store.add(store.draft({ title: 'Daily', prompt: 'p', schedule: { repeat: 'daily', time: '11:00' } }, place));
  clock.t += 2 * 3600000;
  const due = store.check();
  assert.equal(due.length, 1);
  assert.equal(due[0].id, daily.id);
  assert.equal(store.resolve(daily.id, 'snooze', 60).snoozedUntil > clock.t, true);
});
