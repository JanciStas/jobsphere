/**
 * Slovak self-governing regions (kraje). `Job.region` and `UserOrgRole.regions`
 * store these two-letter codes; the UI shows the localized name from the
 * `teamRegions.regionNames` messages. The Slovak names here are the fallback
 * for places without a translator (e-mails, logs, exports).
 */
export const SK_REGION_CODES = ['BA', 'TT', 'TN', 'NR', 'ZA', 'BB', 'PO', 'KE'] as const

export type RegionCode = (typeof SK_REGION_CODES)[number]

export const SK_REGION_NAMES: Record<RegionCode, string> = {
  BA: 'Bratislavský kraj',
  TT: 'Trnavský kraj',
  TN: 'Trenčiansky kraj',
  NR: 'Nitriansky kraj',
  ZA: 'Žilinský kraj',
  BB: 'Banskobystrický kraj',
  PO: 'Prešovský kraj',
  KE: 'Košický kraj',
}

export function isRegionCode(value: unknown): value is RegionCode {
  return typeof value === 'string' && (SK_REGION_CODES as readonly string[]).includes(value)
}

/**
 * Maps a stored `Job.region` value to a region code. Only codes are recognised
 * (case and surrounding whitespace ignored) — older free-text values such as a
 * city name return null, which the scope rules treat as "no region".
 */
export function toRegionCode(value: string | null | undefined): RegionCode | null {
  if (!value) return null
  const upper = value.trim().toUpperCase()
  return isRegionCode(upper) ? upper : null
}

/** De-duplicated, validated, canonically ordered list of region codes. */
export function normalizeRegionCodes(values: readonly string[] | null | undefined): RegionCode[] {
  if (!values) return []
  const wanted = new Set(values.map((v) => toRegionCode(v)).filter((v): v is RegionCode => !!v))
  return SK_REGION_CODES.filter((code) => wanted.has(code))
}
