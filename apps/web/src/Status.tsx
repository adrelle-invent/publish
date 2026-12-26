import { useEffect, useState } from 'react'
import { isReady } from './lib/api'

function Status() {
  const [attempt, setAttempt] = useState(0)
  const [ready, setReady] = useState<boolean | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    void isReady(controller.signal).then(result => {
      if (!controller.signal.aborted) setReady(result)
    })
    return () => controller.abort()
  }, [attempt])

  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 p-6 text-slate-950">
      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-3xl font-bold tracking-tight">AD. Publish</h1>
        <p role="status" className="my-6 flex items-center gap-3 text-slate-700">
          <span className={`size-2 rounded-full ${ready === null ? 'bg-slate-400' : ready ? 'bg-emerald-600' : 'bg-amber-600'}`} />
          {ready === null ? 'Checking connection…' : ready ? 'API and services are ready' : 'API or required service unavailable'}
        </p>
        <button className="rounded-lg bg-slate-950 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50"
          disabled={ready === null} onClick={() => { setReady(null); setAttempt(n => n + 1) }}>
          Check again
        </button>
      </section>
    </main>
  )
}

export default Status
