// @vitest-environment jsdom
import {
  createUserWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
} from 'firebase/auth'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, it, expect, vi } from 'vitest'
import { pendingWorkspaceName, completeRegistration } from './registration'
import { AuthForm } from './AuthForm'

vi.mock('../../lib/firebase', () => ({ auth: {} }))

it('validates registration before calling Firebase', async () => {
  render(
    <MemoryRouter>
      <AuthForm mode="register" />
    </MemoryRouter>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
  expect(await screen.findByText('Enter a valid email address.')).toBeTruthy()
  expect(screen.getByLabelText('Password').getAttribute('aria-invalid')).toBe(
    'true',
  )
})

vi.mock('firebase/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('firebase/auth')>()),
  signInWithPopup: vi.fn(),
  createUserWithEmailAndPassword: vi.fn(),
}))

afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

it.each(['login', 'register'] as const)(
  'opens Google sign-in from %s without validating password fields',
  async (mode) => {
    vi.mocked(signInWithPopup).mockRejectedValueOnce(
      Object.assign(new Error('private details'), {
        code: 'auth/popup-blocked',
      }),
    )
    render(
      <MemoryRouter>
        <AuthForm mode={mode} />
      </MemoryRouter>,
    )
    fireEvent.click(
      screen.getByRole('button', { name: 'Continue with Google' }),
    )
    expect(signInWithPopup).toHaveBeenCalledWith(
      expect.anything(),
      expect.any(GoogleAuthProvider),
    )
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /Allow pop-ups/,
    )
    expect(screen.queryByText('Enter a valid email address.')).toBeNull()
  },
)

it('allows retry after the account chooser is dismissed', async () => {
  vi.mocked(signInWithPopup).mockRejectedValueOnce(
    Object.assign(new Error(), { code: 'auth/popup-closed-by-user' }),
  )
  render(
    <MemoryRouter>
      <AuthForm mode="login" />
    </MemoryRouter>,
  )
  fireEvent.click(screen.getByText('Continue with Google'))
  expect((screen.getByText('Sign in') as HTMLButtonElement).disabled).toBe(true)
  expect(await screen.findByText('Continue with Google')).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
})

it('keeps password reset separate from Google sign-in', () => {
  render(
    <MemoryRouter>
      <AuthForm mode="reset" />
    </MemoryRouter>,
  )
  expect(screen.queryByText('Continue with Google')).toBeNull()
})

it('requires matching passwords and keeps the trimmed name scoped to the new user', async () => {
  render(
    <MemoryRouter>
      <AuthForm mode="register" />
    </MemoryRouter>,
  )
  const fill = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
  fill('Email address', 'new@example.org')
  fill('Workspace name', '   ')
  fill('Password', 'example-password')
  fill('Confirm password', 'different')
  const submit = screen.getByRole('button', { name: 'Create account' })
  fireEvent.click(submit)
  expect(await screen.findByText('Passwords do not match.')).toBeTruthy()
  expect(screen.getByText('Enter a workspace name.')).toBeTruthy()
  expect(createUserWithEmailAndPassword).not.toHaveBeenCalled()
  vi.mocked(createUserWithEmailAndPassword).mockResolvedValueOnce({
    user: { uid: 'fresh' },
  } as Awaited<ReturnType<typeof createUserWithEmailAndPassword>>)
  fill('Workspace name', '  My studio ')
  fill('Confirm password', 'example-password')
  fireEvent.click(submit)
  await vi.waitFor(() =>
    expect(createUserWithEmailAndPassword).toHaveBeenCalledTimes(1),
  )
  expect(await pendingWorkspaceName('fresh')).toBe('My studio')
  expect(await pendingWorkspaceName('other')).toBeNull()
  completeRegistration('fresh')
  expect(await pendingWorkspaceName('fresh')).toBeNull()
})
