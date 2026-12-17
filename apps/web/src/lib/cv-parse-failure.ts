/**
 * Shared contract for CV upload/parse failures between /api/cv/upload, /api/cv/parse
 * and the UI. Client-safe (no server imports).
 *
 * The API answers a failed parse with `{ error, code, reason }`; the UI maps `reason`
 * to a translated, actionable message in the `cvParseErrors` messages namespace.
 */

export const CV_PARSE_FAILURE_REASONS = ['unreadable', 'no_ai_provider', 'ai_failed'] as const

export type CvParseFailureReason = (typeof CV_PARSE_FAILURE_REASONS)[number]

/** HTTP status + machine code the API uses for each failure reason. */
export const CV_PARSE_FAILURE_HTTP: Record<CvParseFailureReason, { status: number; code: string }> =
  {
    unreadable: { status: 422, code: 'cv_unreadable' },
    no_ai_provider: { status: 503, code: 'cv_no_ai_provider' },
    ai_failed: { status: 502, code: 'cv_ai_failed' },
  }

/** Read the failure reason from an API error body; null when absent/unknown. */
export function readCvParseFailureReason(body: unknown): CvParseFailureReason | null {
  const reason = (body as { reason?: unknown } | null)?.reason
  return typeof reason === 'string' &&
    (CV_PARSE_FAILURE_REASONS as readonly string[]).includes(reason)
    ? (reason as CvParseFailureReason)
    : null
}

/**
 * Turn a failed `fetch` response into an Error with a translated message when the API
 * reported a known reason, otherwise `fallback`.
 */
export async function cvParseErrorFromResponse(
  response: Response,
  translate: (reason: CvParseFailureReason) => string,
  fallback: string,
): Promise<Error> {
  const body: unknown = await response.json().catch(() => null)
  const reason = readCvParseFailureReason(body)
  return new Error(reason ? translate(reason) : fallback)
}
