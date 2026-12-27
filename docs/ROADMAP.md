# Superior MI Desktop Engine V1.0 — governing roadmap

Focus approved 2026-12-26: finish a professional, standalone browser-extension desktop engine before adding product applications. The toolbar popup and expanded local tab are two views of one worker-owned framework. The website is independent. The clean rebuild branch is the sole development target; legacy main and its published package remain frozen.

## Release scope and order

| Milestone | Acceptance checkpoint |
| --- | --- |
| 1. Consolidate and audit foundation | One authoritative worker, stable app contracts and lifecycle, documented boundaries, deterministic durable state and a minimal package. Preserve qualified behavior and eliminate duplicated state. |
| 2. Desktop and window experience | Popup/full-tab continuity, virtual desktops, independent task/focus order, snap/restore, predictable keyboard and pointer behavior, adaptive geometry and layout persistence. |
| 3. Account and login | Honest local/offline entry and accounts, deliberate sign-in/out and switching, session recovery, account-scoped data isolation; only enable real Superior MI authentication after exact provider/client/resource and canonical subject qualification. Local pause is a privacy control, not authentication. |
| 4. Settings and personalization | Unified settings, accessible theme tokens, visual presets, custom colors, background and display preferences, sensible defaults and reset. |
| 5. Application and service lifecycle | Packaged install/disable/uninstall, dependency validation, scoped context and data, disposal and service recovery. No arbitrary executable downloads. |
| 6. Persistence and recovery | Versioned validation and migration, explicit local backup/export and restore, safe reset, bounded storage, corruption and interrupted-write recovery. Scope exports to permitted data; never export tokens or credentials. |
| 7. Developer framework | Stable documented desktop APIs, shared components, app and service templates, declarative manifests, contract tests and predictable upgrade rules. |
| 8. System utilities and diagnostics | Coherent settings, application catalog, workspace and notice utilities, permission inspection, transparent session and runtime health, actionable errors. |
| 9. Qualification | Exact artifact regression, accessibility, compact/full desktop usability, security, performance, multiple views and profiles, browser restart, upgrade and recovery. Live account tests remain mandatory for real login. |
| 10. Desktop Engine V1.0 | Versioned reproducible archive, integrity receipt, installation and rollback instructions, release notes and explicit release acceptance. Manual installation is supported; a store listing is not a V1 prerequisite. |

## Checkpoint

- The 0.6.2 qualified foundation and its exact evidence are preserved in the [historical integration roadmap](INTEGRATION-ROADMAP.md).
- 0.7.0: six virtual desktops (shared installed apps, data and appearance; independent layouts), desktop-scoped commands, named-desktop management and adaptive snap/restore. Exact commit `5e447a979135ed43d6ca6bf37fd2225eaa003f13` passed [Chromium qualification 52043816569](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52043816569).
- 0.8.0 development candidate: milestone 2 implementation now includes deterministic visible-window cycling and tiling, active stacking invariants, keyboard focus restoration and cancellation of gestures across viewport changes. Milestone 3 local entry foundation implements first-run welcome, explicit local entry, return to welcome, persistent privacy pause, cross-view lifecycle and worker gating. 81 local tests passed; exact candidate browser qualification pending. Existing installs retain their desktop/pause state. No authenticated mode or provider authority enabled.
- Next: continue account/login boundary work and unified settings and personalization without waiting on any deferred enrollment integration. Milestone 2 remains pending final exact-candidate acceptance; milestone 3 remains incomplete until the real login and account isolation gates qualify. Milestones 4–10 have partial foundations, not acceptance.

## Boundary and execution policy

No Shield, DCI, AI connector, browser capability migration, remote device enrollment or delegated authority in this release. Identity work may reuse the independent Superior MI account service through a documented interface; do not share UI, source trees or build dependencies with Superior-MI-Web. No changes to frozen main, the plugin or existing production service are implied. Local desktop development must not be held hostage by the deferred integration program.

Batch cohesive changes; run fast local tests/build once per batch and retain normal isolated browser CI. Record deferred or unavailable checks honestly. A development artifact is not a qualified production release. Never skip the acceptance gate for live identity, new permission authority, migration or release. [Account qualification](ACCOUNT-QUALIFICATION.md) retains the exact live identity safeguards; [Connections](CONNECTIONS.md) and [enrollment handoff](ENROLLMENT-HANDOFF.md) are deferred integration references, not the current framework direction. The historical eight priorities remain in the deferred roadmap for future planning.

Do not promote the frozen legacy channel or enable unqualified authority. User approval of the core roadmap does not imply approval of unrelated changes.
