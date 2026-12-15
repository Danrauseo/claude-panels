// Scheduled tasks: saved in one file, checked against the clock, and answered from the reminder card.
// A scheduled task can only open a terminal in a harness and give it a prompt, and only after the user
// accepts its reminder. Nothing here runs Claude.
//
// A task with `check` is a check instead: the app runs its command on a timer, and it becomes due when the
// command prints something new. It has no `schedule`. See lib/watch.js.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { cleanSchedule, nextRun, runsBetween, describeSchedule, describeTime } = require('./schedule');
const { cleanCheck, describeCheck, readRun, foundText, FAILS_BEFORE_TELLING, KEEP_RUNS } = require('./watch');

const KEEP_FINISHED_MS = 30 * 24 * 60 * 60 * 1000; // a finished one-off task stays in the list for 30 days
const MAX_PROMPT = 6000;
const SNOOZE_MINUTES = [15, 60, 180];

function cleanText(value, name, max) {
  const text = String(value || '').trim();
  if (!text) throw new Error(`Give the scheduled task ${name}.`);
  if (text.length > max) throw new Error(`The ${name} is too long. Keep it under ${max.toLocaleString('en-GB')} characters.`);
  return text;
}

function createTaskStore({ file, now = () => Date.now() }) {
  let tasks = [];
  try {
    tasks = JSON.parse(fs.readFileSync(file, 'utf8')).tasks || [];
  } catch {
    tasks = [];
  }

  const save = () => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify({ tasks }, null, 2));
    fs.renameSync(tmp, file);
  };

  const find = (id) => {
    const t = tasks.find((x) => x.id === id);
    if (!t) throw new Error('That scheduled task no longer exists.');
    return t;
  };

  // A copy for the window and for Claude, with the schedule and times in words.
  // The marks of the last run's lines stay in the store.
  const view = ({ known, ...t }) => ({
    ...t,
    scheduleText: t.check ? describeCheck(t.check) : describeSchedule(t.schedule),
    lastCheckText: t.lastCheck ? describeTime(t.lastCheck.at, { now: new Date(now()) }) : null,
    nextRunText: t.nextRun ? describeTime(t.nextRun, { now: new Date(now()) }) : null,
    snoozedText: t.snoozedUntil ? describeTime(t.snoozedUntil, { now: new Date(now()) }) : null,
    createdText: describeTime(t.createdAt, { withTime: false, now: new Date(now()) }),
  });

  // Checks the details of a new or edited task. `place` is the harness name and folder, already checked by the app.
  // An edit that keeps a one-off task's date may keep a date that has passed.
  function cleanDetails(d, place, keep = null) {
    const details = {
      title: cleanText(d.title, 'a short name', 120),
      prompt: cleanText(d.prompt, 'a prompt', MAX_PROMPT),
      harness: place.harness || null,
      folder: place.folder,
    };
    if (d.check) return { ...details, check: cleanCheck(d.check) };
    const same = keep && JSON.stringify(cleanSchedule(d.schedule, new Date(0))) === JSON.stringify(keep);
    return { ...details, schedule: cleanSchedule(d.schedule, new Date(same ? 0 : now())) };
  }

  return {
    list() {
      const t0 = now();
      const before = tasks.length;
      tasks = tasks.filter((t) => t.status !== 'finished' || t0 - (t.finished?.at || 0) < KEEP_FINISHED_MS);
      if (tasks.length !== before) save();
      return tasks.map(view);
    },

    // Builds a task without saving it, so the user can look at it first.
    draft(details, place, createdBy) {
      const clean = cleanDetails(details, place);
      return view({
        id: crypto.randomUUID(),
        ...clean,
        createdBy: createdBy || null,
        createdAt: now(),
        // A check runs for the first time as soon as it is saved.
        nextRun: clean.check ? now() : nextRun(clean.schedule, now()),
        snoozedUntil: null,
        pending: null,
        status: 'active',
        finished: null,
        lastRun: null,
      });
    },

    add(draft) {
      const { scheduleText, nextRunText, snoozedText, createdText, lastCheckText, ...task } = draft;
      tasks.push(task);
      save();
      return view(task);
    },

    // Edits a task from the Scheduled tasks window. A new schedule starts again from now, and a finished
    // task whose new schedule has a future run becomes active again.
    update(id, details, place) {
      const t = find(id);
      if (t.check) {
        // A new command has no last run to compare with. A check whose command or timer changed, or that
        // had finished or was failing, runs again straight away. Other edits leave its timer alone.
        const clean = cleanDetails({ ...details, check: details.check || t.check }, place);
        const newCommand = clean.check.command !== t.check.command;
        const again = newCommand || clean.check.every !== t.check.every || t.status === 'finished' || Boolean(t.pending?.failing);
        if (newCommand) t.known = [];
        Object.assign(t, clean);
        if (again) {
          Object.assign(t, { nextRun: now(), fails: 0, status: 'active', finished: null });
          if (t.pending?.failing) t.pending = null;
        }
        save();
        return view(t);
      }
      const clean = cleanDetails(details, place, t.schedule);
      const scheduleChanged = JSON.stringify(clean.schedule) !== JSON.stringify(t.schedule);
      Object.assign(t, clean);
      if (scheduleChanged || t.status === 'finished') {
        t.nextRun = nextRun(t.schedule, now());
        t.snoozedUntil = null;
        if (t.nextRun) {
          t.status = 'active';
          t.finished = null;
        }
      }
      save();
      return view(t);
    },

    remove(id) {
      find(id);
      tasks = tasks.filter((t) => t.id !== id);
      save();
    },

    // Marks the tasks that are due. Returns the ones that became due just now, so the app can tell the user.
    // A repeating task that was due several times while the app was closed gets one reminder that says how
    // many runs were missed.
    check() {
      const t0 = now();
      const fresh = [];
      for (const t of tasks) {
        if (t.status !== 'active') continue;
        let becameDue = false;
        if (t.snoozedUntil && t.snoozedUntil <= t0) {
          if (!t.pending) {
            t.pending = { since: t.snoozedUntil, missed: 1 };
            becameDue = true;
          }
          t.snoozedUntil = null;
        }
        if (!t.check && t.nextRun && t.nextRun <= t0) {
          const missed = runsBetween(t.schedule, t.nextRun, t0);
          if (t.pending) t.pending.missed += missed;
          else {
            t.pending = { since: t.nextRun, missed };
            becameDue = true;
          }
          t.nextRun = nextRun(t.schedule, t0);
          t.snoozedUntil = null; // the new reminder takes the place of a snoozed one
        }
        if (becameDue) fresh.push(t);
      }
      if (fresh.length) save();
      return fresh.map(view);
    },

    // The checks whose command should run now. A check waits while its card is unanswered.
    dueChecks() {
      const t0 = now();
      return tasks.filter((t) => t.check && t.status === 'active' && !t.pending && (t.nextRun || 0) <= t0).map(view);
    },

    // Records one run of a check's command. Returns the task if the user should now be told, because the
    // command printed something new or has failed several times in a row. Otherwise returns null.
    checked(id, run) {
      const t = tasks.find((x) => x.id === id);
      if (!t || !t.check || t.status !== 'active' || t.pending) return null;
      const t0 = now();
      const read = readRun(run, t.known || []);
      t.nextRun = t0 + t.check.every * 60000;
      // One letter for each of the last runs, for the row of dots: nothing new, a find or a failure.
      t.runs = ((t.runs || '') + (read.error ? 'b' : read.fresh.length ? 'h' : '.')).slice(-KEEP_RUNS);
      if (read.error) {
        t.fails = (t.fails || 0) + 1;
        t.lastCheck = { at: t0, error: read.error };
        if (t.fails >= FAILS_BEFORE_TELLING) t.pending = { since: t0, missed: 1, failing: read.error };
      } else {
        t.fails = 0;
        t.known = read.marks;
        t.lastCheck = { at: t0, found: read.fresh.length };
        if (read.fresh.length) t.pending = { since: t0, missed: 1, found: foundText(read.fresh), count: read.fresh.length };
      }
      save();
      return t.pending ? view(t) : null;
    },

    pending() {
      return tasks.filter((t) => t.status === 'active' && t.pending).sort((a, b) => a.pending.since - b.pending.since).map(view);
    },

    // The answer to a reminder: 'accept', 'skip', or 'snooze' with minutes or 'tomorrow'.
    resolve(id, action, snooze) {
      const t = find(id);
      if (!t.pending) throw new Error('This reminder has already been answered.');
      const t0 = now();
      if (t.check) {
        if (action !== 'accept' && action !== 'skip') throw new Error('Unknown answer.');
        const how = action === 'accept' ? 'accepted' : 'skipped';
        const failing = Boolean(t.pending.failing);
        t.pending = null;
        t.fails = 0;
        t.nextRun = t0 + t.check.every * 60000;
        if (!failing) {
          t.lastRun = { how, at: t0 };
          // A check that stops at its first find has nothing left to do.
          if (t.check.once) {
            t.status = 'finished';
            t.finished = { how, at: t0 };
            t.nextRun = null;
          }
        }
        save();
        return view(t);
      }
      if (action === 'snooze') {
        let until;
        if (snooze === 'tomorrow') {
          const d = new Date(t0);
          until = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 9, 0).getTime();
        } else {
          const minutes = Number(snooze);
          if (!SNOOZE_MINUTES.includes(minutes)) throw new Error('Choose a snooze time from the menu.');
          until = t0 + minutes * 60000;
        }
        t.pending = null;
        t.snoozedUntil = until;
      } else if (action === 'accept' || action === 'skip') {
        const how = action === 'accept' ? 'accepted' : 'skipped';
        t.pending = null;
        t.snoozedUntil = null;
        t.lastRun = { how, at: t0 };
        // A one-off task has nothing left to run, so it is finished.
        if (!t.nextRun) {
          t.status = 'finished';
          t.finished = { how, at: t0 };
        }
      } else {
        throw new Error('Unknown answer.');
      }
      save();
      return view(t);
    },
  };
}

module.exports = { createTaskStore, SNOOZE_MINUTES };
