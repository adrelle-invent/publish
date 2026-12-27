import { Link } from 'react-router'
import { Brand } from '../../Brand'
import { columns, legal, pathFor, socials } from './content'
import { Network } from './Network'
const year = new Date().getFullYear()
const linkStyle =
  'transition-colors hover:text-primary hover:underline underline-offset-4'
export function Footer() {
  return (
    <footer className="border-t border-border bg-card text-sm text-neutral-foreground">
      <div className="site-width">
        <div className="grid gap-10 py-12 lg:grid-cols-2 lg:py-16">
          <div>
            <Link to="/home">
              <Brand />
            </Link>
            <p className="mt-5 max-w-sm leading-6">
              Engineered for reliability. Designed for scale. Built to evolve.
            </p>
            <ul
              className="mt-5 flex gap-4 text-foreground"
              aria-label="Social media"
            >
              {socials.map((name) => (
                <li key={name}>
                  <Link
                    to={pathFor(name)}
                    aria-label={name}
                    className="button button-icon hover:text-primary!"
                  >
                    <Network name={name} mono size={20} />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="grid grid-cols-2 gap-7 min-[375px]:grid-cols-[1fr_auto_1fr] min-[375px]:gap-3 sm:grid-cols-3 sm:gap-8 lg:justify-self-end lg:gap-16">
            {Object.entries(columns).map(([heading, items]) => (
              <div key={heading}>
                <h2 className="text-sm! font-semibold! text-foreground">
                  {heading}
                </h2>
                <ul className="mt-4 space-y-3">
                  {items.map((item) => (
                    <li key={item}>
                      <Link className={linkStyle} to={pathFor(item)}>
                        {item}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
        <div className="flex flex-col-reverse gap-5 border-t border-border py-7 text-xs sm:flex-row sm:items-center sm:justify-between">
          <p>© {year} AD. Publish. All rights reserved.</p>
          <ul className="flex flex-wrap gap-x-5 gap-y-3">
            {legal.map((item) => (
              <li key={item}>
                <Link to={pathFor(item)} className={linkStyle + ' underline'}>
                  {item}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </footer>
  )
}
