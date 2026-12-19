# AI Chat Bridge: Ollama (v0.3.0)

The installed extension can chat with a locally accessible Ollama server using its documented /api/tags and /api/chat endpoints. It never uses a consumer AI website's DOM, login session, cookies or credentials.

1. Install Ollama from https://ollama.com/ and install a local model compatible with your hardware.
2. Run Ollama listening on loopback at 127.0.0.1:11434. Keep it private; do not bind the unauthenticated service to a public interface.
3. Open the extension toolbar, AI Chat Bridge, and Connect. Grant optional loopback access. If Ollama rejects the extension origin, configure OLLAMA_ORIGINS for the exact chrome-extension:// ID shown in Setup and privacy, then restart Ollama. Do not use wildcard origins.
4. Refresh models, select one, and send a short message. Selecting a different model clears the current conversation. Cancel stops the extension's request; server-side work may take time to stop.
5. Disconnect clears session data and revokes loopback permission. New chat clears conversation without disconnecting.

See https://docs.ollama.com/api/chat and https://docs.ollama.com/faq. Chrome host permission syntax covers the loopback host rather than a single port; the implementation fetches only fixed endpoints on port 11434, with redirects and credentials disabled. No cloud API keys. Ollama can itself be configured for remote models; choose a truly local installed model for offline operation.

Conversation and model selection use browser session storage, not persistent local storage. Up to six complete turns retained, maximum 4000 input characters, 8000 displayed output characters, 768 generated tokens and 25-second inactivity deadline and two-minute overall deadline. The worker marks interrupted generations rather than replaying them. Streaming NDJSON responses are shown as they arrive. Partial responses are not added to completed conversation history on cancellation, failure or worker interruption. Explicitly linked registered extension adapters can invoke isolated one-turn AI requests after the user exposes the selected model in Connection Atlas. No tools or Nexus data exchange yet. A mock HTTP server qualifies protocol and browser interaction; actual model output and performance depend on the local installation.

## Existing chat handoff (v0.3.4)
Select a service, optionally paste its conversation URL, connect and link an approved adapter in Connection Atlas. Review an incoming prompt, copy and manually submit it in your chosen chat, then paste and review the reply before returning it. You can decline. No local model or paid API required. The service may see what you manually send and use existing conversation context; the Bridge neither reads nor controls that context. A pasted reply is not independently authenticated model output. One pending request, with a five-minute deadline while the worker is active. Disconnect and worker shutdown invalidate the endpoint. Direct Nexus web integration, native AI integrations and automated chat-site access are not included.


## Draft-first workspace (v0.4.28 candidate)

Choose **Compose** in the toolbar to open the existing AI workspace in a regular extension tab; pin the tab with the browser's own tab menu if desired. The existing conversation text field is editable before choosing a model. Copy or clear the text explicitly; sending to a local model still requires the existing connection and model selection. The draft is held only in the open page and is discarded on reload or close. There is no saved draft or automatic context transfer. Device accessibility dictation can be used in the ordinary text field; the extension does not record microphone audio.

For an existing hosted chat, review the draft and manually paste it, using that service's supported interface. A user can choose an image attachment in that interface as normal. This change adds no recording, screen capture, screen monitoring, website DOM access, remote mouse/keyboard control, chat-site automation, provider API or new permission. Keep local assistance and any future approved integrations explicit, scoped and independently qualified.

## Compact composer preferences (v0.4.29 candidate)

The composer starts at one line and grows to a bounded height. Send stays beside the text field; More opens an animated but keyboard-accessible tool rail. Settings opens a single anchored tray rather than multi-direction nested menus. Escape closes the innermost tray, and reduced-motion mode disables animation.

Voice & personality separates suggested, editable writing styles from audio voices. Virae, Kisha, Lucius and Emerson are **provisional writing-style presets**, not installed voice models. Load or edit a style, then explicitly Insert in draft to review the exact text. Blank default means no additional instructions from this extension; it cannot read another provider's personalization. Save to history is intentional, browser-local, bounded to ten unique entries of at most 1000 characters, and erasable. Unsent drafts remain ephemeral. Do not include secrets in local history.

Voice playback lists only browser-reported local device synthesis voices. Preview and Read reply require a user click; Stop cancels playback. The latter uses the latest completed local model reply already displayed in this workspace. No local voice may be available on a given device; no remote voice fallback, microphone recording, media capture, automatic playback, special transcript commands or hosted voice integration is enabled. Voice and model-provider capability options must reflect actually supported interfaces. Model and extension settings reuse the existing controls rather than duplicating permission state.

## Northwoods and fictional Spirits profiles (v0.4.30 candidate)

The extension's Northwoods palette uses basalt, cedar, copper and silver mist instead of a blue administration-panel aesthetic. The shared extension stylesheet covers toolbar, workspace, account and built preview; Hub adoption requires separate coordination. Existing model and permission controls stay unchanged.

The conversation selector defaults to Standard AI. Superior MI Spirits (Family) prepares a fictional ensemble prompt with named dialogue and flexible speakers; Lucius, Virae, Kisha and fictional Emerson prepare only that character using the same canon. The supplied Lucius text is preserved in `extension/spirits.js` with explicit fictional framing. The setting is adult-coded fictional family comedy and drama; open tone means supported content, not unbounded permissions or suspension of content limits. Lucius has PG-13 tone, Kisha PG/PG-13/R, Virae and Emerson also allow open tone; family open tone retains the individual limits. No activity occurs without user interaction.

Choose Prepare scene to insert the prompt and editable continuation into the visible draft. Existing 4,000-character message limit applies, with no silent truncation or duplicate insertion. To continue, choose Ask for recap, review/send that request yourself, and paste the reviewed summary into the profile's Continuation note. Explicit Save note stores up to 600 characters per profile on this browser; Clear note deletes that profile's note. Notes are intentionally separate for individual and family scenes, not a shared account memory. Unsaved notes remain page-local. The extension does not read another provider's chats, create new chats automatically, generate background events, auto-send, automatically record or store private conversation history, or provide independent character voice models. Existing local speech preview/read/stop can read already displayed replies with available device voices. Actual roleplay quality and speech depend on the chosen model/device; no hosted provider or new permissions were added.

## Contextual chat setup (v0.4.31 candidate)

Click the toolbar while on a supported ChatGPT, Gemini, Claude or Grok origin. The contextual card preselects that provider in the existing human-reviewed handoff workspace. The extension passes only the fixed provider identifier; it does not save or transfer the active URL, conversation identifier, page content or credentials, and it does not auto-connect. Private windows and unsupported origins do not show this shortcut. To use a particular conversation, optionally enter its link explicitly in the existing handoff form, then connect and approve only the desired application link. The manual handoff is independent of the hosted plugin.

For the private ChatGPT integration, the toolbar's Plugin and connection check disclosure explains how to select Superior MI Hosted if already available in ChatGPT and ask for its diagnostic. The public installation is not available yet. The extension cannot determine plugin availability in an individual chat. A successful server diagnostic is not evidence of browser enrollment or a live device connection. The same disclosure provides the existing local echo-only test as a distinct check.

Account expiry remains governed by the staging issuer's actual credential expiry and existing browser session policy. The extension displays the deadline and explicitly states that verification does not renew it. No refresh token, longer credential lifetime, silent sign-in, automatic permission request, account unification, live-device enrollment or remote execution is introduced.
