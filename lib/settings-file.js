// Reads and writes the app's settings file, and says which of the app's own files someone has edited.
const fs = require('fs');
const path = require('path');

// The saved settings, or null when there are none. A file that cannot be read is copied beside the
// settings under another name first, because the next save would otherwise replace it with defaults.
function readSaved(file) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
  try {
    const saved = JSON.parse(text);
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) return saved;
  } catch {}
  try {
    fs.writeFileSync(file.replace(/\.json$/, '') + '.unreadable.json', text);
  } catch {}
  return null;
}

// Writes the whole file under another name and then swaps it in, so stopping half way cannot leave
// half a file.
function writeSaved(file, settings) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(settings, null, 2));
  fs.renameSync(tmp, file);
}

// Saves what this copy of the app changed since it last read or wrote the file, on top of what the file
// holds now, and returns the result. Two copies of the app can be open at once, and each keeps all the
// settings in memory. Writing the whole of that memory would put one copy's older values back over
// what the other copy had just saved. `synced` is the settings as this copy last read or wrote them, and
// `fill` adds the defaults to what was read.
function saveChanged(file, settings, synced, fill = (saved) => saved) {
  const changed = {};
  for (const key of new Set([...Object.keys(settings), ...Object.keys(synced || {})])) {
    if (JSON.stringify(settings[key]) !== JSON.stringify((synced || {})[key])) changed[key] = settings[key];
  }
  const saved = readSaved(file);
  const next = { ...(saved ? fill(saved) : settings), ...changed };
  writeSaved(file, next);
  return next;
}

// The app's own files that someone has edited in the folder it is built from, from the output of
// "git status --porcelain --untracked-files=no". An update puts these edits aside. package-lock.json
// is left out, because npm rewrites it and the update puts it back.
function editedFiles(porcelain) {
  return String(porcelain || '')
    .split('\n')
    .map((line) => line.slice(3).replace(/^.* -> /, '').replace(/^"|"$/g, '').trim())
    .filter((name) => name && name !== 'package-lock.json');
}

module.exports = { readSaved, writeSaved, saveChanged, editedFiles };
