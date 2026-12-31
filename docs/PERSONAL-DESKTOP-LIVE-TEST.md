# Actual desktop account qualification, controlled staging only

## Ongoing development from 0.37.0

The paired Platform build supports a separate development mode for two
enrolled accounts. Use this build only with that mode. Its receipt pins
the reviewed gateway revision and CI run. This remains a development ZIP.
The older 30-minute procedure below is for disposable qualification only.

Require a verified recovery record on the persistent disk, matching ledger
and checkpoint, and a successful closed startup check before first use.
Never reconstruct a missing record from the databases on restart. On later
restarts, verify the current state automatically. Use the same extension ID
and account origin, without granting extra browser permissions.

1. In each browser, select Remember and sign in with the enrolled account.
   Verify the chosen account and its own theme. Switch accounts and verify
   that the choice for the next account was honored.
2. Close every Desktop view normally. Exit the browser, then reopen the
   same profile and use the toolbar first. After more than 30 minutes away,
   expect the remembered account after a successful online check. With
   Remember off, expect the sign-in screen. An interrupted view can lock.
3. Sign out separately in each browser. Verify the provider sessions are
   revoked and no cleanup job remains. Record each browser result without
   storing email addresses, tokens or identifiers.

Access must be revalidated online. Idle sessions expire at 24 hours and
all sessions expire within seven days. Credential renewal is a separate
operator task. Never extend a disposable test window to enable this mode.
Run the paired recovery suite before changing either component.

### December 31 development evidence

On 0.37.0 the operator used Chrome and Vivaldi, switched accounts, restarted
both browsers and explicitly signed out. The gateway recorded two sign-ins,
two cross-account switches, two unlocks and one same-account selection
across both browsers. All seven provider sessions were revoked, both
database markers agreed and no active flow, ticket or cleanup job remained.
The aggregate events cannot establish the selected theme or which browser
renewed silently. The trial ended before the old 30-minute boundary.

The 0.38.0 candidate adds keyboard dismissal, focus restoration and
narrow-header checks. Run the exact artifact checks and keep the real
browser results separate from offline scenarios. For a short acceptance
pass, enable Remember for the next account in one profile and leave it
off in the other. Close the views normally and reopen after more than
30 minutes. Verify the remembered workspace and theme after an online
check, the other profile's signed-out screen and the separate local guest
workspace. Reverse the roles when qualifying the other browser. Record
unexpected prompts, interruptions and deliberate sign-outs separately.

## Switch and restart checks on 0.36.0

Run `python3 tests/switched_restart.py` after the first-party build, or
use the regular browser suite. Set `SMI_VIVALDI` to a Vivaldi executable
to repeat the worker scenarios there. Each run uses temporary profiles
and an offline provider. No test code enters the staging ZIP.

- In Chrome, use the real toolbar as the first view after a switch and
  restart. Confirm the selected account, its theme, and a single renewal.
  Switch back with Remember off and verify the sign-in gate on restart.
  Use the action popup to decline, accept or sign out of a full-page offer.
- In both engines, make nine process restarts. Verify separate themes,
  per-switch consent, manual lock, interruption, incomplete offers, sign-out
  and a pending revocation across restart. Inspect the actual worker storage.
  Worker checks do not establish a live provider or the Vivaldi toolbar.
- The paired recovery suite also refuses fallback after a denied renewal,
  closes both sessions on sign-out with a pending choice and checks stale
  confirmation. With the pinned 0.35.0 ZIP it exercises a signed-out account
  module rollback and return. This is not an installation downgrade test.

For one coordinated live pass, save unrelated work first. Use opposite
starting accounts in the two profiles. Do the alternate unlock checks
below together. Choose Remember for the **next** account in both final
direct switches. Close the popup and all full desktop views normally,
then exit each browser using its menu. Open the toolbar first on return.
Allow one server validation without another Google visit. An explicit lock,
sign-out or uncertain exit must still block automatic restoration. Reserve
time to sign out before cutoff. Test opt-out and destructive interruptions
in disposable profiles. Record which steps had live evidence separately.

## Toolbar recovery candidate 0.36.0 · V8

**Keep sign-in closed until a new, coordinated two-profile test.**
The previous V8 test accepted sign-in and unlock, but the small toolbar
popup kept alternating between session checking and account selection.
The full desktop could stay signed in. A tab opened at `popup.html`
did not reproduce the problem.

In the failing toolbar view, Chromium omitted the message sender's
`documentId`. The worker could not attach that workspace. The entry screen
then mistook a failed boot for a change of workspace and reloaded.
On 0.36.0 the worker gives each verified toolbar connection a distinct
view ID. Full pages keep their browser document IDs. A lost connection
hides the workspace and offers **Try again**. Only explicit dismissal with
the displayed workspace epoch can acknowledge a clean close.

