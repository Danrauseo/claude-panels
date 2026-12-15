// The first-run journey: the questions that set up a chief of staff, which connectors serve the work the
// person chose, the portrait that fills in as they answer, and the brief Claude is given at the end.
// It has no access to the page, so the tests in test/journey.test.js can run it with plain values.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PanelsJourney = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  // What a chief of staff can help with. Each kind of work names the kinds of connector that serve it,
  // so the journey only suggests connecting what that work needs.
  const HELP = [
    { id: 'promises', label: 'Keep track of what I have promised', short: 'your promises', needs: ['mail', 'chat', 'tasks'] },
    { id: 'plan', label: 'Plan my day and my week', short: 'your day and week', needs: ['calendar', 'tasks'] },
    { id: 'handover', label: 'Hand work to my other projects and report back', short: 'handing work out', needs: [] },
    { id: 'voice', label: 'Draft messages and documents in my voice', short: 'writing in your voice', needs: ['mail', 'chat', 'docs'] },
    { id: 'code', label: 'Run and review coding work', short: 'coding work', needs: ['code'] },
  ];

  // The well-known services the journey knows about. `match` finds one in Claude Code's list of connectors,
  // `app` finds its app in the Applications folder, and `plugin` is its entry in Anthropic's own plugin
  // list, for the ones that have one. A service that is not here is never suggested.
  const SERVICES = [
    { id: 'gmail', name: 'Gmail', kind: 'mail', match: /gmail/i, use: 'It learns how you write from what you sent, and sees what you are waiting on.' },
    { id: 'outlook', name: 'Outlook', kind: 'mail', match: /outlook|microsoft 365/i, app: /^Microsoft Outlook$/i, use: 'It learns how you write from what you sent, and sees what you are waiting on.' },
    { id: 'slack', name: 'Slack', kind: 'chat', match: /slack/i, app: /^Slack$/i, plugin: 'slack@claude-plugins-official', use: 'It learns how you write, and sees what people have asked you for.' },
    { id: 'gcal', name: 'Google Calendar', kind: 'calendar', match: /google calendar/i, use: 'It plans your day around what is already in it.' },
    { id: 'notion', name: 'Notion', kind: 'docs', match: /notion/i, app: /^Notion$/i, plugin: 'notion@claude-plugins-official', use: 'It can find your documents.' },
    { id: 'gdrive', name: 'Google Drive', kind: 'docs', match: /google drive/i, use: 'It can find your documents.' },
    { id: 'linear', name: 'Linear', kind: 'tasks', match: /linear/i, app: /^Linear$/i, plugin: 'linear@claude-plugins-official', use: 'It sees what is assigned to you and what is due.' },
    { id: 'asana', name: 'Asana', kind: 'tasks', match: /asana/i, app: /^Asana$/i, plugin: 'asana@claude-plugins-official', use: 'It sees what is assigned to you and what is due.' },
    { id: 'trello', name: 'Trello', kind: 'tasks', match: /trello/i, app: /^Trello$/i, use: 'It sees what is on your boards.' },
    { id: 'github', name: 'GitHub', kind: 'code', match: /github/i, app: /^GitHub Desktop$/i, plugin: 'github@claude-plugins-official', use: 'It sees pull requests and what is waiting for review.' },
  ];

  const KIND_WORDS = { mail: 'mail', chat: 'chat app', calendar: 'calendar', docs: 'document store', tasks: 'task list', code: 'code host' };

  const SKILL = [
    { id: 'new', label: 'I am new to it', explains: 'what it is doing as it goes', brief: 'They are new to Claude Code, so say what you are doing as you go, and name the part of Claude Panels to look at when something appears there.' },
    { id: 'daily', label: 'I use it most days', explains: 'only what is new to you', brief: 'They use Claude Code most days, so explain only what is new to them.' },
    { id: 'builder', label: 'I build my own harnesses', explains: 'very little', brief: 'They build their own harnesses, so be brief, and say what you changed and where.' },
  ];
  const CONFIDENCE = [
    { id: 'steps', label: 'I like to see each step', checks: 'at each step', brief: 'They like to see each step, so check with them before each stage of a task, and show drafts before you save them.' },
    { id: 'decisions', label: 'Show me the decisions that matter', checks: 'on the decisions that matter', brief: 'Show them the decisions that matter, and carry on with the rest.' },
    { id: 'trust', label: 'Let it get on with it', checks: 'only before something that cannot be undone', brief: 'They want you to get on with the work and report at the end. Still ask before anything that cannot be undone.' },
  ];
  const WRITES_TO = [
    { id: 'short', words: 'short and plain', brief: 'Write to them short and plain, with the answer first.' },
    { id: 'full', words: 'in full detail', brief: 'Write to them in full detail, with your reasoning.' },
  ];
  const WRITES_FOR = [
    { id: 'own', words: 'in your own style', brief: 'When you write something that goes out in their name, write it the way they write.' },
    { id: 'neutral', words: 'in a neutral style', brief: 'When you write something that goes out in their name, keep it neutral and plain.' },
  ];

  const pick = (list, id) => list.find((x) => x.id === id) || list[0];
  const listWords = (items) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);

  // A new journey, with nothing answered. The answers that have a sensible start are filled in.
  function blank() {
    return { name: '', work: '', harness: 'manage', folder: '', help: [], helpOther: '', skill: 'daily', confidence: 'steps', folders: [], style: null, pasted: '', writesTo: 'short', writesFor: 'own', never: '' };
  }

  // The kinds of connector that the chosen work needs, each once.
  function neededKinds(help) {
    const kinds = [];
    for (const h of HELP) if (help.includes(h.id)) for (const k of h.needs) if (!kinds.includes(k)) kinds.push(k);
    return kinds;
  }

  // The rows of the "What it can reach" step. `connectors` is Claude Code's list, each { name, state } with
  // state 'connected', 'signin' or 'failed'. `apps` are the names in the Applications folder. Only services
  // that serve the chosen work are listed. One that is connected or needs a sign-in is always shown. One that
  // is not connected is suggested only when its app is on this Mac, or when nothing of its kind is connected.
  function reachRows(help, connectors, apps) {
    const kinds = neededKinds(help);
    const found = (s) => connectors.find((c) => s.match.test(c.name));
    const onMac = (s) => Boolean(s.app && apps.some((a) => s.app.test(a)));
    const rows = [];
    for (const kind of kinds) {
      const services = SERVICES.filter((s) => s.kind === kind);
      const covered = services.some((s) => found(s)?.state === 'connected');
      let suggested = false;
      for (const s of services) {
        const c = found(s);
        if (c?.state === 'connected') rows.push({ ...row(s), state: 'connected' });
        else if (c) rows.push({ ...row(s), state: 'signin', connector: c.name });
        else if (onMac(s)) rows.push({ ...row(s), state: s.plugin ? 'plugin' : 'web', onMac: true }), (suggested = true);
      }
      // Nothing of this kind is connected or on the Mac, so say what is missing and where to add one.
      if (!covered && !suggested && !services.some((s) => found(s))) rows.push({ id: `none-${kind}`, kind, name: `No ${KIND_WORDS[kind]} is connected`, state: 'missing' });
    }
    return rows;
    function row(s) {
      return { id: s.id, kind: s.kind, name: s.name, use: s.use, plugin: s.plugin || null };
    }
  }

  // The connectors that are connected but do not serve the chosen work. The step only counts them.
  function otherConnected(help, connectors) {
    const kinds = neededKinds(help);
    return connectors.filter((c) => c.state === 'connected' && !SERVICES.some((s) => kinds.includes(s.kind) && s.match.test(c.name)));
  }

  // The folders the person already uses with Claude, newest first, from the saved sessions. Each is
  // { path, sessions }. The chief of staff's own folder and the home folder are left out.
  function knownFolders(sessions, { home = '', own = '' } = {}) {
    const byPath = new Map();
    for (const s of sessions) {
      if (!s.cwd || s.cwd === home || s.cwd === own) continue;
      const f = byPath.get(s.cwd) || { path: s.cwd, sessions: 0, last: 0 };
      f.sessions++;
      f.last = Math.max(f.last, Number(s.updated || 0));
      byPath.set(s.cwd, f);
    }
    return [...byPath.values()].sort((a, b) => b.last - a.last || b.sessions - a.sessions).slice(0, 8);
  }

  // The portrait: what the chief of staff knows so far, as [label, value, blank]. A blank line says what is
  // missing, which is the encouragement to fill it in.
  function portrait(j, { reach = [], folderNames = [] } = {}) {
    const connected = reach.filter((r) => r.state === 'connected').map((r) => r.name);
    const style = j.style === 'paste' ? 'in your style, from what you pasted' : j.style ? `in your style, learnt from ${j.style === 'chat' ? 'your chat messages' : 'your sent mail'}` : '';
    const work = j.work.trim().replace(/\s+/g, ' ');
    const helps = [...HELP.filter((h) => j.help.includes(h.id)).map((h) => h.short), ...(j.helpOther.trim() ? ['something else'] : [])];
    return [
      ['Works for', j.name.trim() || 'you', !j.name.trim()],
      ['Your work', work.length > 90 ? work.slice(0, 88).trimEnd() + '…' : work || 'not said yet', !work],
      ['Helps with', listWords(helps) || 'nothing chosen yet', !helps.length],
      ['Explains', pick(SKILL, j.skill).explains, false],
      ['Checks', `with you ${pick(CONFIDENCE, j.confidence).checks}`, false],
      ['Can reach', listWords(connected) || 'nothing yet', !connected.length],
      ['Hands work to', listWords(folderNames) || 'no one yet', !folderNames.length],
      ['Writes', style || 'like Claude, not like you', !style],
    ];
  }

  // The sentence on the "How it should act" step, as parts. A part with `key` is a choice.
  function actParts(j) {
    return [
      'It explains ',
      { key: 'skill', text: pick(SKILL, j.skill).explains, options: SKILL.map((s) => [s.id, s.explains]) },
      ', and checks with you ',
      { key: 'confidence', text: pick(CONFIDENCE, j.confidence).checks, options: CONFIDENCE.map((c) => [c.id, c.checks]) },
      '. It writes to you ',
      { key: 'writesTo', text: pick(WRITES_TO, j.writesTo).words, options: WRITES_TO.map((w) => [w.id, w.words]) },
      ', and it writes for you ',
      { key: 'writesFor', text: pick(WRITES_FOR, j.writesFor).words, options: WRITES_FOR.map((w) => [w.id, w.words]) },
      '.',
    ];
  }

  // The first message for the chief of staff's first terminal. Claude gets to know the person's work,
  // writes its own instructions, and shows them for approval before it saves anything. `folders` are the
  // harnesses it may hand work to, each { name, path }. `reach` are the rows of the reach step.
  function buildBrief(j, { folders = [], reach = [] } = {}) {
    const name = j.name.trim() || 'the user';
    const helps = [...HELP.filter((h) => j.help.includes(h.id)).map((h) => h.label), j.helpOther.trim()].filter(Boolean);
    const connected = reach.filter((r) => r.state === 'connected');
    const source = j.style === 'mail' ? connected.find((r) => r.kind === 'mail') : j.style === 'chat' ? connected.find((r) => r.kind === 'chat') : null;
    const pasted = j.style === 'paste' ? j.pasted.trim().slice(0, 2500) : '';
    const learnsStyle = Boolean(source || pasted);
    const lines = [
      `Claude Panels opened this terminal to set up a chief of staff for ${name}. You are that chief of staff, and this folder is your home. ${name} answered a few questions, and the answers are below. Get to know their work, write your own instructions, and show them for approval before you save anything.`,
      '',
      `About ${name}: ${j.work.trim() || 'they did not say'}`,
      `What they want your help with: ${helps.length ? helps.join('; ') : 'they did not say, so ask'}`,
      `How they work with Claude: ${pick(SKILL, j.skill).brief} ${pick(CONFIDENCE, j.confidence).brief}`,
      `How to write: ${pick(WRITES_TO, j.writesTo).brief} ${pick(WRITES_FOR, j.writesFor).brief}`,
    ];
    if (j.never.trim()) lines.push(`Never do this without asking: ${j.never.trim()}`);
    lines.push(`What you can reach: ${connected.length ? listWords(connected.map((r) => r.name)) : 'no connectors yet'}`);
    lines.push(`The folders they work in, which you may hand work to: ${folders.length ? folders.map((f) => `${f.name} (${f.path})`).join('; ') : 'none yet'}`);
    lines.push(
      '',
      'Do this in order. Each time you learn something about them, say it in one short plain sentence, because they are watching. While you set up, open only what these steps name. Use no other connector and read no other folder, because they agreed to these steps and nothing more.'
    );
    const steps = [];
    if (source) steps.push(`Read about 40 messages that ${name} sent in the last 30 days, with the ${source.name} connector. Only read. Work out how they write: how long, how they open and close, and the words they favour and avoid.`);
    if (pasted) steps.push(`Work out how ${name} writes from this sample of their writing: how long, how they open and close, and the words they favour and avoid.\n---\n${pasted}\n---`);
    if (folders.length) steps.push('Read the CLAUDE.md or the README at the top of each folder above, if it has one, to learn what the folder is for. Only read, and open nothing else in those folders.');
    steps.push(
      'Write your instructions as the CLAUDE.md for this folder. If this folder already has one, read it first and improve it. Show it with the panels show_draft tool, as a document titled "Your chief of staff" with the action "Create it". Follow these rules for it:\n' +
        [
          `Keep it under about 60 lines. Say what this folder is for, who ${name} is, what they need from you, how to act, and each other harness in one line.`,
          'Give the reason with each instruction. Prefer judgement to rigid rules, and plain words to capitals.',
          'Leave out what Claude Panels already tells every session: how to open terminals, jobs and wrapping up, drafts, results, asking the user, scheduled tasks and checks.',
          'If one folder holds more than one body of work with its own rules, or mixes private notes with code that is published, say so in one line under a heading "Worth splitting", with the reason. Change nothing in those folders.',
        ]
          .map((r) => `   - ${r}`)
          .join('\n')
    );
    steps.push(
      'When they approve, save CLAUDE.md.' +
        (learnsStyle ? ' Also save voice.md, with your guide to how they write.' : '') +
        (j.help.includes('promises') ? ' Also create commitments.md, with a heading and no entries yet.' : '')
    );
    steps.push('Finish with a short welcome that says what you now know about them in two or three sentences. Then call the panels needs_user tool with three replies, each a first thing you could do for them now, drawn from what they asked for.');
    steps.forEach((s, i) => lines.push(`${i + 1}. ${s}`));
    return lines.join('\n');
  }

  return { HELP, SERVICES, SKILL, CONFIDENCE, WRITES_TO, WRITES_FOR, blank, neededKinds, reachRows, otherConnected, knownFolders, portrait, actParts, buildBrief, listWords };
});
