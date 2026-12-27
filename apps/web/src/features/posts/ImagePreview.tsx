import { useEffect, useState } from 'react'
import { api } from '../../lib/api'
import type { Context } from './types'

export function ImagePreview({
  user,
  workspaceId,
  image,
  crop = false,
}: Context & { image: string | File; crop?: boolean }) {
  const [preview, setPreview] = useState<{
    image: string | File
    src: string
  }>()
  const src = preview?.image === image ? preview.src : ''
  const failed = preview?.image === image && !preview.src
  useEffect(() => {
    const controller = new AbortController()
    let url = ''
    const blob =
      typeof image === 'string'
        ? api<Blob>(
            user,
            'workspaces/' + workspaceId + '/media/' + image,
            controller.signal,
          )
        : Promise.resolve(image)
    void blob
      .then((value) => {
        if (!controller.signal.aborted) {
          url = URL.createObjectURL(value)
          setPreview({ image, src: url })
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setPreview({ image, src: '' })
      })
    return () => {
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [image, user, workspaceId])
  if (!src)
    return (
      <p className="p-4 text-sm">
        {failed ? 'Image unavailable' : 'Loading image…'}
      </p>
    )
  return (
    <img
      className={
        crop
          ? 'absolute inset-0 size-full object-cover'
          : 'max-h-80 w-full object-contain bg-background'
      }
      src={src}
      alt="Post attachment"
    />
  )
}
