import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { Download, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'

/** "Import jobs" + CSV/XML export buttons for the employer jobs overview. */
export async function JobImportActions({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: 'jobImport' })
  return (
    <div className="flex flex-wrap gap-2">
      <Button asChild variant="outline">
        <Link href={`/${locale}/employer/jobs/import`}>
          <Upload className="mr-2 h-4 w-4" />
          {t('actions.openImport')}
        </Link>
      </Button>
      <Button asChild variant="outline">
        {/* Plain <a>: a file download, not a client-side navigation. */}
        <a href="/api/employer/jobs/export?format=csv" download>
          <Download className="mr-2 h-4 w-4" />
          {t('actions.exportCsv')}
        </a>
      </Button>
      <Button asChild variant="outline">
        <a href="/api/employer/jobs/export?format=xml" download>
          <Download className="mr-2 h-4 w-4" />
          {t('actions.exportXml')}
        </a>
      </Button>
    </div>
  )
}
