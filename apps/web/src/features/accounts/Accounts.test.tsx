// @vitest-environment jsdom
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, it, expect, vi } from 'vitest'
import type { User } from 'firebase/auth'
import { api } from '../../lib/api'
import { Accounts } from './Accounts'

vi.mock('../../lib/api', () => ({ api: vi.fn() }))
const user = {} as User
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

it('requires an eligible Page before confirmation', async () => {
  vi.mocked(api)
    .mockResolvedValueOnce({ mode: 'mock', accounts: [] })
    .mockResolvedValueOnce([
      { id: '1', name: 'One', eligible: true },
      { id: '2', name: 'Two', eligible: false },
    ])
  render(
    <MemoryRouter>
      <Accounts user={user} workspaceId="w" choosing />
    </MemoryRouter>,
  )
  expect(
    ((await screen.findByLabelText(/Two/)) as HTMLInputElement).disabled,
  ).toBe(true)
  expect(
    (screen.getByText('Connect selected (0)') as HTMLButtonElement).disabled,
  ).toBe(true)
  fireEvent.click(screen.getByLabelText('One'))
  expect(
    (screen.getByText('Connect selected (1)') as HTMLButtonElement).disabled,
  ).toBe(false)
})

it('shows a safe message for a canceled callback', async () => {
  vi.mocked(api).mockResolvedValue({ mode: 'mock', accounts: [] })
  render(
    <MemoryRouter initialEntries={['/accounts?error=denied']}>
      <Accounts user={user} workspaceId="w" choosing={false} />
    </MemoryRouter>,
  )
  expect(await screen.findByText('No Pages connected')).toBeTruthy()
  expect(screen.getByRole('status').textContent).toContain('canceled')
})

it('keeps channel previews available when Facebook is disabled', async () => {
  vi.mocked(api).mockRejectedValueOnce(new Error('Unavailable'))
  render(
    <MemoryRouter>
      <Accounts user={user} workspaceId="w" choosing={false} />
    </MemoryRouter>,
  )
  await screen.findByText('Can’t load Pages')
  for (const channel of [
    'Instagram',
    'Facebook',
    'LinkedIn',
    'X',
    'TikTok',
    'Pinterest',
    'YouTube',
  ]) {
    expect(screen.getByText(channel)).toBeTruthy()
  }
  expect(screen.queryByText('Connect Facebook')).toBeNull()
  expect(api).toHaveBeenCalledTimes(1)
})
