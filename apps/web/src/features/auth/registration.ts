import type { UserCredential } from 'firebase/auth'

// Firebase can notify the session listener before account creation resolves.
// Wait for the returned UID before associating a workspace name with a user.
let pending: Promise<void> | undefined
const unsaved = new Map<string, string>()
const key = (uid: string) => 'publish:registration:' + uid
export async function registerWorkspace(
  account: Promise<UserCredential>,
  name: string,
) {
  pending = account.then(({ user }) => {
    try {
      sessionStorage.setItem(key(user.uid), name)
    } catch {
      unsaved.set(user.uid, name)
    }
  })
  try {
    await pending
  } finally {
    pending = undefined
  }
}
export async function pendingWorkspaceName(uid: string) {
  await pending?.catch(() => {})
  if (unsaved.has(uid)) return unsaved.get(uid)
  try {
    return sessionStorage.getItem(key(uid))
  } catch {
    return null
  }
}
export function completeRegistration(uid: string) {
  if (!unsaved.delete(uid)) sessionStorage.removeItem(key(uid))
}
