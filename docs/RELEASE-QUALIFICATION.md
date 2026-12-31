# Desktop Engine V1 release qualification

This is the forward acceptance checklist, not a release declaration. The sole development branch is `rebuild/desktop-engine`. Preserve the legacy main channel and independently deployed website, plugin and identity service. No application migration, elevated browser permissions or production distribution is implied.

## Candidate evidence

Record the exact commit, version, workflow run and SHA-256 receipt of the tested archive. A passing historical checkpoint is not evidence for a new artifact. Build and qualify with the existing isolated Chromium workflow, Node tests and reproducible archive. Only the desktop ZIP and receipt are distribution candidates; test fixtures are never installed as the desktop. The build now writes and verifies two archives from the same source snapshot, compares bytes within the same toolchain, and includes a source tree digest plus CI source commit in the receipt. Packaging tests reject unexpected manifest fields, weakened CSP, unapproved permissions, symlinks and out-of-scope package paths. This is a boundary check, not a substitute for source review.

## Desktop keyboard regression check

Run the browser suite against the freshly assembled archives. The offline
guest check in `qualify_desktop_keyboard` opens a maximized Appearance window.
Tab and Shift+Tab must reveal the focused shortcut even under reduced motion
and forced colors. Check the visible target at several points within the
button because a covered button can still receive keyboard events. Leaving
the shortcut list must restore the original stacking order. Enter on a
shortcut focuses the app window.

From a window, use Ctrl+K and Show desktop. Focus must land on a task
button. From a persistent control, run Show desktop, Tile, Cascade and
Reset. Each must return focus to the original control. Start menu layout
actions must return focus to Start. Include compact and expanded manual
checks with the intended browser and assistive technology before release.

## Required before accepting V1

