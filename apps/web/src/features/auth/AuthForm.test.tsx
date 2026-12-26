// @vitest-environment jsdom
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { it, expect, vi } from 'vitest'
import { AuthForm } from './AuthForm'

vi.mock('../../lib/firebase', () => ({ auth: null }))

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
