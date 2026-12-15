# Claude Panels

A small Mac app that runs several Claude Code sessions side by side in one window.

## Installing it

The easiest way is to let Claude Code do it. Open Terminal, start `claude`, and paste:

```text
Install Claude Panels for me by following https://github.com/Danrauseo/claude-panels/blob/main/INSTALL.md
```

Claude checks your Mac, downloads the code, builds the app for your Mac's chip, signs it on your Mac, and puts it in your Applications folder. [INSTALL.md](INSTALL.md) has the steps it follows, and you can run them yourself too.

You need macOS 13 or newer, Node.js 18 or newer, Apple's command line tools, and Claude Code. Claude Code 2.1.232 or newer is needed for `@` between sessions.

### Signing

The app is built and signed on your own Mac, so macOS opens it without warnings. The first build makes a "Claude Panels Signing" certificate on your Mac, and macOS asks for your password once to trust it. You can also make it yourself with `npm run create-cert`.

The certificate matters because macOS remembers the permissions you give the app, such as "Claude Panels would like to access data from other apps", by its certificate. Without one, every update counts as a new app and macOS asks again. If you cancel the password prompt, or set `CLAUDE_PANELS_NO_CERT=1`, the app gets a basic (ad-hoc) signature instead.

macOS asks about data from other apps when something running in a terminal, such as Claude Code or your shell, reads another app's files. Click Allow if you want those reads to work.

To sign with a certificate you already have, put its name in `build/signing-identity.local` or in the `CLAUDE_PANELS_SIGNING_IDENTITY` environment variable.

The app is not notarized by Apple, so a copy built on one Mac and sent to another will be blocked there. Each person should build their own copy.

### Updating

