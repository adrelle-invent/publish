import { initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth } from 'firebase/auth'

const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID
const local = import.meta.env.DEV && !projectId
const config = local
  ? { projectId: 'demo-publish', apiKey: 'demo-publish' }
  : { projectId, apiKey: import.meta.env.VITE_FIREBASE_API_KEY }

export const auth = config.projectId && config.apiKey
  ? getAuth(initializeApp(config))
  : null

if (auth && local) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
}
