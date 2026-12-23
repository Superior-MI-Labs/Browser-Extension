# Superior MI Desktop Engine — foundation decision

## Product boundary and initial completion

The December 20 concept is the design baseline: original retro desktop chrome, pixel harbor wallpaper, launcher/shortcuts, taskbar and customizable themes. The desktop engine is the internal application and interface framework for the Superior MI browser extension, not a separate desktop product. The miniature and expanded desktops are two projections of the same engine, not different products or hosted pages. The browser toolbar directly opens popup.html; Expand navigates to desktop.html in a new regular tab. The browser controls the actual popup dimensions and tab/window sizing.

Develop a clean branch from released 0.4.37 without removing that history or impacting main. This branch replaces the legacy runtime/build tree with an isolated zero-permission desktop package. No legacy application is implicitly available. Production migration is a future explicit decision; no auto-update or release promotion.

## Boundaries

| System | Current scope |
|---|---|
| Desktop Shell | Desktop, shortcuts, Start/search, taskbar, clock, full-page link |
| Application Manager | Validated packaged manifests, dependency validation, local installation, App Center, context lifecycle |
| Window Manager | Pure transition/geometry, focus order, move, resize, minimize, maximize, close, task switching, tile/cascade/show desktop |
| Appearance Manager | Ten original palettes, semantic style tokens, colors, built-in wallpapers, frame styles, opacity, text scale |
| Workspace / Storage | Versioned local presentation and installation snapshot, app-owned small validated preferences; storage-event exchange across same-origin surfaces |
| Command Palette | Start menu search and keyboard access, no arbitrary command execution |
| Notification / Permission / Session / Service managers | Deferred — no fake status, grants, accounts, or background services |

`main.js` is composition only. `engine/registry.js` validates and freezes descriptor identity, title, icon, min size, capabilities and mount function. `apps/` defines actual utilities; each returns a cleanup function when it subscribes or owns resources. Shell owns launcher and mounting; window-view owns window presentation/input; windows and geometry are DOM-free. Appearance and storage are separate. App context exposes only explicitly declared local interfaces. This is a modularity boundary, not untrusted code isolation.

The workspace stores two independent orders: the window list is back-to-front stacking order; taskOrder is stable launch order. Only open/close/reset or an explicit future reorder action may change taskOrder. Focus, minimization, maximize, movement and layout commands do not. Existing schema-1 snapshots without taskOrder adopt their last visible button order, then persist it on the next write. Invalid, duplicate or missing IDs are reconciled against valid open windows.

Layout uses normalized rectangles; min sizes and viewport constraints are applied on render, without writing to storage merely because a view is resized. Deliberate window operations write the common snapshot immediately. New views read the current snapshot; storage events update open surfaces. Transient app internals are per surface, and closing a window unmounts that surface's app. Do not move application state into the shell; app-owned small preferences use separate validated envelopes within the local snapshot.

## Next focus (not implemented)

1. Qualify actual toolbar popup in Vivaldi, iterate visual proportions and user experience.
2. Refine framework contracts: layout profiles, notification and command registries, robust single-owner storage and privileged lifecycle.
3. Only then add account/session, permissions, and background service coordination under approved explicit security contracts. Reintroduce Shield and other features individually, with separately reviewed service ownership and privilege boundaries.
4. Plan migration/identity and signed browser-managed distribution; qualify before replacing the installed release.

No Superior-MI-Web changes and no cross-repository source or build dependencies.

## Application installation contract (0.5.2)

The App Center is the interface of the Application Manager, not a separate marketplace or a remote-code loader. Every descriptor is supplied at build time with an ID, semantic version, category, relevant framework capabilities, dependency IDs, system/default/legacy-install policy and mount function. The registry rejects unknown dependencies, cycles and system dependencies on optional apps. Optional applications require all dependencies to be installed explicitly; removing a dependency used by an installed app is blocked. Only the built-in App Center may request installation changes. The shell mounts only installed apps and uses the same filtered catalog for shortcuts, launcher and window restoration.

The local installation record, data envelopes, and presentation snapshot are written together under the existing schema-1 storage key. Existing 0.5.0/0.5.1 snapshots retain the four original utilities and their layout; new installs begin with Workspace, Apps and Appearance. Window Lab is an optional development utility available in the catalog. It exercises install/uninstall, view cleanup and a small persistent test value. No placeholder privileged apps are listed as installable.

Uninstall closes the app on all current projections, disposes mounted views and revokes local context callbacks, removes tasks and shortcuts, and blocks launch/restoration. The user chooses whether to retain or delete its app-owned preferences. Reinstallation does not automatically reopen windows. Storage changes must successfully persist before the UI reports installation or deletion success. Presentation writes read the latest record and cannot restore an app removed since the last local failed write. App preferences are app-ID scoped, schema-versioned and bounded (8,192 serialized characters per app); the registered decoder validates the value. This is not a credential vault or general file store.

There are no permissions or background services to revoke in this development build. The future Permission and Service managers must own real grants, background startup/cleanup and failure recovery before privileged applications are eligible for installation. Current cross-surface localStorage is last-write-wins, with event-based reconciliation, not a transactional authority; privileged lifecycle must move to a single background owner rather than relying on UI state. The descriptor API is a trusted-code modularity boundary, not code isolation. No remote execution exceptions are adopted.
