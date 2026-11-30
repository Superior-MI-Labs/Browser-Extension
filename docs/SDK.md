# Bridge SDK v1 (development)

The bundled client is at website/sdk/client.js and published as sdk/client.js on Pages. Copy into your own extension package; never import remote executable code at runtime. Register the adapter's exact 32-character Chromium extension ID and a local display label in Connection Atlas. A label is not an authenticated identity. Chromium supplies the sender extension ID and URL; only registered IDs with extension-origin URLs are accepted. Content scripts and unregistered web origins are not authorized. Unpacked extension IDs are not publisher signatures; register only installations you trust.

Connect with new BridgeClient(bridgeId, onEvent, ["echo","text.stats"]). The client opens a runtime port named smi.bridge.v1. It responds to describe-request with the declared list. The human approves selected operations. Registry events advertise approved peer IDs and descriptors within the same trust group. Registered adapters cannot discover or call lab pages; lab pages cannot discover or call adapters.

Call: client.call(targetId, capabilityId, {text:"example"}) returns a request ID. Handle result/error events by ID. Incoming invoke has route, source, capability, input. Resolve with client.resolve(route,{text:"example"}) or for text.stats {characters:7,words:1}. Cancel with client.cancel(requestId). Disconnect releases all instance grants. Reconnect manually and reapprove. No persistent privilege, automatic retry or replay of in-flight operations.

Limits: 12 registered adapters, one live connection per ID, 8 total in-flight requests, 30 calls/minute/peer, 10s timeout, 1000 UTF-16 code units input. Only bundled safe contracts available. No generic arbitrary tool execution. Future custom schemas, independent web app authentication, AI providers and native transports require separate qualification.

## Explicit links (v0.2.3)
After both adapters are approved, the user must select them and create a bidirectional link in Connection Atlas. Discovery and requests are limited to linked peers. Revoking a link cancels its pending requests. Disconnect removes all associated links and grants. Pending registration expires after 60 seconds; one capability declaration per connection. The downloadable example adapters demonstrate the same SDK without additional privileges.
