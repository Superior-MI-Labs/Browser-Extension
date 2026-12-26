# Browser Extension — master development roadmap

Approved development priorities, retained 2026-12-23. This is the governing order for the independent extension rebuild. The [Connections plan](CONNECTIONS.md) elaborates priorities 2–4; it does not replace this roadmap. Complete each prerequisite before enabling dependent authority. Small local UI/inventory prototypes may be built early, but do not qualify the later milestone by themselves.

| Priority | Development focus | Acceptance checkpoint |
| --- | --- | --- |
| 1 | Framework hardening and developer documentation | One authoritative worker, deterministic app/window/storage lifecycle, failure/recovery tests, exact package boundary, documented app contract and browser-qualified artifact. Continue hardening throughout later integrations. |
| 2 | Account identity, device registration and connection security | Existing identity provider and verified client/resource binding; cross-account isolation, consent/revocation/membership and recovery qualification; explicit proof-of-possession enrollment and account-switch cleanup. See Connections gates 2–3. |
| 3 | Connection Center application | A real account and authorized installation inventory, explicit target selection, honest offline/revoked/unavailable states; controls call the owning services. Local read-only prototype is qualified, not a completed remote Connection Center. |
| 4 | Capability authorization and activity auditing | Exact capability/installation/target grants, independent local and gateway checks, replay resistance, expiry, cancellation, revocation and bounded, privacy-conscious audit evidence. Non-privileged end-to-end qualification before enabling a real capability. |
| 5 | Migrate and qualify existing browser capabilities | Inventory the old package and decide retain/replace/retire with the owner; migrate individually as packaged apps/services with least privilege, denied-case/regression tests, target isolation and cleanup. |
| 6 | Shield application migration | Self-contained browser protection app; reconcile permissions, user controls, rules lifecycle and regression/negative qualification. Not a website feature and not part of the framework core. |
| 7 | DCI integration | Separately enrolled native companion and explicit capability/target selection. Verify local authority, trusted transport, user approval, loss of connectivity, cancellation/revocation and installed-device acceptance. No generic remote executor. |
| 8 | Production distribution and updates | Browser-approved signed distribution/update path, versioned data migration and rollback, release regression/security/accessibility and actual user browser acceptance. Preserve current stable main until approved replacement qualifies. |

## Current checkpoint

- 0.6.0: core framework, Chromium package and browser restart qualification passed on isolated rebuild.
- 0.6.1: local installation inventory and read-only Connections utility qualified on exact commit `6c8be80de3d601af6a060a0c64524216a2ec0e49` ([CI](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/51451187353)). No live account, enrollment, delegation or transport.
- 0.6.2: framework failure handling and developer guide qualified at exact commit `5d432bca9637b94c10a143e92c19251e1a6bef92` ([CI](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/51454918747)). Priority 1 baseline qualified; continue hardening throughout.
- Priority 2: [account qualification](ACCOUNT-QUALIFICATION.md) prepares the existing stable account-session candidate outside the shipped package and identifies the remaining live identity gates. No live account feature yet.
- 2026-12-26: the account-session candidate at exact commit `e0ebd1426e66cedb6673992c94d8580a80108074` passed 42 unit tests and packaged Chromium qualification ([CI](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/51456541376)). Version remains 0.6.2; packaged runtime unchanged. Operator reports successful primary-account preflight using the existing extension; actual installed version/profile and canonical principal were not independently observed in this checkpoint. This is not a reciprocal isolation or consent test. See [account evidence](ACCOUNT-QUALIFICATION.md).
- Historical testing reconciliation: Dec 11 organization records substantiate legacy-client consent credential invalidation, reauthorization and primary restoration. Reciprocal A denial during B-only diagnostic mode, applicable membership/context and any required management-record evidence remain unqualified; do not unnecessarily redo completed tests. [Evidence](ACCOUNT-QUALIFICATION.md).
- Account-session recovery candidate: durable invalidation where storage permits, fresh-worker explicit recheck and failure isolation qualified in 50 local unit tests; no version/runtime change. Await exact-commit browser CI. See [account qualification](ACCOUNT-QUALIFICATION.md).
- Next: verify the genuinely outstanding existing identity contract gates in a coordinated operator window. The subsequent live account/enrollment work cannot be enabled until the P3a/P3b conditions qualify. Do not make changes to other repositories or live identity settings without coordination.
- Priorities 3–8 remain pending as complete milestones. Existing website and production extension are independent and unchanged.

## Version 1.0 release gates

The release target is the independent extension's mini/full desktop and packaged application framework, not a hosted Hub interface. The eight acceptance checkpoints above govern release: priority 1 has a qualified baseline; priority 2 is active; priority 3 has a local prototype only; priorities 4–8 are pending for this rebuild. Existing stable functionality is not evidence of migration. Complete live identity/installation authorization before enabling remote capabilities; qualify each retained application and the separately enrolled native companion; verify real browser installation, upgrade, rollback and security/accessibility acceptance before replacing stable main. A version number or count of milestones is not a measure of effort completed.

A roadmap checkpoint is not a production release authorization. Track evidence against exact commits and distinguish automated package qualification, live identity qualification, and installed-device acceptance.
