// Scheduled tasks: saved in one file, checked against the clock, and answered from the reminder card.
// A scheduled task can only open a terminal in a harness and give it a prompt, and only after the user
// accepts its reminder. Nothing here runs Claude.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { cleanSchedule, nextRun, runsBetween, describeSchedule, describeTime } = require('./schedule');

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
  const view = (t) => ({
    ...t,
    scheduleText: describeSchedule(t.schedule),
    nextRunText: t.nextRun ? describeTime(t.nextRun, { now: new Date(now()) }) : null,
    snoozedText: t.snoozedUntil ? describeTime(t.snoozedUntil, { now: new Date(now()) }) : null,
    createdText: describeTime(t.createdAt, { withTime: false, now: new Date(now()) }),
  });

  // Checks the details of a new or edited task. `place` is the harness name and folder, already checked by the app.
  // An edit that keeps a one-off task's date may keep a date that has passed.
  function cleanDetails(d, place, keep = null) {
    const same = keep && JSON.stringify(cleanSchedule(d.schedule, new Date(0))) === JSON.stringify(keep);
    return {
      title: cleanText(d.title, 'a short name', 120),
      prompt: cleanText(d.prompt, 'a prompt', MAX_PROMPT),
      harness: place.harness || null,
      folder: place.folder,
      schedule: cleanSchedule(d.schedule, new Date(same ? 0 : now())),
    };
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
        nextRun: nextRun(clean.schedule, now()),
        snoozedUntil: null,
        pending: null,
        status: 'active',
        finished: null,
        lastRun: null,
      });
    },

    add(draft) {
      const { scheduleText, nextRunText, snoozedText, createdText, ...task } = draft;
      tasks.push(task);
      save();
      return view(task);
    },

    // Edits a task from the Scheduled tasks window. A new schedule starts again from now, and a finished
    // task whose new schedule has a future run becomes active again.
    update(id, details, place) {
      const t = find(id);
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
        if (t.nextRun && t.nextRun <= t0) {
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

    pending() {
      return tasks.filter((t) => t.status === 'active' && t.pending).sort((a, b) => a.pending.since - b.pending.since).map(view);
    },

    // The answer to a reminder: 'accept', 'skip', or 'snooze' with minutes or 'tomorrow'.
    resolve(id, action, snooze) {
      const t = find(id);
      if (!t.pending) throw new Error('This reminder has already been answered.');
      const t0 = now();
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
