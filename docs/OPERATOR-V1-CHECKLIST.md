# V1 operator qualification — two independent gates

This runbook is for the approved standalone desktop engine. It does not
activate the account fixture, change a production account or qualify live sign-in.
The legacy extension, Hub and existing plugin remain independent and untouched.

## A. Manual desktop usability (operator checklist submitted)

Use the exact 0.13.0 local development candidate:
[CI artifact 17954776977](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52056424138/artifacts/17954776977).
This is not V1.0 or a login-enabled build. Extract the outer Actions artifact,
then the inner extension ZIP. The receipt and [install/upgrade instructions](INSTALL-UPGRADE.md)
describe verifying the archive. Expected SHA-256:
`616906ded409e0becde0479c988add96a60ed002755f2793d9cd8fdf197b56a0`.

Load unpacked from its manifest folder in a new normal Chromium/Vivaldi
profile. Do not replace the legacy extension or an existing development folder.
Pin the extension; start with local entry. Do a small interaction-focused pass:

1. Click the toolbar action, open Workspace and Apps, use Expand, and confirm
   the full extension-local tab retains the same workspace. Minimize/restore
   and switch windows repeatedly; taskbar positions stay stable.
2. Move, resize, maximize, restore and tile windows. Create and switch virtual
   desktops, then restart the test browser and verify layout persistence.
3. Change theme and a custom color. Adjust text size, including at a narrow
   viewport. Confirm readable labels, scrolling, keyboard navigation, visible
   focus and the ability to close or restore windows.
4. Open the catalog, install/enable Window Lab if absent, increment its
   counter, minimize/restore, disable and re-enable, and verify the app state
   behaves as described. A deliberate uninstall may remove its data; use only
   disposable test data.
5. Inspect System Health; pause and resume local access and return to welcome.
   Optionally export a local configuration backup, change a theme, preview and
   restore. Do not corrupt or reset a real profile for testing.

Return individual pass/fail/observations, browser/version and anything that
feels awkward. No account details, private backup, raw logs or credentials.
A successful manual desktop pass does not qualify account or final release
regression. There is no need to test actual login in this package.

Operator submitted all seven checks in the chat checklist as checked, with no reported defects. The submission is recorded against the requested 0.13.0 candidate in [release qualification](RELEASE-QUALIFICATION.md); it did not provide independent artifact/version confirmation or a dedicated accessibility assessment. Remaining detailed items are reserved for final integrated acceptance, not a reason to ask the operator to repeat the local pass.

## B. Isolated live identity window (historical activation runbook; operator pass recorded)

Read-only inventory reconciled after the 0.13.0 evidence checkpoint:

