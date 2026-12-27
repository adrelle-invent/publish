import { registerWorkspace } from './registration'
import coast from '../../assets/manarola.jpg'
import { useState } from 'react'
import { Link } from 'react-router'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
} from 'firebase/auth'
import { GoogleButton } from './GoogleButton'
import { Brand } from '../../Brand'
import { auth } from '../../lib/firebase'

const labels = {
  login: ['Welcome back', 'Sign in to manage your posts.', 'Sign in'],
  register: [
    'Create your account',
    'Create an account to start publishing.',
    'Create account',
  ],
  reset: [
    'Reset your password',
    'Enter the email you use to sign in.',
    'Send reset link',
  ],
}

export function AuthForm({ mode }: { mode: keyof typeof labels }) {
  const reset = mode === 'reset'
  const login = mode === 'login'
  const [title, description, submit] = labels[mode]
  const [googleBusy, setGoogleBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const schema = z
    .object({
      workspace:
        mode === 'register'
          ? z
              .string()
              .trim()
              .min(1, 'Enter a workspace name.')
              .max(80, 'Use up to 80 characters.')
          : z.string().optional(),
      confirm:
        mode === 'register'
          ? z.string().min(1, 'Confirm your password.')
          : z.string().optional(),
      email: z.string().trim().email('Enter a valid email address.'),
      password: reset
        ? z.string().optional()
        : z
            .string()
            .min(
              login ? 1 : 6,
              login ? 'Enter your password.' : 'Use at least 6 characters.',
            ),
    })
    .refine(
      (data) =>
        mode !== 'register' || !data.confirm || data.password === data.confirm,
      { path: ['confirm'], message: 'Passwords do not match.' },
    )
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema) })
  const onSubmit = handleSubmit(async ({ email, password, workspace }) => {
    if (googleBusy) return
    setError('')
    if (!auth) return setError('Authentication is not configured.')
    try {
      if (reset) {
        await sendPasswordResetEmail(auth, email)
        setSent(true)
      } else if (login) {
        await signInWithEmailAndPassword(auth, email, password ?? '')
      } else {
        await registerWorkspace(
          createUserWithEmailAndPassword(auth, email, password ?? ''),
          workspace!,
        )
      }
    } catch (e) {
      const code = e instanceof Error && 'code' in e ? e.code : ''
      if (reset && code === 'auth/user-not-found') setSent(true)
      else if (code === 'auth/network-request-failed')
        setError('Cannot reach the sign-in service. Try again.')
      else if (code === 'auth/too-many-requests')
        setError('Too many attempts. Please try again later.')
      else
        setError(
          login
            ? 'Check your email and password and try again.'
            : reset
              ? 'Unable to send a link. Please try again.'
              : 'Unable to create an account. Try signing in or resetting your password.',
        )
    }
  })

  return (
    <main className="grid min-h-dvh bg-card lg:grid-cols-2">
      <aside className="relative m-5 hidden overflow-hidden rounded-2xl lg:block">
        <img
          className="absolute inset-0 size-full object-cover"
          src={coast}
          alt=""
        />
        <div className="absolute inset-0 flex flex-col justify-end bg-linear-to-t from-slate-950/85 via-slate-950/10 to-transparent p-12 text-white">
          <p className="max-w-md text-5xl font-semibold tracking-tight">
            More time for{' '}
            <em
              className="mt-2 block text-6xl font-normal"
              style={{ fontFamily: 'Instrument Serif' }}
            >
              your next story.
            </em>
          </p>
          <Link
            className="mt-6 w-fit text-sm underline underline-offset-4"
            to="/demo"
          >
            Explore the publishing demo
          </Link>
        </div>
      </aside>
      <div className="grid place-items-center px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-7 text-center">
            <Brand />
          </div>
          <section className="grid gap-6">
            <header>
              <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
              <p className="mt-2 text-sm text-neutral-foreground">
                {description}
              </p>
            </header>
            {!reset && (
              <>
                <GoogleButton
                  busy={googleBusy}
                  disabled={isSubmitting}
                  onBusy={setGoogleBusy}
                  onError={setError}
                />
                <div className="flex items-center gap-3 text-sm text-neutral-foreground">
                  <span className="h-px flex-1 bg-border" />
                  or use email
                  <span className="h-px flex-1 bg-border" />
                </div>
              </>
            )}
            {sent ? (
              <p role="status">
                If an account exists, a reset link has been sent. Check your
                email.
              </p>
            ) : (
              <form noValidate onSubmit={onSubmit} className="grid gap-5">
                {mode === 'register' && (
                  <div className="form-group">
                    <label htmlFor="workspace" className="form-label">
                      Workspace name
                    </label>
                    <input
                      id="workspace"
                      className="form-input form-input-lg"
                      placeholder="Studio Nomad"
                      maxLength={80}
                      aria-invalid={!!errors.workspace}
                      aria-describedby={
                        errors.workspace ? 'workspace-error' : undefined
                      }
                      {...register('workspace')}
                    />
                    {errors.workspace && (
                      <p
                        id="workspace-error"
                        role="alert"
                        className="text-sm text-danger"
                      >
                        {errors.workspace.message}
                      </p>
                    )}
                  </div>
                )}
                <div className="form-group">
                  <label htmlFor="email" className="form-label">
                    Email address
                  </label>
                  <input
                    id="email"
                    className="form-input form-input-lg"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    aria-invalid={!!errors.email}
                    {...register('email')}
                  />
                  {errors.email && (
                    <p role="alert" className="text-sm text-danger">
                      {errors.email.message}
                    </p>
                  )}
                </div>
                {!reset && (
                  <div className="form-group">
                    <div className="flex flex-wrap justify-between gap-2">
                      <label htmlFor="password" className="form-label">
                        Password
                      </label>
                      {login && (
                        <Link
                          className="text-sm underline underline-offset-4"
                          to="/forgot-password"
                        >
                          Forgot password?
                        </Link>
                      )}
                    </div>
                    <input
                      id="password"
                      type="password"
                      className="form-input form-input-lg"
                      autoComplete={login ? 'current-password' : 'new-password'}
                      aria-invalid={!!errors.password}
                      {...register('password')}
                    />
                    {!login && <small>Use at least 6 characters.</small>}
                    {errors.password && (
                      <p role="alert" className="text-sm text-danger">
                        {errors.password.message}
                      </p>
                    )}
                  </div>
                )}
                {mode === 'register' && (
                  <div className="form-group">
                    <label htmlFor="confirm" className="form-label">
                      Confirm password
                    </label>
                    <input
                      id="confirm"
                      type="password"
                      autoComplete="new-password"
                      className="form-input form-input-lg"
                      aria-invalid={!!errors.confirm}
                      aria-describedby={
                        errors.confirm ? 'confirm-error' : undefined
                      }
                      {...register('confirm')}
                    />
                    {errors.confirm && (
                      <p
                        id="confirm-error"
                        role="alert"
                        className="text-sm text-danger"
                      >
                        {errors.confirm.message}
                      </p>
                    )}
                  </div>
                )}
                {error && (
                  <p role="alert" className="text-sm text-danger">
                    {error}
                  </p>
                )}
                <button
                  className="button button-primary button-lg"
                  disabled={isSubmitting || googleBusy}
                >
                  {isSubmitting ? 'Please wait…' : submit}
                </button>
              </form>
            )}
            <p className="text-center text-sm">
              {login
                ? 'New to AD. Publish? '
                : !reset && 'Already have an account? '}
              <Link
                className="font-semibold underline underline-offset-4"
                to={login ? '/register' : '/login'}
              >
                {login
                  ? 'Create an account'
                  : reset
                    ? 'Back to sign in'
                    : 'Sign in'}
              </Link>
            </p>
          </section>
        </div>
      </div>
    </main>
  )
}
