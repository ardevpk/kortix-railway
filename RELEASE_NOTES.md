Image galleries, files beside their session, and a more native desktop app

### New
- Images in an agent reply show side by side as a gallery, and files show as preview cards. Open an image full size, copy it, or download them all. (#15286)
- Files and artifacts open in a window beside the session that made them, in the new layout. (#15296)
- Agent chats show live steps, search, and message tools in the new layout. (#15252)
- See what started a message, such as a schedule, an email or a task, and follow a session's task list from the agent chat. (#15285)
- The desktop app has native file actions, windows, and menus on Mac, Windows and Linux. (#15247)
- Change the model of My Kortix from its chat. The choice applies to the whole workspace. (#15283)
- Copy an image's name from its right-click menu. The desktop app can also copy its path. (#15280, #15291)
### Improved
- One hover card follows the pointer through the sidebar, and Artifacts opens from the bottom bar. (#15282)
- Review loads less JavaScript before it opens. (#15272)
- Every agent reply has the same short menu, and replies no longer say how long the work took. (#15284, #15290)
- Right-click menus open and close instantly. (#15281)
- Downloads use one icon everywhere. (#15295)
### Fixed
- An agent's Markdown edits to a skill you shared with it at "Can edit" save without a change request. (#15279)
- You can cancel or reactivate a subscription that has a scheduled plan change. (#15277)
- A session on an Amazon Bedrock model keeps working after a tool call with a blank argument name. (#15289)
- The Android app stays open after many large file previews. (#15273)
- A connector that cannot take a Kortix file says so and names the next step. (#15292)
- A change request opens with its last known state when Git is slow to answer. (#15275)
### Internal
- Signup-trial reminder emails are paused. (#15299)
- Member selection and SSO setup state each have one owner. (#15270)
- Desktop crash reports say how full the page's memory was. (#15300)
- The translation audit reuses its parsed sources. (#15294)
- Release checks match the current UI, and the large-answer check for Slack no longer depends on runner speed. (#15301, #15302, #15306)
