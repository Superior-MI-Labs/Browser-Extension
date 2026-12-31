# Superior MI Desktop Engine V1.0 — governing roadmap

Focus approved 2026-12-26: finish a professional, standalone browser-extension desktop engine before adding product applications. The toolbar popup and expanded local tab are two views of one worker-owned framework. The website is independent. The clean rebuild branch is the sole development target; legacy main and its published package remain frozen.

## Approved revision — 2026-12-27

The user accepted the [Security Core decision record](SECURITY-CORE.md), themed login/guest entry, persistent session restoration and explicit lock/logout. Thorough completion and real qualification take priority over date or version targets. Extend the existing managers rather than duplicate them; do not ship additional product apps or revive legacy integration.

## Ecosystem roadmap

Approved direction, December 30, 2026. **Phase 1 is active.** The ten V1 milestones below all belong to Phase 1. Later phases describe the intended sequence and the evidence for moving forward. They do not authorize a website refactor, a new service, new permissions, spending or a public release.

The goal is for an independent creator to ship a useful application, update it and let people take their data elsewhere without asking us to rewrite either desktop. Follow the [architectural principles](https://github.com/Superior-MI-Labs/.github/blob/main/docs/architecture/CONSTITUTION.md) and the [Hub product boundary](https://github.com/Superior-MI-Labs/Superior-MI-Web/blob/main/docs/decisions/0004-hub-desktop-product-boundary.md).

| Phase | Work | Evidence to move forward |
| --- | --- | --- |
| 1. Desktop Engine V1 | Finish the extension desktop, account lifecycle, recovery, Security Core and release checks. | Close all ten V1 milestones with independent popup and full-tab checks, live identity evidence and explicit release acceptance. |
| 2. Common standards | Define versioned app and service descriptions, permissions, resource references, theme roles, accessibility rules and compatibility tests in [Framework](https://github.com/Superior-MI-Labs/Superior-MI-Framework). | Independent test views agree on behavior, reject unsupported versions safely and work without a sibling checkout. Extract only proven reusable logic. |
| 3. Developer tools and distribution | Use the [SDK](https://github.com/Superior-MI-Labs/Superior-MI-SDK) for templates, validation and packaging. Use [Registry](https://github.com/Superior-MI-Labs/Superior-MI-Registry) for publisher identity, release metadata, compatibility and update channels. | A developer can build an example in its own repo. A supported host can verify its signed release, reject an incompatible or altered update, and recover the last good version without losing data. |
| 4. Independent pilots | Start with a versioned [Visual Atlas](https://github.com/Superior-MI-Labs/Superior-MI-Icon-Atlas) pack in two disposable views. Then test a small independently maintained app. | New content appears without changing either desktop. Existing references stay pinned. The app separately proves installation, scoped access, update, rollback, revocation and removal. |
| 5. Additional environments | Evaluate adoption in Hub and feasibility of a native desktop separately. Explore mobile access where useful. | Each approved host can build, launch, restore and update independently. Hub keeps real URLs and works without the extension. Device access requires its own review. |
| 6. Publishing and business tools | Explore [Hosting](https://github.com/Superior-MI-Labs/Superior-MI-Hosting), custom domains, public or private catalogs and organization workspaces. Start with static publishing or independent app links. | Demonstrate publisher and business isolation, bounded costs, export, recovery and access removal. Review third-party execution, marketplace operations and commerce separately before enabling them. |

### Rules for future integrations

- Each environment owns its presentation, navigation, session and storage. One shell owns the taskbar. Share focused contracts and tested libraries in pinned versions. Keep web, extension and future native releases independent.
- A Superior MI account identifies the person. Each resource owner checks authorization, current organization membership where applicable and explicit grants. Installing an app or opening a link conveys no authority. Local work stays local unless the user chooses to share it.
- Support independent distribution. Store listing stays optional. Distinguish hosted web deployments, validated data packs and executable changes. Each host applies its own installation rules. The extension loads only reviewed packaged logic. Test publisher verification, update compatibility, recovery and storage migration on each supported channel before promising auto-updates.
- Prefer modules over new infrastructure until a real ownership, cost or deployment need is demonstrated. The four planning repositories are outside the V1 build and runtime. Consider local, managed, third-party, self-hosted and hybrid storage without requiring a central copy of every application's data.

## Phase 1 status

**Seven of ten milestones have passed their local checks.** The remaining three include live verification and a release decision.

| Milestone | Status | Evidence still needed |
| --- | --- | --- |
| 1, 2, 4–8 | Local checkpoints passed | Repeat on the assembled release candidate. |
| 3. Accounts | Two-profile live development pass on 0.37.0 | Confirm remembered and session-only restart, isolation, expiry and provider refusal on the intended release pair. |
| 9. Qualification | Automated coverage and earlier operator observations | Run the final integrated account, security, accessibility, upgrade and browser checks on the exact package. |
| 10. Release | Pending | Verify release identity, reproducible package, installation and rollback, notes and explicit acceptance. |

**Storage decision.** Keep the desktop local by default. Qualify PostgreSQL
for Platform account continuity first. Keep the recovery record
outside both database backups. The [storage and connections plan](STORAGE-AND-CONNECTIONS.md)
records the host trial, release checks and later user-selected file
pilot. Connecting a service will require separate consent. Nothing in this
plan enables automatic uploads or changes the website.

**Current development pairing.** The 0.41.0 account test package retains the
[reviewed gateway](https://github.com/Superior-MI-Labs/Superior-MI-Platform/commit/e12768e83373328a73a3c8d9436ae5ab5d85df04)
and [Platform CI run](https://github.com/Superior-MI-Labs/Superior-MI-Platform/actions/runs/52988389823)
used with [0.37.0](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/53000886819).
The operator reported successful sign-in, switching, restarting and intentional
sign-out in Chrome and Vivaldi on 0.37.0. All provider sessions from that pass
were revoked. The pass was shorter than 30 minutes. Keep it separate from
automated time simulation and from acceptance on later builds.

The 0.15.0 local package and 0.41.0 account package add a
[portable theme file](STORAGE-AND-CONNECTIONS.md#one-theme-file) in Appearance.
It uses the existing saved theme library. This first local step is independent
of provider enrollment, cloud storage, backup and sync. The selected-file
provider model is confined to tests. The account and release checks stay open.

The 0.14.5 local package and 0.39.0 account package build on the
[0.38.0 header and Account Center checks](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/53001726303).
Keyboard focus now reveals desktop shortcuts above covering windows. Layout
commands return to the invoking control or its task button when hidden.
Account Center is specific to the development overlay. Check both packages
in their respective tracks. A restart observation belongs to the installed
build, even when a newer development package is available.

The [0.39.0 keyboard changes](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/53005029858)
remain in 0.40.0. The account build now closes the displayed workspace when
a full tab becomes hidden and starts a fresh view when it returns. The
storage-only package at that point was 0.14.5. See [idle behavior](ACCOUNT-QUALIFICATION.md#v8-background-tabs-and-toolbar-sign-in-0400)
for scope, failure handling and verification.

The [hosted recovery exercise](ACCOUNT-QUALIFICATION.md#independent-hosted-recovery)
used two isolated database projects and a separately retained disk.
The gateway refused the pre-sign-out pair and both mixed pairs. With the
matching latest images, the signed-out profile stayed denied, the other
renewed and cleanup completed. All identities were synthetic.
The two-account development service verified its independent receipt on
replacement before opening access. Ordinary restarts verify the existing
generation. Never re-enroll it. Disposable qualification windows continue
to have a separate 30-minute limit.

**Earlier recovery evidence.** The [0.34.0 protective lock](ACCOUNT-QUALIFICATION.md#v8-protective-lock-0340) saves a protective lock before opening the account. All 24 [restart checks](PERSONAL-DESKTOP-LIVE-TEST.md#restart-privacy-release-check) passed in each layout, including the six failures from 0.33.0. An uncertain close can require another verification. The [gateway shutdown tests](ACCOUNT-QUALIFICATION.md#v8-gateway-shutdown-with-0340) passed with both storage layouts. The staging launcher used temporary storage in that revision. The current candidate requires PostgreSQL when enabled.

**0.35.0 upgrade check.** The [cold-start run](ACCOUNT-QUALIFICATION.md#0350-cold-start-evidence) passed in a disposable profile. The [qualification checklist](RELEASE-QUALIFICATION.md#upgrade-and-recovery-checks) separates the 0.26.0 to 0.35.0 account transition from local-only rollback. Verify the running worker before opening either surface. Require a new login when crossing the account protocol boundary. Keep the original workspace available only to the same verified subject. Automated checks use disposable profiles and a simulated provider.

Both V7 windows are closed. The operator reported successful mini-desktop sign-in, no lockout on same-account selection and correct cancellation in Chrome and Vivaldi. A focused alternate unlock stayed closed and its pending provider session expired with confirmed cleanup. The [qualification record](ACCOUNT-QUALIFICATION.md#second-live-trial-on-december-30-2026) distinguishes these results from the [remaining live checks](PERSONAL-DESKTOP-LIVE-TEST.md). Manual testing is paused.

1. Keep the [automated Chromium checks](ACCOUNT-QUALIFICATION.md#automated-two-profile-checks-on-december-30-2026) running on the rebuild branch. They cover both directions of switching, decline, expiry, confirmation and cancellation with a simulated provider. Keep live browser acceptance open where the installed builds or real provider are essential.
2. Verify account and guest data isolation, cross-view state, remembered and session-only restart, sign-out and upstream cleanup. Record operator observations separately from gateway and provider evidence.
3. The [V8 recovery work](ACCOUNT-QUALIFICATION.md#v8-recovery-candidate-0270) addresses the two [restart findings](ACCOUNT-QUALIFICATION.md#v7-gateway-restart-findings-on-december-30-2026) in isolation. Before production, verify independent custody of the current recovery record and rehearse crash recovery on the selected host. Keep Hub independent. Its compute plan does not govern the isolated desktop gateway. Reconcile provider sessions that were never matched to a verified owner. Keep outages and unconfirmed sign-out distinct from storage replacement.
4. Finish the Security Core review, accessibility, upgrade and recovery checks on the exact release candidate. Keep the staging identity out of the release.

## Release scope and order

| Milestone | Acceptance checkpoint |
| --- | --- |
| 1. Consolidate and audit foundation | One authoritative worker, stable app contracts and lifecycle, Security Core trust boundaries and policy contracts, deterministic durable state and a minimal package. Preserve qualified behavior and eliminate duplicated state. |
| 2. Desktop and window experience | Popup/full-tab continuity, virtual desktops, independent task/focus order, snap/restore, predictable keyboard and pointer behavior, adaptive geometry and layout persistence. |
| 3. Account and login | Themed login and explicit local guest entry, coherent signed-in/locked/signed-out states, deliberate sign-in/out and switching, bounded opt-in remembered browser, fresh verified worker/browser-restart recovery, account-scoped data isolation; only enable real Superior MI authentication after exact provider/client/resource and canonical subject qualification. Local pause is a privacy control, not authentication. |
| 4. Settings and personalization | Unified settings, accessible theme tokens, visual presets, custom colors, background and display preferences, sensible defaults and reset. |
| 5. Application and service lifecycle | Packaged install/disable/uninstall, dependency validation, scoped context and data, disposal and service recovery. No arbitrary executable downloads. |
| 6. Persistence and recovery | Versioned validation and migration, explicit local backup/export and restore, safe reset, bounded storage, corruption and interrupted-write recovery. Scope exports to permitted data; never export tokens or credentials. |
| 7. Developer framework | Stable documented desktop APIs, shared components, app and service templates, declarative manifests, Security Core capability/permission and lifecycle contracts, contract tests and predictable upgrade rules. |
| 8. System utilities and diagnostics | Coherent settings, application catalog, workspace and notice utilities, permission inspection, transparent session and runtime health, actionable errors. |
| 9. Qualification | Exact artifact regression, accessibility, compact/full desktop usability, security, performance, multiple views and profiles, browser restart, upgrade and recovery. Live account tests remain mandatory for real login, including account choice, explicit lock/logout, provider denial/revocation, idle recovery and opt-in vs non-opt-in restart. Complete the Security Core threat matrix and release review. |
| 10. Desktop Engine V1.0 | Versioned reproducible archive, integrity receipt, installation and rollback instructions, release notes and explicit release acceptance. Manual installation is supported; a store listing is not a V1 prerequisite. |

## Checkpoint

The entries below are historical. Use [Phase 1 status](#phase-1-status) for the current plan.

- The 0.6.2 qualified foundation and its exact evidence are preserved in the [historical integration roadmap](INTEGRATION-ROADMAP.md).
- 0.7.0: six virtual desktops (shared installed apps, data and appearance; independent layouts), desktop-scoped commands, named-desktop management and adaptive snap/restore. Exact commit `5e447a979135ed43d6ca6bf37fd2225eaa003f13` passed [Chromium qualification 52043816569](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52043816569).
- 0.8.0 development candidate: milestone 2 implementation now includes deterministic visible-window cycling and tiling, active stacking invariants, keyboard focus restoration and cancellation of gestures across viewport changes. Milestone 3 local entry foundation implements first-run welcome, explicit local entry, return to welcome, persistent privacy pause, cross-view lifecycle and worker gating. 81 local tests passed. Exact candidate `1ee41cc3a15d8a2e33dc3f3253f71eba1e9bf26d` [browser run 52049199446](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52049199446) failed at reopening the command palette during the new window-cycle regression. Existing installs retain their desktop/pause state. No authenticated mode or provider authority enabled.
- 0.9.0: palette correction, unified appearance/display settings and local entry passed exact-commit [Chromium qualification 52050071227](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52050071227), at `1475c949da0582b4e5b1ce2a620ea01a6f44118a`. Milestones 2 and 4 are qualified at that checkpoint; continue final release regression.
- 0.10.0 development candidate: milestone 5 separates installed from enabled applications, validates active dependencies, closes active/parked windows and stops services when disabled while retaining application data and saved layout profiles. Milestone 6 adds versioned bounded local configuration export, strict preview and explicit revision-fenced restore. Backup excludes app data, notices, local session, credentials, grants and installation identity; restore preserves these current local records. 88 local tests passed; exact commit `8bfbfa63a92b54acdd62321915804857c25a9b61` passed [Chromium qualification 52050896670](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52050896670).
- 0.11.0 development candidate: milestone 6 adds explicit damaged-envelope recovery: review defaults or validated configuration backup, preserve one bounded local snapshot before replacement, reject unsupported schemas and stale commands, retain installation identity, and return to welcome. Does not extract app data from damaged storage. Milestone 7 adds the versioned scoped application API, projected operation results, revocable subscriptions, developer contract and templates. 94 local tests passed; exact commit `292a16d113199b7b674563a209f5cef65c3cb89a` passed [Chromium qualification 52053650818](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52053650818).
- 0.12.0 development candidate: milestone 8 adds a System Health tab, read-only manual inspection with redacted local report, observed-save versus readable-state distinction, permission anomalies and service fault counts, plus renderer reply-order protection. 100 local tests passed; exact commit `b509209556367425a9d5733a19916926a2ce2b74` passed [Chromium qualification 52055433236](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52055433236). No telemetry, background polling, extra grants or remote account authority.
- 0.13.0 development candidate: milestone 9 adds keyboard launcher focus restoration, compact error visibility and enlarged-text/short-screen refinements; strict packaging allowlist, CSP/manifest/version validation and double-build byte reproducibility; actual in-place upgrade from pinned qualified 0.12.0 and second-profile isolation CI; and manual installation/upgrade/rollback guidance. 100 Node and 3 Python packaging tests passed locally. Exact commit `f877f60ffbfef09edb2ceaf31c62ce204a1dd610` passed [Chromium qualification 52056424138](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52056424138), including actual in-place upgrade from 0.12.0, independent second profile and deterministic archive. The downloaded archive matched its integrity receipt. Nine CI screenshots reviewed; no blocking visual defect identified in the captured states. The operator subsequently marked all seven requested representative desktop interaction checks complete without reporting a defect; targeted interactive accessibility and final integrated acceptance remain open. See [release qualification](RELEASE-QUALIFICATION.md).
- 0.14.0 development candidate: installs the worker-owned workspace router, immutable principal-derived partition repositories, scope-ticket fencing, explicit locked-account fallback, and renderer invalidation. The personal session candidate is exercised with synthetic verified subjects in integrated router tests; no real provider adapter or permission is shipped. The original local state/recovery keys and unpacked ID remain unchanged. Account configuration backup/recovery is deliberately disabled until a partition-aware contract is qualified. [Account qualification](ACCOUNT-QUALIFICATION.md) records the permanent binding gate.
- At 0.14.0, milestones 1, 2, 4, 5, 6, 7 and 8 have qualified local development checkpoints (7/10); milestone 3 is partially implemented (local entry and offline session foundation, not live sign-in); milestone 9 has passed automated local-desktop qualification and the requested representative operator pass, but targeted final accessibility and account-integrated regression remain open; milestone 10 is pending. This is a milestone count, not an estimate of engineering hours.
- At 0.14.0 the next task was to carry the isolated live A/B checkpoint forward into the permanent desktop identity binding and existing session candidate, then qualify actual sign-in/out, switching and the final assembled release. The remaining account qualification cannot be replaced by synthetic fixtures or local privacy pause. The 0.14.0 candidate is a packaged account-isolation foundation, not a local-only feature expansion or V1 release. The [operator V1 checklist](OPERATOR-V1-CHECKLIST.md) reconciles the reserved staging service/verifier and the completed private credential setup and quota preflight. The unused credential was revoked, the exact staging-only resource was registered without changing older resource entries/default, and two distinct canonical subjects were mapped in the disabled isolated service. The 2026-12-27 renewed staging deployment and operator-reported A/B reciprocal pass are recorded in [account qualification](ACCOUNT-QUALIFICATION.md); the temporary gateway is suspended and disabled. The personal account-session candidate now validates canonical identity and issues private, generation-fenced scopes while remaining outside the packaged desktop. Advance the distinct permanent account resource and worker-owned account partition integration; the live desktop binding and final regression remain open. Do not release-label an unqualified local-only artifact.

- 0.15.0 **account staging candidate**: exact separate desktop OAuth client and callback registered, confidential verifier application created without credentials, shared PKCE/session lifecycle, account controls in the assembled desktop and worker-owned session/router integration. The deliberately closed activation gate prevents provider contact while the separate resource/gateway is pending. The normal 0.14.0 package remains byte-identical. [Binding and remaining qualification](PERSONAL-DESKTOP-BINDING.md). Live account milestone and final release remain open (7/10 qualified).

- 0.15.1 controlled account test preparation: gateway service-owner review branch passed exact CI, separate free staging host reserved/suspended, WorkOS resource and dedicated verifier credential configured, independently qualified two subjects privately mapped. Explicit controlled-test artifact and exact installed-desktop qualification checklist assembled while ordinary local and default closed builds remain isolated. [Live test](PERSONAL-DESKTOP-LIVE-TEST.md). No live account or distribution pass yet; 7/10 local milestones qualified.

- **0.15.1 operator result (2026-12-27): failed/inconclusive installed-runtime qualification.** User observed account verified and workspace locked simultaneously in Chrome and Vivaldi, apparently transient account UI and uncertain selected subject. No observed distinct-account switch or isolation pass; earlier isolated fixture pass remains historical evidence only. The prior bounded staging window expired; dedicated gateway suspended and activation disabled with no deployment. No production or provider client change.
- **0.16.1 controlled correction candidate / 0.14.1 local package:** worker status requires actual attached scope; locked view reconciles confirmed attachment; explicit signed-out and locked markers separate credential cleanup from access; verified browser-session recovery; opt-in seven-day noncredential preference and same-principal silent OAuth restoration candidate; same-account SSO is reported explicitly. Security Core workspace policy and failure/negative tests added. Full persistent login, provider account selection, actual browser restart, remote denial/revocation and release are not qualified by synthetic results. Milestone 3 remains open, and modified components must pass fresh integrated checks. Local evidence: 130 Node and 3 Python packaging checks passed; both candidates built deterministically. The local Chromium executable was unavailable; exact-commit [CI 52128054470](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52128054470) subsequently passed automated packaged Chromium and upgrade regression at source ad857a57b3293075f9670424b667454431193571. Downloaded controlled artifact 17982893278 verified against its receipt and the local deterministic inner hash ad9448faf1a245f6707de18449b7c86d7bdb0136bf5240acc0da76c4a29e5a4e. This is offline packaged qualification, not a live account result. See [Security Core](SECURITY-CORE.md).

- **0.16.1 operator result (2026-12-27):** user reported successful sign-in, popup/full/reload continuity, lock and verified unlock, remembered vs nonremembered restart, switching/isolation, local sign-out and subsequent restart in Chrome and Vivaldi; confirmed sign-out unavailable when signed out. Exception: subsequent explicit sign-in after sign-out did not offer account choice. This remains a live account-selection defect, not a failed logout or evidence of cross-account leakage. Dedicated staging gateway suspended and activation saved disabled, no deployment or production changes. The operator also found Connections incorrectly reported disconnected.
- **0.14.2 local / 0.16.3 controlled candidate:** retire the nonfunctional Connections app/capability and fabricated status fields, retain stable installation metadata, support canonical legacy configuration backup migration and consolidate status in account controls/System Health. Account-mode System and command palette no longer advertise local-only session actions or unavailable backup; account privacy-pause dispatch denied except historical resume. Health compares actual grants with the packaged manifest. Explicit provider sign-in requests account selection without changing silent recovery; provider support is not established. 134 Node and 3 Python package tests pass; deterministic builds verified. Local Chromium could not start (launcher exists but binary missing); exact branch CI and live picker, denial/revocation, and final release qualification remain open. Milestones 3, 9 and 10 remain unqualified.

- **Exact candidate CI:** Exact source `6305cb1cb6d10224811ac563f87531c3def76158` passed [CI 52134225240](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52134225240), including actual packaged Chromium and the pinned 0.12.0 in-place upgrade, 134 Node and 3 Python checks. [Controlled 0.16.3 artifact](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52134225240/artifacts/17986181116) downloaded and verified: outer digest `d3ee6b821faa0dc8b50ec2601f45d2fe9477434d0bf9dbf50bc1107c9fcd581d`, inner digest `c5ef42fef6abfa56eef314f1e9f3a80ea52b5746287b477e5f14540bffca5bcd` matches the local deterministic build and receipt. The retired app is absent. The gateway is still suspended and disabled; live account-choice retest, provider denial/revocation and final release acceptance are pending.

- **0.16.3 operator result (2026-12-27): failed live account-choice and persistence qualification.** Explicit switch returned the same account; no reciprocal switch could be established. Sign Out unavailable while signed out: pass. Chrome required another provider account choice after closing the browser; Vivaldi remembered login: inconsistent, not a cross-browser persistence pass. Settings did not appear to carry over, but because switching failed, this does not establish A/B/A isolation. Dedicated staging gateway suspended, activation disabled without deploy. No production service, existing provider application or consent changed.
- **0.14.3 local / 0.16.5 internal controlled regression candidate:** reject a same-subject explicit switch before constructing an account repository, reject mismatched restoration with a distinct outcome, and offer deliberate clearing of a retained session or remembered preference without access to a locked workspace. No fake picker or persistent Connect credential. First-party AuthKit staging application reserved with exact callback and bounded session policy; see [desktop identity remediation](DESKTOP-IDENTITY-REMEDIATION.md). This is NOT a request to run another live test. Replace the Connect-based SSO restoration path with a qualified independent first-party session boundary before reopening testing. 135 Node unit and 3 Python packaging checks passed; local and two separate staging packages built reproducibly. Exact browser CI and first-party provider/session implementation are pending. Milestones 3, 9 and 10 remain open; the 7/10 earlier local checkpoint count is unchanged.


- **First-party identity implementation checkpoint (2026-12-27):** 0.16.5 exact
  [Chromium CI 52137265372](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52137265372)
  passed; do not repeat the old Connect live test. The isolated Platform
  service commit `6905717640a89fe319ca089dcfae9948c98d78de` passed
  [service CI 52138840188](https://github.com/Superior-MI-Labs/Superior-MI-Platform/actions/runs/52138840188).
  The desktop's first-party client, key store and session port are isolated
  qualification sources, not packaged runtime code. 142 local Node tests
  passed. No new live authentication candidate, deployment or release.
  Follow-up broker commit `dd5f14d4277eb2b5cea462ac095cd88db876bab6` passed
  [service CI 52139469719](https://github.com/Superior-MI-Labs/Superior-MI-Platform/actions/runs/52139469719)
  with same-profile grant replacement. The initial extension client passed
  [desktop CI 52139292926](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52139292926);
  local paired smoke and the real-router A/B/A unit test passed. Next: real
  worker/controller integration, exact paired browser qualification, durable
  storage and live account tests. Milestones 3, 9 and 10 remain open; 7/10 standing local
  checkpoints are unchanged.

- **0.17.0 first-party integrated staging candidate:** the actual desktop
  worker now uses the reviewed HTTPS identity client, profile key store,
  first-party session/controller and the existing workspace router. No
  duplicate account engine, Connect credential, or provider UI token ships
  in this artifact. An explicit lock, bounded remembered renewal, sign-out
  pending/retry and account-specific settings isolation are integrated. 149
  Node and 3 Python tests passed; local desktop archive unchanged. Exact
  browser qualification and closed-service deployment verification must
  precede the coordinated live test. No live release acceptance, no live
  deployment in this checkpoint. Milestones 3, 9 and 10 remain open.


- **0.17.0 exact candidate / staged gateway preflight (2026-12-27):** desktop
  `4106b4b20cd547e42663a6566b6e99eb6db687ab` passed
  [CI 52141846337](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52141846337),
  including actual Chromium lifecycle, pinned local upgrade, 149 Node and 3
  Python checks. Downloaded [controlled test artifact](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52141846337/artifacts/17988213352)
  outer SHA-256 `45ff8bf8f7398a05f5013ddd21acf6427f7d104a18a268c103e8d092106f180d`;
  inner SHA-256 `8445d838b7709e97b6d4298b1a4fe163d79321e6d78176de94f9511ee634d1e6`
  matches the deterministic build. Exact Platform `dd5f14d4277eb2b5cea462ac095cd88db876bab6`
  deployed on the reserved free-tier staging service: closed deploy
  `dep-dcokak59fdbs7391ll30` verified health and closed metadata; bounded
  startup preflight `dep-dcokck3tqb8s7383vbog` verified exact live metadata
  and application-scoped, expiring staging credential configuration. No real
  provider authentication, provider revocation, or user session was attempted.
  Service suspended immediately and both activation flags saved disabled.
  Operator may install the verified ZIP in Chrome and Vivaldi; explicitly
  reopen a bounded window only after both are ready. AuthKit exchange and
  account choice, live A/B/A isolation, remembered/nonremembered restart,
  and actual provider revocation remain unqualified. Settings are local per
  account/browser; old Connect partitions are not migrated. No production
  changes, no new paid resources. Milestones 3, 9, 10 remain open (7/10).

## Post-V1 direction (separate development phases)

These are deferred integration topics within the [ecosystem roadmap](#ecosystem-roadmap). Their numbering is local to this list. Phase 1 does not depend on starting these projects.

1. Extend Security Core policy/threat model for privileged integrations.
2. Connection Center, verified installation/device enrollment and connection grants.
3. AI capability authorization firewall, activity auditing and explicit consent.
4. Migrate Shield as a self-contained browser protection application.
5. Advanced account security, passkeys/MFA and revocation UI.
6. Migrate individually authorized browser capabilities.
7. Optional DCI/native integration and device posture.
8. Extensible permission-aware application catalog and distribution.
9. Separate experimental advanced threat research; no unqualified coverage claims.

Each phase requires a scoped review, security regression and actual enforcement
at the appropriate boundary. The historical integration priorities remain
reference input, not a dependency on legacy code.

## Boundary and execution policy

No Shield, DCI, AI connector, browser capability migration, remote device enrollment or delegated authority in this release. Identity work may reuse the independent Superior MI account service through a documented interface; do not share UI, source trees or build dependencies with Superior-MI-Web. No changes to frozen main, the plugin or existing production service are implied. Local desktop development must not be held hostage by the deferred integration program.

Batch cohesive changes; run fast local tests/build once per batch and retain normal isolated browser CI. Record deferred or unavailable checks honestly. A development artifact is not a qualified production release. Never skip the acceptance gate for live identity, new permission authority, migration or release. [Account qualification](ACCOUNT-QUALIFICATION.md) retains the exact live identity safeguards; [Connections](CONNECTIONS.md) and [enrollment handoff](ENROLLMENT-HANDOFF.md) are deferred integration references, not the current framework direction. The historical eight priorities remain in the deferred roadmap for future planning.

Do not promote the frozen legacy channel or enable unqualified authority. User approval of the core roadmap does not imply approval of unrelated changes.

## Account qualification history

Use [Phase 1 status](#phase-1-status) for current work. The historical results below explain why the account flow changed.

- **0.18.0 controlled correction candidate:** audit 0.17.0's inconsistent Vivaldi post-logout account selection. Replace specialized OAuth window with ordinary tab, explicit requested-email binding, credential-free return, verified account label, cancellation/timeout, and separate v2 continuation storage preserving canonical account data. The account chooser itself remains provider controlled. Exact Platform CI passed; local extension 150 Node + 3 packaging tests passed. See [account qualification](ACCOUNT-QUALIFICATION.md#0180--account-selection-and-browser-transport-audit-2026-12-27). Milestones 3, 9 and 10 remain open (7/10 qualified local checkpoints). No production deployment.

- **0.18.0 exact software qualification:** [CI 52147316916](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52147316916) passed at `66f3dcadefaec701a130a75c835719faecfe9ffb`; controlled archive verified against the CI receipt and local reproducible build. The normal local archive remains unchanged. Staging stays disabled pending the consolidated live account-choice, restart and sign-out test. See [account qualification](ACCOUNT-QUALIFICATION.md#0180--account-selection-and-browser-transport-audit-2026-12-27).

- **0.19.0 provider-based correction:** failed live 0.18 sign-in in both browsers
  supersedes the manual email-intent UX. WorkOS establishes identity; an explicit
  verified account preview precedes workspace attachment and renewal authority.
  The gateway is disabled until paired qualification. Platform exact CI passed;
  extension exact browser CI and real-provider two-browser testing pending.
  Remaining milestones 3, 9 and 10 stay open (7/10 local checkpoints qualified).
  See [account qualification](ACCOUNT-QUALIFICATION.md#0190--provider-based-sign-in-and-explicit-verified-account-preview-2026-12-27).

- **0.19.0 exact software qualification:** [CI 52153115200](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52153115200) passed; controlled package checked against the exact gateway/desktop commits and reproducible local archive. Live account selection, switching and persistence remain open; staging is suspended until the next scheduled test.

- **0.20.0 lifecycle correction:** 0.19.0 initially passed operator checks in
  both browsers but later switching locked the account workspace. Do not
  qualify overall live identity on that report. Replace split confirmation/
  attachment with one worker-owned sign-in/accept/hydrate/ready transaction,
  close the owned successful provider-return tab, keep exact subject isolation
  and show honest same-account/failure state. Local tests and gateway CI
  passed; packaged Chromium and live retest remain distinct gates. Milestones
  3, 9 and 10 remain open (7/10 qualified local checkpoints).

- **0.20.0 exact software qualification:** [CI 52160532511](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52160532511) passed, controlled package verified against its paired commits and independent build. Repeated A/B/A and same-account selection exercised in actual Chromium with synthetic provider transport. Live regression test required; staging suspended.
- **0.21.0 desktop entry consolidation:** single first-party sign-in screen
  for entry, lock, denied verification and sign-out; explicit guest access is
  one fenced worker operation. No separate account workspace UI or duplicate
  local welcome/pause view. Existing account isolation and staging gateway
  retained. Local automated tests pass; exact Chromium CI and live
  Chrome/Vivaldi provider regression remain required. Milestones 3, 9 and 10
  remain open (7/10 earlier checkpoints).
- **0.21.0 exact software qualification:** [CI 52167511654](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52167511654) passed 155 unit tests, packaging, real Chromium lifecycle and pinned upgrade. Exact staged archive verified. Live two-browser account qualification remains open; staging suspended. No release milestone closure yet.

- **0.22.0 account action consistency:** the 0.21.0 live window expired
  without a submitted result; activation flags disabled and staging
  suspended. Worker-owned, revision-bound account commands reject stale
  actions across account switches, worker restarts and login transactions,
  without automatically replaying them. No gateway or permission changes.
  Milestones 3, 9 and 10 remain open (7/10).

- **0.22.0 exact software qualification:** [CI 52217408953](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52217408953)
  passed all packaged browser and pinned upgrade tests; exact artifact
  verified against independent build and paired gateway. No change to
  live-provider gate or V1 milestone closure. Staging remains suspended.

- **GPU side-channel security requirement:** [GPUScope decision and qualification](GPU-SIDE-CHANNELS.md) records the explicit residual hardware risk and requires evidence before privileged integrations or any protection claim. Test the browser-enforced control in a disposable profile only; no desktop permissions, independent website changes or legacy code. Framework/account release gates remain unchanged.

- **0.22.0 real-provider switch FAIL (2026-12-29 ET):** WorkOS issued a new session after the prior session was revoked; the gateway rejected the new verification. Staging allowlist mismatch is suspected, not proven. Isolated staging disabled/suspended, with no production changes. Prioritize deterministic rejection diagnosis and a recoverable, two-phase account-switch contract over further UI changes. Reconcile both enrolled identities before the next browser trial; require rejection/cancellation recovery, distinct subject isolation, restart and explicit logout. Do not count as a V1 pass; milestones 3, 9 and 10 remain open (7/10 earlier local checkpoints).

- **0.23.0 controlled staging candidate.** The locked account is retained during provider selection. V4 replaces its grant only after the verified candidate is accepted. Cancellation and denial leave an explicit recovery path, and unlocking requires fresh same-subject verification. The two-person enrollment policy, short test window and browser permissions are unchanged. See the [current operator checks](PERSONAL-DESKTOP-LIVE-TEST.md). Release remains blocked pending browser and live-provider qualification, durable storage and lost-ledger recovery.

- **0.23.0 and 0.24.0 retired.** V4 refused sessions that were already in the ledger. V5 allowed a verified continuation, but live unlock still returned a different identity and left the desktop locked.
- **0.25.0 retired.** Recovery worked, but choosing the current account during a switch still led to a second account selection. An alternate choice during unlock was rejected. These results prompted the interaction redesign.
- **0.26.0 controlled trial, December 30, 2026.** The popup starts the same worker-owned transaction as the full desktop. Choosing the current account can finish in one interaction. Choosing another account during unlock requires an explicit decision before either workspace opens. The operator confirmed popup login and no lockout on unchanged selection in both browsers. Remaining live checks are tracked in the [operator plan](PERSONAL-DESKTOP-LIVE-TEST.md).
