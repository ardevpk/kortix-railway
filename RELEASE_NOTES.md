An inbox that shows results, and Claude sessions that cost less

### New
- The inbox shows what each session made. Open an artifact over the inbox, and filter by type, workspace or date from one menu. (#15337)
- Step through everything a session made in one window, with search and full screen. (#15341)
- Review outcomes are on by default. A workspace that turned them off stays off, and you can turn them off in Settings → Feature flags. (#15343)
- The download page offers your own platform first, and one QR code opens the right store on any phone. (#15339)
- Apps opens from the bottom bar of the sidebar in the new layout. (#15345)
### Improved
- Claude models on Amazon Bedrock or your own Anthropic API key reuse the prompt cache after a step with several tool calls, so long sessions cost less. (#15346)
- The desktop app runs on Electron 45, a supported version. (#15325)
- An artifact page loads its chat and sharing only when you open them. (#15332)
- A session's task list stands at the end of its response and shows five tasks at a time. (#15340)
- Messages between agents stay collapsed until you open them. (#15349)
### Fixed
- An agent can undo a change it was allowed to save directly, without a change request. (#15350)
- The Review tab in Artifacts shows everything agent sessions made, not only what they submitted for review. (#15344)
- When the Agents list fails to load, it says so and tries again after a pause. Before, it kept loading without end. (#15348)
- Reading a workspace's files recovers when the server's cache disk is full. (#15308)
- Deleting a session finishes when its computer is already gone, and never picks up a computer that arrives late. (#15333, #15334)
- Branch cleanup waits and tries again when Git refuses the credentials. (#15326)
### Internal
- Published advisories in `tar`, `minimatch` and `ua-parser-js` are fixed, and release tests no longer depend on runner speed. (#15351, #15309)
- Model usage attribution reads the ledger once per turn. (#15304)
- An App deploy stops its heartbeat when it is done, and failed log delivery is reported at most once a minute. (#15314, #15342)
- Theme, admin and debug screens share their code. (#15336, #15338)
