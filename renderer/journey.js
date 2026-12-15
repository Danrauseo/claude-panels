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
    { id: 'people', label: 'Keep notes on my team and the people I work with', short: 'notes on people', needs: [] },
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
    { id: 'own', words: 'in your own style', brief: 'When you write something that goes out in their name, write it the way they write in the place it is going to.' },
    { id: 'neutral', words: 'in a neutral style', brief: 'When you write something that goes out in their name, keep it neutral and plain.' },
  ];

  // Each answer about confidence also sets how much of the setup is shown before it is saved.
  const SHOWS = {
    steps: 'Then show each file that has writing in it as its own draft before you save it, with CLAUDE.md first, titled "Your chief of staff" with the action "Create it".',
    decisions: 'Then show CLAUDE.md as a draft, as a document titled "Your chief of staff" with the action "Create it". Save the rest without showing it, because the plan already covered it.',
    trust: 'Then make everything without showing more drafts, because they asked you to get on with it.',
  };

  const pick = (list, id) => list.find((x) => x.id === id) || list[0];
  const listWords = (items) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);

  // A new journey, with nothing answered. The answers that have a sensible start are filled in.
  function blank() {
    return { name: '', work: '', harness: 'manage', folder: '', help: [], helpOther: '', skill: 'daily', confidence: 'steps', folders: [], learn: [], paste: false, pasted: '', noWriting: false, writesTo: 'short', writesFor: 'own', never: '' };
  }

  // The kinds of connector where a person writes to other people. A chief of staff learns how they write
  // from these, whatever work was chosen, so they are always among the kinds it looks for.
  const OUTBOUND = ['mail', 'chat'];

  // The kinds of connector that the chosen work needs, each once, and then the ones it learns writing from.
  function neededKinds(help) {
    const kinds = [];
    for (const h of HELP) if (help.includes(h.id)) for (const k of h.needs) if (!kinds.includes(k)) kinds.push(k);
    for (const k of OUTBOUND) if (!kinds.includes(k)) kinds.push(k);
    return kinds;
  }

  // The connected places where the person writes to others, from the rows of the reach step.
  function writingSources(reach) {
    return reach.filter((r) => r.state === 'connected' && OUTBOUND.includes(r.kind));
  }
  // The ones they chose to let it learn from, and whether it has anything at all to learn from.
  function chosenSources(j, reach) {
    return writingSources(reach).filter((r) => j.learn.includes(r.id));
  }
  function learnsWriting(j, reach) {
    return chosenSources(j, reach).length > 0 || Boolean(j.paste && j.pasted.trim());
  }

  // The rows of the "What it can reach" step. `connectors` is Claude Code's list, each { name, state } with
  // state 'connected', 'signin' or 'failed'. `apps` are the names in the Applications folder. Only services
  // that serve the chosen work are listed. One that is connected or needs a sign-in is always shown. One that
  // is not connected is suggested only when its app is on this Mac, or when nothing of its kind is connected.
  function reachRows(help, connectors, apps) {
    const kinds = neededKinds(help);
    const forWork = [];
    for (const h of HELP) if (help.includes(h.id)) forWork.push(...h.needs);
    const anyOutbound = SERVICES.some((s) => OUTBOUND.includes(s.kind) && connectors.some((c) => c.state === 'connected' && s.match.test(c.name)));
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
      // Nothing of this kind is connected or on the Mac, so say what is missing and where to add one. A kind
      // that is only there for learning how they write is not reported by itself.
      if (!covered && !suggested && !services.some((s) => found(s)) && forWork.includes(kind)) rows.push({ id: `none-${kind}`, kind, name: `No ${KIND_WORDS[kind]} is connected`, state: 'missing' });
    }
    // With no mail and no chat connected, it has nowhere to learn how they write, which is worth one line.
    if (!anyOutbound && !rows.some((r) => OUTBOUND.includes(r.kind))) rows.push({ id: 'none-outbound', kind: 'mail', name: 'No mail or chat app is connected', state: 'missing' });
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
  function knownFolders(sessions, { home = '', own = '', harnesses = [] } = {}) {
    const byPath = new Map();
    // The harnesses they already have in Panels come first, whether or not they have a session yet.
    for (const h of harnesses) if (h.path !== own && h.path !== home) byPath.set(h.path, { path: h.path, sessions: 0, last: 0, harness: h.name });
    for (const s of sessions) {
      if (!s.cwd || s.cwd === home || s.cwd === own) continue;
      const f = byPath.get(s.cwd) || { path: s.cwd, sessions: 0, last: 0 };
      f.sessions++;
      f.last = Math.max(f.last, Number(s.updated || 0));
      byPath.set(s.cwd, f);
    }
    return [...byPath.values()].sort((a, b) => Boolean(b.harness) - Boolean(a.harness) || b.last - a.last || b.sessions - a.sessions).slice(0, 8);
  }

  // Claude Code asks once whether a new folder can be trusted, with a short list that the arrow keys move
  // through. Given the rows on the terminal's screen, this returns the keys that choose each answer, or
  // null when the question is not there or cannot be read. The app only sends them when the user chooses.
  function trustKeys(rows) {
    const find = (re) => rows.findIndex((r) => re.test(r));
    const yes = find(/^\s*[❯>]?\s*(\d+\.\s*)?Yes, I trust/i);
    const no = find(/^\s*[❯>]?\s*(\d+\.\s*)?No\b/i);
    const at = rows.findIndex((r, i) => (i === yes || i === no) && /^\s*[❯>]/.test(r));
    if (yes < 0 || no < 0 || at < 0) return null;
    const move = (to) => (to > at ? '\x1b[B'.repeat(to - at) : '\x1b[A'.repeat(at - to)) + '\r';
    return { yes: move(yes), no: move(no) };
  }

  // What the chief of staff sets up in its own folder, which follows the work that was chosen. Each item is
  // { path, short, what }: `short` is for the portrait, and `what` tells Claude what to put there and why.
  // Nothing here is outside the folder, and nothing here runs by itself.
  function layout(j, { learnsStyle = Boolean(j.learn.length || (j.paste && j.pasted.trim())) } = {}) {
    const has = (id) => j.help.includes(id);
    const items = [
      { path: 'CLAUDE.md', short: 'its instructions', what: 'Your instructions.' },
      { path: 'journal/', short: 'a journal', what: 'One note for each day, named by its date, that says what they asked and what you did. Start it with a note for today about this setup. Your instructions should say to add to it as you work, because it is how you will remember.' },
    ];
    if (has('promises')) {
      items.push({ path: 'commitments.md', short: 'your open promises', what: 'What they have promised and what they are waiting on, open items only, with a heading and no entries yet.' });
      items.push({ path: 'commitments-done.md', short: null, what: 'Where a finished item moves to, so the open list stays short enough to read in one go.' });
    }
    if (has('plan')) {
      items.push({ path: '.claude/skills/start-of-day/SKILL.md', short: 'a start to the day', what: 'A short skill for planning the day: what to read, and what the plan should hold.' });
      items.push({ path: '.claude/skills/end-of-day/SKILL.md', short: 'an end to the day', what: 'A short skill for closing the day: what got done, what moves to tomorrow, and the note for the journal.' });
    }
    if (learnsStyle) items.push({ path: 'voice.md', short: 'a guide to how you write', what: 'Your guide to how they write. Give each place they write its own section with the register they use there, and one short section on what is common to all of them. Your instructions should say to use the register of the place a piece of writing is going to.' });
    if (has('voice')) items.push({ path: 'drafts/', short: 'your drafts', what: 'Where a draft that goes out in their name is kept until they approve it.' });
    if (has('people')) items.push({ path: 'people/', short: 'notes on people', what: 'One note for each person they work with. Leave it empty. Your instructions must say that these notes are private, and that nothing from them goes into a message, a shared document or any other tool unless they ask for that exact content.' });
    return items;
  }

  // The portrait: what the chief of staff knows so far, as [label, value, blank]. A blank line says what is
  // missing, which is the encouragement to fill it in.
  function portrait(j, { reach = [], folderNames = [] } = {}) {
    const connected = reach.filter((r) => r.state === 'connected').map((r) => r.name);
    const from = [...chosenSources(j, reach).map((r) => r.name), ...(j.paste && j.pasted.trim() ? ['what you pasted'] : [])];
    const style = from.length ? `in your style, learnt from ${listWords(from)}` : '';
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
      ['Keeps', listWords(layout(j).map((i) => i.short).filter(Boolean).slice(1)), false],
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
    const sources = chosenSources(j, reach);
    const pasted = j.paste ? j.pasted.trim().slice(0, 2000) : '';
    const learnsStyle = Boolean(sources.length || pasted);
    const items = layout(j, { learnsStyle });
    const lines = [
      `Claude Panels opened this terminal to set up a chief of staff for ${name}. You are that chief of staff, and this folder is your home. ${name} answered a few questions, and the answers are below. Get to know their work, show them what you will set up, and make nothing before they approve it.`,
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
      'The limits of this setup, which they agreed to:',
      '- Make files and folders only inside this folder. Change nothing in any other folder.',
      '- Add no hooks, and change no permission or connector settings, because those act without them seeing each time. Schedule nothing.',
      '- While you set up, open only what the steps below name. Use no other connector and read no other folder.',
      '',
      'Do this in order. Each time you learn something about them, say it in one short plain sentence, because they are watching.'
    );
    const steps = [];
    if (sources.length) {
      steps.push(
        `Learn how ${name} writes. Read about 40 messages they sent in the last 30 days in ${sources.length > 1 ? 'each of these, one at a time' : 'this'}: ${listWords(sources.map((r) => r.name))}. Use that app's own connector, and only read. For each one, work out the register they use there: how long, how formal, how they open and close, and the words they favour and avoid.` +
          (sources.length > 1 ? ' Then say where the registers differ, because people often write one way in mail and another in chat.' : '')
      );
    }
    if (pasted) steps.push(`${sources.length ? 'Also work' : 'Work'} out how ${name} writes from this sample of their writing: how long, how they open and close, and the words they favour and avoid.\n---\n${pasted}\n---`);
    if (folders.length) steps.push('Read the CLAUDE.md or the README at the top of each folder above, if it has one, to learn what the folder is for. Only read, and open nothing else in those folders.');
    steps.push(
      'Show what you will set up, before you make any of it. Use the panels show_draft tool, with a document titled "What I will set up" and the action "Set it up". List every file and folder, each with one line on what it is for. This is the layout for the work they chose:\n' +
        items.map((it) => `   - ${it.path}: ${it.what}`).join('\n') +
        '\n   Leave one out, or add one, only if what you have learnt about their work calls for it, and say why on the page. If this folder already holds some of these, say which you will keep and which you will change.'
    );
    steps.push(
      `${SHOWS[j.confidence] || SHOWS.steps} Follow these rules for what you write:\n` +
        [
          `Keep CLAUDE.md under about 60 lines. Say what this folder is for, who ${name} is, what they need from you, how to act, what each file and folder here is for, and each other harness in one line.`,
          'Give the reason with each instruction. Prefer judgement to rigid rules, and plain words to capitals.',
          'Leave out what Claude Panels already tells every session: how to open terminals, jobs and wrapping up, drafts, results, asking the user, scheduled tasks and checks.',
          'Keep each skill under about 30 lines. A skill is a short guide to one routine, not a script.',
          'If one of their folders holds more than one body of work with its own rules, or mixes private notes with code that is published, say so in one line of CLAUDE.md under a heading "Worth splitting", with the reason.',
        ]
          .map((r) => `   - ${r}`)
          .join('\n')
    );
    steps.push('When everything is saved, call the panels show_result tool, and then stop. Its title says that their chief of staff is set up, and its made list holds every file and folder you made, each with its full path, so they can open any of them. They will start their first piece of work in a new terminal, so offer nothing more here.');
    steps.forEach((s, i) => lines.push(`${i + 1}. ${s}`));
    return lines.join('\n');
  }

  // Reads one of Claude Code's own setup screens from the rows on a terminal's screen. A new Claude Code
  // asks a few things in the terminal before its first session: a theme, how to sign in, a sign-in in the
  // browser, some notes to read, and whether to trust the folder. The journey keeps that terminal out of
  // sight and shows each screen in its own window, so this turns a screen into something it can draw.
  //
  // It returns null when the screen is empty, or one of:
  //   { kind: 'theme', id, keys }            the theme picker, which the journey answers with the default
  //   { kind: 'display', id, yes, no }       the offer of the fullscreen display, which the journey turns down
  //       from the app's own setting for it
  //   { kind: 'choice', id, title, note, options: [{ label, detail, keys }] }
  //   { kind: 'info', id, title, text, keys }  something to read, then Enter
  //   { kind: 'browser', id, code }          a sign-in is open in the browser, and a code may be pasted
  //   { kind: 'unknown', id, asking, yesNo, text, status }  not one of the above. Its own words are still
  //       shown, so the terminal stays out of sight. `asking` is true when it looks like a question, and
  //       `yesNo` when that question takes y or n. `status` is its last line, for a screen that is only busy.
  // `id` changes when the screen does, so the journey can tell that a click has taken effect.
  function readSetupScreen(rows) {
    const lines = rows.map((r) => String(r || '').replace(/\s+$/, ''));
    // Lines of drawing, such as the welcome picture and rules, say nothing.
    const drawing = (l) => /^[\s.*·░▒▓█▄▀╌─━═│┃╭╮╰╯]*$/.test(l) || /[░▒▓█]{2}/.test(l);
    const text = lines.filter((l) => l.trim() && !drawing(l)).map((l) => l.trim());
    if (!text.length) return null;
    const all = text.join('\n');
    const id = all.replace(/\d+/g, '0').slice(0, 400);
    const plain = (l) => l.replace(/^[❯>]\s*/, '').replace(/^✔\s*/, '').replace(/^\d+\.\s*/, '').trim();

    if (/Choose the text style/i.test(all)) return { kind: 'theme', id, keys: '\r' };

    // A list with a cursor on one line: the lines around the cursor, down to a blank line, a rule or a hint.
    // Once its setup is over, Claude Code shows its own prompt inside a box drawn with rules.
    const box = lines.findIndex((l, i) => /^\s*[❯>](\s|$)/.test(l) && i > 0 && /─{10,}/.test(lines[i - 1]));
    if (box >= 0) return { kind: 'session', id };
    const at = lines.findIndex((l) => /^\s*[❯>]\s+\S/.test(l));
    if (at >= 0) {
      const stop = (l) => !l.trim() || drawing(l) || /enter to (confirm|select)|esc to cancel|to change this later/i.test(l);
      let first = at;
      let last = at;
      while (first > 0 && !stop(lines[first - 1]) && /^\s{2,}\S|^\s*[❯>]/.test(lines[first - 1]) && /^\s*([❯>]\s*)?(\d+\.|✔|[A-Z])/.test(lines[first - 1]) && isOption(lines[first - 1])) first--;
      while (last < lines.length - 1 && !stop(lines[last + 1]) && isOption(lines[last + 1])) last++;
      if (last > first) {
        const move = (to) => (to > at ? '\x1b[B'.repeat(to - at) : '\x1b[A'.repeat(at - to)) + '\r';
        const options = [];
        for (let i = first; i <= last; i++) {
          const [label, ...rest] = plain(lines[i].trim()).split(' · ');
          options.push({ label: label.trim(), detail: rest.join(' · ').trim(), keys: move(i) });
        }
        // What it asks is the text just above the list. Points under the question, each starting with a
        // dot, are the note. The question is the nearest line that is not one of those points. Claude Code
        // leaves a blank line between a question and its points, so a blank line only ends the reading once
        // something other than a point has been read.
        const point = (l) => /^[·•*-]\s+/.test(l);
        const above = [];
        for (let i = first - 1; i >= 0 && above.length < 6; i--) {
          const l = lines[i].trim();
          if (drawing(lines[i]) && l) {
            if (above.length) break;
            continue;
          }
          if (!l) {
            if (above.length && !above.every(point)) break;
            continue;
          }
          if (!/^Welcome to Claude Code/i.test(l)) above.unshift(l);
        }
        const points = above.filter(point).map((l) => l.replace(/^[·•*-]\s+/, ''));
        const rest = above.filter((l) => !point(l));
        const title = (rest.pop() || points.shift() || 'Claude Code is asking').replace(/:$/, '');
        // Claude Code offers its fullscreen display in a new person's first sessions. The journey turns it
        // down for now, which changes nothing, and Claude Code offers it again in a terminal they can see.
        if (/fullscreen renderer/i.test(title)) {
          const yes = options.find((o) => /^yes/i.test(o.label));
          const no = options.find((o) => /^(no|not now)/i.test(o.label));
          if (yes && no) return { kind: 'display', id, yes: yes.keys, no: no.keys };
        }
        return { kind: 'choice', id, title, note: [...rest, ...points].join(' '), options };
      }
    }

    // A sign-in that carries on in the browser. Claude Code also takes a code pasted from that page.
    if (/paste code here|opening (your )?browser|sign in (with|to) your browser|browser didn.t open|claude\.ai\/oauth|console\.anthropic\.com\/oauth/i.test(all)) {
      return { kind: 'browser', id, code: /paste code here/i.test(all) };
    }

    // Something to read, which Enter carries on from.
    if (/press\s+enter|enter to continue/i.test(all)) {
      const body = text.map((l) => l.replace(/[\s.…]*(press\s+enter|enter to continue).*$/i, '').trim()).filter((l) => l && !/^Welcome to Claude Code/i.test(l));
      return { kind: 'info', id, title: (body[0] || 'Claude Code').replace(/:$/, ''), text: body.slice(1).join('\n'), keys: '\r' };
    }

    const yesNo = /\(y\/n\)|\[y\/n\]/i.test(all);
    const hints = /^(enter to (confirm|select)|esc to cancel)|·\s*esc to cancel$/i;
    return {
      kind: 'unknown',
      id,
      asking: yesNo || /enter to confirm|esc to cancel|\?\s*$/im.test(all),
      yesNo,
      text: text.filter((l) => !hints.test(l) && !/^Welcome to Claude Code/i.test(l)).slice(-12).join('\n'),
      status: text[text.length - 1].replace(/^[·✢✳✶✻✽*∷]\s*/, ''),
    };

    // An option is a short indented line, not a sentence of explanation.
    function isOption(l) {
      return /^\s+\S/.test(l) && l.trim().length <= 90 && !/[.:]$/.test(l.trim());
    }
  }

  // Whether Claude is in the middle of a turn, judged from the terminal's screen alone: Claude Code shows a
  // line such as "· Contemplating…" and says that Esc interrupts.
  function looksBusy(rows) {
    return rows.some((r) => /esc to interrupt/i.test(r) || /^\s*[·✢✳✶✻✽*]\s+\S+…/.test(r));
  }

  // The first message for the terminal that Get started opens. It is a new session, so it starts with the
  // instructions that the setup session wrote, which that session itself never ran under.
  function firstHello(j) {
    const name = j.name.trim() || 'the user';
    return `Claude Panels has just finished setting you up as ${name}'s chief of staff, and ${name} has pressed Get started. Read today's note in your journal if there is one. Then welcome them in two or three sentences that say what you know about their work. Finish by calling the panels needs_user tool with three replies, each a first thing you could do for them now, drawn from what your instructions say they need.`;
  }

  return { firstHello, trustKeys, readSetupScreen, looksBusy, writingSources, chosenSources, learnsWriting, HELP, SERVICES, SKILL, CONFIDENCE, WRITES_TO, WRITES_FOR, blank, neededKinds, reachRows, otherConnected, knownFolders, layout, portrait, actParts, buildBrief, listWords };
});
