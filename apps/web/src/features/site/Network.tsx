import {
  siInstagram,
  siFacebook,
  siX,
  siTiktok,
  siPinterest,
  siYoutube,
  siGithub,
} from 'simple-icons'
const marks = {
  Instagram: siInstagram,
  Facebook: siFacebook,
  X: siX,
  TikTok: siTiktok,
  Pinterest: siPinterest,
  YouTube: siYoutube,
  GitHub: siGithub,
}
export function Network({
  name,
  mono = false,
  size = 24,
}: {
  name: string
  mono?: boolean
  size?: number
}) {
  const mark = marks[name as keyof typeof marks]
  const plain = mono || ['X', 'TikTok', 'GitHub'].includes(name)
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={
        plain
          ? 'currentColor'
          : name === 'Instagram'
            ? '#E5437D'
            : mark
              ? '#' + mark.hex
              : '#0a66c2'
      }
    >
      <path
        fillRule="evenodd"
        d={
          mark?.path ??
          'M3 1h18a2 2 0 0 1 2 2v18a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V3a2 2 0 0 1 2-2Zm1.6 8.2v10.4h3.2V9.2Zm1.6-5.3a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8ZM10 9.2v10.4h3.2v-5.2c0-1.5.3-2.7 2-2.7s1.7 1.5 1.7 2.8v5.1h3.2V14c0-2.9-.6-5-3.9-5a3.5 3.5 0 0 0-3.1 1.7V9.2Z'
        }
      />
    </svg>
  )
}
