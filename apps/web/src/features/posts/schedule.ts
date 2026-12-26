export const zone = Intl.DateTimeFormat().resolvedOptions().timeZone

export function localInput(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16)
}

export function futureTime(value: string) {
  const date = new Date(value)
  if (!(date.getTime() > Date.now()) || localInput(date) !== value) return null
  return date.toISOString()
}
