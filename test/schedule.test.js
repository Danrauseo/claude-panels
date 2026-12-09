// Checks the schedule logic. Run with: node --test test/
const test = require('node:test');
const assert = require('node:assert');
const { cleanSchedule, nextRun, runsBetween, describeSchedule } = require('../lib/schedule');

const at = (y, mo, d, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi).getTime();
const NOW = new Date(2026, 11, 9, 10, 0); // Wednesday 9 December 2026, 10:00

test('once runs at its date and then never again', () => {
  const s = cleanSchedule({ repeat: 'once', date: '2026-12-14', time: '9:00' }, NOW);
  assert.equal(s.time, '09:00');
  assert.equal(nextRun(s, NOW), at(2026, 12, 14, 9));
  assert.equal(nextRun(s, at(2026, 12, 14, 9)), null);
});

test('once in the past or on a date that does not exist is refused', () => {
  assert.throws(() => cleanSchedule({ repeat: 'once', date: '2026-12-01', time: '09:00' }, NOW), /already passed/);
  assert.throws(() => cleanSchedule({ repeat: 'once', date: '2027-02-30', time: '09:00' }, NOW), /not a real date/);
});

test('daily runs later today if the time has not passed, otherwise tomorrow', () => {
  const s = cleanSchedule({ repeat: 'daily', time: '17:30' });
  assert.equal(nextRun(s, NOW), at(2026, 12, 9, 17, 30));
  assert.equal(nextRun(s, at(2026, 12, 9, 17, 30)), at(2026, 12, 10, 17, 30));
});

test('weekdays skips the weekend', () => {
  const s = cleanSchedule({ repeat: 'weekdays', time: '09:00' });
  assert.equal(nextRun(s, at(2026, 12, 11, 10)), at(2026, 12, 14, 9)); // Friday 10am -> Monday 9am
});

test('weekly runs on the chosen days, and accepts short day names', () => {
  const s = cleanSchedule({ repeat: 'weekly', days: ['thu', 'Monday'], time: '09:00' });
  assert.deepEqual(s.days, ['monday', 'thursday']);
  assert.equal(nextRun(s, NOW), at(2026, 12, 10, 9));
  assert.equal(nextRun(s, at(2026, 12, 10, 9)), at(2026, 12, 14, 9));
  assert.equal(describeSchedule(s), 'Every Monday and Thursday at 9am');
});

test('monthly on the 31st uses the last day of a shorter month', () => {
  const s = cleanSchedule({ repeat: 'monthly', day: 31, time: '08:15' });
  assert.equal(nextRun(s, at(2027, 2, 1)), at(2027, 2, 28, 8, 15));
  assert.equal(describeSchedule(s), 'On the 31st of every month at 8:15am');
});

test('bad schedules are refused in plain words', () => {
  assert.throws(() => cleanSchedule({ repeat: 'hourly', time: '09:00' }), /repeat/);
  assert.throws(() => cleanSchedule({ repeat: 'daily', time: '25:00' }), /24-hour/);
  assert.throws(() => cleanSchedule({ repeat: 'weekly', time: '09:00', days: [] }), /days/);
  assert.throws(() => cleanSchedule({ repeat: 'monthly', time: '09:00', day: 0 }), /day of the month/);
});

test('runsBetween counts the runs that were missed', () => {
  const s = cleanSchedule({ repeat: 'weekly', days: ['monday'], time: '09:00' });
  assert.equal(runsBetween(s, at(2026, 11, 23, 9), at(2026, 12, 9, 10)), 3); // 23 and 30 November, 7 December
  assert.equal(runsBetween(s, at(2026, 12, 14, 9), at(2026, 12, 9, 10)), 0);
});
