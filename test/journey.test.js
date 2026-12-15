// Checks the first-run journey's logic: which connectors serve the chosen work, the portrait, and the
// brief Claude is given. Run with: npm test
const test = require('node:test');
const assert = require('node:assert');
const J = require('../renderer/journey');
const { parseConnectors, parseAuth } = require('../lib/connectors');

const connectors = [
  { name: 'claude.ai Gmail', state: 'connected' },
  { name: 'claude.ai Google Calendar', state: 'connected' },
  { name: 'claude.ai Trello', state: 'signin' },
  { name: 'claude.ai Tally', state: 'connected' },
];
const names = (rows) => rows.map((r) => `${r.name}:${r.state}`);

test("Claude Code's list of connectors is read as names and states", () => {
  const list = parseConnectors('Checking MCP server health…\n\nclaude.ai Gmail: https://x/y - ✔ Connected\nclaude.ai Trello: https://t - ! Needs authentication\nplugin:slack:slack: npx slack-mcp - ✗ Failed to connect\nnot a connector line\n');
  assert.deepEqual(list, [
    { name: 'claude.ai Gmail', state: 'connected' },
    { name: 'claude.ai Trello', state: 'signin' },
    { name: 'plugin:slack:slack', state: 'failed' },
  ]);
  assert.deepEqual(parseConnectors(''), []);
});

test('the answer about Claude Code says whether it is installed and signed in', () => {
  assert.deepEqual(parseAuth({ code: 0, stdout: 'noise from a start-up file\n{ "loggedIn": true, "email": "x" }\n', stderr: '' }), { installed: true, signedIn: true });
  assert.deepEqual(parseAuth({ code: 1, stdout: '{"loggedIn": false}', stderr: '' }), { installed: true, signedIn: false });
  assert.deepEqual(parseAuth({ code: 127, stdout: '', stderr: 'zsh: command not found: claude' }), { installed: false, signedIn: false });
  assert.deepEqual(parseAuth({ error: 'spawn failed' }), { installed: false, signedIn: false });
  // An older Claude Code that cannot answer is not treated as signed out.
  assert.deepEqual(parseAuth({ code: 1, stdout: "error: unknown command 'status'", stderr: '' }), { installed: true, signedIn: null });
});

test('only the connectors that serve the chosen work are listed', () => {
  // Planning needs a calendar and a task list. Mail is connected too, but planning does not use it.
  assert.deepEqual(names(J.reachRows(['plan'], connectors, [])), ['Google Calendar:connected', 'Trello:signin']);
  assert.deepEqual(names(J.reachRows(['handover'], connectors, ['Slack'])), [], 'handing work out needs no connector');
  assert.deepEqual(names(J.reachRows([], connectors, ['Slack'])), []);
  assert.deepEqual(J.otherConnected(['plan'], connectors).map((c) => c.name), ['claude.ai Gmail', 'claude.ai Tally']);
});

test('an app on the Mac is suggested only when the chosen work would use it', () => {
  const promises = J.reachRows(['promises'], connectors, ['Slack', 'Spotify', 'Xcode', 'Linear']);
  assert.deepEqual(names(promises), ['Gmail:connected', 'Slack:plugin', 'Linear:plugin', 'Trello:signin']);
  assert.equal(promises[1].plugin, 'slack@claude-plugins-official');
  // Coding work would use GitHub, not Slack, and an app that is not on the list is never suggested.
  assert.deepEqual(names(J.reachRows(['code'], [], ['Slack', 'Spotify'])), ['No code host is connected:missing']);
  assert.deepEqual(names(J.reachRows(['code'], [], ['GitHub Desktop'])), ['GitHub:plugin']);
});

test('a kind of connector that is missing says so once, and one that is covered says nothing', () => {
  const rows = J.reachRows(['voice'], [{ name: 'claude.ai Gmail', state: 'connected' }], []);
  assert.deepEqual(names(rows), ['Gmail:connected', 'No chat app is connected:missing', 'No document store is connected:missing']);
  assert.equal(rows.filter((r) => r.kind === 'mail').length, 1, 'mail is covered, so no other mail service is suggested');
});

test('the folders already used with Claude are listed newest first, without the home folder or its own', () => {
  const sessions = [
    { cwd: '/u/sam', updated: 9 },
    { cwd: '/u/sam/manage', updated: 8 },
    { cwd: '/u/sam/cli', updated: 3 },
    { cwd: '/u/sam/cli', updated: 5 },
    { cwd: '/u/sam/board', updated: 7 },
  ];
  assert.deepEqual(J.knownFolders(sessions, { home: '/u/sam', own: '/u/sam/manage' }), [
    { path: '/u/sam/board', sessions: 1, last: 7 },
    { path: '/u/sam/cli', sessions: 2, last: 5 },
  ]);
});

