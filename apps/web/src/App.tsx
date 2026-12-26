import { useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { onAuthStateChanged, signOut, type User } from 'firebase/auth'
import { auth } from './lib/firebase'
import { AuthForm } from './features/auth/AuthForm'
import Status from './Status'

function Session() {
  const [user, setUser] = useState<User | null>()
  useEffect(() => {
    if (!auth) return
    return onAuthStateChanged(auth, setUser)
  }, [])
  if (!auth) return <p role="alert">Authentication is not configured.</p>
  if (user === undefined) return <p role="status">Restoring session…</p>
  if (user) return <button onClick={() => void signOut(auth!)}>Sign out</button>
  return <Routes>
    <Route path="/login" element={<AuthForm key="login" mode="login"/>}/>
    <Route path="/register" element={<AuthForm key="register" mode="register"/>}/>
    <Route path="/forgot-password" element={<AuthForm key="reset" mode="reset"/>}/>
    <Route path="*" element={<Navigate replace to="/login"/>}/>
  </Routes>
}

export default function App() {
  return <BrowserRouter><Routes>
    <Route path="/status" element={<Status/>}/>
    <Route path="*" element={<Session/>}/>
  </Routes></BrowserRouter>
}
