# Progress

## Milestone 0 — Project foundation

Implemented the development stack, health checks, client lifecycle, structured request logs, Vite connectivity screen, quality checks, workflow and setup documentation.

Local verification on 2026-12-26

- Ruff, Pyright, Oxlint, TypeScript and the Vite production build passed.
- Six isolated Python tests passed with 95% statement coverage. One live infrastructure test and four Vitest cases passed.
- All five Compose services became healthy in an isolated project. The Vite proxy returned 200. Chromium displayed ready, unavailable and recovered states.
- Stopping Redis produced readiness 503 and liveness 200. A probe row survived PostgreSQL container recreation. Readiness recovered.
- Firebase Admin reached local Auth, Firestore and Storage. A first anonymous Storage list went to the public endpoint and returned 404. Setting STORAGE_EMULATOR_HOST corrected routing. A regression test checks the SDK endpoint.
- Compose validation and actionlint passed. The hosted GitHub Actions workflow still needs its first run.

Authentication and workspace ownership follow in Milestone 1.

## Milestone 1 — Authentication and workspace ownership

Implemented email/password sign-up, sign-in, sign-out, password reset, client session restoration, bearer verification, transactional provisioning, owner authorization and workspace renaming. The Adrelle web interface keeps the service diagnostic at /status.

Local verification on 2026-12-26

- Nine isolated Python tests, three Firebase tests and one database/broker test passed. Combined backend statement coverage was 94%. Five frontend tests passed.
- Four parallel bootstrap requests returned one workspace. Cross-user reads and writes were denied. The emulator reset code changed the password and invalidated the old password for new sign-ins.
- All five services passed Compose health checks. Chromium verified redirect, registration, rename, reload, logout, reset request and re-login against the Docker stack. Inspected desktop login and mobile workspace screens.
- Ruff, Pyright, Oxlint, TypeScript, actionlint and the production web build passed. CI now starts the Firebase profile and exercises the emulator tests.

Verification used demo-publish locally. Live credentials, real reset email delivery and hosted Actions remain unverified. Only personal owner workspaces are supported. The next milestone is Facebook account connection after capability review and approval.

## Milestone 2 — Facebook Page connections

Implemented the Facebook adapter, simulated provider, OAuth state, encrypted Page credentials, connection management and Accounts UI. See [Facebook setup](FACEBOOK.md).

Local verification on 2026-12-26

- 33 Python tests passed with 92% combined statement coverage. Seven frontend tests passed. Ruff, Pyright, Oxlint, TypeScript and the production build passed.
- Firestore emulator tests covered state expiry, browser binding, callback replay, selection cancellation, cross-user access, duplicate confirmation, credential removal and disconnect during validation.
- All five Compose services were healthy. Chromium exercised the simulated provider from registration through Page selection, validation, reconnection, disconnection and cancellation. Checked the narrow screen layout.
- Live Meta OAuth, permission approval and real Page access remain unverified. No external posts were made. Hosted CI has not been run.

Milestone 3 requires approval and separate verification of publishing permissions before live posting.
