# Desktop identity remediation — V1 release stop

Decision 2026-12-27, within the approved account/security foundation. This
supersedes further attempts to qualify the current Connect-based persistence
mechanism. The desktop, workspace router, app framework, themes and local
storage model are retained. No new product application or integration.

## Evidence and conclusion

0.16.3's real-provider explicit account choice failed even with
`prompt=select_account`. WorkOS Connect does not document that parameter on
its [authorize endpoint](https://workos.com/docs/reference/workos-connect/authorize).
Chrome required interactive account choice on browser restart, while Vivaldi
remembered login. Cookies/SSO policy are plausible influences but not proven
causes. The extension has only a remembered subject hint, not a renewable
account session; its silent OAuth request cannot guarantee a persistent login.
No evidence of cross-account leakage was reported, but failed switching
prevents a fresh isolation pass. Sign-out remains a verified local control.

Do not broaden host grants, clear provider cookies, globally revoke sessions,
or store a durable Connect refresh token to fix this. Connect
[refresh tokens](https://workos.com/docs/reference/workos-connect/token/refresh-token-grant)
do not inherit AuthKit session expiry. Connect remains appropriate for later
explicitly authorized third-party integrations, not as the desktop's first-party
session authority.

## Reserved first-party binding (no active credential or route)

WorkOS Staging, separate non-default AuthKit application:
`app_01MAW4ZCZMSEGF7BN2PNDEPBVT`,
client `client_01MAW4ZCZMYD1D23ZV2Q90CJ4Z`.
Exact provider callback:
`https://superior-mi-desktop-account-staging.onrender.com/desktop-auth/callback`.
Read-back: one exact callback, zero API keys, no web origins or logout URIs,
seven days maximum (604800 seconds), one day inactivity (86400 seconds),
five-minute access token (300 seconds). Existing staging AuthKit applications
compare unchanged on read-back. No production configuration changes.
The existing free staging gateway is suspended and activation disabled;
the new route is implemented in an isolated source branch but **not deployed**. No new hosting or paid service.

## First-party session boundary — implementation contract, not live claims

Use AuthKit User Management, not Connect authorization. The independent
account service owns canonical subject, provider credentials, session
verification and service-side revocation. The extension owns UI, account
workspace attachment, and a per-profile session controller. Website, old
extension and plugin are neither build nor UI dependencies. Any eventual
production API implementation belongs with the account service owner; develop
the isolated test contract first.

1. Explicit Sign in / Switch account starts a fresh bounded authorization
   transaction. Use AuthKit's documented
   [fresh-authentication contract](https://workos.com/docs/authkit/reauthentication)
   (`max_age=0` for explicitly requested fresh auth); verify signed
   `auth_time`, issuer, client binding, subject and session ID using the exact
   provider metadata. Fresh authentication alone does **not** prove that the
   chooser allows choosing another account. The live A/B/A test is still
   mandatory; where an upstream identity provider silently returns the
   original subject, reject a requested switch.
2. Gateway owns the provider authorization code exchange and refresh token.
   Pin HTTPS endpoints, client ID, one provider callback and the existing
   separately reviewed extension identity/callback. Use PKCE, independent
   unpredictable transaction state, short lifetimes, one-use handoff code
   bound to the initiating extension transaction/proof. No user-supplied
   redirect, issuer, subject, token exchange target or account repository.
   No provider token or long-lived handle in browser URLs, DOM, logs or
   extension renderer. Rejected/malformed/stale callbacks fail closed.
3. Use a server-side record for the profile's session. Bound to the
   verified subject, exact first-party provider session, client and
   independently generated profile proof of possession; not a shared login
   cookie or a user-selected account ID. Keep upstream refresh credentials
   only in protected server-side storage. Persist only the opaque
   profile-bound restoration credential in trusted extension worker storage
   with explicit Remember consent, separate from app data/settings/export.
   Non-extractable local proof key is a defense-in-depth profile binding,
   not protection against compromised trusted extension code or the OS.
   No email match as authentication.
4. Enforce absolute and idle expiry on the service even if the client is
   tampered with; bound remembered access to no more than seven days and one
   day inactive. Nonremembered sessions end locally on browser restart.
   On-demand restoration must use the profile's session credential and
   fresh server verification, not a silent browser OAuth window. Provider
   session expiry, revocation, or failure must prevent workspace attachment.
   Distinguish transient outage from expired/revoked session; retry a
   temporary outage only on deliberate use with backoff, not polling.
5. Use transactionally rotated continuation credentials or an equivalent
   replay-resistant proof-bound protocol, single-flight refresh, bounded
   retries, and atomic session-state transitions. Test interrupted refresh,
   duplicate exchanges, and concurrent views/worker termination.
   Do not store unbounded provider refresh tokens in extension storage.
6. Sign out fences locally first and revokes the precise server session,
   clearing local restoration state. A transport failure is local
   containment, not a confirmed remote revoke; design retry/recovery
   without silently reopening account authority. Lock hides the workspace,
   preserves the chosen session only as permitted, requires explicit fresh
   verification; no guest fallback. Do not sign other profiles out or
   globally revoke WorkOS sessions to implement switching.
7. Keep the current worker-facing verified issuer/subject scope contract,
   partition derivation and router. An authenticated session cannot grant
   browser control, DCI, AI, device registration or other external access.
   Treat status and permissions as projections of the one authority.

AuthKit [session resilience](https://workos.com/docs/authkit/session-resilience)
documents its distinct refresh rules. Its server session lifecycle is a
better match for this first-party requirement, but it is not a substitute
for implementing, testing and operating our own session boundary. Exact
request schemas, credential storage, expiry/revocation semantics and
provider adapter must be implemented and reviewed before enabling credentials.
Do not use a provider session from the Hub or legacy extension.

## Release gates and sequencing

- Implement and qualify the gateway transaction, trusted provider verification,
  bounded/session-proof ledger, refresh and revocation with fault injection.
  No unbounded state or paid infrastructure without a separate decision.
- Integrate through the existing account worker/router; pin exact staged
  client, callback and origins, no broad permissions or remote scripts.
  Keep Connect candidate suspended. Do not run another live user test until
  the new route has passed automated and isolated browser qualification.
- Stage two canonical accounts, then test explicit A/B/A in each browser,
  cross-profile independence, opt-in restart with provider SSO unavailable,
  nonremember restart, expiry, lock/unlock, sign-out, logout while locked,
  denied/revoked provider session and no stale reads. Verify actual canonical
  identity and per-account settings restore; never request credentials in chat.
- Preserve the earlier 7/10 local checkpoints; milestones 3, 9, 10 are
  unqualified. Complete exact integrated accessibility/security/upgrade and
  distribution acceptance before V1.0.

0.16.5's local controller changes improve failure containment and clarity;
they do not replace or qualify the provider/session flow. No second live
qualification of the old Connect flow is requested.


## 2026-12-27 first-party implementation checkpoint

Platform owns the isolated service experiment at
[qualification/desktop-first-party](https://github.com/Superior-MI-Labs/Superior-MI-Platform/tree/qualification/desktop-first-party);
exact commit `6905717640a89fe319ca089dcfae9948c98d78de` passed
[service qualification 52138840188](https://github.com/Superior-MI-Labs/Superior-MI-Platform/actions/runs/52138840188).
It contains the separate AuthKit binding, PKCE plus one-use handoff, encrypted
transactional ledger, signed installation proofs, verification, renewal and
precise revocation. No Platform main change, production configuration or new
hosting. The original staging gateway remains closed.

On this rebuild branch `qualification/first-party-desktop/` now contains:

- A fixed-origin, exact-binding worker-only client. No provider token reaches
  the browser; each operation signs its exact inputs with a profile key.
- A dedicated IndexedDB nonextractable P-256 key store with atomic first
  creation and a corruption check. Existing fixture scopes stay separate.
- A session port with a single durable restoration/revocation record,
  browser-lifetime volatile record, short in-memory verified lease, explicit
  Remember commit, silent credential renewal (no provider chooser on
  restart), profile/subject continuity, synchronous fencing and retryable
  non-authorizing logout journal. A late login cannot attach after logout.

These modules are intentionally **not imported by a packaged extension yet**.
The local tests use real WebCrypto proof signing and a synthetic endpoint;
they are not real AuthKit tests. The existing package remains unchanged. The
service is not yet production-ready: actual provider discovery/claim qualification and durable production service
storage are open. Same-profile grant replacement is implemented in the
follow-up service revision, but still requires live qualification. The worker integration must use
the existing controller and workspace router rather than a second identity
or app state system. The real IndexedDB/worker, live switching in Chrome and
Vivaldi, persistence, explicit lock/revoke and account-scoped settings
qualification remain required. No new user test is requested yet.

Follow-up service commit `dd5f14d4277eb2b5cea462ac095cd88db876bab6` passed
[service CI 52139469719](https://github.com/Superior-MI-Labs/Superior-MI-Platform/actions/runs/52139469719):
a fresh explicit start can fence and revoke the prior session of the same
installation key after a nonremembered browser restart. Failed upstream
revocation remains pending; superseded handoffs fail; other profile sessions
are unchanged. No active gateway or provider credential was created.

Desktop commit `cd06fef13f17a338cd95c895a37ced787641f3b7` passed
[desktop CI 52139292926](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52139292926).
A separate local loopback smoke check connected the real server HTTP handler,
encrypted SQLite ledger, browser WebCrypto client and session adapter with a
synthetic provider; remembered restart and two profiles remained independent
through switching/revocation. The follow-up desktop unit test now exercises
the existing real workspace router and authority with the first-party session
port, A/B/A theme isolation, stale view rejection, locked boot, and restoration.
This is per-browser account partitioning, not cross-device settings sync.

## 0.17.0 integrated staging candidate

The first-party account controller, client, nonextractable profile key store
and session port now assemble directly into the account-enabled desktop worker.
The existing router, authority, desktop shell and app contracts remain the only
workspace engine. The renderer uses the same fixed account channel and one
verification action; no identity, proof, issuer, partition or grant is supplied
by a renderer or application.

The new package keeps the reviewed unpacked extension ID, but a distinct
first-party callback and sole HTTPS gateway grant. Old Connect credentials and
remembered hints are not imported or shipped. The new issuer namespace does
not automatically migrate the historic Connect account partitions; guest data
keeps its existing namespace. Account-specific settings remain browser-local.
Explicit lock is durable and requires recheck. Browser restart without Remember
does not renew; with Remember, fresh renewal uses the original profile key
rather than opening OAuth. An expiry alarm fences and informs the views, never
polls or silently renews. An expired lease requires an explicit recheck or a
new deliberate eligible boot. Pending remote revocation is visible and offers
a dedicated retry; it never grants account access. The finite staging
activation and grant lifetime can be shorter than the displayed maximum
seven days, so a staging restart must be tested within the active window.

The new CI artifact is `superior-mi-desktop-first-party-test.zip`, not the
retired Connect controlled-test ZIP. It is deterministic and explicitly
marked staging-only. CI exercises the exact offline package and a disposable
unpublished copy using an injected synthetic transport only. The latter
exercises real Chromium, worker suspension, browser restart, actual
nonextractable IndexedDB key, popup/full, logout pending and proof creation.
Synthetic tests do not qualify actual AuthKit selection or server persistence.
The ordinary storage-only development archive is unchanged.

Local checks: 149 Node tests, 3 Python base-packaging tests and reproducible
first-party archive SHA-256
`8445d838b7709e97b6d4298b1a4fe163d79321e6d78176de94f9511ee634d1e6`.
Local Chromium browser executable is unavailable; exact branch CI performs
browser qualification. Do not use the new candidate for live account tests
until that CI succeeds and the pinned isolated service is configured, deployed
closed, verified, and activated for an operator-coordinated test window.
The free service is intentionally ephemeral; persistent production-grade
storage across service replacement is still a release gate. No paid resources.


### Exact integrated candidate and operator preflight (2026-12-27)

The exact desktop CI and both outer/inner SHA-256 checks passed; consult
[ROADMAP.md](ROADMAP.md) for source and deployment receipts. The dedicated
AuthKit application has a seven-day application-scoped staging secret; the
ledger key is server-only. The reserved service was repointed to the reviewed
Platform branch, verified closed over HTTPS, then briefly activated to verify
its exact metadata and startup. It is suspended with both activation flags
saved disabled. No real sign-in or revocation was attempted. Do not share
credentials, token payloads, or account identifiers in test reports.

Operator sequence after explicit activation: install 0.17.0 over the existing
controlled test directory (not the legacy production extension), reload both
normal browser profiles, then verify A/B/A sign-in and settings isolation,
opt-in restart, explicit lock/recheck, sign-out and subsequent account choice,
and nonremembered restart. Stop on an unexpected account or ambiguous result;
report only the redacted outcome. These checks must occur within the finite
activation window; no remembered staging grant is promised beyond it. The
production ledger durability and final release qualification are still gates.
