# Independent extension desktop boundary

Decision: 2026-12-22. Supersedes the hosted Hub companion milestones 1–5.

The installed browser extension is an independent product. Its desktop shell, window and task management, launcher, theme preferences, application catalog, UI and assets are packaged in this repository. The Superior MI website is another independent product; visual design can be coordinated, not runtime ownership. No remote desktop embedding, cross-repository source/build/release dependency, website-owned extension app or website-to-Shield bridge. A reviewed normal external link may open a website without granting any authority. Do not treat shared branding or sign-in infrastructure as permission to synchronize extension settings or sessions with the website. Existing separately scoped platform/gateway/device integrations remain governed by their own contracts; no new authority is implied.

Shield is an extension application: the existing worker owns protection rules and local configuration; the trusted packaged UI is its presentation. Window close/minimize must not change protection. Other apps follow the same principle: bounded app UI, service ownership, explicit permissions, and lifecycle cleanup. The shell coordinates presentation, not service policy.

The retired Hub preview was opt-in, never the manifest default; remove its package, worker dispatch, companion-specific tests and docs. Preserve existing popup and workspace, existing Shield configuration, manifest permissions, account/gateway and DCI/native companion functions. Do not rollback unrelated commits; historical evidence remains in Git.

Next approved work (after separation qualification): implement the local retro mini-desktop based on the existing prototype, using a visual language compatible with the Hub without importing its runtime. Audit the local app catalog and service contracts, preserve operational controls and offline operation, qualify local UI and packaged Chromium behavior. No new external permission, automatic grant, account sync, release promotion or hosted bridge follows from this decision.
