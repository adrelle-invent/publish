// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { Brand } from '../../Brand'
import Site from './Site'
import { pages } from './links'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
function visit(path: string) {
  vi.stubGlobal('scrollTo', vi.fn())
  render(
    <MemoryRouter initialEntries={[path]}>
      <Site signedIn={false} />
    </MemoryRouter>,
  )
}
it('uses placeholder links throughout the portfolio footer', () => {
  visit('/')
  const links = within(screen.getByRole('contentinfo')).getAllByRole('link')
  expect(links).toHaveLength(pages.length + 1)
  for (const link of links) expect(link.getAttribute('href')).toBe('#')
})
it('leads visitors to sample data and the engineering walkthrough', () => {
  visit('/')
  expect(screen.queryByText(/Personal project · Full stack/i)).toBeNull()
  expect(
    screen
      .getByRole('link', { name: 'View architecture' })
      .getAttribute('href'),
  ).toBe('/home#engineering')
  expect(screen.getByRole('region', { name: 'System architecture' }).id).toBe(
    'engineering',
  )
  expect(screen.getByText('Tech stack')).toBeTruthy()
  expect(screen.getByText('Sample reach')).toBeTruthy()
  expect(screen.getByText('Explore demo').getAttribute('href')).toBe('/demo')
  expect(
    screen.getByRole('link', { name: 'Architecture' })?.getAttribute('href'),
  ).toBe('/home#engineering')
  expect(document.querySelector('a[href="/register"]')).toBeNull()
})
it.each(['/pricing', '/about', '/contact', '/careers', '/partners'])(
  'returns visitors from %s to the landing page',
  async (path) => {
    visit(path)
    expect(await screen.findByText('Explore demo')).toBeTruthy()
    expect(screen.queryByText('Log in')).toBeNull()
  },
)
it('keeps the interactive calendar isolated from publishing', () => {
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  visit('/demo')
  fireEvent.change(screen.getByLabelText('Caption'), {
    target: { value: 'An island weekend' },
  })
  fireEvent.change(screen.getByLabelText('Day'), { target: { value: '5' } })
  fireEvent.click(screen.getByText('Schedule demo post'))
  expect(screen.getByRole('status').textContent).toContain('Sat')
  fireEvent.click(screen.getByText('Reset demo'))
  expect(screen.queryByText('An island weekend')).toBeNull()
  expect(fetch).not.toHaveBeenCalled()
})

it('keeps the home link accessible in both wordmark sizes', () => {
  for (const compact of [false, true]) {
    const view = render(
      <MemoryRouter>
        <Brand compact={compact} />
      </MemoryRouter>,
    )
    const logo = screen.getByRole('link', { name: 'AD. Publish home' })
    expect(logo.getAttribute('href')).toBe('/home')
    expect(logo.textContent).toBe(compact ? 'AD.' : 'AD.Publish')
    view.unmount()
  }
})

it('distinguishes safe Atlas retries from uncertain external writes locally', () => {
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  visit('/')
  expect(screen.getByRole('link', { name: 'Atlas' }).getAttribute('href')).toBe(
    '/home#atlas',
  )
  const trace = within(screen.getByRole('region', { name: 'Atlas job engine' }))
  expect(trace.getByText('Confirmed delivery')).toBeTruthy()
  fireEvent.click(trace.getByText('Worker crash'))
  expect(trace.getByText('Safe to retry')).toBeTruthy()
  fireEvent.click(trace.getByText('Lost response'))
  expect(trace.getByText('unknown')).toBeTruthy()
  expect(trace.getByText('Manual review required')).toBeTruthy()
  expect(trace.queryByText('Safe to retry')).toBeNull()
  expect(fetch).not.toHaveBeenCalled()
})

it('uses Compose limits in the demo and resets to the requested channel', () => {
  visit('/demo?channel=X')
  const caption = screen.getByLabelText('Caption')
  const schedule = screen.getByText('Schedule demo post') as HTMLButtonElement
  fireEvent.change(caption, { target: { value: 'a'.repeat(281) } })
  expect(schedule.disabled).toBe(true)
  expect(screen.getByText(/1 over the X limit/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'LinkedIn' }))
  expect(schedule.disabled).toBe(false)
  expect(screen.getByRole('article').textContent).toContain('a'.repeat(281))
  fireEvent.click(schedule)
  fireEvent.click(screen.getByText('Reset demo'))
  expect((screen.getByLabelText('Channel') as HTMLSelectElement).value).toBe(
    'X',
  )
  expect(
    screen.getByRole('button', { name: 'X' }).getAttribute('aria-pressed'),
  ).toBe('true')
})
