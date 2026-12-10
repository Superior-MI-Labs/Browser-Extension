# Architecture decision 001

- The Chrome Manifest V3 extension is the user control surface. Its service worker owns persistent local state.
- Bridge Core owns message validation, routing, capability discovery and bounded activity metadata. Applications own their own data. Nexus and Atlas are independent endpoints, not extension modules.
- Module families are bundled and configurable. Adapters connect particular providers. Catalog links do not establish connections.
- Graph is a projection of actual registry state, not a competing source of truth. The initial local echo endpoint is deliberately isolated and not an AI provider.
- The extension and Pages demo share the same workspace UI and core contracts, with separate storage transports. The demo has no extension privileges.
- Future native companion, external app SDK, browser interaction and AI integrations require explicit grants, authentication, separate execution boundaries and dedicated security tests.
- No arbitrary remote code, shell execution, webpage access or credential extraction.

## Initial protocol
Internal version 1 request: {version:1,id,target,capability,input}. The only callable operation is local.echo with bounded text input. A structured result includes the request ID, target, capability and output. External messaging in v0.2 is limited to the two qualification pages described below. Module toggles are local preferences; planned modules cannot be enabled. Future transports must enforce endpoint identity and authorization independently of caller-supplied data.

## Distribution
Manifest is the authoritative version. CI generates a ZIP, SHA-256, and release metadata from it. Public Pages preview is static; no credentials or private data. Development installs are manual; a later Web Store release uses Chrome-managed updates.

## UI surfaces
The toolbar popup is a compact user-facing dashboard: account diagnostic status, Shield quick control, connection summary, app shortcuts, updates, and explicitly invoked active-tab inspection. The options page is the full workspace for configuration, modules, connection graph, permissions, AI providers, local and developer tools. Thin separate presentation controllers use the same worker-owned services and catalog; no duplicated permission, routing, protection or account authority. The integrated account/AI connection uses a normal extension tab so browser popup dismissal cannot destroy its flow. Active-tab inspection stays on the toolbar because it is bound to the user's page gesture. The public Pages demo remains isolated. Side panels remain out of scope.

## Update manager
A worker-owned update service serializes checks and stores release metadata separately from workspace state. The browser alarms API schedules periodic checks after user-granted release-site access. Popup and full workspace consume the same status, and the badge projects update availability. Fixed metadata and package URLs; no remote executable code.

## External lab transport (v0.2.0)
Chrome runtime ports connect two fixed HTTPS demo endpoints. The worker derives identity from the browser-reported exact top-level URL, not a claimed endpoint ID. Each ephemeral connection requires toolbar approval and is bound to its own instance. Only echo and uppercase text capabilities are advertised; approved peers can call each other. Requests are correlated, bounded to 1000 characters, eight concurrent calls and 30 calls/minute per endpoint; timeouts, cancellation and disconnects fail closed. No payloads are persisted. Registry events are volatile. Worker suspension drops approvals and requires manual reconnection. There is no artificial keepalive. Shared-origin GitHub Pages paths are not independent security principals: do not send private data or expand privileges on this lab transport. Production integration needs independently authenticated application identity and scoped grants. SDK lives under website/bridge-lab/sdk.js.

## Capability contracts (v0.2.1)
Protocol v1 remains additive. Each lab endpoint may declare a subset of its bundled capability allowlist while pending. The user approves a selected subset, scoped to the ephemeral connection instance; declarations cannot change after approval. Descriptors expose operation IDs, names, bounded input/output schemas, while the relay validates and canonicalizes actual payloads against bundled validators. Legacy clients retain their original text operation. New text.stats returns a structured characters/words object. The graph projects active request paths and granted endpoint state; no request payload is included in graph or activity metadata. This is still a lab-only catalog, not arbitrary trusted endpoint registration.

## Registered adapters (v0.2.2)
The registry now consumes a catalog of endpoint descriptors rather than assuming only two endpoints. Trusted UI can store up to 12 explicit extension-ID registrations. The browser-reported sender ID and matching extension-origin URL identify an adapter; registration alone does not grant capabilities. Fresh declarations and approval are required on every connection. Separate lab and adapter trust groups enforce discovery and routing isolation. A registration is not a publisher signature or authorization to perform privileged actions. The manifest permits external extension connection attempts, but the worker rejects unknown IDs; no new web origins or host permissions are granted. SDK has a public canonical entry point, bundled by consumers. See SDK.md.

