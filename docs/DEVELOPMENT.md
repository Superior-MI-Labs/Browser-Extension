# Developing packaged applications

Start with [architecture](ARCHITECTURE.md), [master roadmap](ROADMAP.md) and [security](../SECURITY.md). The rebuild is a local extension, not the website or a remote renderer. The worker owns runtime state; applications are consumers of the framework.

## Where code goes

- `extension/apps/<id>.js`: the application descriptor and presentation. Use the provided context, not direct storage mutation or browser privileges.
- `extension/catalog.js`: explicitly register each packaged descriptor. An installed app is activation of reviewed packaged code, never downloaded executable code.
- `extension/engine/registry.js`: validate the descriptor, dependencies and capability contract. New privileged capabilities require a reviewed boundary; do not add generic dispatch.
- `extension/engine/workspace-router.js`: worker-only selection, durable mode/epoch marker, private verified-scope partition selection, disposal and stale-work fence. No caller-selected principal, partition, or authentication adapter. The storage-only background leaves account attachment unconfigured; never expose the internal transition methods directly to app or renderer messages.
- `extension/engine/authority.js`: fixed worker operations, validation, serialization and durable commit; `store.js` is the view proxy. The shell manages window and application lifecycle, not domain policy.
- `extension/engine/desktops.js`: virtual desktop descriptors and parked normalized layouts. Keep layout-scoped operations on the active desktop; do not duplicate the active workspace.
- `extension/engine/geometry.js`, `windows.js`, `window-view.js`: normalized geometry, snap/restore and view gestures; commands carry desktop scope and pointer commits carry prior placement.
- `extension/engine/applications.js`: installed versus enabled state, dependency policy and catalog projections. Disable preserves app data and saved layout profiles; only enabled apps mount or dispatch services.
- `extension/engine/backup.js` and `extension/apps/system-backup.js`: bounded, versioned configuration-only export, strict canonical preview and revision-fenced restore. Do not add app data, account records, credentials, grants or installation identity to this format.
- `extension/engine/settings.js` and `theme.js`: decode and validate display preferences, named theme snapshots and finite visual tokens. The protected Appearance system app has the settings capability; opaque user colors are restricted to hex, wallpapers to known packaged CSS styles. Persist picker changes on change, not pointer-move input. Base contrast checks are advisory.
- `extension/engine/session.js` and `session-view.js`: guest entry/desktop/privacy-pause lifecycle. The controlled account overlay owns authentication and lock/logout. Mounted apps consume the router-confirmed workspace mode, not cached sign-in flags. The System app has no account credential methods or account backup capability. No new account privacy-pause requests are accepted; historical paused account states may resume.
- `extension/engine/connections.js`: internal installation inventory only; no placeholder account or integration flags. System Health projects status without exposing the ID in its report. Connections descriptors, API capability and UI are retired; historical backup compatibility is canonical-only.
- `extension/engine/health.js` and `extension/apps/system-health.js`: redacted read-only System health projection, explicit inspection and local JSON export. Keep the report allowlisted, with no raw values or telemetry. Distinguish a read from an acknowledged save; do not infer credentials, archive integrity or write availability.
- `extension/engine/services.js`: synchronous, event-driven local service lifecycle; current probe is non-privileged. A future privileged/asynchronous service needs its own reviewed cancellation/recovery protocol.
- `tests/engine.test.mjs`: deterministic behavior, rejected input, lifecycle and faults. `tests/browser.py`: actual packaged MV3 runtime, popup/full desktop, relaunch and persistence.

## Application contract

The versioned [application API v1](APP-CONTRACT.md) is the developer contract; use the unshipped app and service templates linked there.

Use the existing Window Lab as a representative optional app. Provide stable ID, title, icon, description, version, category, minimum dimensions, explicit installation policy, packaged dependency IDs, required framework capabilities, and `mount(body, ctx)`. Register only capabilities the app needs. The protected Appearance app uses a worker-owned settings context; it must not store global preferences in app-local data. A storage consumer declares a versioned data decoder; keep its data bounded, non-sensitive and separate from credentials. Return a cleanup function for listeners/resources. A closed/disabled/uninstalled/paused app, a session returned to welcome, or a view switched away from its virtual desktop, loses its UI context; do not retain callbacks that bypass lifecycle. Hide/minimize preserves live view state; close disposes it.

Use DOM helpers and text content for user-provided strings. Reuse theme tokens, standard window chrome and command/launcher infrastructure. Verify keyboard operation and the compact popup as well as the full tab.

## Runtime and fault rules

Missing storage can initialize once; an explicitly corrupt or unsupported durable record must not be silently replaced. Confirmed recovery of a damaged known-format envelope requires a verified bounded local archive, a matching digest and a fresh recovery epoch; unsupported schemas are never eligible. Test archive failure, replacement failure, interrupted retry, stale views, and preserved installation identity. Framework-owned records remain separate from account/device credentials. A request only acknowledges a durable write after successful persistence. Missing or malformed grant inspection must disable service dispatch, not act as an empty successful grant lookup; a failed service is unavailable, and faulted instances are not started again in the same worker. A fresh worker reconciles from actual stored state and actual browser grants. This local synchronous lifecycle is not a substitute for durable revocation or cleanup of future privileged services.

Test startup, install/enable/disable/uninstall and data retention, dependency conflicts, portable backup shape and exclusions, confirmed restore and stale/failed writes, concurrent views, restart, local pause/resume, denied input, unavailable storage/grants/service and stale context. Never infer authentication from local UUID, welcome entry, workspace pause, app installation, or a browser permission. Fresh-install entry testing must verify that local read/boot is available but ordinary mutations and service probes are denied until explicit local entry. Test preserved existing sessions, return to welcome across both views, restart, save failure and service disposal.

## Qualification

Batch related changes; run `npm test`, `python3 -m unittest discover -s tests -p test_build_audit.py` and `npm run build`, and retain `python3 tests/browser.py` qualification using an isolated Playwright Chromium. Local iteration can defer expensive live/interactive checks but release acceptance must not. Do not modify the user's real browser profile or stable extension. The branch CI produces an unpackable artifact only and checks the storage-only manifest; additions to privileges or network access require review and their own live qualification. The build requires the reviewed manifest/CSP and a bounded package layout, creates two verified identical archives, and emits a source tree hash and CI source commit. The upgrade browser test uses a separately built pinned qualified baseline and a disposable profile; do not run it against a real installation. Record exact source and evidence, including any skipped/unavailable test. Use a separately approved production migration and distribution path; manual installation of a verified development archive is supported.

## Security Core

Follow the [approved security contracts and threat matrix](SECURITY-CORE.md). Reuse the worker-owned permissions, workspace, session and app lifecycle boundaries. Do not use account labels, remembered preferences, window state or app installation as privilege. Treat account-switch and lock/logout as immediate fences, and add negative regression tests for any contract change. Future privileged capabilities require independent authorization and scoped approval; no generic dispatch.
