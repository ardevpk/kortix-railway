Agent model fallbacks, access requests, and steadier sessions

### New
- An agent can have its own model fallback chain. Set it on the agent's Model page under "If the model fails". An agent without one follows the workspace routing.
- A private session link now offers Request access. The owner gets the request and decides in Review, and the session opens in place once it is approved.
- Change requests ask for your approval right above the chat input.
- Slack threads have a Switch agent button, and `kortix sessions agent` does the same from the CLI. The switch is saved, so every app shows the same agent.
- A trigger shows who can read its past runs. `kortix triggers reconcile-readers` applies a narrower setting to runs that started before you changed it.
- Take control of the Agent browser asks for an address bar and tabs, where the sandbox platform supports them.
- Early work on shared memory stores and on one repository tree per workspace is included. Both are behind flags that are off by default.

### Improved
- The model picker answers at once and applies to your next message. A running task keeps going on its own model.
- Artifacts opens on Yours, so you see your own work first.
- A first message with files shows upload progress, and you can cancel it while it waits.
- Merged change requests and artifact pages open faster.
- My Kortix hands engineering work to the agent made for it before it opens any code.
- Memory now lives in Files, under Memory. Old bookmarks still open the same page.
- Dates and ages follow your language across sessions, files, Review, Board, Spaces and dialogs.
- Mobile app crashes now reach our error tracking in the EU. Self-hosted builds send nothing.
- The Windows installer is built with NSIS 3.12.

### Fixed
- Sending a first message again after a lost connection opens the session it already made, instead of a second one. This works on web and mobile.
- Connect links and Connect cards settle only on a sign-in that started after you were asked. An older sign-in no longer marks them as done.
- Switching a paid plan from annual to monthly gives you the normal monthly credits.
- Agents post to Slack only when they choose to send. Their final text stays in the session.
- Take control gives the embedded browser your keyboard, and the handoff card always opens the Agent browser.
- Draft images and text stay in the composer when you switch chats.
- Memory pages and read-only agent pages open again, instead of showing an error.
- Approval results in chat read as a plain status, not raw JSON.
- An enlarged image opens above everything else on the page.
- Sessions started from the composer get their automatic title again.
- Google Docs and Drive uploads above 5 MB work.
- An image message keeps its vision fallback when the first model refuses it.
- An expired access request no longer blocks a new one.
- A connector with an invalid file path shows a clear reason, instead of a server error.
- Closing a tab in the desktop app moves to the next tab in order.
- On mobile, a new session keeps the Claude model you picked, and a reconnecting session no longer looks paused.
- The Android app closes after a late crash, instead of staying on a blank screen.
