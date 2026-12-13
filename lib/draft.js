// A draft is something Claude wrote that will go out in the user's name: an email, a message, a post, a
// commit message. Claude shows it with the panels show_draft tool. The window shows it as a card, the user
// can change the text, and the tool's result tells Claude what the user did. This file has the parts that
// need no window: checking what Claude sent, and the words of the result. The tests run it on its own.

const LIMITS = { title: 200, text: 200000, details: 8, label: 40, value: 500, action: 30, path: 1000 };

const oneLine = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

// What Claude sent, tidied into the shape the window uses. Throws with a plain sentence Claude can act on.
function cleanDraft(args) {
  const text = String(args?.text ?? '').replace(/\r\n/g, '\n').trim();
  if (!text) throw new Error('A draft needs its text. Put the whole draft in the text field.');
  if (text.length > LIMITS.text) throw new Error(`The draft is too long to show (${text.length} characters). Show a shorter part, or save it to a file and ask the user to read it there.`);
  const details = (Array.isArray(args.details) ? args.details : [])
    .map((d) => ({ label: oneLine(d?.label, LIMITS.label), value: oneLine(d?.value, LIMITS.value) }))
    .filter((d) => d.label && d.value)
    .slice(0, LIMITS.details);
  const action = oneLine(args.action, LIMITS.action) || 'Approve';
  const other = oneLine(args.other_action, LIMITS.action);
  const path = String(args.path ?? '').trim().slice(0, LIMITS.path);
  // A draft is shown as a message, such as an email, or as a document, laid out as a page. Claude can
  // say which. Otherwise something with a file to go to, or with headings and no one to send it to, is
  // a document.
  const said = args.kind === 'document' || args.kind === 'message' ? args.kind : '';
  const kind = said || (path || (!details.length && /^#{1,6}\s+\S/m.test(text)) ? 'document' : 'message');
  // The text as it is now, when Claude is changing something that exists, so the app can mark what changes.
  const before = String(args.before ?? '').replace(/\r\n/g, '\n').trim();
  return {
    title: oneLine(args.title, LIMITS.title) || 'Draft',
    text,
    details,
    action,
    other: other && other.toLowerCase() !== action.toLowerCase() ? other : '',
    kind,
    path,
    before: before && before !== text && before.length <= LIMITS.text ? before : '',
  };
}

// The user's version, written out for Claude: the details one to a line, then the text.
function theirVersion(answer) {
  const lines = (answer.details || []).map((d) => `${d.label}: ${d.value}`);
  return (lines.length ? lines.join('\n') + '\n\n' : '') + String(answer.text || '');
}

// The tool's result. answer comes from the window:
// { action, changed, text, details } when the user pressed a button,
// { say, changed, text, details } when they said what to change.
function draftResult(answer) {
  if (answer.say) {
    const edits = answer.changed ? `\n\nThey also changed the draft themselves. Start from their version:\n\n${theirVersion(answer)}` : '';
    return `The user did not approve the draft. They said: "${answer.say}"\n\nChange the draft and show it to them again with show_draft.${edits}`;
  }
  if (answer.changed) {
    return (
      `The user changed the draft and then chose "${answer.action}". Use their version below exactly as it is. ` +
      `Do not ask them to approve it again.\n\n${theirVersion(answer)}`
    );
  }
  return `The user read the draft and chose "${answer.action}". They did not change it. Carry on with the draft as it is, and do not ask them to approve it again.`;
}

// The result when the wait ran out before the user answered.
function stillWaiting(id) {
  return (
    'The user has not answered yet. The draft is still waiting for them in the app. Do not act on it. ' +
    `To keep waiting, call show_draft again with draft_id "${id}" and nothing else.`
  );
}

module.exports = { cleanDraft, draftResult, stillWaiting, LIMITS };
