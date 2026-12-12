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

  console.log(problems.length ? problems.join('\n') : 'No errors in the window.');
  await browser.close();
  if (failed || problems.length) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
