import { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://jobsphere.com'

  return {
    rules: [
      {
        userAgent: '*',
        // The public job feed for aggregators lives under /api/ but is meant to be fetched.
        allow: ['/', '/api/feeds/'],
        disallow: ['/api/', '/dashboard/', '/employer/', '/admin/'],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  }
}