## Connection edges (v0.2.3)
Adapter links are ephemeral registry edges created by the trusted UI using both current connection IDs. Discovery and dispatch share the same authorization predicate. Removing a link cancels matching pending routes. Disconnect removes its edges. Lab pages retain their isolated test routing. The graph projects approved links separately from relay connections. Pending approval expires after 60 seconds, and a declaration can occur once per connection.

## Superior MI Shield (v0.2.4)
Shield is an independently managed module, off by default. Local settings are canonical; one owned dynamic DNR rule (ID 10000) projects selected domains and initiating-site exceptions. A serialized worker controller updates the browser rule atomically and persists configuration, rolling back on storage failure; startup reconciles the saved configuration. Status reads actual browser rules rather than inventing blocked counts. No webRequest, content scripts, broad read permissions, telemetry or external bridge access. The starter list is deliberately small; full filter subscriptions and cosmetic rules are future work.

## AI provider foundation (v0.3.0)
AI Chat Bridge has a narrow provider contract (models, generate) with a fixed loopback Ollama adapter. The internal worker owns generation lifecycle and session-only chat state; UI projects that state, with cancel/clear/disconnect. Each generation is bounded, stale results are discarded, and interrupted requests are never replayed. Optional host permission is explicitly granted; the public demo is inert. Provider invocation is deliberately not exposed to the external registry yet, pending application-specific authorization, quotas and data provenance. No credentials, tool calls or remote executable code.

## Toolbar scroll ownership (v0.3.1)
The popup uses the document as its sole vertical scrollport. Browser-imposed viewport sizing must not clip a fixed-height inner grid. Navigation sticks to the top while the content and footer scroll naturally. View navigation resets the document to the top. Qualification includes actual wheel input in short and narrow popup-sized viewports; native Vivaldi toolbar behavior requires manual verification.

## Streaming provider lifecycle (v0.3.2)
Ollama chat uses NDJSON streaming, bounded UTF-8 decoding, explicit terminal records, and canonical assistant text only. Progress is written to session storage at most four times per second per job; the same session state drives popup and full workspace. A 25-second inactivity deadline and 120-second absolute limit protect resource use; cancellation, revocation and stale job checks prevent late results entering history. Partial output is transient and discarded on interruption. Browser worker shutdown can still interrupt requests; no artificial keepalive or automatic replay.

## AI endpoint (v0.3.3)
Ollama is a worker-owned provider peer in the existing registry, not a second routing system. A user exposes the current model and links an approved registered adapter to it. Discovery and dispatch share directional authorization: provider cannot originate calls, lab remains isolated. The provider reuses Ollama generation and shares a one-job gate with the human chat. No external prompt or reply enters the human transcript or activity storage. Provider binding and links are ephemeral; model changes, revoked loopback access, disconnect or worker shutdown revoke access. No automatic replay. Provider failures expose status only.

## Human-reviewed conversation endpoint (v0.3.4)
The manual handoff and Ollama share provider peer registration and the ai.generate contract. A fixed service catalog validates an optional user-entered conversation URL, which remains in worker memory and is visible only to internal UI. No external tab or page permissions. One pending human-reviewed request, correlated reply, decline, cancellation and five-minute deadline subject to worker suspension. Provider discovery advertises mode so clients can distinguish human handoff from inference.

## Request-only client role
Reuse the registered companion adapter boundary for future authenticated outbound gateways. The locally selected client role has no exported operations and an echo-only directional link policy, explicit approval, short lease and bounded replay protection. SDK promises correlate existing v1 replies; no second router or grants. Remote authentication and installation binding remain separate gateway responsibilities.

## Browser Tools foundation (v0.4.0)
The internal popup-only worker route invokes one bundled isolated-world top-frame read function. Chrome activeTab permission supplies temporary access on invocation; no new host origins. Query active tab before and after the operation, verify exact page URL at injection, return origin only, bounded title and explicit non-editable selection. No page body, form values, cross-frame inspection, persistent results or external route. Public preview and full workspace cannot invoke it. Existing optional host permissions can also authorize their respective origins; the explicit local inspection action is still required. Native toolbar gesture is not simulated by headless CI; positive fixture uses a test-only existing loopback host grant.

## Command Center (v0.4.1)
UI commands are a fixed local catalog derived from module views plus existing echo/status actions. No terminal, arbitrary dispatch, external capabilities or second permission store. The capability explorer projects live registry schemas; listing does not grant invocation. Diagnostics are counts and booleans only and copied explicitly. Browser selection rejects ranges intersecting editable elements as well as editable endpoints. Preview remains isolated.

