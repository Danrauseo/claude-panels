// Checks the first-run journey's logic: which connectors serve the chosen work, the portrait, and the
// brief Claude is given. Run with: npm test
const test = require('node:test');
const assert = require('node:assert');
const J = require('../renderer/journey');
const { parseConnectors } = require('../lib/connectors');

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
    Writes: 'in your style, learnt from your sent mail',
  });
});

test('skill and confidence are separate answers, and each changes one part of how it acts', () => {
  const parts = (j) => J.actParts(j).filter((p) => p.key).map((p) => p.text);
  assert.deepEqual(parts({ ...J.blank(), skill: 'new', confidence: 'trust' }), ['what it is doing as it goes', 'only before something that cannot be undone', 'short and plain', 'in your own style']);
  assert.deepEqual(parts({ ...J.blank(), skill: 'builder', confidence: 'steps' }).slice(0, 2), ['very little', 'at each step']);
});

test('the brief gives Claude the answers, and asks for approval before anything is saved', () => {
  const j = { ...J.blank(), name: 'Sam', work: 'I run operations at a housing charity', help: ['promises', 'voice'], helpOther: 'chase suppliers', skill: 'new', confidence: 'decisions', style: 'mail', never: 'email the board' };
  const brief = J.buildBrief(j, { folders: [{ name: 'cli', path: '/u/sam/cli' }], reach: J.reachRows(j.help, connectors, []) });
  for (const part of ['set up a chief of staff for Sam', 'I run operations at a housing charity', 'Keep track of what I have promised; Draft messages and documents in my voice; chase suppliers', 'They are new to Claude Code', 'Show them the decisions that matter', 'Never do this without asking: email the board', 'What you can reach: Gmail', 'cli (/u/sam/cli)', 'with the Gmail connector. Only read.', 'show_draft', '"Create it"', 'Worth splitting', 'Also save voice.md', 'Also create commitments.md', 'needs_user']) {
    assert.ok(brief.includes(part), `the brief should include: ${part}`);
  }
  assert.ok(brief.length < 6000, 'it fits in a first message');
  assert.ok(!/[—–]/.test(brief));
});

test('the brief leaves out what was not chosen', () => {
  const brief = J.buildBrief({ ...J.blank(), name: 'Sam', help: ['plan'] }, {});
  assert.ok(!brief.includes('voice.md') && !brief.includes('commitments.md') && !brief.includes('connector. Only read'));
  assert.ok(brief.includes('no connectors yet') && brief.includes('none yet'));
  // Pasted writing is given to Claude in the brief, and cut if it is very long.
  const pasted = J.buildBrief({ ...J.blank(), name: 'Sam', style: 'paste', pasted: 'Thanks, that works. '.repeat(400) }, {});
  assert.ok(pasted.includes('from this sample of their writing') && pasted.includes('Also save voice.md') && pasted.length < 6000);
  // Mail was chosen, but nothing for mail is connected, so there is nothing to read from.
  assert.ok(!J.buildBrief({ ...J.blank(), name: 'Sam', style: 'mail' }, { reach: [] }).includes('voice.md'));
});
