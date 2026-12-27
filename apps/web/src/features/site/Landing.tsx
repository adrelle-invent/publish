import { Link } from 'react-router'
import {
  ArrowRight,
  Check,
  CirclePlay,
  Sparkles,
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
            <span className="inline-flex items-center gap-2 rounded-full border border-primary-border bg-primary-tint px-3.5 py-1.5 text-[13px] font-medium text-primary">
              <Sparkles size={15} /> Social media management
            </span>
            <h1 className="hero-headline mt-6">
              Social media,<em className="site-serif">made simple.</em>
            </h1>
            <p className="mt-6 max-w-[29rem] text-lg leading-[1.65] text-neutral-foreground max-[850px]:mx-auto lg:text-[19px]">
              Plan your content, schedule posts, and keep track of every channel
              from one beautifully simple workspace.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3 max-[850px]:justify-center">
              <Link
                className="button button-primary button-lg px-6!"
                to={signedIn ? '/' : '/register'}
              >
                {signedIn ? 'Open workspace' : 'Get started free'}{' '}
                <ArrowRight size={18} />
              </Link>
              <Link
                className="button button-outline button-lg px-5!"
                to="/demo"
              >
                <CirclePlay size={19} />
                Try demo
              </Link>
            </div>
            <div className="mt-5 flex items-center gap-2 text-sm text-neutral-foreground max-[850px]:justify-center">
              <Check className="text-primary" size={17} />
              No credit card required
            </div>
          </div>
          <Preview />
        </div>
      </section>
      <section className="border-y border-border bg-card py-10 text-center">
        <p className="mb-7 text-sm font-medium text-neutral-foreground">
          Explore the channels in our demo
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
      <section className="bg-primary-tint px-5 py-18 text-center">
        <h2 className="site-title mb-7">Ready to plan your next post?</h2>
        <Link
          to={signedIn ? '/compose' : '/register'}
          className="button button-primary button-lg"
        >
          Start creating <ArrowRight size={18} />
        </Link>
      </section>
    </>
  )
}
