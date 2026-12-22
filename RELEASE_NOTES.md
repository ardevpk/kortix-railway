Faster Files and change requests in large workspaces

### Fixed
- Files and change requests stay quick in workspaces where many agents have shared folders. Each list now checks every agent's access in one database read, instead of two reads per agent.
- A long session with many change-request links no longer slows down its workspace. Each change-request card checks for updates only while it is on screen, and loads its file counts when you scroll to it.
- A file pushed to GitHub reaches Files even when storage turns the first write away for a moment. The next sync pass writes it, instead of leaving it out until the file changes again.
