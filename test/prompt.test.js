const test = require('node:test');
const assert = require('node:assert');
const { parsePrompt, matchCall, splitQuestion } = require('../renderer/prompt');

const screen = (text) => text.split('\n');

const QUESTION = screen(`
⏺ I have drafted the reply.

────────────────────────────────────────────────────────────
 ☐ Chris email

Catch22 reply to Chris (cc Jemma), rewritten because Thursday has passed.

❯ 1. Save and send (Recommended)
     Saves the draft and sends it now.
  2. Save, don't send
     Keeps it in Drafts.
  3. Change it
  4. Type something.

Enter to select · ↑/↓ to navigate · Esc to cancel
`);

const PERMISSION = screen(`
────────────────────────────────────────────────────────────
 Bash command

   git push origin main
   Push the release

 Do you want to proceed?
 ❯ 1. Yes
   2. Yes, and don't ask again for git push commands
   3. No, and tell Claude what to do differently (esc)

 Esc to cancel · Tab to amend
`);

test('reads a question, its choices and their descriptions', () => {
  const p = parsePrompt(QUESTION);
  assert.strictEqual(p.permission, false);
  assert.match(p.question, /^Catch22 reply to Chris/);
  assert.deepStrictEqual(p.options.map((o) => o.n), ['1', '2', '3', '4']);
  assert.strictEqual(p.options[0].label, 'Save and send (Recommended)');
  assert.strictEqual(p.options[0].description, 'Saves the draft and sends it now.');
  assert.strictEqual(p.hidden, false);
});

test('reads a permission prompt and its details', () => {
  const p = parsePrompt(PERMISSION);
  assert.strictEqual(p.permission, true);
  assert.strictEqual(p.question, 'Do you want to proceed?');
  assert.strictEqual(p.options.length, 3);
  assert.ok(p.details.includes('git push origin main'));
});

test('no prompt when the screen has no footer', () => {
  assert.strictEqual(parsePrompt(screen('⏺ Done.\n\n> ')), null);
});

test('says when some choices have scrolled out of sight', () => {
  const p = parsePrompt(screen('Pick one\n\n  ↑ 3. Three\n  4. Four\n\nEnter to select · Esc to cancel'));
  assert.strictEqual(p.hidden, true);
});

test('matches a question to the full text Claude sent', () => {
  const calls = [
    { name: 'Bash', input: { command: 'ls' } },
    {
      name: 'AskUserQuestion',
      input: {
        questions: [
          {
            header: 'Chris email',
            question: 'Send this reply to Chris?\n\nHi Chris,\n\nSorry for the slow reply.\n\nDan',
            options: [
              { label: 'Save and send (Recommended)', description: 'Saves the draft and sends it now.' },
              { label: "Save, don't send", description: 'Keeps it in Drafts.' },
            ],
          },
        ],
      },
    },
  ];
  const m = matchCall(parsePrompt(QUESTION), calls);
  assert.strictEqual(m.kind, 'question');
  assert.match(m.question, /Hi Chris,/);
  assert.strictEqual(m.options.length, 2);
});

test('matches a permission prompt to its command', () => {
  const calls = [
    { name: 'Read', input: { file_path: '/a/b.txt' } },
    { name: 'Bash', input: { command: 'git push origin main', description: 'Push the release' } },
  ];
  const m = matchCall(parsePrompt(PERMISSION), calls);
  assert.deepStrictEqual(m, { kind: 'command', command: 'git push origin main', description: 'Push the release' });
});

test('matches a file change and keeps the old and new text', () => {
  const rows = screen('────────────────────\n Edit file\n notes.md\n\n Do you want to make this edit to notes.md?\n ❯ 1. Yes\n   2. No\n\n Esc to cancel');
  const m = matchCall(parsePrompt(rows), [{ name: 'Edit', input: { file_path: '/x/notes.md', old_string: 'a', new_string: 'b' } }]);
  assert.strictEqual(m.kind, 'file');
  assert.deepStrictEqual(m.edits, [{ before: 'a', after: 'b' }]);
});

test('does not guess when nothing matches', () => {
  const calls = [{ name: 'Bash', input: { command: 'rm -rf build' } }, { name: 'Bash', input: { command: 'npm test' } }];
  assert.strictEqual(matchCall(parsePrompt(PERMISSION), calls), null);
  assert.strictEqual(matchCall(parsePrompt(QUESTION), calls), null);
});

test('splits a long question into a title and the draft to read', () => {
  assert.deepStrictEqual(splitQuestion('Send this?\n\nHi Chris,\nThanks.'), { title: 'Send this?', body: 'Hi Chris,\nThanks.' });
  assert.deepStrictEqual(splitQuestion('Which one?'), { title: 'Which one?', body: '' });
});
