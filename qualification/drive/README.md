# Google Drive · one theme at a time

**Development pilot.** This local Web application works with the existing
Desktop theme file. It runs on one developer's computer, outside both
extension packages. It has no access to Desktop sessions. Local file choice
is the boundary between the two apps. It does not transfer an account,
a whole backup, arbitrary files or a workspace.

## Run locally

Use Node 24 and the pinned dependency lock. From the repository root run

```sh
npm ci --prefix qualification/drive --ignore-scripts --no-fund
node qualification/drive/start.mjs
```

Open [Drive transfers](http://127.0.0.1:48763/) on the same computer.
The page checks setup without contacting Google. Use a trusted private
workstation and close the process after testing. Do not forward the port,
run on a shared server or expose it through a proxy.

1. Create a dedicated [Google Cloud project](https://console.cloud.google.com/projectcreate)
   separate from sign-in and unrelated clients. Select it and enable the
   [Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com).
   Leave billing and existing applications alone.
2. Use [Google Auth Platform](https://console.cloud.google.com/auth/overview)
   to set the app name, support and developer contact. Use External, stay in
   Testing and add only authorized test accounts. Select only
   [drive.file](https://developers.google.com/workspace/drive/api/guides/api-specific-auth).
3. Create a dedicated Web application client with no JavaScript origins
   and a single authorized redirect, `http://127.0.0.1:48763/oauth/google/callback`.
   Keep the downloaded JSON private, outside the repository. The default
   location is `Downloads/Superior-MI-Drive-Dev.json` in the local user's home.
   Alternatively set `SMI_DRIVE_CLIENT_FILE` to a private path before launch.
   Use Check setup, confirm the project, then choose Connect Google Drive.
   Restart after replacing an already loaded client. No secret goes in chat,
   a browser form, the extension, source control or test artifacts.
4. In the full Desktop, choose Appearance → My themes → Export theme.
   In Drive transfers, preview that file, verify the selected Google account
   and choose Save to My Drive. Each approved create makes a new copy of
   `superior-mi-theme.json` at the root. It never replaces an existing file.
5. In the second browser, connect the same Drive account and select a
   recent copy or paste its ID or normal Drive file link. Check the file,
   read and preview, then download it. In Desktop, import that JSON as a
   new theme and apply it separately. No automatic sync occurs.
6. End each local session. The Google permission and any exported copies
   remain. Review Google permissions separately. [Google revocation](https://developers.google.com/identity/protocols/oauth2/web-server#tokenrevoke)
   can affect a user's other clients in the same project. This pilot never
   requests broad provider revocation.

## Boundaries

- The [web authorization flow](https://developers.google.com/identity/protocols/oauth2/web-server)
  uses Google's Node client, online access, a one-use state bound to the
  browser session, a fixed callback and S256 PKCE. Reject extra scopes.
  Keep access tokens only in service memory and discard refresh material.
  Use the verified Drive user permission ID for receipt ownership. The
  displayed Google email never joins an account to a Superior MI identity.
- The listener binds IPv4 loopback only. It requires the exact host, a
  browser session, same-origin JSON posts and a custom header. It serves
  fixed local assets and makes no credentialed request to a user-selected URL.
  Use the full browser. This service assumes a trusted OS user and computer.
- Only private, owned, unshared JSON files with the expected name in My Drive
  qualify. No folder listing, updating, deletion or sharing. The app must
  already have access. No Picker is included. A pasted link grants nothing.
  Check [file metadata](https://developers.google.com/workspace/drive/api/reference/rest/v3/files)
  before and after reading at most 4096 bytes. Revalidate the theme schema.
- Reserve a [Drive ID](https://developers.google.com/workspace/drive/api/guides/create-file)
  before upload. Commit a local receipt before the single multipart request.
  A lost reply blocks another upload until a separate destination check
  succeeds or the user explicitly closes the review after inspecting Drive.
  A conflict alone never counts as success. A confirmed match proves what
  was observed at that moment. External changes can happen afterward.
- Receipts are local SQLite metadata, separate from the authentication
  ledger. They include a hashed client/account reference, file and parent
  IDs, content digest, size, timestamp and outcome. Keep the state directory
  private. Use `SMI_DRIVE_STATE` to choose a private directory outside
  the repository. The default is SuperiorMI/DriveDevelopment under local
  application data on Windows. No centralized storage or backup exists.
  Deleting or rolling back these files can remove evidence of a prior copy.
  Reconcile manually after loss. The receipt is never authority to read.
- OAuth setup, project isolation and live two-account behavior must be
  independently verified. Do not deploy this workstation pilot as a hosted
  service. A hosted version must use verified Platform authorization, durable
  consent, owner checks and qualified provider revocation.

## Qualification

Run `node --test qualification/drive/test/*.test.mjs` after installing
the pinned library. After building the account ZIP, run
`python tests/drive_browser.py` with the usual Playwright dependencies.
The tests exercise real local HTTP and disposable profiles with simulated
Google responses. They are separate from the ordinary extension workflow.
No live credentials are needed. For a live pass record only redacted results
of consent, cancel, private create, matching copy, wrong account denial,
switch, end-session and reconnect. Never record authorization URLs or keys.
