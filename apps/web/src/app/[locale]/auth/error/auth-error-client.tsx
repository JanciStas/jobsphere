'use client'

import { useSearchParams } from 'next/navigation'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useTranslations } from 'next-intl'
import { AlertCircle, ArrowLeft, RefreshCw } from 'lucide-react'

// NextAuth error codes with a dedicated message under `authError` in the
// message files; anything else falls back to `Default`.
const KNOWN_ERRORS = [
  'Configuration',
  'AccessDenied',
  'Verification',
  'OAuthSignin',
  'OAuthCallback',
  'OAuthCreateAccount',
  'EmailCreateAccount',
  'Callback',
  'OAuthAccountNotLinked',
  'EmailSignin',
  'CredentialsSignin',
  'SessionRequired',
] as const

export default function AuthErrorClient() {
  const searchParams = useSearchParams()
  const params = useParams()
  const locale = (params?.locale as string) || 'sk'
  const error = searchParams.get('error') || 'Default'

  const t = useTranslations('authError')
  const key = (KNOWN_ERRORS as readonly string[]).includes(error) ? error : 'Default'

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-background to-muted/30 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10">
            <AlertCircle className="h-6 w-6 text-destructive" />
          </div>
          <CardTitle className="text-xl">{t(`${key}.title`)}</CardTitle>
          <CardDescription className="text-base">{t(`${key}.description`)}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {error === 'OAuthAccountNotLinked' && (
            <div className="rounded-lg bg-muted p-4 text-sm">
              <p className="mb-2 font-medium">{t('whatDoesItMean')}</p>
              <p className="text-muted-foreground">{t('notLinkedHelp')}</p>
            </div>
          )}

          <div className="flex flex-col gap-2">
            <Button asChild className="w-full">
              <Link href={`/${locale}/login`}>
                <RefreshCw className="mr-2 h-4 w-4" />
                {t('tryAgain')}
              </Link>
            </Button>

            <Button variant="outline" asChild className="w-full">
              <Link href={`/${locale}`}>
                <ArrowLeft className="mr-2 h-4 w-4" />
                {t('backHome')}
              </Link>
            </Button>
          </div>

          {process.env.NODE_ENV === 'development' && (
            <div className="mt-4 rounded-lg bg-muted p-3 text-xs">
              <p className="font-mono text-muted-foreground">Debug: error={error}</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
