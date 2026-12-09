// Checks saving, reminders, snooze and skip for scheduled tasks. Run with: npm test
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createTaskStore } = require('../lib/tasks');

const at = (y, mo, d, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi).getTime();
const place = { harness: 'manage', folder: '/tmp' };

function setup(start) {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tasks-')), 'tasks.json');
  const clock = { t: start };
  const store = createTaskStore({ file, now: () => clock.t });
  return { file, clock, store };
}

test('a weekly task becomes due once, and a missed run is counted on the same reminder', () => {
  const { clock, store, file } = setup(at(2026, 12, 9, 10)); // Wednesday
  const d = store.draft({ title: 'Weekly review', prompt: 'Do the review', schedule: { repeat: 'weekly', days: ['monday'], time: '09:00' } }, place, { name: '1-manage' });
  store.add(d);
  assert.equal(store.check().length, 0);
  clock.t = at(2026, 12, 21, 12); // two Mondays later, while the app was closed
  const due = store.check();
  assert.equal(due.length, 1);
  assert.equal(due[0].pending.missed, 2);
  assert.equal(due[0].nextRun, at(2026, 12, 28, 9));
  assert.equal(store.check().length, 0, 'the same reminder is not announced twice');
  // The file keeps it, so a restart shows it again.
  const again = createTaskStore({ file, now: () => clock.t });
  assert.equal(again.pending().length, 1);
});

test('skip on a repeating task keeps it active; accept on a one-off finishes it', () => {
  const { clock, store } = setup(at(2026, 12, 9, 10));
  const weekly = store.add(store.draft({ title: 'W', prompt: 'p', schedule: { repeat: 'daily', time: '11:00' } }, place));
  const once = store.add(store.draft({ title: 'O', prompt: 'p', schedule: { repeat: 'once', date: '2026-12-09', time: '11:00' } }, place));
  clock.t = at(2026, 12, 9, 11, 1);
  assert.equal(store.check().length, 2);
  assert.equal(store.resolve(weekly.id, 'skip').status, 'active');
  const done = store.resolve(once.id, 'accept');
  assert.equal(done.status, 'finished');
  assert.equal(done.finished.how, 'accepted');
  assert.throws(() => store.resolve(once.id, 'accept'), /already been answered/);
});

test('snooze brings the reminder back at the chosen time, and tomorrow means 9am', () => {
  const { clock, store } = setup(at(2026, 12, 9, 10));
  const t = store.add(store.draft({ title: 'O', prompt: 'p', schedule: { repeat: 'once', date: '2026-12-09', time: '11:00' } }, place));
  clock.t = at(2026, 12, 9, 11);
  store.check();
  store.resolve(t.id, 'snooze', 60);
  clock.t = at(2026, 12, 9, 11, 59);
  assert.equal(store.check().length, 0);
  clock.t = at(2026, 12, 9, 12);
  assert.equal(store.check().length, 1);
  assert.equal(store.resolve(t.id, 'snooze', 'tomorrow').snoozedUntil, at(2026, 12, 10, 9));
  assert.throws(() => store.check() && store.resolve(t.id, 'snooze', 7), /already been answered|snooze time/);
});

test('editing a finished task with a new date makes it active again; delete removes it', () => {
  const { clock, store } = setup(at(2026, 12, 9, 10));
  const t = store.add(store.draft({ title: 'O', prompt: 'p', schedule: { repeat: 'once', date: '2026-12-09', time: '11:00' } }, place));
  clock.t = at(2026, 12, 9, 12);
  store.check();
  store.resolve(t.id, 'skip');
  const edited = store.update(t.id, { title: 'O2', prompt: 'p2', schedule: { repeat: 'once', date: '2026-12-10', time: '09:00' } }, place);
  assert.equal(edited.status, 'active');
  assert.equal(edited.nextRun, at(2026, 12, 10, 9));
  store.remove(t.id);
  assert.equal(store.list().length, 0);
});

test('renaming a one-off task after its date has passed is allowed', () => {
  const { clock, store } = setup(at(2026, 12, 9, 10));
  const t = store.add(store.draft({ title: 'O', prompt: 'p', schedule: { repeat: 'once', date: '2026-12-09', time: '11:00' } }, place));
  clock.t = at(2026, 12, 9, 12);
  store.check();
  assert.equal(store.update(t.id, { title: 'Renamed', prompt: 'p', schedule: t.schedule }, place).title, 'Renamed');
  assert.equal(store.pending().length, 1, 'the reminder is still waiting');
});
