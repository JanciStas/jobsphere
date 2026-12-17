/**
 * Location filter shared by the SSR jobs listing and `GET /api/jobs`.
 *
 * A two-letter Slovak region code (BA, TT, TN, NR, ZA, BB, PO, KE — exactly as the homepage
 * search sends it) matches the whole kraj: jobs whose `region` is that code, whose
 * free-text region starts with the kraj's name ("Košický kraj") or whose city is the
 * regional capital. Anything else keeps the old free-text `contains` search.
 */

import type { Prisma } from '@prisma/client'
import { isRegionCode, type RegionCode } from '@/lib/regions'

/** Prefix shared by the regional capital and the kraj adjective ("Košic" → Košice, Košický). */
const REGION_STEMS: Record<RegionCode, string> = {
  BA: 'Bratislav',
  TT: 'Trnav',
  TN: 'Trenč',
  NR: 'Nitr',
  ZA: 'Žilin',
  BB: 'Banskobystrick',
  PO: 'Prešov',
  KE: 'Košic',
}

/** Cities that are the seat of the kraj but do not share the stem above. */
const REGION_CAPITALS: Partial<Record<RegionCode, string>> = {
  BB: 'Banská Bystrica',
}

/** OR-conditions for the location filter; undefined when no location was given. */
export function jobLocationOr(
  location: string | null | undefined,
): Prisma.JobWhereInput[] | undefined {
  const value = location?.trim()
  if (!value) return undefined

  if (isRegionCode(value)) {
    const stem = REGION_STEMS[value]
    const capital = REGION_CAPITALS[value]
    return [
      { region: { equals: value, mode: 'insensitive' } },
      { region: { startsWith: stem, mode: 'insensitive' } },
      { city: { startsWith: capital ?? stem, mode: 'insensitive' } },
    ]
  }

  return [
    { city: { contains: value, mode: 'insensitive' } },
    { region: { contains: value, mode: 'insensitive' } },
  ]
}