## Live connection management (v0.4.2)
The Atlas filters are projections of the existing registry snapshot and do not change discovery, grants or links. Active request metadata includes worker route ID and deadline, never inputs or outputs. Local cancel uses the existing terminal route lifecycle, not a second queue. The companion tab owns its connection until page close; no credentials or remote transport are present.

## Canonical link eligibility (v0.4.3)
Registry.routeCapabilities derives potential directed operations from current grants, roles, trust groups and lease state. The same policy governs link eligibility, discovery and invocation. The internal snapshot projects candidate pairs and directions; the UI cannot create invalid or already existing links through its selector. Worker checks remain authoritative. Wall-clock checks reject expired pending approvals and late results even if timer dispatch is delayed. No protocol or permission expansion.

## Graph projection (v0.4.4)
Authorized arrows and selected-node relationships derive only from linked registry candidate directions; transport spokes are distinct from authorization. Zoom and selection are UI-only transient state. Internal status operations reconcile expired approvals, leases and routes against the worker clock without relying on timer dispatch. No new permission store or external wire changes.

The toolbar graph grows vertically with zoom instead of owning a nested vertical scrollport. The full workspace may scroll its graph, but vertical wheel events can propagate to the document at its boundaries. Chromium qualification tests both standard toolbar scrolling and wheel navigation through a zoomed graph.

## Local Bridge diagnostic pilot (v0.4.5)
Native messaging is a separate OS transport, not a second application router. Only authenticated internal extension UI can request fixed diagnostic/echo operations; the remote registry cannot invoke them. Browser permission is optional, host registration is user-operated with exact extension origin, each request uses one port with bounded deadline and correlation, and the host exits after one frame. No network, file operations, shell, persistent native service, or external capability exposure. Native host is unprivileged; future reviewed project scopes will require a distinct capability contract and tests.

## Exact local file grants (v0.4.6)
Host-owned, user-created scope file is the sole grant authority. The internal UI lists only named projects and exact relative paths, and explicitly reads a selected bounded UTF-8 file. No scanning, writes or commands. Open directories by descriptor without symlink following, verify bound root identity, open final file nonblocking/no-follow and require a regular single-link file. No external registry exposure. Root paths stay native; UI content is transient and cleared on permission revocation or leaving the view.

## Companion OAuth preflight (v0.4.7)
Separate development companion owns optional identity permission and the deterministic callback. Offline transaction helper creates random S256 verifier/state, binds one exact callback, validates state and optional issuer, expires after five minutes, consumes once. No authorization URL is launched, no tokens requested or stored. Hosted MCP OAuth is independent from future companion enrollment and Bridge local permission.

0.4.8: exact trusted WorkOS public-client configuration and single-use PKCE callback cleanup. The companion's local identity preflight uses the native browser API; test-only pregrant is not a production permission. Shared account management remains in Superior MI Web Hub, device proof and gateway admission remain separate. No network integration until the actual client/resource contract is supplied.

Shield bulk domain import (v0.4.9) extends the existing local config and single owned DNR rule. Atomic plain-domain imports only; reject ABP syntax rather than silently dropping exception semantics. The list is searchable and bounded; no external AI policy controls.

