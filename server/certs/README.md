# Corporate CA bundle

This project runs on a network that TLS-intercepts outbound HTTPS with an internal
corporate CA. Node's bundled trust store doesn't know about that CA, so outbound requests
(npm installs, calls to the GenAI Lab API, etc.) fail with `UNABLE_TO_GET_ISSUER_CERT_LOCALLY`
unless the CA is trusted explicitly.

`tcs-corporate-ca-bundle.pem` is not committed (it's internal infrastructure, not app
source). To regenerate it locally on a machine that already trusts the corporate CA:

1. Export the root + intermediate CA certificates from the OS trust store (e.g. via
   `certmgr.msc` on Windows, exporting as Base-64 X.509 `.cer`, then concatenating them).
2. Save the concatenated PEM chain as `server/certs/tcs-corporate-ca-bundle.pem`.
3. `server/src/config.js` automatically points `NODE_EXTRA_CA_CERTS` at this file, and the
   npm scripts in `server/package.json` also set it via `cross-env` — no other config needed.

On a network without this TLS interception, this file isn't needed at all.
