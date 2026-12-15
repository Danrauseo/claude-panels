// Checks: a shell command that the app runs on a timer, with no model call.
//
// A check finds something when the command prints a line that it did not print the time before. Only those
// new lines are shown to the user or given to Claude, and they are capped, so a noisy command cannot fill a
// session with output. The app remembers a short mark for each line of the last run, not the lines themselves.
const crypto = require('crypto');
const { spawn } = require('child_process');

const MIN_EVERY = 1; // minutes
const MAX_EVERY = 1440; // one day
const MAX_COMMAND = 2000;
const MAX_LINE = 300; // characters kept from one line of output
const KEEP_LINES = 500; // lines of one run that are compared with the next run
const SHOW_LINES = 30; // new lines shown on the card and given to Claude
const SHOW_CHARS = 2000;
const FAILS_BEFORE_TELLING = 3; // failed runs in a row before the user is told
const KEEP_RUNS = 12; // runs remembered for the row of dots
const MAX_LOOKS_FOR = 160;
const RUN_TIMEOUT_MS = 30000;
const MAX_OUTPUT = 400000; // characters read from the command before the rest is ignored

// Checks the details of a check and returns a clean copy. Throws an error in plain words if something is wrong.
function cleanCheck(input) {
  const c = input || {};
  const command = String(c.command || '').trim();
  if (!command) throw new Error('Give the check a command to run.');
  if (command.length > MAX_COMMAND) throw new Error(`The command is too long. Keep it under ${MAX_COMMAND.toLocaleString('en-GB')} characters.`);
  const every = Number(c.every);
  if (!Number.isInteger(every) || every < MIN_EVERY || every > MAX_EVERY) {
    throw new Error(`"every_minutes" must be a whole number of minutes from ${MIN_EVERY} to ${MAX_EVERY}, which is one day.`);
  }
  // What it looks for, as words that finish "looks for ...", such as "a failed check on pull request 12".
  const looksFor = String(c.looksFor || '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^looks for\s+/i, '')
    .replace(/\.+$/, '')
    .slice(0, MAX_LOOKS_FOR);
  // tell: a find goes back to the terminal that set the check up. Otherwise it goes to a new terminal.
  // start: the find is passed on without asking the user first. once: the check ends at its first find.
  return { command, every, looksFor, tell: c.tell === true, start: c.start === true, once: c.once === true };
}

// The gap between runs in words, such as "10 minutes" or "hour", to follow the word "every".
function everyWords(n) {
  return n === 1 ? 'minute' : n === 60 ? 'hour' : n === 1440 ? 'day' : n % 60 === 0 ? `${n / 60} hours` : `${n} minutes`;
}

// The timer in words, such as "Checks every 10 minutes".
function describeCheck(c) {
  return `Checks every ${everyWords(c.every)}${c.once ? ', and stops when it finds something' : ''}`;
}

// The lines a command printed: colour codes and blank lines removed, long lines cut, each line once.
function outputLines(text) {
  const seen = new Set();
  const lines = [];
  const plain = String(text || '')
    .replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '')
    .replace(/\x1b\][^\x07\x1b]*(\x07|\x1b\\)/g, '');
  for (const raw of plain.split(/\r?\n|\r/)) {
    const line = raw.replace(/[\x00-\x08\x0b-\x1f\x7f]/g, '').trimEnd().slice(0, MAX_LINE);
    if (!line.trim() || seen.has(line)) continue;
    seen.add(line);
    lines.push(line);
    if (lines.length >= KEEP_LINES) break;
  }
  return lines;
}

const mark = (line) => crypto.createHash('sha1').update(line).digest('hex').slice(0, 12);

const lastLine = (text) => outputLines(text).pop() || '';

// Reads one run of the command. `known` holds the marks of the lines from the run before.
// Returns { error } when the command could not do its job, or { marks, fresh } with the lines that are new.
function readRun(run, known = []) {
  if (run.error) return { error: String(run.error).slice(0, MAX_LINE) };
  if (run.timedOut) return { error: `The command did not finish within ${RUN_TIMEOUT_MS / 1000} seconds.` };
  const lines = outputLines(run.stdout);
  // A command such as grep ends with an error code when it simply found nothing, so an error code alone
  // is not a failure. It is one when the command also printed nothing and gave a reason.
  if (run.code !== 0 && !lines.length) {
    const why = lastLine(run.stderr);
    if (why) return { error: why };
  }
  const marks = lines.map(mark);
  const before = new Set(known);
  return { marks, fresh: lines.filter((_, i) => !before.has(marks[i])) };
}

// The new lines as one piece of text for the card and for Claude, with a count of the lines left out.
function foundText(fresh) {
  const shown = [];
  let size = 0;
  for (const line of fresh) {
    if (shown.length >= SHOW_LINES || size + line.length > SHOW_CHARS) break;
    shown.push(line);
    size += line.length + 1;
  }
  const left = fresh.length - shown.length;
  if (left > 0) shown.push(`and ${left} more ${left === 1 ? 'line' : 'lines'}`);
  return shown.join('\n');
}

// Runs the command in the folder and resolves with { code, stdout, stderr, timedOut, error }. It never rejects.
// The shell may print lines of its own while it starts, from the user's start-up files, so the command's
// output is everything after a marker line that only this run knows.
function runCommand({ shell, shellArgs = ['-c'], command, cwd, env = process.env, timeoutMs = RUN_TIMEOUT_MS }) {
  return new Promise((resolve) => {
    const marker = `panels-check-${crypto.randomBytes(8).toString('hex')}`;
    let child;
    try {
      child = spawn(shell, [...shellArgs, `printf '%s\\n' "$PANELS_CHECK_MARK"\n${command}`], {
        cwd,
        env: { ...env, PANELS_CHECK_MARK: marker },
        stdio: ['ignore', 'pipe', 'pipe'],
        detached: true, // its own group, so a command that is stopped takes its children with it
      });
    } catch (err) {
      return resolve({ error: err.message });
    }
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let done = false;
    const stop = () => {
      try {
        process.kill(-child.pid, 'SIGKILL');
      } catch {
        child.kill('SIGKILL');
      }
    };
    const timer = setTimeout(() => {
      timedOut = true;
      stop();
    }, timeoutMs);
    const finish = (result) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(result);
    };
    child.stdout.on('data', (d) => {
      if (stdout.length < MAX_OUTPUT) stdout += d;
    });
    child.stderr.on('data', (d) => {
      if (stderr.length < MAX_OUTPUT) stderr += d;
    });
    child.on('error', (err) => finish({ error: err.message }));
    child.on('close', (code) => {
      const at = stdout.lastIndexOf(marker);
      finish({ code, stdout: at < 0 ? '' : stdout.slice(at + marker.length), stderr, timedOut });
    });
  });
}

module.exports = { cleanCheck, describeCheck, everyWords, outputLines, readRun, foundText, runCommand, FAILS_BEFORE_TELLING, KEEP_RUNS, RUN_TIMEOUT_MS };
