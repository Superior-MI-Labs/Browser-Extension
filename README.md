# Superior MI Desktop Engine — independent extension (development)

A clean, local-first rebuild of the Superior MI browser extension and its internal desktop-style framework, informed by the original mini-desktop concept. Legacy 0.4.37 remains available on frozen main and archive/legacy-0.4.37 for recovery only. This rebuild is the sole development and qualification track. See the [clean cutover](docs/LEGACY-CUTOVER.md). This branch is not a production migration or automatic update channel. The [core V1 roadmap](docs/ROADMAP.md) is our current target. Version 0.7.0 adds virtual desktops and snapping as a development candidate.

## Try it

Download the qualified branch artifact (or build the current development candidate locally) from the Desktop engine development qualification Actions run, unzip the inner development ZIP into the same dedicated development folder used previously (or a new folder for a fresh install). In Vivaldi/Chrome open extensions, enable developer mode, Load unpacked using the folder with manifest.json, or Reload the existing development installation. Disable the legacy extension before testing; preserve its files/settings separately if needed. For qualification use two independent temporary browser profiles, not a private window or two tabs of one profile. Do not install the offline account fixture as the desktop. Pin Superior MI Desktop (Development).

The toolbar opens the mini-desktop. Expand opens the local full-size tab. Move/resize, minimize, maximize, close, tile/cascade and switch windows. Use Arrange or drag a window title to an edge/corner to snap, and restore to its floating location. Use the header desktop selector to switch virtual desktops. Taskbar positions do not move on focus. Ctrl/Cmd+K searches fixed local commands; Start lists installed apps. Theme customizes the desktop.

- **Apps:** discover installed/available packaged applications, install Window Lab, uninstall and choose keep/delete data. No actual executable download.
- **Workspace:** create/rename/switch up to six virtual desktops, delete inactive desktops, and save up to eight reusable named normalized layouts, restore, replace or delete. App data and themes are shared; window arrangements are independent.
- **Connections:** persistent profile-local installation ID and honest account, device and AI connection status. No remote enrollment or grant.
- **System:** runtime notices, current browser grants, local service availability, privacy pause/resume.
- **Window Lab:** optional test app with transient counter, persisted non-sensitive test label and real background worker probe.

The new storage-only background owner imports earlier development snapshots once, retains layout/themes/app settings and serializes subsequent updates. Fresh installs include protected system utilities, not Window Lab. Pause hides both views and gates framework operations; it is not authentication. Virtual desktops are not account isolation. Keep a backup before downgrading; reload all open views after updating. The build contains no Shield, AI, DCI or website integration, no host access and no optional permissions. Browser-managed distribution and application migrations are deferred.

## Build and qualify

Node 22+, Python 3. Run `npm test` and `npm run build`. The deterministic archive in dist is rooted at manifest.json, with a SHA-256 receipt. For isolated packaged Chromium: install Playwright 1.65.2 and its Chromium, then run `python3 tests/browser.py`. CI publishes a branch-only artifact after testing; it cannot deploy Pages. See [master roadmap](docs/ROADMAP.md), [architecture](docs/ARCHITECTURE.md), [developer guide](docs/DEVELOPMENT.md), [Connections plan](docs/CONNECTIONS.md), [account qualification](docs/ACCOUNT-QUALIFICATION.md) and [security](SECURITY.md).
