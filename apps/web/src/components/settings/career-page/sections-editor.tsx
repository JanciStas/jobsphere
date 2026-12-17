'use client'

/**
 * "Sekcie stránky" builder of the career page tab: add a section by type, edit its fields,
 * upload images, reorder and delete. Validation uses the same Zod schema as the API
 * (lib/career/sections.ts); `sectionIssues` turns its errors into translated messages.
 */

import { useTranslations } from 'next-intl'
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  FileText,
  Image as ImageIcon,
  Megaphone,
  MessageSquareQuote,
  Plus,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { MarkdownEditor } from '@/components/cms/markdown-editor'
import { CAREER_UPLOAD_URL } from '@/components/settings/career-page/cover-image-field'
import { ImageUploadButton } from '@/components/settings/career-page/image-upload-button'
import { isHttpsUrl } from '@/lib/career/media'
import {
  CAREER_SECTION_TYPES,
  SECTION_LIMITS,
  careerSectionSchema,
  createSection,
  type CareerSectionDraft,
  type CareerSectionType,
} from '@/lib/career/sections'

type T = ReturnType<typeof useTranslations>
type Draft<K extends CareerSectionType> = Extract<CareerSectionDraft, { type: K }>

const TYPE_ICONS: Record<CareerSectionType, typeof FileText> = {
  text: FileText,
  gallery: ImageIcon,
  stats: BarChart3,
  testimonials: MessageSquareQuote,
  team: Users,
  cta: Megaphone,
}

const FIELD_KEYS = new Set([
  'title',
  'body',
  'images',
  'url',
  'alt',
  'items',
  'value',
  'label',
  'quote',
  'name',
  'role',
  'photo',
  'members',
  'text',
  'buttonLabel',
])

/** Translated, de-duplicated problems of one section draft ([] when valid). */
export function sectionIssues(section: CareerSectionDraft, t: T): string[] {
  const parsed = careerSectionSchema.safeParse(section)
  if (parsed.success) return []
  const messages = new Set<string>()
  for (const issue of parsed.error.issues) {
    const key = [...issue.path].reverse().find((p) => typeof p === 'string' && FIELD_KEYS.has(p))
    const field = t(`fields.${typeof key === 'string' ? key : 'title'}`)
    const kind =
      issue.code === 'too_small'
        ? issue.type === 'array'
          ? 'tooFew'
          : 'required'
        : issue.code === 'too_big'
          ? issue.type === 'array'
            ? 'tooMany'
            : 'tooLong'
          : issue.code === 'custom'
            ? 'invalidUrl'
            : 'invalid'
    messages.add(t(`errors.${kind}`, { field }))
  }
  return [...messages]
}

