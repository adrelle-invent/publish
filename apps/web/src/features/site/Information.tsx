import { Link } from 'react-router'
import { ArrowRight } from 'lucide-react'
import { examples, socials } from './content'
import { Network } from './Network'

const guides: Record<string, [string, string, string][]> = {
  Documentation: [
    [
      'Connect a Page',
      'Open Accounts and choose Connect Facebook. Sign in with the profile that manages your Page, choose the Pages you want, and confirm. A Demo badge means you are working with sample Pages.',
      '/accounts',
    ],
    [
      'Write a post',
      'In Compose, choose your Pages and add a message. Attach a PNG or JPEG photo, or include a link. Save your work as a draft to come back later.',
      '/compose',
    ],
    [
      'Schedule and edit',
      'Choose Schedule for later, check your time zone and confirm. Open Calendar to change the time or cancel before publishing starts.',
      '/calendar',
    ],
  ],
  Tutorials: [
    [
      'Plan a travel series',
      'Open the demo calendar, choose the Santorini photo, and write a question for your audience. Pick a weekday and schedule the post. Try moving it to the weekend.',
      '/demo',
    ],
    [
      'Turn a draft into a post',
      'Open Posts and filter by Drafts. Edit a saved idea, select a Page, and check the preview. Choose Publish now only when you’re ready to share it.',
      '/posts?view=draft',
    ],
    [
      'Review a campaign',
      'Open publication history and select View results for a post. Check each Page before retrying a failed post.',
      '/publications',
    ],
  ],
  Blog: [
    [
      'Start with a weekly rhythm',
      'Try a question on Monday, a behind-the-scenes photo on Wednesday, and a weekend guide on Friday. Leave space for the unexpected.',
      '/demo',
    ],
    [
      'Make the first line count',
      'Start with a detail your reader can picture. “The ferry leaves at six” sets a scene faster than “Here are our top island travel tips.”',
      '/demo',
    ],
    [
      'Give a photo a second life',
      'Use a landscape shot for a destination guide. Later, revisit the same scene with a practical tip about the best time to arrive.',
      '/demo',
    ],
  ],
  Support: [
    [
      'Why can’t I select a Page?',
      'Check that your Facebook profile can create content on the Page. Reconnect the Page and grant publishing access.',
      '/accounts',
    ],
    [
      'Can I change a scheduled post?',
      'You can change the time in Calendar before publishing starts. To change the content, cancel the scheduled post and create a new draft.',
      '/calendar',
    ],
    [
      'Did my post go out?',
      'Open the post results. If the result is uncertain, check the destination Page before trying again.',
      '/posts',
    ],
  ],
  Changelog: [
    [
      'Publication history',
      'Review each Page separately and check the outcome of a post without leaving your workspace.',
      '/publications',
    ],
    [
      'Publishing calendar',
      'Switch months, filter by day and reschedule a post for all selected Pages together.',
      '/calendar',
    ],
    [
      'Photo posts',
      'Preview your image and caption together before sharing them.',
      '/compose',
    ],
  ],
  About: [
    [
      'A smaller publishing routine',
      'AD. Publish brings writing, scheduling, and review together so creators can spend more time on the stories they want to tell.',
      '/features',
    ],
    [
      'Made for people behind the Pages',
      'From solo creators to small studios, the goal is a clear answer to one question. What are we sharing next?',
      '/demo',
    ],
  ],
  Careers: [
    [
      'Product designer',
      'Sample role · Remote. Shape the drafting and calendar experience for independent creators. Applications are closed.',
      '/about',
    ],
    [
      'Customer educator',
      'Sample role · Remote. Help creators turn their questions into practical publishing guides. Applications are closed.',
      '/tutorials',
    ],
  ],
  Contact: [
    [
      'Product help',
      'Browse answers about account access, scheduling and publishing. Direct messaging is unavailable in this preview.',
      '/support',
    ],
    [
      'Business enquiries',
      'Explore example plans and partner programs. No contact information is collected here.',
      '/partners',
    ],
  ],
  Partners: [
    [
      'Creator educators',
      'Sample program for creators teaching workshops on content planning. Try the sample calendar in a class or tutorial.',
      '/demo',
    ],
    [
      'Agency studios',
      'Preview how an agency could plan campaigns for multiple brands. Partner enrollment is not open.',
      '/pricing',
    ],
  ],
  'Privacy Policy': [
    [
      'Demo content',
      'The interactive demo uses example posts. Your demo edits live in this page and disappear when you leave or reload it.',
      '/demo',
    ],
    [
      'Workspace data',
      'Signing in opens a separate workspace with saved content and account connections. Avoid entering confidential information in the demo.',
      '/documentation',
    ],
  ],
  'Terms of Service': [
    [
      'Preview access',
      'The sample plans and metrics illustrate product ideas. Exploring them does not create a subscription.',
      '/pricing',
    ],
    [
      'Publishing responsibly',
      'Only share content you have permission to publish. Verify the destination Pages before confirming a live post.',
      '/documentation',
    ],
  ],
}
export function Information({ title }: { title: string }) {
  const entries = guides[title]
  const social = socials.some((n) => n === title)
  const example = ['Careers', 'Partners', 'Blog', 'Contact'].includes(title)
  const legal = title === 'Terms of Service' || title === 'Privacy Policy'
  return (
    <section className="site-width py-16">
      <div className="mb-3 flex items-center gap-2 text-sm font-medium text-primary">
        {social && <Network name={title} />}
        {social
          ? 'Sample profile · @adpublish'
          : legal
            ? 'Illustrative copy only · No published policy'
            : example
              ? 'Demo content'
              : 'AD. Publish'}
      </div>
      <h1 className="site-title mb-10">{title}</h1>
      {social ? (
        <div className="grid gap-5 sm:grid-cols-3">
          {examples.slice(0, 3).map((post) => (
            <article className="card" key={post.photo}>
              <img
                className="aspect-video object-cover"
                src={post.photo}
                alt={post.alt}
              />
              <p className="p-5">{post.caption}</p>
            </article>
          ))}
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {entries.map(([heading, text, link], i) => (
            <article key={heading} className="card gap-4 p-6">
              {title === 'Blog' && (
                <img
                  className="aspect-video rounded-xl object-cover"
                  src={examples[i].photo}
                  alt={examples[i].alt}
                />
              )}
              <h2 className="text-xl!">{heading}</h2>
              <p className="leading-7 text-neutral-foreground">{text}</p>
              <Link
                className="mt-auto flex items-center gap-2 pt-3 text-sm font-semibold text-primary"
                to={link}
              >
                {link === '/demo'
                  ? 'Explore demo'
                  : 'Open ' + link.split('?')[0].slice(1)}{' '}
                <ArrowRight size={15} />
              </Link>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