| Area | Acceptance evidence |
| --- | --- |
| Foundation and package | Exact manifest, strict CSP, approved permissions, no test fixtures/legacy/cross-repo imports, deterministic ZIP and source receipt. |
| Desktop usability | Actual popup and expanded tab, stable task order, all lifecycle operations, pointer and keyboard arrangements, virtual desktops, compact-to-expanded continuity, no clipped essential controls at representative sizes. |
| Accessibility | Keyboard focus and navigation, visible feedback, meaningful labels and status, contrast and reduced motion checks, manual review of compact/full surfaces. Base contrast checker alone is not sufficient. |
| Runtime and persistence | Simultaneous views, worker and browser restart, independent normal profiles, durable settings/data, denied requests, recovery archive and stale epoch fencing, upgrade from the previous qualified rebuild preserving data. |
| Apps and services | Install, enable, disable, uninstall, dependencies, revocable contexts, policy denial, service reconciliation after fault/restart. No unreviewed privileged app. |
| System health | Expected grants, stale diagnostic rejection, save failure versus read, archive status and redacted report; check no user values, account identifiers or raw archives are exported. |
| Identity | The live gates in [Account qualification](ACCOUNT-QUALIFICATION.md), including actual two-account switching and isolation, canonical subject and exact development binding. Only then integrate and qualify real login and logout behavior. Offline fixture passes do not satisfy this gate. |
| Account restart privacy | Pass all 24 [restart cases](PERSONAL-DESKTOP-LIVE-TEST.md#restart-privacy-release-check) in each layout, including loss of the original worker before storage recovers. The [0.34.0 candidate](ACCOUNT-QUALIFICATION.md#v8-protective-lock-0340) passed in isolation. Repeat on the exact release package and verify both clean and uncertain exits. |
| Release operations | Reviewed install/upgrade and rollback instructions, versioned qualification evidence and release notes, deliberate user acceptance and separately approved distribution channel. |

Milestones 2, 4, 5, 6, 7 and 8 have qualified development checkpoints through 0.12.0 (run 52055433236). The 0.13.0 qualification candidate expands browser coverage for keyboard focus, narrow/short layouts and enlarged text, forced-colors/reduced-motion, and an in-place upgrade using the pinned qualified 0.12.0 source archive on the same unpacked path and profile. A second normal profile must get independent local storage and installation ID. Browser evidence is complete for the local-only candidate, detailed below. The operator reported completing the seven local desktop interaction checks below; targeted interactive accessibility review, live identity, integrated release regression and release acceptance remain open. See [manual installation, upgrade and rollback](INSTALL-UPGRADE.md). Manual installation of the qualified branch build is supported for testing; upgrading or downgrading across schema additions is not guaranteed safe. Export compatible desktop configuration first (not app-data backup); preserve the original unpacked development package and profile. Use temporary separate browser profiles and disable the frozen legacy extension during tests. Never test recovery by corrupting the user's actual profile.

## 0.13.0 qualified local candidate (not V1)

- Source: [f877f60ffbfef09edb2ceaf31c62ce204a1dd610](https://github.com/Superior-MI-Labs/Browser-Extension/commit/f877f60ffbfef09edb2ceaf31c62ce204a1dd610).
- [Exact CI run 52056424138](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52056424138): success, including 100 Node tests, three Python packaging tests, reproducible ZIP, packaged Chromium, pinned 0.12.0 upgrade into the same profile and installation path, and separate-profile isolation.
- Downloaded artifact 17954776977: the inner ZIP's computed SHA-256 matches the CI receipt `616906ded409e0becde0479c988add96a60ed002755f2793d9cd8fdf197b56a0`. The receipt binds 48 source files, source-tree SHA-256 `c0c7287d77eb53845766babfd9bfaceb0291383a0b400fadfe0c24d79935147e`, and the exact source commit above. This is integrity verification, not package signing.
- CI visual artifact 17954397744: reviewed the nine images (welcome, mini desktop, full desktop, appearance, compact accessibility, App Center, System Center, System Health and Connections). Captured default Harbor, Neon Boardwalk, Forest Quest and forced-colors views showed no blocking visual issue; the 360 × 300 enlarged-text view retains window controls, focus indicator and taskbar. The screenshots are representative states, not proof of contrast for every theme, keyboard accessibility across every interaction, other browser/OS combinations or a screen-reader pass.
- Operator follow-up: all seven checks in the user-facing 0.13.0 desktop checklist were marked checked: mini-to-full handoff; stable taskbar order on application switching; move/resize/minimize/maximize; theme customization; virtual desktop creation/switching; restart persistence; and catalog/System utilities exploration. No failures or defect reports accompanied the submission. This is user-reported completion, not independently reproduced per-check results; browser/version, installed artifact receipt, detailed keyboard/screen-reader accessibility and live identity were not independently observed. It closes the requested representative operator usability pass, not integrated V1 acceptance.
- No package, permissions, core source or provider binding changed by this evidence-only checkpoint. The artifact above remains the qualified local runtime, not a release or an account-integrated build.

## Current Phase 1 qualification

The diagnostic trial below is historical. Use the [first-party plan](PERSONAL-DESKTOP-LIVE-TEST.md) for the current account candidate. Keep its receipt and staging ZIP separate from the local development package. Check the workflow commit, gateway commit and run, non-release flag, archive digest, file count and tree digest. A matching hash alone does not authenticate a publisher.

### Account Center and desktop controls

Use `tests/browser.py` to run the packaged desktop and the simulated
account scenarios. The signed-in layout check covers 18 widths between
320 and 1024 pixels. On a 320 × 250 viewport with forced colors, tab from
the account control through Remember, Switch, Lock and Sign out. Escape
must return focus to the trigger and collapse its expanded state. Opening
Start or the command palette must dismiss Account Center. Review the
compact and forced-color screenshots as well as the mini and full desktop.
Use a real keyboard and assistive technology for final interactive review.

### Upgrade and recovery checks

- Account test 0.26.0 to the current development build. Rebuild revision `7545a89f88d0479756d176000348938b81932e2f` separately. Run `python3 tests/first_party_browser.py PATH_TO_026_ZIP`. The test pins the historical archive digest. In a disposable profile it signs in through a simulated provider, saves a theme and closes Chromium. On the same path and profile, explicitly reload the unpacked extension before opening either view. The exact new package must show signed-out entry on both surfaces and keep the original non-exportable private key. With the simulated provider reattached, check fresh consent, a different account's default theme and restoration of the original theme. No live credentials, account rollback or downgrade are involved.
- Local desktop 0.12.0 to the current development package. Run `python3 tests/upgrade_browser.py PATH_TO_012_DIST`. After the upgrade, rehearse rollback using the original package and a closed, pre-upgrade copy of the disposable profile. Verify pause, saved records and usable app data. This covers the local-only pair and does not authorize opening newer data with older code.
- In `tests/browser.py`, check keyboard entry on both surfaces and keyboard unlock and decline with simulated verification. Inspect the four account images in the visual artifact. No identity should appear at the entry, lock or decision screens. Treat a popup document in headless Chromium separately from an actual toolbar interaction.

### Still required for release

1. Complete [hosted PostgreSQL qualification](STORAGE-AND-CONNECTIONS.md). The [hosted rotation drill](ACCOUNT-QUALIFICATION.md#hosted-rotation-and-retirement) passed with a simulated provider. Repeat the [coordinated restore check](ACCOUNT-QUALIFICATION.md#coordinated-database-recovery) on isolated hosted storage. Verify that the independent record survives a restart and stays current across both restores. Require a closed gateway on missing or conflicting evidence. Confirm that a retired session stays retired and rehearse provider reconciliation when recovery is impossible. Qualify the closed build before opening an interactive test.
2. With the exact approved binding, repeat the real provider and two-profile checks on the final build in Chrome and Vivaldi. Use the current operator plan and retain redacted outcomes only.
3. Repeat integrated CI, restart privacy, upgrade, rollback and interactive accessibility checks on the intended release package. Review installation, notes, release identity, archive receipt and the proposed distribution channel.
4. Obtain explicit release acceptance before promotion. Keep the legacy main channel frozen.

## Efficient execution

Run fast deterministic tests and build locally for each cohesive patch; let branch CI qualify the actual browser artifact. Batch manual usability and final regression at a stable candidate, record deferred tests explicitly, and do not repeatedly poll CI or re-run live account flow without a material reason. Real authorization, destructive recovery behavior, migration and release acceptance cannot be skipped. If authentication remains blocked, keep producing truthful local-only development milestones rather than implying full V1 completion.

### 2026-12-27 account sub-gate

The operator reported both isolated live A/B fixture tests passed following activation of the pinned staging gateway; the temporary service was suspended and disabled. This is progress on milestone 3, not final account-integrated artifact qualification. The exact fixture and gateway, limitations and remaining production-shaped runtime contract are in [account qualification](ACCOUNT-QUALIFICATION.md#2026-12-27--isolated-live-account-qualification). The packaged 0.13.0 desktop has no live login. Do not promote it to V1.0.
