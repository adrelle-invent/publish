import type { Channel } from '../posts/channelLimits'
import lake from '../../assets/lake.jpg'
import sea from '../../assets/santorini.jpg'
import coffee from '../../assets/coffee.jpg'
import village from '../../assets/manarola.jpg'
export const examples = [
  {
    photo: sea,
    alt: 'Whitewashed terraces overlooking the Aegean Sea',
    caption: 'An afternoon in Santorini. Where would you stop for lunch?',
    place: 'Santorini, Greece',
    reach: '24.8K',
    growth: '18.6%',
    time: '10:00',
    channel: 'Instagram',
  },
  {
    photo: coffee,
    alt: 'Friends sharing coffee',
    caption: 'A table for three at our favorite coffee spot.',
    place: 'Brooklyn, New York',
    reach: '18.2K',
    growth: '12.4%',
    time: '08:30',
    channel: 'Facebook',
  },
  {
    photo: village,
    alt: 'Colorful houses on the Italian coast',
    caption: 'Our guide to a slow weekend in Cinque Terre.',
    place: 'Manarola, Italy',
    reach: '32.1K',
    growth: '22.8%',
    time: '16:00',
    channel: 'Pinterest',
  },
  {
    photo: lake,
    alt: 'Rowboat on a mountain lake',
    caption: 'Morning on the water, before the first hike of the day.',
    place: 'Lake Braies, Italy',
    reach: '14.9K',
    growth: '9.2%',
    time: '09:00',
    channel: 'LinkedIn',
  },
] satisfies Array<{
  photo: string
  alt: string
  caption: string
  place: string
  reach: string
  growth: string
  time: string
  channel: Channel
}>
export * from './links'
