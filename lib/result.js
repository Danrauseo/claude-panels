// A result is what Claude hands over when it finishes a piece of work: one sentence that says what is
// now true, the things it made, what it checked and what it did not do. Claude shows it with the panels
// show_result tool. Unlike a draft, it does not wait for an answer, because the work is finished. This
// file has the parts that need no window: checking what Claude sent, and the words of the tool's result.

const LIMITS = { title: 200, made: 12, name: 120, note: 120, target: 1000, lines: 8, line: 300 };

const oneLine = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

const lines = (list) =>
  (Array.isArray(list) ? list : typeof list === 'string' ? [list] : [])
    .map((x) => oneLine(x, LIMITS.line))
    .filter(Boolean)
    .slice(0, LIMITS.lines);

// What Claude sent, tidied into the shape the window uses. Throws with a plain sentence Claude can act on.
function cleanResult(args) {
  const title = oneLine(args?.title, LIMITS.title);
  if (!title) throw new Error('A result needs a title: one sentence that says what is now true.');
  const made = (Array.isArray(args.made) ? args.made : [])
    .map((m) => {
      const url = oneLine(m?.url, LIMITS.target);
      return {
        name: oneLine(m?.name, LIMITS.name),
        note: oneLine(m?.note, LIMITS.note),
        path: String(m?.path ?? '').trim().slice(0, LIMITS.target),
        // Only web links are opened. Anything else is left out, so the row has no Open button.
        url: /^https?:\/\//i.test(url) ? url : '',
      };
    })
    .map((m) => ({ ...m, name: m.name || (m.path ? m.path.split('/').pop() : '') || m.url }))
    .filter((m) => m.name)
    .slice(0, LIMITS.made);
  return { title, made, checked: lines(args.checked), notDone: lines(args.not_done) };
}

// The tool's result. quiet is true for a terminal that another terminal opened: its result is kept, but
// it reports to the terminal that opened it, so the user is not shown a card.
function resultShown(quiet) {
  if (quiet) return 'The result is saved with this terminal. Now report back in the way your first message says.';
  return (
    'The result is showing in the app, with buttons that open what you made. Finish with a short reply, and ' +
    'do not repeat the whole result in it. If the user says something is missing, it arrives as their next message.'
  );
}

// What Claude needs from the user when it stops, tidied: one or two sentences, and up to three short
// replies the user is likely to give.
function cleanWait(args) {
  const text = (v, max) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max);
  const replies = (Array.isArray(args?.replies) ? args.replies : []).map((r) => text(r, 60)).filter(Boolean);
  return { need: text(args?.need, 600), replies: [...new Set(replies)].slice(0, 3) };
}

function waitShown() {
  return 'The user has been told that you are waiting and what you need. End your turn now with one short line. Their reply arrives as their next message.';
}

module.exports = { cleanResult, resultShown, cleanWait, waitShown, LIMITS };
