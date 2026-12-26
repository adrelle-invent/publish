import { lazy, Suspense, useEffect, useState } from 'react'
import {
  createBrowserRouter,
  RouterProvider,
  Navigate,
  Route,
  Routes,
} from 'react-router'
import { onAuthStateChanged, type User } from 'firebase/auth'
import { auth } from './lib/firebase'
import Status from './Status'
import { WorkspaceApp } from './features/workspaces/Workspace'

const AuthForm = lazy(async () => ({
  default: (await import('./features/auth/AuthForm')).AuthForm,
}))

function Session() {
  const [user, setUser] = useState<User | null>()
  useEffect(() => {
    if (!auth) return
    return onAuthStateChanged(auth, setUser)
  }, [])
  if (!auth) return <p role="alert">Authentication is not configured.</p>
  if (user === undefined) return <p role="status">Restoring session…</p>
  if (user)
    return (
      <Routes>
        {['/login', '/register', '/forgot-password'].map((path) => (
          <Route key={path} path={path} element={<Navigate replace to="/" />} />
        ))}
        <Route path="*" element={<WorkspaceApp key={user.uid} user={user} />} />
      </Routes>
    )
  return (
    <Suspense fallback={<p role="status">Loading…</p>}>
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
