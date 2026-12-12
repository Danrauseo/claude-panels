// Reads an approval or question prompt from the text on a terminal's screen, and matches it to the tool
// call Claude is waiting on, so a card can show the whole question. It has no access to the page, so the
// tests in test/prompt.test.js can run it with plain text.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PanelsPrompt = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  // Every Claude Code prompt ends with a line that says "Esc to cancel", for example
  // "Esc to cancel · Tab to amend" on a permission prompt, or "Enter to select · ↑/↓ to navigate ·
  // Esc to cancel" when Claude asks you a question. Above that line are the numbered choices, some with a
  // description under them, and above those is the question.
  // rows: the lines of text on the screen, top to bottom.
  function parsePrompt(rows) {
    // The footer has to be among the last few lines with text, so an old prompt further up is ignored.
    // A new session in a tall terminal can have many empty lines below the prompt.
    const filled = rows.map((r, i) => (r.trim() ? i : -1)).filter((i) => i >= 0);
    const footer = filled.slice(-6).reverse().find((i) => /Esc to cancel/i.test(rows[i])) ?? -1;
    if (footer < 0) return null;

    // A choice can start with the selection mark, or with ↑ or ↓ when the list scrolls in a small terminal.
    const option = /^\s*(?:[❯↑↓]\s*)?(\d+)\.\s+(.+?)\s*$/;
    const rule = /^\s*[─╌]{10,}/;
    const options = [];
    let under = []; // lines indented under the choice above them: its description
    let i = footer - 1;
    for (; i >= 0; i--) {
      const m = rows[i].match(option);
      if (m) {
        options.unshift({ n: m[1], label: m[2], description: under.join(' ') });
        under = [];
        continue;
      }
      if (!rows[i].trim() || rule.test(rows[i])) continue;
      // A line indented under a choice is that choice's description, or the rest of a long choice.
      if (options.length && /^\s{3,}\S/.test(rows[i])) {
        under.unshift(rows[i].trim());
        continue;
      }
      break;
    }
    if (!options.length) return null;

    // The question is the block of lines just above the choices. It can run over several lines and does not
    // always end with a question mark. In a small terminal its first lines may be cut off.
    const question = [];
    for (; i >= 0 && rows[i].trim() && !rule.test(rows[i]); i--) {
      // Long questions are drawn with a border down the side, which is not part of the text.
      question.unshift(rows[i].replace(/[│┃]/g, ' ').trim().replace(/\s+/g, ' '));
    }
    // The details sit between the line across the panel and the question.
    const details = [];
    for (let j = i - 1; j >= 0 && !/^─{10,}/.test(rows[j].trim()); j--) {
      const t = rows[j].trim();
      if (t && !/^╌{5,}/.test(t) && !/^Tip:/.test(t)) details.unshift(t);
    }
    const text = question.join(' ');
    return {
      question: text,
      options,
      details: details.slice(-4),
      // A permission prompt asks "Do you want to …?". Anything else is a question from Claude.
      permission: /^Do you want/i.test(text),
      // A small terminal can scroll some choices out of sight, which leaves gaps in the numbers.
      hidden: options.some((o, k) => Number(o.n) !== (k ? Number(options[k - 1].n) + 1 : 1)),
      key: text + details.join('|') + options.map((o) => o.label).join('|'),
    };
  }

  const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '');

  // Which of the tool calls Claude is waiting on this prompt is for. calls: [{ name, input }], oldest first.
  // Returns { kind, ... } with the full details, or null when nothing matches for certain.
  function matchCall(prompt, calls) {
    if (!prompt || !Array.isArray(calls) || !calls.length) return null;
    const first = norm(prompt.options[0]?.label).slice(0, 24);
    const screen = norm(prompt.details.join(' ') + ' ' + prompt.question);

    if (!prompt.permission) {
      // A question from Claude: find the question whose first choice is the first choice on screen.
      for (const call of [...calls].reverse()) {
        if (call.name !== 'AskUserQuestion') continue;
        for (const q of call.input?.questions || []) {
          const label = norm(q.options?.[0]?.label).slice(0, 24);
          if (label && first && (label.startsWith(first) || first.startsWith(label))) {
            return { kind: 'question', header: q.header || '', question: String(q.question || ''), options: q.options || [], multiSelect: Boolean(q.multiSelect) };
          }
        }
      }
      return null;
    }

    // A permission prompt: the screen shows part of what the tool will do, such as the start of a command
    // or the name of a file.
    const waiting = calls.filter((c) => c.name !== 'AskUserQuestion');
    const clue = (c) => {
      const input = c.input || {};
      const file = input.file_path || input.notebook_path || '';
      return norm(input.command || (file ? file.split('/').pop() : '') || input.url || input.query || '').slice(0, 30);
    };
    const hit = [...waiting].reverse().find((c) => clue(c) && screen.includes(clue(c))) || (waiting.length === 1 ? waiting[0] : null);
    if (!hit) return null;
    const input = hit.input || {};
    if (hit.name === 'Bash') return { kind: 'command', command: String(input.command || ''), description: String(input.description || '') };
    if (/^(Edit|MultiEdit|Write|NotebookEdit)$/.test(hit.name)) {
      const edits = Array.isArray(input.edits) ? input.edits : [{ old_string: input.old_string, new_string: input.new_string ?? input.content ?? input.new_source }];
      return {
        kind: 'file',
        action: hit.name === 'Write' ? 'Create or replace' : 'Change',
        file: String(input.file_path || input.notebook_path || ''),
        edits: edits.map((e) => ({ before: String(e.old_string || ''), after: String(e.new_string || '') })),
      };
    }
    const mcp = hit.name.match(/^mcp__(.+?)__(.+)$/);
    return {
      kind: 'tool',
      tool: mcp ? `${mcp[1].replace(/^claude_ai_/i, '').replace(/[_-]+/g, ' ')}: ${mcp[2].replace(/_/g, ' ')}` : hit.name,
      fields: Object.entries(input)
        .filter(([, v]) => v !== null && v !== undefined && v !== '')
        .map(([k, v]) => [k.replace(/_/g, ' '), typeof v === 'string' ? v : JSON.stringify(v, null, 2)]),
    };
  }

  // A long question often starts with one line that says what is needed, then the draft to read.
  // Returns the first line as a title and the rest as the body.
  function splitQuestion(text) {
    const clean = String(text || '').trim();
    const breakAt = clean.search(/\n/);
    if (breakAt > 0 && breakAt <= 160) return { title: clean.slice(0, breakAt).trim(), body: clean.slice(breakAt).trim() };
    if (clean.length <= 160) return { title: clean, body: '' };
    const sentence = clean.match(/^(.{20,160}?[.?!:])\s/);
    return sentence ? { title: sentence[1], body: clean.slice(sentence[1].length).trim() } : { title: '', body: clean };
  }

  return { parsePrompt, matchCall, splitQuestion };
});
