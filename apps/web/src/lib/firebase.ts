import { initializeApp, type FirebaseOptions } from 'firebase/app'
import { connectAuthEmulator, getAuth } from 'firebase/auth'

const env = import.meta.env
const web: FirebaseOptions = import.meta.env.FIREBASE_WEB_CONFIG
const projectId = env.VITE_FIREBASE_PROJECT_ID || web.projectId
const local = env.DEV && (env.VITE_FIREBASE_EMULATOR === 'true' || !projectId)
const config: FirebaseOptions = local
  ? {
      projectId: 'demo-publish',
      apiKey: 'demo-publish',
      authDomain: 'demo-publish.firebaseapp.com',
    }
  : {
      ...web,
      projectId,
      apiKey: env.VITE_FIREBASE_API_KEY || web.apiKey,
      authDomain:
        env.VITE_FIREBASE_AUTH_DOMAIN ||
        web.authDomain ||
        `${projectId}.firebaseapp.com`,
    }

export const auth =
  config.projectId && config.apiKey ? getAuth(initializeApp(config)) : null

if (auth && local) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
}
