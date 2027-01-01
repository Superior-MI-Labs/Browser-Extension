# Desktop storage and connections

Updated December 31, 2026 · [Desktop Engine roadmap](ROADMAP.md#phase-1-status)

The immediate job is to keep a remembered desktop private across a restart
and keep a signed-out desktop signed out after a restore. People should be
able to use a local desktop without connecting a cloud drive. When a person
chooses to move a file, show where it will go, who can access it and whether
another copy will remain.

## One theme file

Local 0.15.0 and account development 0.41.0 implement the local part of the
first file pilot. Open **Appearance → My themes** in the full desktop.
**Export theme** downloads the active appearance as `superior-mi-theme.json`.
The browser controls where it lands. Anyone with that file can read it.
Only the current colors and style travel. Saved names, account identifiers,
settings outside the theme, app data and session records stay out.

**Import theme** opens the file picker. Compare the previews and expand the
differences for exact values. Cancel to discard the preview. **Add to My
themes** saves a named copy in the current account or guest library. Choose
**Apply** separately. The library is shared by virtual desktops within that
workspace. Pick a different name on collision. At twelve entries, remove an
old entry separately if you want another one. If the workspace changed,
review the differences again before saving. Signing out removes the preview.
Deleting a saved theme or disconnecting an account leaves downloaded files
where you put them.

The [codec](../extension/engine/theme-file.js) accepts one JSON object with
`format` equal to `superior-mi-theme`, numeric `version` 1 and a single `theme`
object. Its complete keys are `preset`, `back`, `surface`, `title`, `accent`,
`ink`, `edge`, `gold`, `wall`, `frame`, `opacity` and `text`. Use a packaged
preset, seven six-digit hex colors, built-in wallpaper and frame values,
opacity 75–100 and text 90–125. The limit is 4096 bytes. Version 1 uses
ASCII tokens, unescaped strings and canonical JSON numbers. Key order and
indentation may vary. Reject extra or repeated keys, invalid values, links
and arbitrary CSS. Preset names and filters come from the installed catalog.
The worker validates again on confirmation, checks the desktop revision,
and writes through the existing workspace store. This keeps configuration
restore and account recovery separate from a theme transfer.

The [offline selection model](../tests/fixtures/selected-file.mjs) exercises
one possible future provider contract. The trusted side binds a confirmed
selection to a verified session, workspace, app, provider account, resource,
action, revision and deadline. Review one exact revision or create one new
copy. A changed selection requires a fresh decision. Stop queued operations
on disconnect, discard late reads, track upstream revocation separately and
check the destination after an uncertain create. The [tests](../tests/selected-file.test.mjs)
use one in-memory grant and a simulated provider. Neither ships. Real
adapters still need server-side consent, a durable grant and revocation
store covering all outstanding work, provider checks, reconciliation after
lost replies and their own multi-account tests. No provider access, automatic
sync, data backup or production changes are enabled by this work.

## Paired connection rehearsal

The [paired runner](../tests/paired-connections.mjs) now exercises the
Desktop theme format against the pinned Platform delegation model and its
encrypted transaction code. It runs on disposable data with simulated
identity and provider responses. This leaves Desktop 0.41.0, the Platform
package, the development gateway and their permissions unchanged.

| Situation | Observed behavior in the rehearsal |
| --- | --- |
| Approve a transfer | Bind one account, consent, session, workspace, app, file, revision, action and deadline. Record the approved upload digest without saving its contents. |
| Two requests race | Commit a single claim before provider contact. A crash can leave the outcome unknown. Check the destination before considering another create. |
| Disconnect | Commit local denial and a pending revocation together across the selected connection’s workspaces. Other accounts stay independent. Discard late reads. |
| Provider or receipt fails | Keep denying access through restart. Retry the same revocation only with a provider that supports exact idempotent revocation. Never retry the file transfer automatically. |
| Restore an old database | A separately retained checkpoint rejects the old state. A coordinated rollback of all evidence needs independent reconciliation. |

Run with Node 24 and a separate, verified checkout of
[Platform e12768e](https://github.com/Superior-MI-Labs/Superior-MI-Platform/tree/e12768e83373328a73a3c8d9436ae5ab5d85df04).
The runner checks source and dependency pins. From the extension root, run
the SQLite command on its own or the PostgreSQL steps on a disposable host
with local server binaries and Bash.

```sh
P=../Superior-MI-Platform
node tests/paired-connections.mjs "$P"
npm ci --ignore-scripts --prefix "$P/experiments/desktop-auth/postgres"
bash "$P/experiments/desktop-auth/postgres/disposable.sh" node tests/paired-connections.mjs "$P" --postgres
```

The paired suites are separate from normal extension CI. The expanded run
passed 21 retained SQLite and 19 PostgreSQL cases. The two additional SQLite
cases stop a child process during a create and a disconnect. Ordinary
writer restarts and stale restores run on both stores.

**Limits.** The [test journal](../tests/fixtures/file-connection.mjs)
uses one encrypted fixture record, twelve approvals, a single writer and a
single reconciliation worker. It relies on independent checkpoint retention.
It has no runtime route, real user data, reusable token, deployment migration
or final grant schema. It cannot make an external write atomic with a local
disconnect. A real adapter must establish provider account ownership,
consent binding, actual revocation scope, in-flight behavior, retry rules
and recovery with two accounts. Apply the
[Platform qualification gates](https://github.com/Superior-MI-Labs/Superior-MI-Platform/blob/e12768e83373328a73a3c8d9436ae5ab5d85df04/docs/DELEGATED-AUTHORIZATION.md#qualification-gates)
before considering a live service. Keep the account ledger and user files
separate.

### Drive-specific limits

The [local development pilot](../qualification/drive/README.md) implements
the one-file flow as a separate loopback Web application. The extension
still exports and imports local JSON with no Google credentials or new
browser permissions. Synthetic tests cover the UI and provider responses.
Real consent, two-account isolation and provider behavior still require
Google Cloud setup and live testing.

Google describes [OAuth revocation](https://developers.google.com/identity/protocols/oauth2/web-server#tokenrevoke)
as affecting a user's authorization across clients in the same Cloud project.
In the rehearsal, a provider with project-wide or unknown revocation effects
enters `review-required` on disconnect. Local access stops immediately after
the commit. No broad upstream action is sent. The provider may still have
an active authorization. Keep the future Drive project separate from
sign-in and unrelated products, and explain the affected apps before
requesting any broader revocation.

The proposed pilot uses [per-file access](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)
and an explicit user decision for each operation. For JSON uploads reserve
[one Drive file ID](https://developers.google.com/workspace/drive/api/guides/create-file)
before sending. A lost reply or HTTP 409 leaves the outcome unresolved.
The [offline comparison](../tests/fixtures/drive-evidence.mjs) accepts
separately approved, simulated [file metadata](https://developers.google.com/workspace/drive/api/reference/rest/v3/files).
It checks the account, destination, owner, sharing, size and checksum.
A match establishes that the expected bytes are present at that observation.
It grants no permission to fetch the body or try another upload. Missing
evidence leaves the result unconfirmed. No Google credentials or API access
were used in these checks.

## What belongs where

| Data | Owner and location | Recovery rule |
| --- | --- | --- |
| Guest workspace, layout, themes and app files | Desktop, local to this browser profile and partitioned by verified account or guest | Keep local by default. A guest never becomes an account automatically. Warn before destructive removes. |
| Identity verification | WorkOS and the trusted Platform broker | Verify the provider and canonical subject. Never link by email or display name. |
| Session authority, one-use handoffs, revocation and cleanup | Platform, encrypted records in a dedicated PostgreSQL database | Keep grants bounded. Recover only with proof of current state. Uncertain provider outcomes remain visible to operators. |
| Recovery evidence | Platform, separate PostgreSQL checkpoint and an independently retained record of two marker digests | Keep the record outside both restores. Never rebuild it from a recovered database. |
| Installation proof | Desktop, isolated per installation | Keep keys on the device. A reinstall or missing key requires fresh verification. |
| Optional settings sync and app records | Later, versioned per-account and per-app data | Explicit enrollment, per-record revisions, conflict handling and deletion propagation. No credentials in backups. |
| Large files and published assets | Later, user-selected provider or private object storage | Distinguish a reference from a copy. Make publishing and sharing separate decisions. |
| Connected accounts and grants | Later, Platform with provider-specific adapters | Credentials stay server-side. Check the user, app, workspace, operation, resource and current grant at every use. |

A successful login grants no file, email, repository, publishing or device
permissions. A connected account can differ from the login account. The
provider's own access check is still required. A second app needs its own
grant even when a connection already exists.

## Phase 1 · complete the account and release checks

1. **Prove the storage contract locally.** Keep one broker and one encrypted
   record format. Run the [paired recovery matrix](PERSONAL-DESKTOP-LIVE-TEST.md#postgresql-recovery)
   with disposable PostgreSQL and both SQLite layouts, synthetic identities
   and the packaged client. Include browser rollback, dropped replies,
   changed account, logout, pending revocation, upgrades and storage loss.
2. **Hosted synthetic trial passed.** The [account qualification record](ACCOUNT-QUALIFICATION.md#hosted-postgresql-trial)
   covers a separate Render probe and two isolated Neon projects, one for
   the ledger and one for the checkpoint. Use direct TLS, separate migration
   and runtime roles, timeouts, a single writer and independent key custody.
   Verify effective role privileges on each restore. Keep the original Hub,
   website, production users and unrelated staging databases separate.
   The [hosted HTTP restart trial](ACCOUNT-QUALIFICATION.md#hosted-http-restart-trial)
   also recovered an outstanding sign-out after a graceful exit and denied
   both retired sessions after an abrupt exit. The interactive service
   stayed suspended throughout. The [hosted rotation trial](ACCOUNT-QUALIFICATION.md#hosted-rotation-and-retirement)
   passed across deployments with two new database passwords, followed
   by planned retirement and a fresh key.
3. **Verify independent recovery on the host.** The two database projects
   share a provider, region and administration. Both can agree on an
   older state. The [local rehearsal](ACCOUNT-QUALIFICATION.md#coordinated-database-recovery)
   showed that retaining a small record separately lets the gateway reject
   that pair. The record cannot recover missing accounts or sign-outs.
   Follow the [recovery procedure](https://github.com/Superior-MI-Labs/Superior-MI-Platform/blob/3b459441d83dc43b770d7e7140edd924308803f5/experiments/desktop-auth/postgres/README.md#recovering-both-postgresql-databases).
   Verify a private durable volume, a single writer and independent restore
   controls on the actual host. Check loss of both database connections,
   stale and mixed backups, loss of the record and resumption from verified
   current copies. If all three can roll back together, the test fails.
   If continuity cannot be verified, keep access closed, reconcile provider
   sessions, retire the old storage and require fresh verification.
   On December 31 the [dedicated QA service](ACCOUNT-QUALIFICATION.md#independent-hosted-recovery)
   refused the matching stale pair and both mixed restores. The current
   copies preserved the revocation. Replaying the pending pair after cleanup
   failed. Verify the separate account host's own volume and fresh receipt
   before allowing interactive traffic.
   Measure latency, compute, backup retention and
   cold starts. Follow the [rotation procedure](https://github.com/Superior-MI-Labs/Superior-MI-Platform/blob/3b459441d83dc43b770d7e7140edd924308803f5/experiments/desktop-auth/postgres/README.md#credential-rotation-and-retirement)
   with synthetic data and traffic off. A password change preserves the
   original key, seed digest, deadline and ledger. Retiring an encryption
   key requires reconciling outstanding provider activity first, then a
   fresh generation and a new sign-in. Keep the old generation closed.
   Verify that revoked access stays retired, unfinished provider work is
   accounted for and only one writer can reopen. Keep failure injection
   in disposable fixtures. Before opening the interactive service, verify
   its [closed build](https://github.com/Superior-MI-Labs/Superior-MI-Platform/blob/3b459441d83dc43b770d7e7140edd924308803f5/experiments/desktop-auth/README.md#closed-interactive-gateway)
   with both dependency lockfiles and no provider or database connection.
4. **Qualify the assembled desktop.** Automate Chrome and Vivaldi coverage
   wherever possible. Reserve real provider consent for a separately opened,
   bounded trial with the exact reviewed build. Verify both views, guest and
   account isolation, Remember on and off, cancellation, lock, same and
   alternate account unlock, restart, lost responses and provider sign-out.
   Record provider evidence separately from browser observations.
5. **Finish milestones 9 and 10.** Check keyboard and focus behavior,
   screen reader feedback, contrast, security, clean installation, upgrade,
   rollback and reproducibility. Use the final distribution identity and
   provide recovery instructions. Keep release acceptance explicit.

Start with zero added recurring cost. The existing Render service and its
plan are independent from Desktop staging. A compute upgrade alone does
not establish persistence. Recheck quotas and forecast compute, egress,
backups and recovery storage before provisioning. No paid fallback or
automatic plan upgrade. Defer storage for user files until there is a real
workload. Recheck the [Neon limits](https://neon.com/pricing) and
[Render storage behavior](https://render.com/docs/disks) when choosing a host.

## After Phase 1 · connect services without giving apps the keys

The local theme transfer above is available in development. Remote operations
remain proposals. This work adds no browser permissions or other repositories.

- **Phase 2, Framework.** Specify a resource reference, provider account,
  revision, allowed actions, user-visible destination, expiry and a way to
  revoke access. Define separate operations for open, create, update, share,
  publish and delete. Use the same concepts across independent hosts.
- **Phase 3, SDK and Registry.** Provide a simulated provider and conformance
  tests. Require apps to declare each operation. Display permission changes
  before updates take effect. A manifest explains a request. The resource
  owner makes the authorization decision.
- **Phase 4, first file pilot.** Build on local theme export and import.
  Qualify the local development flow to save one copy in Google Drive and
  pick a file to import. Prefer the narrow
  [drive.file scope](https://developers.google.com/workspace/drive/api/guides/api-specific-auth).
  Validate the schema and size, preview differences and allow cancellation.
  Reject executable content. Never export keys, login handles, browser
  history or unrelated workspace data.
- **Phases 4–5, connections.** Put account status in one place. Give people
  a separate Connections view listing the service, selected account, apps
  with access, approved actions, last use and Disconnect. On disconnect,
  deny new operations immediately, stop scheduled work, revoke provider
  access when supported and track unresolved revocation. Explain which
  exported copies remain. Test multiple accounts and cross-account
  switching before adding OneDrive, Dropbox or a self-hosted provider.
- **Later service pilots.** GitHub can start with read access to selected
  repositories. Gmail needs an independent use case, consent and review.
  Treat reading mail, drafting and sending as separate permissions. Evaluate
  managed token handling against direct provider adapters on scope,
  revocation, cost and portability. Keep a single grant policy either way.
- **Phase 6, hosting.** Add managed object storage only when a hosting or
  publishing pilot needs it. Separate private drafts from published versions,
  meter storage and transfer, and test export, deletion and rollback. Keep
  account recovery independent of any user's drive or hosted website.

**Sync comes after file export.** Saving a copy is a one-time transfer.
Sync is ongoing permission. Show the last successful revision, preserve
both edits on a conflict, handle offline changes and stop on revoked access.
A synchronized deletion can propagate everywhere, so keep backup retention
and recovery separate from sync.
