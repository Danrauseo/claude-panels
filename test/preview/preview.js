// Opens the app's window in a plain browser with a stand-in back end, sets up a busy afternoon of work,
// and saves pictures of each part of the design. It is for looking at design changes without starting
// Electron or Claude. It needs Playwright, which is not one of the app's own dependencies:
//   npm install --no-save playwright && npx playwright install chromium
//   node test/preview/preview.js [folder for the pictures] [claude|blue]
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const out = path.resolve(process.argv[2] || 'preview-pictures');
const theme = process.argv[3] || 'claude';
const page = (name) => path.join(out, `${theme}-${name}.png`);

const RESET = '\x1b[0m';
const DIM = '\x1b[2m';
const BOLD = '\x1b[1m';
const ORANGE = '\x1b[38;2;217;119;87m';
const GREEN = '\x1b[38;2;140;207;156m';

const lines = (...rows) => rows.join('\r\n') + '\r\n';
const inputBox = (cols = 60) => lines('', DIM + '─'.repeat(cols) + RESET, '❯ ', DIM + '─'.repeat(cols) + RESET, DIM + '  ⏵⏵ accept edits on (shift+tab to cycle)' + RESET);

const SCREENS = {
  manage: lines(
    `${ORANGE} ✻${RESET} ${BOLD}Claude Code${RESET}`,
    '',
    `${DIM}> Put together the October board pack. Use the finance and research sessions.${RESET}`,
    '',
    `${ORANGE}⏺${RESET} I have opened three terminals for this job, "Board pack":`,
    '',
    '  - terminal 3 pulls the third quarter numbers from finance-data',
    '  - terminal 4 fixes the chart export in web-app',
    '  - terminal 5 gathers the market notes in research',
    '',
    `${ORANGE}⏺${RESET} ${BOLD}panels - wait_for_report${RESET} ${DIM}(terminals: 3, 4, 5)${RESET}`,
    `${DIM}  ⎿  Waiting for reports. Terminal 3 has a question for you.${RESET}`,
    '',
    `${ORANGE}✻${RESET} ${DIM}Waiting… (2m 14s · esc to interrupt)${RESET}`
  ),
  cli: lines(
    `${DIM}> Add a --json flag to the status command and cover it with tests.${RESET}`,
    '',
    `${ORANGE}⏺${RESET} I'll add the flag in the command definition first.`,
    '',
    `${ORANGE}⏺${RESET} ${BOLD}Update${RESET}(src/commands/status.js)`,
    `${DIM}  ⎿  Updated src/commands/status.js with 14 additions and 2 removals${RESET}`,
    '',
    `${ORANGE}⏺${RESET} ${BOLD}Bash${RESET}(npm test -- status)`,
    `${DIM}  ⎿  Running…${RESET}`,
    '',
    `${ORANGE}✢${RESET} ${DIM}Running the tests… (38s · esc to interrupt)${RESET}`
  ),
  pack: lines(
    `${DIM}> Check the page numbers in the draft pack.${RESET}`,
    '',
    `${ORANGE}⏺${RESET} The page numbers are right on all 24 pages. The contents page matches them.`,
    '',
    `${DIM}✻ Worked for 41s${RESET}`
  ) + inputBox(),
  finance: lines(
    `${ORANGE}⏺${RESET} I have drafted the email to Priya.`,
    '',
    DIM + '─'.repeat(70) + RESET,
    ' ☐ Email to Priya',
    '',
    'Send this email to Priya about the third quarter numbers?',
    '',
    '❯ 1. Send it (Recommended)',
    '     Sends the email now from your account.',
    '  2. Save it as a draft',
    '     Keeps it in Drafts so you can change it first.',
    '  3. Change it',
    '  4. Type something.',
    '',
    DIM + 'Enter to select · ↑/↓ to navigate · Esc to cancel' + RESET
  ),
  web: lines(
    `${ORANGE}⏺${RESET} The export fails because the chart library is one version behind.`,
    '',
    DIM + '─'.repeat(70) + RESET,
    ' Bash command',
    '',
    '   npm install chart-kit@4.2.1 --save-exact && npm run build',
    '   Update the chart library and rebuild',
    '',
    ' Do you want to proceed?',
    ' ❯ 1. Yes',
    "   2. Yes, and don't ask again for npm install commands",
    '   3. No, and tell Claude what to do differently (esc)',
    '',
    DIM + ' Esc to cancel · Tab to amend' + RESET
  ),
  research: lines(
    `${DIM}> Gather the market notes for the board pack.${RESET}`,
    '',
    `${ORANGE}⏺${RESET} ${BOLD}Agent${RESET}(Read the three analyst reports)`,
    `${ORANGE}⏺${RESET} ${BOLD}Agent${RESET}(Summarise competitor pricing)`,
    '',
    `${GREEN}✶${RESET} ${DIM}Researching… (1m 52s · esc to interrupt)${RESET}`
  ),
};

