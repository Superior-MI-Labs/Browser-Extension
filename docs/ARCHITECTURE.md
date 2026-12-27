# Superior MI browser extension framework

## Mission and boundary

A browser extension with a compact retro desktop-inspired interface and modular applications. Popup and expanded local tab project the same engine. The independently hosted website and the existing production release are not dependencies or modified by this branch. The [clean cutover](LEGACY-CUTOVER.md) makes the clean development branch the sole development and qualification target. Frozen legacy history is reference/recovery only; it is neither an installed test prerequisite nor a runtime/build dependency. The desktop uses its own unpacked identity and qualifies artifact-only. A separate pinned public-key identity is reserved for the unshipped account qualification fixture, not the installed desktop or a signed production extension. No remote code, live account integration, native companion, AI, Shield or browser host authority is included. The governing core V1 order is the [master roadmap](ROADMAP.md); the deferred integration program is recorded in [Connections](CONNECTIONS.md). See the [developer guide](DEVELOPMENT.md) for app and service contracts.

## Framework contracts

| System | Local framework implementation |
|---|---|
| Desktop Shell | Popup, expanded tab, installed shortcuts, launcher, taskbar, local status |
| Application Manager | Packaged manifests, static dependency validation, installation, data retention/deletion, context disposal |
| Window Manager | Pure normalized geometry, independent task and focus ordering, move/resize, minimize, maximize, close, adaptive edge/corner snapping, floating restore, tile/cascade/show |
| Appearance Manager | Ten themes, seven color tokens, wallpapers, frames, opacity, text scale |
| Workspace Manager | Up to six named virtual desktops with independent layouts and up to eight reusable named layout profiles; explicit create/switch/rename/delete, save/replace/restore, installed-app filtering |
| Storage Manager | One serialized background owner, durable revisioned snapshot, one-time development migration, app-scoped validated data envelopes |
| Command Palette | Search fixed commands and installed apps, Ctrl/Cmd+K, Enter/Escape; never executes typed text |
| Notification Center | Thirty bounded, durable runtime events, unread count, mark read/dismiss/clear |
| Permission Center | Actual browser grant inspection, declared service requirements, fail-closed service checks; no optional or host grants declared |
| Session Manager | Local pause/resume across views, privacy curtain and request gate; not authentication or an account lock |
| Connections inventory | Profile-local worker-generated ID; read-only status, no account, enrollment, or delegated access |
| Service Manager | Packaged event-driven handler registry, availability derived from active app/session and actual grants, start/dispose on reconciliation; Window Lab probe is the qualification service |

The system utility presents notices, grants, service availability and local session controls. Workspace presents virtual desktops and saved layouts. Apps presents the install catalog. They are consumers of reusable contracts, not separate authorities.

## Single-owner runtime

`background.js` registers the permitted internal request channel and uses `engine/authority.js` to serialize all framework requests, loading the current persisted record and writing a complete new revision before acknowledging success. Both actual extension pages use `engine/store.js` as a read/command proxy; renderer subscriptions reconcile through chrome.storage.onChanged and re-read the background owner. Relative keyboard movement is applied to authoritative geometry. A storage failure leaves the prior revision intact and is surfaced rather than falsely reporting success.

The only browser permission is storage. Storage is restricted to trusted extension contexts. Only the popup/desktop extension URLs and matching runtime ID/origin may invoke the worker. A fixed dispatch switch rejects any other operation. The trusted packaged app registry exposes narrow scoped UI contexts and disposes them when closed/uninstalled/paused. No string-to-code, arbitrary messages to websites, native messaging, external connection, or remote assets.

Storage key `smi.framework.v2` contains installed IDs, app preferences (schema-versioned and decoder-validated, at most 8,192 serialized characters per app), normalized active window layout, theme, saved layouts, notices and local session state. The additive desktops record contains the active desktop descriptor and parked inactive layouts. The active workspace is the single authoritative active layout, not a duplicate. Existing v2 snapshots decode as the default desktop; older renderers must reload after update. Retain a backup before downgrade (older builds may discard newer fields). The first valid view boot imports the old development record `smi.desktop.engine.v1` once; it remains as a backup, never read again by an initialized worker. Old main data is not migrated. Unknown durable schema fails without overwriting. The local session contains no identity, secrets or account tokens. App data is not a credential vault. The separate `smi.connections.installation.v1` record holds only a schema version and random installation UUID; it is not part of workspace migration, a grant or a credential. The protected Connections app reads this worker inventory. Malformed records are preserved and reported unavailable.

## Application lifecycle

Packaged descriptors include ID, version, category, dependency requirements, default/system/legacy installation policy, framework capabilities, optional validated data decoder and mount. Dependency cycles/missing IDs fail registration. System applications are protected; optional dependencies must be installed first, and required apps cannot be removed. Uninstall removes app windows/tasks/shortcuts across active and parked layouts and saved layout references, invalidates UI callbacks, and optionally deletes its data. Reinstall does not silently open windows. Fresh installs include the system utilities; Window Lab is optional and remains installed for users upgrading earlier builds.

Window stacking and task order are separate. Task order changes on open/close/reset/explicit restore, not activation or hide/show. Per-view transient app state is discarded on window closure, pause or virtual desktop switch; installed application data, appearance and layout profiles are shared across desktops. Layout commands require the active desktop ID; pointer commits also carry the expected prior placement to reject conflicting cross-view changes. Snap placement preserves floating geometry; maximizing/restoring remembers the prior snap. Viewport resizing does not save geometry. Virtual desktops are organizational, not separate accounts or security containers.

## Service and permission qualification boundary

Our local service handler reconciles on every worker request. It is event driven; browser worker suspension is normal, and availability means authorized on demand, not a continuously running daemon. The non-privileged Window Lab probe exercises actual worker dispatch, grant checks, installation gating, local pause and disposal. Services must be registered at build time. The privacy curtain blocks requests and removes mounted views but can be resumed locally by design; it does not prove identity. Real permission requests/revocations, account authorization, sensitive-data storage, external cancellation/recovery protocols and privileged service handlers are integration work that must be individually reviewed before actual apps migrate. No fake grants or account status.

No Superior-MI-Web changes and no cross-repository source/build dependencies.
