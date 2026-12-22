# Security and privacy

No telemetry, external messages, content scripts, native messaging, broad host permissions or AI access in v0.1. The optional GitHub Pages host permission is only requested by the update button. Chrome host permissions operate at origin scope; the checker itself fetches only the fixed release metadata URL, without credentials or redirects. The installed extension uses local storage for preferences and recent metadata-only activity. Echo message content is not persisted. The Pages demo is isolated in memory. All executable code ships in the extension package.

Do not expose a generic eval or remote shell. Treat page content and AI output as untrusted. Future adapters require per-endpoint and per-resource authorization, user confirmation for consequential actions, bounded execution, revocation and tests. Report security issues privately to the maintainers.

Since v0.1.3, the alarms permission schedules release metadata checks only after optional origin access has been granted. No automatic installation, browsing data upload, or remotely hosted executable code.

Since v0.2.0, external runtime ports are exposed only for the two fixed lab pages, exact top-level URL checked in worker, ephemeral explicit approval required. GitHub Pages shares an origin across project paths: the lab is not a trusted boundary for sensitive information. Only bounded text echo/uppercase are available. No filesystem, browser automation, AI, credentials or other internal operations are reachable. Disabling the relay revokes all lab connections. Reapproval required after worker shutdown.

Since v0.2.1, the public lab negotiates only bundled allowlisted operations, with selected per-instance grants. Declarations after approval are rejected; changing grants requires disconnect and fresh approval. Structured outputs are validated and sanitized. No new origins, permissions, sensitive operations or persisted payloads.

Since v0.2.2, external extension connection attempts are enabled at manifest level. Only explicitly registered browser IDs with their own extension-origin sender URLs can register; each connection requires fresh capability approval. Lab and adapter trust groups cannot discover or route to each other. Registration data is local, and payloads are not stored. Unpacked extension IDs are not cryptographic publisher identities. No new host permissions or OS/browser-control operations.

Since v0.2.3, approved adapters are not automatically allowed to communicate. A human creates an explicit instance-bound link between two approved endpoints; unlink cancels pending requests and disconnect removes links. No new permissions or web origins.

Since v0.2.4, declarativeNetRequest is a required browser permission so Shield can block requests without full host read access. Shield is disabled by default; only the internal toolbar/full workspace can configure its single third-party subresource blocking rule. No main-frame blocking, request inspection, browsing history collection, remotely supplied rules or AI/external control.

Since v0.3.0, AI chat may request optional loopback host access. The only provider URLs are http://127.0.0.1:11434/api/tags and /api/chat; redirects and credentials are disabled. The provider is invoked only by trusted internal UI, not external runtime ports or public Pages. Chat content is bounded and stored only in browser session memory, cleared on disconnect/reload/restart. Ollama may itself be configured for remote models; choose a trusted local model. No browser, filesystem, terminal or tool invocation by model output.

Streaming responses remain bounded and parsed as data; only assistant message content is rendered as text. No thinking trace, tool invocation, external access or persistent transcript storage is introduced.

Since v0.3.3, the human can explicitly expose the selected Ollama model as an ephemeral provider endpoint and create an instance-bound link to an approved registered adapter. External invocation is limited to ai.generate, one isolated bounded user message, no human chat history, no tools, no model selection, no lab access or remote URLs. The provider cannot originate calls. One generation at a time, four adapter generation starts per minute per running worker; cancellation/revocation aborts local requests, not guaranteed server-side computation. Model changes and permission removal invalidate the exposure. No new browser permissions.

Since v0.3.4, human-reviewed chat handoff accepts one pending request only from an explicitly linked adapter. The user manually transfers prompts and replies. No chat-page scripts, cookies, account credentials, automatic submission, scraping, background clipboard reads, or browser/system tool access. Optional chat URL is exact-origin validated and not exposed to adapters. Replies are untrusted user-supplied data. No new browser permissions; no persistence of handoff prompts or replies.

The request-only gateway pilot has no network transport. Local registration and approval do not authenticate a remote account. Only echo links are permitted; client grants expire after 15 minutes and accepted IDs cannot be reused within the connection. No privileged capabilities or new permissions.

Browser Tools v0.4.0 declares activeTab and scripting. Only trusted internal popup requests can execute a fixed bundled isolated-world top-frame reader, with HTTP(S) and active-page checks; output is bounded and transient. No arbitrary code, content scripts, new broad host permissions, background collection, password/form reading or external AI access. A user can still select sensitive non-editable page text, so review before sharing.

The Command Center exposes only fixed human-operated UI actions and the existing echo test. It does not interpret code or grant additional capabilities. The diagnostic summary excludes endpoint names/IDs, URLs, model names, payloads and transcripts. The capability explorer displays schemas only; permissions remain in the existing registry. Selection ranges crossing editable content are rejected.

Active route monitoring and cancellation are internal trusted UI operations. Snapshots contain routing metadata and deadlines but not message content. Filtering cannot change grants. Companion page closure tears down its connection; no automatic reconnect or transfer of approvals.

Link eligibility and dispatch derive from the same directional grant policy. Request-only clients remain echo-only. Approval and result deadline checks use the worker clock independently of timer delivery. The local candidate projection is not published to external peers.

The graph reads the worker's existing grant projection. Graph controls cannot authorize or invoke an operation. Internal status requests reconcile expired approvals, client leases and overdue routes without relying exclusively on timers.