## Integrated gateway client (v0.4.10)
Per organization ADR 001 (https://github.com/Superior-MI-Labs/.github/pull/1), the main extension owns a dedicated internal gateway page and request-only runtime port. The worker accepts that port only from the exact installed gateway.html top-level non-incognito page. The registry creates a transient reserved internal client, uses existing explicit 15-minute approval and echo link policy, and removes it and links on disconnect. The canonical SDK client supports internal transport; build packages it without a second source copy. External companion remains test fixture only. No new permission, main manifest key, real login, remote network or local file access. The actual installed ID is preserved; displayed callback is a candidate, not a registered identity.

## Main identity and self-contained diagnostic (v0.4.11)
Optional identity permission is requested only in the integrated gateway page. Exact actual browser callback is checked against the current installed ID, not the development fixture. The canonical PKCE preflight module is bundled into both main and fixture; fixture wrapper pins its separate identity. No login, token exchange or manifest key migration. A transient built-in echo target is restricted to the integrated gateway; explicit approval of that diagnostic creates its sole built-in echo link. Additional adapters still require separate links. No automatic privilege to any application, browser or native resource. Both transient endpoints and links disappear on disconnect.

## Integrated wire qualification (v0.4.12)
The same pinned plugin gateway session and transport-neutral SDK contract are tested over the real main extension internal port as well as the separate developer fixture, with synthetic authentication/stdio only. No runtime network entrypoint. Exact internal sender, duplicate session denial, live registry instances, cancellation and unlink teardown are covered. Target selection never silently switches to another endpoint when a link disappears. The plugin reference is pinned to c65b7c7d8a98eb4e78036623ef7d28d5ca09c8a0; cloud OAuth and device admission remain separate gates.

## Local project launch sets (v0.4.13)
Workspaces are local navigation preferences in the existing smi.state.v1 storage and serialized worker mutation queue. The catalog owns destination URLs; workspaces store stable catalog IDs, name, opaque workspace ID and revision only. Revision checks reject stale edits/removals. No auto-open, app-state capture, private resource storage, capability grants, arbitrary URL execution, cloud upload or sync. Preview state is transient. This is a first local slice of the workspace milestone, not a replacement for future Hub-owned account workspaces or application domain resources.

## Account lifecycle and release policy (v0.4.17)

The current account feature is a point-in-time OAuth diagnostic, not sign-in persistence. Display Not signed in until an actual authenticated session exists; show only the last finite check result and timestamp from session storage, cleared by extension reload/browser restart. This receipt grants nothing, stores no token, and does not assert provider consent or local connectivity. The gateway page shows installed manifest version and uses the browser-managed identity callback form, never exposing raw callback or lastError. Provider launch and live identity in Vivaldi still require operator qualification. Do not switch to an arbitrary URL relay or weaken exact OAuth verification to fix an unseen failure.

For authorized development releases, batch independent low-risk changes; validate their relevant contracts and publish directly via the existing main release gate when appropriate, avoiding redundant PR/browser qualification for trivial reversible changes. Changes touching auth, permissions, routing, security or broad UI behavior require the targeted negative checks and real packaged browser regression. Keep actual publication evidence and no permission bypass. No release readiness claim from fixture-only account checks.

## Short-lived account sessions (v0.4.19)

The installed extension worker owns the existing resource-bound public-client OAuth flow, using the exact verified staging gateway. It retains the verified access credential only in chrome.storage.session, which survives service-worker suspension and closing UI surfaces but clears on browser restart or extension reload. Trusted extension contexts share that storage boundary; it is not an isolated key vault. Never put credentials in local/sync storage, receipts, UI messages, or remote application links. UI receives redacted status, verification time, expiry, and operation state; manual revalidation uses the same exact companion endpoint. Local sign-out, permission revocation, expiry, and failed revalidation erase the credential; cancellation prevents late completion. One worker serializes session changes. No refresh token, provider-wide logout, durable account session, device enrollment, or remote access. Browser identity launch from the worker and this lifecycle require actual Vivaldi verification beyond synthetic-provider tests. Provider consent and browser account cookies are separate from local sign-out.

## Local installation preparation (v0.4.20)

The qualified IndexedDB store moves from experiments into the installed extension; the existing signer is packaged from its canonical SDK source. The worker's small installation service exposes only exact status and explicit local prepare commands from the top-level non-incognito installed gateway page. No caller key, resource, challenge or signing command is accepted. Status never creates a key; prepare is idempotent and performs no network request, requires no account credential, and returns only finite local state with enrollment/remote access false. Loaded signer objects are immediately closed; no signing capability or identifier is exposed in the UI. The key belongs to the browser profile, not the active OAuth session: local sign-out does not delete it. No reset command is exposed until coordinated remote revocation and recovery exist. No new manifest permissions, account-provider changes, remote routes or grants. The existing isolated MV3 storage fixture uses the same canonical store and the actual packaged gateway page additionally qualifies user action, sender restriction, no network/key disclosure and sign-out independence. Actual Vivaldi login, persistent server records and enrollment remain separate gates.

## Account feedback (v0.4.21)

The same exact resource-bound verification flow now maps authenticated-request HTTP 401/403 to a generic rejected credential message; HTTP 429/5xx or network failure to unavailable; other invalid responses retain the generic verification failure. These categories describe the observed response, not an exact provider reason, and never display response bodies, headers, subjects or tokens. Preserve fail-closed session clearing and cancellation; no retry or refresh grant introduced. Explain automatic expiry and manual sign-in rather than implying all sign-out was user initiated. The user-observed prior sign-out was consistent with expiry but its exact cause was not established. Future renewal requires review of provider consent, storage, rotation, replay and revocation; not enabled here.
