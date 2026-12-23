# Release roadmap

The next presentation milestone follows the [independent extension desktop boundary](DESKTOP.md). Remove the retired hosted desktop experiment first; then redesign the packaged UI without changing existing service, permission or release owners. These release series remain capability history/planning, not permission or product-release commitments.

## Current framework focus

The approved mission is a standalone extension desktop and user-controlled interoperability system. The plugin projects reviewed AI-facing capabilities, Platform/WorkOS own verified identity and gateway transport, the extension owns local browser grants, and the optional native companion owns its local OS permissions. The website is independently maintained. No email-based identity join, shared UI runtime or login-as-permission. Existing owner contracts and release gates remain binding.

Sequence: (1) versioned, independently verified packages and browser-native update feasibility, (2) audit existing account/client linking and revocation evidence, (3) qualified installation enrollment and explicit pairing, (4) authenticated, bounded transport, (5) connection/permission/activity desktop views, (6) reviewed browser interoperability, (7) separately reviewed native DCI capabilities, (8) adversarial qualification, (9) finish native app migration and retire redundant presentation. Echo-only is the first remote proof; individual additional capabilities require appropriate authorization. Simple account/app/AI onboarding is a later projection of the same contracts, not a new identity system or a general executor.

This is a dependency-ordered plan, not a calendar or a promise of feature completeness. Qualification is proportional to change risk: routine reversible updates may merge directly and use the main publication gate; authentication, permission, routing and substantial UI changes require focused negative tests and packaged browser regression. Independent modules can advance in parallel; no automatic privilege expansion.

| Release series | Goal | Exit criteria |
|---|---|---|
| 0.1–0.4.0 | Core foundation | Toolbar, updates, registry/SDK, explicit links, local gateway fixture, Ollama and handoff, Shield and read-only page inspector qualified |
| 0.4.x | Unified browser workspace | Compact toolbar dashboard, full options workspace, searchable command center, live capability explorer, metadata-only diagnostics, clear account and connection state |
| 0.5.x | External AI connectivity | Agreed IdP and deployment, device enrollment and pairing, authenticated outbound channel, revoked/expired/cross-account denial, actual controlled ChatGPT echo after required owner gates; later capability reviews remain separate |
| 0.6.x | Local computer integration | Optional native messaging companion, explicit project roots, bounded read operations, reviewed fixed commands, visible approvals and revocation; no unrestricted shell |
| 0.7.x | Privacy and protection | Licensed filter-list pipeline, site exceptions, accurate privacy diagnostics, evaluate cosmetic filtering separately |
| 0.8.x | Intelligent workspaces | Saved environments, application relationships, reusable workflows with explicit typed operations and permissions |
| 0.9.x | Release readiness | Chrome/Vivaldi manual qualification, installation and update usability, performance, threat model and security review, distribution |
| 1.0 | Stable public release | Documented stable contracts, supported integrations and verified distribution; no claim of provider approval without evidence |

## Historical development baseline: v0.4.30

The manifest remains the version authority. The 0.4.30 candidate applies the Northwoods extension palette and adds fictional Spirits individual/family prompt preparation, explicit per-profile continuation notes, bounded draft insertion and recap preparation. It is a presentation-only slice; approved provider calls, account sync and independent release gates remain separate. The 0.4.29 candidate refines the composer into a growing input and accessible animated settings tray; adds explicit browser-local saved instruction history and user-triggered local device speech playback. It adds no permission, remote voice service, capture, automatic sharing or transport. The 0.4.28 development candidate adds a draft-first existing AI workspace: a tab can be pinned using the browser, and a draft may be typed, manually copied, or cleared before model selection. Existing model send gates stay intact; no new permissions, capture, automatic sharing or transport are introduced. The 0.4.27 presentation update establishes a shared visual palette, a compact account-first toolbar, responsive settings navigation, an account-first sign-in page with separate permissions and diagnostic information, the Hub base palette and focus treatment, and reduced-motion interaction states. It changes no permissions, worker behavior, session lifetime, remote access, or routing. The 0.4.26 presentation update differentiates pending, offline, unavailable and connected local registry states, provides a user-initiated status refresh, labels previous lab results after a disconnect, and exposes the existing staging expiry in the account workspace. It neither prolongs sessions nor reconnects automatically. Publication remains separate from a merged version. Current development builds include the local account session lifecycle, explicit local installation identity preparation and trusted-worker boundary hardening. The existing local-only communication and diagnostic features remain independently useful. No live browser enrollment, pairing, remote transport or remote browser access is established by this baseline. Actual installed Vivaldi account acceptance remains separate from CI.

