# Superior MI Desktop Engine — foundation decision

## Product boundary and initial completion

The December 20 concept is the design baseline: original retro desktop chrome, pixel harbor wallpaper, launcher/shortcuts, taskbar and customizable themes. The desktop engine is the internal application and interface framework for the Superior MI browser extension, not a separate desktop product. The miniature and expanded desktops are two projections of the same engine, not different products or hosted pages. The browser toolbar directly opens popup.html; Expand navigates to desktop.html in a new regular tab. The browser controls the actual popup dimensions and tab/window sizing.

Develop a clean branch from released 0.4.37 without removing that history or impacting main. This branch replaces the legacy runtime/build tree with an isolated zero-permission desktop package. No legacy application is implicitly available. Production migration is a future explicit decision; no auto-update or release promotion.

## Boundaries

| System | Current scope |
|---|---|
| Desktop Shell | Desktop, shortcuts, Start/search, taskbar, clock, full-page link |
| Application Manager | Validated static app descriptors, explicit registration, mount/dispose |
| Window Manager | Pure transition/geometry, focus order, move, resize, minimize, maximize, close, task switching, tile/cascade/show desktop |
| Appearance Manager | Ten original palettes, semantic style tokens, colors, built-in wallpapers, frame styles, opacity, text scale |
| Workspace / Storage | One versioned local presentation snapshot, normalized dimensions; storage-event exchange across same-origin surfaces |
| Command Palette | Start menu search and keyboard access, no arbitrary command execution |
| Notification / Permission / Session / Service managers | Deferred — no fake status, grants, accounts, or background services |

`main.js` is composition only. `engine/registry.js` validates and freezes descriptor identity, title, icon, min size, capabilities and mount function. `apps/` defines actual utilities; each returns a cleanup function when it subscribes or owns resources. Shell owns launcher and mounting; window-view owns window presentation/input; windows and geometry are DOM-free. Appearance and storage are separate. App context exposes only explicitly declared local interfaces. This is a modularity boundary, not untrusted code isolation.

The workspace stores two independent orders: the window list is back-to-front stacking order; taskOrder is stable launch order. Only open/close/reset or an explicit future reorder action may change taskOrder. Focus, minimization, maximize, movement and layout commands do not. Existing schema-1 snapshots without taskOrder adopt their last visible button order, then persist it on the next write. Invalid, duplicate or missing IDs are reconciled against valid open windows.

Layout uses normalized rectangles; min sizes and viewport constraints are applied on render, without writing to storage merely because a view is resized. Deliberate window operations write the common snapshot immediately. New views read the current snapshot; storage events update open surfaces. Transient app internals are per surface, and closing a window unmounts that surface's app. Do not move application state into the shell; later actual app data is a separate app-owned persistence design.

## Next focus (not implemented)

1. Qualify actual toolbar popup in Vivaldi, iterate visual proportions and user experience.
2. Refine framework contracts: layout profiles, notification and command registries, app-specific storage and lifecycle.
3. Only then add account/session, permissions, and background service coordination under approved explicit security contracts. Reintroduce Shield and other features individually, with separately reviewed service ownership and privilege boundaries.
4. Plan migration/identity and signed browser-managed distribution; qualify before replacing the installed release.

No Superior-MI-Web changes and no cross-repository source or build dependencies.
