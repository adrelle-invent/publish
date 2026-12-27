import { useState } from 'react'
import { Link } from 'react-router'
import { ArrowRight, Check } from 'lucide-react'
import { networks } from './content'
import { Network } from './Network'

const plans = [
  {
    name: 'Starter',
    price: 0,
    for: 'For your own channels',
    perks: ['1 social account', '10 scheduled posts', 'Content calendar'],
  },
  {
    name: 'Creator',
    price: 15,
    for: 'For a growing audience',
    perks: [
      '5 social accounts',
      'Unlimited scheduled posts',
      'Performance reports',
    ],
  },
  {
    name: 'Studio',
    price: 45,
    for: 'For collaborative teams',
    perks: ['20 social accounts', '5 team members', 'Approval workflows'],
  },
]
export function Pricing() {
  const [year, setYear] = useState(false)
  return (
    <section className="site-width py-16 text-center">
      <span className="badge badge-info">Plan preview</span>
      <h1 className="site-title my-4">
        Room to <em className="site-serif">grow.</em>
      </h1>
      <p className="text-neutral-foreground">
        Compare sample plans. No billing or subscriptions are active.
      </p>
      <div className="my-8 inline-flex rounded-xl bg-background p-1">
        {['Monthly', 'Yearly · save 20%'].map((period, i) => (
          <button
            key={period}
            aria-pressed={year === !!i}
            onClick={() => setYear(!!i)}
            className={
              'button ' + (year === !!i ? 'button-primary' : 'button-ghost')
            }
          >
            {period}
          </button>
        ))}
      </div>
      <div className="grid gap-5 text-left md:grid-cols-3">
        {plans.map((plan) => (
          <article
            key={plan.name}
            className={
              'card gap-5 p-7 ' +
              (plan.name === 'Creator' ? 'border-primary!' : '')
            }
          >
            <h2 className="text-2xl!">{plan.name}</h2>
            <p className="text-neutral-foreground">{plan.for}</p>
            <p>
              <strong className="text-4xl tracking-tight">
                ${year ? Math.round(plan.price * 12 * 0.8) : plan.price}
              </strong>{' '}
              / {year ? 'year' : 'month'}
            </p>
            <ul className="grid gap-3 py-3">
              {plan.perks.map((perk) => (
                <li className="flex items-center gap-2 text-sm" key={perk}>
                  <Check size={17} className="text-primary" />
                  {perk}
                </li>
              ))}
            </ul>
            <Link
              className={
                'button mt-auto ' +
                (plan.name === 'Creator' ? 'button-primary' : 'button-outline')
              }
              to="/demo"
            >
              Explore the demo
              <ArrowRight size={16} />
            </Link>
          </article>
        ))}
      </div>
    </section>
  )
}
const uses = [
  'Plan a photo series for your grid.',
  'Schedule photos, links and updates for your Pages.',
  'Share a company update with your network.',
  'Draft short updates during a launch.',
  'Plan a week of short videos.',
  'Collect campaign ideas for a themed board.',
  'Organize a video release calendar.',
]
export function Integrations() {
  return (
    <section className="site-width py-16">
      <h1 className="site-title">
        Your social <em className="site-serif">channels.</em>
      </h1>
      <p className="my-6 max-w-xl leading-7 text-neutral-foreground">
        Connect Facebook Pages in your workspace. Explore other channels with
        sample posts in the demo.
      </p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {networks.map((name, i) => (
          <article
            id={name}
            className="card scroll-mt-5 gap-5 p-6 target:border-primary!"
            key={name}
          >
            <div className="flex items-center gap-2">
              <Network name={name} />
              <h2 className="text-xl!">{name}</h2>
              {name !== 'Facebook' && (
                <span className="badge badge-info">Preview</span>
              )}
            </div>
            <p className="text-neutral-foreground">{uses[i]}</p>
            <Link
              className="mt-auto flex items-center gap-2 text-sm font-semibold text-primary"
              to={name === 'Facebook' ? '/accounts' : '/demo?channel=' + name}
            >
              {name === 'Facebook' ? 'Manage accounts' : 'Try in demo'}{' '}
              <ArrowRight size={16} />
            </Link>
          </article>
        ))}
      </div>
    </section>
  )
}
