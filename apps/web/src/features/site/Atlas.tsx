import { useState } from 'react'
import { Workflow } from 'lucide-react'

const scenarios = [
  {
    name: 'Success',
    steps: [
      ['running', 'Mark effect_started and send the request.'],
      [
        'completed',
        'Store the Facebook post ID and project the result to Firestore.',
      ],
    ],
    outcome: 'Confirmed delivery',
    reason:
      'The result is durable in PostgreSQL. If the Firestore update fails, the projector can retry it without publishing again.',
  },
  {
    name: 'Worker crash',
    steps: [
      ['running', 'The worker stops before setting effect_started.'],
      [
        'pending',
        'The lease expires. Recovery schedules another attempt with backoff.',
      ],
      [
        'running',
        'A new worker claims attempt 2. The old attempt can no longer commit.',
      ],
    ],
    outcome: 'Safe to retry',
    reason:
      'The first worker never obtained permission to call Facebook. Atlas checks the attempt number and lease before authorizing a write. Automatic retries stop after five attempts.',
  },
  {
    name: 'Lost response',
    steps: [
      [
        'running',
        'Mark effect_started. Facebook accepts the post, but the response times out.',
      ],
      ['unknown', 'Record the uncertain outcome and stop automatic retries.'],
    ],
    outcome: 'Manual review required',
    reason:
      'A timeout cannot prove that the post failed. The owner can check the Page and verify the existing post ID. Blindly sending again could create a duplicate.',
  },
] as const

function JobTrace() {
  const [index, select] = useState(0)
  const scenario = scenarios[index]
  const steps = [
    ['pending', 'Commit the job and its outbox entry together.'],
    ['queued', 'Send the job ID through Redis to Celery.'],
    ['running', 'Claim attempt 1 with a 20-second lease.'],
    ...scenario.steps,
  ]
  return (
    <div className="card min-w-0 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-card-nested px-5 py-4">
        <h3 className="flex items-center gap-2 text-base! font-semibold">
          <Workflow size={19} className="text-primary" /> Job trace
        </h3>
        <span className="text-xs text-neutral-foreground">
          Simulation · facebook.publish
        </span>
      </div>
      <div className="p-4 sm:p-6">
        <div
          role="group"
          aria-label="Job scenario"
          className="flex flex-wrap gap-2"
        >
          {scenarios.map(({ name }, i) => (
            <button
              key={name}
              type="button"
              aria-pressed={i === index}
              onClick={() => select(i)}
              className="cursor-pointer rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-card-nested aria-pressed:border-primary aria-pressed:bg-primary-tint aria-pressed:text-primary"
            >
              {name}
            </button>
          ))}
        </div>
        <div aria-live="polite" aria-atomic="true">
          <ol className="my-6 ml-1">
            {steps.map(([state, explanation], i) => (
              <li
                key={i}
                className="relative grid gap-1 border-l border-border pb-5 pl-5 text-sm leading-5 last:border-transparent last:pb-0 sm:grid-cols-[6rem_1fr]"
              >
                <span
                  aria-hidden="true"
                  className="absolute top-1 -left-1.5 size-3 rounded-full border-2 border-card bg-primary"
                />
                <code className="text-xs font-semibold leading-5 text-primary">
                  {state}
                </code>
                <span>{explanation}</span>
              </li>
            ))}
          </ol>
          <div className="rounded-lg bg-card-nested p-4 text-sm">
            <strong>{scenario.outcome}</strong>
            <p className="mt-1 leading-6 text-neutral-foreground">
              {scenario.reason}
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

export function Atlas() {
  return (
    <section
      id="atlas"
      aria-labelledby="atlas-title"
      className="border-b border-border"
    >
      <div className="site-width py-16 lg:py-24">
        <div className="grid items-start gap-10 lg:grid-cols-2 lg:gap-16">
          <div>
            <h2 id="atlas-title" className="site-title">
              Atlas <em className="site-serif">job engine</em>
            </h2>
            <p className="mt-5 max-w-lg text-lg leading-8 text-neutral-foreground">
              What if Facebook publishes a post, but the worker never gets a
              response? I built Atlas to decide when a retry is safe.
            </p>
            <dl className="mt-8 space-y-6">
              {[
                [
                  'Idempotent submission',
                  'Each Page gets a job keyed by its publication. PostgreSQL returns the existing job for a matching submission and rejects a different payload or schedule using the same key.',
                ],
                [
                  'Transactional outbox',
                  'The scheduler reserves due rows with FOR UPDATE SKIP LOCKED, then releases the lock before contacting Redis. Unclaimed jobs become eligible for dispatch again after 30 seconds.',
                ],
                [
                  'Worker leases',
                  'A conditional update lets one worker claim a due job. A heartbeat renews the lease every 5 seconds, up to a 90-second deadline. Atlas records effect_started before calling Facebook.',
                ],
              ].map(([title, body]) => (
                <div key={title}>
                  <dt className="font-semibold">{title}</dt>
                  <dd className="mt-1.5 text-sm leading-6 text-neutral-foreground">
                    {body}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
          <JobTrace />
        </div>
        <div className="mt-12 border-t border-border pt-8">
          <h3 className="text-lg! font-semibold">
            Synthetic reliability benchmark
          </h3>
          <dl className="my-6 grid grid-cols-2 gap-6 md:grid-cols-4">
            {[
              ['1,125', 'Jobs accepted'],
              ['847', 'Confirmed completions'],
              ['278', 'Uncertain outcomes'],
              ['0', 'Duplicate simulated writes'],
            ].map(([value, label]) => (
              <div className="flex flex-col-reverse gap-2" key={label}>
                <dt className="text-sm text-neutral-foreground">{label}</dt>
                <dd className="text-3xl font-semibold tabular-nums tracking-tight">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          <p className="max-w-3xl text-sm leading-6 text-neutral-foreground">
            Recorded locally with a simulated provider and two Celery processes.
            The test injected duplicate deliveries and lost responses. Zero
            duplicates in this run doesn’t guarantee exactly-once delivery to
            Facebook.
          </p>
          <details className="mt-4 text-sm">
            <summary className="cursor-pointer font-medium text-primary">
              Where throughput fell behind
            </summary>
            <p className="mt-3 max-w-3xl leading-6 text-neutral-foreground">
              In the 720-job run, submissions averaged 11.56 jobs per second.
              Workers finished 4.74 jobs per second including drain time. The
              95th percentile wait for a first claim reached 59.9 seconds,
              exceeding the 30-second redispatch interval. That allowed extra
              queue messages before the first claim.
            </p>
          </details>
        </div>
      </div>
    </section>
  )
}