After building the candidate, use the project's isolated Chromium setup
and the [0.26.0 baseline](https://github.com/Superior-MI-Labs/Browser-Extension/commit/7545a89f88d0479756d176000348938b81932e2f).
The test opens the real action popup with a simulated provider, checks
one boot per open, dismisses the popup before the full view, interrupts
a connection, retries and verifies that a lock reaches both views.
Automated results do not establish live Google sign-in.

```sh
python3 tests/first_party_browser.py /path/to/0.26.0/dist/superior-mi-desktop-first-party-test.zip
```

For the manual regression, start with the small toolbar popup in Chrome.
Use A with Remember on. After Google returns, reopen the popup, leave it
open for 10 seconds, then close and reopen it twice. Compare the account
and theme with the full desktop. Repeat in Vivaldi with B and Remember off.
Stop on repeated checking, an unexpected lock, a different account or
an unavailable view. Record the browser, step and message without account
details. Reserve time for explicit sign-out and provider reconciliation.

Keep the original profile, installation key and account workspaces.
The upgrade from V7 changes the test session keys. A V8 lock-only record requires 0.28.0 or later. Compact retry records require 0.29.0 or later. The profile stop entry requires 0.31.0. Never downgrade a profile with pending cleanup or an interrupted action. A V7 grant cannot open a V8 desktop.

Run the regular suite in the extension checkout. To exercise real gateway
HTTP and SQLite locally, use Node 24 and Python 3. Point the last command
at the separate Platform checkout at the pinned revision. It verifies the
reviewed source digests, uses only loopback and simulates the provider.

```sh
npm test
python3 -m unittest discover -s tests -p test_build_audit.py
npm run build
python3 scripts/build-staging-qualification.py
python3 scripts/build-first-party-desktop.py
node tests/paired-recovery.mjs /path/to/Superior-MI-Platform
```

Each pinned **inner ZIP** adds 24 upgrade checks. Versions 0.34.0 and
0.35.0 each add four more for interrupted closes. Use separate checkouts
of [0.28.0](https://github.com/Superior-MI-Labs/Browser-Extension/commit/f513f5d0c42d619431371cfc326e0599af447d26),
[0.29.0](https://github.com/Superior-MI-Labs/Browser-Extension/commit/4270a051ce1e04d115e36d61dd21c8d58734b583)
[0.30.0](https://github.com/Superior-MI-Labs/Browser-Extension/commit/7726ecb1436570f69e13e2a6e40256174c1fc077),
[0.31.0](https://github.com/Superior-MI-Labs/Browser-Extension/commit/7317753096a7668b83c7ea2278d73f9808ac7d2c),
[0.32.0](https://github.com/Superior-MI-Labs/Browser-Extension/commit/78346cd30f56d4902a65ae8e1d7d7f0abdfbe872),
[0.33.0](https://github.com/Superior-MI-Labs/Browser-Extension/commit/b869aa4a6b62054c0b7010b607f4298651328361),
[0.34.0](https://github.com/Superior-MI-Labs/Browser-Extension/commit/8af7fd90475accceb42a5aef390f44f142aa0e6b),
and [0.35.0](https://github.com/Superior-MI-Labs/Browser-Extension/commit/3c2378b670c9cfefe3c9044e0769f4597b188581)
with the same build commands above. The runner verifies the SHA-256
before extraction. It loads the previous account modules on the same
isolated profile, then switches to the current ones. Half of the cases
clear session storage. The other half simulate a worker replacement
with storage intact.

```sh
node tests/paired-recovery.mjs /path/to/Superior-MI-Platform \
  /path/to/0.28.0/dist/superior-mi-desktop-first-party-test.zip \
  /path/to/0.29.0/dist/superior-mi-desktop-first-party-test.zip \
  /path/to/0.30.0/dist/superior-mi-desktop-first-party-test.zip \
  /path/to/0.31.0/dist/superior-mi-desktop-first-party-test.zip \
  /path/to/0.32.0/dist/superior-mi-desktop-first-party-test.zip \
  /path/to/0.33.0/dist/superior-mi-desktop-first-party-test.zip \
  /path/to/0.34.0/dist/superior-mi-desktop-first-party-test.zip \
  /path/to/0.35.0/dist/superior-mi-desktop-first-party-test.zip
```

To repeat the same matrix with the checkpoint outside the restored
directory, add `--retained` directly after the Platform path. The runner
uses brand-new disposable directories for each test. The 24 additional
cases cover an older application backup with a current checkpoint, both
server files restored with an external stop record, and failure or
reconciliation when the record is lost. The test controller models the
operator and keeps the record out of the copied files. The hosted
launcher still uses adjacent files.

```sh
node tests/paired-recovery.mjs /path/to/Superior-MI-Platform --retained \
  /path/to/0.28.0/dist/superior-mi-desktop-first-party-test.zip \
  /path/to/0.29.0/dist/superior-mi-desktop-first-party-test.zip \
  /path/to/0.30.0/dist/superior-mi-desktop-first-party-test.zip \
  /path/to/0.31.0/dist/superior-mi-desktop-first-party-test.zip \
  /path/to/0.32.0/dist/superior-mi-desktop-first-party-test.zip \
  /path/to/0.33.0/dist/superior-mi-desktop-first-party-test.zip \
  /path/to/0.34.0/dist/superior-mi-desktop-first-party-test.zip \
  /path/to/0.35.0/dist/superior-mi-desktop-first-party-test.zip
```

### PostgreSQL recovery

Use Node 24, Python 3 and local PostgreSQL server binaries as a non-root
user. Check out [Platform 3b45944](https://github.com/Superior-MI-Labs/Superior-MI-Platform/commit/3b459441d83dc43b770d7e7140edd924308803f5).
Build the candidate above. From the extension checkout, run the following
with the actual Platform path. To include all eight upgrade builds, append
the same eight ZIP paths as in the preceding command.

```sh
platform=/path/to/Superior-MI-Platform
pg="$platform/experiments/desktop-auth/postgres"
npm ci --prefix "$pg" --ignore-scripts --no-audit --no-fund
bash "$pg/disposable.sh" node tests/paired-recovery.mjs "$platform" --postgres --release-check
```

The wrapper starts and removes a private loopback cluster with temporary
credentials. Do not supply a database URL. Each case uses a fresh schema
and a checkpoint in a separate temporary directory. The runner checks
both extra module digests and the dependency manifests before importing
the test driver. Use exactly one backend per invocation. The PostgreSQL
matrix adds eight cases pairing a stale browser and an older database
after sign-out, switch, pending revocation and lost replies, with both
Remember choices. The simultaneous rollback of both SQLite files and the
offline stop record are specific to the retained SQLite matrix.

This command uses a local checkpoint. The [hosted storage trial](ACCOUNT-QUALIFICATION.md#hosted-postgresql-trial)
and [HTTP restart trial](ACCOUNT-QUALIFICATION.md#hosted-http-restart-trial)
used two database projects and a simulated identity provider. Both trials
are closed. Keep the interactive service suspended. Read the [storage plan](STORAGE-AND-CONNECTIONS.md)
and [closed gateway build instructions](https://github.com/Superior-MI-Labs/Superior-MI-Platform/blob/3b459441d83dc43b770d7e7140edd924308803f5/experiments/desktop-auth/README.md#closed-interactive-gateway).
Review the [local rotation checks](ACCOUNT-QUALIFICATION.md#gateway-credential-rotation)
and the [closed hosted trial](ACCOUNT-QUALIFICATION.md#hosted-rotation-and-retirement).
The rotation runner had no real provider or interactive sign-in route.
Never reuse a previous trial window, database login, key or installation
fixture. The new gateway refuses older windows missing the original seed.

The [independent hosted exercise](ACCOUNT-QUALIFICATION.md#independent-hosted-recovery)
used a dedicated QA disk with synthetic identities. Never move its
receipt or credentials to the account host. The extension matrix
does not exercise the independent recovery file.
For the [coordinated restore check](ACCOUNT-QUALIFICATION.md#coordinated-database-recovery),
run the following from the same shell.

```sh
bash "$pg/disposable.sh" node --test "$pg"/*.test.mjs
bash "$pg/disposable.sh" node --test "$pg/http-restart.check.mjs"
```

An enabled interactive gateway requires `SMI_FIRST_PARTY_RECOVERY_FILE`.
Follow the [provisioning instructions](https://github.com/Superior-MI-Labs/Superior-MI-Platform/blob/3b459441d83dc43b770d7e7140edd924308803f5/experiments/desktop-auth/postgres/README.md#recovering-both-postgresql-databases) for a fresh storage
generation. Never create the file from restored data. Verify independent
key and file custody, operator recovery and both dependency installations
on the host before a separately authorized provider window.

### Shared recovery coverage

The paired runner checks the gateway and CI pins, six shared module digests
and the ZIP receipt. Its 157 base scenarios cover stale browser and database
copies, dropped replies, restart during provider outages, retry timing,
consent, sign-out, themes, clock changes, delayed wakeups and simultaneous
storage and gateway failures, browser exit before repair and lost provider replies.
It runs independently of the build and Chromium workflow. The separate
Chromium test uses a simulated outage at browser restart and checks that
both surfaces hide the workspace until a single reconnect succeeds.
Another disposable profile rejects selection writes during lock and
sign-out and checks that neither restart silently renews the session.
The expiry checks use short synthetic grants and real Chromium alarms.
They inspect both storage areas and both surfaces before and after expiry.
The combined outage test blocks disk writes and removal, stops the worker,
allows disk recovery before exiting the browser, then verifies that
server sign-out can be retried without opening a desktop.
The abrupt exit variant also blocks session writes and removal. It closes
the disposable browser before recovery, reopens it with the failure still
active and checks the profile stop entry before and after local repair.
See [the browser results](ACCOUNT-QUALIFICATION.md#v8-restart-before-storage-recovery-0310)
and [the server restore tests](ACCOUNT-QUALIFICATION.md#v8-retained-checkpoint-qualification).
See [planned backup recovery](ACCOUNT-QUALIFICATION.md#v8-planned-backup-recovery)
for the limits of the simulated operator. Do not run
backup substitution, failure injection or reset exercises on hosted data.
The [0.32.0 tests](ACCOUNT-QUALIFICATION.md#v8-unsaved-lock-and-sign-out-0320)
also refuse the profile backup, restart the worker while writes still fail
and check both views before and after Retry saving. Verify the receipt
against the unchanged gateway revision.
Review [evidence and limits](ACCOUNT-QUALIFICATION.md#v8-recovery-candidate-0270)
and the [storage interruption checks](ACCOUNT-QUALIFICATION.md#v8-storage-interruption-candidate-0280)
before considering live qualification. Never simulate data loss on a
hosted service or a user's installation.

### Gateway shutdown regression

For a focused rerun use the same builds and pinned checkout as above.
The test pauses the simulated provider inside an active request, starts
shutdown, returns a reply and restarts from the same data. The retained
variant requires a successful stop before taking the external record.
Expect 16 passes per command. The extended paired suites include these
checks. See [results and limits](ACCOUNT-QUALIFICATION.md#v8-gateway-shutdown-with-0340).

```sh
node --test-name-pattern='drain ' tests/paired-recovery.mjs /path/to/Superior-MI-Platform
node --test-name-pattern='drain ' tests/paired-recovery.mjs /path/to/Superior-MI-Platform --retained
```

### Restart privacy release check

Run this additional check in both layouts. Only use the pinned Platform
checkout and disposable profiles. The normal development run does not
include this release requirement.

```sh
node --test-name-pattern='release privacy' tests/paired-recovery.mjs /path/to/Superior-MI-Platform --release-check
node --test-name-pattern='release privacy' tests/paired-recovery.mjs /path/to/Superior-MI-Platform --retained --release-check
```

Require 24 passes and zero failures per command. A workspace, identity
or automatic gateway request after an interrupted stop fails the check.
The [0.34.0 protective lock](ACCOUNT-QUALIFICATION.md#v8-protective-lock-0340)
passed this isolated check in both layouts. Repeat it on the release
candidate. Keep the operator installations untouched.

## Prior 0.26.0 observations · two enrolled Google accounts only

**Both windows closed on December 30, 2026. Manual testing is paused.**
Carry forward the reported toolbar sign-in, unchanged-choice and cancellation
results for Chrome and Vivaldi. In a focused alternate unlock check, the
desktop stayed closed and the unanswered provider session was revoked
after two minutes. See the [second trial](ACCOUNT-QUALIFICATION.md#second-live-trial-on-december-30-2026)
for the limits of these observations. Run repeatable checks in isolation.
Do not reopen staging for automated tests.

### Before any future V8 live window

Keep both profiles, extension identity, installation keys, Google sessions and workspace data. Never clear browser data. Check the [account evidence](ACCOUNT-QUALIFICATION.md) and exact 0.36.0 ZIP receipt. For an approved unpacked update, check that Developer mode is on, replace the files in the original directory and explicitly reload this extension on the Extensions page before opening either view. If the browser blocks it, stop and record the reason. If the update warning persists, stop and keep the installation intact. Reconcile any outstanding provider cleanup separately. Wait for a coordinated live test with the operator ready in both browsers. Limit any approved window to 30 minutes and the two enrolled profiles. Read `gatewayCommit` and `gatewayCI` from the [binding at the tested extension revision](../qualification/first-party-desktop-binding.json). Require an identical pair in the build receipt. Confirm that the workflow passed on that commit, that the deployment is the same commit, and that health, V8 metadata, ledger generation and cutoff are correct. Stop on any discrepancy. The prior V7 manual results are historical evidence only.

Stop at the first unexpected result and proceed to cleanup. Record browser, alias, step, time and sanitized outcome. Keep credentials, callback URLs, email addresses and provider identifiers out of reports. An unavailable Google choice is a separate observation from a gateway rejection.

#### Check interrupted attempts

Follow the [interrupted sign-in procedure](ACCOUNT-QUALIFICATION.md#v8-interrupted-provider-exchange).
A failed verification setup sends no sign-in code. A provider review warning,
unexplained difference between started exchanges and committed tickets,
or missing evidence requires separate reconciliation. Do not infer a
provider logout from a closed desktop, an expired test window or an empty
log. Never guess which session to end. Preserve only aggregate results.

### Browser checklist

Step 1 has operator evidence. The original unlock in step 2 has operator
and aggregate server evidence. An explicit decline in both browsers, the
post-expiry interface in step 3 and steps 4–7 still need live evidence.
For any future live check, verify the displayed original account before
locking and correlate each choice with the gateway before moving on.

Use Chrome with A and Remember on, Vivaldi with B and Remember off. Start from the toolbar, reopen the popup after Google and note the current account and theme in each profile. Test both directions. Browser-local themes can differ for the same account.

| Step | Action | Expected result |
| --- | --- | --- |
| 1. Cancel | From an open desktop choose Switch account, then close the chooser without choosing. Lock manually, start Unlock and close the chooser again. | The original desktop returns only while its open session remains valid. The deliberately locked desktop stays locked. |
| 2. Unlock | Unlock using the original account. Then lock and select the other account during unlock. Choose Keep desktop locked. | Original unlock requires one Google visit. The alternate shows Switch accounts? with both workspaces hidden. Decline leaves the original locked. |
| 3. Expire | Request another alternate, leave it for two minutes and reopen the popup. | The proposal is gone, no account opens, and the original can still be unlocked with fresh proof. Verify provider cleanup separately. |
| 4. Confirm | Request a fresh alternate. Open the full desktop and confirm from the other view within two minutes. | Both views show only the chosen desktop. No second chooser. Remember defaults to off for the alternate. The other browser is unchanged. |
| 5. Isolate | Set a distinct theme for the alternate and switch back. Exercise A to B to A in Chrome and B to A to B in Vivaldi. Set Remember explicitly for the final switch. | Each local account recovers its own theme. A change in one view appears in its matching view only. |
| 6. Restart | Save work first. Close both views normally before restarting each browser. Separately test a manual lock and a lost worker with a view still open. | A clean remembered restart requires server validation. An uncertain exit or manual lock requires deliberate unlock. Session-only access ends on browser exit. |
| 7. Sign out | With a pending choice, sign out in the other view. Check ordinary sign-out from both sizes. Enter guest mode and reopen both views. | The proposal and prior access disappear together. Guest has its own data. Failed server cleanup is visible and retryable. No other profile is signed out. |

### Close the window

Reserve time for explicit sign-out in both profiles before the hard cutoff. Disable and suspend only the matching staging gateway. Verify no further deployment. Separately check upstream session outcomes, including abandoned or rejected choices. Never revoke unrelated sessions. Record any unrun checks and keep release blocked until evidence is complete.

## Historical 0.25.0 · recovery passed, interaction redesign required

0.24.0 is retired. The hosted unlock route twice returned the wrong
identity after unchanged choices. V6 uses the same Google chooser through
WorkOS for sign-in, switch and unlock. Google decides which identities
appear. Do not infer enrollment or a verified account from this list.

1. Verify both upgrades in place, the 0.25.0 receipt and package identity,
   [gateway 53887a5](https://github.com/Superior-MI-Labs/Superior-MI-Platform/commit/53887a59da432248d6d8cb375c4cb3c1970ca114)
   and [gateway checks](https://github.com/Superior-MI-Labs/Superior-MI-Platform/actions/runs/52694836384).
   Only when ready, open a single 30-minute isolated V6 window for the
   two enrolled staging accounts. Verify the deployment, health and metadata.
   Do not clear browser data, remove the extension or sign out globally.
2. Start in Chrome with A, Remember checked. Confirm the active account and
   choose a harmless theme. Switch to A itself. Expect a closed return tab,
   a locked desktop with recovery options and no visible account data.
   Use Unlock desktop and deliberately choose A. If missing, use Google's
   option to enter another account if available. Confirm the correct account,
   theme and remember choice. Stop on the first unexpected result.
3. Repeat in Vivaldi with B, Remember unchecked. Check the two views stay
   isolated. Try locking and choosing the wrong account. Verify denial,
   no workspace exposure, then a successful unlock with the original
   account. Confirm both the callback and acceptance in the gateway.
4. Switch A to B to A in Chrome and B to A to B in Vivaldi. Verify the
   account and settings in each profile. Cancel a switch and restart the
   worker. Require deliberate unlock. Verify signed-out and guest isolation,
   opt-in and opt-out after browser restart, expiry and sign-out while locked.
5. Keep only aliases, step, time and sanitized outcomes. Check provider
   cleanup of exact test sessions separately from desktop logout. Never
   revoke unrelated sessions. Disable and suspend only the isolated gateway
   at the end. Record any unrun steps. No release based on fixture results.

## Historical 0.24.0 · failed unlock, retired

0.23.0 failed switching on December 30. Its live trial was stopped. Do not
reopen V4. The two enrolled test accounts used Google. This test package
requests Google selection through WorkOS on explicit sign-in and switch.
Hosted AuthKit handles fresh unlock. Neither path has passed live acceptance.

1. Verify the 0.24.0 receipt, packaged identity, exact gateway
   [e349db5](https://github.com/Superior-MI-Labs/Superior-MI-Platform/commit/e349db5e04c184bd7f8d49e70b45fda38cac68fc),
   [gateway checks](https://github.com/Superior-MI-Labs/Superior-MI-Platform/actions/runs/52690570980)
   and the same two enrolled subjects. Wait for both normal profiles to
   upgrade in place. Keep staging disabled until the operator is ready.
   Verify a single isolated V5 deployment, health and matching metadata.
   Keep the 30-minute deadline. Never clear browser data or sign out globally.
2. Start in Chrome with A and Remember checked, then Vivaldi with B unchecked.
   Stop if either browser does not offer the provider choice, displays the
   wrong account or shows a prior workspace. Check both desktop surfaces.
   Record harmless themes. Each profile keeps its own settings.
3. In Chrome, switch A to B and back to A. Repeat B to A to B in Vivaldi.
   Set the final remember policy as above. Require distinct verified accounts
   and the right theme on return. Stop on the first unexpected denial. Record
   only aliases, stage, time, picker visibility and redacted outcome.
4. Choose the same account during switch. The transient return tab should
   close, both views stay locked, and the full desktop offer unlock, another
   choice and sign-out. Cancel a switch and restart the worker. Check that
   the lock persists. Unlock requires fresh proof of the original account.
   Verify rejection of a different user and direct sign-out while locked.
5. Check browser restart with opt-in and opt-out, explicit lock across restart,
   ordinary expiry, guest isolation, targeted disposable-session revocation
   and final sign-out. Never revoke unrelated provider sessions. End the
   trial by disabling and suspending only this gateway. Record unrun steps.

Gateway callback events are distinct from committed acceptance and observed
workspace display. Never log tokens, account identifiers or callback URLs.

## Historical 0.23.0 · failed switch, retired

The failed 0.22.0 switch is recorded below. Its runbook and download are retired.
The new archive requires the V4 Platform broker at
[72febcb](https://github.com/Superior-MI-Labs/Superior-MI-Platform/commit/72febcb48369957a08fca82dbed725ed2bee43bc)
and the [gateway qualification](https://github.com/Superior-MI-Labs/Superior-MI-Platform/actions/runs/52683615437).
The same unpacked extension identity preserves existing local account partitions.
Check the exact build receipt and the two enrolled test identities before a live
trial. Keep the isolated service disabled until the operator is ready. Never use
production accounts or clear cookies to force a different provider response.

1. On Chrome, start with A and Remember selected. On Vivaldi start with B and
   Remember cleared. Use distinct harmless themes within each profile. Confirm
   both desktop surfaces. The server deadline caps both sessions at the end of
   the test window, including remembered sessions.
2. Cancel a switch. Confirm both views hide the old desktop. Restart the worker
   and confirm the screen stays locked. Unlock via fresh authentication using
   the previous account. Choosing the other identity while unlocking must fail.
3. Try switching to the account already in use. Confirm it does not count as a
   successful switch or reopen a desktop. Test deliberate unlock and direct
   sign-out from the locked screen. A rejected provider choice must leave an
   actionable retry, explicit unlock or local option without showing account data.
4. Switch A to B to A and B to A to B, checking labels locally and restoration
   of each account's theme in that profile. Give explicit consent for the next
   account each time. After browser restart verify opt-in and opt-out separately.
5. Check ordinary expiry, explicit lock across restart, sign-out, guest isolation,
   and denial after revocation of only the approved disposable session. Stop on
   any wrong identity or previous-account display. Record partial tests honestly.

Use only redacted outcomes. Stop and disable the isolated staging service at the
end of the window. A lost ledger, uncertain acceptance or unconfirmed upstream
sign-out still requires conservative recovery. Never claim live acceptance from CI.

## Historical 0.22.0 runbook (2026-12-28)

This section supersedes all older version-specific instructions below.
The independently verified 0.22.0 package is the only candidate for this
window (extension ID `koibgedlmiccjjjoccjeabhppokdhkpo`, archive SHA-256
`469f829b347feaf59cea10a2c8e49aaabd6f14959aae923dccb39dec5b8c458a`).
[Qualified artifact and receipt](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52217408953/artifacts/18018074582).
The later GPU control qualification did not change package bytes.
The previous live window expired without result; do not record a pass.
The dedicated free gateway is suspended on paired commit
`29e9a2f555db003c5cbf9b1a616ac4314401e966`, with automatic deployments off.
Do not reopen it until the operator confirms both normal test profiles
have 0.22.0 installed and are ready. Verify the exact 30-minute bounded
startup and endpoint checks under the existing qualification protocol.

### Operator sequence (use existing disposable staging A and B)

1. Verify the extension version and ID in each browser; update/reload the
   existing test unpacked extension in its existing profile and directory
   to preserve account data. Do not clear cookies/storage, use private
   profiles, or enable the retired extension. No account attempts before
   the explicit gateway-ready notice.
2. Initial entry: Chrome signs into A with Remember this browser checked;
   Vivaldi signs into B with it unchecked. Full desktop opens automatically
   after provider verification; accurate signed-in account and consistent
   mini/full desktop, no redundant confirmation or locked-workspace loop.
   Set a distinct non-sensitive theme for each account. Refresh and reopen
   each desktop/popup without losing attached state.
3. Retest same-profile switching in **each** browser with the provider's
   existing authorized staging accounts: A→B→A (Chrome), B→A→B (Vivaldi).
   Use distinct harmless theme markers per account within each browser.
   Do not expect settings to synchronize across profiles. Same-account SSO
   is not a successful switch. Verify the intended account label locally;
   share only aliases A/B and outcomes. Set Remember explicitly on each
   sign-in so the final A in Chrome is opted in and final B in Vivaldi is
   opted out. No unexpected view of a prior account during a transition.
4. Restart: fully exit and relaunch each browser, not just its window;
   reopen the extension. Chrome should restore A and its settings without
   another provider picker; Vivaldi should require an explicit sign-in
   before showing B's account desktop. Sign in to B (opt-out) again.
5. Lock: explicitly Lock desktop in each; both surfaces hide account data.
   Unlock desktop restores the verified account/settings; confirm no
   automatic unlock on a full restart after explicit lock if time permits.
6. Log out: Sign out in each and verify both surfaces return to entry,
   Sign out unavailable, restart does not restore. Continue locally must
   show only the local desktop. Return to sign-in, explicitly choose the
   other account, and confirm separate saved theme. Sign out at the end.
   Cancel a new interactive sign-in once if time permits; no delayed
   attachment. Record pending server revocation distinctly from success.

Report PASS/FAIL/NOT RUN per browser and stage, and the exact displayed
error if any (redact personal data, credentials, URLs with query strings).
Stop and report immediately on a wrong-account attachment, prior-account
data exposure, locked-loop or inability to select accounts; never workaround
by clearing cookies. No production consent revocation or account changes.
The provider denial/revocation and additional expiry gate are separate
controlled tests, not implied by the above. If a window expires, report
remaining tests NOT RUN; operator suspends and disables staging after the
window. No production release before formal qualification.

---

## Historical runbooks (do not execute older candidates)

**Live qualification blocked: 0.16.3 failed account switching and reliable restart restoration.** 0.16.5 is an internal regression candidate; do not reopen the staging window or ask the operator to repeat account tests yet. Earlier 0.15.1/0.16.1 steps are historical. The gateway is suspended and activation disabled until coordinated testing. Maintain separate profile folders and upgrade in place.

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

Prepared exact source: [d6ee25be19f33875ca5e82f763f8183f490c759e](https://github.com/Superior-MI-Labs/Browser-Extension/commit/d6ee25be19f33875ca5e82f763f8183f490c759e) / [successful Chromium CI 52080797225](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52080797225). [Download controlled account test 17964557393](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52080797225/artifacts/17964557393) (available for seven days; CI receipt inside). The dedicated gateway's closed deployment passed real HTTPS health and closed-route checks; it is now suspended to conserve resources. Both profiles must be ready before reactivating the timed window.

## Superseding correction candidate — 0.16.1 (2026-12-27)

The 0.15.1 installed desktop check did not pass. Do not reuse its artifact or reopen recording as a pass. Both browsers reportedly showed verified while locked; selected account was uncertain. The dedicated staging gateway has been suspended and activation saved as disabled. Use the exact newly qualified CI artifact when available; its installed ID remains unchanged for a staging-only in-place upgrade. Before any live window, test the candidate offline, inspect the receipt and retain separate profile folders.

In the next live window: confirm A and B open their own workspace and accurate account state; record distinct themes, popup/full continuity, A→B→A→B in the same installation (a same-account SSO message is **not** a switch), deliberate lock and explicit unlock after worker restart, sign-out and no auto-restoration, guest isolation, provider denial and expiry. For remembered-browser tests choose opt-in on one installation and opt-out on the other, fully exit/relaunch each browser; confirm fresh restoration only for the intended remembered subject and explicit sign-in otherwise. Verify no account state/credential appears in guest/exports. Test actual worker termination with an active account, restored scope and stale view denial. If the provider does not support noninteractive restoration or choosing another account, record failure and improve the provider contract, not a UI workaround. Test revocation on disposable authorized staging only through separately coordinated provider consent; preserve primary connector. No real credentials or canonical subject in evidence. See [Security Core](SECURITY-CORE.md).

Exact source ad857a57b3293075f9670424b667454431193571 passed [CI 52128054470](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52128054470). The CI ZIP and contained receipt were downloaded and verified: inner SHA-256 ad9448faf1a245f6707de18449b7c86d7bdb0136bf5240acc0da76c4a29e5a4e matches the reproducible local candidate. Real provider restoration is still unqualified; do not mark V1 or live pass.

## 0.16.1 operator result and 0.16.3 retest

The operator reported PASS for both Chrome and Vivaldi: initial sign-in, closing/reopening popup/full desktop, refresh, explicit lock and fresh verification, opt-in/non-opt-in browser restart, reciprocal account switching and theme isolation, sign-out isolation, restart after sign-out, and absence of Sign out while signed out. No raw principals, tokens or credentials were shared. **Exception:** after signing out, a subsequent interactive sign-in reused the provider session without offering account choice. **Do not mark selection fully passed.** The Connections placeholder displayed an incorrect fixed disconnected value. The dedicated staging service was suspended and activation explicitly disabled after the tests; production services and provider settings were not changed.

Next bounded live window: in each of two independent normal browser profiles, sign in to A, explicitly sign out, sign in again and select B; verify B's separate preferences, then sign out and choose A. Confirm remembered-login behavior, lock/recheck, cancellation and sign-out still work. Explicit sign-in now sends the standard provider account-selection prompt; the provider's support must be demonstrated, not assumed. The retired Connections app should no longer appear; System Session must describe account/guest mode accurately and System Health should not flag the expected staging grants as anomalous. The provider denial/revocation and final distribution gates remain separate. Do not revoke the primary production connector for any test.

Exact source `6305cb1cb6d10224811ac563f87531c3def76158` passed [CI 52134225240](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52134225240), including actual packaged Chromium and the pinned 0.12.0 in-place upgrade, 134 Node and 3 Python checks. [Controlled 0.16.3 artifact](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52134225240/artifacts/17986181116) downloaded and verified: outer digest `d3ee6b821faa0dc8b50ec2601f45d2fe9477434d0bf9dbf50bc1107c9fcd581d`, inner digest `c5ef42fef6abfa56eef314f1e9f3a80ea52b5746287b477e5f14540bffca5bcd` matches the local deterministic build and receipt. The retired app is absent. The gateway is still suspended and disabled; live account-choice retest, provider denial/revocation and final release acceptance are pending.


## 0.16.3 operator results (2026-12-27)

- Account switching: FAIL, provider returned previous account; operator could not change accounts.
- Sign out unavailable when already signed out: PASS.
- Remembered restart: Chrome asked for account choice again; Vivaldi restored login. Overall FAIL/inconsistent. The current implementation is dependent on provider browser-session behavior; no definitive browser-cookie diagnosis has been established.
- Settings did not appear to carry over; reciprocal distinct-account switching was not achieved, so account partition isolation is not newly qualified by this report.
- Other checklist items not explicitly reported: do not mark passed.

Render service suspended and activation disabled (saved only; no deployment). No account consent revoked and no production or legacy settings changed. An earlier activation failed closed due to the expiry being formatted as ISO instead of the required epoch milliseconds; corrected activation deployed the same qualified source before the operator started.

Next live test is gated on the [first-party identity remediation](DESKTOP-IDENTITY-REMEDIATION.md). Do not ask for another repetitive picker test against the old Connect authorization path.

## 0.22.0 live account-switch regression (2026-12-29 ET)

**FAIL / stop live testing.** The operator reported a rejected account switch and lockout. WorkOS staging event history confirms OAuth succeeded for both distinct identities and issued distinct sessions; the first session was revoked before the second verification completed. The second identity also appeared in earlier unsuccessful attempts and another distinct identity appeared in previously qualified attempts. A two-subject staging allowlist mismatch is a strong hypothesis, not a proven rejection reason. Do not widen the allowlist, disable validation, ask the operator to clear extension data, or record a pass. The isolated gateway is suspended with both activation flags disabled; production, the website and legacy extension remain untouched.

Gateway diagnostic candidate `f7eea74333cb10c6a54461de56ce76119f70b09e` adds finite operator-only rejection-stage diagnostics and an enrolled-account retry regression. No token, URL, account identifier or raw provider error may be logged. The tests do not establish live recovery. Before another manual test, reconcile the enrolled test account pair and qualify a two-phase account-switch lifecycle, preserving deliberate recovery of the previous independently verified account after a failed candidate. Never restore stale authority or revive explicitly logged-out sessions. Test provider refusal, cancellation, third-account rejection, browser/worker restart, both directions of the account switch, and explicit logout. Keep guest data separate. Release V1 remains blocked.
