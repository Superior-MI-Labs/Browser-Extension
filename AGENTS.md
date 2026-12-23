# Desktop rebuild development contract

Read docs/ARCHITECTURE.md and SECURITY.md. This branch is the separate desktop-engine-first redevelopment authorized 2026-12-23. Preserve main and its published package. Framework only: no legacy runtime, website source, accounts, gateway, AI, security application or external/native permissions. The local packaged worker and required storage API are allowed for the approved framework, with no other permission additions. No remote code or generic execution surface. Never add a capability without an approved scope and test. Apps are packaged descriptors with lifecycle and narrow engine interfaces; the shell must not own application business logic.

Run npm test, npm run build, and tests/browser.py in isolated Chromium; document any unavailable tests. Branch qualification is artifact-only. Do not merge or publish this clean tree to main until feature retirement/migration and release approval are separately agreed and qualified.
