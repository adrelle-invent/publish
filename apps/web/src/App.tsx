import { Loading } from './States'
import { lazy, Suspense, useEffect, useState } from 'react'
import {
  createBrowserRouter,
  RouterProvider,
  Navigate,
  Route,
  Routes,
  useLocation,
} from 'react-router'
import { onAuthStateChanged, type User } from 'firebase/auth'
import { auth } from './lib/firebase'
import { pages, pathFor } from './features/site/links'
import Status from './Status'
const WorkspaceApp = lazy(async () => ({
  default: (await import('./features/workspaces/Workspace')).WorkspaceApp,
}))
const Site = lazy(() => import('./features/site/Site'))

const AuthForm = lazy(async () => ({
  default: (await import('./features/auth/AuthForm')).AuthForm,
}))

function Session() {
  const [user, setUser] = useState<User | null>()
  const { pathname: raw } = useLocation()
  const pathname = raw.replace(/\/+$/, '') || '/'
  useEffect(() => {
    if (!auth) return
    return onAuthStateChanged(auth, setUser)
  }, [])
  if (
    pathname === '/home' ||
    pathname === '/demo' ||
    pages.some((page) => pathFor(page) === pathname) ||
    (pathname === '/' && !user)
  )
    return (
      <Suspense fallback={<Loading page label="Loading…" />}>
        <Site signedIn={!!user} />
      </Suspense>
    )
  if (!auth && !['/login', '/register', '/forgot-password'].includes(pathname))
    return <Navigate to="/login" replace />
  if (auth && user === undefined)
    return <Loading page label="Restoring session…" />
  if (user)
    return (
      <Routes>
        {['/login', '/register', '/forgot-password'].map((path) => (
          <Route key={path} path={path} element={<Navigate replace to="/" />} />
        ))}
        <Route
          path="*"
          element={
            <Suspense
              fallback={<Loading page label="Opening your workspace…" />}
            >
              <WorkspaceApp key={user.uid} user={user} />
            </Suspense>
          }
        />
      </Routes>
    )
  return (
    <Suspense fallback={<Loading page label="Loading…" />}>
      <Routes>
        <Route path="/login" element={<AuthForm key="login" mode="login" />} />
        <Route
          path="/register"
          element={<AuthForm key="register" mode="register" />}
        />
        <Route
          path="/forgot-password"
          element={<AuthForm key="reset" mode="reset" />}
        />
        <Route path="*" element={<Navigate replace to="/login" />} />
      </Routes>
    </Suspense>
  )
}

const router = createBrowserRouter([
  { path: '/status', element: <Status /> },
  { path: '*', element: <Session /> },
])

export default function App() {
  return <RouterProvider router={router} />
}