function Field({
  id,
  label,
  value,
  onChange,
  maxLength,
  placeholder,
  multiline,
  type,
}: {
  id: string
  label: string
  value: string | undefined
  onChange: (v: string) => void
  maxLength: number
  placeholder?: string
  multiline?: boolean
  type?: 'url'
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {multiline ? (
        <Textarea
          id={id}
          value={value ?? ''}
          maxLength={maxLength}
          placeholder={placeholder}
          rows={3}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <Input
          id={id}
          type={type}
          inputMode={type === 'url' ? 'url' : undefined}
          value={value ?? ''}
          maxLength={maxLength}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </div>
  )
}

function PhotoField({
  value,
  onChange,
  t,
}: {
  value: string | undefined
  onChange: (v: string) => void
  t: T
}) {
  return (
    <div className="space-y-1.5">
      <span className="text-sm font-medium">{t('fields.photo')}</span>
      <div className="flex items-center gap-3">
        {value && isHttpsUrl(value) ? (
          // eslint-disable-next-line @next/next/no-img-element -- Vercel Blob preview
          <img src={value} alt="" className="h-12 w-12 rounded-full border object-cover" />
        ) : (
          <span className="h-12 w-12 rounded-full border border-dashed" aria-hidden="true" />
        )}
        <ImageUploadButton onUploaded={onChange} />
        {value && (
          <Button type="button" variant="ghost" size="sm" onClick={() => onChange('')}>
            <X className="mr-1 h-4 w-4" />
            {t('upload.removePhoto')}
          </Button>
        )}
      </div>
    </div>
  )
}

/** Row wrapper with a remove button for one list item (image, stat, person). */
function ItemCard({
  children,
  onRemove,
  removeLabel,
}: {
  children: React.ReactNode
  onRemove: () => void
  removeLabel: string
}) {
  return (
    <div className="relative rounded-md border bg-muted/30 p-3 pr-12">
      {children}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="absolute right-1 top-1"
        onClick={onRemove}
        aria-label={removeLabel}
        title={removeLabel}
      >
        <Trash2 className="h-4 w-4" />
      </Button>
    </div>
  )
}

function replaceAt<V>(list: V[], index: number, value: V): V[] {
  return list.map((item, i) => (i === index ? value : item))
}

function SectionFields({
  section,
  onChange,
  t,
}: {
  section: CareerSectionDraft
  onChange: (s: CareerSectionDraft) => void
  t: T
}) {
  const p = `career-section-${section.id}`

  const titleField =
    section.type === 'cta' ? null : (
      <Field
        id={`${p}-title`}
        label={t('fields.titleOptional')}
        value={section.title}
        maxLength={SECTION_LIMITS.title}
        onChange={(title) => onChange({ ...section, title })}
      />
    )

  switch (section.type) {
    case 'text':
      return (
        <div className="space-y-4">
          {titleField}
          <MarkdownEditor
            id={`${p}-body`}
            label={t('fields.body')}
            value={section.body}
            onChange={(body) => onChange({ ...section, body })}
            uploadUrl={CAREER_UPLOAD_URL}
            maxLength={SECTION_LIMITS.textBody}
            rows={8}
          />
        </div>
      )

    case 'gallery': {
      const s = section as Draft<'gallery'>
      const set = (images: Draft<'gallery'>['images']) => onChange({ ...s, images })
      return (
        <div className="space-y-4">
          {titleField}
          <div className="grid gap-3 sm:grid-cols-2">
            {s.images.map((image, i) => (
              <ItemCard
                key={`${image.url}-${i}`}
                onRemove={() => set(s.images.filter((_, j) => j !== i))}
                removeLabel={t('actions.removeItem')}
              >
                <div className="space-y-2">
                  {isHttpsUrl(image.url) && (
                    // eslint-disable-next-line @next/next/no-img-element -- Vercel Blob preview
                    <img
                      src={image.url}
                      alt=""
                      className="aspect-[4/3] w-full rounded border object-cover"
                    />
                  )}
                  <Field
                    id={`${p}-alt-${i}`}
                    label={t('fields.alt')}
                    value={image.alt}
                    maxLength={SECTION_LIMITS.alt}
                    onChange={(alt) => set(replaceAt(s.images, i, { ...image, alt }))}
                  />
                </div>
              </ItemCard>
            ))}
          </div>
          {s.images.length < SECTION_LIMITS.galleryImages && (
            <ImageUploadButton
              label={t('actions.addImage')}
              onUploaded={(url) => set([...s.images, { url, alt: '' }])}
            />
          )}
        </div>
      )
    }

    case 'stats': {
      const s = section as Draft<'stats'>
      const set = (items: Draft<'stats'>['items']) => onChange({ ...s, items })
      return (
        <div className="space-y-4">
          {titleField}
          <div className="grid gap-3 sm:grid-cols-2">
            {s.items.map((item, i) => (
              <ItemCard
                key={i}
                onRemove={() => set(s.items.filter((_, j) => j !== i))}
                removeLabel={t('actions.removeItem')}
              >
                <div className="grid gap-2 sm:grid-cols-[8rem_1fr]">
                  <Field
                    id={`${p}-value-${i}`}
                    label={t('fields.value')}
                    value={item.value}
                    placeholder={t('placeholders.statValue')}
                    maxLength={SECTION_LIMITS.statValue}
                    onChange={(value) => set(replaceAt(s.items, i, { ...item, value }))}
                  />
                  <Field
                    id={`${p}-label-${i}`}
                    label={t('fields.label')}
                    value={item.label}
                    placeholder={t('placeholders.statLabel')}
                    maxLength={SECTION_LIMITS.statLabel}
                    onChange={(label) => set(replaceAt(s.items, i, { ...item, label }))}
                  />
                </div>
              </ItemCard>
            ))}
          </div>
          {s.items.length < SECTION_LIMITS.stats && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => set([...s.items, { value: '', label: '' }])}
            >
              <Plus className="mr-2 h-4 w-4" />
              {t('actions.addStat')}
            </Button>
          )}
        </div>
      )
    }

    case 'testimonials': {
      const s = section as Draft<'testimonials'>
      const set = (items: Draft<'testimonials'>['items']) => onChange({ ...s, items })
      return (
        <div className="space-y-4">
          {titleField}
          {s.items.map((item, i) => (
            <ItemCard
              key={i}
              onRemove={() => set(s.items.filter((_, j) => j !== i))}
              removeLabel={t('actions.removeItem')}
            >
              <div className="space-y-3">
                <Field
                  id={`${p}-quote-${i}`}
                  label={t('fields.quote')}
                  value={item.quote}
                  maxLength={SECTION_LIMITS.quote}
                  multiline
                  onChange={(quote) => set(replaceAt(s.items, i, { ...item, quote }))}
                />
                <div className="grid gap-2 sm:grid-cols-2">
                  <Field
                    id={`${p}-name-${i}`}
                    label={t('fields.name')}
                    value={item.name}
                    maxLength={SECTION_LIMITS.personName}
                    onChange={(name) => set(replaceAt(s.items, i, { ...item, name }))}
                  />
                  <Field
                    id={`${p}-role-${i}`}
                    label={t('fields.role')}
                    value={item.role}
                    maxLength={SECTION_LIMITS.personRole}
                    onChange={(role) => set(replaceAt(s.items, i, { ...item, role }))}
                  />
                </div>
                <PhotoField
                  value={item.photo}
                  onChange={(photo) => set(replaceAt(s.items, i, { ...item, photo }))}
                  t={t}
                />
              </div>
            </ItemCard>
          ))}
          {s.items.length < SECTION_LIMITS.testimonials && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => set([...s.items, { quote: '', name: '', role: '', photo: '' }])}
            >
              <Plus className="mr-2 h-4 w-4" />
              {t('actions.addTestimonial')}
            </Button>
          )}
        </div>
      )
    }

    case 'team': {
      const s = section as Draft<'team'>
      const set = (members: Draft<'team'>['members']) => onChange({ ...s, members })
      return (
        <div className="space-y-4">
          {titleField}
          <div className="grid gap-3 md:grid-cols-2">
            {s.members.map((member, i) => (
              <ItemCard
                key={i}
                onRemove={() => set(s.members.filter((_, j) => j !== i))}
                removeLabel={t('actions.removeItem')}
              >
                <div className="space-y-3">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Field
                      id={`${p}-member-name-${i}`}
                      label={t('fields.name')}
                      value={member.name}
                      maxLength={SECTION_LIMITS.personName}
                      onChange={(name) => set(replaceAt(s.members, i, { ...member, name }))}
                    />
                    <Field
                      id={`${p}-member-role-${i}`}
                      label={t('fields.role')}
                      value={member.role}
                      maxLength={SECTION_LIMITS.personRole}
                      onChange={(role) => set(replaceAt(s.members, i, { ...member, role }))}
                    />
                  </div>
                  <PhotoField
                    value={member.photo}
                    onChange={(photo) => set(replaceAt(s.members, i, { ...member, photo }))}
                    t={t}
                  />
                </div>
              </ItemCard>
            ))}
          </div>
          {s.members.length < SECTION_LIMITS.team && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => set([...s.members, { name: '', role: '', photo: '' }])}
            >
              <Plus className="mr-2 h-4 w-4" />
              {t('actions.addMember')}
            </Button>
          )}
        </div>
      )
    }

    case 'cta':
      return (
        <div className="space-y-4">
          <Field
            id={`${p}-title`}
            label={t('fields.title')}
            value={section.title}
            maxLength={SECTION_LIMITS.title}
            onChange={(title) => onChange({ ...section, title })}
          />
          <Field
            id={`${p}-text`}
            label={t('fields.text')}
            value={section.text}
            maxLength={SECTION_LIMITS.ctaText}
            multiline
            onChange={(text) => onChange({ ...section, text })}
          />
          <div className="grid gap-2 sm:grid-cols-2">
            <Field
              id={`${p}-button`}
              label={t('fields.buttonLabel')}
              value={section.buttonLabel}
              maxLength={SECTION_LIMITS.buttonLabel}
              onChange={(buttonLabel) => onChange({ ...section, buttonLabel })}
            />
            <Field
              id={`${p}-url`}
              label={t('fields.url')}
              value={section.url}
              placeholder={t('placeholders.url')}
              maxLength={2048}
              onChange={(url) => onChange({ ...section, url })}
            />
          </div>
        </div>
      )
  }
}

