# Superior MI Desktop Engine — Security Core decision record

Approved 2026-12-27. Governing scope: independent extension desktop V1.0.
Security is intrinsic to the framework; Shield, DCI, AI integrations, remote
enrollment, payment and wallet apps are deferred. Frozen legacy main and the
independent website are not build/runtime dependencies. Existing platform identity
may be used only through a reviewed, narrow protocol; do not share UI/runtime.
This document supersedes historical plans where they conflict with the clean rebuild.

## Responsibilities and trust boundaries

| Contract | Authority and implementation |
| --- | --- |
| Identity | Provider + independent gateway validate issuer, client, resource, active consent, exact scope and canonical subject. Extension never trusts an email/alias or old boolean. |
| Session | Worker owns verified credential and generation. Opening or closing a view is not logout. A credential alone is not a signed-in desktop. |
| Workspace | Router owns immutable subject-derived partition selection, selection epoch and current scope. Stale operations cannot be redirected to a different partition. |
| Permission | Registry, app context and permissions module restrict declared local capabilities and actual browser grants. Installation is not a grant. |
| Authorization | Fixed worker operations and typed application/service handlers validate each request. Unknown operations and caller-supplied authority are denied. |
| Storage | Trusted-context storage, namespace validation, explicit versioned data and backup allowlists; no credentials in app data, backup, export or telemetry. |
| Consent | Explicit local user choice, scoped and bounded remembered-login preference, explicit backup/restore and app lifecycle decisions. No remote grants in V1. |
| Security events | Existing bounded local notices/health are the UI substrate. Never record tokens, canonical subjects, browsing history or raw provider errors. Future privileged operation audit needs its own bounded event contract before activation. |
| Revocation / containment | Worker fences selected workspace and disposes contexts/services before cleanup. Provider/remote services independently authorize/revoke; local sign-out is not global provider logout. |
| Distribution | Deterministic verified archive, strict packaged source/CSP/permission policy, CI and exact artifact acceptance. No remotely executable application downloads. |

These are logical contracts, not duplicated managers. Extend the existing
engine permissions, workspace-router, authority, app registry,
service lifecycle and account controller. The worker gate rejects caller authority
fields; account backup/recovery and local entry/exit operations are denied at the
account boundary. The fixed dispatch still performs operation-specific validation.
The current app contexts are a programming boundary for trusted packaged apps,
not strong isolation against malicious same-extension code. Untrusted third-party
code needs a separately designed execution boundary. No API for arbitrary code,
URLs, cross-origin fetch, browser automation or shell commands is added.

## Account/login policy

| Selection/state | Authority / entry behavior |
| --- | --- |
| Guest/local | Explicit local workspace; no account credential or delegated authority. |
| Authenticating/restoring | Busy, account data hidden; cancel fences old operation; no credential exposed. |
| Verified and attached | Account workspace ready, account actions enabled; both views project the worker. |
| Retained credential, detached | Locked until fresh matching provider check and attachment; never report signed-in. |
| Explicit lock | Durable locked marker; no automatic unlocking even on worker/browser restart. Unlock requires a new interactive, same-subject authentication with a verified advanced authentication time. |
| Signed out | Durable signed-out marker committed before cleanup. No automatic restoration from a stale preference or surviving credential. Guest access is explicit. |
| Expired/unavailable | Account data remains separate; fresh sign-in or authorized restore only. No automatic guest fallback. |

Sign-in/switch, lock, cancel, sign-out, restore operate on the one worker
controller. An explicit switch fences the prior scope before opening provider
UI; in 0.23.0 a same-account SSO result leaves the prior desktop locked and offers deliberate verification.
Explicit interactive sign-in and switching request the standard OpenID Connect `prompt=select_account`; silent remembered login retains its previously tested path. WorkOS Connect’s documented authorize endpoint does not list this parameter, so honoring it and post-logout choice remain a real-provider qualification gate, not a guaranteed behavior or an excuse to clear provider cookies globally. A matching email is not proof
of subject, and a local browser UUID is not a registered device. The UI must
not display a success label while the workspace is detached. From 0.20.0 the worker accepts a verified candidate only during the explicit sign-in/switch transaction and the router hydrates its scoped desktop before reporting ready. No renderer confirmation or identity authority is required. See ACCOUNT-QUALIFICATION.md for the current first-party session and continuation contract; earlier Connect restoration below is historical. Recovery is
limited to an independently verified canonical subject.

### First-party storage lifetime

The workspace selection determines which view may be prepared. A durable
continuation requests verification. Only a current in-memory lease permits
attachment. An interrupted transition to signed-out or guest mode can
recover only the option to finish sign-out. A cleanup marker has no
subject, email, theme, provider token or Remember flag.

