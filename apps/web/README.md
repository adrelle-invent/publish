# AD. Publish web

Follow the [root setup](../../README.md). Run `npm run dev` here for Vite. The development proxy forwards /api/health/ requests to API_TARGET, defaulting to http://127.0.0.1:3001.

Vite also proxies /api/v1/ without rewriting the path. In development the browser uses the loopback Auth emulator at port 9099 when VITE_FIREBASE_PROJECT_ID is absent. A production build requires VITE_FIREBASE_PROJECT_ID and VITE_FIREBASE_API_KEY at build time. Never supply Admin credentials to the web app. Browser routes require an SPA fallback on the production host.
