'use client'

import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import * as z from 'zod'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from '@/components/ui/card'
import { AlertCircle, ArrowLeft, Lock, Eye, EyeOff, CheckCircle } from 'lucide-react'
import { toast } from 'sonner'
import { logger } from '@/lib/logger'

const makeResetPasswordSchema = (messages: {
  length: string
  complexity: string
  mismatch: string
}) =>
  z
    .object({
      password: z
        .string()
        .min(12, messages.length)
        .regex(
          /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/,
          messages.complexity,
        ),
      confirmPassword: z.string(),
    })
    .refine((data) => data.password === data.confirmPassword, {
      message: messages.mismatch,
      path: ['confirmPassword'],
    })

type ResetPasswordData = z.infer<ReturnType<typeof makeResetPasswordSchema>>

export default function ResetPasswordClient({ params }: { params: { locale: string } }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const t = useTranslations()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isSuccess, setIsSuccess] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [tokenError, setTokenError] = useState(false)

  const token = searchParams.get('token')

  useEffect(() => {
    if (!token) {
      setTokenError(true)
    }
  }, [token])

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ResetPasswordData>({
    resolver: zodResolver(
      makeResetPasswordSchema({
        length: t('auth.signup.errors.passwordLength'),
        complexity: t('auth.resetPassword.passwordComplexity'),
        mismatch: t('auth.signup.errors.passwordMismatch'),
      }),
    ),
  })

  const onSubmit = async (data: ResetPasswordData) => {
    if (!token) {
      toast.error(t('auth.resetPassword.invalidLink'))
      return
    }

    setIsSubmitting(true)

    try {
      const response = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          token,
          password: data.password,
        }),
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || t('auth.resetPassword.resetFailed'))
      }

      setIsSuccess(true)
      toast.success(t('auth.resetPassword.successToast'))

      // Redirect to login after 3 seconds
      setTimeout(() => {
        router.push(`/${params.locale}/login`)
      }, 3000)
    } catch (error) {
      logger.error('Password reset error', error)
      toast.error(error instanceof Error ? error.message : 'Failed to reset password')
    } finally {
      setIsSubmitting(false)
    }
  }

  if (tokenError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-background to-muted/30 px-4">
        <Card className="w-full max-w-md">
          <CardContent className="py-8 text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-red-100">
              <AlertCircle className="h-8 w-8 text-red-600" />
            </div>
            <h3 className="mb-2 text-lg font-semibold">{t('auth.resetPassword.invalidLink')}</h3>
            <p className="mb-6 text-muted-foreground">
              {t('auth.resetPassword.invalidLinkMessage')}
            </p>
            <Button asChild variant="default" className="w-full">
              <Link href={`/${params.locale}/forgot-password`}>
                {t('auth.resetPassword.requestNewLink')}
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (isSuccess) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-background to-muted/30 px-4">
        <Card className="w-full max-w-md">
          <CardContent className="py-8 text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
              <CheckCircle className="h-8 w-8 text-green-600" />
            </div>
            <h3 className="mb-2 text-lg font-semibold">{t('auth.resetPassword.successTitle')}</h3>
            <p className="mb-6 text-muted-foreground">{t('auth.resetPassword.successMessage')}</p>
            <Button asChild variant="default" className="w-full">
              <Link href={`/${params.locale}/login`}>{t('auth.goToLogin')}</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-background to-muted/30 px-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1">
          <Button variant="ghost" size="sm" asChild className="mb-2 w-fit">
            <Link href={`/${params.locale}/login`}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              {t('auth.backToLogin')}
            </Link>
          </Button>
          <CardTitle className="text-2xl">{t('auth.resetPassword.title')}</CardTitle>
          <CardDescription>{t('auth.resetPassword.subtitle')}</CardDescription>
        </CardHeader>

        <form onSubmit={handleSubmit(onSubmit)}>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="password">{t('auth.newPassword')}</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder={t('auth.newPasswordPlaceholder')}
                  className="pl-10 pr-10"
                  {...register('password')}
                />
                <button
                  type="button"
                  className="absolute right-3 top-3 text-muted-foreground hover:text-foreground"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password && (
                <p
                  role="alert"
                  aria-live="assertive"
                  className="flex items-start gap-1 text-sm text-destructive"
                >
                  <AlertCircle className="mt-0.5 h-3 w-3 flex-shrink-0" aria-hidden="true" />
                  <span>{errors.password.message}</span>
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirmPassword">{t('auth.confirmPassword')}</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  id="confirmPassword"
                  type={showConfirmPassword ? 'text' : 'password'}
                  placeholder={t('auth.confirmPasswordPlaceholder')}
                  className="pl-10 pr-10"
                  {...register('confirmPassword')}
                />
                <button
                  type="button"
                  className="absolute right-3 top-3 text-muted-foreground hover:text-foreground"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                >
                  {showConfirmPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              {errors.confirmPassword && (
                <p
                  role="alert"
                  aria-live="assertive"
                  className="flex items-center gap-1 text-sm text-destructive"
                >
                  <AlertCircle className="h-3 w-3" aria-hidden="true" />
                  {errors.confirmPassword.message}
                </p>
              )}
            </div>

            <div className="space-y-1 text-xs text-muted-foreground">
              <p>{t('auth.passwordRequirements.title')}</p>
              <ul className="list-inside list-disc space-y-0.5">
                <li>{t('auth.passwordRequirements.length')}</li>
                <li>{t('auth.passwordRequirements.uppercase')}</li>
                <li>{t('auth.passwordRequirements.lowercase')}</li>
                <li>{t('auth.passwordRequirements.number')}</li>
                <li>{t('auth.passwordRequirements.special')}</li>
              </ul>
            </div>
          </CardContent>

          <CardFooter>
            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting
                ? t('auth.resetPassword.resetting')
                : t('auth.resetPassword.resetButton')}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  )
}
