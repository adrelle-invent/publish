import { useEffect } from 'react'
import { Navigate, useLocation } from 'react-router'
import { Header } from './Header'
import { Landing, Features } from './Landing'
import { Footer } from './Footer'
import { Demo } from './Demo'
import { Integrations } from './Product'
import { Information } from './Information'
import { columns, pages, pathFor } from './content'
import './site.css'

export default function Site({ signedIn }: { signedIn: boolean }) {
  const { pathname: raw, hash, search } = useLocation()
  const pathname = raw.replace(/\/+$/, '') || '/'
  const title = pages.find((name) => pathFor(name) === pathname)
  useEffect(() => {
    const original = document.title
    document.title = title
      ? title + ' · AD. Publish'
      : pathname === '/demo'
        ? 'Interactive demo · AD. Publish'
        : original
    window.scrollTo(0, 0)
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView()
    return () => {
      document.title = original
    }
  }, [pathname, hash, title])
  if (title && (title === 'Pricing' || columns.Company.includes(title)))
    return <Navigate to="/home" replace />
  return (
    <div className="bg-card">
      <Header key={pathname} signedIn={signedIn} />
      <main>
        {pathname === '/demo' ? (
          <Demo key={search} />
        ) : title === 'Features' ? (
          <Features standalone />
        ) : title === 'Integrations' ? (
          <Integrations />
        ) : title ? (
          <Information title={title} />
        ) : (
          <Landing signedIn={signedIn} />
        )}
      </main>
      <Footer />
    </div>
  )
}