test('harnesses they already have are listed before other folders, even with no session yet', () => {
  const list = J.knownFolders([{ cwd: '/a', updated: 5 }, { cwd: '/b', updated: 9 }], { own: '/chief', harnesses: [{ name: 'cli', path: '/c' }, { name: 'a', path: '/a' }, { name: 'chief', path: '/chief' }] });
  assert.deepEqual(list.map((f) => `${f.path}:${f.harness || ''}:${f.sessions}`), ['/a:a:1', '/c:cli:0', '/b::1']);
});

test("the keys for Claude Code's trust question follow where its cursor is", () => {
  // The screen as Claude Code showed it on 15 December 2026, with No first and chosen.
  const shown = [' Accessing workspace:', ' /Users/sam/manage', ' Quick safety check: Is this a project you created or one you trust?', ' ❯ No, exit', '   Yes, I trust this folder', ' enter to confirm · esc to cancel'];
  assert.deepEqual(J.trustKeys(shown), { yes: '\x1b[B\r', no: '\r' });
  // If a later version puts Yes first, or numbers the answers, the keys still land on the right one.
  assert.deepEqual(J.trustKeys([' ❯ 1. Yes, I trust this folder', '   2. No, exit']), { yes: '\r', no: '\x1b[B\r' });
  assert.deepEqual(J.trustKeys(['   Yes, I trust this folder', ' ❯ No, exit']), { yes: '\x1b[A\r', no: '\r' });
  // No cursor, or no question, means the app sends nothing.
  assert.equal(J.trustKeys(['   Yes, I trust this folder', '   No, exit']), null);
  assert.equal(J.trustKeys(['❯ Tell me what to do']), null);
});

// The screens below are as Claude Code 2.1.347 showed them to a new user on 15 December 2026.
const THEME = ['Welcome to Claude Code v2.1.347', '..........................................................', '     *                                       █████▓▓░', '       █████████                                        *', '.......█ █   █ █..........................................', " Let's get started.", ' Choose the text style that looks best with your terminal', ' To change this later, run /theme', ' ❯ ✔ Auto (match terminal)', '     Dark mode', '     Light mode', ' ╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌', '  1  function greet() {'];
const LOGIN = ['Welcome to Claude Code v2.1.347', ' Claude Code can be used with your Claude subscription or billed based on API usage through your Console account.', ' Select login method:', ' ❯ 1. Claude account with subscription · Individual, Team, or Enterprise', '   2. Anthropic Console account · API usage billing', '   3. 3rd-party platform · Bedrock, Microsoft Foundry, Google Vertex AI'];

test("Claude Code's theme picker is recognised, and answered with its own default", () => {
  const screen = J.readSetupScreen(THEME);
  assert.equal(screen.kind, 'theme');
  assert.equal(screen.keys, '\r');
});

test("Claude Code's choice of how to sign in is read as a question with its answers", () => {
  const screen = J.readSetupScreen(LOGIN);
  assert.equal(screen.kind, 'choice');
  assert.equal(screen.title, 'Select login method');
  assert.match(screen.note, /^Claude Code can be used with your Claude subscription/);
  assert.deepEqual(screen.options, [
    { label: 'Claude account with subscription', detail: 'Individual, Team, or Enterprise', keys: '\r' },
    { label: 'Anthropic Console account', detail: 'API usage billing', keys: '\x1b[B\r' },
    { label: '3rd-party platform', detail: 'Bedrock, Microsoft Foundry, Google Vertex AI', keys: '\x1b[B\x1b[B\r' },
  ]);
  // The screen's id changes when the screen does, which is how a click is known to have taken effect.
  assert.notEqual(screen.id, J.readSetupScreen(THEME).id);
  assert.equal(screen.id, J.readSetupScreen([...LOGIN]).id);
});

