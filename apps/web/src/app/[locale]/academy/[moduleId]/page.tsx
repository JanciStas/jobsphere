import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { ACADEMY_MODULES, findAcademyModule } from '../modules'
import { getAcademyArticle, isAcademyArticleId } from '../content'
import { ArrowLeft, ArrowRight, Clock, CheckCircle, LightbulbIcon, AlertCircle } from 'lucide-react'

export async function generateMetadata({
  params,
}: {
  params: { locale: string; moduleId: string }
}): Promise<Metadata> {
  const t = await getTranslations({ locale: params.locale, namespace: 'pageMetadata' })
  const ta = await getTranslations({ locale: params.locale, namespace: 'academy' })
  const meta = findAcademyModule(params.moduleId)
  if (!isAcademyArticleId(params.moduleId) || !meta) {
    return { title: t('moduleNotFound') }
  }
  return {
    title: t('moduleTitle', { title: ta(`modules.${meta.key}.title`) }),
    description: ta(`modules.${meta.key}.description`),
  }
}

export default async function AcademyModulePage({
  params,
}: {
  params: { locale: string; moduleId: string }
}) {
  const meta = findAcademyModule(params.moduleId)

  if (!isAcademyArticleId(params.moduleId) || !meta) {
    notFound()
  }

  const t = await getTranslations({ locale: params.locale, namespace: 'academy' })

  const { sections, translated } = getAcademyArticle(params.locale, params.moduleId)
  const position = ACADEMY_MODULES.findIndex((m) => m.id === meta.id)
  const prevModule = ACADEMY_MODULES[position - 1]?.id
  const nextModule = ACADEMY_MODULES[position + 1]?.id
  const Icon = meta.icon

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-muted/30">
      {/* Header */}
      <div className="border-b bg-primary/5">
        <div className="container mx-auto px-4 py-8">
          <Button variant="ghost" asChild className="mb-4">
            <Link href={`/${params.locale}/academy`}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              {t('module.back')}
            </Link>
          </Button>

          <div className="flex items-start gap-4">
            <div className={`rounded-xl p-4 ${meta.color} text-white`}>
              <Icon className="h-8 w-8" />
            </div>
            <div>
              <Badge variant="outline" className="mb-2">
                {t(`difficulty.${meta.difficulty}`)}
              </Badge>
              <h1 className="text-3xl font-bold md:text-4xl">{t(`modules.${meta.key}.title`)}</h1>
              <p className="mt-2 max-w-2xl text-muted-foreground">
                {t(`modules.${meta.key}.description`)}
              </p>
              <div className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
                <Clock className="h-4 w-4" />
                <span>{t('readingTime', { minutes: meta.minutes })}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="container mx-auto px-4 py-12">
        <div className="mx-auto max-w-3xl">
          {!translated && (
            <p className="mb-8 rounded-md border bg-muted/50 p-4 text-sm text-muted-foreground">
              {t('module.contentLanguageNotice')}
            </p>
          )}
          {sections.map((section, index) => (
            <div key={index} className="mb-12">
              <h2 className="mb-4 text-2xl font-bold">{section.title}</h2>

              <div className="space-y-4">
                {section.content.map((paragraph, pIndex) => (
                  <p key={pIndex} className="leading-relaxed text-muted-foreground">
                    {paragraph.split('**').map((part, i) =>
                      i % 2 === 1 ? (
                        <strong key={i} className="text-foreground">
                          {part}
                        </strong>
                      ) : (
                        part
                      ),
                    )}
                  </p>
                ))}
              </div>

              {section.tips && section.tips.length > 0 && (
                <Card className="mt-6 border-primary/20 bg-primary/5">
                  <CardContent className="pt-4">
                    <div className="flex items-start gap-3">
                      <LightbulbIcon className="mt-0.5 h-5 w-5 text-primary" />
                      <div>
                        <p className="mb-2 text-sm font-semibold">{t('module.tips')}</p>
                        <ul className="space-y-1">
                          {section.tips.map((tip, tIndex) => (
                            <li
                              key={tIndex}
                              className="flex items-start gap-2 text-sm text-muted-foreground"
                            >
                              <CheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                              {tip}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}

              {section.warnings && section.warnings.length > 0 && (
                <Card className="mt-6 border-destructive/20 bg-destructive/5">
                  <CardContent className="pt-4">
                    <div className="flex items-start gap-3">
                      <AlertCircle className="mt-0.5 h-5 w-5 text-destructive" />
                      <div>
                        <p className="mb-2 text-sm font-semibold">{t('module.warnings')}</p>
                        <ul className="space-y-1">
                          {section.warnings.map((warning, wIndex) => (
                            <li key={wIndex} className="text-sm text-muted-foreground">
                              {warning}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}

              {index < sections.length - 1 && <Separator className="mt-8" />}
            </div>
          ))}

          {/* Navigation */}
          <div className="flex items-center justify-between border-t pt-8">
            {prevModule ? (
              <Button variant="outline" asChild>
                <Link href={`/${params.locale}/academy/${prevModule}`}>
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  {t('module.previous')}
                </Link>
              </Button>
            ) : (
              <div />
            )}

            {nextModule ? (
              <Button asChild>
                <Link href={`/${params.locale}/academy/${nextModule}`}>
                  {t('module.next')}
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
            ) : (
              <Button asChild>
                <Link href={`/${params.locale}/jobs`}>
                  {t('module.findJob')}
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