The worker checks wall and elapsed time and uses a single alarm for the
nearest relevant event. An alarm cannot authorize renewal. At the final
deadline remove active copies before their lock or revocation markers.
Desktop partitions and the installation key remain separate.

If the ordinary account stores cannot record a restriction, the worker
tries one separate entry in the existing profile IndexedDB. Its only
fields are a schema version, a restriction (lock, revocation or expiry)
and a digest of the grant's random identifiers and deadline. It cannot
identify a person, prove ownership, restore an account or authorize a
provider call. Reads precede renewal. A damaged or unreadable entry
blocks restoration. Compare the previous value in the write transaction
before replacing or deleting it. A stale entry cannot restrict a different
grant or weaken an existing sign-out into a lock.

Request strict durability and wait for transaction completion. This
improves recovery when a storage API fails. The same device still holds
both stores. If neither can commit, preserve the restriction in memory,
warn the operator, retry local persistence and keep the action failed.
An immediate exit in this condition can lose the request. Recovery cannot
guarantee sign-out after a whole-profile rollback or loss of all evidence.

From 0.32.0, both views distinguish an unsaved request from a confirmed
profile backup. Keep the workspace hidden and suppress sign-in and unlock
until local repair completes. Retry saving shares the existing action
revision and maintenance queue. It has no provider or workspace authority.
Server cleanup remains separate.

Before renewal the worker checks that the session store accepts its current
value. A failed check requires explicit verification after repair. It must
never trigger a guessed server sign-out.

