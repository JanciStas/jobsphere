/**
 * Content sections of an employer career page. Shared by the public page (rendered on the
 * server) and the live preview in the settings editor (rendered on the client), so it has
 * no hooks and no server-only imports: text bodies arrive as already-sanitized HTML
 * (`renderMarkdown` on the server, /api/cms/preview in the editor).
 *
 * Every value reaching the markup was validated by lib/career/sections.ts: https images,
 * safe CTA links, a hex brand color.
 */

import { isHexColor, isHttpsUrl, readableTextColor } from '@/lib/career/media'
import type { CareerSection } from '@/lib/career/sections'

export interface CareerSectionsProps {
  sections: CareerSection[]
  brandColor: string | null
  /** Sanitized HTML of each text section body, keyed by section id. */
  textHtml: Record<string, string>
  /** Alt text for a gallery image without its own (1-based position). */
  fallbackAlt: (position: number) => string
}

const isExternal = (url: string) => !url.startsWith('/')

function initialOf(name: string) {
  return name.trim().charAt(0).toUpperCase() || '?'
}

function Avatar({
  name,
  photo,
  brandColor,
  size,
}: {
  name: string
  photo?: string
  brandColor: string | null
  size: 'sm' | 'lg'
}) {
  const box = size === 'lg' ? 'h-24 w-24 text-2xl' : 'h-12 w-12 text-lg'
  if (photo && isHttpsUrl(photo)) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- arbitrary https host
      <img
        src={photo}
        alt=""
        loading="lazy"
        decoding="async"
        className={`${box} shrink-0 rounded-full object-cover`}
      />
    )
  }
  const style = brandColor
    ? { backgroundColor: brandColor, color: readableTextColor(brandColor) }
    : undefined
  return (
    <span
      aria-hidden="true"
      className={`${box} flex shrink-0 items-center justify-center rounded-full font-bold ${
        style ? '' : 'bg-primary text-primary-foreground'
      }`}
      style={style}
    >
      {initialOf(name)}
    </span>
  )
}

function SectionBody({
  section,
  brandColor,
  textHtml,
  fallbackAlt,
}: {
  section: CareerSection
  brandColor: string | null
  textHtml: Record<string, string>
  fallbackAlt: (position: number) => string
}) {
  const accent = brandColor ? { borderColor: brandColor } : undefined

  switch (section.type) {
    case 'text':
      return (
        <div
          className="cms-content"
          dangerouslySetInnerHTML={{ __html: textHtml[section.id] ?? '' }}
        />
      )

    case 'gallery':
      return (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {section.images.map((image, i) => (
            <li key={`${image.url}-${i}`} className="overflow-hidden rounded-lg border bg-muted">
              {/* eslint-disable-next-line @next/next/no-img-element -- arbitrary https host */}
              <img
                src={image.url}
                alt={image.alt || fallbackAlt(i + 1)}
                loading="lazy"
                decoding="async"
                className="aspect-[4/3] h-full w-full object-cover"
              />
            </li>
          ))}
        </ul>
      )

    case 'stats':
      return (
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {section.items.map((item, i) => (
            <div
              key={i}
              className="flex flex-col-reverse rounded-xl border border-t-4 bg-card p-4 text-center"
              style={brandColor ? { borderTopColor: brandColor } : undefined}
            >
              <dt className="mt-1 text-sm text-muted-foreground">{item.label}</dt>
              <dd className="break-words text-3xl font-bold">{item.value}</dd>
            </div>
          ))}
        </dl>
      )

    case 'testimonials':
      return (
        <div className="grid gap-4 md:grid-cols-2">
          {section.items.map((item, i) => (
            <figure key={i} className="flex flex-col justify-between rounded-xl border bg-card p-5">
              <blockquote
                className={`border-l-4 pl-4 italic ${accent ? '' : 'border-primary'}`}
                style={accent}
              >
                <p className="whitespace-pre-line">{item.quote}</p>
              </blockquote>
              <figcaption className="mt-4 flex items-center gap-3">
                <Avatar name={item.name} photo={item.photo} brandColor={brandColor} size="sm" />
                <span>
                  <span className="block font-semibold">{item.name}</span>
                  {item.role && (
                    <span className="block text-sm text-muted-foreground">{item.role}</span>
                  )}
                </span>
              </figcaption>
            </figure>
          ))}
        </div>
      )

    case 'team':
      return (
        <ul className="grid grid-cols-2 gap-6 sm:grid-cols-3 md:grid-cols-4">
          {section.members.map((member, i) => (
            <li key={i} className="flex flex-col items-center text-center">
              <Avatar name={member.name} photo={member.photo} brandColor={brandColor} size="lg" />
              <p className="mt-3 font-semibold">{member.name}</p>
              {member.role && <p className="text-sm text-muted-foreground">{member.role}</p>}
            </li>
          ))}
        </ul>
      )

    case 'cta':
      // Rendered by CareerSections itself (the title lives inside the colored box).
      return null
  }
}

function CtaSection({
  section,
  brandColor,
}: {
  section: Extract<CareerSection, { type: 'cta' }>
  brandColor: string | null
}) {
  const fg = brandColor ? readableTextColor(brandColor) : null
  const boxStyle = brandColor && fg ? { backgroundColor: brandColor, color: fg } : undefined
  const buttonStyle = brandColor && fg ? { backgroundColor: fg, color: brandColor } : undefined
  const external = isExternal(section.url)
  const headingId = `career-section-${section.id}`

  return (
    <section
      aria-labelledby={headingId}
      className={`rounded-2xl p-8 text-center md:p-10 ${
        boxStyle ? '' : 'bg-primary text-primary-foreground'
      }`}
      style={boxStyle}
    >
      <h2 id={headingId} className="text-2xl font-bold md:text-3xl">
        {section.title}
      </h2>
      {section.text && (
        <p className="mx-auto mt-3 max-w-2xl whitespace-pre-line opacity-90">{section.text}</p>
      )}
      <a
        href={section.url}
        {...(external ? { target: '_blank', rel: 'noopener noreferrer nofollow' } : {})}
        className={`mt-6 inline-flex items-center justify-center rounded-md px-6 py-3 font-semibold shadow transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current focus-visible:ring-offset-2 ${
          buttonStyle ? '' : 'bg-background text-foreground'
        }`}
        style={buttonStyle}
      >
        {section.buttonLabel}
      </a>
    </section>
  )
}

export function CareerSections({
  sections,
  brandColor,
  textHtml,
  fallbackAlt,
}: CareerSectionsProps) {
  const brand = isHexColor(brandColor) ? brandColor : null
  if (sections.length === 0) return null

  return (
    <>
      {sections.map((section) => {
        if (section.type === 'cta') {
          return <CtaSection key={section.id} section={section} brandColor={brand} />
        }
        const headingId = `career-section-${section.id}`
        return (
          <section
            key={section.id}
            aria-labelledby={section.title ? headingId : undefined}
            className="space-y-4"
          >
            {section.title && (
              <h2 id={headingId} className="text-2xl font-bold">
                {section.title}
              </h2>
            )}
            <SectionBody
              section={section}
              brandColor={brand}
              textHtml={textHtml}
              fallbackAlt={fallbackAlt}
            />
          </section>
        )
      })}
    </>
  )
}
