# Actual desktop account qualification, controlled staging only

This is **not** V1.0. Do not install into a profile containing the same staging unpacked ID until the old test candidate is removed or disabled. Existing local 0.14.0 development archive and legacy release are separate and need not be removed. If testing a clean profile, disable the legacy extension for clarity.

## Before opening the live window

1. Download the exact successful CI artifact named `superior-mi-desktop-controlled-account-test-<commit>`, not the qualified local development archive. Unzip the artifact and extract its contained `superior-mi-desktop-account-test.zip` into a dedicated directory. Check the integrity receipt against the inner ZIP and source commit. Loaded unpacked ID must be `koibgedlmiccjjjoccjeabhppokdhkpo`, display name Superior MI Desktop (Controlled Account Test), version 0.15.1.
2. Prepare independent normal Chrome and Vivaldi test profiles, signed into the intended test accounts when the provider prompts. Use the exact previous A/B accounts. No passwords or tokens in chat, screenshots, or repository. The extension is expected to show account sign-in in the full desktop. Do not start sign-in until the operator has opened the timed gateway.
3. Operator: confirm exact qualified gateway commit/service settings, secret and distinct-subject allowlist configured, free-tier quota headroom, and that both profiles are ready. Resume and configure the isolated gateway with explicit enabled state and deadline no more than 30 minutes from actual process startup; monitor exact deploy, check HTTPS health, metadata JSON, missing credential 401 and unrelated route rejection. No existing services are changed. Never enable this test artifact against an arbitrary host or live production service.

## Actual desktop checks

- A and B in separate normal profiles: open extension mini desktop, expand, sign in from full desktop. Provider account picker must show intended account and the account workspace must open. Record only pass/fail and browser; do not publish identity data.
- Set visually different harmless appearance/layout preferences in A and B. Confirm same-profile mini and full desktop follow the active workspace; no previous local workspace data is imported. Leave known prior local-theme marker intact.
- Sign out in A. Both mini and full must lock. Explicit local access must restore the prior local workspace. Reopen and sign in again; A's account settings must persist. Do the reciprocal check in B.
- Within the *same browser profile and same installed test extension*, explicitly switch from A to B and back using the provider's account selection controls. If the identity provider silently reuses A, record failure, do not assume B. Confirm B starts with its own partition and A's marker returns only with A. Confirm B's own marker persists when reselecting B. This is important beyond separate-browser isolation.
- During the test, verify explicit session recheck/lock after worker restart, cancellation of provider popup, invalid/expired session and explicit local fallback. Verify no stale account window remains visible after sign-out. No credential or canonical subject should appear in the UI or screenshots. Local sign-out is not global WorkOS logout; verify provider account selection independently.
- Operator: suspend the isolated service and disable its activation setting when done, document outcomes (including any partial/unavailable result). No change to primary connector, other resources or consents. No actual production identity qualified by this test.

Final account milestone remains open until this exact installed-runtime qualification passes. Release and production signed distribution remain separate.
