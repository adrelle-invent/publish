import { Link } from 'react-router'
import { ArrowRight } from 'lucide-react'
import { networks } from './content'
import { Network } from './Network'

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
        Explore each channel with sample posts in the demo. The personal app
        also supports publishing to Facebook Pages.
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
              to={'/demo?channel=' + name}
            >
              Try in demo
              <ArrowRight size={16} />
            </Link>
          </article>
        ))}
      </div>
    </section>
  )
}
