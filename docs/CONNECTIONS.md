# Connections foundation — approved next focus (2026-12-23)

> **2026-12-26 scope update:** The [core V1 roadmap](ROADMAP.md) now governs development. This integration plan is preserved for later remote authority and remains binding before any relevant live feature is enabled; do not activate enrollment, delegation or browser/device capabilities as part of core work.


This is a subordinate plan for priorities 2–4 of the [master roadmap](ROADMAP.md). Local inventory is an early foundation, not acceptance of the Connection Center or authorization milestones.

## Mission lock

Evolve the independent, locally packaged browser extension into the trusted user-facing control plane for Superior MI applications and authorized connections. The mini-desktop and expanded local desktop stay our own extension UI. Sign-in, per-installation enrollment, endpoint discovery/selection and bounded delegation are the next phase. Existing Superior MI account identity and gateway contracts are reused at explicit service boundaries; the website is neither embedded nor required at runtime, and its source/build is not imported. Do not restore cross-repo desktop architecture. No application migration, generic remote executor or new identity provider is authorized by this phase.

## Ownership

- Platform / existing managed WorkOS identity: authoritative account identity and verified client/resource contexts, not matching email strings. The approved candidate principal is the trusted provider environment plus independently verified provider user ID. Do not invent a second identity table or token issuer.
- Extension: local installation, browser-profile endpoints, installed application capabilities, local grant checks, user-visible permissions and approvals. Popup and full desktop are views of one installation, not two devices.
- DCI companion: separately enrolled native instance, local native authority and explicit capability checks; browser presence is not evidence that a native companion is installed.
- Gateway: authenticated device registration, proof-of-possession, presence, exact endpoint routing, grant/revocation enforcement and audit; no broadcasting to all devices or tabs.
- AI connector: independently verified delegated identity and narrow requests; it cannot create its own grants or send arbitrary code.

## Historical implementation checkpoint 0.6.1

The read-only Connections placeholder was retired in the 0.14.2/0.16.3 candidate; the stable inventory is retained, System Health projects redacted status, and actual account state belongs exclusively to the Session Manager/worker router. A future Connections application will be developed only when real integration contracts exist.

The system Connections app is read-only. The existing serialized worker creates a random UUID v4 once per browser profile in `smi.connections.installation.v1` after successful local framework initialization. The local record is separate from portable desktop/app state and never accepted from legacy data, a UI message, an email or a remote caller. Multiple views share it; storage absence creates a new identity, while malformed/unsupported data or a write failure reports unavailable without replacing the invalid record or blocking the desktop. No raw account ID, fingerprint, device name, token, private key, permissions, or remote device data is read or stored. The ID is public inventory metadata, not a credential, proof of possession, or enrolled device. Copying a browser profile could copy it. Future enrollment must independently establish key possession and ownership and handle duplicates. A user clearing site/extension data or reinstalling with discarded storage creates a new local identity.

The account, enrollment, native companion and AI states are explicitly inactive. There is no sign-in action or simulated successful connection, no host access, no service URL, no new MV3 permissions, and no network transport. Existing desktop features remain available locally. No persistent remote target identifiers or browser tab records are collected.

See [account qualification](ACCOUNT-QUALIFICATION.md) and [clean cutover](LEGACY-CUTOVER.md) for the migration candidate, separate qualification-only callback/client/resource and remaining live operator tests. The old client is not an operational dependency.

## Ordered qualification gates

1. **Local foundation:** generated identity, independent durable record, protected Connection Center, cross-view/restart persistence and fail-closed storage. Branch artifact only.
2. **Verified account:** recheck the live managed identity contracts and exact deployed revisions; complete remaining P3a identity/consent/membership/recovery gates through the new isolated staging client with the Platform owner before enabling enrollment; never modify the primary client or shared allowlist to run the reciprocal test. Use approved provider OAuth with PKCE/state, exact redirects and client/resource bindings; no credential forwarding. Expose honest disconnected, verified, expired and revoked status. Local desktop remains usable without network; the local pause is not account authentication.
3. **Installation enrollment:** coordinated P3b design and tests for explicit account-controlled registration with proof of possession, narrowly scoped/renewable installation lease, revocation and account switch cleanup. A browser profile is distinct even on one computer; pairing a native companion is separate and explicit.
4. **Discovery and targeting:** list only authorized installations, their availability, then eligible browser/window/tab or native capability targets as granted. Browser tab IDs are ephemeral and scoped to the installation/browser session; reacquire and check expected context at action time. A closed/replaced target fails rather than selecting another. Browser and native targets remain separate. Never infer remote availability just from local identity.
5. **Delegation:** require verified requesting identity and explicit user-backed grant for the exact action/capability and installation; enforce both remote grant and local owner/permission checks, expiry, replay prevention, cancellation, and revocation. Higher-risk actions require specific local approval. Start with a narrow non-privileged end-to-end probe. No unbounded remote access, arbitrary page scripts, unattended terminal, or generic execution. Qualify deny cases and account/target isolation before any real privileged application.
6. **Release review:** test multiple browsers/profiles, distinct accounts and devices, concurrent views, offline/stale/revoked state, reconnects and restart. No deployment/production migration without release review.

## Existing contract evidence (read-only audit)

Pinned Platform main `1764be854dec350ef5a42cadf28adc815ea501de` contains [P3a qualification](https://github.com/Superior-MI-Labs/Superior-MI-Platform/blob/1764be854dec350ef5a42cadf28adc815ea501de/docs/P3A-QUALIFICATION.md) and [delegated authorization](https://github.com/Superior-MI-Labs/Superior-MI-Platform/blob/1764be854dec350ef5a42cadf28adc815ea501de/docs/DELEGATED-AUTHORIZATION.md). Both controlled accounts have matched across live clients, but reciprocal denial/recovery, consent/membership and durable enrollment remain open. Cross-client identity is not domain or device authority. The pinned Plugin main `9a12ff5cfbb285e2c32b3ce250f9b3c53ee42a57` documents a [synthetic bridge pilot](https://github.com/Superior-MI-Labs/OpenAI-Plugin/blob/9a12ff5cfbb285e2c32b3ce250f9b3c53ee42a57/docs/BRIDGE.md), not general remote dispatch. Stable extension main `0e0289a48c845fdcfc34ce56069653e29c1f5ee4` is separate. Coordinate any live test window or contract change across owners before activating it. No changes to these other repositories or hosted services in 0.6.1.