const EMAIL =
  'Send this email to Priya about the third quarter numbers?\n\n' +
  '**To:** Priya Shah\n**Subject:** Third quarter numbers for the board pack\n\n' +
  'Hi Priya,\n\n' +
  'The third quarter numbers are ready. Revenue was £4.82m, which is 6% above the second quarter. ' +
  'Costs were £3.97m, so the margin is 17.6%.\n\n' +
  'Two things need your eye before Thursday. The `Northern region` figure includes a one-off contract of £210k, ' +
  'and I have shown it on its own line. The headcount number is from the September payroll run, not the October one.\n\n' +
  'The full table is in the shared folder. Could you confirm the two notes above by Wednesday?\n\n' +
  'Thanks,\nSam';

async function main() {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const tab = await context.newPage();
  const problems = [];
  tab.on('pageerror', (e) => problems.push(`error: ${e.message}`));
  tab.on('console', (m) => m.type() === 'error' && problems.push(`console: ${m.text()}`));
  await tab.addInitScript({ path: path.join(__dirname, 'fake-api.js') });
  await tab.goto(`file://${path.resolve(__dirname, '../../renderer/index.html')}?theme=${theme}`);
  await tab.waitForTimeout(600);
  await tab.screenshot({ path: page('1-empty') });

  // Two terminals you opened yourself, then three that Claude in terminal 1 opened for a job.
  await tab.evaluate(
    async ({ SCREENS, EMAIL }) => {
      const home = '/Users/sam';
      fake.repos = ['/code/cli', '/code/web-app'];
      const open = async (dir, harnessName, screen) => {
        const p = addPanel();
        await launch(p, dir, { harnessName, title: harnessName });
        fake.data(p.ptyId, screen);
        return p;
      };
      await open(`${home}/work/manage`, 'manage', SCREENS.manage);
      await open(`${home}/code/cli`, 'cli', SCREENS.cli);
      const ask = (n, folder, harnessName, task) =>
        fake.open('open' + n, { from: 1, folder: `${home}/${folder}`, harnessName, task, background: true, wait: true, job: 'Board pack' });
      await ask(3, 'work/finance-data', 'finance', 'Pull the third quarter numbers and email them to Priya.');
      await ask(4, 'code/web-app', 'web-app', 'Fix the chart export.');
      await ask(5, 'work/research', 'research', 'Gather the market notes.');
      const byNumber = (n) => panels.find((p) => p.number === n);
      fake.data(byNumber(3).ptyId, SCREENS.finance);
      fake.data(byNumber(4).ptyId, SCREENS.web);
      fake.data(byNumber(5).ptyId, SCREENS.research);
      const pack = await open(`${home}/work/board-pack`, null, SCREENS.pack);

      const now = Date.now();
      const about = {
        s1: 'Put together the October board pack',
        s2: 'Add a --json flag to the status command',
        s3: 'Third quarter numbers for Priya',
        s4: 'Fix the chart export',
        s5: 'Market notes for the board pack',
        [pack.sessionId]: 'Check the page numbers in the draft pack',
      };
      fake.sessions = panels.map((p) => ({ id: p.sessionId, cwd: p.cwd, title: about[p.sessionId], aiTitle: about[p.sessionId], customTitle: null, firstPrompt: '', lastPrompt: '', updated: now, created: now, folderExists: true }));
      for (let i = 0; i < 6; i++) {
        fake.sessions.push({ id: 'old' + i, cwd: `${home}/code/cli`, title: ['Tidy the release notes', 'Speed up the login tests', 'Rename the config loader', 'Plan the pricing page', 'Fix the flaky upload test', 'Draft the hiring plan'][i], aiTitle: null, customTitle: null, firstPrompt: '', lastPrompt: '', updated: now - (i + 1) * 5400000, created: now - (i + 2) * 5400000, folderExists: true });
      }
      const tools = (...list) => list.map(([label, detail, open, commands = []]) => ({ label, detail, open, commands }));
      fake.activity = {
        s1: { working: true, pending: 'panels wait_for_report', agents: [], tools: tools(['Panels', 'Opened 3 terminals · waiting for reports', true]), line: 'I have opened three terminals for this job.' },
        s2: { working: true, pending: 'Bash npm test', agents: [], tools: tools(['Files', 'Edited 2 files', false], ['Terminal', 'Running 1 command', true, ['npm test -- status']]), line: "I'll add the flag in the command definition first." },
        s3: {
          working: true, agents: [], tools: tools(['Sheets', 'Read 2 sheets', false], ['Gmail', 'Drafting 1 email', true]), line: 'I have drafted the email to Priya.',
          asks: [{ name: 'AskUserQuestion', input: { questions: [{ header: 'Email to Priya', question: EMAIL, multiSelect: false, options: [
            { label: 'Send it (Recommended)', description: 'Sends the email now from your account.' },
            { label: 'Save it as a draft', description: 'Keeps it in Drafts so you can change it first.' },
            { label: 'Change it', description: 'Tell Claude what to change, and it will show you a new draft.' },
          ] }] } }],
        },
        s4: {
          working: true, agents: [], tools: tools(['Files', 'Read 6 files', false], ['Terminal', 'Ran 3 commands', true, ['npm ls chart-kit', 'npm run build', 'npm test']]), line: 'The export fails because the chart library is one version behind.',
          asks: [{ name: 'Bash', input: { command: 'npm install chart-kit@4.2.1 --save-exact && npm run build', description: 'Update the chart library and rebuild' } }],
        },
        s5: { working: true, tools: tools(['Web', 'Searched 4 times', true]), line: 'Gathering the market notes.', agents: [{ id: 'a1', description: 'Read the three analyst reports', since: now - 110000 }, { id: 'a2', description: 'Summarise competitor pricing', since: now - 60000 }] },
        [pack.sessionId]: { working: true, agents: [], tools: tools(['Files', 'Read 1 file', false]), line: 'The page numbers are right on all 24 pages.' },
      };
      sessions = await api.listSessions();
      updateTitles();
      setFocus(byNumber(1));
      await refreshMentions();
      // Terminal 6 finishes while you are looking at terminal 1.
      fake.activity[pack.sessionId].working = false;
      await refreshMentions();
      scanApprovals();
      toggleSidebar(true);
    },
    { SCREENS, EMAIL }
  );
  await tab.waitForTimeout(1500);
  await tab.screenshot({ path: page('2-working') });

  await tab.evaluate(() => openReview());
  await tab.waitForTimeout(300);
  await tab.screenshot({ path: page('3-review-email') });
  await tab.keyboard.press('ArrowRight');
  await tab.waitForTimeout(200);
  await tab.screenshot({ path: page('4-review-command') });
  await tab.keyboard.press('Escape');

  await tab.evaluate(() => openSearch());
  await tab.waitForTimeout(400);
  await tab.screenshot({ path: page('5-find') });
  await tab.keyboard.type('sess');
  await tab.waitForTimeout(300);
  await tab.screenshot({ path: page('6-find-actions') });
  await tab.keyboard.press('Escape');

  // The job finishes: every session it would close has stopped.
  await tab.evaluate(async () => {
    for (const n of [3, 4, 5]) {
      const p = panels.find((x) => x.number === n);
      p.term.write('\x1b[2J\x1b[H⏺ Finished and reported back to terminal 1.\r\n');
      fake.activity[p.sessionId] = { ...fake.activity[p.sessionId], working: false, asks: [], agents: [], tools: fake.activity[p.sessionId].tools.map((t) => ({ ...t, open: false })) };
    }
    await new Promise((r) => setTimeout(r, 300));
    scanApprovals();
    await refreshMentions();
  });
  await tab.waitForTimeout(900);
  await tab.screenshot({ path: page('7-job-finished') });

  await tab.evaluate(() => closePanel(panels.find((p) => p.number === 2)));
  await tab.waitForTimeout(350);
  await tab.screenshot({ path: page('8-confirm') });
  await tab.keyboard.press('Escape');

  await tab.evaluate(() => showPeek(panels.find((p) => p.number === 4)));
  await tab.waitForTimeout(500);
  await tab.screenshot({ path: page('9-peek') });
  await tab.evaluate(() => hidePeek());

  await tab.evaluate(() => toggleShortcuts());
  await tab.waitForTimeout(300);
  await tab.screenshot({ path: page('10-shortcuts') });
  await tab.keyboard.press('Escape');

  await tab.evaluate(() => openSettings('sessions'));
  await tab.waitForTimeout(300);
  await tab.screenshot({ path: page('11-settings') });
  await tab.keyboard.press('Escape');

  await tab.evaluate(() => toggleStack());
  await tab.waitForTimeout(1800);
  await tab.screenshot({ path: page('12-stack') });

  await browser.close();
  console.log(problems.length ? problems.join('\n') : 'No errors in the window.');
  console.log(`Pictures saved in ${out}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
