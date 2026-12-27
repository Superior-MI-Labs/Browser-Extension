# Account-enabled desktop: staging candidate

2026-12-27. Scope: personal sign-in, local account partition selection, account lock/sign-out and explicit local entry. No device registration, authority to browse/control other pages, DCI, Shield, AI integration, remote execution, website UI dependence or cross-repository build. The normal 0.14.0 archive remains unchanged. The 0.15.0 account staging archive is a different unpacked browser identity with independent storage; it is intentionally not a local upgrade or a distribution release.

## Provider registration and activation state

Read-back in the WorkOS staging environment `environment_01M8NQ5686KQY5MHENXGRVJ3KY` confirmed:
- First-party **public OAuth** personal desktop application `app_01MAV6W283W3FS352099DT6TA1`, client `client_01MAV6W283MZVA5DB5DSFJNKYA`, no application permissions or credentials. Exactly one default redirect: `https://koibgedlmiccjjjoccjeabhppokdhkpo.chromiumapp.org/oauth/personal-desktop`.
- First-party **confidential OAuth** personal verifier application `app_01MAV6WGMVRS0TMYNR6HH57FRW`, client `client_01MAV6WGMV9S63PMTMH1BGFWXM`, no redirects, application permissions or credentials. No verifier secret has been generated.
- Public development key and exact coordinates: `qualification/personal-desktop-binding.json`. The ID is derived from the public key; it is not a signed store or production identity. The original fixture, existing applications, live Hub, plugin, and frozen extension remain untouched.

The planned resource is `https://superior-mi-desktop-account-staging.onrender.com/personal-account`. This is a **proposed name, not a reserved or deployed service and not yet a registered resource**. The code pins this name for review only. Both the worker account controller and provider reject activation while `status=pending-gateway`; even matching metadata from this undeployed hostname cannot cause an OAuth launch. The packaging script rejects a changed status. Enabling staged live login requires deliberate review of the exact binding and build gate, not an environment flag or user-controlled URL.

## Provider-side contract (separate, not yet implemented/deployed)

The independent account service owner must qualify the exact HTTPS origin and deploy an isolated free-tier staging route. Register the precise resource on WorkOS without changing older resource entries or default. Configure dedicated confidential introspection credentials only in that service's secret store, not source, client, build log or extension. Do not use the earlier diagnostic service, its case labels, or credentials.

Unauthenticated GET `/.well-known/oauth-protected-resource/personal-account`: HTTP 200 JSON, no-store, exact shape:
```json
{
  "resource": "https://superior-mi-desktop-account-staging.onrender.com/personal-account",
  "authorization_servers": ["https://organic-school-43-staging.authkit.app"],
  "scopes_supported": ["openid"],
  "bearer_methods_supported": ["header"],
  "smi_personal_account": {
    "version": 1,
    "client_id": "client_01MAV6W283MZVA5DB5DSFJNKYA",
    "redirect_uri": "https://koibgedlmiccjjjoccjeabhppokdhkpo.chromiumapp.org/oauth/personal-desktop"
  }
}
```
Authenticated GET `/personal-account`: accept only an Authorization Bearer access credential. Verify signature/pinned issuer, exact audience, authorized public client, exact scope, token type, bounded lifetime, canonical personal subject (no organization-bound or delegated token), and *fresh active* provider introspection including client, subject, audience, token identifier, expiry and consent. Initially restrict to the two independently qualified staging subjects using server-only configuration. Reject invalid, expired, revoked, unrelated client, wrong audience, wrong scope and unqualified subjects; no Boolean diagnostic or identity inferred from client input, email, ID token, or decoded unverified claims. No redirects, cookies, query credentials, caching, credentials in logs, or arbitrary origin trust. For a successful verified personal subject, return only:
```json
{"version":1,"status":"ok","authenticated":true,"issuer":"https://organic-school-43-staging.authkit.app","subject":"canonical_provider_subject","deviceEnrolled":false,"browserBridge":"not-connected"}
```
No pairing or device actions. Bound latency/body sizes, rate-limit failures and filter logs. The gateway must fail closed if verifier config or introspection is unavailable. The client scope lifetime is capped at 15 minutes; restart requires explicit recheck and no refresh token is stored. Local sign-out removes the extension's session, not the browser's WorkOS/identity-provider cookie session; same-browser account selection and provider logout behavior remain explicit qualification gates. Do not claim global logout or real-time remote revocation for the local partition.

