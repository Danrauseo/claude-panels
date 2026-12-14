// What a session has done, for the map in the sidebar: which tools it used, grouped by what they are
// for (files, tests, GitHub, Slack and so on), which of them it is using right now, and the latest thing
// Claude said. It reads a session file a piece at a time, so each line is only read once.
const path = require('path');

const MAX_COMMANDS = 8;
const MAX_CHANGED = 40; // how many changed files a session's log remembers, newest last

// Names for tool servers whose own names are not plain words.
const SERVER_NAMES = {
  github: 'GitHub',
  gmail: 'Gmail',
  bigquery: 'BigQuery',
  gdrive: 'Google Drive',
  google_drive: 'Google Drive',
  slack: 'Slack',
  linear: 'Linear',
  notion: 'Notion',
  panels: 'Panels',
};

function serverLabel(server) {
  const clean = server.replace(/^claude_ai_/i, '').replace(/^plugin_[^_]+_/, '');
  const known = SERVER_NAMES[clean.toLowerCase()];
  if (known) return known;
  // Connectors added in claude.ai can have a long id instead of a name.
  if (/^[0-9a-f]{8}-[0-9a-f-]{20,}$/i.test(clean)) return 'Connector';
  return clean.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function short(text, max = 110) {
  const line = String(text || '').split('\n')[0].trim();
  return line.length > max ? line.slice(0, max - 1) + '…' : line;
}

// Which group a tool call belongs to, and a short line for the list of commands.
function toolCategory(block) {
  const name = block.name || '';
  const input = block.input || {};
  const file = input.file_path || input.notebook_path || input.path || '';
  const base = file ? path.basename(file) : '';
  if (/^(Read|Glob|Grep|LS)$/.test(name)) {
    const cmd = name === 'Read' ? `read ${base || file}` : name === 'Grep' ? `grep "${short(input.pattern, 40)}"${base ? ' ' + base : ''}` : `find ${short(input.pattern || file, 60)}`;
    return { label: 'Files', kind: 'read', cmd };
  }
  if (/^(Edit|MultiEdit|Write|NotebookEdit)$/.test(name)) {
    return { label: 'Files', kind: 'change', cmd: `${name === 'Write' ? 'write' : 'edit'} ${base || file}`, file };
  }
  if (name === 'Bash') {
    const command = short(input.command);
    if (/\b(npm|yarn|pnpm|bun)\s+(run\s+)?test\b|\b(pytest|jest|vitest|rspec|go test|cargo test|phpunit)\b/.test(command)) {
      return { label: 'Tests', kind: 'run', cmd: command };
    }
    if (/^\s*gh\b|\bgit\s+(push|pull|fetch|clone)\b/.test(command)) return { label: 'GitHub', kind: 'run', cmd: command };
    if (/^\s*git\b/.test(command)) return { label: 'Git', kind: 'run', cmd: command };
    if (/^\s*bq\b/.test(command)) return { label: 'BigQuery', kind: 'run', cmd: command };
    return { label: 'Commands', kind: 'run', cmd: command };
  }
  if (name === 'WebFetch' || name === 'WebSearch') {
    return { label: 'Web', kind: 'run', cmd: short(name === 'WebFetch' ? input.url : `search "${input.query || ''}"`) };
  }
  const mcp = name.match(/^mcp__(.+?)__(.+)$/);
  if (mcp) {
    const detail = input.query || input.title || input.subject || input.channel || input.to || input.session || '';
    return { label: serverLabel(mcp[1]), kind: 'run', cmd: short(`${mcp[2].replace(/_/g, ' ')}${detail ? ` "${short(detail, 60)}"` : ''}`) };
  }
  return null; // subagents, to-do lists and the like are not tools the map shows
}

// The first sentence of what Claude last wrote, without Markdown marks.
function firstSentence(text) {
  const plain = String(text || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[`*_#>]/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  const m = plain.match(/^(.{12,200}?[.!?])(\s|$)/);
  return short(m ? m[1] : plain, 200);
}

function newLog() {
  return { offset: 0, rest: '', groups: new Map(), open: new Map(), changed: new Set(), line: '', error: false };
}

// Reads complete lines of a session file into the log.
function addLines(log, lines) {
  for (const line of lines) {
    if (!/"type":"(user|assistant|system)"/.test(line)) continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    const content = entry.message?.content;
    if (entry.type === 'system') {
      // A finished or stopped turn leaves nothing running.
      if (entry.subtype === 'turn_duration') log.open.clear();
    } else if (entry.type === 'assistant' && Array.isArray(content)) {
      if (entry.isApiErrorMessage) log.error = true;
      for (const c of content) {
        if (c.type === 'text' && c.text && !entry.isApiErrorMessage) {
          const s = firstSentence(c.text);
          if (s) log.line = s;
        }
        if (c.type !== 'tool_use') continue;
        const cat = toolCategory(c);
        if (!cat) continue;
        let g = log.groups.get(cat.label);
        if (!g) {
          g = { label: cat.label, reads: 0, changes: 0, runs: 0, commands: [] };
          log.groups.set(cat.label, g);
        }
        if (cat.kind === 'read') g.reads++;
        else if (cat.kind === 'change') {
          g.changes++;
          // Each file once, with the one changed last at the end. This is what the review of a job lists.
          if (cat.file && path.isAbsolute(cat.file)) {
            log.changed.delete(cat.file);
            log.changed.add(cat.file);
            if (log.changed.size > MAX_CHANGED) log.changed.delete(log.changed.values().next().value);
          }
        } else g.runs++;
        g.commands.push(cat.cmd);
        if (g.commands.length > MAX_COMMANDS) g.commands.shift();
        log.open.set(c.id, cat.label);
      }
    } else if (entry.type === 'user') {
      if (Array.isArray(content)) {
        for (const c of content) if (c.type === 'tool_result') log.open.delete(c.tool_use_id);
      }
      // A new message from the user starts afresh after an error.
      const typed = typeof content === 'string' ? !content.startsWith('<') : Array.isArray(content) && content.some((c) => c.type === 'text' && !c.text.startsWith('<'));
      if (typed && !entry.isMeta) log.error = false;
    }
  }
}

function plural(n, one, many = one + 's') {
  return `${n} ${n === 1 ? one : many}`;
}

// A short plain summary of one group, for example "Read 9 · changed 1".
function describeGroup(g, open) {
  const parts = [];
  if (g.reads) parts.push(`${open ? 'Reading' : 'Read'} ${g.reads}`);
  if (g.changes) parts.push(`changed ${g.changes}`);
  if (g.runs) {
    const times = g.runs === 1 ? 'once' : `${g.runs} times`;
    if (g.label === 'Commands') parts.push(`${open ? 'Running' : 'Ran'} ${plural(g.runs, 'command')}`);
    else if (g.label === 'Tests') parts.push(`${open ? 'Running tests' : 'Ran tests'} ${times}`);
    else parts.push(`${open ? 'Using' : 'Used'} ${times}`);
  }
  const text = parts.join(' · ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function summary(log) {
  const openLabels = new Set(log.open.values());
  return {
    tools: [...log.groups.values()].map((g) => ({
      label: g.label,
      detail: describeGroup(g, openLabels.has(g.label)),
      commands: [...g.commands],
      open: openLabels.has(g.label),
    })),
    changed: [...log.changed],
    line: log.line,
    error: log.error,
  };
}

// The question a message ends on, or ''. A turn that ends on a question is waiting for the user's answer.
// Only the last line counts, without code, so a question earlier in a long reply is not taken for one.
function closingQuestion(text) {
  const lines = String(text || '').replace(/```[\s\S]*?```/g, ' ').split('\n').map((l) => l.trim()).filter(Boolean);
  const last = (lines.pop() || '').replace(/^(#{1,6}|>|[-*+]|\d+[.)])\s+/, '').replace(/[*_`]/g, '').trim();
  if (!/\?["')\]]*$/.test(last)) return '';
  const sentences = last.split(/(?<=[.!?])\s+/);
  const end = sentences[sentences.length - 1];
  const question = end.length >= 15 ? end : last;
  return question.length > 300 ? '…' + question.slice(-299) : question;
}

module.exports = { toolCategory, firstSentence, closingQuestion, newLog, addLines, summary };