In [0.34.0](ACCOUNT-QUALIFICATION.md#v8-protective-lock-0340), commit a
grant-bound lock before renewal and before attaching private data. Only
its writing worker can treat the lock as provisional. Register each
account view using the browser-supplied document ID and current workspace
epoch. Clear the lock only after the last registered view reports a clean
close with a live grant and no pending stop. Re-arm before returning a
reopened account view. A missing close event or a replacement worker
requires explicit unlock. Never infer remote logout from that lock.
Deletion or rollback of the committed profile record is outside this
guarantee.

See the [unsaved action tests](ACCOUNT-QUALIFICATION.md#v8-unsaved-lock-and-sign-out-0320),
[worker lifetime](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle),
[interruption tests](ACCOUNT-QUALIFICATION.md#v8-restart-before-storage-recovery-0310),
[Chrome extension storage](https://developer.chrome.com/docs/extensions/develop/concepts/storage-and-cookies),
[transaction durability](https://developer.mozilla.org/en-US/docs/Web/API/IDBDatabase/transaction)
and [transaction completion](https://developer.mozilla.org/en-US/docs/Web/API/IDBTransaction/complete_event).

### Remember this browser

The historical Connect candidate used opt-in, seven-day, profile-local restoration
preference (a derived partition name and expiry, not a token or login flag).
Short-lived credentials stay in trusted browser-session storage. On worker
restart within the browser session, a desktop boot can freshly recheck the
surviving credential. After full browser restart or expiry, an opted-in desktop
can attempt a bounded noninteractive OAuth/PKCE flow; one failed automatic
attempt per browser session, then explicit user action. No timer/poll/keepalive,
no hidden interactive window, no long-lived credential in durable browser
storage. Reattach only when the newly verified canonical subject matches the
remembered partition. A successful silent restoration does not extend the
original seven-day consent. Explicit lock suppresses automatic recovery;
sign-out or guest entry forgets it. Write failures are visibly reported and
the signed-out/guest marker prevents implicit restoration where committed.

The 0.16.1 operator reported successful remember opt-in/opt-out restart behavior, locking, cross-view continuity, account switching and local sign-out in Chrome and Vivaldi. Post-logout account choice was not available. The 0.16.3 operator explicitly reported failed switching, Chrome requiring account choice again after closing, Vivaldi remembering, and unavailable Sign Out when already signed out. This is a failed live qualification, not proof of A/B/A isolation or a specific browser-cookie cause. This is a **staging candidate, not production-qualified persistent authentication**:
provider SSO may require interaction, return the prior account, or refuse a
noninteractive flow. WorkOS Connect's refresh tokens are independent of AuthKit
session lifetime and currently lack automatic inactivity/maximum expiry
([provider reference](https://workos.com/docs/reference/workos-connect/token/refresh-token-grant)).
Do not persist one as a workaround. The live browser/provider path has not met predictable V1 restoration. Design and qualify a dedicated bounded, revocable first-party session before release. The governing next step is [desktop identity remediation](DESKTOP-IDENTITY-REMEDIATION.md); no website or cross-repo build dependencies. OAuth security baseline: [RFC 9700](https://www.rfc-editor.org/rfc/rfc9700.html);
browser API: [identity](https://developer.chrome.com/docs/extensions/reference/api/identity).

## Threat model and acceptance matrix

| Threat / failure | V1 control and evidence required |
| --- | --- |
| Account confusion / stale views | Exact verified subject; stale epochs fail; A/B/A/B same-profile tests and independent profiles. |
| Worker termination / popup close | Fresh worker recheck, user-selected state restoration; real Chromium termination and browser restart. |
| Unwanted SSO or preference tampering | Same-account detection, fresh receipt matches remembered principal, bounded lifetime, no auto-open after explicit lock/logout. |
| OAuth callback substitution | Fixed client, issuer, callback, resource/scope, PKCE/state/issuer, bounded nonredirecting exchange; exact real binding qualification. |
| Token exposure | Trusted-context short-lived credential storage, no rendering/backup/logs; malformed/fault tests. Browser profile owner/OS compromise is outside the confidentiality guarantee. |
| Stolen/revoked credential | Fresh provider introspection at admission/recheck, expiry/permission invalidation; validate provider denial/revocation in the exact isolated scope. No promise of instant remote revocation of every already-rendered local view. |
| Malicious page / content script | No content scripts or external channel in V1; restrict sender URL and runtime identity. Treat future page data as untrusted. |
| App permission escalation | Registered packaged capabilities, revocable context, actual grant checks, fixed dispatch, deny unreviewed authority; negative tests. |
| Malformed storage/backup / write failure | Strict schemas, revision/scope fences, preserve recoverable records, no false logout or save acknowledgment. |
| Supply chain / malicious update | Minimal permissions/CSP, deterministic archives and integrity receipts, dependency review, exact artifact test and rollback; production signing/provenance and release channel qualified before promotion. |
| Shared GPU side channel (GPUScope) | Explicit residual risk in framework V1; browser-enforced restrictions qualification and separate real-hardware leakage evaluation before any coverage claim. See [GPU side-channel security decision](GPU-SIDE-CHANNELS.md). |
| Cost / bandwidth | No persistent polling, no telemetry or remote code, on-demand bounded verification, staging only while needed. |

## Future privileged application contract (not implemented grants)

Before enabling any external integration, define a registered capability with
operation schema, resource scope, allowed destination, sensitivity/risk,
required authentication freshness, explicit grant/approval lifetime, retention
and cancellation/revocation semantics. Bind an independently verified subject,
registered installation/device and originating connection to each request.
Default deny, verify at point of use, do not treat UI state or app packaging as
authorization. Never let a page's instructions grant authority. A future
operation approval must be bound to the actual action, scope and recipient, not
merely an agent name. Gateway/native/device must independently enforce it, with
audit and replay/cancellation rules. Emergency containment will suspend our
own integrations, not claim to contain malware across an OS. Browser
protection, AI firewall, payment transaction authorization, native security
posture and advanced research remain separate qualified phases.

No browsing history, passwords, passkeys, messages, payment credentials or
arbitrary webpage contents are collected for generic security diagnostics.

**First-party entry projection (0.21.0).** The account/session controller is
the only authentication state source; the renderer presents one entry screen
instead of a second workspace gate. A verified identity alone never opens
the desktop. Explicit guest entry commits a local selection, fences account
leases, then hydrates only local data before returning success. A stale popup
may not revoke an attached account or interrupt authentication. The guest
screen can report pending remote revocation without granting account access.
No credential or partition identity is exposed to the entry renderer.
The first-party renderer subscribes to changes in both current worker-owned
continuation/session record keys (not their values) to immediately discard
stale account state; it reboots through the same worker gate.

**Account action consistency (0.22.0).** The account controller issues an
opaque, transient presentation revision. A mutating command is accepted only
against the current revision, including after asynchronous status checks;
transaction start/end, expiry and worker restart invalidate older revisions.
Stale commands are denied and never replayed automatically. This prevents
misdirected intent across otherwise trusted concurrent desktop views. It is
not authentication or an authorization grant: sender validation, session
fencing and workspace authority remain independently mandatory.

### Staging 0.26.0 · shared desktop account controls

Only the two trusted extension surfaces may submit account operations.
Both supply a current worker-issued action revision. Neither supplies a
subject, session handle, expected identity or authentication result.
Closing the popup does not grant, cancel or transfer account authority.
The locked screen distinguishes a proposed switch from a successful unlock.
A switch from an unlock requires an independent signed decision and never
inherits remember consent. A suspended prior lease may be reattached only
for cancellation before commit in the same worker, while it remains valid.
Changes to account choice, controller lifetime or authority invalidate
stale commands. This supersedes the historical full-tab restriction for
the isolated first-party test package only.
