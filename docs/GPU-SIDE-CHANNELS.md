# GPU side-channel resistance — security decision and qualification gate

Status: explicit threat requirement (2026-12-27); research and controlled
qualification only. No production mitigation has been implemented or certified.
This decision does not reopen the frozen extension or add a website dependency.

## Threat and limits

[GPUScope (Wienand, Chakraborty, Toffalini, December 2026)](https://arxiv.org/abs/2612.21982)
demonstrates that web JavaScript can infer activity through shared GPU queue
contention, even across browser boundaries. Its paper demonstrates website and
video fingerprinting in a controlled setting, not arbitrary credential or
pixel extraction. Normal origin, tab, profile and extension isolation do not
guarantee protection against shared hardware timing channels. The researchers
describe browser-level submission rate controls and tighter timing controls
with significant compatibility tradeoffs; a general dependable fix is a browser
and hardware-scheduling responsibility, not a JavaScript wrapper.

**Enforcement boundary:** the current 0.22.0 account candidate and ordinary
desktop do not intercept untrusted websites or control the GPU. Their limited
permissions and verified identity protect separate threat classes. Do not label
them GPUScope-resistant. No claim of detecting or defeating an attacker is
supported by an account test, ad blocker, JavaScript shimming, browser profile
separation, or a screenshot of a security toggle.

## Layered controls, in order

1. **Browser-enforced script restriction.** Qualify the documented
   [contentSettings.javascript API](https://developer.chrome.com/docs/extensions/reference/api/contentSettings).
   An optional, deliberate strict browsing mode would block JavaScript on
   untrusted top-level documents, reducing exposure to the demonstrated
   scripted attack path. Strict default with no exceptions is the safer
   policy shape, but breaks many sites. The browser setting is keyed to the
   top-level URL, so an exception can allow embedded scripts and is not a
   safe per-frame origin boundary. An allowed site is not protected by this
   control. Already-open documents and existing workers are not established
   as terminated by a setting change; require closing/restarting untrusted
   contexts before claiming protection. Incognito, other profiles, other
   browsers, extensions and OS processes require separate handling.
2. **Managed graphics policy (optional, separately qualified).** Investigate
   browser-managed WebGL/3D restrictions and
   [hardware acceleration policy](https://chromeenterprise.google/policies/hardware-acceleration-mode-enabled/).
   Apply only through supported, user/admin-controlled settings; do not
   silently edit machine policies or claim software rendering or disabled
   acceleration is a universal GPU isolation boundary. Test actual effective
   API availability and browser version/hardware behavior. Other active
   browsers sharing the GPU remain part of the exposure.
3. **Sensitive operations.** Do not expose secrets or render recovery
   codes, wallet secrets, keys or privileged approval material unnecessarily.
   Before enabling payments, wallet custody, DCI or remote AI actions, require
   explicit security posture and independent authorization. Where genuine
   cross-process confidentiality is required, use a separately qualified
   device or actual hardware isolation, not merely a second browser window.
4. **Vendor/native mitigation research.** Track vendor fixes; prefer
   browser/OS-level enforcement over page JavaScript hooks. The extension may
   report verifiable controls and recommend action. Do not add broad
   all-sites injection, background surveillance, GPU noise generation or
   heuristic process termination. Future native posture integration must be
   explicit, least privilege and read-only by default; no native action is
   implied here. A full protection claim requires an independent,
   controlled hardware-specific leakage evaluation.

## Application and lifecycle contract

Future Shield can expose a dedicated Privacy Protection view backed by a
single worker-owned browser policy service. Device/browser-profile settings
are local installation state, not account-scoped or cloud-synchronized.
No remote actor, app catalog action, page or account switch may change the
browser-wide policy. Optional browser permission must be requested only
from an explicit informed user gesture, with accessible warning about broken
sites, no blanket default on production installs, and a deliberate rollback.
No history collection, page scraping, tracking, GPU fingerprint collection,
credentials or telemetry. Read back effective settings; distinguish intended
policy from observed enforcement, conflict, unknown and permission loss.
Use only owned rules; preserve unrelated user/policy/extension settings.
Design versioned state, transaction/recovery, permission loss,
disable/uninstall/update cleanup and explicit handling for previously opened
pages. Browser rules must not silently disappear on account logout; any
change requires a corresponding local policy decision.

## Qualification gates

| Gate | Evidence required |
| --- | --- |
| Script restriction feasibility | Disposable Chromium profile, benign scripts, strict default deny, cross-origin embedded frame, explicit top-level exception limitation, restart state observation, explicit reconciliation and rollback. Test only; no desktop permission changes. |
| Product control | Optional grant flow, authoritative local service, strict mode + clear exceptions, accurate status and conflict handling, concurrent views and rollback, permission removal/uninstall, existing tabs/worker handling and negative authorization tests. |
| Cross-browser | Exact supported Chrome/Vivaldi versions, normal/private profile policy and independent browsers; test supported browser-managed controls. No extrapolation from CI Chromium. |
| Graphics/side channel | Controlled lab on real GPU/driver/browser combinations, safe purpose-built workload and independently measured leakage; validate mitigations and legitimate performance impacts. No hostile websites or real user activity. |
| Integration | Explicit coverage and residual exposure in Security Core and release notes; mandatory review before browser authority, native device, wallet/payment or sensitive AI integration. |

The feasibility fixture is `tests/gpu_privacy_browser.py`. It exercises only
benign script execution and browser settings in a temporary test-only profile.
It contains no GPU timing probe, fingerprinting model, remote data, or actual
user policy changes. Its manifest is generated in the disposable directory;
it must never be included in the desktop archives or release. Passing that
test establishes a practical mitigation primitive, **not GPUScope immunity**.
Unresolved vendor/runtime/hardware coverage remains explicitly unqualified.

The independent Desktop Engine V1.0 can continue its existing account and
framework qualification; GPUScope resistance is a mandatory security workstream
before enabling the privileged apps above, not an excuse to silently expand
the desktop's permissions. Any framework-only release must state the absence
of GPU side-channel protection. Do not call the full protection workstream
complete until the relevant gates have evidence.

### Initial feasibility evidence

[First run 52222549368](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52222549368) passed actual script denial, cross-origin frame denial and top-level exception assertions. It failed the immediate post-restart effective-rule assertion. This is a meaningful startup gap: do not assume saved policy equals enforcement or guarantee a protected browser startup. The follow-up explicitly measures initial and settled restart state, verifies actual behavior, and tests re-establishing and clearing owned rules. A product must present unknown/unprotected until independent enforcement is verified, and must not claim this eliminates the startup interval. A fail-closed startup would require a browser/admin-managed protection boundary that is effective before page execution.

### Follow-up exact qualification

[CI 52222719892](https://github.com/Superior-MI-Labs/Browser-Extension/actions/runs/52222719892)
passed at `1eebd644f6f3a1cf896c5cb7ea6b986911e67317`. The strict block,
cross-origin frame, exception, explicit reconciliation and rollback
assertions passed. On relaunch, both effective settings were `allow`
immediately and after the bounded three-second observation. This confirms
that persistence in this disposable unpacked-extension Chromium configuration
cannot be assumed. Reapplication restored denial, and clearing restored
normal execution. Product startup and actual GPU leakage remain unqualified.
No real user policy was modified. The full 157-test suite, packaging,
desktop browser lifecycle and pinned upgrade also passed; the 0.22.0
candidate archive SHA-256 remained
`469f829b347feaf59cea10a2c8e49aaabd6f14959aae923dccb39dec5b8c458a`.
No new package or live staging test is necessary for this test-only change.
