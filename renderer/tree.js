// Works out the rows of the Sessions list at the side of the window, in order. It has no access to the
// page, so the tests in test/tree.test.js can run it with plain objects.
//
// Every open terminal is listed once, so nothing that is running can go missing from the list:
// - Jobs: a card for each job, with the sessions working on it under the card. A session that another
//   session in the job asked for help hangs under the one that asked.
// - Background: sessions with no panel on screen that are in no job.
// - On screen: the other terminals that have a panel.
// A terminal that owns a job is shown by its card. If another job also uses it, it is listed there too.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PanelsTree = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const byNumber = (a, b) => a.number - b.number;

  // panels: [{ number, cwd, inBackground, openedBy, agents, ask }]
  // jobs: [{ id, owner, members: Set, parents: Map, scheduled }]
  function buildTree(panels, jobs) {
    const open = panels.filter((p) => p.cwd);
    const find = (n) => open.find((p) => p.number === n);
    const membersOf = (job) => [...job.members].map(find).filter((p) => p && p.number !== job.owner);
    const nodes = [];
    const placed = new Set(); // terminals that already have a row or a card

    // A row for a terminal, with its subagents under it. A terminal in two jobs is listed under each, so
    // its key starts with the job's key. Its line is lit while a question from whoever it hangs under is
    // open. Under a job's card, a question from the owner or from another member of the job counts.
    const addPanel = (p, depth, parent, kind, prefix = '', job = null, asker = null) => {
      const key = prefix + 'p' + p.number;
      const from = p.ask && p.ask.open ? p.ask.from : null;
      const lit = from != null && (from === asker || Boolean(job && asker === job.owner && job.members.has(from)));
      nodes.push({ key, kind, depth, parent, panel: p, job, lit });
      placed.add(p.number);
      for (const a of p.agents || []) {
        nodes.push({ key: `${prefix}a${p.number}:${a.id || a.description}`, kind: 'agent', depth: depth + 1, parent: key, agent: a, panel: p });
      }
      return key;
    };
    const group = (id, text) => nodes.push({ key: 'g:' + id, kind: 'group', depth: 0, parent: null, text });

    // A job gets a card when its owner is open and it has sessions. A scheduled task's job has a card from
    // the start, because its own terminal does the work.
    const cards = jobs.filter((j) => find(j.owner) && (membersOf(j).length || j.scheduled));
    const inJob = new Set(cards.flatMap((j) => membersOf(j).map((p) => p.number)));
    const owners = [...new Set(cards.map((j) => j.owner))].sort((a, b) => a - b);

    // Background sessions that are in no job hang under the terminal that opened them, if it is listed.
    const loose = open.filter((p) => p.inBackground && !inJob.has(p.number) && !owners.includes(p.number));
    const looseUnder = (n) => loose.filter((c) => c.openedBy === n && c.number !== n).sort(byNumber);

    if (cards.length) group('jobs', 'Jobs');
    for (const ownerNumber of owners) {
      const owner = find(ownerNumber);
      placed.add(ownerNumber);
      cards
        .filter((j) => j.owner === ownerNumber)
        .sort((a, b) => a.id - b.id)
        .forEach((job, i) => {
          const key = 'j' + job.id;
          nodes.push({ key, kind: 'job', depth: 0, parent: null, panel: owner, job });
          // The owner's own subagents and loose sessions go under its first job.
          if (i === 0) {
            for (const a of owner.agents || []) {
              nodes.push({ key: `a${owner.number}:${a.id || a.description}`, kind: 'agent', depth: 1, parent: key, agent: a, panel: owner });
            }
            for (const c of looseUnder(ownerNumber)) addPanel(c, 1, key, 'session', '', null, ownerNumber);
          }
          // Members in the order they joined, so rows keep their place.
          const members = membersOf(job);
          const listed = new Set(members.map((m) => m.number));
          const askerOf = (m) => {
            const n = job.parents && job.parents.get(m.number);
            return n && n !== m.number && listed.has(n) ? n : null;
          };
          const done = new Set();
          const addMember = (m, depth, parentKey, asker) => {
            if (done.has(m.number)) return;
            done.add(m.number);
            const k = addPanel(m, depth, parentKey, 'session', key + ':', job, asker);
            for (const c of members) if (askerOf(c) === m.number) addMember(c, depth + 1, k, m.number);
          };
          for (const m of members) if (!askerOf(m)) addMember(m, 1, key, job.owner);
          for (const m of members) addMember(m, 1, key, job.owner); // anything left over, for example two that asked each other
        });
    }

    // Everything else. A background session goes under the terminal that opened it when that terminal is
    // listed here too. Otherwise it is listed by itself.
    const rest = open.filter((p) => !placed.has(p.number)).sort(byNumber);
    const hangs = (p) => p.inBackground && rest.some((o) => o.number === p.openedBy && o.number !== p.number && !hangs(o));
    const roots = rest.filter((p) => !hangs(p));
    const addRoot = (p) => {
      const key = addPanel(p, 0, null, p.inBackground ? 'session' : 'coord');
      for (const c of rest) if (c.openedBy === p.number && hangs(c)) addPanel(c, 1, key, 'session', '', null, p.number);
    };
    const background = roots.filter((p) => p.inBackground);
    const onScreen = roots.filter((p) => !p.inBackground);
    if (background.length) {
      group('background', 'Background');
      background.forEach(addRoot);
    }
    if (onScreen.length) {
      group('screen', 'On screen');
      onScreen.forEach(addRoot);
    }
    return nodes;
  }

  return { buildTree };
});