test('other setup screens are read by their shape, since they could not be seen without signing in', () => {
  assert.deepEqual(pickKeys(J.readSetupScreen([' Security notes:', ' 1. Claude can make mistakes', ' You should always review its responses.', ' Press Enter to continue…'])), { kind: 'info', title: 'Security notes', text: '1. Claude can make mistakes\nYou should always review its responses.', keys: '\r' });
  assert.deepEqual(pickKeys(J.readSetupScreen([' Login successful. Press Enter to continue'])), { kind: 'info', title: 'Login successful', text: '', keys: '\r' });
  assert.deepEqual(pickKeys(J.readSetupScreen([' Opening browser to sign in…', ' Paste code here if prompted >'])), { kind: 'browser', code: true });
  assert.deepEqual(pickKeys(J.readSetupScreen([' Sign in with your browser to continue'])), { kind: 'browser', code: false });
  function pickKeys({ id, ...rest }) {
    return rest;
  }
});

test('a screen it does not recognise is still given in its own words, so the terminal can stay hidden', () => {
  assert.equal(J.readSetupScreen(['', '   ', '░░░░░░']), null);
  const busy = J.readSetupScreen([' Welcome to Claude Code', ' Loading your settings']);
  assert.equal(busy.asking, false);
  assert.equal(busy.status, 'Loading your settings');
  const key = J.readSetupScreen([' Detected a custom API key in your environment', ' Do you want to use this API key?', ' enter to confirm · esc to cancel']);
  assert.equal(key.asking, true);
  assert.equal(key.yesNo, false);
  assert.equal(key.text, 'Detected a custom API key in your environment\nDo you want to use this API key?', 'the hint about keys is left out');
  const yn = J.readSetupScreen([' Overwrite the file (y/n)']);
  assert.equal(yn.asking && yn.yesNo, true);
});

test("Claude's own prompt, once a session has started, is not taken for a setup screen", () => {
  const session = ['⏺ Hello.', '──────────────────────────────────────────────────── 1-manage ─', '❯ Claude Panels opened this terminal to set up a chief of staff', '  for Sam', '────────────────────────────────────────────────────────────────', '  ⏵⏵ auto mode on (shift+tab to cycle)'];
  assert.equal(J.readSetupScreen(session).kind, 'session');
  assert.equal(J.readSetupScreen(['───────────────────────────────', '❯ ', '───────────────────────────────']).kind, 'session');
});

test('the portrait says what is missing until it is filled in', () => {
  const j = J.blank();
  const start = Object.fromEntries(J.portrait(j).map(([k, v, blank]) => [k, { v, blank }]));
  assert.equal(start.Writes.v, 'like Claude, not like you');
  assert.equal(start.Writes.blank, true);
  assert.equal(start['Can reach'].blank, true);
  assert.equal(start.Explains.blank, false, 'how it acts always has a starting answer');
  Object.assign(j, { name: 'Sam', work: 'I run operations', help: ['promises', 'voice'], skill: 'new', confidence: 'trust', style: 'mail' });
  const full = Object.fromEntries(J.portrait(j, { reach: J.reachRows(j.help, connectors, []), folderNames: ['cli', 'board-pack'] }).map(([k, v]) => [k, v]));
  assert.deepEqual(full, {
    'Works for': 'Sam',
    'Your work': 'I run operations',
    'Helps with': 'your promises and writing in your voice',
    Explains: 'what it is doing as it goes',
    Checks: 'with you only before something that cannot be undone',
    'Can reach': 'Gmail',
    'Hands work to': 'cli and board-pack',
    Keeps: 'a journal, your open promises, a guide to how you write and your drafts',
    Writes: 'in your style, learnt from your sent mail',
  });
});

test('skill and confidence are separate answers, and each changes one part of how it acts', () => {
  const parts = (j) => J.actParts(j).filter((p) => p.key).map((p) => p.text);
  assert.deepEqual(parts({ ...J.blank(), skill: 'new', confidence: 'trust' }), ['what it is doing as it goes', 'only before something that cannot be undone', 'short and plain', 'in your own style']);
  assert.deepEqual(parts({ ...J.blank(), skill: 'builder', confidence: 'steps' }).slice(0, 2), ['very little', 'at each step']);
});

