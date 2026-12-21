Quieter background jobs for billing and branch cleanup, and sturdier releases

### Improved

- A Docker Hub rate limit no longer stops a release. Each Docker Hub call in the release workflows retries up to 4 times.

### Fixed

- A stopped box whose owner was deleted is charged to no one. Kortix records it as its own cost, and the hourly disk meter no longer fails on it.
- The hourly branch cleanup stops retrying branches it can never delete. It records each one once as done.
