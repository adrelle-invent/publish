import { Atlas } from './Atlas'
import { Link } from 'react-router'
import {
  ArrowRight,
  Code2,
  CirclePlay,
  CalendarDays,
  ChartNoAxesCombined,
  PenLine,
} from 'lucide-react'
import { Preview } from './Preview'
import { networks } from './content'
import { Network } from './Network'

export function Features({ standalone = false }: { standalone?: boolean }) {
  const Heading = standalone ? 'h1' : 'h2'
  return (
    <section className="site-width py-20 lg:py-26">
      <Heading className="site-title text-center">
        From first draft to <em className="site-serif">published.</em>
      </Heading>
      <div className="mt-12 grid gap-5 md:grid-cols-3">
        {[
          {
            Icon: PenLine,
            name: 'Write once',
            text: 'Draft a caption, attach a photo or link, and preview your post before sharing it with your Pages.',
          },
          {
            Icon: CalendarDays,
            name: 'Plan your week',
            text: 'Pick a time in your own time zone. See your upcoming posts together and move them when plans change.',
          },
          {
            Icon: ChartNoAxesCombined,
            name: 'See what resonates',
            text: 'Preview sample reach and engagement trends to explore what reporting could look like.',
            demo: true,
          },
        ].map(({ Icon, name, text, demo }) => (
          <article key={name} className="card gap-4 p-7">
            <span className="grid size-12 place-items-center rounded-xl bg-primary-tint text-primary">
              <Icon />
            </span>
            <h3 className="text-xl! font-semibold!">
              {name}{' '}
              {demo && (
                <span className="badge badge-info align-middle">Preview</span>
              )}
            </h3>
            <p className="leading-7 text-neutral-foreground">{text}</p>
            <Link
              className="mt-auto flex items-center gap-2 pt-3 text-sm font-semibold text-primary"
              to="/demo"
            >
              {demo ? 'View sample insights' : 'Try the demo'}{' '}
              <ArrowRight size={16} />
            </Link>
          </article>
        ))}
      </div>
    </section>
  )
}

export function Landing({ signedIn }: { signedIn: boolean }) {
  return (
    <>
      <section className="hero-sky overflow-hidden">
        <div className="site-width hero-grid">
          <div>
            <h1 className="hero-headline">
              Social media,<em className="site-serif">made simple.</em>
            </h1>
            <p className="mt-6 max-w-[29rem] text-lg leading-[1.65] text-neutral-foreground max-[850px]:mx-auto lg:text-[19px]">
              I built AD. Publish to plan my posts, preview them across seven
              channels, and keep my publishing schedule in one place.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3 max-[850px]:justify-center">
              <Link
                className="button button-primary button-lg px-6!"
                to={signedIn ? '/' : '/demo'}
              >
                <CirclePlay size={19} />
                {signedIn ? 'Open overview' : 'Explore demo'}
              </Link>
              <Link
                className="button button-outline button-lg px-5!"
                to="/home#engineering"
              >
                <Code2 size={18} /> View architecture
              </Link>
            </div>
            <p className="mt-5 text-sm text-neutral-foreground">
              Try the planner with sample posts and metrics. No sign-in needed.
            </p>
          </div>
          <Preview />
        </div>
      </section>
      <section className="border-y border-border bg-card py-10 text-center">
        <p className="mb-7 text-sm font-medium text-neutral-foreground">
          Seven channels to explore in the demo
        </p>
        <div className="site-width flex flex-wrap items-center justify-center gap-x-9 gap-y-6 lg:justify-between">
          {networks.map((name) => (
            <Link
              key={name}
              to={'/integrations#' + name}
              className="flex items-center gap-2 text-lg font-semibold tracking-tight hover:text-primary"
            >
              <Network name={name} size={25} />
              {name === 'X' ? <span className="sr-only">X</span> : name}
            </Link>
          ))}
        </div>
      </section>
      <Features />
      <section
        id="engineering"
        aria-labelledby="architecture-title"
        className="border-y border-border bg-card-nested"
      >
        <div className="site-width grid gap-10 py-16 lg:grid-cols-2 lg:gap-20 lg:py-24">
          <div>
            <h2 id="architecture-title" className="site-title">
              System <em className="site-serif">architecture</em>
            </h2>
            <p className="mt-5 max-w-md leading-7 text-neutral-foreground">
              The public demo runs in your browser. In the full app, scheduling
              runs on the server so posts can go out even after I close the tab.
            </p>
            <h3 className="mt-8 text-base! font-semibold">Tech stack</h3>
            <dl className="mt-3 grid gap-3 text-sm">
              {[
                ['Frontend', 'React, TypeScript, Vite'],
                ['API', 'Python, FastAPI, Firebase Auth'],
                ['Storage', 'Firestore, PostgreSQL'],
                ['Background jobs', 'Atlas, Celery, Redis'],
                ['Deployment', 'Docker Compose, Firebase Hosting (web)'],
              ].map(([layer, tools]) => (
                <div key={layer} className="grid gap-1 sm:grid-cols-[9rem_1fr]">
                  <dt className="font-medium">{layer}</dt>
                  <dd className="text-neutral-foreground">{tools}</dd>
                </div>
              ))}
            </dl>
            <Link
              className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline"
              to="/home#atlas"
            >
              Explore Atlas <ArrowRight size={16} />
            </Link>
          </div>
          <ol className="divide-y divide-border">
            {[
              [
                'Preview a draft',
                'React renders the same draft in seven formats. Switching channels updates the layout and character count without changing the original text.',
              ],
              [
                'Schedule one job per Page',
                'FastAPI verifies the Firebase sign-in and checks ownership before saving a draft in Firestore. The API confirms scheduling only after PostgreSQL records a job for every selected Facebook Page.',
              ],
              [
                'Run jobs with Atlas',
                'Atlas tracks delivery attempts and stores a result for each Page. A background projector updates Firestore so the app can show partial success when only some Pages receive the post.',
              ],
            ].map(([title, body], index) => (
              <li key={title} className="flex gap-5 py-6 first:pt-0 last:pb-0">
                <span className="pt-1 text-sm font-semibold tabular-nums text-primary">
                  0{index + 1}
                </span>
                <div>
                  <h3 className="text-lg! font-semibold">{title}</h3>
                  <p className="mt-2 leading-7 text-neutral-foreground">
                    {body}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <Atlas />
      <section id="about" className="site-width py-18 text-center">
        <h2 className="site-title">
          About <em className="site-serif">AD. Publish</em>
        </h2>
        <p className="mx-auto my-6 max-w-xl leading-7 text-neutral-foreground">
          Plan a week of social posts in one calendar. Draft captions, preview
          posts across seven channels, and adjust your schedule as plans change.
          Try it with sample posts and reach data in the demo. Nothing you edit
          goes live.
        </p>
        <Link to="/demo" className="button button-primary button-lg">
          Open the demo <ArrowRight size={18} />
        </Link>
      </section>
    </>
  )
}
