'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { Download } from 'lucide-react'
import { toast } from 'sonner'
import { logger } from '@/lib/logger'

export function ExportCSVButton() {
  const [isExporting, setIsExporting] = useState(false)
  const t = useTranslations('employer.exportCsv')

  const handleExportCSV = async () => {
    try {
      setIsExporting(true)

      const response = await fetch('/api/applications/export')

      if (!response.ok) {
        throw new Error('Export failed')
      }

      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `applicants-${new Date().toISOString().split('T')[0]}.csv`
      document.body.appendChild(a)
      a.click()
      window.URL.revokeObjectURL(url)
      document.body.removeChild(a)

      toast.success(t('success'))
    } catch (error) {
      logger.error('Export error', error)
      toast.error(t('failed'))
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <Button variant="outline" onClick={handleExportCSV} disabled={isExporting}>
      <Download className="mr-2 h-4 w-4" />
      {isExporting ? t('exporting') : t('button')}
    </Button>
  )
}
