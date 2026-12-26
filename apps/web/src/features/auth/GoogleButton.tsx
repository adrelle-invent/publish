import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth'
import { auth } from '../../lib/firebase'

interface Props {
  busy: boolean
  disabled: boolean
  onBusy: (active: boolean) => void
  onError: (message: string) => void
}

function explain(error: unknown) {
  const code = error instanceof Error && 'code' in error ? error.code : ''
  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return ''
    case 'auth/popup-blocked':
      return 'Allow pop-ups for this site, then try Google sign-in again.'
    case 'auth/unauthorized-domain':
      return 'Google sign-in is unavailable on this domain.'
    case 'auth/operation-not-allowed':
      return 'Google sign-in is not enabled for this project.'
    case 'auth/account-exists-with-different-credential':
      return 'Sign in with the method you used to create this account.'
    case 'auth/network-request-failed':
      return 'Cannot reach Google sign-in. Check your connection and try again.'
    default:
      return 'Google sign-in failed. Try again or use email and password.'
  }
}

export function GoogleButton({ busy, disabled, onBusy, onError }: Props) {
  async function signIn() {
    if (!auth || busy || disabled) return
    onError('')
    onBusy(true)
    try {
      const provider = new GoogleAuthProvider()
      provider.setCustomParameters({ prompt: 'select_account' })
      await signInWithPopup(auth, provider)
    } catch (error) {
      onError(explain(error))
    } finally {
      onBusy(false)
    }
  }

  return (
    <button
      type="button"
      className="button button-outline button-lg w-full"
      onClick={signIn}
      disabled={busy || disabled}
      aria-busy={busy}
    >
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 48 48">
        <path
          fill="#FFC107"
          d="M43.611 20.083H42V20H24v8h11.303C33.654 32.657 29.223 36 24 36c-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z"
        />
        <path
          fill="#FF3D00"
          d="m6.306 14.691 6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z"
        />
        <path
          fill="#4CAF50"
          d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238A11.91 11.91 0 0 1 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z"
        />
        <path
          fill="#1976D2"
          d="M43.611 20.083H42V20H24v8h11.303a12.04 12.04 0 0 1-4.087 5.571l.003-.002 6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z"
        />
      </svg>
      {busy ? 'Waiting for Google…' : 'Continue with Google'}
    </button>
  )
}
