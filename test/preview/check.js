// Clicks through the main actions in the app's window, in a plain browser with a stand-in back end, and
// prints PASS or FAIL for each one. It needs Playwright, as preview.js does:
//   npm install --no-save playwright && npx playwright install chromium
//   node test/preview/check.js
const path = require('path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '../..');
(async () => {
  const browser = await chromium.launch();
  const tab = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const problems = [];
  tab.on('pageerror', (e) => problems.push(`error: ${e.message}`));
  tab.on('console', (m) => m.type() === 'error' && problems.push(`console: ${m.text()}`));
  await tab.addInitScript({ path: path.join(root, 'test/preview/fake-api.js') });
  await tab.goto(`file://${root}/renderer/index.html`);
  await tab.waitForTimeout(500);
  let failed = 0;
  const say = (name, ok, extra = '') => {
    if (!ok) failed++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`);
  };

  // Nick's case: two coordinating terminals that are each in the other's job.
  await tab.evaluate(async () => {
    const home = '/Users/sam';
    const open = async (dir, harnessName) => { const p = addPanel(); await launch(p, dir, { harnessName, title: harnessName }); return p; };
    const p1 = await open(`${home}/work/manage`, 'manage');
    const p2 = await open(`${home}/work/manage`, 'manage');
    await fake.open('a', { from: 1, folder: `${home}/code/cli`, harnessName: 'cli', task: 'x', background: true, job: 'Job A' });
    await fake.open('b', { from: 2, folder: `${home}/code/web-app`, harnessName: 'web-app', task: 'y', background: true, job: 'Job B' });
    const jobA = [...jobs.values()].find((j) => j.title === 'Job A');
    const jobB = [...jobs.values()].find((j) => j.title === 'Job B');
    jobA.members.add(2); // terminal 1 messaged terminal 2
    jobB.members.add(1); // terminal 2 messaged terminal 1
    window.p5 = await open(`${home}/work/research`, 'research');
    setFocus(p1);
    toggleSidebar(true);
    drawStatusLine();
  });
  await tab.waitForTimeout(700);
  const rows = await tab.evaluate(() => [...document.querySelectorAll('.tree-row')].filter((r) => r.style.opacity !== '0').map((r) => r.dataset.key));
  say('both job cards and every terminal are listed', ['j1', 'j2', 'j1:p3', 'j2:p4', 'j1:p2', 'j2:p1', 'p5'].every((k) => rows.includes(k)), rows.join(' '));

  // Terminal 5 asks to read terminal 3, which is in a closed job.
  const gate = tab.evaluate(() => new Promise((resolve) => { fake.app('g1', 'gate', { from: 5, to: '3', tool: 'mcp__panels__read_session' }); const t = setInterval(() => fake.results.g1 && (clearInterval(t), resolve(fake.results.g1)), 50); }));
  await tab.waitForTimeout(400);
  say('a request to use a closed job shows as a card', await tab.locator('.dock .ask-card.access').count() === 1);
  say('the status line counts it', (await tab.locator('.status-item.asking').getAttribute('aria-label')) === '1 needs you');
  say('the strip counts it too', (await tab.locator('#needs-count').innerText()) === '1');
  await tab.locator('.status-item.asking').click();
  await tab.waitForTimeout(200);
  say('clicking the count opens the larger window', await tab.locator('#review-dialog[open] .review-title').count() === 1, await tab.locator('#review-dialog .review-title').innerText());
  await tab.locator('#review-dialog .btn.primary').click();
  say('Allow answers the request', (await gate).decision === 'allow');
  await tab.waitForTimeout(300);
  say('the window closes when nothing is left', await tab.locator('#review-dialog[open]').count() === 0);
  say('the card goes away', await tab.locator('.dock').count() === 0);

  // Terminal 3 shows a draft with the show_draft tool, and the tool waits for the answer.
  const showDraft = (id, waitMs = 20000, other = {}) =>
    tab.evaluate(([id, waitMs, other]) => new Promise((resolve) => {
      const draft = { title: 'Email to Priya about the numbers', text: 'Hi Priya,\n\nThe numbers are ready.', details: [{ label: 'To', value: 'Priya Shah' }, { label: 'Subject', value: 'Third quarter numbers' }], action: 'Send', other: 'Save as a draft', ...other };
      fake.app(id, 'draft', { from: 3, draft, waitMs });
      const t = setInterval(() => fake.results[id] && (clearInterval(t), resolve(fake.results[id])), 50);
    }), [id, waitMs, other]);
  let draft = showDraft('d1');
  await tab.waitForTimeout(300);
  say('a draft shows as a card with its title', (await tab.locator('.dock .ask-title').innerText()) === 'Email to Priya about the numbers');
  say('the card has the draft\'s two buttons', (await tab.locator('.dock .ask-choices .btn').allInnerTexts()).join('|') === 'Send|Save as a draft');
  say('the terminal that sent it is marked Needs you', await tab.locator('.tree-row[data-key="j1:p3"] .mark.asking[data-kind="approve"]').count() === 1);
  await tab.locator('.dock .head-btn').click();
  await tab.waitForTimeout(200);
  say('the larger window shows the whole text in a box you can type in', (await tab.locator('#review-dialog .draft-text').inputValue()) === 'Hi Priya,\n\nThe numbers are ready.');
  say('and its details', (await tab.locator('#review-dialog .draft-detail').evaluateAll((n) => n.map((i) => i.value))).join('|') === 'Priya Shah|Third quarter numbers');
  say('before any change it says the text can be changed', (await tab.locator('#review-dialog .draft-hint').innerText()) === 'Click the text to change it.');
  await tab.locator('#review-dialog .draft-text').fill('Hi Priya,\n\nThe numbers are ready, in 1 file.');
  await tab.locator('#review-dialog .draft-text').press('1');
  await tab.locator('#review-dialog .draft-text').press('ArrowLeft');
  await tab.waitForTimeout(1200);
  say('typing a number in the text does not press a button', await tab.locator('#review-dialog[open] .draft-text').count() === 1);
  say('the text keeps the cursor while the window checks for new requests', await tab.evaluate(() => document.activeElement?.className) === 'draft-text');
  say('after a change it says Claude will use your version', (await tab.locator('#review-dialog .draft-hint').innerText()).startsWith('Claude will use your version.'));
  await tab.locator('#review-dialog .review-choices .btn.primary').click();
  let answer = (await draft).answer;
  say('Send gives Claude the changed text', answer?.action === 'Send' && answer.changed === true && answer.text === 'Hi Priya,\n\nThe numbers are ready, in 1 file.1', JSON.stringify(answer));
  await tab.waitForTimeout(300);
  say('the window closes and the card goes away', (await tab.locator('#review-dialog[open]').count()) + (await tab.locator('.dock').count()) === 0);

  draft = showDraft('d2');
  await tab.waitForTimeout(300);
  await tab.locator('.dock .head-btn').click();
  const writesBefore = await tab.evaluate(() => fake.writes.length);
  await tab.locator('#review-dialog .draft-say').fill('Make it shorter');
  await tab.locator('#review-dialog .draft-say').press('Enter');
  answer = (await draft).answer;
  await tab.waitForTimeout(300);
  say('that press of Return does not reach any terminal', await tab.evaluate((n) => fake.writes.length - n, writesBefore) === 0);
  say('saying what to change goes back to Claude in the user\'s words', answer?.say === 'Make it shorter' && answer.changed === false && !answer.action, JSON.stringify(answer));

  draft = showDraft('d3');
  await tab.waitForTimeout(300);
  await tab.locator('.dock .head-btn').click();
  await tab.keyboard.press('2');
  answer = (await draft).answer;
  say('pressing 2 chooses the second button', answer?.action === 'Save as a draft' && answer.changed === false, JSON.stringify(answer));

  // A call that Claude Code cancels stops asking. Its card goes away by itself.
  draft = showDraft('d4', 200);
  await tab.waitForTimeout(500);
  say('a wait that runs out answers without an answer', Boolean((await draft).id) && !(await draft).answer);
  await tab.evaluate(() => (drafts[0].until = 0));
  await tab.waitForTimeout(1300);
  say('a draft that nobody is waiting for goes away', await tab.evaluate(() => drafts.length) === 0 && await tab.locator('.dock').count() === 0);

  // Pressing Esc in the terminal stops Claude. The terminal was working and now is not, so the draft goes.
  await tab.evaluate(() => (fake.activity.s3 = { working: true }));
  draft = showDraft('d5', 20000);
  await tab.waitForTimeout(3500);
  say('a draft stays while its terminal is working', await tab.locator('.dock .ask-title').count() === 1);
  await tab.evaluate(() => (fake.activity.s3 = {}));
  await tab.waitForTimeout(9500);
  say('a draft goes away when its terminal stops without an answer', await tab.evaluate(() => drafts.length) === 0 && await tab.locator('.dock').count() === 0);

  // A second draft marks what changed since the one you asked to have changed.
  const sayToDraft = async (words) => {
    await tab.locator('.dock .head-btn').click();
    await tab.locator('#review-dialog .draft-say').fill(words);
    await tab.locator('#review-dialog .draft-say').press('Enter');
    await tab.waitForTimeout(300);
  };
  draft = showDraft('m1');
  await tab.waitForTimeout(300);
  await tab.locator('.dock .head-btn').click();
  say('a first draft has no marks', await tab.locator('#review-dialog .draft-top').count() === 0 && await tab.locator('#review-dialog textarea.draft-text').count() === 1);
  await tab.keyboard.press('Escape');
  await sayToDraft('Call them figures, and mention the board pack');
  const second = { text: 'Hi Priya,\n\nThe figures are ready for the board pack.', details: [{ label: 'To', value: 'Priya Shah' }, { label: 'Subject', value: 'Figures for the board pack' }] };
  draft = showDraft('m2', 20000, second);
  await tab.waitForTimeout(300);
  await tab.locator('.dock .head-btn').click();
  await tab.waitForTimeout(200);
  const marksNow = () => tab.evaluate(() => ({ del: [...document.querySelectorAll('#review-dialog .draft-marks del')].map((n) => n.textContent), ins: [...document.querySelectorAll('#review-dialog .draft-marks ins')].map((n) => n.textContent), all: document.querySelector('#review-dialog .draft-marks')?.textContent }));
  let m = await marksNow();
  say('a second draft strikes through the words that went and highlights the new ones', JSON.stringify(m.del) === '["numbers"]' && JSON.stringify(m.ins) === '["figures"," for the board pack"]', JSON.stringify(m));
  say('the line above it says what the marks are', (await tab.locator('#review-dialog .draft-top').innerText()).startsWith('What changed since the draft before'));
  say('a detail that changed is highlighted, and its tip says what it was', (await tab.locator('#review-dialog .draft-detail.changed').evaluateAll((n) => n.map((i) => `${i.getAttribute('aria-label')}: ${i.title}`))).join('|') === 'Subject: Was: Third quarter numbers');
  await tab.locator('#review-dialog .draft-top .link-btn').click();
  say('Hide the marks shows the plain text in the box you can type in', (await tab.locator('#review-dialog textarea.draft-text').inputValue()) === second.text && (await tab.locator('#review-dialog .draft-top .link-btn').innerText()) === 'Show what changed');
  await tab.locator('#review-dialog .draft-top .link-btn').click();
  await tab.locator('#review-dialog .draft-marks').click();
  await tab.waitForTimeout(150);
  say('clicking the marked text gives the box to type in, with the cursor in it', await tab.evaluate(() => document.activeElement?.tagName === 'TEXTAREA' && document.activeElement.classList.contains('draft-text')));
  await tab.locator('#review-dialog textarea.draft-text').fill('Hi Priya,\n\nThe figures are ready for the board.');
  await tab.locator('#review-dialog .draft-top .link-btn').click();
  m = await marksNow();
  say('the marks follow what you type', JSON.stringify(m.ins) === '["figures"," for the board"]', JSON.stringify(m));
  await tab.locator('#review-dialog .review-choices .btn.primary').click();
  answer = (await draft).answer;
  say('Send gives Claude the text without any marks', answer?.action === 'Send' && answer.text === 'Hi Priya,\n\nThe figures are ready for the board.', JSON.stringify(answer));
  await tab.waitForTimeout(300);

  // An approved draft is finished, so the next draft from that terminal starts afresh.
  draft = showDraft('m3', 20000, { text: 'Hi Priya,\n\nThe figures are ready for the board, and for you.' });
  await tab.waitForTimeout(300);
  await tab.locator('.dock .head-btn').click();
  say('after you approve a draft, the next one has no marks', await tab.locator('#review-dialog .draft-top').count() === 0);
  await tab.keyboard.press('Escape');
  await sayToDraft('Write about something else');
  draft = showDraft('m4', 20000, { text: 'Dear all,\n\nThe office is closed on Friday for the move.' });
  await tab.waitForTimeout(300);
  await tab.locator('.dock .head-btn').click();
  say('a draft that keeps little of the one before has no marks', await tab.locator('#review-dialog .draft-top').count() === 0 && await tab.locator('#review-dialog textarea.draft-text').count() === 1);
  await tab.locator('#review-dialog .review-choices .btn.primary').click();
  await draft;
  await tab.waitForTimeout(300);

  // A draft that went away because you pressed Esc is still the one the next draft is compared with,
  // because you may have typed what to change in the terminal itself.
  draft = showDraft('m5');
  await tab.waitForTimeout(300);
  await tab.evaluate(() => fake.app('m5-drop', 'draft-drop', { from: 3, id: drafts[0].id }));
  await tab.waitForTimeout(300);
  draft = showDraft('m6', 20000, { text: 'Hi Priya,\n\nThe numbers are ready today.' });
  await tab.waitForTimeout(300);
  await tab.locator('.dock .head-btn').click();
  await tab.waitForTimeout(200);
  m = await marksNow();
  say('a draft shown after one that went away still marks what changed', JSON.stringify(m.ins) === '[" today"]' && m.del.length === 0, JSON.stringify(m));
  await tab.locator('#review-dialog .review-choices .btn.primary').click();
  await draft;
  await tab.waitForTimeout(300);

  // A draft that is a document is laid out as a page, with what changed marked on it.
  const paperBefore = ['# Board paper', '', '## Results', '', 'Revenue saw an uplift of 6% in the third quarter. Costs were level.', '', '## Regions', '', 'The North includes a one-off contract.', '', 'The South was flat.', '', 'The West grew by 3%.', '', 'The East opened in May.', '', 'Headcount stayed at 212.', '', '## Outlook', '', '- the October payroll run', '- the renewal of the **Northern** contract', '', 'We will keep the board informed as things develop over the coming weeks.'].join('\n');
  const paperAfter = paperBefore.replace('saw an uplift of', 'rose by').replace('contract.', 'contract, shown on its own line.').replace('**Northern** contract', '**Northern** contract in November').replace('We will keep the board informed as things develop over the coming weeks.', 'The board should decide in January whether to renew.');
  const paper = { title: 'Board paper, section 2', kind: 'document', path: '/Users/sam/Documents/Board paper.md', details: [], action: 'Save', other: '' };
  const page = () => tab.evaluate(() => ({
    count: document.querySelector('#review-dialog .doc-count')?.textContent || '',
    now: [...document.querySelectorAll('#review-dialog .doc-in .now ins')].map((n) => n.textContent),
    ins: document.querySelectorAll('#review-dialog .doc-in ins').length,
    del: document.querySelectorAll('#review-dialog .doc-in del').length,
    folds: [...document.querySelectorAll('#review-dialog .doc-fold')].map((n) => n.textContent),
    blocks: document.querySelectorAll('#review-dialog .doc-in p, #review-dialog .doc-in li, #review-dialog .doc-in .doc-h1, #review-dialog .doc-in .doc-h2').length,
    tools: document.querySelector('#review-dialog .doc-tools')?.textContent || '',
  }));
  draft = showDraft('p1', 20000, { ...paper, text: paperAfter, before: paperBefore });
  await tab.waitForTimeout(300);
  say('a document\'s card shows its words without the marks Markdown uses', !(await tab.locator('.dock .ask-text').innerText()).includes('#') && !(await tab.locator('.dock .ask-text').innerText()).includes('**'));
  await tab.locator('.dock .head-btn').click();
  await tab.waitForTimeout(200);
  say('a document is laid out as a page, with its file above it', (await tab.locator('#review-dialog .doc-h1').innerText()) === 'Board paper' && (await tab.locator('#review-dialog .doc-path').innerText()) === '~/Documents/Board paper.md' && await tab.locator('#review-dialog .doc-in strong').count() === 1);
  let pg = await page();
  say('it counts the changes and highlights the one you are on', pg.count === 'Change 1 of 4' && JSON.stringify(pg.now) === '["rose by"]', JSON.stringify(pg));
  say('the part that did not change folds into one line', JSON.stringify(pg.folds) === '["3 paragraphs, not changed"]', JSON.stringify(pg.folds));
  await tab.locator('#review-dialog .doc-tools .btn').nth(1).click();
  pg = await page();
  say('the arrow moves to the next change', pg.count === 'Change 2 of 4' && JSON.stringify(pg.now) === '[", shown on its own line"]', JSON.stringify(pg));
  await tab.locator('#review-dialog .doc-tools .btn').nth(0).click();
  await tab.locator('#review-dialog .doc-tools .btn').nth(0).click();
  pg = await page();
  say('before the first change comes the last one, a paragraph that was rewritten', pg.count === 'Change 4 of 4' && await tab.locator('#review-dialog .doc-in p.whole.now').count() === 1 && (await tab.locator('#review-dialog .doc-note').innerText()).startsWith('This paragraph was rewritten.'));
  await tab.locator('#review-dialog .doc-note .link-btn').click();
  say('Show what it replaced shows the old paragraph struck through', (await tab.locator('#review-dialog .doc-in p.gone').innerText()) === 'We will keep the board informed as things develop over the coming weeks.');
  pg = await page();
  await tab.locator('#review-dialog .doc-fold').click();
  const opened = await page();
  say('clicking the folded line opens it', opened.folds.length === 0 && opened.blocks === pg.blocks + 3, `${pg.blocks} to ${opened.blocks}`);
  await tab.locator('#review-dialog .doc-tools .link-btn').click();
  pg = await page();
  say('Hide the marks shows the whole page clean', pg.ins === 0 && pg.del === 0 && pg.count === '' && pg.tools === 'Show what changed', JSON.stringify(pg));
  await tab.locator('#review-dialog .doc-tools .link-btn').click();
  await tab.locator('#review-dialog .doc-in p', { hasText: 'The South was flat.' }).click();
  say('clicking a paragraph gives a box with that paragraph in it', (await tab.locator('#review-dialog textarea.doc-edit').inputValue()) === 'The South was flat.');
  await tab.locator('#review-dialog textarea.doc-edit').fill('The South was flat, at £1.1m.');
  await tab.locator('#review-dialog .review-title').click();
  await tab.waitForTimeout(200);
  pg = await page();
  say('what you typed goes into the page and is marked as a change', pg.count.endsWith('of 5') && (await tab.locator('#review-dialog .draft-hint').innerText()).startsWith('Claude will use your version.'), JSON.stringify(pg));
  await tab.locator('#review-dialog .review-choices .btn.primary').click();
  answer = (await draft).answer;
  say('Save gives Claude the document with your change in it', answer?.action === 'Save' && answer.changed === true && answer.text === paperAfter.replace('The South was flat.', 'The South was flat, at £1.1m.'), JSON.stringify(answer).slice(0, 200));
  await tab.waitForTimeout(300);

  // With nothing to compare it with, a document is a plain page.
  draft = showDraft('p2', 20000, { ...paper, text: paperAfter });
  await tab.waitForTimeout(300);
  await tab.locator('.dock .head-btn').click();
  pg = await page();
  say('a document with nothing to compare it with has no marks and no counter', pg.ins === 0 && pg.tools === '' && pg.blocks > 8, JSON.stringify(pg));
  await tab.locator('#review-dialog .review-choices .btn.primary').click();
  await draft;
  await tab.waitForTimeout(300);

  // A whole section that did not change folds away with its heading.
  const sections = ['# Paper', '', '## First', '', 'One two three four.', '', '## Second', '', 'Second one.', '', 'Second two.', '', 'Second three.', '', '## Third', '', 'Third one.', '', 'Third two.', '', '## Last', '', 'Seven eight nine ten.'].join('\n');
  draft = showDraft('p4', 20000, { ...paper, text: sections.replace('four', 'five').replace('ten', 'eleven'), before: sections });
  await tab.waitForTimeout(300);
  await tab.locator('.dock .head-btn').click();
  pg = await page();
  say('a section that did not change folds away with its heading', JSON.stringify(pg.folds) === '["5 paragraphs and 1 heading, not changed"]', JSON.stringify(pg.folds));
  await tab.locator('#review-dialog .review-choices .btn.primary').click();
  await draft;
  await tab.waitForTimeout(300);

  // A document that keeps little of the old one is shown clean, with the old one a click away.
  draft = showDraft('p3', 20000, { ...paper, text: '# Board paper\n\nEverything here was written again from nothing at all.\n\nNot one sentence survived the second attempt.', before: paperBefore });
  await tab.waitForTimeout(300);
  await tab.locator('.dock .head-btn').click();
  pg = await page();
  say('a document that was mostly rewritten says so and has no marks', pg.tools === 'Mostly rewrittenShow the version before' && pg.ins === 0, JSON.stringify(pg));
  await tab.locator('#review-dialog .doc-tools .link-btn').click();
  say('Show the version before shows the old document', (await tab.locator('#review-dialog .doc-in').innerText()).includes('Headcount stayed at 212.') && (await tab.locator('#review-dialog .doc-tools').innerText()).startsWith('The version before'));
  await tab.locator('#review-dialog .review-choices .btn.primary').click();
  await draft;
  await tab.waitForTimeout(300);

  // A terminal shows what it finished with the show_result tool. The tool does not wait.
  const who = await tab.evaluate(() => {
    const own = panels.find((p) => p.running && !p.openedBy && p !== focused);
    const opened = panels.find((p) => p.running && p.openedBy);
    return { own: own.number, cwd: own.cwd, pty: own.ptyId, session: own.sessionId, opened: opened ? opened.number : null };
  });
  const showResult = (id, from) =>
    tab.evaluate(([id, from]) => new Promise((resolve) => {
      const result = { title: 'The third quarter numbers are with Priya', made: [{ name: 'Q3 summary.xlsx', note: 'Board pack folder', path: 'out/Q3 summary.xlsx', url: '' }, { name: 'Email to Priya Shah', note: 'Sent at 14:02', path: '', url: '' }], checked: ['The totals match the ledger export.'], notDone: ['Headcount is from the September payroll run.'] };
      fake.app(id, 'result', { from, result });
      const t = setInterval(() => fake.results[id] && (clearInterval(t), resolve(fake.results[id])), 50);
    }), [id, from]);
  let shown = await showResult('s1', who.own);
  await tab.waitForTimeout(200);
  say('a result is taken at once and shows as a card', shown.quiet === false && (await tab.locator('.dock .ask-card.result .ask-title').innerText()) === 'The third quarter numbers are with Priya', JSON.stringify(shown));
  say('its card carries the mark for finished', await tab.locator('.dock .ask-card.result .mark.done').count() === 1);
  say('the card names what was made and what is not done', (await tab.locator('.dock .ask-card.result .ask-text').allInnerTexts()).join('|') === 'Q3 summary.xlsx, Email to Priya Shah|Not done: Headcount is from the September payroll run.');
  say('a result is not counted as something that needs you', await tab.evaluate(() => attentionItems().length) === 0 && !(await tab.locator('#needs-count').isVisible()));
  await tab.locator('.dock .head-btn').click();
  await tab.waitForTimeout(200);
  say('the larger window lists what was made, checked and not done', (await tab.locator('#review-dialog .review-label').allInnerTexts()).join('|') === 'Made|Checked|Not done' && await tab.locator('#review-dialog .result-row').count() === 2);
  say('only a thing with a path or a link has an Open button', await tab.locator('#review-dialog .result-row .btn').count() === 1);
  await tab.locator('#review-dialog .result-row .btn').click();
  say('Open opens the file, from the terminal\'s folder', await tab.evaluate(() => fake.opened) === `${who.cwd}/out/Q3 summary.xlsx`, await tab.evaluate(() => fake.opened));
  const before = await tab.evaluate(() => fake.writes.length);
  await tab.locator('#review-dialog .draft-say').fill('The October payroll run is out now');
  await tab.locator('#review-dialog .draft-say').press('Enter');
  await tab.waitForTimeout(400);
  const typed = await tab.evaluate((n) => fake.writes.slice(n), before);
  say('saying what is missing types it into that terminal and presses Return', JSON.stringify(typed) === JSON.stringify([[who.pty, 'The October payroll run is out now'], [who.pty, '\r']]), JSON.stringify(typed));
  say('the result then goes away', (await tab.locator('#review-dialog[open]').count()) + (await tab.locator('.dock').count()) === 0);

  await showResult('s2', who.own);
  await tab.waitForTimeout(200);
  await tab.locator('.dock .head-btn').click();
  await tab.keyboard.press('1');
  await tab.waitForTimeout(200);
  say('pressing 1 says it looks right, and it goes away', await tab.evaluate((n) => results.length === 0 && panels.find((p) => p.number === n).result.ok === true, who.own));

  // From a result, a text document can be shown as a page with what that terminal changed marked on it.
  const paperFile = `${who.cwd}/Board paper.md`;
  await tab.evaluate(([file, before, after, from]) => {
    fake.changes = { [file]: { before, after, created: false, edits: 3 } };
    // The saved session has changes to three of these four files. Plain.txt was changed by a command.
    fake.activity[panels.find((p) => p.number === from).sessionId] = { changed: [file, '/Users/sam/Notes.txt', '/Users/sam/chart.ts'] };
    fake.app('s5', 'result', { from, result: { title: 'The board paper is tightened', made: [{ name: 'Board paper.md', note: '', path: 'Board paper.md', url: '' }, { name: 'Notes.txt', note: '', path: '/Users/sam/Notes.txt', url: '' }, { name: 'Plain.txt', note: '', path: '/Users/sam/Plain.txt', url: '' }, { name: 'chart.ts', note: '', path: '/Users/sam/chart.ts', url: '' }], checked: [], notDone: [] } });
  }, [paperFile, paperBefore, paperAfter, who.own]);
  await tab.waitForTimeout(2600);
  await tab.locator('.dock .head-btn').click();
  await tab.waitForTimeout(200);
  say('a text document has a Changes button when its changes are on record, and a code file never does', (await tab.locator('#review-dialog .result-row').evaluateAll((rows) => rows.map((r) => [...r.querySelectorAll('.btn')].map((b) => b.textContent).join('+')))).join('|') === 'Changes+Open|Changes+Open|Open|Open');
  await tab.locator('#review-dialog .result-row .btn', { hasText: 'Changes' }).first().click();
  await tab.waitForTimeout(300);
  const asked = await tab.evaluate(() => fake.asked);
  say('Changes asks for what changed since your last message to that terminal', asked.file === paperFile && asked.sessionId === who.session && asked.lastTurn === true, JSON.stringify(asked));
  const shownDoc = () => tab.evaluate(() => ({
    open: document.getElementById('doc-dialog').open,
    count: document.querySelector('#doc-dialog .doc-count')?.textContent || '',
    now: [...document.querySelectorAll('#doc-dialog .doc-in .now ins')].map((n) => n.textContent),
    path: document.querySelector('#doc-dialog .doc-path')?.textContent,
    head: document.querySelector('#doc-dialog .review-head')?.textContent,
    can: document.querySelectorAll('#doc-dialog .doc-can').length,
  }));
  let dv = await shownDoc();
  say('the document opens as a page with its changes counted', dv.open && dv.count === 'Change 1 of 4' && JSON.stringify(dv.now) === '["rose by"]' && dv.path.endsWith('/Board paper.md'), JSON.stringify(dv));
  await tab.locator('#doc-dialog .doc-tools .btn').nth(1).click();
  dv = await shownDoc();
  say('its arrows move between the changes', dv.count === 'Change 2 of 4', JSON.stringify(dv));
  await tab.locator('#doc-dialog .doc-in p').first().click();
  say('the page cannot be typed in, because the changes are already made', dv.can === 0 && await tab.locator('#doc-dialog textarea').count() === 0);
  const wroteSoFar = await tab.evaluate(() => fake.writes.length);
  await tab.locator('#doc-dialog .draft-say').fill('Put the second sentence back');
  await tab.locator('#doc-dialog .draft-say').press('Enter');
  await tab.waitForTimeout(400);
  say('saying what to change tells that terminal which document it is about', JSON.stringify(await tab.evaluate((n) => fake.writes.slice(n), wroteSoFar)) === JSON.stringify([[who.pty, 'About Board paper.md: Put the second sentence back'], [who.pty, '\r']]) && !(await shownDoc()).open);
  await tab.locator('#review-dialog .result-row .btn', { hasText: 'Changes' }).nth(1).click();
  await tab.waitForTimeout(300);
  say('a document with nothing on record says so and opens no page', !(await shownDoc()).open && (await tab.locator('.opened-notice .note-head').last().innerText()).startsWith('Nothing to show'));
  await tab.evaluate(([file, after]) => (fake.changes[file] = { before: '', after, created: true, edits: 1 }), ['/Users/sam/Notes.txt', paperAfter]);
  await tab.locator('#review-dialog .result-row .btn', { hasText: 'Changes' }).nth(1).click();
  await tab.waitForTimeout(300);
  dv = await shownDoc();
  say('a document the terminal created shows as a plain page marked New', dv.open && dv.count === '' && dv.head.endsWith('New') && await tab.locator('#doc-dialog .doc-in ins').count() === 0, JSON.stringify(dv));
  await tab.keyboard.press('Escape');
  await tab.waitForTimeout(200);
  say('Esc closes the page and leaves the result open behind it', !(await shownDoc()).open && await tab.locator('#review-dialog[open] .result-row').count() === 4);
  await tab.keyboard.press('1');
  await tab.waitForTimeout(200);
  await tab.evaluate((s) => (fake.activity[s] = {}), who.session);

  // A terminal that showed no result still lists the documents it changed, under Files in its row.
  await tab.evaluate(([session, file]) => {
    fake.activity[session] = { line: 'I tightened the paper.', changed: ['/Users/sam/code/app.ts', '/Users/sam/Notes.txt', file], tools: [{ label: 'Files', detail: 'Read 2 · changed 3', commands: ['edit Board paper.md'], open: false }, { label: 'Tests', detail: 'Ran tests once', commands: [], open: false }] };
  }, [who.session, paperFile]);
  await tab.waitForTimeout(2600);
  // Clicking a row also goes to its terminal, so the terminal in use is put back afterwards.
  const inUse = await tab.evaluate(() => focused.number);
  await tab.locator(`.tree-row[data-number="${who.own}"]`).first().click();
  await tab.waitForTimeout(300);
  say('an open row lists the text documents its terminal changed, newest first, under Files', (await tab.locator('.map-more .map-doc .k').allInnerTexts()).join('|') === 'Board paper.md|Notes.txt' && (await tab.locator('.map-more > *').evaluateAll((n) => n.map((x) => x.className.split(' ')[0]))).join(' ') === 'map-line map-trow map-doc map-doc map-trow');
  await tab.locator('.map-more .map-doc').first().click();
  await tab.waitForTimeout(300);
  const askedRow = await tab.evaluate(() => fake.asked);
  say('clicking one opens it as a page with its changes', askedRow.file === paperFile && askedRow.lastTurn === true && (await shownDoc()).count === 'Change 1 of 4', JSON.stringify(askedRow));
  await tab.keyboard.press('Escape');
  await tab.evaluate(([s, n]) => {
    fake.activity[s] = {};
    expandedKey = null;
    showPanel(panels.find((p) => p.number === n));
    drawSidebar();
  }, [who.session, inUse]);
  await tab.waitForTimeout(300);

  // Carrying on in that terminal makes the result old, so it goes away by itself.
  await tab.evaluate((s) => (fake.activity[s] = { working: true }), who.session);
  await showResult('s3', who.own);
  await tab.waitForTimeout(3500);
  await tab.evaluate((s) => (fake.activity[s] = {}), who.session);
  await tab.waitForTimeout(3500);
  say('a result stays after its terminal finishes the turn', await tab.locator('.dock .ask-card.result').count() === 1);
  await tab.evaluate((s) => (fake.activity[s] = { working: true }), who.session);
  await tab.waitForTimeout(3500);
  say('a result goes away when its terminal starts working again', await tab.evaluate(() => results.length) === 0 && await tab.locator('.dock').count() === 0);
  await tab.evaluate((s) => (fake.activity[s] = {}), who.session);

  if (who.opened) {
    shown = await showResult('s4', who.opened);
    await tab.waitForTimeout(200);
    say('a terminal that another terminal opened keeps its result without a card', shown.quiet === true && await tab.locator('.dock').count() === 0 && await tab.evaluate((n) => Boolean(panels.find((p) => p.number === n).result), who.opened));
    await tab.evaluate(() => (results.length = 0));
  }

  // A permission prompt in background terminal 3: answer from the card.
  await tab.evaluate(() => {
    const p3 = panels.find((p) => p.number === 3);
    fake.data(p3.ptyId, ['', '─'.repeat(60), ' Bash command', '', '   git push origin main', '   Push the release', '', ' Do you want to proceed?', ' ❯ 1. Yes', "   2. Yes, and don't ask again for git push commands", '   3. No, and tell Claude what to do differently (esc)', '', ' Esc to cancel · Tab to amend', ''].join('\r\n'));
    fake.activity.s3 = { working: true, agents: [], asks: [{ name: 'Bash', input: { command: 'git push origin main', description: 'Push the release' } }] };
  });
  await tab.waitForTimeout(2600);
  say('a prompt in a background terminal shows as a card with the full command', (await tab.locator('.dock .ask-code').innerText()) === 'git push origin main');
  say('its mark in the Sessions list says Needs you', await tab.locator('.tree-row[data-key="j1:p3"] .mark.asking').count() === 1);
  await tab.locator('.dock .ask-choice').nth(1).click();
  const wrote = await tab.evaluate(() => fake.writes.slice(-1)[0]);
  say('clicking choice 2 presses 2 in that terminal', wrote[1] === '2', JSON.stringify(wrote));

  // ⌘K: typing a number puts that terminal first.
  await tab.evaluate(() => openSearch());
  await tab.keyboard.type('4');
  await tab.waitForTimeout(300);
  say('typing 4 in ⌘K puts terminal 4 first', (await tab.locator('#search-list .item').first().locator('.numchip').innerText()) === '⌘4');
  await tab.keyboard.press('Enter');
  await tab.waitForTimeout(400);
  say('Enter shows terminal 4', await tab.evaluate(() => peeked?.number) === 4);
  await tab.evaluate(() => hidePeek());

  // ⌃Tab steps through the terminals.
  await tab.evaluate(() => { setFocus(panels.find((p) => p.number === 1)); fake.menu['next-terminal'](); });
  await tab.waitForTimeout(200);
  say('next terminal goes from 1 to 2', await tab.evaluate(() => focused.number) === 2);

  // Clicking "terminal 5" in Claude's reply goes to terminal 5.
  const spot = await tab.evaluate(async () => {
    const p2 = panels.find((p) => p.number === 2);
    await new Promise((r) => p2.term.write('\r\nAsk terminal 5 about the notes.\r\n', r));
    const b = p2.term.buffer.active;
    let row = -1, col = -1;
    for (let y = 0; y < p2.term.rows; y++) { const t = b.getLine(b.viewportY + y)?.translateToString(true) || ''; if (t.includes('terminal 5')) { row = y; col = t.indexOf('terminal 5') + 3; } }
    const cell = p2.term._core._renderService.dimensions.css.cell;
    const box = p2.term.element.querySelector('.xterm-screen').getBoundingClientRect();
    return { x: box.left + (col + 0.5) * cell.width, y: box.top + (row + 0.5) * cell.height };
  });
  await tab.mouse.move(spot.x - 3, spot.y);
  await tab.mouse.move(spot.x, spot.y);
  await tab.waitForTimeout(300);
  await tab.mouse.click(spot.x, spot.y);
  await tab.waitForTimeout(300);
  say('clicking "terminal 5" goes to terminal 5', await tab.evaluate(() => focused.number) === 5);

  // Closing a running terminal asks in the app's own window.
  await tab.evaluate(() => closePanel(focused));
  await tab.waitForTimeout(250);
  say('closing asks first', (await tab.locator('#confirm-dialog[open] #confirm-title').innerText()) === 'Close terminal 5?');
  await tab.locator('#confirm-cancel').click();
  await tab.waitForTimeout(150);
  say('Cancel keeps it open', await tab.evaluate(() => panels.some((p) => p.number === 5)));
  await tab.evaluate(() => closePanel(focused));
  await tab.waitForTimeout(250);
  await tab.locator('#confirm-ok').click();
  await tab.waitForTimeout(250);
  say('Close terminal closes it', await tab.evaluate(() => !panels.some((p) => p.number === 5)));

  // Settings: the limits load and save.
  await tab.evaluate(() => openSettings('sessions'));
  await tab.locator('#max-terminals').fill('20');
  await tab.locator('#settings-save').click();
  await tab.waitForTimeout(300);
  say('the limit saves', await tab.evaluate(() => settings.maxTerminals) === 20);

  // Wrap up shows a review of the whole job first: what each terminal said, and what its saved session shows.
  const three = await tab.evaluate(() => {
    const p3 = panels.find((p) => p.number === 3);
    p3.term.reset();
    fake.activity[p3.sessionId] = {
      line: 'The flag is in and the tests pass.',
      changed: [`${p3.cwd}/out/Q3 summary.xlsx`, `${p3.cwd}/src/status.js`, '/Users/sam/notes/plan.md'],
      tools: [{ label: 'Files', detail: 'Read 4 · changed 3', commands: [], open: false }, { label: 'Tests', detail: 'Ran tests twice', commands: [], open: false }],
    };
    fake.activity[panels.find((p) => p.number === 1).sessionId] = { line: 'I looked at the layout and it needs no change.' };
    return { cwd: p3.cwd };
  });
  shown = await showResult('s9', 3);
  await tab.waitForTimeout(2600);
  const startWrap = () => tab.evaluate(() => {
    window.wrapDone = null;
    wrapUpJob([...jobs.values()].find((j) => j.title === 'Job A')).then((r) => (window.wrapDone = r));
  });
  await startWrap();
  await tab.waitForTimeout(300);
  say('Wrap up opens a review of the job', (await tab.locator('#job-dialog[open] .job-review-title').innerText()) === 'Job A');
  say('it has a part for the owner and each terminal, owner first', (await tab.locator('#job-dialog .job-part .key-btn').allInnerTexts()).join(' ') === '⌘1 ⌘3 ⌘2');
  const part3 = tab.locator('#job-dialog .job-part').nth(1);
  say('a terminal that handed in a result shows it', (await part3.locator('.job-part-title').innerText()) === 'The third quarter numbers are with Priya' && (await part3.locator('.review-label').allInnerTexts()).join('|') === 'Made|Checked|Not done|Also changed');
  say('files from its saved session are listed, without the one its result names', (await part3.locator('.result-row .result-name').allInnerTexts()).join('|') === 'Q3 summary.xlsx|Email to Priya Shah|status.js|plan.md');
  say('a file outside its folder says where it is', (await part3.locator('.result-row').nth(3).locator('.result-note').innerText()) === '~/notes');
  say('what else it did is one line', (await part3.locator('.job-part-did').innerText()) === 'Tests: ran tests twice.');
  say('a terminal with no result shows the last thing it said', (await tab.locator('#job-dialog .job-part').nth(0).locator('.result-line').innerText()) === 'I looked at the layout and it needs no change.');
  await part3.locator('.result-row .btn').nth(1).click();
  say('Open on a changed file opens it', await tab.evaluate(() => fake.opened) === `${three.cwd}/src/status.js`, await tab.evaluate(() => fake.opened));
  await part3.locator('.result-row .btn', { hasText: 'Changes' }).click();
  await tab.waitForTimeout(300);
  const askedJob = await tab.evaluate(() => fake.asked);
  say('from the review of a job, Changes covers everything a terminal opened for the job did', askedJob.file === '/Users/sam/notes/plan.md' && askedJob.lastTurn === undefined && askedJob.since === undefined, JSON.stringify(askedJob));
  say('the bottom says what Wrap up closes', (await tab.locator('#job-dialog .job-foot-note').innerText()) === 'Closes 2 sessions. Their conversations are kept.' && (await tab.locator('#job-dialog .job-foot .btn.primary').innerText()) === 'Wrap up');
  await tab.locator('#job-dialog .job-foot .btn:not(.primary)').click();
  await tab.waitForTimeout(300);
  say('Not yet closes the review and keeps the job', await tab.locator('#job-dialog[open]').count() === 0 && await tab.evaluate(() => window.wrapDone?.closed === 0 && [...jobs.values()].some((j) => j.title === 'Job A') && panels.some((p) => p.number === 3)));

  // A terminal that another job also uses stays open, and the review says so.
  await tab.evaluate(() => [...jobs.values()].find((j) => j.title === 'Job B').members.add(3));
  await startWrap();
  await tab.waitForTimeout(300);
  say('a terminal another job also uses is said to stay open', (await tab.locator('#job-dialog .job-part').nth(1).locator('.job-part-did').last().innerText()) === 'Stays open, because "Job B" also uses it.');
  say('and it is not counted in what Wrap up closes', (await tab.locator('#job-dialog .job-foot-note').innerText()) === 'Closes one session. Its conversation is kept.');
  await tab.locator('#job-dialog .job-foot .btn:not(.primary)').click();
  await tab.evaluate(() => [...jobs.values()].find((j) => j.title === 'Job B').members.delete(3));
  await tab.waitForTimeout(300);

  // A job with a session still working can be wrapped up, but the button says what that means.
  await tab.evaluate(() => (fake.activity[panels.find((p) => p.number === 3).sessionId].working = true));
  await tab.waitForTimeout(2600);
  await startWrap();
  await tab.waitForTimeout(300);
  say('with a session still working, the button and the line say so', (await tab.locator('#job-dialog .job-foot .btn.primary.danger').innerText()) === 'Wrap up anyway' && (await tab.locator('#job-dialog .job-foot-note').innerText()).startsWith('One session is still working'));
  await tab.evaluate(() => (fake.activity[panels.find((p) => p.number === 3).sessionId].working = false));
  await tab.waitForTimeout(2600);
  say('the review follows the job while it is open', (await tab.locator('#job-dialog .job-foot .btn.primary').innerText()) === 'Wrap up');
  await tab.locator('#job-dialog .job-foot .btn.primary').click();
  await tab.waitForTimeout(1800);
  say('Wrap up closes the job\'s sessions and ends the job', await tab.evaluate(() => window.wrapDone?.closed === 2 && !panels.some((p) => p.number === 3 || p.number === 2) && ![...jobs.values()].some((j) => j.title === 'Job A')), await tab.evaluate(() => JSON.stringify(window.wrapDone)));

  // A terminal that stops and needs you says so with a tool, and it shows in what needs you.
  const waiter = await tab.evaluate(async () => {
    const p = addPanel();
    await launch(p, '/Users/sam/work/research', { harnessName: 'research', title: 'research' });
    setFocus(panels.find((x) => x.number === 1));
    const before = attentionItems().length;
    const shown = waitRequest({ from: p.number, wait: { need: 'I need the login for the staging site to carry on.', replies: ['Use the test account', 'Skip staging'] } });
    const item = attentionItems().find((i) => i.kind === 'wait');
    return { number: p.number, session: p.sessionId, pty: p.ptyId, shown, added: attentionItems().length - before, id: item?.id, line: item && itemLine(item), words: item && itemWords(item) };
  });
  await tab.waitForTimeout(1200);
  say('a terminal that stops to wait for you is counted in what needs you', waiter.shown.shown === true && waiter.added === 1 && waiter.line === 'I need the login for the staging site to carry on.' && waiter.words === 'is waiting for you' && await tab.evaluate((n) => stateOf(panels.find((p) => p.number === n)) === 'asking', waiter.number), JSON.stringify(waiter));
  await tab.evaluate((id) => openReview(id), waiter.id);
  await tab.waitForTimeout(300);
  say('the larger window says who is waiting and what for', (await tab.locator('#review-dialog .review-title').innerText()).endsWith('research is waiting for your reply') && (await tab.locator('#review-dialog .review-body .prose').innerText()) === 'I need the login for the staging site to carry on.');
  say('each reply Claude suggested is a button, with a box to type another and a way to dismiss it', (await tab.locator('#review-dialog .review-choices .btn').allInnerTexts()).map((t) => t.replace(/^\d\s*/, '')).join('|') === 'Use the test account|Skip staging|Dismiss' && await tab.locator('#review-dialog .review-choices input.draft-say').count() === 1);
  const wroteBefore = await tab.evaluate(() => fake.writes.length);
  await tab.locator('#review-dialog .review-choices .btn').first().click();
  await tab.waitForTimeout(500);
  const replied = await tab.evaluate((n) => fake.writes.slice(n), wroteBefore);
  say('clicking a reply sends it to that terminal and takes the item away', JSON.stringify(replied) === JSON.stringify([[waiter.pty, 'Use the test account'], [waiter.pty, '\r']]) && await tab.evaluate(() => !attentionItems().some((i) => i.kind === 'wait')), JSON.stringify(replied));
  await tab.evaluate(() => reviewDialog.open && reviewDialog.close());

  // A turn that ends on a question, where Claude did not use the tool, is added by the app itself.
  await tab.evaluate((s) => (fake.activity[s] = { working: false, question: 'Shall I send it to Priya now?', questionAt: 5 }), waiter.session);
  await tab.waitForTimeout(3800);
  const found = await tab.evaluate(() => { const i = attentionItems().find((x) => x.kind === 'wait'); return i ? { need: i.wait.need, by: i.wait.by, number: i.panel.number } : null; });
  say('a turn that ends on a question is added to what needs you by the app', found?.need === 'Shall I send it to Priya now?' && found.by === 'app' && found.number === waiter.number, JSON.stringify(found));
  await tab.evaluate((s) => (fake.activity[s] = { ...fake.activity[s], working: true }), waiter.session);
  await tab.waitForTimeout(3800);
  say('carrying on in that terminal takes it away', await tab.evaluate(() => !attentionItems().some((i) => i.kind === 'wait')));
  await tab.evaluate((s) => (fake.activity[s] = { working: false, question: 'Shall I send it to Priya now?', questionAt: 5 }), waiter.session);
  await tab.waitForTimeout(3800);
  say('the same question is not added twice', await tab.evaluate(() => !attentionItems().some((i) => i.kind === 'wait')));
  await tab.evaluate((s) => (fake.activity[s] = { working: false, question: 'Do you want the long version?', questionAt: 6 }), waiter.session);
  await tab.waitForTimeout(3800);
  const laterWait = await tab.evaluate(() => attentionItems().find((x) => x.kind === 'wait')?.id);
  await tab.evaluate((id) => openReview(id), laterWait);
  await tab.waitForTimeout(300);
  say('the app says when it added the item itself', (await tab.locator('#review-dialog .review-body .draft-hint').innerText()) === 'Claude ended its turn on this question.');
  await tab.locator('#review-dialog .review-choices .btn', { hasText: 'Dismiss' }).click();
  await tab.waitForTimeout(3800);
  say('dismissing it takes it away and it does not come back', await tab.evaluate(() => !attentionItems().some((i) => i.kind === 'wait')));
  await tab.evaluate(([n, s]) => { reviewDialog.open && reviewDialog.close(); closePanel(panels.find((p) => p.number === n), { confirmed: true }); delete fake.activity[s]; }, [waiter.number, waiter.session]);
  await tab.waitForTimeout(300);

  // A terminal that another terminal opened reports to that terminal, so its closing question is not for you.
  const worker = await tab.evaluate(async () => {
    await fake.open('w', { from: 1, folder: '/Users/sam/code/cli', harnessName: 'cli', task: 'z', background: true, job: 'Job W' });
    const job = [...jobs.values()].find((j) => j.title === 'Job W');
    const member = panels.find((p) => job.members.has(p.number));
    fake.activity[member.sessionId] = { working: false, question: 'Want me to check the other folder too?', questionAt: 9 };
    return { number: member.number, session: member.sessionId };
  });
  await tab.waitForTimeout(3800);
  say('a closing question from a terminal that another terminal opened is left to that terminal', await tab.evaluate(() => !attentionItems().some((i) => i.kind === 'wait')) && await tab.evaluate(() => jobProgress([...jobs.values()].find((j) => j.title === 'Job W')).ready));
  await tab.evaluate(async (s) => { delete fake.activity[s]; await wrapUpJob([...jobs.values()].find((j) => j.title === 'Job W'), { byClaude: true }); }, worker.session);
  await tab.waitForTimeout(600);

  // Claude can wrap a job up itself. A terminal hands in its report a moment before its own turn ends, so
  // the app waits a short while for a terminal that is just finishing before it says no.
  const jobC = await tab.evaluate(async () => {
    await fake.open('c', { from: 1, folder: '/Users/sam/code/cli', harnessName: 'cli', task: 'z', background: true, job: 'Job C' });
    const job = [...jobs.values()].find((j) => j.title === 'Job C');
    const member = panels.find((p) => job.members.has(p.number));
    fake.activity[member.sessionId] = { ...(fake.activity[member.sessionId] || {}), working: true };
    return { member: member.number, session: member.sessionId };
  });
  await tab.waitForTimeout(2600);
  const asking = tab.evaluate(async () => {
    const started = Date.now();
    try {
      const r = await wrapUpJob([...jobs.values()].find((j) => j.title === 'Job C'), { byClaude: true });
      return { closed: r.closed, ms: Date.now() - started };
    } catch (err) {
      return { error: err.message };
    }
  });
  await tab.waitForTimeout(500);
  const stillThere = await tab.evaluate((n) => panels.some((p) => p.number === n), jobC.member);
  await tab.evaluate((s) => (fake.activity[s].working = false), jobC.session);
  const wrapped = await asking;
  say('when Claude wraps a job up, the app waits for a terminal that is just finishing', stillThere && wrapped.closed === 1 && wrapped.ms > 500 && await tab.evaluate((n) => !panels.some((p) => p.number === n) && ![...jobs.values()].some((j) => j.title === 'Job C'), jobC.member), JSON.stringify(wrapped));

  // A terminal that carries on working past that wait holds the job open, and Claude is told which one.
  const jobD = await tab.evaluate(async () => {
    await fake.open('d', { from: 1, folder: '/Users/sam/code/cli', harnessName: 'cli', task: 'z', background: true, job: 'Job D' });
    const job = [...jobs.values()].find((j) => j.title === 'Job D');
    const member = panels.find((p) => job.members.has(p.number));
    fake.activity[member.sessionId] = { ...(fake.activity[member.sessionId] || {}), working: true };
    return { member: member.number, session: member.sessionId };
  });
  await tab.waitForTimeout(2600);
  const refused = await tab.evaluate(async () => {
    try {
      await wrapUpJob([...jobs.values()].find((j) => j.title === 'Job D'), { byClaude: true, settleMs: 900 });
      return '';
    } catch (err) {
      return err.message;
    }
  });
  say('a terminal that is still working after the wait holds the job open, and Claude is told which one', refused.startsWith(`Not wrapped up yet, because in "Job D" terminal ${jobD.member}`) && refused.includes('is still working') && refused.endsWith('Call wrap_up_job again when it has finished.') && await tab.evaluate((n) => panels.some((p) => p.number === n), jobD.member), refused);

  // After an update that put someone's own edits aside, the app says so once.
  const asideLine = await tab.evaluate(() => asideText({ tag: 'v9.9.9', files: ['main.js'], folder: '/Users/sam/claude-panels' }));
  say('the notice after an update names the edited files and where the edits are kept', asideLine.startsWith('main.js had been edited in ~/claude-panels.') && asideLine.includes('git stash list'), asideLine);

  // A check: a command the app runs on a timer. Claude asks to save one, and the card reads as one sentence.
  const confirm = tab.evaluate(() => new Promise((resolve) => {
    window.asker = panels.find((x) => x.running && !x.inBackground && !x.prompt);
    window.aCheck = {
      id: 'c1', title: 'Checks on pull request 12', prompt: 'Find out why the check failed and fix it.', harness: 'cli', folder: '/Users/sam/code/cli',
      check: { command: "gh pr checks 12 --json name,state -q '.[] | select(.state==\"FAILURE\") | .name'", every: 10, looksFor: 'a failed check on pull request 12', tell: true, start: false, once: true },
      scheduleText: 'Checks every 10 minutes, and stops when it finds something', nextRunText: 'today at 10am', createdText: 'Monday 14 December',
      createdBy: { number: asker.number, name: asker.name, sessionId: asker.sessionId }, status: 'active', pending: null, lastCheck: null, runs: '',
    };
    fake.app('k1', 'schedule-confirm', aCheck);
    const t = setInterval(() => fake.results.k1 && (clearInterval(t), resolve(fake.results.k1)), 50);
  }));
  await tab.waitForTimeout(300);
  const confirmCard = tab.locator('.reminder-card.confirm');
  const askerKey = await tab.evaluate(() => termWords(asker));
  say('the card for a new check reads as one sentence, with its command under it', (await confirmCard.locator('.check-text').innerText()) === `Every 10 minutes, looks for a failed check on pull request 12. When it finds something, it tells ${askerKey} and stops.` && (await confirmCard.locator('.check-cmd').innerText()).includes('gh pr checks 12') && (await confirmCard.locator('.note-head').innerText()).includes(`${askerKey} wants to keep watch`), await confirmCard.innerText());
  await confirmCard.locator('.pick', { hasText: '10 minutes' }).click();
  await tab.locator('.pick-menu .snooze-item', { hasText: '30 minutes' }).click();
  await confirmCard.locator('.pick', { hasText: 'stops' }).click();
  const onceMenu = await tab.locator('.pick-menu .snooze-item').allInnerTexts();
  await tab.locator('.pick-menu .snooze-item', { hasText: 'keeps looking' }).click();
  say('the underlined words open a menu, and a choice rewrites the sentence', onceMenu.length === 2 && onceMenu[0].startsWith('stops') && (await confirmCard.locator('.check-text').innerText()).startsWith('Every 30 minutes,') && (await confirmCard.locator('.check-text').innerText()).endsWith('and keeps looking.') && await tab.locator('.pick-menu').count() === 0, await confirmCard.locator('.check-text').innerText());
  await tab.evaluate(() => (fake.tryResult = { count: 2, text: 'lint\nbuild' }));
  await confirmCard.locator('.link-btn', { hasText: 'Try it' }).click();
  await tab.waitForTimeout(200);
  say('Try it runs the command once and shows what it printed', (await confirmCard.locator('.check-note').innerText()).replace(/\s+/g, ' ') === 'It printed 2 lines just now: lint build' && await tab.evaluate(() => fake.tried.command.startsWith('gh pr checks 12') && fake.tried.harness === 'cli') && (await confirmCard.locator('.link-btn').innerText()) === 'Try again', await confirmCard.locator('.check-note').innerText());
  say('Ask me first starts on', await confirmCard.locator('.check-ask input').isChecked());
  await confirmCard.locator('.check-ask input').uncheck();
  await confirmCard.locator('.btn.primary').click();
  const savedCheck = await confirm;
  say('Save answers with the choices made on the card', savedCheck.saved === true && JSON.stringify(savedCheck.check) === JSON.stringify({ every: 30, tell: true, once: false, start: true }), JSON.stringify(savedCheck));

  // The Sessions list shows each check that is still looking, with its last runs as dots.
  await tab.evaluate(async () => {
    fake.tasks = [{ ...aCheck, runs: '..h.b', lastCheck: { at: Date.now() - 5 * 60000, found: 0 }, lastCheckText: 'today at 10am' }, { ...aCheck, id: 'old', status: 'finished', finished: { how: 'accepted', at: 1 } }];
    toggleSidebar(true);
    await refreshTasks();
  });
  await tab.waitForTimeout(400);
  const watchRow = tab.locator('.tree-row.watch');
  say('the Sessions list has a Watching group with one row for each check that is still looking', await watchRow.count() === 1 && (await tab.locator('.tree-row.group', { hasText: 'Watching' }).count()) === 1 && (await watchRow.locator('.map-name').innerText()) === 'Checks on pull request 12' && (await watchRow.locator('.watch-when').innerText()) === '5 min ago');
  say('the row shows its last runs as dots, with finds and failures marked', await watchRow.locator('.run-dots i').count() === 5 && await watchRow.locator('.run-dots i.hit').count() === 1 && await watchRow.locator('.run-dots i.bad').count() === 1);
  await tab.evaluate(() => fake.tasksRunning(['c1']));
  await tab.waitForTimeout(300);
  say('while its command runs, the eye is green and a green dot is added', await watchRow.locator('.watch-eye.live').count() === 1 && await watchRow.locator('.run-dots i.now').count() === 1 && (await watchRow.locator('.watch-when').innerText()) === 'looking now');
  await tab.evaluate(() => fake.tasksRunning([]));

  // The command printed something new while the terminal that asked is open, so the find is that
  // terminal's and shows in what needs you.
  const countBefore = Number((await tab.locator('#needs-count').innerText()) || 0);
  await tab.evaluate(async () => {
    fake.tasks = [{ ...aCheck, pending: { since: Date.now(), missed: 1, found: 'lint\nbuild', count: 2 }, lastCheck: { at: Date.now(), found: 2 }, lastCheckText: 'today at 10am' }];
    await refreshTasks();
    scanApprovals();
    attention.front = attentionItems().find((i) => i.kind === 'find')?.id;
    attention.sig = '';
    drawDock();
  });
  await tab.waitForTimeout(300);
  const findCard = tab.locator('.dock .ask-card');
  say('a find from an open terminal shows in what needs you, with its new lines', (await findCard.locator('.ask-title').innerText()) === 'Checks on pull request 12' && (await findCard.locator('.ask-code').innerText()) === 'lint\nbuild' && await tab.locator('.reminder-card:not([data-state])').count() === 0, await findCard.innerText());
  say('the strip counts it, and the terminal is marked as needing you', Number(await tab.locator('#needs-count').innerText()) === countBefore + 1 && await tab.evaluate(() => asker.needsApproval === true));
  const findButtons = await findCard.locator('.ask-choices .btn').allInnerTexts();
  say('the place the check was set up to use is the first button', findButtons.join('|') === `Tell ${askerKey}|New terminal|Dismiss`, findButtons.join('|'));
  await tab.evaluate(() => (fake.writes.length = 0));
  await findCard.locator('.btn.primary').click();
  await tab.waitForTimeout(500);
  const told = await tab.evaluate(() => ({ writes: fake.writes.filter(([id]) => id === asker.ptyId).map(([, d]) => d), answered: fake.answered.at(-1), left: attentionItems().filter((i) => i.kind === 'find').length }));
  say('Tell types the new lines and the task into that terminal as one message, and answers the check', told.writes.length === 2 && told.writes[0].startsWith('Your check "Checks on pull request 12" has found something new.') && told.writes[0].includes('lint | build') && told.writes[0].endsWith('Now do this: Find out why the check failed and fix it.') && !told.writes[0].includes('\n') && told.writes[1] === '\r' && told.answered[0] === 'c1' && told.answered[1] === 'accept' && told.left === 0, JSON.stringify(told));

  // A find that may go ahead is typed in by itself, but not while that terminal holds something unsent.
  await tab.evaluate(async () => {
    fake.writes.length = 0;
    asker.unsent = true;
    window.stalePending = { since: Date.now(), missed: 1, found: 'deploy', count: 1 };
    fake.tasks = [{ ...aCheck, check: { ...aCheck.check, start: true }, pending: stalePending }];
    await refreshTasks();
    scanApprovals();
  });
  await tab.waitForTimeout(300);
  say('a find that may go ahead waits while that terminal holds something typed and not sent', await tab.evaluate(() => fake.writes.length === 0 && attentionItems().some((i) => i.kind === 'find')));
  await tab.evaluate(() => {
    asker.unsent = false;
    scanApprovals();
  });
  await tab.waitForTimeout(500);
  say('once that terminal is clear, the find is typed in without asking', await tab.evaluate(() => fake.writes.some(([id, d]) => id === asker.ptyId && d.includes('deploy')) && fake.answered.at(-1)[1] === 'accept' && !attentionItems().some((i) => i.kind === 'find')));
  // The app can list a find again before it has recorded the answer. The find is still typed in only once.
  const typedOnce = await tab.evaluate(async () => {
    fake.tasks[0].pending = window.stalePending;
    await refreshTasks();
    scanApprovals();
    scanApprovals();
    await new Promise((r) => setTimeout(r, 400));
    return fake.writes.filter(([id, d]) => id === asker.ptyId && d.includes('deploy')).length;
  });
  say('a find that is listed again before its answer is recorded is not typed in twice', typedOnce === 1, String(typedOnce));

  // The terminal that asked is closed, so the find is a card of its own.
  await tab.evaluate(async () => {
    fake.tasks = [{ ...aCheck, createdBy: { number: 9, name: '9-cli', sessionId: 'closed-session' }, pending: { since: Date.now(), missed: 1, found: 'lint', count: 1 } }];
    await refreshTasks();
  });
  await tab.waitForTimeout(300);
  const awayCard = tab.locator('.reminder-card:not([data-state])');
  const awayButtons = await awayCard.locator('.btn').allInnerTexts();
  say('a find whose terminal is closed is a card that offers to resume its session or open a new terminal', awayButtons.join('|') === 'Resume its session|New terminal|Dismiss' && (await awayCard.locator('.check-lines').innerText()) === 'lint' && (await awayCard.locator('.check-text').innerText()) === 'It found 1 new line.', await awayCard.innerText());
  await awayCard.locator('.btn', { hasText: 'Resume its session' }).click();
  await tab.waitForTimeout(300);
  say('a session that cannot be resumed says so on the card', (await awayCard.locator('.reminder-error').innerText()).startsWith('That session can no longer be resumed'));
  const panelsBefore = await tab.evaluate(() => panels.length);
  await awayCard.locator('.btn', { hasText: 'New terminal' }).click();
  await tab.waitForTimeout(500);
  say('New terminal opens one for the check and answers the card', await tab.evaluate((n) => panels.length === n + 1 && panels.some((x) => x.taskId === 'c1') && fake.answered.at(-1)[1] === 'accept', panelsBefore));

  // While that terminal is open, a check that opens new terminals by itself leaves its next find as a card.
  await tab.evaluate(async () => {
    fake.tasks = [{ ...aCheck, check: { ...aCheck.check, tell: false, start: true }, createdBy: { number: 9, name: '9-cli', sessionId: 'closed-session' }, pending: { since: Date.now(), missed: 1, found: 'deploy', count: 1 } }];
    await refreshTasks();
    await fake.taskStart('c1');
  });
  await tab.waitForTimeout(400);
  say('a find waits as a card while the terminal from the last find is still open', await tab.evaluate(() => panels.filter((x) => x.taskId === 'c1').length === 1 && fake.tasks[0].pending !== null));
  await tab.evaluate(async () => {
    closePanel(panels.find((x) => x.taskId === 'c1'), { confirmed: true });
    await fake.taskStart('c1');
  });
  await tab.waitForTimeout(500);
  say('once that terminal has closed, the check opens a terminal by itself', await tab.evaluate(() => panels.filter((x) => x.taskId === 'c1').length === 1 && fake.tasks[0].pending === null && fake.answered.at(-1)[1] === 'accept'));

  // A command that keeps failing says so, and the Scheduled tasks window shows the check as its sentence.
  await tab.evaluate(async () => {
    closePanel(panels.find((x) => x.taskId === 'c1'), { confirmed: true });
    document.querySelectorAll('.reminder-card').forEach((c) => c.remove());
    reminderCards.clear();
    fake.tasks = [{ ...aCheck, id: 'c2', pending: { since: 3, missed: 1, failing: 'zsh: command not found: gh' }, lastCheck: { at: 3, error: 'zsh: command not found: gh' }, lastCheckText: 'today at 10am', runs: 'bbb' }];
    await refreshTasks();
  });
  await tab.waitForTimeout(300);
  const failing = tab.locator('.reminder-card');
  say('a check whose command keeps failing shows the reason', (await failing.locator('.check-lines').innerText()) === 'zsh: command not found: gh' && (await failing.locator('.btn.primary').innerText()) === 'Edit the check', await failing.innerText());
  await failing.locator('.btn.primary').click();
  await tab.waitForTimeout(300);
  const checkRow = tab.locator('#tasks-dialog[open] .task-row');
  say('the Scheduled tasks window shows the check as its sentence, with its command, state and dots', (await checkRow.locator('.check-text').innerText()).startsWith('Every 10 minutes, looks for a failed check on pull request 12.') && (await checkRow.locator('.check-cmd').innerText()).includes('gh pr checks 12') && (await checkRow.locator('.task-meta').innerText()).includes('Its command keeps failing') && await checkRow.locator('.run-dots i.bad').count() === 3, await checkRow.innerText());
  await checkRow.locator('.pick', { hasText: '10 minutes' }).click();
  const menuShows = await tab.locator('#tasks-dialog .pick-menu').isVisible();
  await tab.locator('.pick-menu .snooze-item', { hasText: /^hour/ }).click();
  await tab.waitForTimeout(200);
  let edited = await tab.evaluate(() => fake.edited);
  say('a choice in the sentence there is saved straight away', menuShows && edited?.[0] === 'c2' && edited[1].check.every === 60 && edited[1].check.command.startsWith('gh pr checks 12') && edited[1].harness === 'cli', JSON.stringify(edited));
  await checkRow.locator('.check-ask input').uncheck();
  await tab.waitForTimeout(200);
  say('so is Ask me first', await tab.evaluate(() => fake.edited[1].check.start === true));
  await checkRow.locator('.link-btn', { hasText: 'Edit' }).click();
  await tab.locator('.task-edit textarea.code').fill('gh pr checks 13');
  await tab.locator('.task-edit input[placeholder^="a failed check"]').fill('a failed check on pull request 13');
  const scheduleHidden = await tab.evaluate(() => [...document.querySelectorAll('.task-edit .field')].filter((f) => f.querySelector('input[type=time], input[type=date]')).every((f) => f.hidden));
  await tab.locator('.task-edit .btn.primary').click();
  await tab.waitForTimeout(200);
  edited = await tab.evaluate(() => fake.edited);
  say('editing a check saves its command and what it looks for, and shows no schedule fields', scheduleHidden && edited?.[0] === 'c2' && edited[1].check.command === 'gh pr checks 13' && edited[1].check.looksFor === 'a failed check on pull request 13' && edited[1].check.every === 60 && edited[1].check.start === true && edited[1].check.tell === true, JSON.stringify(edited));
  await tab.evaluate(() => document.getElementById('tasks-dialog').close());

  // Restart: Claude starts again in the same terminal and resumes its conversation. Closing the owner of
  // a job ends the job, so this is the way to reload settings or connectors without losing it.
  const restart = await tab.evaluate(async () => {
    for (const p of [...panels]) closePanel(p, { confirmed: true });
    const home = '/Users/sam';
    const owner = addPanel();
    await launch(owner, `${home}/work/manage`, { harnessName: 'manage', title: 'manage' });
    await fake.open('rs', { from: owner.number, folder: `${home}/code/cli`, harnessName: 'cli', task: 'x', background: true, job: 'Job R' });
    window.rOwner = owner;
    window.rMember = panels.find((p) => p.openedBy === owner.number);
    fake.sessions = [{ id: owner.sessionId, cwd: owner.cwd, title: 'manage', updated: Date.now() }];
    fake.killed = [];
    fake.activity = {};
    return { number: owner.number, pty: owner.ptyId, session: owner.sessionId, job: [...jobs.values()].find((j) => j.title === 'Job R')?.id, button: owner.head.querySelectorAll('.restart-btn').length };
  });
  await tab.evaluate(() => rOwner.head.querySelector('.restart-btn').click());
  await tab.waitForTimeout(600);
  const restarted = await tab.evaluate(() => {
    const job = [...jobs.values()].find((j) => j.title === 'Job R');
    return {
      same: panels.includes(rOwner), number: rOwner.number, pty: rOwner.ptyId, running: rOwner.running, killed: fake.killed.join(), resumed: fake.started.resumeId, cwd: fake.started.cwd, name: fake.started.name,
      job: job?.id, owner: job?.owner, members: job ? [...job.members].join() : '', openedBy: rMember.openedBy, memberOpen: panels.includes(rMember), count: panels.length, focused: focused === rOwner, status: rOwner.head.querySelector('.status').textContent,
    };
  });
  say('every terminal has a Restart button in its top bar', restart.button === 1);
  say('Restart stops Claude and resumes the same conversation in the same terminal', restarted.same && restarted.number === restart.number && restarted.killed === String(restart.pty) && restarted.pty !== restart.pty && restarted.running && restarted.resumed === restart.session && restarted.cwd === '/Users/sam/work/manage' && restarted.status !== 'ended', JSON.stringify(restarted));
  say('its job, the terminals in it and their link back to it are all kept', restarted.job === restart.job && restarted.owner === restart.number && restarted.members === String(await tab.evaluate(() => rMember.number)) && restarted.openedBy === restart.number && restarted.memberOpen && restarted.count === 2);
  // A terminal that Claude is working in asks first.
  await tab.evaluate(() => {
    fake.killed = [];
    rOwner.lightState = 'working';
    rOwner.head.querySelector('.restart-btn').click();
  });
  await tab.waitForTimeout(300);
  const askedFirst = await tab.evaluate(() => ({ title: document.getElementById('confirm-title')?.innerText || document.querySelector('#confirm-dialog')?.innerText || '', open: document.querySelector('#confirm-dialog')?.open }));
  await tab.locator('#confirm-cancel').click();
  await tab.waitForTimeout(200);
  say('restarting a terminal that Claude is working in asks first, and Cancel leaves it running', askedFirst.open === true && askedFirst.title.includes(`Restart terminal ${restart.number}?`) && await tab.evaluate(() => fake.killed.length === 0 && rOwner.running), JSON.stringify(askedFirst));
  // A terminal with no saved conversation yet has nothing to resume, so it starts again.
  await tab.evaluate(() => {
    rOwner.lightState = 'idle';
    fake.sessions = [];
    fake.started = null;
    rOwner.head.querySelector('.restart-btn').click();
  });
  await tab.waitForTimeout(600);
  say('a terminal with no saved conversation starts again in the same place', await tab.evaluate(() => fake.started && fake.started.resumeId === null && rOwner.running && [...jobs.values()].some((j) => j.title === 'Job R')));
  // The first-run journey sets up a chief of staff. Here it is opened by hand, as from ⌘K.
  await tab.evaluate(async () => {
    for (const p of [...panels]) closePanel(p, { confirmed: true });
    document.querySelectorAll('.reminder-card').forEach((c) => c.remove());
    fake.tasks = [];
    await refreshTasks();
    const now = Date.now();
    fake.sessions = [
      ...Array.from({ length: 3 }, (_, i) => ({ id: `ja${i}`, cwd: '/Users/sam/code/cli', title: 't', updated: now - i })),
      { id: 'jb', cwd: '/Users/sam/work/board-pack', title: 't', updated: now - 50 },
      { id: 'jh', cwd: '/Users/sam', title: 't', updated: now },
    ];
    fake.reach = { connectors: [{ name: 'claude.ai Gmail', state: 'connected' }, { name: 'claude.ai Trello', state: 'signin' }, { name: 'claude.ai Tally', state: 'connected' }], apps: ['Slack', 'Spotify'], error: null };
    fake.writes.length = 0;
    await openJourney();
  });
  await tab.waitForTimeout(300);
  const jm = tab.locator('#journey-main');
  const fact = (label) => tab.locator('.journey-fact', { has: tab.locator(`span:first-child:text-is("${label}")`) }).locator('span').last();
  say('the journey opens over the window, and its first screen has no portrait yet', await tab.locator('#journey:not([hidden])').count() === 1 && (await jm.locator('h1').innerText()) === 'Meet your chief of staff' && await tab.locator('#journey-card').isHidden());
  await tab.locator('#journey-go').click();
  await tab.locator('#journey-go').click();
  say('it asks for a name before it goes on', (await jm.locator('.journey-error').innerText()).startsWith('Give your name') && (await jm.locator('h1').innerText()) === 'Who is it working for?');
  await jm.locator('input').first().fill('Sam');
  await jm.locator('textarea').fill('I run operations at a housing charity.');
  say('the portrait fills in as you type, starts with the harnesses you already have, and shows what is missing as faint', (await tab.locator('#journey-card h2').innerText()) === "Sam's chief of staff" && (await fact('Your work').innerText()) === 'I run operations at a housing charity.' && await tab.locator('.journey-fact.blank').count() === 3 && (await fact('Hands work to').innerText()) === 'manage, cli, finance, web-app and research' && await jm.locator('textarea').evaluate((t) => document.activeElement === t));
  await tab.locator('#journey-go').click();
  say('a name that another harness already has is refused, with the reason', (await jm.locator('.journey-error').innerText()).startsWith('You already have a harness called manage'), await jm.locator('.journey-error').innerText());
  await jm.locator('input').nth(1).fill('chief');
  say('the folder follows the name', (await jm.locator('.journey-note').innerText()).startsWith('It will live in ~/chief.'));
  await tab.locator('#journey-go').click();
  await jm.locator('.journey-row', { hasText: 'Keep track of what I have promised' }).click();
  say('choosing the work adds it, and what it will keep, to the portrait in the accent colour', (await fact('Helps with').innerText()) === 'your promises' && (await fact('Keeps').innerText()) === 'a journal and your open promises' && await tab.locator('.journey-fact.new').count() === 2);
  await tab.locator('#journey-go').click();
  await jm.locator('.journey-row', { hasText: 'I am new to it' }).click();
  await jm.locator('.journey-row', { hasText: 'Let it get on with it' }).click();
  say('skill and confidence are two answers, and each changes its own line', (await fact('Explains').innerText()) === 'what it is doing as it goes' && (await fact('Checks').innerText()) === 'with you only before something that cannot be undone');
  await tab.locator('#journey-go').click();
  await tab.waitForTimeout(300);
  const reachNames = async () => (await jm.locator('.journey-row > span:first-child').evaluateAll((n) => n.map((x) => x.firstChild.textContent))).join('|');
  say('it lists only the connectors that serve the chosen work, and suggests an app on the Mac that would', (await reachNames()) === 'Gmail|Slack|Trello' && (await jm.locator('.journey-note').innerText()).startsWith('1 other connector is connected'), await reachNames());
  await jm.locator('.journey-row', { hasText: 'Trello' }).locator('.btn').click();
  await tab.waitForTimeout(300);
  say('Sign in starts the sign-in for that connector, and the row then shows it as connected', await tab.evaluate(() => fake.signedIn === 'claude.ai Trello') && await jm.locator('.journey-row', { hasText: 'Trello' }).locator('.tick').count() === 1 && (await fact('Can reach').innerText()) === 'Gmail and Trello');
  await jm.locator('.journey-row', { hasText: 'Slack' }).locator('.btn').click();
  await tab.waitForTimeout(300);
  say("Connect makes the folder and adds Anthropic's plugin to that folder only", await tab.evaluate(() => fake.plugin.plugin === 'slack@claude-plugins-official' && fake.plugin.folder === '/Users/sam/chief' && fake.madeFolder === '/Users/sam/chief'));
  await tab.evaluate(() => (fake.pluginResult = { ok: false, error: 'Plugins are managed by your organisation.' }));
  await jm.locator('.journey-row', { hasText: 'Slack' }).locator('.btn').click();
  await tab.waitForTimeout(300);
  say('a plugin that cannot be added says why', (await jm.locator('.journey-error').innerText()) === 'Slack was not connected. Plugins are managed by your organisation.');
  await tab.locator('#journey-go').click();
  const folderRows = await jm.locator('.journey-rows').first().locator('.journey-row > span:first-child').evaluateAll((n) => n.map((x) => x.firstChild.textContent));
  say('it lists your harnesses first and ticked, then other folders used with Claude, without the home folder', folderRows.join('|') === 'cli|manage|finance|web-app|research|board-pack' && await jm.locator('.journey-rows').first().locator('.journey-row.on').count() === 5, folderRows.join('|'));
  for (const name of ['manage', 'finance', 'web-app', 'research', 'cli']) await jm.locator('.journey-rows').first().locator('.journey-row', { hasText: new RegExp(`^${name}`) }).click();
  await jm.locator('.journey-row', { hasText: 'board-pack' }).click();
  // Slack has been connected since, so there are two places where Sam writes to people.
  await tab.evaluate(async () => {
    fake.reach.connectors.push({ name: 'plugin:slack:slack', state: 'connected' });
    await loadReach();
  });
  await tab.waitForTimeout(300);
  const writeRows = async () => (await jm.locator('.journey-rows').nth(1).locator('.journey-row > span:first-child').evaluateAll((n) => n.map((x) => x.firstChild.textContent))).join('|');
  say('every connected place you write is offered for learning how you write, and none is chosen for you', (await writeRows()) === 'Gmail|Slack|Writing I paste here' && await jm.locator('.journey-rows').nth(1).locator('.journey-row.on').count() === 0 && (await fact('Writes').innerText()) === 'like Claude, not like you', await writeRows());
  await tab.locator('#journey-go').click();
  await tab.waitForTimeout(200);
  const sure = await tab.evaluate(() => ({ title: document.querySelector('#journey-main h1').innerText, text: document.querySelector('#journey-main p').innerText, go: document.getElementById('journey-go').innerText.trim(), quiet: document.getElementById('journey-without')?.innerText, quietOpacity: Number(getComputedStyle(document.getElementById('journey-without')).opacity), links: [...document.querySelectorAll('#journey-main .link-btn')].map((b) => b.innerText).join('|') }));
  say('going on with nothing to learn your writing from asks whether you are sure', sure.title === 'Are you sure it should not learn how you write?' && sure.text.includes('Gmail and Slack are connected') && sure.go.startsWith('Learn from Gmail and Slack') && sure.quiet === 'Carry on without it' && sure.quietOpacity < 0.7 && sure.links === 'Paste some writing|Back', JSON.stringify(sure));
  await jm.locator('.link-btn', { hasText: 'Back' }).click();
  say('Back returns to the step before', (await jm.locator('h1').innerText()) === 'Let it look around');
  await tab.locator('#journey-go').click();
  await tab.locator('#journey-go').click();
  await tab.waitForTimeout(200);
  say('choosing to learn selects every connected place and carries on', (await jm.locator('h1').innerText()) === 'How it should act' && (await fact('Writes').innerText()) === 'in your style, learnt from Gmail and Slack' && (await fact('Hands work to').innerText()) === 'board-pack');
  await jm.locator('.link-btn', { hasText: 'Back' }).click();
  say('going back skips the question, and the step says it reads each place and notes the differences', (await jm.locator('h1').innerText()) === 'Let it look around' && await jm.locator('.journey-rows').nth(1).locator('.journey-row.on').count() === 2 && (await jm.locator('.journey-note').last().innerText()).startsWith('It reads each one and notes where you write differently.') && (await jm.locator('.journey-note').last().innerText()).includes('the messages go to Claude'));
  await tab.locator('#journey-go').click();
  say('how it acts is one sentence made from the answers', (await jm.locator('.journey-say').innerText()) === 'It explains what it is doing as it goes, and checks with you only before something that cannot be undone. It writes to you short and plain, and it writes for you in your own style.');
  await jm.locator('.pick', { hasText: 'short and plain' }).click();
  await tab.locator('.pick-menu .snooze-item', { hasText: 'in full detail' }).click();
  await jm.locator('input').fill('email the board');
  say('a choice in the sentence changes it', (await jm.locator('.journey-say').innerText()).includes('It writes to you in full detail'));
  await tab.locator('#journey-go').click();
  await tab.waitForTimeout(600);
  const made = await tab.evaluate(() => ({
    step: JOURNEY_STEPS[journey.step], folder: fake.madeFolder, chief: settings.chief, done: settings.journeyDone,
    harnesses: settings.harnesses.filter((h) => ['chief', 'board-pack'].includes(h.name)).map((h) => `${h.name}=${h.path}`).join(' '),
    cwd: fake.started.cwd, first: fake.started.firstMessage, panel: journey.panel?.harnessName, background: journey.panel?.inBackground, onScreen: visiblePanels().includes(journey.panel),
  }));
  say('Set it up makes the folder, adds the harnesses and starts the setup in a background terminal there', made.step === 'meet' && made.folder === '/Users/sam/chief' && made.chief === 'chief' && made.done === true && made.harnesses === 'chief=/Users/sam/chief board-pack=/Users/sam/work/board-pack' && made.cwd === '/Users/sam/chief' && made.panel === 'chief' && made.background === true && made.onScreen === false, JSON.stringify({ ...made, first: undefined }));
  say("the terminal's first message carries the answers", ['for Sam', 'I run operations at a housing charity.', 'They are new to Claude Code', 'They want you to get on with the work', 'in full detail', 'Never do this without asking: email the board', 'What you can reach: Gmail, Slack and Trello', 'board-pack (/Users/sam/work/board-pack)', 'in each of these, one at a time: Gmail and Slack', 'say where the registers differ', '"What I will set up"', '- commitments.md:', 'Make files and folders only inside this folder'].every((t) => made.first.includes(t)), made.first.slice(0, 200));
  await tab.evaluate(() => (fake.activity[journey.panel.sessionId] = { working: true, line: 'You put the answer first.' }));
  await tab.waitForTimeout(3300);
  const working = await tab.evaluate(() => ({ stages: [...document.querySelectorAll('.journey-stage')].map((s) => `${s.className.replace('journey-stage', '').trim()}:${s.children[1].innerText}`), said: document.querySelector('.journey-stage.now .journey-said span:last-child')?.innerText, mark: document.querySelectorAll('.journey-stage.now .mark.working').length, terminalShown: Boolean(peeked) || visiblePanels().includes(journey.panel), links: [...document.querySelectorAll('#journey-main .link-btn')].map((b) => b.innerText) }));
  say('while Claude works, the journey shows three stages, with what it last said under the one in progress', working.stages.join(' / ') === 'now:Getting to know your work / :Showing you what it will set up / :Setting it up' && working.said === 'You put the answer first.' && working.mark === 1, JSON.stringify(working));
  say('it shows no terminal and offers no way to open one while the setup is going well', working.terminalShown === false && working.links.length === 0);
  // Claude first shows what it will set up, and that page opens by itself.
  const showPage = (id, title, action) =>
    tab.evaluate(([id, title, action]) => new Promise((resolve) => {
      fake.app(id, 'draft', { from: journey.panel.number, draft: { title, kind: 'document', text: `# ${title}\n\n- CLAUDE.md\n- journal/`, action }, waitMs: 20000 });
      const t = setInterval(() => fake.results[id] && (clearInterval(t), resolve(fake.results[id])), 50);
    }), [id, title, action]);
  const planPage = showPage('jp', 'What I will set up', 'Set it up');
  await tab.waitForTimeout(1500);
  say('the plan of what it will set up opens as a page to read, and the second stage says so', (await tab.evaluate(() => document.querySelector('.journey-stage.now').innerText.replace(/\n+/g, ' | '))) === 'Showing you what it will set up | The plan is open for you to read.' && await tab.locator('#review-dialog[open]').count() === 1 && (await tab.locator('#review-dialog .review-title').innerText()) === 'What I will set up' && (await tab.locator('#review-dialog .btn.primary').innerText()).includes('Set it up'));
  await tab.locator('#review-dialog .btn.primary').click();
  const planAnswer = await planPage;
  await tab.waitForTimeout(1500);
  say('approving the plan moves to the third stage, and the journey stays open', planAnswer.answer?.action === 'Set it up' && await tab.evaluate(() => journey !== null && !journeyEl.hidden && document.querySelectorAll('.journey-stage.done').length === 2 && document.querySelector('.journey-stage.now').children[1].innerText === 'Setting it up'));
  await tab.evaluate(() => (fake.activity[journey.panel.sessionId] = { working: true, line: '', tools: [{ label: 'Files', detail: 'Read 1 · changed 2', commands: [], open: false }] }));
  await tab.waitForTimeout(3200);
  await tab.evaluate(() => {
    // Nothing said yet in this stage, and an earlier stop that was put right.
    journey.feed = [];
    journey.nudged = Date.now();
    drawJourneyStages();
  });
  say('while it makes things without saying anything, the stage says so and shows what its tools have done', (await tab.evaluate(() => document.querySelector('.journey-stage.now').innerText.replace(/\n+/g, ' | '))) === 'Setting it up | It is making what you approved. | Files: Read 1 · changed 2');
  const chiefDraft = showPage('jd', 'Your chief of staff', 'Create it');
  await tab.waitForTimeout(1500);
  say('the instructions then open as the next page', await tab.locator('#review-dialog[open]').count() === 1 && (await tab.locator('#review-dialog .review-title').innerText()) === 'Your chief of staff');
  await tab.locator('#review-dialog .btn.primary').click();
  const chiefAnswer = await chiefDraft;
  await tab.evaluate(() => {
    window.setupPanel = journey.panel;
    fake.app('jr', 'result', { from: journey.panel.number, result: { title: "Sam's chief of staff is set up", made: [{ name: 'CLAUDE.md', path: '/Users/sam/chief/CLAUDE.md' }, { name: 'journal', path: '/Users/sam/chief/journal' }] } });
  });
  await tab.waitForTimeout(1500);
  const ready = await tab.evaluate(() => ({
    step: journey && JOURNEY_STEPS[journey.step], title: document.querySelector('#journey-main h1').innerText, rows: [...document.querySelectorAll('#journey-main .journey-row')].map((r) => r.innerText.replace(/\n/g, ' | ')),
    go: document.getElementById('journey-go').innerText.trim(), goPrimary: document.getElementById('journey-go').classList.contains('primary'),
    edit: document.getElementById('journey-edit').innerText, editOpacity: Number(getComputedStyle(document.getElementById('journey-edit')).opacity), editPrimary: document.getElementById('journey-edit').classList.contains('primary'),
    background: setupPanel.inBackground, onScreen: visiblePanels().includes(setupPanel), card: document.querySelector('.dock') ? document.querySelector('.dock').innerText : '',
  }));
  say('when the setup is finished the journey says so, and lists what was made', chiefAnswer.answer?.action === 'Create it' && ready.step === 'done' && ready.title === "Sam's chief of staff is ready" && ready.rows.join(' / ') === 'CLAUDE.md | ~/chief/CLAUDE.md / journal | ~/chief/journal', JSON.stringify(ready));
  say('Get started is the main button, and Edit further is quiet beside it', ready.go.startsWith('Get started') && ready.goPrimary && ready.edit === 'Edit further' && !ready.editPrimary && ready.editOpacity > 0.4 && ready.editOpacity < 0.7, JSON.stringify([ready.go, ready.edit, ready.editOpacity]));
  say('the setup session is not put on screen, and its result is not repeated as a card', ready.background === true && ready.onScreen === false && ready.card === '');
  await tab.locator('#journey-main .journey-row', { hasText: 'CLAUDE.md' }).click();
  say('a thing it made opens from the list', await tab.evaluate(() => fake.opened === '/Users/sam/chief/CLAUDE.md'));
  await tab.locator('#journey-go').click();
  await tab.waitForTimeout(600);
  const started = await tab.evaluate(() => ({
    journey: journey === null && journeyEl.hidden, focused: focused?.harnessName, focusedIsSetup: focused === setupPanel, setupBackground: setupPanel.inBackground,
    cwd: fake.started.cwd, first: fake.started.firstMessage, hiddenOffer: document.getElementById('empty-journey').hidden,
  }));
  say('Get started opens a new terminal for the chief of staff, and leaves the setup session in the background', started.journey && started.focused === 'chief' && !started.focusedIsSetup && started.setupBackground === true && started.cwd === '/Users/sam/chief' && started.first.includes('has pressed Get started') && started.first.includes('needs_user') && started.hiddenOffer, JSON.stringify({ ...started, first: undefined }));
  await tab.evaluate(() => {
    window.chiefPanel = focused;
    fake.writes.length = 0;
    fake.app('jw', 'wait', { from: focused.number, wait: { need: 'Pick a first thing for me to do.', replies: ['Plan my day today', 'Plan this week'] } });
  });
  await tab.waitForTimeout(600);
  const welcome = await tab.locator('.dock .ask-choices .btn').allInnerTexts();
  say("the chief of staff's first question shows its replies as buttons", welcome.join('|') === 'Plan my day today|Plan this week|Reply|Dismiss', welcome.join('|'));
  await tab.locator('.dock .ask-choices .btn.primary').click();
  await tab.waitForTimeout(400);
  say('choosing one sends it to that terminal, and later questions there go back to the usual rule', await tab.evaluate(() => fake.writes.some(([id, d]) => id === chiefPanel.ptyId && d === 'Plan my day today') && chiefPanel.welcome === false));

  await tab.evaluate(async () => {
    await saveSettings({ chief: '', journeyDone: false });
    for (const p of [...panels]) closePanel(p, { confirmed: true });
    updateJourneyButton();
  });
  await tab.waitForTimeout(300);
  say('until a chief of staff is set up, the empty window offers the journey', await tab.locator('#empty-journey').isVisible());

  // Someone who already has a harness that does this job says which one, and nothing is changed.
  await tab.locator('#empty-journey').click();
  await tab.waitForTimeout(200);
  await tab.locator('#journey .link-btn', { hasText: 'I already have one' }).click();
  const have = await tab.evaluate(() => ({ title: document.querySelector('#journey-main h1').innerText, rows: [...document.querySelectorAll('#journey-main .journey-row')].map((r) => r.firstChild.firstChild.textContent) }));
  await jm.locator('.journey-row', { hasText: /^manage/ }).click();
  await tab.evaluate(() => ((fake.started = null), (fake.madeFolder = null)));
  await tab.locator('#journey-go').click();
  await tab.waitForTimeout(400);
  say('someone who already has a chief of staff picks it from their harnesses', have.title === 'Which harness is your chief of staff?' && have.rows.includes('manage') && have.rows.includes('cli'), JSON.stringify(have));
  say('Use this one remembers it, and reads, makes and starts nothing', await tab.evaluate(() => settings.chief === 'manage' && settings.journeyDone === true && journey === null && fake.started === null && fake.madeFolder === null && panels.length === 0 && document.getElementById('empty-journey').hidden));
  await tab.evaluate(async () => {
    await saveSettings({ chief: '', journeyDone: false });
    updateJourneyButton();
  });

  // Someone who has not signed in to Claude Code is guided to do that before the first question.
  await tab.evaluate(() => (fake.ready = { installed: true, signedIn: false }));
  await tab.locator('#empty-journey').click();
  await tab.waitForTimeout(200);
  await tab.locator('#journey-go').click();
  await tab.waitForTimeout(300);
  const notReady = await tab.evaluate(() => ({ title: document.querySelector('#journey-main h1').innerText, rows: [...document.querySelectorAll('#journey-main .journey-row')].map((r) => r.innerText.replace(/\n/g, ' | ')), card: document.getElementById('journey-card').hidden }));
  say('Begin stops at Claude Code when it is not signed in, and says which part is missing', notReady.title === 'First, Claude Code' && notReady.rows[0].startsWith('Claude Code is installed') && notReady.rows[1].startsWith('You are not signed in') && notReady.rows[1].endsWith('Sign in'), JSON.stringify(notReady));
  await tab.locator('#journey-go').click();
  await tab.waitForTimeout(300);
  say('it does not go on until Claude Code is signed in', (await jm.locator('.journey-error').innerText()) === 'Claude Code is not signed in yet.' && (await jm.locator('h1').innerText()) === 'First, Claude Code');
  // Sign in runs Claude Code's own first-run setup in a hidden terminal, and shows each of its screens here.
  // The stand-in gives a new terminal the session id of an earlier one, so what that one did is cleared.
  await tab.evaluate(() => (fake.activity = {}));
  await jm.locator('.journey-row .btn', { hasText: 'Sign in' }).click();
  await tab.waitForTimeout(500);
  const screenIs = (text) => tab.evaluate(async (text) => {
    fake.writes.length = 0;
    journey.setupPanel.term.write('\x1b[2J\x1b[H' + text.replace(/\n/g, '\r\n'));
    await new Promise((r) => setTimeout(r, 1400));
  }, text);
  const setupText = () => tab.evaluate(() => document.getElementById('journey-setup')?.innerText.replace(/\n+/g, ' | ') || '');
  const sentKeys = () => tab.evaluate(() => fake.writes.filter(([id]) => id === journey.setupPanel?.ptyId).map(([, d]) => d));
  const hidden = await tab.evaluate(() => ({ background: journey.setupPanel.inBackground, cwd: journey.setupPanel.cwd, onScreen: visiblePanels().includes(journey.setupPanel), kept: currentWorkspace().some((w) => w.cwd === journey.setupPanel.cwd), text: document.getElementById('journey-setup').innerText }));
  say("Sign in starts Claude Code in a hidden terminal, in a folder of the app's own", hidden.background && !hidden.onScreen && hidden.cwd.endsWith('/Claude Panels/claude-code-setup') && !hidden.kept && hidden.text === 'Claude Code is getting ready.', JSON.stringify(hidden));
  await screenIs(" Let's get started.\n Choose the text style that looks best with your terminal\n To change this later, run /theme\n > Auto (match terminal)\n     Dark mode\n     Light mode\n");
  say("it accepts Claude Code's default theme without asking", (await sentKeys()).join('|') === '\r' && (await setupText()) === 'Claude Code is getting ready.', JSON.stringify(await sentKeys()));
  await screenIs(' Claude Code can be used with your Claude subscription or billed based on API usage.\n Select login method:\n > 1. Claude account with subscription · Individual, Team, or Enterprise\n   2. Anthropic Console account · API usage billing\n   3. 3rd-party platform · Bedrock, Microsoft Foundry, Google Vertex AI\n');
  say("Claude Code's question about how to sign in shows as rows in the journey", (await setupText()) === 'Claude Code asks: Select login method | Claude Code can be used with your Claude subscription or billed based on API usage. | Claude account with subscription | Individual, Team, or Enterprise | Anthropic Console account | API usage billing | 3rd-party platform | Bedrock, Microsoft Foundry, Google Vertex AI', await setupText());
  await tab.locator('#journey-setup .journey-row', { hasText: 'Anthropic Console account' }).click();
  await tab.waitForTimeout(200);
  const afterClick = await tab.evaluate(() => ({ spinner: document.querySelectorAll('#journey-setup .journey-row.sent .mark.working').length, sentRow: document.querySelector('#journey-setup .journey-row.sent')?.firstChild.firstChild.textContent, disabled: [...document.querySelectorAll('#journey-setup .journey-row')].every((r) => r.disabled) }));
  say('choosing an answer sends the keys that choose it, and shows a spinner on it until the terminal has taken it', (await sentKeys()).join('|') === '\x1b[B\r' && afterClick.spinner === 1 && afterClick.sentRow === 'Anthropic Console account' && afterClick.disabled, JSON.stringify(afterClick));
  await screenIs(' Opening browser to sign in...\n Paste code here if prompted >');
  say('while the sign-in is in the browser, the journey says so and takes a pasted code', (await setupText()).startsWith('Sign in on the page that opened in your browser.') && await tab.locator('#journey-setup .code input').count() === 1 && await tab.locator('#journey-setup .mark.working').count() === 1);
  await tab.locator('#journey-setup .code input').fill('abc-123');
  await tab.locator('#journey-setup .code .btn').click();
  say('a pasted code is sent to the terminal', (await sentKeys()).join('|') === 'abc-123\r');
  await screenIs(' Security notes:\n 1. Claude can make mistakes\n You should always review its responses.\n Press Enter to continue');
  say('something Claude Code wants read is shown as text with Continue', (await setupText()) === 'Security notes | 1. Claude can make mistakes | You should always review its responses. | Continue', await setupText());
  await tab.locator('#journey-setup .btn', { hasText: 'Continue' }).click();
  await tab.waitForTimeout(200);
  say('Continue sends Enter and shows a spinner', (await sentKeys()).join('|') === '\r' && await tab.locator('#journey-setup .btn .mark.working').count() === 1 && await tab.locator('#journey-setup .btn').isDisabled());
  await screenIs(' Loading your account');
  say('a screen that is only busy shows what Claude Code says it is doing, with a spinner', (await setupText()) === 'Loading your account' && await tab.locator('#journey-setup .waiting .mark.working').count() === 1, await setupText());
  await screenIs(' Detected a custom API key in your environment\n Do you want to use this API key?\n enter to confirm · esc to cancel');
  say("a question the journey does not know is shown in Claude Code's own words, with ways to answer it here", (await setupText()) === 'Claude Code asks: | Detected a custom API key in your environment | Do you want to use this API key? | Continue | Cancel | Send | Show its terminal' && await tab.locator('#journey-setup .code input').count() === 1 && await tab.evaluate(() => !visiblePanels().includes(journey.setupPanel)), await setupText());
  await tab.locator('#journey-setup .code input').fill('no thanks');
  await tab.locator('#journey-setup .code .btn').click();
  say('a typed answer is sent to the hidden terminal', (await sentKeys()).join('|') === 'no thanks\r');
  await screenIs(' Replace the saved login? (y/n)');
  await tab.locator('#journey-setup .btn', { hasText: 'Yes' }).click();
  say('a yes or no question gets Yes and No', (await sentKeys()).join('|') === 'y' && (await setupText()).startsWith('Claude Code asks: | Replace the saved login? (y/n) | Yes | No'), await setupText());
  // Its setup is over when it asks about trusting the folder it started in. That question is left alone.
  await tab.evaluate(() => (fake.ready = { installed: true, signedIn: true }));
  await screenIs(' Quick safety check: Is this a project you created or one you trust?\n > No, exit\n   Yes, I trust this folder\n');
  await tab.waitForTimeout(600);
  say("when Claude Code's setup is over, its terminal is closed unanswered and the journey carries on", await tab.evaluate(() => journey.setupPanel === null && fake.writes.length === 0 && !panels.some((p) => p.setupOnly)) && (await jm.locator('h1').innerText()) === 'Who is it working for?');
  await jm.locator('.link-btn', { hasText: 'Back' }).click();
  say('once it is signed in, that step does not show again', (await jm.locator('h1').innerText()) === 'Meet your chief of staff');
  await tab.evaluate(async () => {
    fake.ready = { installed: false, signedIn: false };
    await checkReady();
  });
  await tab.locator('#journey-go').click();
  await tab.waitForTimeout(300);
  await jm.locator('.journey-row .btn', { hasText: 'Open the page' }).click();
  say("when Claude Code is not on the Mac, the step opens Anthropic's page for installing it", (await jm.locator('.journey-row').first().innerText()).startsWith('Claude Code is not on this Mac') && await tab.evaluate(() => fake.opened === 'https://code.claude.com/docs/en/setup') && await jm.locator('.journey-row .btn', { hasText: 'Sign in' }).count() === 0);
  await jm.locator('.link-btn', { hasText: 'Back' }).click();
  await tab.locator('#journey .link-btn', { hasText: 'Skip for now' }).click();
  say('Skip for now closes it, and the empty window stops offering it', await tab.locator('#journey').isHidden() && await tab.locator('#empty-journey').isHidden());

  // Saying to carry on without learning your writing is taken as an answer, and is not asked twice.
  await tab.evaluate(async () => {
    await saveSettings({ journeyDone: false });
    await openJourney();
    journey.reach = { connectors: [{ name: 'claude.ai Google Calendar', state: 'connected' }], apps: [], error: null };
    Object.assign(journey.a, { name: 'Sam', help: ['plan'] });
    journeyGo(JOURNEY_STEPS.indexOf('look'));
  });
  await tab.locator('#journey-go').click();
  await tab.waitForTimeout(200);
  const noSource = await tab.evaluate(() => ({ text: document.querySelector('#journey-main p').innerText, go: document.getElementById('journey-go').innerText.trim() }));
  say('with no mail or chat connected, the question offers to connect one', noSource.text.endsWith('No mail or chat app is connected yet.') && noSource.go.startsWith('Connect mail or chat'), JSON.stringify(noSource));
  await tab.locator('#journey-go').click();
  say('Connect mail or chat goes back to what it can reach', (await jm.locator('h1').innerText()) === 'What it can reach' && (await jm.locator('.journey-row').last().innerText()).startsWith('No mail or chat app is connected'));
  await tab.locator('#journey-go').click();
  await tab.locator('#journey-go').click();
  await tab.locator('#journey-without').click();
  const without = await jm.locator('h1').innerText();
  await jm.locator('.link-btn', { hasText: 'Back' }).click();
  await tab.locator('#journey-go').click();
  say('Carry on without it goes on, and the question is not asked again', without === 'How it should act' && (await jm.locator('h1').innerText()) === 'How it should act' && await tab.evaluate(() => journey.a.noWriting === true));
  await tab.evaluate(() => closeJourney());

  // Claude Code asks in the terminal whether a new folder can be trusted. The setup terminal is in the
  // background, so the journey asks the question in its own window.
  await tab.evaluate(async () => {
    fake.ready = null;
    fake.folderIsNew = true;
    await openJourney();
    Object.assign(journey.a, { name: 'Sam', harness: 'chief2', folder: '/Users/sam/chief2', help: ['plan'] });
    await startChief();
    journey.panel.term.write('Accessing workspace:\r\n/Users/sam/chief2\r\nQuick safety check: Is this a project you created or one you trust?\r\n> No, exit\r\n  Yes, I trust this folder\r\n');
    await new Promise((r) => setTimeout(r, 300));
    scanApprovals();
  });
  await tab.waitForTimeout(400);
  await tab.waitForTimeout(900);
  const trust = await tab.evaluate(() => ({ ask: document.querySelector('.journey-ask')?.innerText.replace(/\n+/g, ' | ') || '', buttons: [...document.querySelectorAll('.journey-ask .btn')].map((b) => `${b.innerText}${b.classList.contains('primary') ? '*' : ''}`), terminalShown: Boolean(peeked) || visiblePanels().includes(journey.panel) }));
  say("Claude Code's question about a new folder is asked in the setup window, with no terminal shown", trust.ask.startsWith('Claude Code asks whether you trust this folder. | Panels made ~/chief2 a moment ago, and it is empty.') && trust.buttons.join('|') === 'Trust this folder*|Do not trust it' && trust.terminalShown === false, JSON.stringify(trust));
  await tab.evaluate(() => (fake.writes.length = 0));
  await tab.locator('.journey-ask .btn.primary').click();
  await tab.waitForTimeout(200);
  say('the answer you choose is sent to that terminal as the keys that choose it', await tab.evaluate(() => fake.writes.length === 1 && fake.writes[0][0] === journey.panel.ptyId && fake.writes[0][1] === '\x1b[B\r'), await tab.evaluate(() => JSON.stringify(fake.writes)));
  await tab.evaluate(() => {
    journey.panel.term.write('\x1b[2J\x1b[H');
    journey.madeFolder = false;
  });
  await tab.waitForTimeout(1300);
  const gone = await tab.evaluate(() => document.querySelectorAll('.journey-ask').length);
  await tab.evaluate(() => journey.panel.term.write('Is this a project you created or one you trust?\r\n> No, exit\r\n  Yes, I trust this folder\r\n'));
  await tab.waitForTimeout(1500);
  say('for a folder that was already there, trusting it is not the highlighted answer', gone === 0 && (await tab.evaluate(() => [...document.querySelectorAll('.journey-ask .btn')].map((b) => b.classList.contains('primary')).join())) === 'false,false' && (await tab.locator('.journey-ask small').innerText()).includes('which was already there'));
  await tab.evaluate(() => journey.panel.term.write('\x1b[2J\x1b[H'));
  await tab.waitForTimeout(1300);
  // A setup that never shows a result still finishes, once a page has been approved and its terminal is still.
  await tab.evaluate(() => fake.app('jd2', 'draft', { from: journey.panel.number, draft: { title: 'What I will set up', kind: 'document', text: '# What I will set up', action: 'Set it up' }, waitMs: 20000 }));
  await tab.waitForTimeout(1500);
  say('the plan opens by itself after the question is answered', await tab.locator('#review-dialog[open] .review-title').count() === 1);
  await tab.locator('#review-dialog .btn.primary').click();
  await tab.waitForTimeout(1200);
  const waiting = await tab.evaluate(() => {
    fake.activity[journey.panel.sessionId] = { working: false, line: 'Everything is saved.' };
    return JOURNEY_STEPS[journey.step];
  });
  await tab.waitForTimeout(3200);
  const still = await tab.evaluate(() => {
    window.setup2 = journey.panel;
    const p = journey.panel;
    const why = { draft: drafts.filter((d) => d.panel === p).length, review: reviewDialog.open, prompt: Boolean(p.prompt), light: p.lightState, seen: journey.draftSeen, result: results.some((r) => r.panel === p) };
    journey.stillSince = Date.now() - 60000;
    scanApprovals();
    return why;
  });
  await tab.waitForTimeout(300);
  say('a setup that shows no result still ends once its terminal has been still for a while', waiting === 'meet' && await tab.evaluate(() => JOURNEY_STEPS[journey.step] === 'done' && peeked === null) && (await jm.locator('p').innerText()) === 'It is set up in ~/chief2.', JSON.stringify(still));
  await tab.locator('#journey-edit').click();
  await tab.waitForTimeout(400);
  say('Edit further brings the setup session to the screen', await tab.evaluate(() => journey === null && journeyEl.hidden && setup2.inBackground === false && focused === setup2 && visiblePanels().includes(setup2)));

  // What a real first run showed on 15 December 2026: Claude Code offers its fullscreen display while the
  // first message is already running, and answering it cut that message short.
  await tab.evaluate(async () => {
    for (const p of [...panels]) closePanel(p, { confirmed: true });
    fake.folderIsNew = false;
    fake.activity = {};
    await saveSettings({ chief: '', journeyDone: false, classicDisplay: false });
    await openJourney();
    Object.assign(journey.a, { name: 'Sam', harness: 'chief3', folder: '/Users/sam/chief3', help: ['plan'] });
    await startChief();
    fake.writes.length = 0;
  });
  const chiefScreen = (text) => tab.evaluate(async (text) => { journey.panel.term.write('\x1b[2J\x1b[H' + text.replace(/\n/g, '\r\n')); await new Promise((r) => setTimeout(r, 1400)); }, text);
  const chiefKeys = () => tab.evaluate(() => fake.writes.filter(([id]) => id === journey.panel.ptyId).map(([, d]) => d));
  const stageNow = () => tab.evaluate(() => document.querySelector('.journey-stage.now')?.innerText.replace(/\n+/g, ' | ') || '');
  say('before Claude has said anything, the first stage says what is happening', (await stageNow()) === 'Getting to know your work | Claude Code is starting in its folder.', await stageNow());
  await chiefScreen('  first piece of work in a new terminal.\n' + '─'.repeat(60) + '\n  Try the new fullscreen renderer?\n \n  · Flicker-free output: no more flashing during long responses\n  · Selected text auto-copies to your clipboard\n\n  > 1. Yes, try it\n    2. Not now\n\n  enter to confirm · esc to cancel\n· Contemplating…');
  say("Claude Code's offer of its fullscreen display is turned down for now by the app, and not shown", (await chiefKeys()).join('|') === '\x1b[B\r' && await tab.locator('.journey-ask').count() === 0, JSON.stringify(await chiefKeys()));
  // Claude is now at its prompt with nothing running. After a while the app asks it once to carry on.
  await chiefScreen('─'.repeat(60) + '\n> \n' + '─'.repeat(60) + '\n  auto mode on');
  const early = await stageNow();
  await tab.evaluate(() => {
    fake.writes.length = 0;
    journey.quietSince = Date.now() - 20000;
    scanApprovals();
  });
  await tab.waitForTimeout(400);
  say('a first message that was cut short is noticed, and Claude is asked once to carry on', early === 'Getting to know your work | It is reading your answers.' && (await chiefKeys())[0] === 'Carry on with the setup from your first message.' && (await stageNow()) === 'Getting to know your work | It had stopped, so Panels has asked it to carry on.', JSON.stringify([early, await chiefKeys(), await stageNow()]));
  await tab.evaluate(() => {
    fake.writes.length = 0;
    journey.quietSince = Date.now() - 20000;
    scanApprovals();
  });
  say('it is not asked a second time while that is still fresh', (await chiefKeys()).length === 0);
  // While Claude is working, a still screen is not taken for a stop.
  const busyRun = await tab.evaluate(async () => {
    const stage = [...document.querySelectorAll('.journey-stage')];
    journey.nudged = 0;
    journey.panel.term.write('\x1b[2J\x1b[H· Contemplating… (esc to interrupt)\r\n');
    await new Promise((r) => setTimeout(r, 300));
    journey.quietSince = Date.now() - 60000;
    scanApprovals();
    journey.lastScreen = screenText(journey.panel);
    journey.quietSince = Date.now() - 60000;
    scanApprovals();
    return { writes: fake.writes.length, stages: stage.length };
  });
  say('a still screen is not taken for a stop while Claude is working', busyRun.writes === 0);
  // What Claude asks through Panels shows under the step it is on, and not also at the bottom right.
  await tab.evaluate(() => fake.data(journey.panel.ptyId, ['\x1b[2J\x1b[H', '─'.repeat(60), ' Read file', '', '   /Users/sam/chief3/notes.md', '', ' Do you want to proceed?', ' ❯ 1. Yes', '   2. No, and tell Claude what to do differently (esc)', '', ' Esc to cancel', ''].join('\r\n')));
  await tab.waitForTimeout(1500);
  const askedHere = await tab.evaluate(() => ({ under: document.querySelector('.journey-stage.now .journey-ask')?.innerText.replace(/\n+/g, ' | ') || '', dock: document.querySelector('.dock') ? document.querySelector('.dock').innerText : '', prompt: Boolean(journey.panel.prompt) }));
  say("Claude's question shows once, under the step it is on, and not also at the bottom right", askedHere.prompt && askedHere.under.includes('Yes') && askedHere.under.includes('No') && askedHere.dock === '', JSON.stringify(askedHere));
  await tab.locator('.journey-stage.now .journey-ask .btn.primary').click();
  await tab.waitForTimeout(200);
  say('answering it there answers it in the terminal', await tab.evaluate(() => fake.writes.some(([id, d]) => id === journey.panel.ptyId && d === '1')));
  // If asking it to carry on does not start it, the journey says so and offers its terminal.
  await chiefScreen('─'.repeat(60) + '\n> \n' + '─'.repeat(60) + '\n  auto mode on');
  await tab.evaluate(() => {
    journey.nudged = Date.now() - 60000;
    journey.quietSince = Date.now() - 60000;
    scanApprovals();
  });
  await tab.waitForTimeout(300);
  say('if it still has not started, the journey says the setup stopped and offers its terminal', (await stageNow()).startsWith('Getting to know your work | The setup stopped before it finished. | Claude is at its prompt and has not carried on.') && await tab.locator('.journey-ask .btn', { hasText: 'Show its terminal' }).count() === 1, await stageNow());
  await tab.evaluate(() => closeJourney());

  console.log(problems.length ? problems.join('\n') : 'No errors in the window.');
  await browser.close();
  if (failed || problems.length) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
