# AD. Publish web

Follow the [root setup](../../README.md). Run `npm run dev` here for Vite. The development proxy forwards /api/health/ and /api/v1/ requests to API_TARGET, defaulting to http://127.0.0.1:3001.

## Firebase sign-in

The login and registration screens share **Continue with Google**. Firebase handles the popup. Both authentication methods use the same Firebase ID token and workspace bootstrap flow. Password recovery applies to email/password accounts.

- `make up-full` explicitly uses the local Firebase emulators, even with live web settings present. Use the simulated Google account chooser for local testing.
- For host Vite, copy the public Firebase web settings into `apps/web/.env` using the names in [.env.example](.env.example). VITE_FIREBASE_PROJECT_ID, VITE_FIREBASE_API_KEY and VITE_FIREBASE_AUTH_DOMAIN remain supported. Keep all values associated with the same project. Restart Vite or recreate the web container after changes. Set VITE_FIREBASE_EMULATOR=true for local host Vite with emulators.
- The build includes Firebase web configuration. Never place service account credentials, OAuth client secrets or private keys in web environment files. Browser routes require an SPA fallback on the production host.

## Live Firebase with local Docker

Enable [Google as a Firebase sign-in provider](https://firebase.google.com/docs/auth/web/google-signin) and check that the hostname you use is authorized in Firebase Authentication. Firestore must be provisioned in the same project. Keep the API's [Application Default Credentials](https://firebase.google.com/docs/admin/setup) outside the repository. The credential file must be readable by the API container user (UID 10001). This configuration connects to real Firebase data and disables mock Facebook accounts.

From the repository root, run `make up-live`. This starts local Docker services with live Firebase. It reads `~/.config/publish/firebase-admin.json` by default. Set `GOOGLE_APPLICATION_CREDENTIALS` in your shell to override the path. The test targets do not use this override.

For the equivalent direct command, set GOOGLE_APPLICATION_CREDENTIALS to the absolute path of your existing credentials file and run

```sh
docker compose --env-file .env --env-file apps/api/.env --env-file apps/web/.env \
  -f infra/docker-compose.yml -f infra/firebase-live.yml up -d --build --wait
```

The override uses PROJECT_ID from the web configuration and mounts the credential file read-only in the API, worker and projector. It leaves Facebook disabled unless LIVE_FACEBOOK_MODE=live is explicitly set with the required provider configuration. For a host API, use the matching FIREBASE_PROJECT_ID, leave FIREBASE_EMULATOR_HOST empty, set FACEBOOK_MODE=disabled and provide Application Default Credentials directly.

If the Google popup succeeds but the workspace cannot open, verify that the API uses the same project and has access to Firestore. Switching from demo to live authentication requires a fresh sign-in.

## Firebase Hosting

The repository root contains the Hosting config in `firebase.json`. The `publish` target in `.firebaserc` maps to `adrelle-publish` in project `porfolio-website-fa94b`. Keep the emulator configuration in `infra/firebase/firebase.json` separate.

Use Node.js 26.15.1 to match the web Dockerfile. Configure the public Firebase web settings in `apps/web/.env` as described above. Keep the Admin JSON outside the repository at `~/.config/publish/firebase-admin.json`, or set `GOOGLE_APPLICATION_CREDENTIALS` to its absolute path.

Run the [deployment script](../../scripts/deploy-firebase.sh) from the repository root to release the current workspace, including uncommitted changes, to [adrelle-publish.web.app](https://adrelle-publish.web.app).

```sh
./scripts/deploy-firebase.sh
```

Use `./scripts/deploy-firebase.sh --dry-run` to install locked dependencies, lint, run tests, type-check and build without Admin credentials or an upload.

Only `apps/web/dist` is uploaded. The production site serves the public pages and interactive demo. The local Vite proxy does not run on Hosting. Signed-in screens require a deployed API and a matching `/api/**` rewrite ahead of the client route fallback. Verify the site's hostname in Firebase Authentication before enabling live sign-in.
