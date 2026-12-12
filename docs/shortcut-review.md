## Review of the keyboard shortcuts

This note is for Dan. It says which shortcuts match what people now do most in Claude Panels, and which do not. It follows the change that made one terminal run a job and open the others.

I judged each shortcut against two things. The first is what the same key does in other Mac apps and in other tools for running several agents. The second is how often the action is needed now. I have no data on which keys your users press, so treat the judgements as reasoned opinions.

### What changed in this update

I added two shortcuts and moved none.

| Shortcut | What it does | Why |
| --- | --- | --- |
| ⌘I | Opens the larger window that shows everything waiting for your answer | "What needs me next" is now the most frequent action, and it had no key |
| ⌃Tab and ⌃⇧Tab | Go to the next or previous terminal | There was no way to step through terminals in order |

Three more ways to reach a terminal need no shortcut at all. You can click "terminal 5" or "@5-name" in Claude's reply. You can press ⌘K, type the number and press Enter. You can click a count in the line at the bottom of the window.

### Shortcuts that match their action

These keys do what the same keys do in most Mac apps, or something close to it. I would keep them.

* **⌘N** opens a new terminal.
* **⌘W** closes the selected terminal.
* **⌘1 to ⌘9** go to a terminal by number.
* **⌘K** finds a terminal, a past session or an action.
* **⌘O** chooses a folder.
* **⌘,** opens Settings, and **⌘/** lists the shortcuts.
* **⌘⇧C** copies Claude's last reply.
* **⌘U** adds files to the terminal.

### Shortcuts that do not match their action

| Shortcut | What it does now | The problem | What I would consider |
| --- | --- | --- | --- |
| ⌘B | Moves the terminal to the background | In VS Code, Zed and cmux, ⌘B shows or hides the side list. Someone who expects that sees their terminal disappear | Give ⌘B to the Sessions list. Move "to the background" to ⌘⇧B |
| ⌘J | Shows or hides the Sessions list | It works, but it only exists because ⌘B was taken | Keep it as a second key for the list, or free it |
| ⌘S | Stack view | ⌘S means Save in most Mac apps, so people press it by habit. The Sessions list now does most of what the stack view did | Move it to ⌘⇧S, or reach it only from the toolbar and ⌘K |
| ⌘F | Fills the window with one terminal | ⌘F means Find in most apps. The app has no way to search the text in a terminal, and ⌘F is where people will look for it | Move fill to ⌘⇧F or ⌘↩. Double-clicking the top bar now fills too. Keep ⌘F free for a text search |
| ⌘R | Resumes the terminals from last time | ⌘R means Reload in most apps. The action is used once after the app starts, and the empty window now has a button for it | Remove the shortcut, or move it to ⌘⇧R |
| ⌘L | Moves the odd panel to the bottom or the side | A rare action on a key that is easy to press by accident. The toolbar button does the same | Remove the shortcut |

### The four shortcuts for mentioned sessions

⌘↓, ⌘⇧↓, ⌘← and ⌘→, and ⌘↑ move between the sessions a terminal mentioned with @. They were built when you linked terminals yourself by typing @.

Now one terminal opens the others for a job, and the Sessions list shows that structure all the time. These four shortcuts take four of the best key combinations in the app for something the list now covers. In many terminal apps, ⌘← and ⌘→ also move to the start and end of the line you are typing.

There are two reasonable choices. The first is to point them at jobs, so ⌘↓ shows the sessions of the selected terminal's job and ⌘↑ goes back to its owner. The second is to remove them and rely on the Sessions list, ⌘K and ⌃Tab. I would choose the first if you find you use them, and the second if you do not.

### Actions that still have no shortcut

* **Search the text in a terminal.** This does not exist yet. ⌘F is the key people will expect.
* **Go to the terminal that finished most recently.** Clicking "finished" in the bottom line does this now. cmux uses ⌘⇧U for a similar action.
* **Wrap up the selected job.** It is in the ⌘K list under Actions. It closes sessions, so a shortcut should ask first.
* **Go to the terminal that opened this one.** The top bar could show it as a link, as it does for mentioned sessions.

### What I recommend deciding

Three of these are worth changing before more people learn the current keys. Each one breaks a habit that people bring from other apps.

1. Swap ⌘B to the Sessions list.
2. Free ⌘F for a text search, even before the search exists.
3. Take Save's key, ⌘S, away from the stack view.

I left all of them alone in this update, because you said the shortcuts need more thought and because changing a key that people have learned has a cost.
