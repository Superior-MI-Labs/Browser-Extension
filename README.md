# Superior MI — Desktop Engine (development branch)

A clean, local-first rebuild of the Superior MI browser extension and its internal desktop-style interface framework, informed by the December 20 mini-desktop concept. The released 0.4.37 extension remains available on `main`. This branch is not a migration, replacement release, or backdoor update channel.

## Try the desktop
- Download the **qualified branch artifact** from the Desktop engine development qualification Actions run; unzip it to a **new** dedicated folder.
- Open `vivaldi://extensions` or `chrome://extensions`, enable developer mode, choose Load unpacked and select the folder containing `manifest.json`.
- Pin **Superior MI Desktop (Development)**, then click its toolbar icon. It opens the desktop directly, approximately 780×570 pixels (browser popup constraints apply).
- **Expand** opens the same local extension workspace in a regular resizable browser tab. Theme and window layout are shared; each surface projects normalized rectangles to its own available space.
- Open applications using the shortcuts, Start menu or Apps. Drag title bars, resize using the corner, double-click the title bar to maximize/restore, and minimize/restore using the taskbar. Arrow keys on the title control or resize grip move/resize; Shift makes fine adjustments. Ctrl/Cmd+K opens Start search; Escape closes it.

Taskbar buttons stay in launch order, independent of focus and window stacking. Closing and reopening an application appends it at the end. Updating from 0.5.0 retains the last saved order and appearance.

The only applications in this build are Workspace, Apps, Appearance and Window Lab. They exercise the engine, not external services. Window Lab's transient counter stays alive across minimize/restore in the same surface and resets when closed. Expansion shares presentation state, not application memory.

## Build and qualify
Node 22+ and Python 3. Run `npm test` and `npm run build`. The resulting development ZIP is rooted at manifest.json, with deterministic bytes and a SHA-256 receipt. For packaged Chromium qualification, install Playwright 1.65.2 and its Chromium, then run `python3 tests/browser.py`. CI publishes only a development artifact after the tests pass; it cannot deploy Pages.

See [architecture](docs/ARCHITECTURE.md) and [security boundary](SECURITY.md). Nothing here contacts the website, plugin, provider, or local gateway. Do not load this over the existing extension: use a new directory and keep the old version installed.