- Render workspace Superior-MI-Technologies now contains
  [superior-mi-rebuild-qualification](https://dashboard.render.com/web/srv-dco386uc6qcc73eufv10),
  a free web service reserved for `qualification/rebuild-identity` in
  OpenAI-Plugin; auto-deploy off, explicit staging start command, suspended.
  Its initial build was canceled; no deployed verification is claimed. Only
  `SMI_REBUILD_QUALIFICATION_ORIGIN` and
  `SMI_REBUILD_INTROSPECTION_CLIENT_ID` are present as direct environment
  variable names; values and any linked environment groups were not read.
- WorkOS Staging holds the separate public fixture client and the confidential
  first-party **Superior MI Rebuild Qualification Verifier (Staging)**
  `client_01MAT52PCCCQGVMSVJ027V1S2D`. The verifier has zero credentials,
  redirect URIs and app permissions. Existing protected resources are unchanged;
  the isolated qualification resource is not yet registered.
- The latest reviewed gateway revision
  `23f0ed154f9a0c3e25642638f822f5a0f176ba09` explicitly pins the staged
  service and verifier. [CI 52014762239](https://github.com/Superior-MI-Labs/OpenAI-Plugin/actions/runs/52014762239)
  passed; this is not live provider verification.

### Operator prerequisite

1. Open the Render workspace Billing page and check remaining free instance
   hours, bandwidth and build pipeline minutes. Confirm adequate allowance for
   one short staging build and a maximum 30-minute test, without new costs or
   starving existing services.
2. In the [WorkOS Dashboard](https://dashboard.workos.com/), choose the
   **Staging** environment and locate the exact verifier application above.
   Generate one dedicated client secret (not the public extension client and
   not the existing Hub or plugin credential). Copy it directly from the
   provider UI into the isolated Render service's Environment settings as
   `SMI_REBUILD_INTROSPECTION_CLIENT_SECRET`. Choose **Save only**; if not
   available, stop before triggering a deploy. Leave the service suspended.
   Never paste the credential into chat, source, a screenshot or a shared
   environment group. No secret value is needed by the developer assistant.
3. Report only: secret configured yes/no, quota headroom, and readiness to
   use two controlled staging accounts. The developer independently maps their
   canonical subject IDs under the dedicated test policy; do not use labels
   or email alone as evidence of successful authentication.

Sources: [WorkOS client secrets](https://workos.com/docs/reference/workos-connect/applications/client-secrets),
[Render environment variables](https://render.com/docs/configure-environment-variables),
[Render billing usage](https://render.com/docs/render-dashboard#manage-billing).

Credential setup follow-up (operator authorized): Render Billing showed 142.67/750 included free instance hours, 3.76/5 GB included bandwidth and 45/500 build pipeline minutes used. This leaves approximately 607.33 hours, 1.24 GB and 455 minutes as of the check. The workspace has existing unbilled service charges, so this is quota headroom, not a promise of zero cost. The isolated free service remains suspended and auto-deploy is off.

A dedicated WorkOS Staging verifier credential was generated and saved directly into the isolated service under `SMI_REBUILD_INTROSPECTION_CLIENT_SECRET`. The configured field was matched to the provider-generated value before save; Render read-back now lists that key, the verifier ID and origin. No secret value was printed, committed or included in evidence. An initial clipboard-copy attempt generated an unused credential; it was never saved or used. The unused credential was subsequently revoked with operator approval; read-back shows exactly one credential, the successfully configured replacement. No deployment, live provider verification, user consent change or production modification occurred during credential setup.

Follow-up staging preparation: registered only the exact resource `https://superior-mi-rebuild-qualification.onrender.com/companion-rebuild-qualification`, with the two original protected resources and default unchanged on read-back. Confirmed the public client still has exactly the registered callback, no credentials and no app permissions. Matched two distinct previously used, email-verified staging user records to canonical provider subjects; saved their case A/B bindings only in the dedicated service, plus `SMI_REBUILD_QUALIFICATION_ENABLED=disabled`, with no deploy. Case labels are independent of fixture claims; account names and email addresses are not proof of authentication. No raw subject values are retained in the repository. The service still reports suspended, free and auto-deploy disabled.

The standalone operator fixture was built from the exact qualified 0.13.0 source (all eight build inputs matched the Git blobs at `f877f60ffbfef09edb2ceaf31c62ce204a1dd610`). It contains only the seven audited fixture files and no credentials. SHA-256: `2e3192cccf328b412000abe2f4064b038f13b8a4aecf1a7398b56e5302483b6c`. The archive is a private operator artifact, not the desktop package or a V1 release.

Preparation only: extract the fixture into its own folder, load unpacked in two separate new normal browser profiles, and confirm its identity-ready page. The same fixture ID is expected but storage and provider sessions must be independent. Keep both old and development desktop extensions disabled in these test profiles; do not uninstall them from any real profile. Do not click Run until the developer explicitly confirms the test window is open. After a verified deployment, choose the assigned A/B case in each profile and sign in using only the corresponding controlled account. Send only the displayed case-match/mismatch outcome (or error); no token, subject ID, secret or provider page screenshot.

Next: coordinate the prepared profiles, recheck quota and exact configuration, then open the bounded live window. The actual provider verification remains open; no token or consent was created in this preparation.

### Developer activation (after those prerequisites)

Recheck exact configuration without pulling credential values into logs.
Read back the already registered exact resource and confirm original resource IDs/default.
Confirm the two pre-mapped staging subjects are the intended accounts; configure a bounded
deadline and explicit enablement for the pinned gateway revision. Verify
service metadata, unauthenticated and wrong-binding denial and independent
account assignments. Supply the coordinated A/B activation instruction only after the window is ready; the fixture may be installed independently beforehand with no network activity.
Do not reuse old credentials, require a private window, enroll devices, or
change global login/consent. Close/suspend the test service promptly when done
or on failure. Follow [account qualification](ACCOUNT-QUALIFICATION.md)
and [gateway review](https://github.com/Superior-MI-Labs/OpenAI-Plugin/blob/23f0ed154f9a0c3e25642638f822f5a0f176ba09/docs/REBUILD-QUALIFICATION.md);
no live account gate or V1 claim until independently verified both ways.

### 2026-12-27 completion and cleanup

The renewed bounded window was deployed on the exact gateway revision; the operator reported both A/B fixtures passed in Vivaldi and Chrome. The audited fixture verifies both the matching account case and explicit authenticated opposite-account denial. No individual browser receipt or matching Render request log was independently captured, so this is recorded as an operator-reported pass, not a server-observed event. The dedicated service was suspended, and its next startup is disabled. See the [account qualification checkpoint](ACCOUNT-QUALIFICATION.md#2026-12-27--isolated-live-account-qualification) for the exact deployment and remaining installed-desktop gate. No further operator fixture retry is needed absent contradictory evidence or an actual regression. This is not a V1 release acceptance.