## Candidate assembly and verification

The separate deterministic builder `python3 scripts/build-personal-desktop.py` uses the existing desktop engine/assets/apps unchanged and overlays the personal account worker and UI entrypoint; shared OAuth/session lifecycle modules exclude synthetic diagnostic entrypoints, fixture client and device-enrollment code. No credentials or account scopes go to the renderer. In full desktop, worker-owned actions sign in, recheck, cancel, sign out and return local; the mini desktop directs account actions to the full desktop. The account worker reuses the partition router, not a second desktop or storage implementation. The isolated composition and presentation overlay deliberately preserve the byte-identical local archive; consolidate these entrypoints when the account path is qualified for the final single runtime.

The staging candidate is built/tested in CI but not uploaded as the qualified desktop artifact. In a real browser with live gateway off, check exact runtime ID/callback, account interface, blocked sign-in (no provider/network or credentials), local entry and minimal permission scope. Local unit tests cover the fixed binding, blocked activation, worker lane isolation, cancellation fencing and attach after verified sign-in. These are not a live sign-in pass. Next: qualify the real verifier endpoint, owner-controlled origin, account selection, correct canonical subject, two-profile isolation, A-to-B and B-to-A in the same installed desktop, sign-out/expiry/revocation, worker restart, permissions, popup/full synchronization, private provider sessions and local fallback. Keep the account stage gated until complete; then qualify distribution identity and final release.

## Reserved controlled-test binding (2026-12-27 update)

This supersedes the earlier proposed-host and credential state, not the live qualification gate. Dedicated gateway [commit a5a6f81c](https://github.com/Superior-MI-Labs/OpenAI-Plugin/commit/a5a6f81ce765b97a030c7d09fdfcd20998b554df) passed [gateway CI 52079756899](https://github.com/Superior-MI-Labs/OpenAI-Plugin/actions/runs/52079756899), including signed-token and simulated consent tests, exact scope and HTTP route isolation. Its separate free Render service `srv-dcochhss728c738mmolg` was reserved at the exact origin, source branch and explicit start command, auto-deploy disabled and suspended. Read-back confirms the four staging protected resources (the three previous entries and default are unchanged); the additional personal resource is `authkit_oauth_resource_01MAV918ZYZZRWMEEZS8PFHHYG`. The exact confidential verifier has one credential stored directly in this service's environment, no redirects or permissions. An unused credential from a failed clipboard transfer was revoked. The two already-qualified, distinct canonical staging subjects have been mapped privately from the previous test service without changing that service. No user email, subject value or secret is in source. Render usage read-back before reservation: 142.67/750 free hours, 3.76/5 GB included bandwidth, 46/500 included build minutes. No paid infrastructure or keep-alive.

The ordinary 0.14.0 local archive is byte-identical, and the default 0.15.0 staging builder remains closed. The separately named 0.15.1 **controlled account test** artifact is assembled by `python3 scripts/build-personal-desktop.py --controlled-test`; it is not the release or a new installation identity. The builder checks exact registered service/resource IDs and qualified gateway commit. It permits only the exact staging metadata preflight, then the reviewed PKCE and canonical receipt path if the independently operated gateway is enabled within its 30-minute interval. A closed host or mismatched response cannot launch OAuth or open an account partition. CI loads the controlled test archive with external DNS/network disabled to qualify failure and explicit local fallback. Producing the artifact does not launch the gateway, authenticate anyone, qualify real account switching or release a production extension. No remote app, device or browser privileges. See [operator live-test instructions](PERSONAL-DESKTOP-LIVE-TEST.md).
