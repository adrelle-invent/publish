# Facebook Page connections

## Local development

Run `make setup` followed by `make up-full`. Use the same browser and hostname throughout the flow. The API environment file stays outside Git. The setup command generates a dedicated social credential key once. Keep that key when reusing data volumes.

- `FACEBOOK_MODE=mock` uses two eligible demo Pages and a read-only Page. The browser still completes a local callback and the API still encrypts stored tokens.
- `FACEBOOK_MODE=disabled` disables the connection endpoints.
- `FACEBOOK_MODE=live` requires a live Firebase project and a configured Meta application. This mode has only been tested with simulated upstream responses.

Run `make test` for isolated tests, then `make auth-test` with Auth and Firestore emulators running. Tests override the provider with the mock and use disposable users.

## Live verification checklist

1. Use a separate test deployment with an HTTPS origin. Configure a real Firebase project, application default credentials on the server and matching VITE_FIREBASE_PROJECT_ID and VITE_FIREBASE_API_KEY at frontend build time. Disable emulator hosts. Keep client access to Firestore denied. The local `up-full` profile deliberately uses emulators.
2. Configure Facebook Login for an app-role test user with Page access. Register the exact redirect URI `https://YOUR_HOST/api/v1/oauth/facebook/callback`. Route /api/v1/ to FastAPI under the same origin as the frontend. Serve /accounts and /accounts/facebook/select through the SPA fallback. Exclude callback query strings, cookies, authorization headers and upstream request bodies from logs.
3. Configure FACEBOOK_APP_ID, FACEBOOK_APP_SECRET, FACEBOOK_REDIRECT_URI, FACEBOOK_API_VERSION (default v27.0) and FACEBOOK_MODE=live on the API. Never place the app secret or social encryption keys in Vite variables.
4. Configure a [Firestore TTL policy](https://firebase.google.com/docs/firestore/ttl) on social_oauth.expires_at to remove abandoned flows. Expiration is enforced on access even before physical deletion. Exempt encrypted grants and ciphertext fields from indexing where appropriate.
5. Verify the consent screen, cancel once, then approve Page discovery. Test Page selection, reload, validation, reconnection and disconnection. Confirm a second workspace cannot access the connection. Check application logs and browser responses for accidental token exposure.
6. Before onboarding non-role users, confirm current app review, Advanced Access and business verification requirements in the Meta dashboard. No review or commercial approval has been obtained by this implementation.

The current flow requests pages_show_list and pages_read_engagement. It exchanges a short-lived user token for a longer-lived token and retrieves Page grants using /me/accounts. Only Page grants are persisted. Discovery is capped at 100 Pages and ten requests. The provider follows cursors and keeps the Graph API hostname fixed. The displayed eligibility uses Page content tasks. By default no publishing scope is requested. To enable publishing, see [immediate publishing](PUBLISHING.md) and reconnect after opting in. A successful access check verifies Page identity and does not establish permission to publish.

See Meta's [manual login flow](https://developers.facebook.com/docs/facebook-login/guides/advanced/manual-flow/), [token exchange guide](https://developers.facebook.com/docs/facebook-login/guides/access-tokens/get-long-lived/), [Page token examples](https://www.postman.com/meta/facebook/documentation/r56bjfd/facebook-api) and [access review guidance](https://developers.facebook.com/docs/development/release/tech-providers).

## Operational behavior

The callback must match the browser cookie and one-time state. Only one connection flow per browser is active. The original ten-minute deadline includes selection. Starting another flow replaces the cookie. Confirmation and cancellation remove the pending grants. Abandoned documents remain until TTL or manual cleanup.

Reconnect by selecting the same Page again. This replaces the encrypted grant at the same account ID. Reauthorize when a grant expires or is revoked. Disconnect removes the local credential and retains disconnected account metadata. It does not revoke the user's app-wide consent at Facebook.

SOCIAL_CREDENTIAL_ENCRYPTION_KEY accepts a comma-separated list of independent 32-byte hex keys. Generate each with `openssl rand -hex 32`. Put the newest first and retain previous keys for reads. Existing credentials retain their original encryption until replaced. Reconnect all affected Pages and allow pending selections to expire before retiring a previous key. There is no automated re-encryption job.
