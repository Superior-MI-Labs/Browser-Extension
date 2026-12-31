# Account integration — qualification handoff

> **2026-12-26 scope update:** The [core V1 roadmap](ROADMAP.md) now governs development. These exact live identity safeguards and evidence remain binding before enabling real login; they do not block independent local desktop-engine work. Remote enrollment is deferred.


Priority 2 of the [master roadmap](ROADMAP.md), elaborating the verified account gate of [Connections](CONNECTIONS.md). No change to the approved product scope. Live identity, enrollment, delegation and transport remain disabled in the rebuild.

## Current evidence (2026-12-23)

- Rebuild 0.6.2 exact `5d432bca9637b94c10a143e92c19251e1a6bef92` passed 28 engine tests, packaged Chromium and restart/corruption qualification ([run](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/51454918747)).
- Stable extension main is `0e0289a48c845fdcfc34ce56069653e29c1f5ee4`, isolated from the rebuild. Reviewed its [account-session](https://github.com/Superior-MI-Labs/Browser-Extension/blob/0e0289a48c845fdcfc34ce56069653e29c1f5ee4/extension/account-session.js), [account-service](https://github.com/Superior-MI-Labs/Browser-Extension/blob/0e0289a48c845fdcfc34ce56069653e29c1f5ee4/extension/account-service.js), status projection and companion diagnostic tests. Do not reinvent this tested session lifecycle or copy the old desktop.
- Platform `1764be854dec350ef5a42cadf28adc815ea501de`, Plugin `9a12ff5cfbb285e2c32b3ce250f9b3c53ee42a57` unchanged. Two hosted connector diagnostic calls returned OK and browser bridge not connected. These are liveness results only, not evidence of distinct authenticated principals, active consent, or an installed endpoint. Do not identify principals from connection labels or emails.
- Platform's [P3a evidence](https://github.com/Superior-MI-Labs/Superior-MI-Platform/blob/1764be854dec350ef5a42cadf28adc815ea501de/docs/P3A-QUALIFICATION.md) establishes independently matched A/B identities and B denial under A. The older summary leaves A denial under B, restoration after B, provider consent/membership and durable enrollment open; see the later historical evidence reconciliation below for observed restoration and credential revocation/recovery. [Delegated authorization](https://github.com/Superior-MI-Labs/Superior-MI-Platform/blob/1764be854dec350ef5a42cadf28adc815ea501de/docs/DELEGATED-AUTHORIZATION.md) is still a design/executable fixture, not deployed authority.

## Follow-up evidence (2026-12-26)

- 2026-12-26: the account-session candidate at exact commit `e0ebd1426e66cedb6673992c94d8580a80108074` passed 42 unit tests and packaged Chromium qualification ([CI](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/51456541376)). Version remains 0.6.2; packaged runtime unchanged. Operator reports successful primary-account preflight using the existing extension; actual installed version/profile and canonical principal were not independently observed in this checkpoint. This is not a reciprocal isolation or consent test.
- Read-only Render deployment inspection confirmed live Hub `14574b05999a75e5ab010caacaea42fb4bad7c2f` (single-taskbar repair) and Plugin `9a12ff5cfbb285e2c32b3ce250f9b3c53ee42a57`. Deployment revision is not proof of current identity configuration, account separation or consent. Recheck applicable configuration and exact qualified diagnostic instrumentation before starting a bounded window.
- **Historical evidence reconciliation (2026-12-26):** The organization tracker records post-B A restoration ([Dec 11 00:45 UTC](https://github.com/Superior-MI-Labs/.github/issues/2#issuecomment-7605674029)), live B credential invalidation after reported consent revocation ([02:16 UTC](https://github.com/Superior-MI-Labs/.github/issues/2#issuecomment-7607438393)), reauthorization ([02:17 UTC](https://github.com/Superior-MI-Labs/.github/issues/2#issuecomment-7607456267)) and final cleanup/primary MCP recovery ([02:20](https://github.com/Superior-MI-Labs/.github/issues/2#issuecomment-7607514980), [02:23 UTC](https://github.com/Superior-MI-Labs/.github/issues/2#issuecomment-7607562577)). This later evidence supersedes the incomplete P3a summary for those categories: legacy-client live credential invalidation, recovery and restoration observed; exact management deletion/list-removal receipt and new consent record not independently inspected. No evidence of reciprocal A denial under distinct B credentials or live organization membership qualification. Do not repeat destructive consent tests just to recreate evidence; decide if stronger management-record evidence is actually needed for a later scoped grant design.
- No live settings, consents, credentials, account access or production packages changed. At this historical checkpoint the remaining identity gate was reciprocal A denial under distinct B credentials, fresh restoration following any new window, provider management-record/membership evidence as applicable, rebuilt client binding and proof-of-possession enrollment. The later operator checkpoint below records the isolated rebuild A/B results. Do not repeat completed receipt categories without regression evidence; the existing primary-account operator report is preflight only. The B-only diagnostic window temporarily restricts A access and requires explicit coordination and restoration; disposable B consent revocation requires separate explicit approval.

The [account and device integration handoff](ENROLLMENT-HANDOFF.md) records the reviewed stable source paths, previously qualified enrollment components, concrete migration boundaries and unresolved owner decisions. It is preparation, not a new implementation or activation.

## Candidate port, not a runtime feature

`qualification/account-session.js` adapts the exact stable account-session source above, retaining its short-lived session and serialized commit/epoch/cancellation logic. `tests/account-session.test.mjs` carries the ten stable tests (adapted for the rehydration contract) plus twelve migration/recovery tests covering failed cleanup, failed expiry cleanup, replacement isolation, pending provider cancellation, restart, unavailable verification/inspection and malformed invalidation state. This is the single candidate to migrate after qualification; source is kept outside `extension/`, not imported by worker or UI, and is not shipped. Tests use synthetic credentials and fake storage exclusively. No external network, actual token handling, provider/client configuration, permissions or account actions are enabled by this checkpoint.

A local logout/replacement writes a credential-free invalidation tombstone over the existing record before attempting removal. If the tombstone write fails, removal is still attempted; if removal or expiry cleanup fails, the same worker fences the credential and retries before status or a new sign-in. A successful tombstone overwrite survives a worker restart even when removal fails. A complete write/remove outage cannot promise durable logout: report failure, do not infer provider revocation or a successful cleanup, and require explicit user recovery. A fresh worker never projects a stored historical receipt as signed-in; it reports verification-required with no verifiedAt or authority until an explicit recheck succeeds through the injected verifier. Do not automatically recheck on worker startup or status reads; review the UX and provider-backed revocation contract before activation. Any changed record or storage/permission inspection failure discards cached local verification. Schedule expiry before persisting a newly verified credential, retain only the exact three-field session envelope, and reject malformed/mixed tombstone records. The current short-lived credential may still exist after total storage failure or interruption before durable invalidation; a user-requested recheck can accept it if the provider still regards it as valid. No client-only procedure can guarantee logout when durable writes fail; provider-side revocation is separately owned and qualified. Do not use the stable local diagnostic's boolean result or a historical receipt as account ownership or permission. Verified principal remains the provider environment plus independently validated user subject at the server boundary. The existing short-lived diagnostic result contains no canonical account subject and grants no enrollment. Any identity projection for the real Connection Center must be narrow and reviewed with the identity service owner.

The stable provider adapter uses an exact registered extension redirect and public client/resource. The rebuild intentionally has a separate unpacked extension identity. Chrome's [identity API](https://developer.chrome.com/docs/extensions/reference/api/identity) derives its redirect from that actual extension ID. Do not copy the old extension ID, silently modify its client, introduce wildcard callbacks, or use a caller-supplied issuer/client. Recheck approved provider configuration and exact redirected extension identity before adding a dedicated test binding. [WorkOS public OAuth](https://workos.com/docs/authkit/connect/oauth) and [introspection](https://workos.com/docs/reference/workos-connect/introspection) support the existing public-client and confidential-server roles. No provider or gateway secrets belong in the browser.

## Recovery candidate checkpoint (2026-12-26)

50 local unit tests passed (22 account-session and 28 engine tests); build SHA-256 `396f5f48443b728ca650f1129afb02419cfd352aa092f040cafa3f6ac21f7bf5` is identical to qualified 0.6.2. Local packaged Chromium attempt was blocked by the absent Playwright Chromium executable and broken system Chromium target; use exact-commit branch CI for browser qualification. This does not modify the packaged runtime, manifest, existing live installation or account settings.

## Isolated browser-session qualification

The existing packaged browser test now also creates a separate, temporary storage/alarms-only MV3 fixture using the unshipped account-session candidate, synthetic authentication, real Chrome session storage and expiry alarm. It asserts two trusted views, an actual worker stop/restart (different incarnation), explicit recheck, failed removal with durable invalidation, total write/remove failure without passive trust, provider-denial simulation and complete browser restart clearing the session. Network requests are forbidden and the packaged archive must not contain the account module or fixture. This is not actual provider authentication, device enrollment or live reciprocal isolation. Local browser binary unavailable; CI supplied the browser evidence. Exact isolated browser qualification commit `e5209bbf9ed35bf94dd7f347aeea817120da2d8f` passed [run 52005202566](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52005202566): 50/50 unit tests, production-shaped storage-only desktop package/regressions, and a separate actual MV3 account fixture with real session storage, expiry alarm, worker stop/restart (different incarnation), two views, invalidation, total storage fault and provider-denial simulation, and full browser restart. CI explicitly emitted the fixture PASS. [Development artifact 17934098929](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52005202566/artifacts/17934098929); packaged ZIP SHA-256 unchanged `396f5f48443b728ca650f1129afb02419cfd352aa092f040cafa3f6ac21f7bf5`.

## Next live gate — approved clean cutover (2026-12-26)

The [clean cutover](LEGACY-CUTOVER.md) supersedes the earlier legacy-client testing procedure, not its historical results or security acceptance criteria. Its checkpoint records passed exact callback/profile CI and the independently verified public staging client registration. The isolated server diagnostic and actual provider A/B test were open at this checkpoint; see the 2026-12-27 operator result below. A gateway-owned, review-only branch and synthetic OAuth transaction core have been prepared; see the cutover evidence. Use contract v2 only: after fresh exact credential verification the opposite case must return an explicit authenticated case mismatch, never a generic 401/403 or provider failure. No production deployment or identity settings changed. New tests must operate against the independent rebuild qualification path. An operator reported a sign-in window opened in the non-private browser instead of the intended private browser. This attempt is inconclusive; no wrong-account acceptance or user-caused corruption was independently established.

1. Qualify the pinned public development identity from `qualification/staging-binding.json` in actual Chromium. The generated fixture uses exact `chrome.runtime.id` and `chrome.identity.getRedirectURL` assertions, no host grants and no live provider calls. Separate normal browser profiles must have independent local session records even with the same fixture ID. Do not change the packaged desktop ID or reuse the legacy ID.
2. Register an independent **staging-only** public OAuth client, exact callback, separately pinned resource and an isolated server-side verifier/policy. Review the client and gateway binding against the deployed revision and verify existing MCP/legacy access unchanged. No shared allowlist replacement, wildcard callback, provider-wide login changes, production client changes, or same-client relabeling. A staging client record alone does not qualify OAuth; existing companion discovery/verification admits one exact client and resource.
3. Test two controlled identities in two separate temporary normal browser profiles with the legacy extension disabled. Confirm each canonical server-verified subject matches its intended test account independently. Within only the dedicated test policy, qualify A allowed/B denied and B allowed/A denied and restore normal test baseline. Abort on unexpected provider account reuse, ambiguous receipt or wrong profile. No credentials or PII in retained test receipts. Do not force global sign-out or alter the primary connector.
4. Preserve prior live credential invalidation, reauthorization and restoration evidence. Requalify relevant new-client recovery and membership/context negatives; repeat a destructive consent test only when necessary and separately explicitly approved for disposable authorization.
5. After live account contract qualification, adapt the existing session candidate into the narrow worker-owned account manager with truthful projections and explicit cancellation/account-generation isolation. Review host/identity/expiry permissions. No credential storage in portable desktop state. Proof-of-possession enrollment, authorized endpoint discovery and delegation remain separately gated.

No production or website source, live primary policy or existing consent was changed by the cutover. Offline fixtures are not live identity qualification.

## 2026-12-27 — isolated live account qualification

- The first bounded window expired before the operator completed it. Renewed Render deployment [dep-dcobdhflk1mc73ecjmhg](https://dashboard.render.com/web/srv-dco386uc6qcc73eufv10/deploys/dep-dcobdhflk1mc73ecjmhg) was confirmed live at 06:57:31 UTC, pinned to gateway revision `23f0ed154f9a0c3e25642638f822f5a0f176ba09`. Deadline 07:27:08 UTC. Only the dedicated staging gateway, client and two privately mapped subjects were in scope.
- Operator reported both tests passed, using Vivaldi and Chrome. The audited v2 fixture displays PASS only after exact metadata, PKCE callback and provider token exchange, a fresh canonical-subject match on the assigned case, and an explicit authenticated opposite-case mismatch. This is an operator-reported live reciprocal pass, not an independently reproduced browser session or individual captured receipts. Render request-log query returned no matching records; independent HTTP-log corroboration is unavailable. Do not record a server-observed result.
- The gateway was suspended immediately after the report; explicit enablement was saved as disabled without deploying. No device enrollment or remote access, permanent runtime callback, consent revocation, or production/website change was made. No raw identity or credential is retained in this record. The successful operator report is sufficient to proceed with the account manager candidate, not to accept the production account gate or distribute a sign-in-enabled build.

### Next runtime integration contract

- Use a **distinct installed-desktop binding**: exact public client, runtime extension ID and callback, narrow personal-account resource, independently pinned issuer/client/audience/scope and fresh canonical subject verification. The temporary case-mapping verifier and public fixture must remain disabled and unshipped. Do not register wildcard callbacks, use the legacy ID, route through the website, or infer identity from a fixture case, email, account label, or historical Boolean receipt. A permanent account resource requires its own scoped deployment/security review and live qualification; keep organization authority, refresh tokens, remote enrollment and delegation out of V1.
- Adapt the existing account-session lifecycle, not a second state engine. `createPersonalAccountSession` in the qualification candidate now requires an exact v1 receipt with a pinned HTTPS issuer and bounded canonical provider subject, rejects extra authority/context, and compares the same subject on each recheck. The proposed receipt is a contract with a trusted server-side verifier, not a JWT claim parser or an available endpoint. It uses a separate session-only v2 record, and the existing Boolean path is reserved solely for historical synthetic fixtures. The UI projection contains no subject or token; private per-worker account scopes are invalidated on replacement, cancellation, logout, expired credential, loss of verified record or worker recreation. These local leases are **not** remote authorization; they require fresh storage/grant inspection on acquisition and a current-generation check at commit/presentation. No live provider/permissions or packaged runtime imports were added.
- Next wire the verified personal scope into a worker-owned partition selector. Keep the existing local workspace and local appearance intact, account-scoped durable data in separate issuer/subject-keyed namespaces, no automatic local-data adoption, and no cross-partition backup/restore, pending mutations or cached app contexts. The worker must close/dispose the old scope before exposing a new one and fence stale view requests; do not accept a principal or partition identifier from renderer messages. Sign-out, expiration, unavailable verification and restart return to the truthful welcome/recheck state rather than falling through to another user's data. Account login is not a browser-profile security boundary.
- After a dedicated binding and server contract are qualified, implement the provider adapter and real sign-in/out, deliberate switching, cancellation and explicit recheck. Add browser permission and CSP changes only to the reviewed account-enabled artifact. Qualify both browsers, account partition isolation, offline/local mode, grant removal and worker restart on that exact artifact. The previously qualified local 0.13.0 package remains unchanged.

Local candidate qualification: 107 Node tests and 3 Python packaging tests passed; repeatable desktop ZIP SHA-256 remains `616906ded409e0becde0479c988add96a60ed002755f2793d9cd8fdf197b56a0` (unchanged 0.13.0). Exact source checkpoint `7409e9cad47798a36a282320448937eecff68331` passed [Chromium CI 52072745660](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52072745660); these tests are synthetic account lifecycle evidence, not a second live authentication test.

### 0.14.0 runtime partition integration

The packaged worker now uses the router described in [architecture](ARCHITECTURE.md#workspace-authority-boundary-0140). The router uses the existing authority, fixed worker message channel and storage-only browser grants. It uses an immutable repository per account, validates the internal personal-session lease before any account access, fences stale ticket/lease and renderer cache, keeps the original local keys, disables account backup/recovery, and keeps an account intent locked across restarts until explicit verification/attachment or local entry. The local renderer has no account selector or provider operation. The existing synthetic personal account-session candidate supplies verified scopes only in integration tests; it is not copied into the package. There are no permanent client/resource credentials or permissions yet. Next implement the exact endpoint and installed-desktop binding as a separately reviewed identity-service contract, then wire the live adapter and sign-in/out/recheck UI to this router. No change to the fixture, old extension, Hub or production service.

0.14.0 local checkpoint: 114 Node tests and 3 packaging tests pass; reproducible 50-file archive SHA-256 `ca206bb338b6603d1cb614347e93b0f3336bb72d774bee42bfb6db66e1e4aaf2`. Initial exact commit `db35c8cfa99cab8db0042ad598a98efbf6fad455` passed [Chromium run 52074003527](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52074003527), including locked-marker behavior and upgrade. A follow-up fixes explicit locked-screen local entry after worker suspension and closes active account scope after transient selection-read failure. 116 Node tests and 3 packaging tests pass; follow-up ZIP SHA-256 `e61a30480d7a857ee2644e637fb3e3fa41cd787aa571e5cca59bb5e4128dce9e`. Exact follow-up [Chromium CI 52074204963](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52074204963) passed.

### 0.15.0 account-enabled staging candidate (not a release)

Dedicated public client/callback and separate empty confidential verifier application registered and read back. [Personal desktop binding](PERSONAL-DESKTOP-BINDING.md) records the precise planned resource, contract, pending-gateway activation gates and new staging-only assembly. The default 0.14.0 local archive remains byte-identical. 121 Node tests and 3 local packaging tests pass; actual packaged staging Chromium qualification queued in CI (local Chromium wrapper lacks executable). No protected resource registered for this new binding, secret generated, new service deployed or live desktop sign-in enabled.

### Controlled 0.15.1 account test preparation

0.15.0 assembled desktop [Chromium CI 52076867678](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52076867678) passed. The independent verifier endpoint was implemented and passed exact [gateway CI 52079756899](https://github.com/Superior-MI-Labs/OpenAI-Plugin/actions/runs/52079756899); dedicated free service reserved/suspended, protected resource registered (existing entries/default unchanged), dedicated confidential credential saved and two prior controlled subjects mapped privately. [Registration and test builder](PERSONAL-DESKTOP-BINDING.md#reserved-controlled-test-binding-2026-12-27-update), [live desktop checklist](PERSONAL-DESKTOP-LIVE-TEST.md). No gateway deploy, no live desktop authentication. Controlled artifact 0.15.1 is separate from default closed staging and byte-identical 0.14.0 local artifact. 121 Node tests and 3 base packaging tests passed locally. Actual browser offline qualification pending CI.

Exact controlled artifact source `d6ee25be19f33875ca5e82f763f8183f490c759e` passed [Chromium CI 52080797225](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52080797225), including the actual offline controlled build denial, locked account workspace and explicit return to local. [Controlled account test artifact 17964557393](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52080797225/artifacts/17964557393) contains 0.15.1 inner ZIP and receipt; local deterministic inner SHA-256 `ba075da068746739fdba735e1715de588c78835b894bcdead650086b5306cf99`. Qualified local ZIP remains 0.14.0 and byte-identical. Dedicated gateway deploy `dep-dcoclh59fdbs738bfa4g` of exact verified commit `a5a6f81ce765b97a030c7d09fdfcd20998b554df` reached live; browser verified HTTPS health response, metadata and personal account routes each returned `qualification_closed`, no provider authentication. Service then explicitly suspended; closed state is saved and auto-deploy disabled. Ready for coordinated bounded live desktop test after operator prepares both profiles. Not production deployment, no new account pass, no change to existing services.

### 0.18.0 — account-selection and browser transport audit (2026-12-27)

The operator reported that 0.17.0 signing in succeeded in both browsers initially; after sign-out, closing and re-opening Vivaldi, normal Google accounts were not offered. Chrome appeared to work. Vivaldi switching/persistence is therefore not qualified. The two-account staging window was closed and disabled. WorkOS staging events during the window showed eight OAuth successes, eight session creations, six revocations and four reauthentication successes; the event data did not identify the browser or reliably isolate the application, so these counts do not establish which identity or browser completed any desktop transaction.

**Decision:** the desktop remains an independent extension, with a dedicated application-scoped identity broker in Platform; the web desktop and the legacy extension remain unchanged. The browser-managed identity window is replaced by a normal top-level tab attached to the initiating browser profile. V2 supplies an explicit email intent as a hosted login hint; the gateway rejects a different verified email before issuing authority. WorkOS retains hosted authentication, fresh-authentication checks, JWT verification, server-side credentials, and exact session revocation. The immutable issuer/subject pair, not email, remains the partition key. The exact gateway result URL contains no ticket, state, account information or credential; only the original worker holding the concealed client state, verifier and installation key can redeem a successful handoff. No browser cookies, broad tabs permission, or identity permission is granted. The browser tab is left available for the user to close. Close/cancel/timeout fence the attempt, not unrelated browser tabs or SSO sessions. A verified email label is exposed only for a live attached workspace and never persisted by the extension. An explicit switch to the already attached email is a no-op. Provider account-picker presentation is not a contract, and login_hint does not guarantee provider selection.

The v2 continuation and browser-session keys do not interpret v1 authority. The account partition namespace, canonical selection, installation key and local desktop settings are unchanged; one fresh sign-in is required on upgrade. Earlier staging grants are bounded and the v1 service is no longer active. Existing local-only and historic overlay source is not changed. Tests cover requested email mismatch, broker one-use completion, proof binding, replay, independent profiles, restart/lock and deliberate revocation. The new browser fixture exercises native tab creation/observation against a synthetic intercepted return, not live WorkOS or Google.

Exact Platform commit `5c04c28243a66a951e92728fbc12511887cdd0e4` passed [CI 52147043301](https://github.com/Superior-MI-Labs/Superior-MI-Platform/actions/runs/52147043301). Local extension checks: 150 Node tests and 3 packaging checks. Final exact Chromium CI, live two-account reciprocal switch, remembered/nonremembered restart, negative provider paths and release acceptance remain mandatory. Production durable ledger and account-inactive versus active session renewal design are still release gates; no broad deployment, app additions or changes to production identity policies.

Exact Browser-Extension source `66f3dcadefaec701a130a75c835719faecfe9ffb` passed [CI 52147316916](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52147316916): 150 Node tests, 3 Python checks, actual packaged Chromium offline denial and fallback, actual worker stop/start and concurrent views, genuine tab transport with synthetic callback, remembered and nonremembered browser restart, switch and remote-logout retry. The pinned local-desktop upgrade and reproducible build also passed. [Controlled artifact 17991265947](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52147316916/artifacts/17991265947) was downloaded and verified against its outer digest, exact source and gateway commit receipt, and the independently built inner SHA-256 `4c038048cbed0ac2a49dfba9204ee2193b52711d1fdbe58a3dd0f2dc3e05f821`. The normal local-desktop archive remains byte-identical. This is software qualification, not live OAuth evidence. The exact free staging gateway remains suspended with activation disabled; to avoid redundant deploys and premature activation, deploy the qualified Platform revision when the operator has prepared 0.18.0 in both separate normal profiles. No production identity/service mutation.

### 0.19.0 — provider-based sign-in and explicit verified account preview (2026-12-27)

Live 0.18.0 sign-in rejected the requested account in both Chrome and Vivaldi.
Autofill did not populate the typed-intent field. The callback's mismatch gate
prevented both workspaces from opening; the exact upstream identity returned in
those attempts was not independently established. Switching and persistence were
therefore not tested. The staging service was disabled and suspended.

**Supersedes the v2 login-intent design:** No manual account email field, login
hint or typed-email equality gate. Use ordinary browser-tab WorkOS AuthKit with
its configured sign-in options and a best-effort account-selection prompt.
The provider verifies identity; the immutable subject and namespace identify
the workspace. Complete yields a short-lived verified identity preview in the
trusted full-desktop UI. Explicit account confirmation invokes key-bound
accept, then attaches the workspace; before confirmation renewal and workspace
access are denied. A nonauthorizing durable revocation marker and volatile
preview survive worker suspension; full browser shutdown cannot restore an
unconfirmed grant. Cancel, stale confirmation, timeout and superseded attempts
fence access. No implicit global SSO logout or unrelated provider mutation.
Ordinary authentication may reuse a valid provider session; fresh authentication
for future sensitive operations is a separate policy. The actual hosted picker
and provider choices must still be qualified in both real browsers. Personal
workspace partition identities and local-only build remain unchanged; no
production services or website changes. V3 continuation keys require fresh
authentication rather than interpreting retired staging grants.

Platform candidate `4f9469383e5b802f4b45b38c04b4b12c12b19bf9` passed
[CI 52153001614](https://github.com/Superior-MI-Labs/Superior-MI-Platform/actions/runs/52153001614).
Local extension tests: 152 Node and 3 packaging checks passed, normal archive
byte-identical. Exact packaged Chromium CI and real-provider testing remain
separate gates; no live authorization has been granted by these tests.

Exact extension source `7d6fb99d2dea4694d61e963766a98aa20b6f9f29` passed
[CI 52153115200](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52153115200),
including packaged Chromium and pinned upgrade checks. [Controlled artifact
17992613433](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52153115200/artifacts/17992613433)
was verified against its GitHub digest, paired commit receipt and independent
local build SHA-256 `90caa6b0d33f4eef0bb391caaa58217d7408eedc0c8259f4a7456049e7986b62`.
The staging service remains disabled and suspended pending installation and
operator readiness for live testing. No new live account test result.

### 0.20.0 — unified sign-in and workspace readiness

**0.19.0 live observation:** operator reported all tests passing in Chrome and
Vivaldi, then reproduced a switch/re-sign-in loop on the account workspace
gate. This is partial positive live evidence (initial authentication,
persistence and reported sign-out); switching and overall qualification remain
open. The exact cause of that browser instance was not captured. The previous
staging window was suspended and activation flags disabled.

**Supersedes 0.19's user confirmation:** Sign in or Switch account explicitly
initiates hosted provider authentication; no extra identity-confirmation
button. A fixed service return still exists for OAuth, but the worker closes
only the tab it created if the exact success URL is still present, after
redeeming the bound handoff. It never trusts that URL as proof of identity.
Provider denial or transport failures remain visible; neutral success page is
only a fallback if tab closure is unavailable. The same installation-bound
pending/accept protocol remains, internally, with a revoke-only journal
before worker acceptance. An interrupted candidate cannot restore by itself.
No renderer accepts identities, supplies account subjects, opens partitions
or selects arbitrary tab IDs. No new permissions. V4 local continuation keys
exclude obsolete preview state and require one new sign-in on upgrade;
canonical account partitions remain unchanged.

The router now prepares/boots the actual verified account partition under
the transition fence, then publishes its ready epoch. An inaccessible or
damaged account workspace cannot masquerade as a successful login, and
subsequent read failure detaches rather than substitutes data. A transient
transition failure is fail-closed; a deliberate retry may validate the same
durable selection before proceeding, never coerce a corrupt or unexpected
marker. Gate reconciliation follows worker readiness, not intermediate
selection/session writes. Explicit switching fences prior views; provider
reuse of the same authenticated subject reopens that workspace with an honest
same-account notice, not a claimed successful switch. The provider still
controls which account can be selected. No global cookie clearing.

Gateway commit `29e9a2f555db003c5cbf9b1a616ac4314401e966` passed
[CI 52160141544](https://github.com/Superior-MI-Labs/Superior-MI-Platform/actions/runs/52160141544).
Local 153 Node tests and three packaging checks passed. Real Chromium and
live two-browser qualification are distinct. Staging remains suspended;
production and frozen legacy main untouched.

Initial Chromium run 52160283347 reached A/B/A but found redundant hidden
account-label projections. The account-mode renderer was consolidated to
one Account Center; follow-up assertion is scoped to it. Exact source
`38ee82c09e983f87f1467512ebf2854a478787c7` passed
[CI 52160532511](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52160532511),
including full packaged Chromium lifecycle and pinned upgrade qualification.
[Controlled artifact 17996263456](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52160532511/artifacts/17996263456)
verified against CI receipt, artifact digest and independent build SHA-256
`85f9893f97edbcc71e296dfee5af8aa7750138e6ca7f13adb69f126cfe0f8334`.
This is synthetic provider transport qualification, not a new live account
result. Staging must remain disabled until the operator installs 0.20.0.

### 0.21.0 — one desktop entry experience

Supersede the 0.20 renderer's separate workspace gate, nested account
controls and local welcome/pause surfaces in the first-party package. One
entry view handles initial sign-in, waiting, denial, locking, sign-out and
explicit guest selection. Unlock is offered only for a retained session.
Switch account starts the existing worker-controlled interactive transaction;
the desktop is not mounted during a pending transition. Successful verified
attachment navigates automatically to the desktop. The same entry screen is
used in popup and full desktop; provider authentication opens the full
desktop. Guest entry is an explicit worker-owned fenced transaction that
hydrates and enters the local partition in one operation without accessing
account data. A stale popup cannot revoke an attached account. Local storage
repair remains a separately invoked recovery operation, not an authentication
gate. No new permissions, identity keys, provider settings, credential types
or production service changes. The storage-only package keeps its existing
entry UX. The paired gateway commit and staging isolation remain unchanged.

Automated qualification includes one-step guest entry, cross-surface guest
entry and exit, lock and unlock, A/B/A switching, remembered restart,
revocation-pending denial and stale scope rejection. Live Chrome/Vivaldi
provider qualification remains open; do not infer it from synthetic CI.
Verified attachment also enters the authenticated partition during private
preparation if an obsolete record retains a local entry/pause bit. This
preserves account preferences and avoids another renderer-side confirmation.
A status-transport failure offers explicit retry on the same entry screen.

Exact hardened source `29753c41480940f487f006a961a33ad3e45bf720` passed
[CI 52167511654](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52167511654):
155 Node tests, packaging audit, real Chromium (offline exact package and
synthetic identity transport) and pinned upgrade qualification. The
[controlled artifact 17998498054](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52167511654/artifacts/17998498054)
matches its receipt, archive digest and independent build:
`e949cddfb1a0460c1dab3e7645b4b587dfa15e6994831d884f560396f6fa772b`.
Live provider testing remains outstanding. The staging gateway is not activated.

The bounded 0.21.0 live window expired on December 27 at 16:09 Eastern
without a submitted operator result. On December 27 both activation flags
were saved disabled and the free staging service suspended. Do not mark
live selection, persistence or revocation qualified from that window.

### 0.22.0 — account action consistency

Previously, a delayed trusted desktop message could act on the current
account instead of the account state that the originating view observed.
A worker-local opaque action revision now accompanies account presentation.
All state-changing account requests must present that exact revision; the
controller rechecks it after asynchronous status inspection and rotates it
at transaction boundaries and expiry. Restart creates a new revision.
A stale cancellation cannot stop a newer login, and stale lock, switch,
guest and logout requests cannot operate on a replacement account.
A stale action is rejected without automatic replay; the renderer refreshes
and offers deliberate retry. The revision is not a credential, a capability
grant or a substitute for trusted sender validation or scope authorization.
An unavailable worker status cannot authorize mutations. Offline provider
availability is still separate from local worker access.

No new permission, identity schema, gateway change or production deployment.
The paired staging gateway remains suspended. Unit regressions cover A/B
replacement, restart and delayed cancellation; packaged browser qualification
and real-provider qualification remain separate gates.

Exact source `df28cf48e648eaa05a62d6b08f76cc9395d35711` passed
[CI 52217408953](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52217408953):
157 Node tests, three packaging checks, real Chromium with synthetic
provider transport, and pinned upgrade. The
[controlled artifact 18018074582](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52217408953/artifacts/18018074582)
was independently reproduced and verified against the exact source and
gateway receipt; archive SHA-256
`469f829b347feaf59cea10a2c8e49aaabd6f14959aae923dccb39dec5b8c458a`.
The real-provider gate remains open. Install the 0.22.0 candidate in
separate normal Chrome and Vivaldi test profiles before reopening a bounded
staging window. Do not enable production account authority.

### 0.23.0 — verified replacement and locked-screen recovery

This supersedes the 0.22.0 switch behavior after the operator's failed
switch. The live observation establishes that the original session was
revoked too early. It does not establish why the second identity was
rejected. Keep live testing paused until the exact test pair is reconciled
and both browser profiles are ready. Never expand the two-account policy.

The worker hides prior views and stores a locked selection before interactive
verification. V4 binds the previous handle and replacement intent to the
installation proof. Only a different verified subject can switch. Unlock
requires a new interactive authentication for the previous subject with
advanced provider authentication time. A cancelled or rejected choice
remains locked with deliberate recovery or direct logout. An ordinary
expired lease can renew on the next eligible boot. Remembering a test
session cannot extend the staging service window. A lost server ledger,
interrupted commit, unavailable provider or failed local storage may still
require recovery. No continuity or sign-out guarantee is inferred for these.

- [Extension source](https://github.com/Superior-MI-Labs/Browser-Extension/commit/3b718b17161e64de2815f9adc39489ec920312ba) and [CI 52684087177](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52684087177) passed 161 Node tests, three build-audit checks, isolated Chromium, GPU control fixture and the pinned local desktop upgrade.
- [Paired Platform gateway](https://github.com/Superior-MI-Labs/Superior-MI-Platform/commit/72febcb48369957a08fca82dbed725ed2bee43bc) and [CI 52683615437](https://github.com/Superior-MI-Labs/Superior-MI-Platform/actions/runs/52683615437) passed. The desktop gateway suite passed 20 tests locally. A separate local harness checked 34 outcomes across both remember choices using this actual desktop and gateway, synthetic identities and simulated browser APIs.
- [Staging package and receipt](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52684087177/artifacts/18212437981). GitHub artifact SHA-256 `511c690178f86425a10e61683bfc06f6d0259af5c160bc0167f99b77bb765212`. The contained ZIP matches the independently built archive byte for byte, SHA-256 `0f7cafdb23f9ff21548c8b66e793f74cd2e5cbf746db3fea833d6f32145bd4c0`. Both receipts match. No identity or browser grants changed.
- Chromium lifecycle uses synthetic provider transport. Live WorkOS selection, matching unlock, Chrome and Vivaldi restarts, rejection recovery, expiry, targeted revocation and final distribution remain open. See the [current operator runbook](PERSONAL-DESKTOP-LIVE-TEST.md).

### 0.24.0 · separate account choice, fresh unlock and session ownership

**0.23.0 failed live on December 30.** The operator reported repeated
verification rejection and a locked desktop. The V4 gateway issued two
handoffs, then rejected five callbacks because the session was already in its
ledger. Enrollment was checked before that branch. WorkOS confirmed a fresh
reauthentication at the time of one rejection. The recorded events do not
identify the browser that displayed each workspace. Both reciprocal switches,
restoration and sign-out remain unqualified. The gateway was suspended and
activation disabled without redeploying.

Earlier records include a 0.19.0 initial pass followed by a reproduced loop.
The gateway already refused all occupied session IDs in 0.18.0. V4 kept the
prior session during replacement but still applied that blanket check before
evaluating unlock or switch. The exact reason for the earlier failed trials
cannot be established retrospectively.

V5 requests selection directly at Google through WorkOS for this two-account
Google trial. Unlock retains hosted AuthKit and verified freshness. Only
the same current profile and subject can continue an existing session during
explicit unlock. A different identity is required for switch. No general
provider policy changed. The worker closes its own exact terminal return
pages and reports the outcome at the entry screen. An unrelated navigation
must stay open. New V5 continuation keys require fresh entry while keeping
the extension identity, installation key and account workspace storage.
See the historical V5 trial below. Do not reopen it.

#### 0.24.0 pre-trial evidence (retired)

- [Gateway e349db5](https://github.com/Superior-MI-Labs/Superior-MI-Platform/commit/e349db5e04c184bd7f8d49e70b45fda38cac68fc) and [CI 52690570980](https://github.com/Superior-MI-Labs/Superior-MI-Platform/actions/runs/52690570980) passed. Locally, all 24 desktop and 43 shared tests passed, along with source parity and package boundary checks. Three of the new regressions failed against V4 before the ownership change.
- [Extension 0e9d251](https://github.com/Superior-MI-Labs/Browser-Extension/commit/0e9d2513dad1490061edf58728dca92b94d5012e) and [CI 52690808814](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52690808814) passed. The 163 Node and three package checks passed locally. CI supplied isolated Chromium evidence for the packaged extension, including the simulated mismatch and denial return tabs, lock, retry, profile separation and restart. The local browser executable was unavailable.
- The local pairing harness used the actual V5 gateway and packaged worker modules with simulated browser APIs and identities. All 34 lifecycle checks and 22 additional repeated-session observations passed. No Google picker, user interaction or real account acceptance is inferred from these results.
- [CI artifact and receipt](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52690808814/artifacts/18216071213) verified against GitHub digest `sha256:b58751c575c1a52e6853f1e59215320d64a9ec994a3bf20aa95c3d6a4a5c8773`. The inner test ZIP matched the independent build byte for byte with SHA-256 `897c91b5ca345794641bb2e77a824d1c9a70347582ffb6156056a18368605836`. The manifest differs from 0.23.0 only by version.
- The staging service is suspended with activation disabled. Live chooser behavior, reciprocal account selection, same-account rejection, unlock, opt-in/out, expiry and revocation still require the controlled trial. No release or production migration.

#### 0.24.0 live trial on December 30, 2026

Two accepted sign-ins and three accepted switches. Three unchanged choices
were refused as switches. Neither attempted unlock succeeded. Both returned
a different subject from the prior desktop and coincided with reauthentication
of an older hosted session. The operator reported the same lockout in both
browsers. Gateway events do not establish which browser performed each step.
The isolated trial was disabled and suspended. Reciprocal switch coverage,
restart, expiry and final sign-out remain incomplete.

WorkOS can issue a session even when the desktop rejects an unchanged
choice. A rejected callback issued no desktop grant. Provider session cleanup
is a separate open item. Do not infer exclusive ownership from a callback or
perform a blanket logout.

### 0.25.0 · one Google chooser for sign-in, switching and unlock

V6 preserves the separate identity rules for these actions while removing
the second hosted account-selection path. An unlock requires the original
subject and advanced signed authentication time, with the original consent
and deadline. The client rejects the old hosted route. A wrong selection
leaves the desktop locked with explicit retry, switch and sign-out options.
The Google chooser may offer a subset of accounts. Its appearance proves
neither account enrollment nor fresh verification. V6 ignores previous trial
continuations and retains the installation key and workspace partitions.
See [the controlled trial](PERSONAL-DESKTOP-LIVE-TEST.md) for live acceptance.

#### 0.25.0 pre-trial evidence

- [Gateway 53887a5](https://github.com/Superior-MI-Labs/Superior-MI-Platform/commit/53887a59da432248d6d8cb375c4cb3c1970ca114) and [CI 52694836384](https://github.com/Superior-MI-Labs/Superior-MI-Platform/actions/runs/52694836384) passed. The new recovery test failed on the prior hosted route before the change. All 68 local tests passed with V6, including rejection of a stale proof before successful recovery. Source parity and package checks passed.
- [Extension 022681c](https://github.com/Superior-MI-Labs/Browser-Extension/commit/022681c6613a7b63b83fceee63dd7108f2f64caf) and [CI 52695066747](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52695066747) passed. Locally, 163 Node and three build tests passed. CI tested the packaged entry point offline. Chromium with a synthetic provider exercised the unchanged choice, denial of a different subject on unlock, original-account recovery, return-tab cleanup and restart. No live provider result is inferred.
- The paired local harness tested the gateway and packaged worker with simulated identities and browser APIs. All 34 lifecycle checks and 78 additional checks across two independent profiles passed. These included repeated wrong choices, worker restart, unlock, direct switching from the locked screen, theme isolation and sign-out.
- [Artifact 18217419082](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52695066747/artifacts/18217419082) matched GitHub digest `sha256:ffec7aed7e294a9f7463e36da18228c6441e74c28c8fa9aeff29d61272172f72`. The inner ZIP matched the independent build byte for byte, SHA-256 `92667549665204a2e018846fa489394af52d285a9e3cbbc7d775537fcdea0934`. Only the version changed in the manifest.
- After the 0.24.0 trial, five remaining sessions were individually matched to this application and the trial creation events, then revoked. WorkOS showed all eight created sessions revoked, including three previously retired by successful switches. The pre-existing session was left alone. Automated cleanup of rejected provider exchanges with provable ownership remains a separate release gate. The isolated gateway remains disabled and suspended pending the live 0.25.0 trial.

#### 0.25.0 live test, December 30, 2026 · closed, further work required

Both browser profiles used the V6 staging gateway above.
The operator confirmed recovery after choosing the current account during
switching in Chrome and Vivaldi, the expected theme in Chrome, and separate
account displays. The gateway accepted two sign-ins, a round trip between
accounts, and three unlocks. Both unchanged choices were rejected as switches.
On the locked second desktop the other identity was rejected three times,
followed by a successful unlock with the original account. The provider and
gateway events confirm the identities and outcomes. They do not identify
the browser or independently verify what appeared on screen.

The operator found recovery confusing. The entry view uses the sign-in
heading even for a locked workspace. The broker rejects an unchanged switch,
the controller leaves the prior workspace locked, and unlocking requires a
new provider interaction. The popup opens the full desktop, and the worker
independently restricts interactive account operations to that full page.
No interaction policy or authentication checks changed during this trial.

Both final desktop sessions were revoked. Five rejected selections had
created additional upstream sessions without desktop access. These were
individually matched to this application, trial and callback events, then
revoked with operator approval. All twelve new provider sessions were
confirmed revoked. The gateway was disabled and suspended. Automatic cleanup
of rejected attempts remains open. No claim of complete live acceptance for
reciprocal switching in both browsers, cancellation, restart, persistence,
expiry, guest isolation or cross-view state after failed unlock.

### 0.26.0 · direct popup and full desktop account selection

The V7 service worker owns one transaction for both trusted surfaces. The
popup can close while the provider tab is active. Reopening it queries the
same worker status. The provider tab has no authority to select a partition.
No new permissions, remote code, website or production changes.

- An active switch back to the current subject uses the same fresh proof
  and preserves the prior policy and deadline. Choosing a different subject
  opens that account with its own explicitly selected remember policy.
- The workspace is hidden during the chooser. Only a cancellation with the
  original unexpired in-memory lease, matching handle, permission and
  current operation can resume a previously open desktop. No timeout,
  worker death or deliberate lock can use this path.
- A different verified subject during unlock yields a two-minute proposal
  held in browser-session storage. The UI receives a boolean without
  account identifiers or credentials. An explicit switch signs the decision
  with the proposed handle. It defaults to session-only. Decline, sign-out,
  expiry and loss of the prior grant cannot open either workspace.
- The gateway schedules cleanup of unredeemed reservations and unaccepted
  owned grants. A host restart, hard deadline or provider outage can
  interrupt this staging cleanup. Unowned exchanges are never grounds for
  a blanket revoke. Verify exact upstream receipts after each live trial.

Use the [0.26.0 test plan](PERSONAL-DESKTOP-LIVE-TEST.md). A simulated
provider cannot establish live Google behavior or actual toolbar dismissal.

#### 0.26.0 automated evidence on December 30, 2026

- [Gateway 8672990](https://github.com/Superior-MI-Labs/Superior-MI-Platform/commit/8672990cbd2a3ebb9e71363a733deca035f0d6a7) and [CI 52699044340](https://github.com/Superior-MI-Labs/Superior-MI-Platform/actions/runs/52699044340) passed. All 28 desktop and 43 shared tests passed locally with package and source checks. Tests cover signed alternate acceptance, reservation ownership and expiry, consent, cancellation and prior-session isolation.
- [Extension 7545a89](https://github.com/Superior-MI-Labs/Browser-Extension/commit/7545a89f88d0479756d176000348938b81932e2f) and [CI 52699746190](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52699746190) passed. All 167 local Node and three build tests passed. CI exercised the exact package offline and ran Chromium with a simulated provider. Closing the popup page before callback and reopening it worked without a full desktop tab. Lock, worker restart, unchanged choice, provider cancellation, decline, cross-surface confirmation and restart with both remember policies passed.
- The packaged worker and V7 broker passed 132 paired lifecycle checks plus 40 additional checks with simulated profiles, browser APIs and provider. The local Chromium binary was unavailable, so browser evidence is from CI.
- [Artifact 18219657324](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52699746190/artifacts/18219657324) matched GitHub digest `sha256:8899b630ae625c774ecb9d8c688300b642a90a1e4bba581c2e5fe92ae8c6b781`. The inner ZIP matched the independent build byte for byte, SHA-256 `0d7af79960ddcc56b0feb4053d24a203ed6620ffbb0d874e8087d88301fe6809`. The manifest changed only in version.
- Live Google and WorkOS, the actual toolbar popup in Chrome and Vivaldi, and server cleanup in the controlled window remain unverified. Staging stays suspended until both installs are ready. No production deployment or release.

#### 0.26.0 first live trial on December 30, 2026

**Closed with partial evidence.** The operator reported toolbar sign-in and
same-account selection without lockout in Chrome and Vivaldi. The isolated
V7 gateway logged five tickets and five acceptances during the trial, two
sign-ins, one switch, one stay and one unlock. The single stay event cannot
independently confirm the same action in each browser. These counts do not
prove which browser showed a given screen, the number of chooser visits,
theme recovery or Remember behavior.

The gateway cutoff was 17:54:50 UTC. Render suspension and a disabled
activation setting were recorded without a new deployment. A read-only
comparison of staging events through 18:46 UTC matched four revocations to
five session creations for this application during the trial. One creation
lacks a matching revocation event at that checkpoint. That observation
alone cannot establish the current session state. Keep provider cleanup
open until the provider confirms the state of those specific sessions.

**First trial cleanup verified at 18:51 UTC.** The staging session list
confirmed one session was still issued. The application, provider, enrolled
subject, creation event and isolated callback timing matched. The operator
authorized ending that session. A new read showed all five trial sessions
revoked, with matching revocation events. No older session was targeted.
The gateway cutoff alone does not demonstrate upstream sign-out.

When testing a fresh window, keep the same installation and local settings.
The controller regression covers expired access, an outstanding alternate
choice and an unconfirmed sign-out at the cutoff with both Remember settings.
The next worker must start signed out without reading an account workspace
or sending the old grant to a new ledger. Only a new interactive sign-in
can open the selected desktop. Expiring an old local record does not discharge
the separate provider cleanup check.

[Regression run 52817851596](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52817851596)
at [509321e](https://github.com/Superior-MI-Labs/Browser-Extension/commit/509321e9a194c466f8924ebe04a741b6d2526f6d)
passed 170 Node tests, build checks, isolated Chromium and upgrade checks.
The 0.26.0 ZIP digest still matches the original build. The browser suite
uses a simulated provider. The gateway comparisons below ran separately.

#### V7 gateway restart findings on December 30, 2026

These are **offline reproductions** using the packaged 0.26.0 client and
gateway 8672990 with synthetic provider sessions, simulated browser APIs,
controlled time and temporary SQLite files. They do not establish the
cause of any earlier live failure. Never discard the live staging database
to reproduce them.

1. **Loss of the ledger during a valid grant blocks recovery.** Keep the
   installation, clock, profile storage, provider and ledger key constant.
   Start a desktop and restart the broker two seconds later, either reopening
   its file or opening a new empty file. Test active, manually locked and
   sign-out paths under both Remember settings. Restart the worker within
   the same browser session. All six retained-file cases allowed fresh
   authentication. All six empty-file cases kept both workspaces hidden
   but could not reach a fresh chooser. Renewal or sign-out could not
   confirm revocation of the unknown grant. The locked path could not
   verify its prior grant. A fresh window after the old cutoff allowed
   interactive recovery with the original settings intact.
2. **Keeping the file alone does not preserve cleanup.** Compare no restart
   with reopening the same file after an alternate unlock choice. Test
   explicit decline, explicit acceptance and leaving the offer unanswered.
   Advance to the two-minute deadline and explicitly sign out the remaining
   desktop. Both provider sessions were retired in five cases. With a
   restart and an unanswered offer only the original was retired. The
   expired choice could not open a desktop. The process-local timer for
   its provider session had been lost.

Before release, keep grant ownership and cleanup work durable. Recover
pending work after restart, recheck ownership before each provider call
and record the result so a retry cannot end a newer session. Prove recovery
after a lost record without treating an unknown handle as confirmed
revocation. Require fresh authentication to reopen a desktop after lost
authority. Preserve manual locks, separate profiles, existing settings and
truthful cleanup status. Repeat both comparisons and verify trial-specific
provider outcomes independently.

#### Second live trial on December 30, 2026

**Closed early at 19:03 UTC.** The isolated deployment used the same V7
gateway and the same 0.26.0 ZIP. Health and the complete public metadata
binding matched. After the operator stopped manual testing, Render confirmed
suspension and saved the disabled flag without a new deployment. The original
19:21:55 UTC cutoff was never extended.

- **Operator observations.** In Chrome and Vivaldi, closing the Google tab
  during a switch restored the open desktop. Closing it during a manual
  unlock left the desktop locked. The operator also reported a single visit
  for the original account and that declining a switch kept both profiles
  locked.
- **Limits of the evidence.** By that point the gateway had accepted three
  original-account unlocks and had recorded no alternate offers. The two
  remaining provider sessions were for the same subject. This does not
  establish opposite starting accounts or a completed decline in each
  browser. Keep those checks open. Browser assignment comes from the
  operator, never from the gateway logs.
- **Focused Chrome check.** The operator selected the alternate during
  unlock and reported the desktop stayed closed. The gateway recorded an
  offer and ticket at 19:01:30 UTC. No switch was accepted. At 19:03:31 UTC
  the gateway reported cleanup and WorkOS recorded revocation of that exact
  pending session. This confirms server cleanup for an unanswered choice
  while the gateway stayed running. The post-expiry screen was not observed.
- **Totals.** Eight tickets, four sign-ins, three original-account unlocks
  and one unaccepted offer. No accepted account switch. Keep the
  [remaining live checks](PERSONAL-DESKTOP-LIVE-TEST.md) separate from
  automated results. The ordinary local package, website and production
  remain independent of this test.
- **Provider state at 19:08 UTC.** All eight sessions matched the staging
  application, provider, enrolled users, creation events and callback times.
  Six had matching revocations. Two accepted test sessions still showed as
  issued. The gateway is suspended. Ending those two sessions requires
  authorization specific to this second window.

#### Automated two-profile checks on December 30, 2026

[Run 52819721155](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52819721155)
at [8fa3b55](https://github.com/Superior-MI-Labs/Browser-Extension/commit/8fa3b55da8576dd3a3cb0b3990f92f56ca3eddb7)
passed 170 Node tests, packaging, Chromium and the local desktop upgrade.
The original 0.26.0 ZIP digest is unchanged. The isolated lifecycle suite
uses the actual extension worker and views in a temporary extraction with
a simulated identity transport. No Google session or staging service is
needed for this run.

Two simultaneous Chromium profiles exercised A to B to A and B to A to B
with different initial themes and Remember settings. Each profile requested
an alternate in its popup, accepted in the full view, checked one chooser
visit and session-only access, changed appearance, returned to its original
theme and checked the other profile. Sign-out from each surface and guest
entry passed. A separate short synthetic offer exercised the real worker
alarm and confirmed that the full view and a newly opened popup stayed
locked. Only the live trial used WorkOS for the two-minute cleanup check.
These checks do not substitute for installed Chrome and Vivaldi results.

#### V8 recovery candidate 0.27.0

**Isolated only, December 30, 2026.** Both prior live windows are closed.
No V8 deployment, WorkOS mutation, production storage or browser upgrade
was performed for this work. Keep the previous two open test sessions
separate from any new qualification.

- [Gateway 8946774](https://github.com/Superior-MI-Labs/Superior-MI-Platform/commit/89467742398b08a1f0e084b69918cc1ae8e07c2e)
  passed [run 52821305735](https://github.com/Superior-MI-Labs/Superior-MI-Platform/actions/runs/52821305735).
  The 35 desktop and 43 shared tests, provenance and package boundary
  checks passed locally. The broker commits encrypted cleanup jobs in the
  same SQLite transaction as the corresponding reservation, preview or
  revocation. On restart it rechecks ownership, retries unresolved calls
  within the cutoff and ignores work superseded by acceptance or transfer.
  Discarding every in-memory timer during tests reproduced the V7 failure.
- The client checks a public ledger generation in pinned metadata and
  receipts. A changed generation cannot authorize access. It retires local
  access and leaves a non-authorizing marker with no account, key, handle
  or Remember flag. A new explicit sign-in after this warning requires a
  signed recovery intent and fresh authentication. No account selection
  happens automatically. A failed request, malformed metadata or a missing
  handle in the same generation cannot by itself clear a pending sign-out.
- The [paired runner](../tests/paired-recovery.mjs) exercised the packaged
  client against the reviewed gateway via loopback HTTP, temporary SQLite
  files and a simulated provider. All 18 scenarios passed. Twelve compared
  retained and replaced databases for active, locked and signed-out states
  with both Remember settings. Six compared acceptance, decline and expiry
  with and without restart. See the [reproduction steps](PERSONAL-DESKTOP-LIVE-TEST.md).
- [The initial Chromium run](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52821841769)
  stopped because the simulated provider failed to persist its recovery
  counter. The fixture now records it and refuses an ordinary start when
  recovery is expected. Only tests changed after the initial build.
- [Extension 7c6bf51](https://github.com/Superior-MI-Labs/Browser-Extension/commit/7c6bf51bd17df31634a8f79e1ac793d24147a4a8)
  passed [run 52822329900](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52822329900).
  All 174 Node and three build tests passed. Isolated Chromium verified
  fresh sign-in following a lost ledger across browser restart, manual
  lock and sign-out. Recovery preserved the original theme for its owner,
  kept the other desktop separate, and required new Remember consent.
  Concurrent profile, expiry, cancellation and local desktop upgrade tests
  passed. Provider responses were simulated.
- The [test artifact](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52822329900/artifacts/18270373922)
  matched its GitHub digest. Its receipt pins the gateway and source above
  with release disabled. The inner ZIP matched the independent local build
  byte for byte. SHA-256 `679bbd4f797ba94aea928bd7609012181a28f96106241fd7a61a692c4c024ef2`.
  The 0.26.0 and 0.27.0 manifests differ only in version. The ordinary
  development archive is unchanged.

**Remaining limits.** A hard cutoff, a lost database, or interruption
between a provider action and its local receipt still requires independent
reconciliation. A new sign-in does not establish that older provider
sessions ended. The free host has no durable storage guarantee. Qualify
backup rollback, failed cleanup, storage retention, fresh authentication
with the actual provider and both installed browsers before promotion.
The isolated service must stay suspended between coordinated trials.

#### V8 restore and interruption checks

**0.27.0 offline pairing, December 30, 2026.** Use [gateway 7614397](https://github.com/Superior-MI-Labs/Superior-MI-Platform/commit/7614397b74f5cd2efeb8947763d84bf0f5cb4069)
and [qualification run 52824595360](https://github.com/Superior-MI-Labs/Superior-MI-Platform/actions/runs/52824595360).
The prior V8 pairing above is historical. The new receipt references this
gateway. No V8 extension runtime bytes changed. The 0.27.0 ZIP still has
SHA-256 `679bbd4f797ba94aea928bd7609012181a28f96106241fd7a61a692c4c024ef2`.

Seven new checks failed before the gateway changes. They covered a
pre-logout backup with and without upstream confirmation, an unmatched
checkpoint, a stalled refresh, missing backoff, handling of a duplicate request during
a slow response and a sign-out racing earlier session cleanup. The updated
gateway passed 52 authentication tests and 43 shared tests locally and
in CI. Two tests exit a separate process during a provider operation.
A new signed request can reclaim an abandoned renewal after 15 seconds.
A temporary outage preserves the existing deadline. A refusal closes
the grant. Neither situation authorizes cached workspace access.

The [local packaged runner](../tests/paired-recovery.mjs) passed all
40 checks with a temporary HTTP listener, SQLite files and a simulated
identity provider. The runner checks both receipt pins and five source
digests before opening the listener. The original 18 restart and switch
cases are joined by the following checks.

- Eight cover a lost sign-out reply and stale database, a lost renewal
  reply following token rotation, and outages followed by recovery or
  refusal with each Remember setting.
- Six lose the response to start, complete or accept during initial
  sign-in and account switching. No unanswered operation attached a
  desktop. The fixture checked cleanup of every session it could attribute.
- Eight restore older browser records after sign-out, switch, expiration
  or pending revocation with both Remember settings. No old desktop
  reopened. The replacement account retained its own settings.

The local suite also passed 174 Node tests and three packaging checks.
The Chromium workflow exercises an offline browser restart, privacy in
both surfaces and reconnect without repeating the chooser. Check the
workflow for the exact extension revision before counting browser evidence.

**Restore boundary.** The gateway checks a separate commit marker before
using either file. A mismatch or missing half blocks the broker. Keep the
checkpoint outside ledger backups. [The recovery procedure](https://github.com/Superior-MI-Labs/Superior-MI-Platform/blob/7614397b74f5cd2efeb8947763d84bf0f5cb4069/experiments/desktop-auth/README.md#database-restore-safety-and-interrupted-requests)
explains why a matching old snapshot of both files remains undetectable.
Production needs an independently retained record outside the restore
boundary. Provider exchanges lost before verified ownership and cleanup
past cutoff still require independent reconciliation. No hosted restore,
live provider interaction or installed-browser qualification was performed.

#### V8 storage interruption candidate 0.28.0

On December 30, 2026, [0.27.0 revision 79fd8aa](https://github.com/Superior-MI-Labs/Browser-Extension/commit/79fd8aa4323b1f28ce750163ee7861a9afc04b88)
passed [Chromium qualification 52825008982](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52825008982).
A remembered profile started offline, kept the popup and full desktop
private and reconnected once without a second chooser. The downloaded
[artifact](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52825008982/artifacts/18270059060)
matched its CI digest, local ZIP and gateway pins. This evidence belongs
to 0.27.0.

**A separate fault test found an unsafe restart.** If the browser refused
the workspace selection write, the current worker hid the desktop and
reported an error. The next worker could still renew the saved session.
The same failure could prevent the gateway from receiving sign-out.
Fourteen new storage checks failed before the fix.

The 0.28.0 qualification build keeps the V8 gateway and existing permissions.
A failed pause saves a restricted continuation in the existing session
store. It cannot renew, resume after cancellation or authorize an account
view. An explicit interactive unlock is required. A failed logout or guest
transition still attempts to retire the exact grant. Only confirmed server
cleanup can clear a matching retry record. Storage failures are reported to
the user even when remote cleanup succeeds.

If persistent writes fail, the worker tries to save the restricted record
in browser-session storage and removes only the matching remembered
continuation. If both stores reject writes, removal can still prevent
restoration. A missing continuation can require a fresh sign-in. No
workspace, installation key or other account is removed. When both
writing and removing fail, persistence across a restart cannot be assured.
If the server is also unreachable, independent cleanup may still be
necessary. A session-only retry marker cannot survive browser exit.

Local evidence includes 191 Node tests, three packaging checks and
48 [paired scenarios](../tests/paired-recovery.mjs). Eight new paired
cases cover failed selection writes during lock, switch, sign-out and
guest entry with both Remember settings. A separate Chromium fixture
injects a selection failure only in a disposable extracted worker and
checks two complete browser restarts. Verify the workflow result for this
revision before counting that test. The staging archive has SHA-256
`67c8c12fa382387f2b55582ece3dd28744f6baadf28353741c7c74bc7b5e2b42`.
The manifest changed only in version. Neither fixture is in the ZIP.
There is no live qualification or release approval for this candidate.

#### V8 expiry and interrupted sign-out 0.29.0

**Isolated qualification, December 30, 2026.** The [0.28.0 baseline](https://github.com/Superior-MI-Labs/Browser-Extension/commit/f513f5d0c42d619431371cfc326e0599af447d26)
passed [Chromium run 52826094014](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52826094014).
That run included blocked selection writes, two full restarts and offline
reconnect. Its [archive](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52826094014/artifacts/18272457338)
matched the CI digest, gateway receipt and independent build.

The next tests found that 0.28.0 could hide an expired identity but leave
its references in storage. A stop immediately after the router saved a
signed-out or guest selection could also lose the option to finish server
sign-out. Fourteen new tests reproduced gaps in cleanup, deadlines and
interrupted sign-out. Three more showed that retry records included the
subject and Remember preference.

The 0.29.0 candidate keeps the [same V8 gateway](https://github.com/Superior-MI-Labs/Superior-MI-Platform/commit/7614397b74f5cd2efeb8947763d84bf0f5cb4069).
The account worker distinguishes four events.

| Event | Result |
| --- | --- |
| Short verification lease ends | Fence the view. Keep eligible restoration data. A valid boot or explicit recheck must verify the grant again. |
| Alternate offer ends | Clear the preview and leave the original locked. Keep the next deadline armed. |
| Idle limit reached or signed-out/guest selection interrupted cleanup | Keep only a retry record until the absolute limit. No automatic provider call. |
| Absolute limit reached | Drop the browser-session reference before the durable one. Drop any outstanding preview. A missed confirmation is never reported as a successful upstream sign-out. |

The retry record contains only schema, operation kind, ledger generation,
opaque handle and absolute deadline. It never authorizes restoration. Old
V8 records are compacted in the worker. The worker also checks only the
known V7 durable key from 0.26.0, removing its recognized record only
after the absolute deadline. Unrecognized formats and live V7 records
are left alone. No old grant is exchanged or carried forward.

Local verification passed 217 Node tests, three packaging checks and 72
[paired cases](../tests/paired-recovery.mjs). The 48 base cases use the
packaged client with loopback HTTP, temporary SQLite and a simulated
provider. The other 24 exercise the 0.28.0 to 0.29.0 account modules under
both storage policies. Node tests now restart a worker at each committed
write during lock, logout, guest entry and account switching. Chromium
tests use real worker alarms and synthetic deadlines. Check CI on the exact
revision for browser evidence. See [reproduction steps](PERSONAL-DESKTOP-LIVE-TEST.md).

Staging ZIP SHA-256 `7ec16045ac0e77a97535824ae9d6cec940b4c68d7c6069fd9dfce37a1441f21f`.
Only the manifest version changed in the grant and permission configuration.
The ordinary development archive stayed byte-identical. No hosted service
or user installation changed.

**Limits.** Physical removal requires the worker to run and storage to
accept a removal or inert overwrite. On a failure, a later wake or status
check retries cleanup. The session deadline is checked independently.
Local expiry cannot attest to provider cleanup. Simulated upgrades do
not establish live browser or provider acceptance. Matching older snapshots
of both server files still require a separate trusted restore boundary.

#### V8 clock and storage recovery 0.30.0

The [0.29.0 baseline](https://github.com/Superior-MI-Labs/Browser-Extension/commit/4270a051ce1e04d115e36d61dd21c8d58734b583)
passed [Chromium qualification](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52829529314).
Its [archive](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52829529314/artifacts/18273349180)
matched the local ZIP, receipt and gateway pin.

**Reproduced on December 30, 2026.** With disk writes and removals
blocked and the simulated gateway offline, a failed lock or sign-out
could leave an active remembered grant on disk. Even after storage
recovered, a full browser restart could renew it. Separately, moving the
clock backward could extend an open desktop or revive a view that had
already observed expiry. Failed cleanup followed by a clock correction
could bring back an expired prompt.

The account worker now checks elapsed time and wall time on the same
in-memory lease, including when canceling a switch. Either deadline ends
access. A backward correction over one second relative to elapsed time
requires verification again. Smaller corrections cannot extend the
elapsed budget. A new worker has no verified lease. It still needs
gateway verification before opening an account workspace.

When a local change fails, the worker restricts only the matching grant.
It retries storage on the next status check or wakeup and requests a
wake within one minute if the restriction is still at risk. A temporary
lock can replace an existing remembered grant with a locked one. It
cannot create Remember consent. A sign-out keeps only the minimal retry
record. Repair never opens a chooser or calls the provider. A failed
hard-expiry removal stays expired in that worker across a clock correction.
Desktop settings and unrelated records are left alone.

**Recovery limit.** If storage cannot record the request and the gateway
cannot complete it, keep the browser open and the device with you. Retry
when storage returns. Losing the worker when it holds the only copy, or
closing the browser with only a temporary restriction, can leave a
remembered grant eligible for verification. A failed action is not proof
of sign-out. No local clock check can attest to server state after a
complete host rollback.

Local checks passed 253 extension tests, three packaging tests, 47
unchanged gateway broker tests and 118 [paired scenarios](../tests/paired-recovery.mjs).
These include 70 base cases with loopback HTTP, SQLite and a simulated
provider, plus 24 upgrade cases each from 0.28.0 and 0.29.0. Clock and sleep
changes are simulated. The separate Chromium test uses a disposable
storage adapter and provider to exercise the popup, full tab, worker stop,
browser exit and explicit sign-out retry. Check the workflow for this
revision for browser results. [Reproduction steps](PERSONAL-DESKTOP-LIVE-TEST.md).

Staging ZIP SHA-256 `893f97cabbdea0fe7270cc4cbed85e2a51923eeb023bb0fe2f636d7b93cabfdc`.
The regular development package remains byte-identical. The staging
manifest changed only its version. The gateway pin is unchanged. Live
Chrome, Vivaldi and provider qualification remains open.

#### V8 restart before storage recovery 0.31.0

The [0.30.0 baseline](https://github.com/Superior-MI-Labs/Browser-Extension/commit/7726ecb1436570f69e13e2a6e40256174c1fc077)
passed [Chromium qualification](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52831933213).
Its [archive](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52831933213/artifacts/18274857001)
matched the local ZIP, receipt and gateway pin.

**Isolated comparison on December 30, 2026.** Exit immediately after
a failed action, before the original worker can repair anything. Keep
the simulated profile database available. Vary the selection write,
both account writes and both removals independently with both Remember
settings and the gateway online or offline. Include lock, sign-out, guest
entry and a switch interrupted at the selection write. These are
deliberately chosen fault combinations, not estimates of real-world rates.

| Packaged account code | Exit before repair, 448 cases | Exit after repair, 448 cases |
| --- | --- | --- |
| 0.30.0 | 24 reopened, 8 more attempted renewal | No automatic renewal |
| 0.31.0 | No automatic renewal | No automatic renewal |

A failed change can now leave a restriction in the existing IndexedDB
profile database. It holds only an action, schema version and digest
specific to one grant. It is never a login credential. The worker checks
it before opening an account and clears it after repair. A lock still
needs deliberate verification. A sign-out still needs server confirmation.
See the [storage contract](SECURITY-CORE.md#first-party-storage-lifetime).

The paired tests distinguish three lost responses.

- If the gateway committed a sign-out, a repeated request confirmed that
  operation without a second call to the simulated provider.
- If the provider lost its revocation reply, retry targeted only the
  verified session. Without confirmation the desktop stayed signed out
  locally with cleanup pending.
- If the provider created a session but the exchange reply never arrived,
  the gateway had no verified session identifier. No desktop opened and
  no unrelated session was revoked. Only the simulator could identify
  the outstanding session. Provider reconciliation remains open.

Local checks passed 283 extension tests (including both 448-case runs),
three packaging checks, 47 unchanged gateway broker tests and 190
[paired scenarios](../tests/paired-recovery.mjs). The latter include
118 loopback HTTP and SQLite cases with a simulated provider and 24
upgrades each from 0.28.0, 0.29.0 and 0.30.0. The Chromium fixture
exercises real profile IndexedDB and browser restarts while the simulated
storage outage is still active. Check the workflow for this revision
for browser evidence. [Reproduction steps](PERSONAL-DESKTOP-LIVE-TEST.md).

Staging ZIP SHA-256 `5d2cb3ff7cede6c7c6afca204ff6fded0808fe2e76c664a691a03ea68360064a`.
The ordinary package stayed byte-identical. Only the version changed in
the staging manifest. No new permissions or gateway revision.

**Limits.** If all writes fail, a worker can lose its last in-memory
restriction on termination. A crash before a write commits, erasure of
the profile database or rollback of all local records is outside this
result. A digest alone cannot revoke a session after its handle disappears.
Keep the browser open and retry any failed action before leaving a device.
Complete server rollback protection and live provider acceptance remain open.

#### V8 retained checkpoint qualification

On December 30, 2026 the [0.31.0 client](https://github.com/Superior-MI-Labs/Browser-Extension/commit/5424caaa10a4b11a0c986e668e9db95d9912fcd9)
passed [Chromium checks](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52836991352)
including an exit before storage recovery. Its [archive](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52836991352/artifacts/18274609797)
matched the independent build. The client ZIP stayed byte-identical for
this pairing. [Chromium run 52839108907](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52839108907)
passed and the downloaded ZIP matched the local build. That receipt pinned
[Platform ad33401](https://github.com/Superior-MI-Labs/Superior-MI-Platform/commit/ad334012fdff1f003faacac29f07c501e6289249)
and [gateway run 52838652420](https://github.com/Superior-MI-Labs/Superior-MI-Platform/actions/runs/52838652420).
Use the receipt to identify the tested combination.

The [Platform experiment](https://github.com/Superior-MI-Labs/Superior-MI-Platform/blob/ad334012fdff1f003faacac29f07c501e6289249/experiments/desktop-auth/README.md)
keeps its existing checkpoint outside the directory restored from an
application backup. It separates provisioning from restart. An absent,
stale or unrecognized file prevents startup. The retained mode refuses
to fall back to an adjacent copy. The hosted launcher remains unchanged.

| Isolated verification | Result |
| --- | --- |
| Platform | 70 account tests and 43 gateway and identity checks passed. Provenance and package checks passed. |
| Restore matrix | All 30 stale database combinations were rejected. The six combinations containing the latest database opened with the retained checkpoint. |
| Extension | 283 Node tests and three packaging checks passed. |
| Packaged extension with adjacent checkpoint | 190 paired cases passed. |
| Packaged extension with retained checkpoint | The same 190 cases and eight combined browser and application restore cases passed. |

The eight additional cases cover sign-out, a lost sign-out reply,
pending provider cleanup and account replacement with both Remember
settings. While the application backup was stale, the gateway did not
start and the older browser could not open a workspace. After restoring
the latest database, the old grant remained denied, pending cleanup
could finish, and only the replacement account regained its own theme.
Both runs include 72 upgrade cases. See the [commands](PERSONAL-DESKTOP-LIVE-TEST.md).

**Limits.** Disposable local directories simulate separate backup scopes.
If a host restores the checkpoint along with the ledger, the two old
files can still agree. Recovery requires a trusted current record outside
that restore or a controlled reset and fresh verification. Local tests do
not establish independent hosting, power-loss behavior or live acceptance.
No hosted data, credentials or user installations were used in these tests.

#### V8 planned backup recovery

The unchanged 0.31.0 archive was tested with [Platform 6e07f4d](https://github.com/Superior-MI-Labs/Superior-MI-Platform/commit/6e07f4d94b52fe1496bb63673c00c651e8227831).
[Chromium qualification](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52841153397)
passed and the downloaded archive matched the local build.
[Gateway qualification](https://github.com/Superior-MI-Labs/Superior-MI-Platform/actions/runs/52840869717)
passed 77 desktop account tests, 43 shared tests, dependency audit,
source parity and package verification. The receipt identifies this pairing.

The [planned stop procedure](https://github.com/Superior-MI-Labs/Superior-MI-Platform/blob/6e07f4d94b52fe1496bb63673c00c651e8227831/experiments/desktop-auth/README.md#restoring-both-files-after-a-planned-stop)
closes the writer and returns a record for separate custody. A stopped pair
cannot open as an ordinary restart. With the current record, only the
latest pair opened across 36 combinations of six ledger versions and six
checkpoint versions. A wrong key did not consume the record. The gateway
also refused an earlier record with the current backup.

The [paired runner](../tests/paired-recovery.mjs) passed 190 cases in the
adjacent layout and 214 in the retained layout. The latter includes all
198 previous cases and 16 additional cases with both Remember settings.

- Eight restore the browser continuation and both older server files after
  a sign-out, lost reply, pending cleanup or switch. The old server could
  not start. With the actual current pair restored, the old grant stayed
  denied. Only the replacement account could recover its own settings.
- Four lose the stop record after confirmed provider sign-out, including
  a lost response to the browser. A new key and empty generation after
  reconciliation required fresh verification. Each account kept its theme
  and the previous Remember decision did not carry over.
- Two keep unconfirmed sign-out pending across worker and browser restarts
  with no automatic reset. Two reject an older provider authentication
  after a reset and verify that a fresh retry recovers the desktop.

The controller simulates an independent operator in memory. Restoring an
old matching record with the old files can undo protection. Actual record
custody, consumption, operator reconciliation, total device write failure
and live provider behavior remain open. A crash cannot produce a clean
stop record. Neither the hosted launcher nor the extension enables or
stores this recovery mechanism. No live configuration changed.

#### V8 interrupted provider exchange

The 0.31.0 [pairing record](../qualification/first-party-desktop-binding.json)
pins [Platform ae5cf3f](https://github.com/Superior-MI-Labs/Superior-MI-Platform/commit/ae5cf3f536bb6674756e092a970e1c294bf7a769).
[Gateway qualification](https://github.com/Superior-MI-Labs/Superior-MI-Platform/actions/runs/52842845104)
passed 95 desktop account and 43 shared tests, dependency audit, source
parity and package verification. The [operator procedure](https://github.com/Superior-MI-Labs/Superior-MI-Platform/blob/ae5cf3f536bb6674756e092a970e1c294bf7a769/experiments/desktop-auth/README.md#interrupted-sign-in-and-provider-review)
distinguishes a failed preparation from an unconfirmed exchange.

The gateway checks verification keys before submitting the code. It
rechecks the flow after waiting. A replacement, sign-out, expiry or
closed test window during that wait prevents submission. On a signing
key change it can recheck the same reply with refreshed public keys.
Tests used signed synthetic tokens, delayed replies, failed writes,
concurrent logins and separate processes exiting during the exchange.

The [paired tests](../tests/paired-recovery.mjs) cover first sign-in and
switching with Remember on and off in both storage layouts. In four
new cases per layout verification setup failed before the provider
received a code. The prior desktop stayed hidden during the interruption
and a deliberate retry worked. Four existing cases now also verify that
an unanswered submission triggers review after restart and that a later
successful login cannot erase the warning or revoke an unknown session.

The packaged client stayed byte-identical. Local qualification includes
283 extension tests, three packaging checks and 194 paired cases in the
adjacent layout. The separate layout passed the same 194 cases and 24
additional restore cases, for 218 total. Each run includes 72 upgrades.

**Limits.** The encrypted count is scoped to one window and depends on
surviving storage. It can include a rejected reply or a request interrupted
before transmission. No identity, session identifier or credential is added
to diagnostics or client metadata. A warning cannot establish ownership.
Live provider reconciliation and the [remaining release checks](ROADMAP.md#phase-1-status)
stay open. These tests made no hosted requests.

#### V8 unsaved lock and sign-out 0.32.0

The [previous candidate](https://github.com/Superior-MI-Labs/Browser-Extension/commit/7317753096a7668b83c7ea2278d73f9808ac7d2c)
passed [its Chromium run](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52843097174).
In a new offline test the workspace selection, both account stores and
the profile backup all refused changes. After the worker or browser
restarted, the network came back first. In all four lock and sign-out
cases the previous worker code attempted renewal before discovering
that it could not save the result. No desktop opened in those tests.

The new worker checks that the browser accepts a session write before
requesting renewal. It writes only the current session value, including
an inert value when empty. Refusal blocks the request and starts a lock.
After loss of the original worker, it cannot tell whether anyone asked
to sign out. It never infers permission to revoke a session.

| What the desktop knows | What the user sees | Next step |
| --- | --- | --- |
| Neither primary nor backup write succeeded | Lock not saved or Sign-out not saved | Keep the device private. Retry saving. |
| The profile backup recorded the restriction | Desktop locked or Sign-out pending, with backup notice | Retry saving to finish local storage. |
| The lock was saved | Desktop locked | Unlock explicitly. |
| Local sign-out was saved and server cleanup is pending | Signed out locally, with a separate retry | Retry server sign-out. |

Retry saving only runs existing worker maintenance. It accepts no account,
storage key or action from the page. Neither surface can initiate a login
or unlock while the save remains pending. Server sign-out can still be
retried separately. Local repair never opens an account.

Local checks passed 297 extension and three packaging tests. The pinned
[Platform revision](https://github.com/Superior-MI-Labs/Superior-MI-Platform/commit/ae5cf3f536bb6674756e092a970e1c294bf7a769)
passed 95 gateway and 43 shared tests. The [paired runner](../tests/paired-recovery.mjs)
passed 230 cases with adjacent storage and 254 with a separate checkpoint,
including 96 upgrades per layout. It checks that an old authentication
time still fails after repair and fresh verification restores the correct
theme. The browser fixture exercises both views with a simulated provider.
Use this commit's Chromium workflow for the browser result.

Staging ZIP SHA-256 `a75518d181c7e94f7f499920d364a730a0eb360eb8abb0e84cf2b853e59873d4`.
Only the session, controller, entry view and manifest version changed in
the ZIP. The ordinary desktop remained byte-identical.

**Release limit.** A successful write check cannot guarantee the next
write. If all local evidence and the worker are lost without a server
revocation, and storage recovers before the next boot, the old remembered
session can look like a normal restart. The desktop may reopen. No live
provider or user profile was used. See the [storage contract](SECURITY-CORE.md#first-party-storage-lifetime)
and [reproduction steps](PERSONAL-DESKTOP-LIVE-TEST.md).

#### V8 idle worker and failed stops 0.33.0

The [0.32.0 workflow](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52848065594)
passed. The downloaded account and ordinary archives matched their local
builds. A separate test stopped the worker while leaving a desktop open.
The previous controller refused Lock on a retained selection even after
the replacement worker returned a current action revision. Both Remember
settings reproduced this behavior.

In 0.33.0 the view clears its desktop immediately on Lock or Sign out.
If a response is lost, the view stays hidden and offers a deliberate
retry. This protects only the initiating screen. The worker coordinates
the other views once it receives the action.

When the worker rejects an old revision, the page may request a new one
once. The original workspace epoch must still match a detached account.
The worker checks the epoch again before acting. A new selection, a
busy worker or another change of revision ends the attempt. A stale click
cannot silently reopen a desktop or sign out the replacement account.
The browser test drops the initiating request in a disposable page and
tests both controls across real worker stops with a simulated provider.

**Release blocked on total write loss.** The [paired runner](../tests/paired-recovery.mjs)
has a separate [release check](PERSONAL-DESKTOP-LIVE-TEST.md#restart-privacy-release-check).
Each row covers lock and sign-out, both Remember settings and worker or
browser loss. Both gateway storage layouts gave the same results.

| When the browser could save again | Reopened without fresh verification |
| --- | --- |
| Before exit, with a successful local retry | 0 of 8 |
| After losing the worker, before a new boot | 6 of 8 |
| After the next boot had already observed the failure | 0 of 8 |

The network was also unavailable during the action. In the middle row,
all four worker-only replacements and both remembered browser restarts
reopened the previous desktop. The two session-only browser restarts
had no remaining grant. The six failures are reproduced on both 0.32.0
and 0.33.0. These are selected test conditions, not incident rates.

A failed stop that leaves no evidence looks like a normal restart.
A proposed policy is to save a protective lock before displaying private
data and permit remembered recovery only after the last view confirms
a clean exit. That would require fresh verification after an uncertain
exit. This candidate keeps the previous Remember behavior pending a decision.

Local development checks passed 301 extension, three packaging and 138
gateway and shared tests. The paired suites passed 261 and 285 cases
respectively, including 120 upgrade cases per layout. The separate
release check failed six of 24 in each layout. The ordinary desktop
remained byte-identical. The account ZIP SHA-256 is
`9dba7a1caa293538cad0deb25b62bd8d3f65ae2d15e9b93367fdff41430edab9`.
Only the worker controller, two view modules and manifest version changed.
Use the Chromium workflow on this revision for browser evidence.

#### V8 background tabs and toolbar sign-in 0.40.0

Two browsers left running with different Remember choices both showed
Unlock desktop when checked later. This was an idle observation. Neither
browser had exited. With simulated accounts, a natural worker shutdown
while an account tab was hidden reproduced the lock on 0.38.0 in Chrome
for Testing and Vivaldi. No renewal arrived in that reproduction.

On 0.40.0 a hidden full account tab removes its workspace, subscriptions
and controls before sending the existing close acknowledgement. Only the
owning worker can accept a close for that document and epoch. Other views
retain their protection. Returning creates a fresh document through the
normal boot path. Saved settings survive. Unsaved form text, keyboard
focus and open menus can reset. No periodic request keeps a worker alive.

A fresh sign-in from the real toolbar can finish after the browser
dismisses the popup to open Google. During that commit only, the worker
can release its newly written marker if no account view has been served,
no prior session is being resumed and the browser confirms there are no
extension tabs or popups. Renderer fields cannot select this path. It
does not apply to switches, unlocks, reconnects or missing acknowledgements
from a previously displayed desktop. The next boot must protect the view
before returning private state. A failed inventory or failed release
retains the protection.

Run the controller tests and the browser suite on the assembled package.
The browser suite models visibility explicitly because automated tabs
can remain visible while inactive. Repeat in disposable browser profiles
with actual tab changes and natural worker suspension. For both Remember
choices check one renewal and no extra chooser within the browser session.
Verify a lock or sign-out in a second view while the first is hidden.
After a full clean exit only a remembered account may renew. An interrupted
exit, worker loss before close acknowledgement or a failed write may still
require an unlock. Keep live account acceptance separate.

#### V8 protective lock 0.34.0

The [0.33.0 workflow](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52852970889)
passed its development suite, but the separate restart check above still
reproduced six failures. A stop saved only at the moment of failure was
too late. The new candidate commits an ordinary V8 lock in the existing
profile store before attaching an account or attempting automatic renewal.
This also protects the offline Reconnect screen. Only the live worker
that committed the lock can use that grant without another unlock.

Each successful account boot registers the browser's document ID for
the current workspace. Only the last registered document can acknowledge
a clean close. A stale window, duplicate close, missing event, pending
stop, failed write or worker replacement leaves the desktop protected.
A new view must restore the lock before receiving private state. A normal
close permits server validation on the next eligible restart. Session-only
access still ends at browser exit. A worker lost with an open view can
require another Google choice, even if Remember is checked.

| When storage recovered | Reopened on 0.33.0 | Reopened on 0.34.0 |
| --- | --- | --- |
| Before exit with a successful retry | 0 of 8 | 0 of 8 |
| Between worker loss and the next boot | 6 of 8 | 0 of 8 |
| After the next boot observed the failure | 0 of 8 | 0 of 8 |

The unchanged [restart assertions](PERSONAL-DESKTOP-LIVE-TEST.md#restart-privacy-release-check)
passed 24 of 24 in each storage layout. Local checks passed 317 extension,
three packaging and 138 gateway and shared tests. The complete paired
runs passed 309 and 333 cases including those restart checks and 144
upgrades per layout from 0.28.0 through 0.33.0. Backup recovery tests
now explicitly reconnect the protected offline view before cold boot.
The ordinary desktop is unchanged. The account ZIP SHA-256 is
`43c03e7ad489f56671d52919a93be47bfe7aa4dc21bd5cfd7f28fd16960a8f3a`.
The [first 0.34.0 run](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52859979508)
on [1651715](https://github.com/Superior-MI-Labs/Browser-Extension/commit/1651715326e9338d164d7fa1e4992bc699864e4e)
passed. Both downloaded inner ZIPs matched the local builds byte for byte.
Chromium checked offline denial on the unmodified account package.
Disposable profiles with simulated provider transport confirmed the
last clean close, browser restart, interrupted worker recovery, lock and
sign-out with every write blocked, and restoration of writes before
the next boot without automatic access or a guessed revocation.

The follow-up adds eight cases to the normal extension test suite so
the critical timing runs on every branch push without a Platform checkout.
Test both browser and worker loss in Chromium and check keyboard order,
focus and opt-in on the popup and a short high-contrast sign-in screen.
Keep the full paired release check separate.

A surviving lock proves only local closure. If the sign-out request
itself could not be saved or sent, provider cleanup is unconfirmed.
The test assumes the committed profile entry survives. It does not
repair discarded or rolled-back browser storage or protect an earlier
client retroactively. Hosted recovery, real provider behavior and both
installed browsers still need separate qualification.

#### V8 gateway shutdown with 0.34.0

The [0.34.0 follow-up](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52860521815)
passed 325 extension tests, packaging, upgrade and Chromium checks. Both
downloaded archives matched the local builds. The account ZIP is unchanged
for this pairing. Its new receipt pins [Platform 101cf41](https://github.com/Superior-MI-Labs/Superior-MI-Platform/commit/101cf41587163eae7f9df4f3af4b94b9c3f0b2c3)
and [Platform run 52862184791](https://github.com/Superior-MI-Labs/Superior-MI-Platform/actions/runs/52862184791).
That run passed 109 account and 43 shared tests, dependency audit, source
parity and package checks.

A loopback reproduction of the former shutdown sequence reset the
sign-out connection and closed the ledger before a simulated provider
replied. The [staging shutdown procedure](https://github.com/Superior-MI-Labs/Superior-MI-Platform/blob/101cf41587163eae7f9df4f3af4b94b9c3f0b2c3/experiments/desktop-auth/README.md#stopping-a-staging-worker)
now stops admission first. It waits up to 20 seconds for admitted calls
and active cleanup, even after a browser disconnect. A timeout leaves
the outcome unconfirmed and cannot authorize a planned restore.

The [paired runner](../tests/paired-recovery.mjs) passed 325 cases with
an adjacent checkpoint and 349 with a separately retained checkpoint.
Both include 144 upgrades, 24 restart privacy checks and 16 new shutdown
cases using the packaged client, loopback HTTP, SQLite and a simulated
provider. Both Remember settings were exercised.

| Interrupted operation | Observed result after restart |
| --- | --- |
| Sign-in | Shutdown during key preparation avoided submission. After submission, an unclaimed ticket was cleaned up once. Only a deliberate retry opened the desktop. |
| Account switch | A confirmed switch recovered the selected account and its theme. A lost acceptance reply kept both desktops hidden until cleanup and fresh sign-in. |
| Renewal | The next check used the committed rotation, including when the response to the desktop was lost. No second chooser was needed. |
| Sign-out | No automatic reopening. A lost confirmation could be retried without a second provider logout. |

**Remaining hosted checks.** The current launcher stores the adjacent
pair under temporary storage. A graceful stop cannot preserve a discarded
filesystem. Before claiming continuity, verify the actual storage location,
single-writer operation and independent recovery evidence on the selected
host. Exercise a planned restart and an unplanned exit in an approved
disposable environment. Check same-generation recovery, missing storage,
provider reconciliation and the hard cutoff separately. Never infer a
successful provider logout from an empty database. No live test, paid
resource, deploy or operator installation was part of this pairing.

#### V8 unpacked update 0.35.0

A cold restart of Chromium after changing the unpacked files exposed an
old worker behind the new popup. The [initial run](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52864170982)
showed a pending sign-out with sign-in disabled. The [instrumented run](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52864593482)
reported a 0.34.0 manifest and the cached V7 worker from 0.26.0. The
provider was simulated. This was an update failure in a disposable profile,
not evidence of a pending sign-out on an operator account.

Both 0.35.0 views require a matching response from the running worker
before workspace boot. A missing or different response shows update
instructions. The check carries no session, identity or workspace data
and cannot authorize an account. The [first 0.35.0 run](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52865230660)
verified both views blocked the cached V7 worker before an account call.
The run then stopped because reloading the extension closed the test page.
The test must observe that closure and verify the replacement worker.

The 0.35.0 account ZIP has SHA-256
`27f0ab5e1510925ba1cd40cc51170f0584df9ec6e18a8e751127d7a50e6b5d82`.
With the same gateway pin, the paired runner passed 353 adjacent and
377 retained cases. Each included 24 restart privacy checks and 172
upgrades from 0.28.0 through 0.34.0. The prior active-upgrade test
assumed every exit was clean. Starting at 0.34.0, test an acknowledged
last close separately from an interruption. The interrupted path must
make zero automatic gateway requests. When the session survives, require
explicit verification before the original theme can return.

The account protocol, extension identity, permissions and provider binding
are unchanged. The isolated account ZIP is separate from the local-only
desktop. Hosted recovery and final provider acceptance remain open.

#### 0.35.0 cold-start evidence

[Run 52866839587](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52866839587)
at [c8fe494](https://github.com/Superior-MI-Labs/Browser-Extension/commit/c8fe4947b70bf54515734e4b8c809b4e5d4771b2)
passed 326 extension tests, seven packaging checks, Chromium, and
local rollback. Both downloaded archives and receipts matched the
independent builds. The account ZIP contains 55 files. The local-only
0.14.3 ZIP is unchanged. The mini, compact high-contrast, lock and
alternate-account decision images were reviewed. These gates showed
visible keyboard focus and no account label. Screen reader and final
interactive browser acceptance are separate.

The same disposable profile retained its private key and original
workspace across the upgrade from 0.26.0. The exact new ZIP opened
signed out. The simulated provider then verified separate themes and
fresh consent. This run proved recovery after a full relaunch, but the
Extensions page had reported `unsupportedDeveloperExtension` immediately
after Reload. The command-line launcher reloaded the package on startup.
The qualification now checks Developer mode directly in the disposable
profile and requires the replacement worker to respond both immediately
after Reload and on the following cold start. A visible Reload button
alone is insufficient. Never change the operator's browser from CI.

#### 0.35.0 PostgreSQL pairing

The initial PostgreSQL test paired the same package with [Platform 11f0323](https://github.com/Superior-MI-Labs/Superior-MI-Platform/commit/11f0323c7beb121623ec47877f21d24673fca5a5).
[Run 52874927185](https://github.com/Superior-MI-Labs/Superior-MI-Platform/actions/runs/52874927185)
passed 109 desktop authentication checks, 13 PostgreSQL cases and 43
gateway and identity checks. The runtime ZIPs remained byte-identical.
The receipt pins a new gateway revision and run. The installed 0.26.0
test client is still on the earlier protocol.

Reproduce the [paired tests](PERSONAL-DESKTOP-LIVE-TEST.md#postgresql-recovery)
with the seven previous V8 archives and `--release-check`. The same tests
run against multiple backends. Counts below are executions per backend.

| Local backend | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: |
| SQLite, adjacent checkpoint | 353 | 0 | 0 |
| SQLite, retained checkpoint | 377 | 0 | 0 |
| PostgreSQL 17, separate local checkpoint | 361 | 0 | 0 |

In an additional local crash drill, a disposable PostgreSQL cluster
committed a revocation, a pending cleanup and a one-use proof. The next
transaction tried to reverse the revocation and remove the other session
and cleanup. The controller stopped that cluster immediately before the
transaction could commit. After database restart the revoked session was
absent, the second session and cleanup remained and a repeated proof was
refused. This separate drill is outside the CI counts.

All provider responses in these local exercises were simulated.
The initial pairing preceded the hosted trial below.

#### Hosted PostgreSQL trial

December 30, 2026. The 0.35.0 receipt then pinned
[Platform 590ece8](https://github.com/Superior-MI-Labs/Superior-MI-Platform/commit/590ece82a9cbf3627177229f7a07f9af05494450).
[Platform CI 52878929423](https://github.com/Superior-MI-Labs/Superior-MI-Platform/actions/runs/52878929423)
passed 109 authentication, 22 PostgreSQL and 43 gateway and identity
checks. Both extension ZIPs were byte-identical to the prior candidate.
The [local matrices](#0350-postgresql-pairing) were repeated on this
pairing with the same counts and no failures or skips.

- Two Neon PostgreSQL 17 staging projects separated encrypted records
  from a recovery marker. A local broker produced synthetic encrypted
  states. Restores to the recorded WAL positions on either side of a
  sign-out returned the expected data. After reloading those rows the
  broker refused the stale copy, denied the revoked profile on the current
  copy, renewed the second profile and resolved pending cleanup.
- Two extra trial branches created at times before the application
  schemas existed contained unexpected administrator privileges on roles
  with the intended names. Neither was used by the runner. Both were
  removed. The sources, data restores and replacement branches had the
  intended restrictions. The [runtime guard](https://github.com/Superior-MI-Labs/Superior-MI-Platform/blob/590ece82a9cbf3627177229f7a07f9af05494450/experiments/desktop-auth/postgres/role-check.mjs)
  now checks membership, effective privileges, role attributes, expiry
  and database identity. A provider-wide cause has not been established.
- In a separate direct trial the exact reviewed Platform revision ran on
  an isolated Render service using restricted, time-limited logins, TLS
  and two disposable branches. It reconnected after an unconfirmed
  upstream sign-out, denied renewal to that profile, renewed the other,
  retried the first cleanup and retired both. A further reconnect denied
  both. The success event was corroborated by matching advanced markers
  and zero remaining cleanup tasks, authorization flows or handoffs.
- The temporary runner was suspended. Its trial settings were cleared
  without another deployment and both logins were disabled. All six
  trial branches were removed. Only the two primary synthetic staging
  databases remain. Keep them separate from all real accounts.

That trial used one writer and a simulated provider. The interactive
gateway revision at that time used temporary storage.

#### Hosted HTTP restart trial

December 30, 2026 Eastern. The 0.35.0 test receipt then pinned
[Platform eade613](https://github.com/Superior-MI-Labs/Superior-MI-Platform/commit/eade613cf78293af59227b1f1450234bb48263e8).
[Platform CI 52882270265](https://github.com/Superior-MI-Labs/Superior-MI-Platform/actions/runs/52882270265)
passed 111 authentication, 22 PostgreSQL, 5 HTTP recovery and 43 identity
and gateway checks. Local tests rejected an unexpected initial marker,
wrong key, missing schema, excess privileges and insufficient credential
lifetime before creating the provider. Losing either database connection
closed access. All 1,091 [paired executions](#0350-postgresql-pairing)
passed again without skips. Neither extension ZIP changed.

The isolated Render runner used this revision, restricted temporary logins
and one disposable branch in each Neon project. Only its health check
was public. The [process test](https://github.com/Superior-MI-Labs/Superior-MI-Platform/blob/eade613cf78293af59227b1f1450234bb48263e8/experiments/desktop-auth/postgres/README.md#http-process-drill)
used loopback HTTP and a simulated provider across three gateway processes.

1. The first process admitted two test profiles. It recorded a sign-out
   while upstream confirmation was unavailable and stopped gracefully.
2. The second reopened the same ledger, denied the first profile and
   renewed the second. It retried cleanup automatically. The test verified
   confirmation for the first and signed the second out before abruptly
   terminating this process.
3. The third reopened the ledger and denied both renewals. Independent
   queries found matching advanced markers, two retained session records
   and zero pending cleanup, flows or tickets.

After the run the service was suspended, its settings replaced with a
disabled marker and the deployment rechecked. Both trial logins were
disabled and both temporary branches removed. Each project retained its
original qualification branch.

This exercised process replacement on one host. A complete host outage,
operator recovery and key rotation remain separate checks. The existing
interactive service stayed suspended on its earlier revision. Review the
[closed build](https://github.com/Superior-MI-Labs/Superior-MI-Platform/blob/eade613cf78293af59227b1f1450234bb48263e8/experiments/desktop-auth/README.md#closed-interactive-gateway)
and [remaining gates](STORAGE-AND-CONNECTIONS.md) before a real provider
trial. No new installation or live browser login was tested here.

#### Gateway credential rotation

December 30, 2026 Eastern. The 0.35.0 receipt at the time pinned
[Platform ffd02f3](https://github.com/Superior-MI-Labs/Superior-MI-Platform/commit/ffd02f3a110dd5c8a8e29ac8c825d1b0974bebce).
[Platform CI 52884576711](https://github.com/Superior-MI-Labs/Superior-MI-Platform/actions/runs/52884576711)
passed 112 authentication, 22 PostgreSQL, 7 gateway recovery and 43
identity and gateway checks. The original storage marker changes on the
first write. Previously, a different initial digest could pass the
storage check on reopen. A regression test reproduced provider creation
with the wrong digest. The encrypted window now retains the original
digest and a mismatch stops startup before provider creation. Earlier
experimental PostgreSQL windows without the digest stay closed.
A separate local test tried to reopen an older synthetic window with
the new storage adapter. It was refused without advancing the checkpoint or
contacting the provider. All 1,091 [paired executions](#0350-postgresql-pairing)
passed with the reviewed broker digest, including the seven earlier V8
archives. Both extension packages were byte-identical to the prior builds.

The [rotation test](https://github.com/Superior-MI-Labs/Superior-MI-Platform/blob/ffd02f3a110dd5c8a8e29ac8c825d1b0974bebce/experiments/desktop-auth/postgres/README.md#credential-rotation-and-retirement)
uses two synthetic profiles and real disposable database roles. It drains
both connections, changes both passwords and confirms each old password
fails independently. With the new passwords the same ledger still denies
the signed-out profile, renews the other and completes pending cleanup
once. An advanced independent checkpoint blocks the old generation.
The previous key cannot open the replacement. A separate local rehearsal
confirmed that both old grants fail after retirement and fresh verification
works. That additional rehearsal is outside the CI counts.

The actual staging launcher ran locally without activation, with sign-in
disabled and after expiry. In all three cases health returned 200 and
all seven account operations returned 503. An incomplete activation
exited before serving. The hosted interactive service remains suspended.

#### Hosted rotation and retirement

December 30, 2026 Eastern. The isolated Render runner completed three
deployments of [Platform ffd02f3](https://github.com/Superior-MI-Labs/Superior-MI-Platform/commit/ffd02f3a110dd5c8a8e29ac8c825d1b0974bebce).
Only the health check was public. The two Neon branches held synthetic
data. Each used its own restricted, expiring login. The first two runs
exercised the broker across deployments. The third used loopback HTTP.

| Run | Required result observed | Pending sign-outs | Open flows or tickets |
| --- | --- | ---: | ---: |
| Prepare | Accepted two profiles. Recorded sign-out for one while provider confirmation was unavailable. | 1 | 0 |
| Recover | Denied renewal of the retired session. Renewed the other profile, completed the first cleanup once and retired the second. | 0 | 0 |
| Replace | Opened fresh storage. Retried cleanup after graceful shutdown and denied both retired sessions after abrupt process termination. | 0 | 0 |

For each row, independent queries confirmed two session records and a
matching, advanced checkpoint. Retired session records remain as evidence
of revocation. They cannot renew. No direct runner connections remained
after preparation. The two idle connections predated deployment and were
identified as pooled preflight connections without open transactions.

Both temporary login passwords changed on their own branches. The
replacement deployment kept the same ledger, key, initial digest,
installation fixtures and deadline. Both roles passed the privilege and
expiry checks again. The [local test](#gateway-credential-rotation)
separately checked rejection of each old password.

After reconciliation the operator removed runtime access to the first
schema, provisioned a new schema and key, advanced the independent
checkpoint and removed the test client keys. The last run used fresh
profiles. The old schema remained inaccessible to the runner. Both
schemas had no pending work. The runner was suspended, its configuration
replaced by a disabled marker without another deployment, both logins
disabled and both temporary branches deleted. Each project retained its
original qualification branch.

This was a controlled retirement with a known checkpoint and a simulated
provider. Hosted loss of both projects, separate administrative custody, real
provider reconciliation and interactive browser acceptance remain open.
The interactive service stayed suspended on its previous revision.

#### Independent hosted recovery

December 31, 2026. The 0.35.0 test receipt now pins
[Platform 3b45944](https://github.com/Superior-MI-Labs/Superior-MI-Platform/commit/3b459441d83dc43b770d7e7140edd924308803f5).
[Platform CI 52927010721](https://github.com/Superior-MI-Labs/Superior-MI-Platform/actions/runs/52927010721)
passed 200 checks without skips, including database-enforced idle
timeouts on both connections and a cold restart between login, sign-out
and recovery. The distributed identity package is unchanged.

The [paired suite](#0350-postgresql-pairing) ran against the same ten
reviewed source and dependency files at that revision. All seven older
archives matched their pinned hashes. With the release checks enabled,
353 adjacent SQLite, 377 retained SQLite and 361 PostgreSQL 17 executions
passed. The 0.35.0 ZIP still hashes to
`27f0ab5e1510925ba1cd40cc51170f0584df9ec6e18a8e751127d7a50e6b5d82`.
These tests use simulated identities and never contact the provider.

A separate hosted QA service retained the marker record across
deployments on its own persistent volume. The two test databases were
restored from WAL positions taken before and after one sign-out.
We checked the restricted logins, marker digests, encrypted rows and
pending work on the restored branches before testing them.

| Ledger | Checkpoint | Observed result |
| --- | --- | --- |
| Before sign-out | Before sign-out | Refused. Both images stayed unchanged. |
| Before sign-out | After sign-out | Refused. Both images stayed unchanged. |
| After sign-out | Before sign-out | Refused. Both images stayed unchanged. |
| After sign-out | After sign-out | First renewal denied, second renewed, one cleanup completed and both sessions retired. |

Once cleanup completed, the previously valid pending pair was refused without changing its records.
The disk is independent of the two database restores. Rolling back all
three together remains outside this guarantee. Missing or inconsistent
evidence requires the operator to keep access closed.

Using the extracted ZIP's client against the actual gateway on loopback
with login disabled, health returned 200 and all seven operations
returned 503. The client stopped at metadata before requesting a key
or opening a tab. Repeat the closed check on the intended host before
any real account window.
No real provider session, installed-browser sign-in or release acceptance
is claimed. Keep live testing separately authorized and time limited.

#### Coordinated database recovery

December 30, 2026 Eastern. The 0.35.0 test receipt then pinned
[Platform e587f9f](https://github.com/Superior-MI-Labs/Superior-MI-Platform/commit/e587f9f680734a76247a3c4dec55d625aafcdce1).
[Platform CI 52890965080](https://github.com/Superior-MI-Labs/Superior-MI-Platform/actions/runs/52890965080)
passed 112 authentication, 28 PostgreSQL, 8 gateway recovery and 43
identity and gateway checks.

With disposable PostgreSQL and a simulated provider, the previous gateway
accepted two matching snapshots from before a sign-out. Their agreement
could not establish when the last write occurred. The interactive candidate
now checks an [independent recovery record](https://github.com/Superior-MI-Labs/Superior-MI-Platform/blob/e587f9f680734a76247a3c4dec55d625aafcdce1/experiments/desktop-auth/postgres/README.md#recovering-both-postgresql-databases) containing only
the initial and latest marker digests. The record advances before the
database commits. A crash between those writes can leave sign-in unavailable
until an operator resolves the discrepancy.

| Exercise | Result in isolation |
| --- | --- |
| Both database connections ended during a pending sign-out | Gateway stopped serving account requests. |
| Older matching copies, either mixed pair or missing record | Startup refused before contacting the provider. |
| Current copies restored with the original record | Pending cleanup completed once. The signed-out profile could not renew and the other could. |
| Both profiles signed out | Previously current backups were refused. The latest copies denied both renewals. |
| Lost the record while serving | Requests stayed closed even after the file returned. A verified restart was required. |

All 1,091 [paired executions](#0350-postgresql-pairing) passed locally
with the packaged client and seven earlier archives. The counts were
353 with SQLite, 377 with retained SQLite and 361 with PostgreSQL.
Both extension ZIPs were byte-identical to the previous builds. These
client tests check the broker and existing storage layouts. The Platform
process suite separately exercises the new recovery record.

Three additional local checks stopped a disposable PostgreSQL server
immediately, with both databases on that server and the file kept outside
it. After a committed sign-out, recovery retained pending cleanup, denied
the retired session and renewed the other profile. Two more runs stopped
the server during sign-out, first just after the file update and then,
in a fresh test, after the database checkpoint update. In both cases the
gateway did not acknowledge sign-out or contact the provider for cleanup.
After database recovery, two consecutive attempts to reopen each
inconsistent set failed. An operator still needs to resolve those outcomes.

In a separate local rehearsal with all recovery evidence unavailable, the
operator reconciled the two known simulated provider sessions, retired the
old storage and provisioned a new pair, key and record. Both old handles and
the old key failed. Fresh verification worked. The actual launcher also ran
locally with missing, disabled and expired activation. Health returned 200
and all seven operations returned 503 each time. Incomplete activation
stopped before listening. These checks are outside the CI count.

This revision has not run on interactive staging. Both databases and the
independent record could still agree on stale data if restored together.
The later [hosted exercise](#independent-hosted-recovery) records progress
on these steps. Real provider qualification is still open.

#### Phase 1 regression evidence on December 30, 2026

[The first run](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52815848666) stopped in an existing switch check. It read the outgoing signed-in page while Chromium was replacing it. The test now waits for main-frame navigation and checks a new action revision, the expected worker identity and the visible label after each completed switch. No account runtime or permission changes.

[The corrected run](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52816194247) at [104103d](https://github.com/Superior-MI-Labs/Browser-Extension/commit/104103d95cf191bc8d42441ef713c7c6c69e228f) passed all 169 Node tests, packaging, Chromium and upgrade checks. The 0.26.0 staging ZIP digest matched the pre-trial build above. Two additional deterministic cases exercise the exact confirmation deadline without an alarm and loss of pending offers on full browser restart, both with and without Remember. Chromium with a simulated provider verified a restart while locked with an offer, cancellation during unlock, original account recovery and popup sign-out retiring both fixture grants across views. Live provider cleanup remains a separate check.
