import {
  Bookmark,
  CalendarCheck,
  Heart,
  MessageCircle,
  Send,
  TrendingUp,
  Stars,
} from 'lucide-react'
import { examples } from './content'
import { Network } from './Network'

export function Preview() {
  const post = examples[0]
  return (
    <figure
      className="showcase"
      aria-label="Example of a scheduled post and sample reach"
    >
      <svg
        className="absolute inset-0 size-full text-primary"
        viewBox="0 0 560 490"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M58 157C-65 345 150 516 393 401S582 44 394 71"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeDasharray="6 7"
          opacity=".45"
        />
        <g fill="currentColor">
          <path d="M76 253q2 17 17 18-15 2-17 18-2-16-17-18 15-1 17-18" />
          <path d="M49 284q1 8 9 10-8 1-9 10-1-9-9-10 8-2 9-10" />
        </g>
      </svg>
      <div className="post-sample card">
        <div className="flex items-center gap-[.72em] p-[1em]">
          <img
            src={examples[3].photo}
            alt=""
            className="size-[2.55em] rounded-full object-cover"
          />
          <div className="mr-auto">
            <div className="flex items-center gap-1 font-semibold">
              Studio Nomad{' '}
              <svg
                viewBox="0 0 20 20"
                className="size-[1em] text-primary"
                aria-hidden="true"
              >
                <circle cx="10" cy="10" r="9" fill="currentColor" />
                <path
                  d="m6 10 3 3 5-6"
                  fill="none"
                  stroke="white"
                  strokeWidth="2"
                />
              </svg>
            </div>
            <div className="text-[.82em] text-neutral-foreground">
              {post.place}
            </div>
          </div>
          <Network name="Instagram" mono size={20} />
        </div>
        <img
          className="aspect-[1.15] w-full object-cover"
          src={post.photo}
          alt={post.alt}
          fetchPriority="high"
        />
        <div className="flex gap-[.85em] p-[1em] [&_svg]:size-[1.55em] [&_svg]:stroke-[1.8]">
          <Heart fill="#ff5268" stroke="#ff5268" />
          <MessageCircle />
          <Send />
          <Bookmark className="ml-auto" />
        </div>
      </div>
      <div className="float-tile schedule-tag flex items-center gap-[.85em]">
        <span className="grid size-[3em] place-items-center rounded-xl bg-success-tint text-emerald-600">
          <CalendarCheck className="size-[1.55em]" />
        </span>
        <div>
          <strong className="font-semibold">Scheduled</strong>
          <div className="mt-0.5 text-[.85em] text-neutral-foreground">
            Tomorrow, 10:00 AM
          </div>
        </div>
      </div>
      <div className="float-tile reach-tag">
        <div className="text-[.88em] font-medium text-neutral-foreground">
          Sample reach
        </div>
        <div className="flex items-center justify-between gap-3">
          <strong className="text-[1.85em] font-semibold tracking-tight">
            {post.reach}
          </strong>
          <span className="flex items-center gap-1 text-[.85em] font-semibold text-emerald-600">
            <TrendingUp size={16} />
            {post.growth}
          </span>
        </div>
        <svg
          viewBox="0 0 178 50"
          aria-hidden="true"
          className="mt-[.35em] w-full text-primary"
        >
          <defs>
            <linearGradient id="area" x2="0" y2="1">
              <stop stopColor="currentColor" stopOpacity=".25" />
              <stop offset="1" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            d="M2 42 Q10 33 18 37 T37 32 T52 29 T73 22 T93 21 T112 18 T132 14 T157 12 T175 3 V50 H2Z"
            fill="url(#area)"
          />
          <path
            d="M2 42 Q10 33 18 37 T37 32 T52 29 T73 22 T93 21 T112 18 T132 14 T157 12 T175 3"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.7"
            strokeLinecap="round"
          />
        </svg>
      </div>
      <div className="float-tile instagram-tile">
        <Network name="Instagram" mono size={34} />
      </div>
      <div className="float-tile facebook-tile">
        <Network name="Facebook" size={37} />
      </div>
      <Stars
        aria-hidden="true"
        className="absolute right-[12%] top-[5%] size-[6%] rotate-12 text-primary"
      />
    </figure>
  )
}
