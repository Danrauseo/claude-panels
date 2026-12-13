// What one Claude session did to one file, read from the session's own saved record. Claude Code saves
// the file's text before every edit it makes, and what it wrote, so the app can show a document as it was
// before a terminal touched it and as that terminal left it. Nothing here asks Claude for anything.
// The scan takes the saved session one line at a time, so a long session never has to be held in memory.

// A message the user typed, as opposed to a tool's result or a note Claude Code wrote itself.
function typedByUser(entry) {
  if (entry.type !== 'user' || entry.isMeta || entry.toolUseResult !== undefined) return false;
  const content = entry.message?.content;
  const typed = (text) => Boolean(text) && !text.startsWith('<') && !text.startsWith('[Request interrupted');
  if (typeof content === 'string') return typed(content);
  return Array.isArray(content) && !content.some((c) => c.type === 'tool_result') && content.some((c) => c.type === 'text' && typed(c.text));
}

// file: the full path. lastTurn: only what changed since the user's last message. since: only what
// changed at or after this time, in milliseconds.
function scanChanges({ file, lastTurn = false, since = 0 }) {
  // The path as it appears inside a line of JSON, for a quick first look at each line.
  const needle = JSON.stringify(file).slice(1, -1);
  let found = { edits: 0, before: '', after: null, created: false };
  const fresh = () => ({ edits: 0, before: '', after: null, created: false });

  function line(text) {
    const change = text.includes('"toolUseResult"') && text.includes(needle);
    const user = lastTurn && !change && text.includes('"type":"user"') && !text.includes('"toolUseResult"');
    if (!change && !user) return;
    let entry;
    try {
      entry = JSON.parse(text);
    } catch {
      return;
    }
    if (user) {
      // A new message from the user starts a new turn, so what came before no longer counts.
      if (typedByUser(entry)) found = fresh();
      return;
    }
    const t = entry.toolUseResult;
    if (!t || typeof t !== 'object' || t.filePath !== file) return;
    if (since && entry.timestamp && Date.parse(entry.timestamp) < since) return;
    const was = typeof t.originalFile === 'string' ? t.originalFile : t.type === 'create' ? '' : null;
    let now = null;
    if (typeof t.content === 'string') now = t.content;
    else if (was !== null && typeof t.oldString === 'string' && typeof t.newString === 'string') {
      now = t.replaceAll ? was.split(t.oldString).join(t.newString) : was.replace(t.oldString, () => t.newString);
    } else return; // not a change to the file's text that this can follow
    if (!found.edits) {
      found.before = was ?? '';
      found.created = t.type === 'create' && typeof t.originalFile !== 'string';
    }
    found.after = now;
    found.edits++;
  }

  // { before, after, created, edits }, or null when the session did not change the file in that time.
  const done = () => (found.edits ? { ...found } : null);
  return { line, done };
}

module.exports = { scanChanges, typedByUser };
