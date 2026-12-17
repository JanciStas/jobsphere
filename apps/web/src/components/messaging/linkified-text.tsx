import { linkifySegments } from '@/lib/messaging/constants'

/**
 * Renders raw message text safely: React escapes every text node, and only http(s) URLs
 * become links (new tab, no referrer, no SEO credit).
 */
export function LinkifiedText({ text }: { text: string }) {
  return (
    <>
      {linkifySegments(text).map((segment, index) =>
        segment.type === 'link' ? (
          <a
            key={index}
            href={segment.value}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="break-all underline underline-offset-2"
          >
            {segment.value}
          </a>
        ) : (
          <span key={index}>{segment.value}</span>
        ),
      )}
    </>
  )
}
