// Schedules for scheduled tasks: checking one, working out when it next runs, and describing it in words.
// All times are in the Mac's own time zone.
//
// A schedule is { repeat, time, date, days, day }:
//   repeat: 'once' | 'daily' | 'weekdays' | 'weekly' | 'monthly'
//   time:   '09:00', 24-hour clock
//   date:   '2026-12-14', only for 'once'
//   days:   ['monday', 'thursday'], only for 'weekly'
//   day:    1 to 31, only for 'monthly'. A month without that day uses its last day.

const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const REPEATS = ['once', 'daily', 'weekdays', 'weekly', 'monthly'];

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// Checks a schedule and returns a clean copy. Throws an error in plain words if something is wrong.
function cleanSchedule(input, now = new Date()) {
  const s = input || {};
  const repeat = String(s.repeat || '').toLowerCase().trim();
  if (!REPEATS.includes(repeat)) throw new Error(`"repeat" must be one of: ${REPEATS.join(', ')}.`);
  const time = String(s.time || '').trim();
  const m = time.match(/^(\d{1,2}):(\d{2})$/);
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) throw new Error('"time" must be a 24-hour time such as 09:00 or 17:30.');
  const out = { repeat, time: `${m[1].padStart(2, '0')}:${m[2]}` };

  if (repeat === 'once') {
    const d = String(s.date || '').trim();
    const dm = d.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!dm) throw new Error('A task that runs once needs "date", such as 2026-12-14.');
    const at = new Date(Number(dm[1]), Number(dm[2]) - 1, Number(dm[3]), Number(m[1]), Number(m[2]));
    if (at.getMonth() !== Number(dm[2]) - 1) throw new Error(`${d} is not a real date.`);
    if (at <= now) throw new Error(`${d} at ${out.time} has already passed. Choose a time in the future.`);
    out.date = d;
  } else if (repeat === 'weekly') {
    const days = (Array.isArray(s.days) ? s.days : String(s.days || '').split(','))
      .map((x) => String(x).toLowerCase().trim())
      .filter(Boolean)
      .map((x) => DAY_NAMES.find((n) => n.startsWith(x.slice(0, 3))) || x);
    const bad = days.filter((x) => !DAY_NAMES.includes(x));
    if (!days.length || bad.length) throw new Error('A weekly task needs "days", such as ["monday", "thursday"].');
    out.days = DAY_NAMES.filter((n) => days.includes(n)); // in week order, each once
  } else if (repeat === 'monthly') {
    const day = Number(s.day);
    if (!Number.isInteger(day) || day < 1 || day > 31) throw new Error('A monthly task needs "day", a day of the month from 1 to 31.');
    out.day = day;
  }
  return out;
}

// Whether the schedule runs on this calendar day.
function runsOn(s, d) {
  const wd = d.getDay();
  if (s.repeat === 'daily') return true;
  if (s.repeat === 'weekdays') return wd >= 1 && wd <= 5;
  if (s.repeat === 'weekly') return s.days.includes(DAY_NAMES[wd]);
  if (s.repeat === 'monthly') {
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    return d.getDate() === Math.min(s.day, last);
  }
  return false;
}

// The first time the schedule runs after the given time, in milliseconds, or null if it never runs again.
function nextRun(s, after) {
  const from = after instanceof Date ? after.getTime() : Number(after);
  const [h, min] = s.time.split(':').map(Number);
  if (s.repeat === 'once') {
    const [y, mo, d] = s.date.split('-').map(Number);
    const at = new Date(y, mo - 1, d, h, min).getTime();
    return at > from ? at : null;
  }
  const start = new Date(from);
  // Look at each day from today for up to 400 days, which covers every monthly and weekly schedule.
  for (let i = 0; i < 400; i++) {
    const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i, h, min);
    if (day.getTime() > from && runsOn(s, day)) return day.getTime();
  }
  return null;
}

// How many times the schedule was due from `first` up to and including `now`.
function runsBetween(s, first, now) {
  if (first > now) return 0;
  let count = 1;
  let t = first;
  while (count < 99) {
    t = nextRun(s, t);
    if (t === null || t > now) break;
    count++;
  }
  return count;
}

function clock(time) {
  const [h, m] = time.split(':').map(Number);
  const hour = h % 12 || 12;
  return `${hour}${m ? ':' + String(m).padStart(2, '0') : ''}${h < 12 ? 'am' : 'pm'}`;
}

function ordinal(n) {
  const end = n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th';
  return n + end;
}

function listWords(items) {
  return items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

// The schedule in words, such as "Every Monday and Thursday at 9am".
function describeSchedule(s) {
  const at = `at ${clock(s.time)}`;
  if (s.repeat === 'once') return `Once, on ${describeTime(nextRun(s, 0) || 0, { withTime: false })} ${at}`;
  if (s.repeat === 'daily') return `Every day ${at}`;
  if (s.repeat === 'weekdays') return `Every weekday ${at}`;
  if (s.repeat === 'weekly') return `Every ${listWords(s.days.map(cap))} ${at}`;
  return `On the ${ordinal(s.day)} of every month ${at}`;
}

// A time in words, such as "Monday 14 December at 9am", or "today at 3pm".
function describeTime(ms, { withTime = true, now = new Date() } = {}) {
  if (!ms) return 'never';
  const d = new Date(ms);
  const sameDay = (a, b) => a.toDateString() === b.toDateString();
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  let day;
  if (withTime && sameDay(d, now)) day = 'today';
  else if (withTime && sameDay(d, tomorrow)) day = 'tomorrow';
  else {
    day = `${cap(DAY_NAMES[d.getDay()])} ${d.getDate()} ${d.toLocaleString('en-GB', { month: 'long' })}`;
    if (d.getFullYear() !== now.getFullYear()) day += ` ${d.getFullYear()}`;
  }
  if (!withTime) return day;
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return `${day} at ${clock(time)}`;
}

module.exports = { cleanSchedule, nextRun, runsBetween, describeSchedule, describeTime, DAY_NAMES };
