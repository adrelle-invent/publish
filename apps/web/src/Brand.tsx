export function Brand() {
  return (
    <span className="inline-flex items-center gap-2 text-xl font-semibold tracking-tight">
      <svg aria-hidden="true" viewBox="0 0 36 36" width="36" height="36">
        <rect width="36" height="36" rx="10" fill="var(--primary)" />
        <path
          fill="var(--primary-foreground)"
          d="M6 15 30 6l-9 24-4-10 8-9-10 7Z"
        />
      </svg>
      AD. Publish
    </span>
  )
}
