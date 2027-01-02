Clearer signup, smoother file playback, and session reliability fixes

### New
- Open the account form directly when signing up. (#15363)

### Improved
- Check tool files in parallel when merging or saving configuration. (#15353)
- Play Drive videos while they load, with an option to open them in Drive. (#15357)

### Fixed
- Renew sandbox egress trust during long sessions. (#15355)
- Show titles for very long command lines immediately on mobile. (#15361)
- Open session Preview without a blank wait. (#15358)
- Show that a configuration merge is still running after 25 seconds. (#15364)
- Reject invalid connector draft slugs. (#15365)
- Use one project-file name in Drive and sessions, and make its path open correctly. (#15354)
- Fail over when an upstream model provider returns HTTP 424. (#15371)

### Security
- Updated dependencies to address published security advisories. (#15375)

### Internal
- Relay bounded daemon-stop evidence from sandboxes. (#15367)
- Attribute manifest database reads in API telemetry. (#15372)
- Advance the development version target to 0.18.34. (fd6e7c0)
