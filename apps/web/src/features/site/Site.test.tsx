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
import Site from './Site'
import { pages, pathFor } from './links'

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
it('gives the footer working product, resource, social and legal destinations', () => {
  visit('/')
  const footer = within(screen.getByRole('contentinfo'))
  for (const name of pages)
    expect(footer.getByRole('link', { name }).getAttribute('href')).toBe(
      pathFor(name),
    )
  fireEvent.click(footer.getByText('Pricing'))
  fireEvent.click(screen.getByText(/Yearly/))
  expect(screen.getByText('$144')).toBeTruthy()
})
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