interface SectionsEditorProps {
  value: CareerSectionDraft[]
  onChange: (value: CareerSectionDraft[]) => void
}

export function SectionsEditor({ value, onChange }: SectionsEditorProps) {
  const t = useTranslations('careerSections')
  const full = value.length >= SECTION_LIMITS.sections

  const move = (from: number, to: number) => {
    if (to < 0 || to >= value.length) return
    const next = [...value]
    const [item] = next.splice(from, 1)
    next.splice(to, 0, item)
    onChange(next)
  }

  return (
    <div className="space-y-4">
      {value.length === 0 && <p className="text-sm text-muted-foreground">{t('empty')}</p>}

      <ol className="space-y-4">
        {value.map((section, index) => {
          const Icon = TYPE_ICONS[section.type]
          const issues = sectionIssues(section, t)
          const headingId = `career-section-${section.id}-heading`
          return (
            <li
              key={section.id}
              aria-labelledby={headingId}
              className={`rounded-lg border p-4 ${issues.length ? 'border-destructive' : ''}`}
            >
              <div className="mb-4 flex items-center justify-between gap-2">
                <h3 id={headingId} className="flex items-center gap-2 font-semibold">
                  <Icon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  {t('sectionLabel', { n: index + 1, type: t(`types.${section.type}`) })}
                </h3>
                <div className="flex gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={index === 0}
                    onClick={() => move(index, index - 1)}
                    aria-label={t('actions.moveUp')}
                    title={t('actions.moveUp')}
                  >
                    <ArrowUp className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={index === value.length - 1}
                    onClick={() => move(index, index + 1)}
                    aria-label={t('actions.moveDown')}
                    title={t('actions.moveDown')}
                  >
                    <ArrowDown className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => onChange(value.filter((_, i) => i !== index))}
                    aria-label={t('actions.remove')}
                    title={t('actions.remove')}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </div>

              <SectionFields
                section={section}
                onChange={(next) => onChange(replaceAt(value, index, next))}
                t={t}
              />

              {issues.length > 0 && (
                <ul className="mt-3 list-inside list-disc text-sm text-destructive" role="alert">
                  {issues.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              )}
            </li>
          )
        })}
      </ol>

      <div className="space-y-2">
        <p className="text-sm font-medium">{t('add')}</p>
        {full ? (
          <p className="text-sm text-muted-foreground">
            {t('limitReached', { max: SECTION_LIMITS.sections })}
          </p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {CAREER_SECTION_TYPES.map((type) => {
              const Icon = TYPE_ICONS[type]
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => onChange([...value, createSection(type)])}
                  className="flex items-start gap-3 rounded-lg border p-3 text-left transition-colors hover:border-primary hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                >
                  <Icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                  <span>
                    <span className="block text-sm font-medium">{t(`types.${type}`)}</span>
                    <span className="block text-xs text-muted-foreground">
                      {t(`typeHints.${type}`)}
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
