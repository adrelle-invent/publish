// @vitest-environment jsdom
import { signInWithPopup, GoogleAuthProvider } from 'firebase/auth'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, it, expect, vi } from 'vitest'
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