Native messaging pilot: optional nativeMessaging permission; exact user-installed host origin; fixed validated diagnostic/echo messages and outputs; one request at a time, five-second deadline, permission revocation closes port. No files, shell, network or external dispatch. Host process is not a security sandbox; install reviewed code only. Native dialog and Vivaldi compatibility require manual test.

Local file access v0.4.6 is limited to exact paths granted from the local CLI. No remote grant creation, no directory enumeration, no hidden components, descriptor-relative no-follow opens, root identity checks, regular single-link files and 4 KiB text bound. Scope file is owner-only and read on each request. Grants apply to paths, not immutable contents; review every read. The native process is not a sandbox and the user's local account remains trusted. No automatic AI disclosure or external capability exposure.

The fixed development manifest key is public and does not prove publisher authenticity or remote device possession. Optional identity permission is confined to the separate companion, never the main extension. No credential storage or live OAuth requests. The local callback check grants no local or remote access.

Companion preflight pins configured WorkOS authorization/token endpoints to the exact issuer, rejects unexpected callback parameters and offline refresh scope, and invalidates the one-time transaction on every callback outcome. No tokens fetched or stored. Stable development ID remains a public identifier, not a device credential.

Shield v0.4.9 keeps custom domain imports local, validates complete imports before updating rules, detects unexpected owned-rule priority/conditions, and preserves site exceptions. This is not an EasyList parser or comprehensive ad blocker.

Integrated gateway port v0.4.10 accepts only exact top-level installed gateway.html sender and a fixed reserved client identity. Existing registry approval, explicit echo links, expiry and revocation still apply. No external self-registration, extra permission, token or network. Test fixture remains independently qualified.

Optional identity permission in the main extension verifies the current installation's callback only. The built-in echo endpoint is accessible only by the approved integrated client, never by external adapters; it grants no other capabilities. No account tokens or networking added.

Integrated gateway target selection fails closed on link loss; select a different target explicitly. Route eligibility requires both exact current registry peer instances. Cross-repository browser tests use synthetic authentication and do not establish live OAuth or account isolation.

Local workspace launch sets reference fixed catalog IDs only, are modified by the existing authenticated internal UI, and cannot grant app access or trigger automatic navigation. Stale edits are rejected; no new permissions, cloud sync, payload capture or remote tool exposure.

### Independent extension desktop

Shield status and configuration belong to the existing worker and trusted packaged UI. No hosted desktop frame, website-facing Shield operation, or remote approval adapter. The opt-in packaged `desktop.html` has a separate exact top-level sender check and a strict message allowlist for Shield status/configuration, read-only account status, workbench status/list and a bounded subset of existing tab actions. Tab mutations reuse existing permission, ordinary-tab identity, origin, and window checks; they require a local review in the UI. Active-page inspection requires the actual mini-desktop action popup (no sender tab metadata) and existing activeTab grant; a desktop tab cannot impersonate it. No debug, arbitrary code, workbench window/create, or generic workspace routes are admitted. It is not admitted to the general internal workspace allowlist. The welcome screen is presentation, not authentication or local protection control. The website is not an authority for extension settings or local capabilities. Existing explicitly scoped gateway and native-device boundaries remain unchanged.

## Browser DCI development candidate

The optional contentSettings and tabs permissions are disabled until the user
requests them from dedicated local extension pages. Worker requests are typed
and limited to the exact top-level regular extension surface; no external,
AI, iframe or Hub route exists. Site settings are exact scheme/hostname/port
rules with browser readback, explicit local review, restricted sensitive
permission changes and an extension-owned clear action. Tab/window operations
are fixed, locally reviewed and reject internal, private and stale targets.
Website preview is inert regarding other origins and extension privileges.
The separate opt-in debugger development package declares the required
debugger permission; the normal package does not. Numeric-only diagnostics
use one bounded attachment with navigation, revocation, cancellation and
detach cleanup. Unconfirmed detach is a fault. No generic CDP execution.
See [Browser DCI candidate](docs/BROWSER-DCI.md); do not publish from unit
test evidence alone.

The website/extension-page web device workbench uses only browser-mediated web
APIs from a trusted visible click. No manifest or worker privileges are added.
Media previews expire and stop on cancellation/hide; no capture recording or
network transfer is implemented. Device choosers do not open handles or issue
hardware commands. File and clipboard reads/writes are bounded, explicit and
local; no browsing or user data is stored or routed. Synthetic device fixtures
do not establish actual hardware/permission acceptance.

The combined DCI candidate integrates the separately qualified native project explorer. Native directory-name listing requires a distinct local CLI grant, remains bounded, rejects hidden entries/symlinks and does not permit reading any additional file. Exact-file grants, system metadata, and one-shot messaging remain local; no shell or remote access.


### DCI local authority consistency

The existing installed workspace/toolbar sender check now applies to all of
their worker messages, including state, relay, Shield, chat, updates and the
optional native service. The common predicate requires the installed
extension's own expected document, a top-level frame (or a standalone extension
document with no tab/frame metadata), and no incognito tab. The account-status
workspace exception reuses that predicate; dedicated worker surfaces retain
their narrower existing checks. No new permissions, routing capabilities or
external authority. This is a worker-message boundary, not a sandbox for
arbitrary code running inside an installed extension.
