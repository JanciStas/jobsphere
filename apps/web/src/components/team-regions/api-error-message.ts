/** Error codes the team-member APIs return alongside their English `error`. */
const CODE_KEYS: Record<string, string> = {
  ALREADY_MEMBER: 'errors.alreadyMember',
  LAST_ADMIN: 'errors.lastAdmin',
  SELF_CHANGE: 'errors.selfChange',
  ALREADY_ACCEPTED: 'errors.alreadyAccepted',
}

/** Localized message for a failed team API call (`teamRegions` translator). */
export function apiErrorMessage(
  t: (key: string) => string,
  data: { code?: unknown },
  fallbackKey: string,
): string {
  const key = typeof data.code === 'string' ? CODE_KEYS[data.code] : undefined
  return t(key ?? fallbackKey)
}
