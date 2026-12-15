// A stand-in for the app's back end, so the window can be opened in a plain browser to look at the design.
// preview.js loads this before the window's own code. Nothing here runs in the real app.
(() => {
  const fake = (window.fake = { data: null, exit: null, menu: {}, open: null, app: null, results: {}, writes: [], activity: {}, sessions: [], repos: [], tasks: [] });
  let nextPty = 1;
  const home = '/Users/sam';
  const settings = {
    fileMode: 'link', prompts: {}, defaultPrompts: {}, claudeCommand: 'claude', fontSize: 13, simple: {},
    fontFamily: 'JetBrains Mono', lineHeight: 1.1, letterSpacing: 0, theme: new URLSearchParams(location.search).get('theme') || 'claude',
    oddLayout: 'bottom', workspace: [], recentLocations: [`${home}/work/board-pack`, `${home}/code/panels`],
    harnesses: [
      { name: 'manage', path: `${home}/work/manage` },
      { name: 'cli', path: `${home}/code/cli` },
      { name: 'finance', path: `${home}/work/finance-data` },
      { name: 'web-app', path: `${home}/code/web-app` },
      { name: 'research', path: `${home}/work/research` },
    ],
    autoTitles: false, autoCVs: false, classicDisplay: false, titles: {}, defaultModel: '', defaultAdvisor: '', codeModeSessions: {},
    maxTerminals: 12, maxOpens: 4, home, appVersion: '0.12.0',
  };
  const on = (key) => (fn) => (fake[key] = fn);
  window.panelsApi = {
    startTerminal: async (opts) => {
      fake.started = opts; // what the last terminal was started with
      const id = nextPty++;
      return { id, sessionId: `s${opts.number}`, codeMode: false, repo: fake.repos.some((r) => opts.cwd.endsWith(r)) };
    },
    write: (id, data) => fake.writes.push([id, data]),
    resize: () => {},
    kill: (id) => (fake.killed ||= []).push(id),
    onData: on('data'),
    onExit: on('exit'),
    getSettings: async () => ({ ...settings }),
    setSettings: async (changes) => Object.assign(settings, changes),
    chooseFolder: async () => null,
    // A folder is there unless a check says it is new, and then only once the journey has made it.
    folderExists: async (dir) => !fake.folderIsNew || fake.madeFolder === dir,
    openFile: async (target) => {
      fake.opened = target;
    },
    listSessions: async () => fake.sessions,
    sessionActivity: async (ids) => Object.fromEntries(ids.map((id) => [id, fake.activity[id] || {}])),
    sessionMentions: async () => ({}),
    pickFiles: async () => [],
    pathForFile: () => '',
    isDir: async () => false,
    makeTitle: async () => null,
    getCVs: async () => ({}),
    suggestExpert: async () => null,
    // What a session did to a file: fake.changes maps a file's path to { before, after, created, edits }.
    sessionChanges: async (query) => {
      fake.asked = query;
      return (fake.changes || {})[query.file] || null;
    },
    copyReply: async () => ({ error: 'This is a preview.' }),
    checkUpdate: async () => null,
    runUpdate: async () => ({}),
    onUpdateAvailable: () => {},
    onUpdateProgress: () => {},
    onMenu: (name, fn) => (fake.menu[name] = fn),
    onOpenRequest: on('open'),
    openResult: (id, result) => (fake.results[id] = result),
    onAppRequest: on('app'),
    appResult: (id, result) => (fake.results[id] = result),
    // fake.tasks are the saved tasks and checks. One with `pending` is waiting for an answer. An answer is
    // kept in fake.answered, and an edit in fake.edited.
    listTasks: async () => fake.tasks,
    pendingTasks: async () => fake.tasks.filter((t) => t.pending),
    resolveTask: async (id, action) => {
      const t = fake.tasks.find((x) => x.id === id);
      (fake.answered ||= []).push([id, action]);
      if (t) t.pending = null;
      return { ...t, nextRunText: 'today at 10:10am' };
    },
    updateTask: async (id, details) => {
      fake.edited = [id, details];
      const t = fake.tasks.find((x) => x.id === id);
      if (t && details.check) t.check = { ...t.check, ...details.check };
    },
    removeTask: async () => ({}),
    onTasksDue: on('tasksDue'),
    onTasksChanged: on('tasksChanged'),
    onTaskStart: on('taskStart'),
    // The first-run journey. fake.reach is what Claude Code is said to have, and each action is recorded.
    // fake.ready says whether Claude Code is installed and signed in. Signing in makes it so.
    journeyReady: async () => fake.ready || { installed: true, signedIn: true },
    journeyClaudeSignIn: async () => {
      fake.claudeSignIn = (fake.claudeSignIn || 0) + 1;
      if (fake.ready && fake.signInWorks !== false) fake.ready = { installed: true, signedIn: true };
      return { ok: true };
    },
    journeyReach: async () => fake.reach || { connectors: [], apps: [], error: null },
    journeyFolder: async (dir) => (fake.madeFolder = dir.replace(/^~/, home)),
    journeySignIn: async (name) => {
      fake.signedIn = name;
      const c = (fake.reach?.connectors || []).find((x) => x.name === name);
      if (c) c.state = 'connected';
      return { ok: true };
    },
    journeyPlugin: async (details) => {
      fake.plugin = details;
      return fake.pluginResult || { ok: true };
    },
    onTasksRunning: on('tasksRunning'),
    // Try it on the save card: fake.tryResult is what the command is said to have printed.
    tryCheck: async (details) => {
      fake.tried = details;
      return fake.tryResult || { count: 0, text: '' };
    },
  };
})();
