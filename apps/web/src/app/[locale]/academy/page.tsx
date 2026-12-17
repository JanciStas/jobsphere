import { getTranslations } from 'next-intl/server'
import type { Metadata } from 'next'
import Link from 'next/link'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { GraduationCap, Sparkles, CheckCircle, Clock, ArrowRight } from 'lucide-react'
import { ACADEMY_MODULES } from './modules'

export async function generateMetadata({
  params: { locale },
}: {
  params: { locale: string }
}): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: 'pageMetadata' })
  return { title: t('academy.title'), description: t('academy.description') }
}

export default async function AcademyPage({ params }: { params: { locale: string } }) {
  const t = await getTranslations({ locale: params.locale, namespace: 'academy' })
  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-muted/30">
      {/* Hero Section */}
      <div className="border-b bg-primary/5">
        <div className="container mx-auto px-4 py-16">
          <div className="max-w-3xl">
            <Badge className="mb-4">
              <GraduationCap className="mr-1 h-3 w-3" />
              {t('badge')}
            </Badge>
            <h1 className="mb-6 text-4xl font-bold md:text-5xl">{t('heroTitle')}</h1>
            <p className="mb-8 text-xl text-muted-foreground">{t('heroSubtitle')}</p>
            <div className="flex flex-wrap gap-4">
              <div className="flex items-center gap-2 text-sm">
                <CheckCircle className="h-5 w-5 text-primary" />
                <span>{t('statModules', { count: ACADEMY_MODULES.length })}</span>
              </div>
              <div className="flex items-center gap-2 text-sm">
                <Clock className="h-5 w-5 text-primary" />
                <span>{t('statTime')}</span>
              </div>
              <div className="flex items-center gap-2 text-sm">
                <Sparkles className="h-5 w-5 text-primary" />
                <span>{t('statFree')}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Modules Grid */}
      <div className="container mx-auto px-4 py-12">
        <h2 className="mb-8 text-2xl font-bold">{t('modulesHeading')}</h2>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {ACADEMY_MODULES.map((module) => {
            const Icon = module.icon
            return (
              <Card key={module.id} className="group transition-shadow hover:shadow-lg">
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <div className={`rounded-lg p-3 ${module.color} text-white`}>
                      <Icon className="h-6 w-6" />
                    </div>
                    <Badge variant="outline">{t(`difficulty.${module.difficulty}`)}</Badge>
                  </div>
                  <CardTitle className="mt-4 transition-colors group-hover:text-primary">
                    {t(`modules.${module.key}.title`)}
                  </CardTitle>
                  <CardDescription>{t(`modules.${module.key}.description`)}</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="mb-4 flex items-center gap-2 text-sm text-muted-foreground">
                    <Clock className="h-4 w-4" />
                    <span>{t('readingTime', { minutes: module.minutes })}</span>
                  </div>

                  <div className="mb-4 flex flex-wrap gap-1">
                    {module.topics.map((topic) => (
                      <Badge key={topic} variant="secondary" className="text-xs">
                        {t(`modules.${module.key}.topics.${topic}`)}
                      </Badge>
                    ))}
                  </div>

                  <Button asChild className="w-full">
                    <Link href={`/${params.locale}/academy/${module.id}`}>
                      {t('startModule')}
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            )
          })}
        </div>

        {/* CTA Section */}
        <div className="mt-16 text-center">
          <Card className="border-primary/20 bg-primary/5">
            <CardContent className="py-12">
              <h3 className="mb-4 text-2xl font-bold">{t('ctaTitle')}</h3>
              <p className="mx-auto mb-6 max-w-xl text-muted-foreground">{t('ctaBody')}</p>
              <div className="flex flex-wrap justify-center gap-4">
                <Button size="lg" asChild>
                  <Link href={`/${params.locale}/signup`}>{t('ctaSignup')}</Link>
                </Button>
                <Button size="lg" variant="outline" asChild>
                  <Link href={`/${params.locale}/jobs`}>{t('ctaBrowse')}</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
