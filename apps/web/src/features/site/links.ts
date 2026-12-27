export const columns = {
  Product: ['Features', 'Pricing', 'Integrations', 'Changelog'],
  Resources: ['Documentation', 'Tutorials', 'Blog', 'Support'],
  Company: ['About', 'Careers', 'Contact', 'Partners'],
}
export const legal = ['Privacy Policy', 'Terms of Service']
export const networks = [
  'Instagram',
  'Facebook',
  'LinkedIn',
  'X',
  'TikTok',
  'Pinterest',
  'YouTube',
] as const
export const socials = ['X', 'Instagram', 'LinkedIn', 'GitHub'] as const
export const pathFor = (label: string) =>
  '/' + label.toLowerCase().replaceAll(' ', '-')
export const pages = [...Object.values(columns).flat(), ...legal, ...socials]