test('what it sets up follows the work that was chosen, and all of it is inside its own folder', () => {
  const paths = (j, o) => J.layout(j, o).map((i) => i.path);
  assert.deepEqual(paths(J.blank()), ['CLAUDE.md', 'journal/']);
  assert.deepEqual(paths({ ...J.blank(), help: ['promises'] }), ['CLAUDE.md', 'journal/', 'commitments.md', 'commitments-done.md']);
  assert.deepEqual(paths({ ...J.blank(), help: ['plan'] }).slice(2), ['.claude/skills/start-of-day/SKILL.md', '.claude/skills/end-of-day/SKILL.md']);
  assert.deepEqual(paths({ ...J.blank(), help: ['voice'], style: 'paste' }).slice(2), ['voice.md', 'drafts/']);
  assert.deepEqual(paths({ ...J.blank(), help: ['voice'] }, { learnsStyle: false }).slice(2), ['drafts/'], 'no guide to their writing when there is nothing to learn it from');
  const people = J.layout({ ...J.blank(), help: ['people'] }).find((i) => i.path === 'people/');
  assert.match(people.what, /private/);
  const all = paths({ ...J.blank(), help: J.HELP.map((h) => h.id), style: 'mail' });
  assert.ok(all.every((p) => !p.startsWith('/') && !p.startsWith('~') && !p.includes('..')), 'nothing outside the folder');
  assert.ok(!all.some((p) => /hooks|settings/.test(p)), 'no hooks and no settings');
});

test('the brief gives Claude the answers, a plan to show first, and the limits', () => {
  const j = { ...J.blank(), name: 'Sam', work: 'I run operations at a housing charity', help: ['promises', 'voice'], helpOther: 'chase suppliers', skill: 'new', confidence: 'decisions', style: 'mail', never: 'email the board' };
  const brief = J.buildBrief(j, { folders: [{ name: 'cli', path: '/u/sam/cli' }], reach: J.reachRows(j.help, connectors, []) });
  for (const part of [
    'set up a chief of staff for Sam', 'make nothing before they approve it', 'I run operations at a housing charity',
    'Keep track of what I have promised; Draft messages and documents in my voice; chase suppliers', 'They are new to Claude Code', 'Show them the decisions that matter',
    'Never do this without asking: email the board', 'What you can reach: Gmail', 'cli (/u/sam/cli)', 'with the Gmail connector. Only read.',
    'Make files and folders only inside this folder', 'Add no hooks', 'Use no other connector',
    '"What I will set up"', '"Set it up"', '- journal/:', '- commitments.md:', '- commitments-done.md:', '- voice.md:', '- drafts/:',
    '"Your chief of staff"', '"Create it"', 'Worth splitting', 'show_result', 'and then stop',
  ]) {
    assert.ok(brief.includes(part), `the brief should include: ${part}`);
  }
  assert.ok(brief.indexOf('"What I will set up"') < brief.indexOf('"Your chief of staff"'), 'the plan comes before anything is written');
  assert.ok(!brief.includes('start-of-day') && !brief.includes('people/'), 'nothing for work that was not chosen');
  assert.ok(brief.length < 8000, 'it fits in a first message');
  assert.ok(!/[—–]/.test(brief));
});

test('the setup session offers nothing at the end, and the first terminal after it gives the welcome', () => {
  const j = { ...J.blank(), name: 'Sam', help: ['plan'] };
  assert.ok(!J.buildBrief(j, {}).includes('needs_user'));
  const hello = J.firstHello(j);
  assert.ok(hello.includes("Sam's chief of staff") && hello.includes('needs_user') && hello.includes('three replies'));
});

test('how much is shown after the plan follows the confidence answer', () => {
  const brief = (confidence) => J.buildBrief({ ...J.blank(), name: 'Sam', help: ['plan'], confidence }, {});
  assert.ok(brief('steps').includes('show each file that has writing in it as its own draft'));
  assert.ok(brief('decisions').includes('Save the rest without showing it'));
  assert.ok(brief('trust').includes('make everything without showing more drafts'));
  for (const c of ['steps', 'decisions', 'trust']) assert.ok(brief(c).includes('"What I will set up"'), 'the plan is always shown');
});

test('the brief leaves out what was not chosen', () => {
  const brief = J.buildBrief({ ...J.blank(), name: 'Sam', help: ['plan'] }, {});
  assert.ok(!brief.includes('voice.md') && !brief.includes('commitments.md') && !brief.includes('connector. Only read'));
  assert.ok(brief.includes('no connectors yet') && brief.includes('none yet'));
  // Pasted writing is given to Claude in the brief, and cut if it is very long.
  const full = { ...J.blank(), name: 'Sam', help: J.HELP.map((h) => h.id), style: 'paste', pasted: 'Thanks, that works. '.repeat(400) };
  const pasted = J.buildBrief(full, {});
  assert.ok(pasted.includes('from this sample of their writing') && pasted.includes('- voice.md:') && pasted.length < 8000, String(pasted.length));
  // Mail was chosen, but nothing for mail is connected, so there is nothing to read from.
  assert.ok(!J.buildBrief({ ...J.blank(), name: 'Sam', style: 'mail' }, { reach: [] }).includes('voice.md'));
});