Follow the [organization release program](https://github.com/Superior-MI-Labs/.github/blob/main/docs/architecture/PLATFORM-RELEASE-PROGRAM.md) for the flagship integration gates. P3a/R4 owner and recovery decisions remain required before live integration; the first connectivity milestone remains controlled and echo-only after the gates pass. Existing Nexus/Atlas public projections are independent; deferred prototypes are not flagship release prerequisites. Do not interpret local fixtures, CI, or sign-in as a remote grant.

## Earlier 0.4.x increments
0.4.1: command center, capability inspector, metadata-only diagnostics, shared echo action and selection range safety.
0.4.2: searchable Connection Atlas, live metadata-only request monitoring and local cancellation, dedicated companion session tab.
0.4.3: registry-derived eligible links, directional capability preview, duplicate-link prevention and deadline hardening.
0.4.4: directed connection graph, zoom/fit, selected endpoint relationships, keyboard focus preservation and expiry reconciliation. Future typed document exchange coordinated with Atlas Worlds in issue #22; no capability expansion until reviewed. Remote gateway stays echo-only and network admission remains blocked on joint identity/deployment decisions.

## Historical implementation record
0.1: local workspace, module catalog, graph, internal echo relay, install/update distribution.
0.1.1: compact toolbar popup, full workspace navigation, remove side panel.
0.1.2: toolbar-first interaction, shared UI and optional full workspace expansion.
0.1.3: direct update download, automatic metadata checks and toolbar badge.
0.2.0: bounded two-page lab transport, instance approval, capability discovery, bidirectional requests, cancellation, timeout and disconnect handling.
0.2.1: negotiated capability lists, per-instance operation grants, structured result validation and live route projection.
0.2.2: registered extension adapters, browser identity checks, lab/adapter isolation, shared SDK publication.
0.2.3: explicit adapter links, pending approval expiration, Nexus launcher shortcut, downloadable SDK examples, Chromium qualification pipeline.
0.2.4: opt-in Shield domain blocking, starter/custom lists, site exceptions, live browser network test.
0.2.x: validate real Chromium behavior; independently authenticated application SDK, scoped grants, general endpoint registration and reconnect policy before production integrations.
0.3.0: Ollama provider, user-operated toolbar chat, model discovery, session context, cancellation and loopback permission.
0.3.1: fix toolbar scrolling and qualify compact viewport reachability.
0.3.2: Ollama streaming, bounded request lifecycle and cancellation regression tests.
0.3.3: explicitly linked extension-adapter-to-Ollama routing, isolated prompts and provider lifecycle qualification.
0.3.4: human-reviewed existing-chat handoff, shared provider registry and chat-service catalog.
0.3.x: supported consumer AI integrations (MCP where available), independent web application authentication, Nexus integration and hosted-provider gateway. Ollama remains optional.
0.4: expand Shield with properly licensed filter lists, richer controls and optional privacy inspection; assess cosmetic filtering separately.
0.5: browser tools with opt-in per-site grants and visible activity.
Later: optional native messaging companion and structured local project tools; developer command palette, workspace snapshots, workflow composition, MCP adapter.

Each milestone must validate security boundaries, compatibility and user experience. No automatic expansion of privileges.

0.3.5: request-only companion pilot and SDK request lifecycle. Remote gateway handshake and authentication require joint qualification.

0.3.6: standalone local gateway diagnostic and real-browser pending cancellation, revocation and worker-termination qualification. Network transport still pending joint contract.

0.3.6 also includes transport-neutral gateway wire-session reference and pinned cross-repository contract qualification; no network admission or authentication yet.

0.3.7: gateway frame and teardown hardening; advance the pinned gateway reference to the lease-expiry fix. Production identity and pairing require provider/deployment selection.

0.4.0: toolbar-first read-only Browser Tools foundation, active page details and explicit selected text. Future reviewed capabilities require independent scope and local consent; no remote access yet.


0.4.5: parallel Local Bridge diagnostic pilot, user-installed Linux host and optional permission, bounded native echo. This is the transport foundation for 0.6.x, not scoped filesystem or remote computer control. OAuth remains owned by the plugin project.

0.4.6: explicit local project/file grants and bounded read-only text, independent of OAuth. Next: qualify installation on user hardware, review native scope lifecycle and only then consider individually approved remote capabilities.

0.4.7: companion OAuth preflight, stable development redirect, optional identity permission and tested single-use PKCE transaction. Hosted ChatGPT OAuth works; independent companion pairing and authenticated WSS remain next gates.

0.4.8: qualify actual native identity redirect across extraction paths and tighten offline PKCE boundary. Next: reviewed public-client configuration, real interactive login and independent device proof, authenticated channel admission.

0.4.9: merge independent Shield bulk domain controls with v0.4.8 companion identity baseline; preserve local-only Shield authorization and reserve companion release changes for the agreed OAuth contract. Parallel tracks tracked in issue #29.

0.4.10: integrated main-extension gateway local qualification, no additional user-installed browser extension. Coordinate approved main ID/redirect and device proof before live OAuth. Organization architecture ADR 001 defines independent cloud plugin path.

0.4.11: main extension callback verification, canonical PKCE module, and self-contained built-in local gateway diagnostic. User installation ID preserved. Remote OAuth configuration and independent device proof remain gated.

0.4.12: integrated client cross-repository protocol qualification against current pinned plugin reference; no silent target fallback, stale connection-instance denial and duplicate internal session/sender regression. Await reviewed WorkOS client and independent device proof before remote transport.

0.4.13: first local Workspaces slice, saved application launch sets using existing catalog IDs. Account/device pairing remains separate; no cloud persistence or app data sync until qualified. Subsequent resource references will use application-owned IDs and revisions under organization ADR 001.

0.4.17: toolbar/dashboard and full options separation; shared non-authoritative last account-check status; installed version and browser-managed callback compatibility diagnostics. Actual Vivaldi login and persistent account session remain open. Scope next work to live login evidence, account session lifecycle, device proof and explicit local grants before remote execution.


## Qualification targets: usability and ecosystem cohesion

The 0–10 assessment is an evidence rubric, not a release claim. A score of 8 or higher in each category requires the following independent evidence, not just passing isolated unit tests. Use the organization release program and #52 for identity and integration ownership; the extension does not add another control plane.

| Category | Target 8/10 acceptance evidence |
|---|---|
| Architectural cohesion | Versioned public/independent fixture evidence agrees; ownership, shared state projection and local versus hosted boundaries are unambiguous; no duplicated grant or account system; release is traceable. |
| Identity synchronization | The same authorized account is recognized through supported Hub/extension flows, session lifetime and recovery are predictable, independent sign-out/revocation and profile separation are qualified, and a real browser lifecycle test passes. The staging credential is not made persistent by UI work. |
| Live interoperability | Independently verify the hosted public diagnostic, locally approved relay and handoff, and the program's controlled, non-sensitive owner-reviewed echo milestone. Distinguish success from unavailable, disconnected and not-enabled states. A fixture is not a live connection. |
| Accessible assistance | Demonstrate keyboard-only navigation, readable feedback, explicit local selection review and copy, and supported user-operated voice/reading in an actual browser; test error and clear/revoke states with representative users or accessibility tools. No remote mouse, terminal or screen control is implied. |

v0.4.31 candidate: contextual provider selection, shared finite account status projection, readable metadata-only readiness diagnostics and explicit local selected-text copy. No account lifetime, credential, grant, native execution, bridge protocol or provider transport change. The copy action does not read the clipboard or send text to a remote service. Hosted diagnostic availability is only verifiable in the AI conversation.


## Flagship product focus (v0.4.32 candidate)

- Keep the Hub Account Center as account and integration guidance; reject a duplicate browser-settings desktop/HUD or a second permission controller. Browser-local settings remain in the installed extension. The Hub must not imply it observes a live extension or plugin session.
- Make the extension a task-oriented workspace. Compose and ordinary page tools are daily actions; Shield and per-browser account status are visible. Connection Atlas, command/capability inspection, optional native diagnostics and activity remain available in the advanced workspace, not prerequisites for composing a draft.
- Remove the duplicated project launcher from the toolbar. Preserve the single catalog and saved workspace references; place independent R&D project links in a collapsed workspace disclosure. Do not silently delete existing preference/workspace data.
- Retain approved local chat handoff and fictional scene preferences as intentional user actions. Do not simulate public plugin availability, a persistent account, automatic private-chat transfer, voice capture, remote screen or PC control, or live device connectivity.
- Defer broad feature expansion while stable account lifecycle, actual supported interoperability, accessibility/usability evidence and managed distribution remain unqualified. Product scope reduction is not a substitute for passing the existing independent release gates.

The release landing page prioritizes these user tasks and accurately labels development preview, manual update, separate staging account and plugin status. Developer qualification details are secondary.

This is a presentation and product-scope refinement. No runtime authorization, account policy, permission, adapter, native host or bridge protocol changes.

## v0.4.33 — account lifecycle status correctness

All installed account surfaces now observe the same read-only worker projection, reconcile a known expiry locally even if a worker alarm/message is delayed, and re-read on focus or visible resume. Status failure is displayed as unavailable rather than retaining a previously signed-in display. The status observer does not sign in, refresh, fetch network credentials, keep the worker alive on a polling interval, expand permissions, or change the issuer's expiry policy. Sign-in, verification, replacement, revocation and storage remain owned by the existing worker. A short synthetic credential fixture and deterministic deadline/resume tests qualify status behavior across the account page, popup and AI workspace; actual WorkOS/Hub persistent identity remains a separate requirement.

### 0.4.34 — intentional local input preparation
Active-page context copy, reviewed text-file import, bounded PNG preview and explicit clipboard transfer, and optional on-device single-phrase dictation. No new manifest permissions, remote command or capture path, account lifetime change, or background collection. Installed-browser checks and protected publication remain separate from source and fixture qualification.

### 0.4.35 — final guided setup refinement
Provider-aware draft-first delivery, immediate explicit clipboard action, clearer reviewed-handoff status, a copyable hosted diagnostic request, and navigation to the existing local diagnostics. Native test feedback reflects the last explicit check, not inferred host availability. No new permissions, automatic grants, remote device control, or account/session-policy changes. Installed-browser qualification and protected publication remain required.
