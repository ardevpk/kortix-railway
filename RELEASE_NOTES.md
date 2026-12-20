GitHub sync refuses two more access changes from a push

### Fixed
- GitHub sync no longer takes two kinds of access change from a push. A push that points the default agent at other rules on the Kortix connector, or makes Kortix fetch a connector's spec from a URL again, now waits until a person makes the same change in Kortix. GitHub sync is in early access and stays off in every workspace until an owner or admin turns it on.