New versions are published as [GitHub releases](https://github.com/Danrauseo/claude-panels/releases). The app checks for a newer release when it starts and every six hours, and you can check yourself with **Claude Panels > Check for Updates**. When there is one, an **Update to v…** button appears in the top bar. Click it to see the release notes. The app then downloads that version, rebuilds and signs itself, and restarts with your terminals back where they were. This takes a few minutes.

The app updates from the folder you downloaded it to, so keep that folder. If you have changed files in it, the update puts your changes aside and keeps them, because it needs the released files. After it restarts, the app tells you which files, and `git stash list` in that folder shows what was put aside. Your settings are kept in a different place, and an update does not change them. If two copies of the app are open at once, each saves only the settings it changed, so one cannot put its older values back over the other's. The limits on how many terminals Claude may open were fixed in the code before v0.13.0. They are now in **Settings**, on the **Sessions** page.

Copies installed before release updates were added need one manual update. Quit the app, then run this in the folder you downloaded it to:

```bash
git pull && npm install && npm run install-app
```

For quick testing without installing, run `npm start`. A copy started this way uses the same settings and saved terminals as the installed app, so quit the installed app first. To run the two at the same time, give the test copy a settings folder of its own:

```bash
CLAUDE_PANELS_PROFILE=/path/to/an/empty/folder npm start
```

### Publishing a new version

Commit and push your changes, then run one of these. Each one bumps the version, tags it, pushes it and publishes a GitHub release with the changes since the last release as its notes. It needs the GitHub CLI (`gh`) signed in.

```bash
npm run release            # 0.1.0 -> 0.1.1, for fixes
npm run release -- minor   # 0.1.4 -> 0.2.0, for new features
npm run release -- major   # 0.9.0 -> 1.0.0
```

Add `--notes notes.md` to use your own release notes.

## Looking at design changes without starting the app

`test/preview/preview.js` opens the app's window in a plain browser with a stand-in back end, sets up a busy afternoon of work, and saves pictures of each part of the design in both sets of colours. `test/preview/check.js` clicks through the main actions in the same way and prints PASS or FAIL for each one. Both need Playwright, which is not one of the app's own dependencies:

```
npm install --no-save playwright
npx playwright install chromium
node test/preview/preview.js preview-pictures claude
node test/preview/check.js
```

`npm test` runs the tests for the parts that need no window, such as schedules, the Sessions list and the words Claude is given back. It needs nothing extra.

## Shortcuts

| Shortcut | What it does |
| --- | --- |
| ⌘N | New terminal |
| ⌘K | Find an open terminal, a past session or an action. Open terminals are listed first. Type a terminal's number and press Enter to go to it |
| ⌘I | Read everything that is waiting for your answer in a larger window, one at a time, and answer it there |
| ⌃Tab | Go to the next terminal. ⌃⇧Tab goes to the previous one |
| ⌘↓ | Show the sessions this terminal mentioned with @, one at a time, full window |
| ⌘⇧↓ | Show this terminal and every session it mentioned side by side, hiding the others. Press it again, or ⌘↑, to show all terminals |
| ⌘← ⌘→ | Move between those mentioned sessions |
| ⌘↑ | Go back to the terminal you started from, or from the group view to all terminals |
| ⌘S | Stack view of open harnesses. Press it again to show all terminals |
| ⌘R | Resume the terminals you had open when the app last closed |
| ⌘O | Choose a folder for a new terminal |
| ⌘⇧C | Copy Claude's whole last reply, however long |
| ⌥ drag | Select text in the terminal for ⌘C, even while Claude Code is using the mouse |
| ⌘U | Choose files and add their paths to the selected terminal. You can also drag files onto a terminal |
| ⌘F | Make the selected terminal fill the window. Press it again to show all terminals. Double-clicking a terminal's top bar does the same. While one fills the window, ⌘1 to ⌘9 switch which one |
| ⌘B | Move the selected terminal to the background, or open a background session as a panel again |
| ⌘J | Show or hide the Sessions list at the side of the window |
| ⌘W | Close the selected terminal |
| ⌘1 to ⌘9 | Jump to a terminal, or in the stack view open a harness. For a background session, this shows it in the drawer. You can also click "terminal 5" or "@5-name" in Claude's reply |
| ⌘L | Put the last panel at the bottom or on the side when an odd number are open |
| @ | At the start of a word in Claude, list your other terminals to mention |
| ⌘, | Settings |
| ⌘/ | A window listing every shortcut. ⌘? works too |
| Shift+Enter | New line in Claude |

## Setting up a chief of staff

Panels works best with one harness that knows your work and hands it out to the others. The first time the app opens, a short journey sets one up around you. You can also open it later from ⌘K, with **Set up a chief of staff**, and the empty window offers it until you have one.

The app draws the questions itself, so answering them costs no tokens. A card on the right is a portrait of your chief of staff. Each answer adds a line to it, and a line that is still missing says what you would gain by filling it in.

Before the first question, Panels checks that Claude Code is on this Mac and signed in, because nothing after it works without both. If something is missing, a step called **First, Claude Code** says which part, and it can open Anthropic's page for installing Claude Code. Someone who is already set up never sees this step.

A new Claude Code asks a few things in its terminal before its first session: a theme, how to sign in, a sign-in in the browser, and some notes to read. **Sign in** runs that setup in a hidden terminal, in a folder of the app's own, and shows each screen in the journey's window. A click sends the keys that choose that answer, and the answer shows a spinner until the terminal has taken it. Two things it answers for you, because they only change how the terminal looks. It takes Claude Code's own default theme. It answers "Not now" to Claude Code's offer of its fullscreen display, which changes nothing, and Claude Code offers it again later in a terminal you can see. A screen the journey does not recognise is shown in Claude Code's own words, with Continue, Cancel and a box to type an answer, so the terminal can stay out of sight. Showing the terminal itself is a last resort, offered as a small link on such a screen.

1. **Who it works for.** Your name, your work in a sentence or two, and what to call the harness.
2. **What it should help with.** You choose as many kinds of work as you like.
3. **How you work with Claude.** How much you have used Claude Code, and how you feel about handing work over, are two separate questions. The first sets how much it explains. The second sets how often it checks with you.
4. **What it can reach.** Panels asks Claude Code which connectors you have, and looks at the names of the apps in your Applications folder. It lists the services that serve the work you chose, and always your mail and chat, because that is where it learns how you write. One that needs a sign-in has a **Sign in** button, which opens the page in your browser. An app that is on the Mac and not connected has a **Connect** button when Anthropic's own plugin list has a plugin for it, and the plugin is added to this harness only.
5. **Let it look around.** You choose which of the folders you already use with Claude it should know about. Harnesses you already have start ticked. You also choose where it learns how you write: any mail or chat app that is connected, and writing you paste. None of those is chosen for you. If you choose more than one place, Claude reads each and notes where you write differently, because people often write one way in mail and another in chat. Its guide to your writing then has a section for each place, and it uses the register of the place a piece of writing is going to.

   If you go on with nothing for it to learn from, one more screen asks whether you are sure. It says what you lose, and offers to learn from the places that are connected, or to connect one if none is. **Carry on without it** is there too, as the quiet button, and the question is not asked twice.
6. **How it should act.** One sentence made from your answers, with underlined words you can change.

**Set it up** creates the folder, adds it and the folders you chose as harnesses, and starts the setup in a background terminal. The journey stays on screen and shows the setup as three stages: getting to know your work, showing you what it will set up, and setting it up. The stage in progress shows the last things Claude said. Before Claude has said anything, it says where the setup is and what Claude's tools have done so far. No terminal is shown while the setup is going well.

Anything Claude asks during the setup, such as leave to use a tool, shows once, under the stage it is on. It does not also show as a card at the bottom right.

Answering one of Claude Code's own questions can cut short the first message, which is already running behind it. If Claude's terminal goes quiet at its prompt before any plan has been shown, the app asks it once to carry on. If that does not start it, the journey says the setup has stopped and offers its terminal.

**What it sets up.** A chief of staff is more than one file of instructions. What it makes follows the work you chose, and all of it is inside its own folder.

- Always: `CLAUDE.md`, and a `journal` folder with a note for each day.
- Keeping track of promises: a list of what is open, and a second file that finished items move to.
- Planning: two short skills, for the start and the end of the day.
- Writing in your voice: a guide to how you write, if it learnt one, and a `drafts` folder.
- Notes on people: a `people` folder, with a rule in its instructions that those notes are private.

It is told to add no hooks, to change no permission or connector settings, and to schedule nothing, because those act without you seeing each time. These limits are instructions to Claude. Panels does not enforce them, and whether a write asks you first depends on that terminal's permission mode.

**How you approve it.** Before it makes anything, a page titled "What I will set up" lists every file and folder with a line on what each is for. You can approve it or say what to change, and the page comes back. Your answer about handing work over then decides how much more you see. If you like to see each step, each file opens as its own page. If you want the decisions that matter, you see the plan and its instructions. If you want it to get on with it, you see the plan only. **When it is ready.** The journey ends on a screen that lists everything it made, and you can open any of it from there. **Get started** opens a new terminal for your chief of staff. It is a new session, so it starts under the instructions that were just written, and it opens with a short welcome and three first things to try, each as a button. The setup session stays in the background. **Edit further**, the quiet button beside it, brings that session to the screen if you want to change what it made.

Claude Code asks once whether a new folder can be trusted, and it asks in the terminal. The journey asks that question in its own window, says what trusting a folder allows, and sends your answer to the terminal. Trusting is the highlighted answer only for a folder that Panels has just made, which is empty.

**If you already have harnesses.** The journey opens by itself only for someone with no harnesses and nothing to resume. Everyone else finds it in ⌘K, and in the empty window until they have used or skipped it.

- If one of your harnesses already does this job, choose **I already have one** on the first screen and pick it. Panels remembers which it is. Nothing in that harness is read or changed.
- If you have harnesses and no chief of staff, the journey sets one up beside them. Your harnesses are listed first on the folders step and start ticked, because they are what a chief of staff hands work to.
- If you point the journey at a folder that already has instructions, Claude is told to read them first, and the plan page says what it would keep and what it would change.

What the journey cannot do: it cannot sign in for you, it only knows a short list of well-known services, and it cannot see services you use in a browser. Reading your mail or chat to learn how you write is part of the first session, so it uses your Claude plan and the messages go to Claude as they would in any session.

## Starting Claude in a harness

A harness is a saved folder with a short name. Each new terminal opens with a text box.

- Type `/` to see your harnesses, then pick one with the arrow keys and press Enter. For example `/notes` starts Claude in your notes folder.
- Type `/add notes` and press Enter to choose a folder and save it as `/notes`.
- `/browse` opens a folder chooser and `/home` starts in your home folder.
- You can also paste a folder path, or pick a recent folder.

Claude uses the CLAUDE.md and settings it finds in the folder you start it in. You can also add and remove harnesses on the Harnesses page of Settings. Under the table it lists your recent folders that are not harnesses yet, each with an **Add** button that saves it as a harness named after the folder.

### Model and advisor

Settings is split into pages: Harnesses, Files, Sessions, Display and Simple. The Harnesses page is a table. Its first row, **Default**, sets the model and advisor for your sessions, and each harness has a row below it. The advisor is a stronger model that Claude can consult at key moments, the same as Claude Code's `/advisor` command. For example, you can run sessions on Sonnet or Haiku with Opus as the advisor.

- Each harness row has its own **Model** and **Advisor** menus and a **Code Mode** switch. **Default** in a menu uses the choice in the Default row. Changes on this page are saved straight away.
- In the Default row, **Claude Code's** leaves the choice to Claude Code. The advisor can also be **Off**, which turns it off even if Claude Code's own settings turn it on.
- A session's harness is the one it was started in, or else the saved harness its folder is in. A session in no harness uses the defaults.
- The app applies these when it starts or resumes a session, so a resumed session uses the harness's current choice. Inside a session, `/model` and `/advisor` still change them for that session.

**An advisor run by the app.** Claude Code has no advisor in some places, for example on Google Vertex. For those, choose an advisor that is *run by the app*, listed under **Run by the app, for Vertex**, such as **Opus (app)**. It works like Anthropic's advisor tool:

- Claude gets an `ask_advisor` tool, and its instructions say when to use it: before substantive work, when it is stuck or thinking of changing approach, and before it says a task is finished.
- When Claude calls it, the app starts a separate Claude on the advisor model. That Claude reads the session's whole conversation so far, including the tools it ran and their results, and writes back short advice. It has no tools, nothing it writes is shown to you, and it is not saved.
- It runs in the session's folder with your own Claude Code settings, so it signs in the same way as the session, for example through Vertex.
- A call usually takes under a minute, and it is billed like any other use of that model. Very long conversations are shortened to the first message and the most recent part.
- Claude Code's own advisor is turned off for these sessions, so Claude does not get advice twice.

### Code Mode

Each harness row on the Harnesses page of Settings has a **Code Mode** switch. When it is on, new sessions in that harness start with Claude Code's experimental Code Mode. In Code Mode, Claude can write a short piece of code that calls several tools and works with their results, instead of calling one tool at a time. Those terminals show **Code Mode** in their top bar.

- A session that started with Code Mode can only be resumed with Code Mode. The app remembers which sessions started with it, so ⌘R, ⌘K and the stack view resume each session the way it started, even if you change the switch later.
- Changing the switch does not change sessions that are already open.
- Code Mode needs Claude Code 2.1.323 or newer. It is experimental, and it does not work with Remote Control.

## The strip on the left

A narrow strip down the left side of the window has one button for each of the app's main actions. From the top they are New terminal, the Sessions list, What needs you, the stack view and Scheduled tasks. Keyboard shortcuts and Settings are at the bottom. The What needs you button shows an amber number when anything is waiting for your answer. Scheduled tasks opens a window that lists the tasks and checks Claude has set up for you, and it is the only place to edit or delete one. Hold the mouse over a button to see its name and its shortcut.

The icons in the strip and on the other buttons are from [Lucide](https://lucide.dev), under the ISC licence. A copy of the licence is in `renderer/lucide-licence.txt`.

## Icons that move

Most icons never move. An icon moves when its button changes the layout of the window, and the movement shows that change. Two more on the strip move to picture what their button holds.

- **New terminal.** The plus opens out into a panel. Its arms slide apart and grow to make a square the size of the plus, and the square is drawn out sideways.
- **Sessions.** The edge of the pane on the left of the icon slides across, and the pane behind it is lightly shaded, while the list is open.
- **Stack view.** The layers are spread apart while the stack view shows.
- **Moving the last terminal.** The dividing line lies flat when it is at the bottom and stands up when it is at the side.
- **Fill the window.** The two arrows move apart.
- **Move to the background.** The button is a bar, like the minimise button on a window. The bar drops and shrinks.
- **What needs you.** A sheet rises out of the tray.
- **Restart.** The arrow turns a quarter of the way round.
- **Scheduled tasks.** The calendar fades, the clock grows to fill the icon, and its long hand goes once round.

A button that switches something on and off draws the current state, and holding the mouse over it shows what a press will give. An icon that is already plain, such as the gear for Settings or the cross that closes a terminal, stays still. The icons only move for the mouse, because keyboard shortcuts are used many times a day. Each movement takes 160 milliseconds, apart from the plus, which moves in two steps, and the clock's hands, which take longer so that they can be seen turning, and people who have asked their Mac for less movement see no movement.

## What each terminal shows

Each terminal's top bar reads from left to right: a mark that shows how the session is doing, its number, its harness and what the session is about. Buttons to move it to the background, fill the window and close it appear when you move the mouse over a terminal.

- **The mark** is the same everywhere a session is shown: in its top bar, in the Sessions list, in the ⌘K list, in the @ list and in the line at the bottom of the window.

  | Mark | State | What it means |
  | --- | --- | --- |
  | Green ring with a turning arc | Working | Claude is in the middle of a turn |
  | Amber disc with a question mark | A question for you | Claude stopped to ask you something |
  | Amber disc with two bars | Waiting for your OK | Claude stopped before doing something that needs your approval |
  | Cream disc with a tick | Finished | Claude finished while you were looking elsewhere. Looking at the terminal clears it |
  | Grey ring | Ready | Claude has finished and you have seen it |
  | Grey dashed ring | Ended | The session has ended |
  | Pink disc with an exclamation mark | Stopped by an error | Claude stopped because of an error |

  Every mark is drawn on the same circle. An outline is a quiet state, and a filled mark is one to look at. Each state has its own picture as well as its own colour, so nothing depends on colour alone. Hold the mouse over a mark to read the state in words.
- **The number** is drawn as a key, such as ⌘5, because that key goes to the terminal. Terminals above 9 show a plain number. Press ⌘K and type the number to go to one of those.
- **The harness** has a short bar in its own colour before its name. Each harness always gets the same colour, so you can tell at a glance which one a terminal is in. The terminal you are using has a ring in the accent colour, and the others have dimmer top bars.
- **Subagents.** When Claude starts subagents, a small spinning label shows how many are working, for example "2 subagents". Hover over it to see what each one is doing and how long it has been running. It goes away when they finish.
- **What it is about** comes from a name you set with `/rename`. Otherwise the app asks Claude's smallest model, Haiku, for a short title after your first message, and refreshes it at most every 15 minutes as you give new requests. This costs a tiny amount per session. You can turn it off in Settings. (Claude Code writes its own titles only for sessions without a name, and the app names each session after its panel so that `@2` works.)
- A name you set with `/rename` also becomes the name other sessions use to reach that terminal.

The line at the bottom of the window counts how many terminals are working, how many need you, how many have finished since you last looked, and how many are in the background. Working and finished show as their mark and a number. What needs you is a number on an amber disc, the same as on the strip. Hold the mouse over a count to read it in words. Each count is a button. Clicking the working or the finished count steps through those terminals, and clicking the amber number opens the larger window described below.

## What needs you

Anything that is waiting for your answer shows in two places.

**A card in the terminal you are using.** When a terminal you are not looking at stops to ask for your approval, or asks you a multiple choice question, a card appears at the bottom right of the terminal you are using. It starts with the mark for a question or for an approval and the harness that is asking, then shows what it wants and its choices as buttons. The recommended choice is the button in the accent colour. Click a choice to answer it without leaving your terminal, or click the terminal's key at the top right of the card, such as ⌘3, to switch to that terminal. Choices that need you to type, such as "Type something", take you to that terminal. If more than one thing is waiting, the card shows the oldest one in full and one line for each of the others. Click a line to bring that one to the front. A draft that Claude wants you to approve, and a result from a terminal that has finished, show as cards in the same place. They are described below.

**A larger window, on ⌘I.** It shows one request at a time with room to read it, and you answer it there with a click or by pressing the choice's number. ← and → move between requests. The window has a layout for each kind of request:

- **A question.** The whole text Claude wrote, set out as paragraphs, with each choice and its description.
- **A draft.** Something Claude wrote that will go out in your name, such as an email, a message or a commit message. Its details, such as To and Subject, and its whole text are in boxes you can type in, so you can change the wording before you approve it. Below are the draft's own buttons, such as Send, and a box where you can say what Claude should change instead.
- **A document.** A draft that is a report, a paper, a letter or notes is laid out as a page, with its headings, paragraphs, lists and tables, and the file it will be saved to above it. Click a paragraph to change it.
- **A result.** What a terminal finished: one sentence that says what is now true, each thing it made with a button that opens it, what it checked, and what it did not do. It comes after the requests, because nothing is waiting on it.
- **A command.** What it is for, and the whole command.
- **A change to a file.** The file, the lines that go and the lines that come.
- **Another tool.** The tool's name and what it was given.
- **A request to use a session in a closed job.** Which terminal is asking and what happens if you allow it.

A draft reaches the app in a different way from the rest. Claude shows it with the app's own `show_draft` tool, which hands over the exact text and waits for your answer. Claude is then told which button you pressed, and it gets your version if you changed anything. If you say what to change, Claude gets your words and shows you a new draft. The new draft marks what is different from the one you last saw, the way a word processor does: the words that went are struck through, and the new words are highlighted. A detail that changed, such as the subject, is highlighted too. **Hide the marks** shows the plain text, and clicking the text gives you the box to type in. A new draft that keeps little of the old one is shown without marks, because marking nearly all of it would not help.

A document is marked in the same way, on the page. It is compared with the text Claude says it is changing, or else with the draft before. The top of the page counts the changes, and the arrows move from one to the next. The change you are on is highlighted more strongly than the others. Parts that did not change fold into one line, such as "3 paragraphs, not changed", and clicking the line opens them. A paragraph is highlighted as a whole, with **Show what it replaced** under it, when marks would not help: when it keeps less than two fifths of the old one, or when it has more than five separate changes. A document that was mostly rewritten is shown clean, with **Show the version before**. Claude decides whether a draft is a message or a document. The app tells every session to show a document, or its changes to one, in this way when you want to see it before it is saved.

You can also see a document's changes after they are made. In a result, and in the review of a job, a text or Markdown document has a **Changes** button beside **Open**. An open row in the Sessions list also lists the documents its terminal changed, under **Files**. It opens the same page, with what that terminal changed marked on it. Nothing waits for an answer, and the page cannot be typed in, but while the terminal is open you can say what to change. From a result it shows what changed since your last message to that terminal. From the review of a job it shows what the terminal changed for the job. The text before and after comes from the terminal's saved session, so Claude is not asked for anything. The button is there only when the session has those changes on record. A file that Claude changed with a shell command leaves no record of how it was before, so the app asks every session to use its own editing tools where it can. A draft goes away if you press Esc in its terminal, because Claude is then no longer waiting for it.

### A terminal that has stopped to wait for you

Claude sometimes ends its turn needing something from you, such as an answer, a decision, a go-ahead or something only you can do. If you are looking at another terminal, that request would wait in its last message unseen. So it is added to what needs you.

- **Claude says so itself.** It calls the app's `needs_user` tool as the last thing in its turn, with a sentence or two saying what it needs, and up to three replies you are likely to give.
- **The app adds it when Claude does not.** When a turn ends on a question and Claude did not call the tool, the app reads the question from the saved session and adds it. The larger window says "Claude ended its turn on this question." This is not done for a terminal that another terminal opened, because its closing question is for that terminal.

The item shows as a card with the title **Waiting for your reply**, and the terminal carries the mark for a question. Each suggested reply is a button. The larger window also has a **Reply** box, and Return sends what you type to that terminal as your next message. **Dismiss** takes the item off the list and leaves the terminal as it is. The item also goes when you carry on in that terminal yourself. A job with a terminal that is waiting for you says that it needs you, and Claude cannot wrap it up until you have answered.

A result reaches the app in the same way, through the app's `show_result` tool, which Claude calls when it finishes a piece of work that made, changed or sent something. It does not wait for you, and it is not counted in what needs you. Its card carries the mark for finished. Press **Looks right** to put it away, or type what is missing and press Return, which sends your words to that terminal as your next message. A result also goes away by itself when you carry on in its terminal. A terminal that another terminal opened keeps its result without showing a card, because it reports to the terminal that opened it.

For everything else, the app reads the details from the saved session, which Claude Code writes before it asks you. If the app cannot match the request on screen to the saved session for certain, the card and the window show only what the terminal shows.

Claude often asks for approval in a plain sentence at the end of its reply, such as "Shall I go ahead?", and those cannot appear as cards. So the app tells every session it starts to ask for approvals, confirmations and choices with Claude Code's question tool instead, including the confirmations a folder's own CLAUDE.md asks for. Questions that need a written answer still go in the reply. The app adds this when each session starts and does not change any CLAUDE.md file.

In a small terminal, Claude Code may scroll some choices out of sight. The card then shows the choices it can see and says that the rest are in the terminal. A question that lets you pick more than one choice has to be answered in the terminal.

Only you can answer these. Claude in one terminal cannot approve anything for another.

## Scheduled tasks and checks

Claude in any terminal can set up work for later. You ask in plain words, and Claude uses one of two tools. In both cases the app shows you a card with the details first, and nothing is saved unless you press Save. The Scheduled tasks window lists everything that is saved, and it is the only place to edit or delete one.

**A scheduled task** runs at a set time, once or on a repeat. When it is due, a reminder card appears. Accept opens a new background terminal in the task's harness with the saved prompt. You can also snooze it or skip it.

**A check** is for finding out when something happens or changes, such as the checks on a pull request finishing, a file appearing or a page going down. Claude writes a shell command, and the app runs that command on a timer, from once a minute to once a day. No model is called while there is nothing to tell, so a check costs no tokens until it finds something.

A check finds something when its command prints a line that it did not print the time before. Claude is told to write the command so that it prints one short line for each thing worth telling, and nothing otherwise. Only the new lines are passed on, 30 at most, so a noisy command cannot fill a session with output.

**Saving a check.** The card that asks you to save one reads as a sentence, such as "Every 10 minutes, looks for a failed check on pull request 12. When it finds something, it tells ⌘2 and stops." The underlined words are choices, and clicking one opens a small menu.

- **How often it looks**, from every minute to every day.
- **Where a find goes.** It can go back to the terminal that set the check up, so that conversation carries on with what it already knows. Or it can go to a new terminal in the harness, which suits a check that runs for days.
- **Whether it stops** at the first find or keeps looking.

Under the sentence is the command. Click it to read all of it. **Try it** runs the command once and says what it printed, and it only runs when you press it. **Ask me first** decides whether a find waits for you. With it off, a find is passed on as soon as it is found.

**When a check finds something.** If the terminal that set it up is open, the find is that terminal's, and it shows in What needs you with its new lines. The first button is the place the check was set up to use, and the other place is one click away. If that terminal is closed, the find shows as a card of its own, which can resume that session in a new background terminal or open a fresh one.

A find that may go ahead without asking is typed into its terminal as soon as that terminal is idle. The app does not type into a terminal that is working, is showing a question, or holds something you have typed and not sent. Until then the find waits in What needs you. A check that opens new terminals by itself keeps to the limits on how many terminals Claude may open, and while the terminal from its last find is still open, the next find waits as a card.

**Seeing what is being watched.** The Sessions list has a Watching group with one row for each check that is still looking. The row shows when it last looked and its last twelve runs as dots: grey for nothing new, amber for a find and pink for a failure. The eye is green while the command is running. Clicking the row opens Scheduled tasks, where the same sentence can be changed and each choice is saved as you make it.

**A command that fails.** After three failed runs in a row, a card shows the reason and the check stops until you answer. Edit the check opens the Scheduled tasks window, and Try again runs the same command again.

**Read the command before you save.** The app runs it by itself on your Mac, in the harness's folder, with your own shell. Claude is told to write commands that only read, but the app cannot enforce that.

Checks run only while Claude Panels is open. A check keeps its place across a restart, and it does not report the same line again.

## Terminals that open terminals

Claude in one terminal can open a new terminal when part of its work belongs in another harness or folder, or when a separate piece of work can run alongside its own. It uses the app's `open_terminal` tool, after checking where it can run with `list_harnesses`. The new terminal starts Claude in that harness, and its first message is the task, starting with which terminal asked for it. When it has finished, it sends the terminal that opened it a short report.

Claude can also open terminals and wait for all of them. It opens each one with `wait` set to true, and then calls `wait_for_report` with their numbers. Each new session hands in its report with the `report_back` tool instead of sending a message, and `wait_for_report` returns all the reports together when every terminal has finished. It also returns if a terminal ends or closes without reporting, or after 30 minutes (Claude can ask for up to two hours), and Claude can call it again to keep waiting. While it waits, a terminal that needs you still shows its approval card, and its row in the Sessions list says **Reported back** once it has handed in its report. In Code Mode, Claude can open the terminals and wait for them from one piece of code.

By default the new session runs in the background, so it does not take a panel. It appears in the Sessions list on the left of the window, under the job it was opened for. Claude can ask for a normal panel instead, when you will want to watch the new session or type into it. A panel opened this way does not change what you are looking at, and a small notice at the top right says which terminal opened it. The new terminal's key on the notice is a button that goes to it.

### Restarting a terminal

Every terminal has a **Restart** button in its top bar, and ⌘K has **Restart Claude in this terminal**. It stops Claude there and resumes the same conversation. Use it when Claude Code needs to read its settings again, for example after you add an MCP server or a plugin.

The terminal itself stays, so nothing that depends on it is lost. It keeps its number, its place on screen, its name, its jobs, the terminals it opened and the terminal that opened it. Closing a terminal is different: closing the owner of a job ends that job.

If Claude is working in the terminal, Restart asks first, because it stops what Claude is doing at that moment. A draft or a question that was waiting on the old process goes away, since nothing is left to answer it. A terminal with no saved conversation yet simply starts again.

## Background sessions

A background session is a normal Claude Code terminal that keeps running without a panel on screen. Sessions that Claude opens with `open_terminal` start in the background, and you can move any terminal there yourself with ⌘B or the button in its top bar.

- **The Sessions list**, beside the strip on the left of the window, lists every open terminal once, in up to three parts. **Jobs** has a card for each job, with the sessions working on it under the card. **Background** has the background sessions that are in no job. **On screen** has the other terminals that have a panel. Each session shows its mark, what it is about and its key, with its harness on the line under that. The subagents a session is running hang under it. New sessions and subagents grow out of the row above them, and when one finishes it moves back up into that row. The list opens by itself when the first background session starts or a terminal starts running subagents, and a list that opened by itself closes when none are left. ⌘J or the **Sessions** button on the strip shows or hides it at any time.
- **Looking at one.** Click a session in the list, or press its number, to show its terminal in a drawer over your panels. You can read it and type into it there. Click the arrow to hide the drawer again.
- **Open as a panel** in the drawer, or ⌘B, gives the session a panel of its own again.
- **Questions.** When a background session asks for your approval, the card appears in the panel you are using, and ⌘I shows it in full, as for any other terminal.
- Background sessions are saved with your other terminals, so ⌘R brings them back in the background.

## Jobs

A **job** is one piece of work, done by terminals that one terminal (the owner) has opened. One owner can run several jobs at the same time. Each job has its own card in the Sessions list, with its own sessions listed under it. The card shows the job's mark and name, whether it is closed or open to other terminals, and which terminal owns it. When every session it would close has finished, the card says **Finished** and shows **Wrap up**. Click the card to see what its owner last said, the tools it has used, and the buttons to open or close the job and to wrap it up.

### Reviewing a job before you wrap it up

**Wrap up** first opens a review of the whole job, so you can see what it did before its sessions close. The review has a part for the owner and for each terminal in the job. Each part shows two things.

- **What Claude said.** The result the terminal handed in: what is now true, what it made, what it checked and what it did not do. A terminal that handed in no result shows its report to the owner, or the last thing it said.
- **What the saved session shows.** The files the terminal changed, each with a button that opens it, and one line for the other tools it used, such as tests or email. A text or Markdown document also has a **Changes** button, which shows it as a page with what that terminal changed marked on it. This comes from the app's own record, so it is there whether or not Claude handed in a result. A file the result already names is not listed twice.

The line at the bottom says what **Wrap up** closes. If a session is still working or waiting for you, the button says **Wrap up anyway** and the line says that those sessions will stop. **Not yet** closes the review and leaves the job as it is. The key at the right of each part goes to that terminal.

When Claude wraps up a job itself with the `wrap_up_job` tool, there is no review, and it can only do so once every session has finished.

### The work map

The Sessions list draws each job as a map of the work:

- **Marks.** Each session has the mark described under "What each terminal shows". A job's card has a mark too. It shows how the job's own terminal is doing.
- **Who asked whom.** A session that another session in the job asked for help hangs under the one that asked. Rows keep their place once they appear.
- **Lit lines.** The line to a session lights up while a question to it is open. It drops back to a plain line once the session has answered, by messaging back, by handing in its report, or, for a plain message, by finishing its turn.
- **Opening a row.** Click a row to see the last thing Claude said and a line for each kind of tool the session has used, such as Files, Tests, GitHub, Slack or BigQuery, with what it did, such as "Read 9 · changed 1". A tool the session is using now has a green disc after its name, and one that is waiting for your approval has an amber disc. Click a tool to see its recent commands. Under **Files** come the text and Markdown documents the terminal changed, newest first. Click one to see it as a page with the changes marked. This works for a terminal that showed no result. Click the row again to close it. A job's card opens in the same way, with the buttons to open or close the job to other terminals and to wrap it up.
- **Borrowed sessions.** When a session in a job sends a message to a terminal that is not in any job, that terminal joins the job, under the session that asked. Wrap up leaves it open, because it was not opened for the job.

- **Which job a terminal joins.** When Claude opens a terminal with `open_terminal`, it gives a job name. Terminals with the same job name go in the same job, and a new name starts a new job. With no name, the terminal joins the job the owner used last.
- **Naming it.** The owner's Claude can rename a job with the `set_job` tool. Until then it takes the owner's title.
- **Shared sessions.** A session can be in more than one job. This happens when a terminal from another job gives it work by sending it a message, or when the owner's Claude adds it to a second job with `set_job`. A shared session is listed under each of its jobs, with a **Shared** label. Hold the mouse over the label to see which other jobs use it.
- **Closed or open.** A job is closed to begin with. In a closed job, any other terminal that tries to message one of its sessions, or read or search its conversation, has to wait for you. The request shows as a card in the terminal you are using and in the ⌘I window, with **Allow** and **Deny**, and also on the job's card. If nobody answers within four and a half minutes, it is denied. If you allow a message, the session also joins the sender's job. The owner and the job's own sessions never need to ask. Click the lock on the card to change it, or the owner's Claude can change it with `set_job`.
- **Wrap up.** Wrap up is how you finish a job. When every session that the job would close has finished, the card says **Finished** and shows the **Wrap up** button in the accent colour. You are meant to click it when you have what you need from the job. Clicking it opens the review described above, and **Wrap up** in the review closes the job's sessions one at a time from the bottom of the tree upwards. Then the job's card goes. A session that another job also uses, or that the job only borrowed, stays open and only leaves this job. The review says so beforehand, and the notice afterwards says which ones were kept. The owner's own panel stays open. The conversations are kept, so ⌘K can find and resume them. If some sessions are still working, the review's button says **Wrap up anyway**. The owner's Claude wraps a job up itself with `wrap_up_job` as soon as its terminals have reported back, and it is told not to ask you first, because every conversation is kept. A terminal hands in its report a moment before its own turn ends, so the app waits up to 20 seconds for a terminal that is just finishing. If a terminal is still working after that, or is waiting for you, the job stays open and Claude is told which terminal, so it can tell you.
- A job also ends when its owner closes or its last session closes.

The check before messaging works through a Claude Code hook that the app adds when it starts each session. It only applies to sessions started by Claude Panels.

There are limits so terminals cannot keep opening each other:

- A terminal opened this way cannot open more terminals.
- At most 4 terminals can be opened this way in any ten minutes.
- No more are opened once 12 terminals are open.

The last two numbers are settings. Change them in Settings, on the Sessions page, under "Terminals that Claude opens". They can be set from 1 to 20 and from 2 to 40. When Claude reaches a limit it stops and tells you, and its message says where to change the limit. The limits are there so one request cannot start more sessions than your computer or your Claude plan can run. They do not apply to terminals you open yourself with ⌘N.

## Dragging in files

Drop files onto a terminal to add their paths to what you are typing, the same as ⌘U. Drop a folder onto a new, empty terminal to start Claude in that folder.

## Finding a terminal or resuming a past session

⌘K lists your open terminals first, searchable by what they are about, their harness, their folder or their number. Every row is one line in the same four columns: its mark, what it is about, its harness, and then its key if it is open or how long ago it was used if it is not. The folder of the selected row, and its summary if it has one, show under the list. Choosing one takes you to it. Typing a number puts that terminal first, so "12" and Enter goes to terminal 12. When you type, the list also finds the app's own actions, such as "Show or hide the Sessions list", each with its shortcut. Below them it lists every Claude Code session saved on this computer, newest first. Type to search by title, message or folder. Press Enter to resume the session in a panel. This runs `claude --resume` in that session's folder.

## Stack view

⌘S shows one card for each harness that has a terminal open. Each card lists up to three of that harness's most recent sessions. A session that is open now has its name in brighter text and its mark. When there is more to say than the mark does, a line under the name says it:

- "Running" and the command or tool Claude is running at that moment
- how many subagents are working
- any commands Claude left running in the background

Click a card or press ⌘1 to ⌘9 to show only that harness's terminals. Press ⌘S again to show all terminals. Clicking a session that is not open, shown with a faded mark, resumes it.

## Using one terminal's session from another

Each terminal keeps its number while it is open, and its Claude session is named after it, for example `2-wrap`. In any terminal, type `@` at the start of a word and the app shows a short list of your other open terminals, with their harness and what they are about. Keep typing to narrow it, pick one with the arrow keys and Enter. Enter only adds the name, so press Enter again when you want to send the message. Press Esc to close the list and use Claude Code's own `@` list for files instead. Then say what you want, and Claude picks how to get it:

- **Ask or tell that session something**: Claude sends it a message. The other session answers from what it knows, and the reply arrives as a `› Message from @2-wrap: …` line. This uses Claude Code's built-in messaging between sessions, so the other session takes a turn to answer.
- **Find specific details**: Claude searches that session's saved conversation with the app's `search_session` tool. This does not interrupt the other session.
- **Bring in everything**: Claude reads the whole conversation with the app's `read_session` tool. Long conversations are saved to a file that Claude reads in full.

The app gives each Claude session these tools through a small tool server named `panels`, and adds a short instruction telling Claude when to use each one.

### Moving between mentioned sessions

When a session mentions other terminals, whether you typed `@2-wrap` or Claude messaged, searched or read another session, those terminals appear as small labels in the session's top bar. Each label has that session's mark, so you can see whether it is working, needs you, has finished or has ended.

Press ⌘⇧↓ to see that terminal and all the sessions it mentioned side by side, with every other terminal hidden. ⌘↑ or ⌘⇧↓ again shows all terminals. If you're already looking at one mentioned session, ⌘⇧↓ widens the view to the whole group around the terminal you started from.

Press ⌘↓ in that terminal to show the first mentioned session full window. ⌘← and ⌘→ move between the mentioned sessions, and ⌘↑ goes back to the terminal you started from. The terminal you press ⌘↓ in is always the starting point, so pressing ⌘↓ again inside a mentioned session goes one level further, and ⌘↑ steps back one level at a time. Clicking a label does the same as ⌘↓ and goes straight to that session.

## Expert sessions

A session that has worked on something for a while knows a lot about it. The app keeps a short CV for each session so new sessions can use that knowledge instead of working it all out again.

- **CVs.** Once a session has had 5 of your messages, the app asks Haiku for a short CV of it: a one-line summary, what it worked on, the files and systems it knows, the decisions it made and what it left unfinished. The CV is rewritten after every 10 more messages and after the session is compacted. Sessions from the last 90 days whose folder still exists get CVs. A separate background process writes them, so the terminals never slow down. They are stored in `~/Library/Application Support/Claude Panels/cvs.json`.
- **Finding an expert.** When a session starts a substantial task, it calls the `find_expert` tool, which searches the CVs and returns up to three good matches. By default it only looks at sessions in the same folder, or whose CV mentions that folder. It looks everywhere only if nothing matches.
- **Using an expert, cheapest first.** Claude reads the expert's CV, then the files it names (to see how they are now), then searches its conversation. It only asks the expert directly when it needs its judgement, such as why something was chosen. If the expert is open in a terminal, Claude messages it. If it is closed, `ask_expert` asks a temporary copy of its conversation, so the original is left unchanged.
- **Cost check.** Asking a session means reading its whole conversation. If it was used in the last hour, most of that is still in Claude's cache and cheap. If it is large and has not been used recently, `ask_expert` stops and tells Claude to check with you first.

- **Suggested experts.** After your first message in a new terminal, the app checks the CVs itself. If a past session in the same folder clearly matches what you asked, a small "Expert:" label appears in the top bar. Click it to tell Claude to use that session, or click × to dismiss it.

⌘K shows each session's CV summary and searches the CVs, and the stack view shows a session's CV when you hover over it. Turn CVs off in Settings.

## Simple

**Settings > Simple** has settings that make Claude Code's screen plainer for people who are new to it. Each one can be turned on by itself. Most use Claude Code's own settings, so they change what Claude Code shows inside the terminal.

- **Hide tips.** No tips under the spinner while Claude works.
- **Say "Working".** The spinner says "Working" instead of words such as "Pondering". The animation stays.
- **Hide reply times.** No "Cooked for 1m 2s" line after each reply.
- **Plain status line.** A line at the bottom shows the folder, the model and that Esc stops Claude. It replaces any status line in your own Claude Code settings.
- **Hide the ⎿ symbol.** Claude Code puts ⎿ before each tool result. The app shows a space instead.
- **Hide thinking.** Claude's thinking summaries do not show in the conversation.
- **No answer comparisons.** Claude Code does not show two answers and ask which is better. Claude Code marks this setting as internal, so it may change.
- **Plain-language replies.** Claude is asked to write in plain, everyday language, to say what it is about to do and why, and to explain each approval in plain words.
- **Code Mode follows each harness.** Code Mode is turned off unless the harness has its Code Mode switch on, even if your own Claude Code settings turn it on. This also removes the Code Mode notice at the top of each session. A session keeps the Code Mode it started with when it is resumed.
- **Welcome line.** A line shown when a session starts. Claude Code shows it under a heading with your organisation's name.

They apply to sessions that start or resume after you save.

## Colours and font

The app uses the colours of claude.ai: warm dark greys, cream text and orange highlights, in the terminals and around them. To go back to the earlier blue colours, choose **Blue** under **Settings > Display > Colours**. The change applies straight away.

The app sets the terminal's background, its text colour and its 16 standard colours. Claude Code chooses its own layout and most of its own colours, so those look the same in either setting.

**Settings > Display > Font** sets the terminal font, with a preview. Three free fonts come with the app: JetBrains Mono (the default), Geist Mono and IBM Plex Mono. The list also shows fixed-width fonts installed on your Mac. SF Mono comes inside Apple's Terminal app, so it only appears in the list once you install it in Font Book. **Line spacing** and **Letter spacing** give the text more room.

The bundled fonts are under the SIL Open Font License. Their licences are in `renderer/fonts`.

Claude Code draws everything inside the terminal, including how it describes each tool it uses, such as "Reading 1 file…". The app cannot change that text.

## Copying text

In Claude Code's full-screen display (its default for many people), Claude Code does the selecting itself. Drag over text and it is copied when you let go of the mouse. Drag past the top or bottom of the panel and Claude Code scrolls and keeps selecting, so you can copy text longer than the panel. Other ways to copy:

- **⌘⇧C** copies Claude's whole last reply, read from the saved session, however long it is.
- **Hold Option and drag** to select text in the terminal itself, then press ⌘C. This only reaches what is on screen.
- **Settings > Display > Classic display** keeps the whole conversation in the terminal for ordinary scrolling and selecting, without the full-screen extras.

## Resuming after a restart

The app remembers which terminals are open and which Claude session each one is running. Next time you open the app, press ⌘R to bring them all back where you left off. A terminal where you never sent a message starts a fresh session in the same folder.

## Layouts

One terminal fills the window and two sit side by side. With an odd number of terminals, the others are laid out evenly and the last one either fills a full-width row at the bottom or a full-height column on the side. ⌘L switches between the two. Even numbers are arranged in a grid.

## Opening files Claude creates

Settings has three choices for what happens when Claude creates a file:

1. Open it straight away. Claude runs `open` on the file.
2. Give me a link. Claude ends its reply with `file:///` links, and clicking a link opens the file.
3. Do nothing extra.

The app does not edit any CLAUDE.md file. It passes the instruction to Claude with `--append-system-prompt` when each session starts, so it only applies inside this app.

Settings are stored in `~/Library/Application Support/Claude Panels/settings.json`.
