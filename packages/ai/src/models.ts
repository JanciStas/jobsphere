/**
 * Central AI model ids for the CV parser.
 *
 * Every id can be overridden with an optional env var (no redeploy of code needed to
 * switch models). Defaults are the current, undated aliases — never hardcode dated
 * snapshot ids (e.g. `claude-opus-4-20250514`) in call sites again.
 *
 * | Env var                | Used for                                        | Default                        |
 * |------------------------|-------------------------------------------------|--------------------------------|
 * | `OPENROUTER_CV_MODEL`  | CV → JSON extraction via OpenRouter (primary)  | `google/gemini-2.5-flash-lite` |
 * | `ANTHROPIC_CV_MODEL`   | CV → JSON extraction via Anthropic (fallback)  | `claude-opus-5-5`              |
 * | `ANTHROPIC_FAST_MODEL` | CV summary bullets, job-description generator | `claude-sonnet-5-5`            |
 */

export const DEFAULT_OPENROUTER_CV_MODEL = 'google/gemini-2.5-flash-lite'
export const DEFAULT_ANTHROPIC_CV_MODEL = 'claude-opus-5-5'
export const DEFAULT_ANTHROPIC_FAST_MODEL = 'claude-sonnet-5-5'

function fromEnv(name: string): string | undefined {
  const value = process.env[name]?.trim()
  return value ? value : undefined
}

export function resolveOpenRouterCvModel(override?: string): string {
  return override || fromEnv('OPENROUTER_CV_MODEL') || DEFAULT_OPENROUTER_CV_MODEL
}

export function resolveAnthropicCvModel(override?: string): string {
  return override || fromEnv('ANTHROPIC_CV_MODEL') || DEFAULT_ANTHROPIC_CV_MODEL
}

export function resolveAnthropicFastModel(override?: string): string {
  return override || fromEnv('ANTHROPIC_FAST_MODEL') || DEFAULT_ANTHROPIC_FAST_MODEL
}

/**
 * Models that accept the server-side refusal fallback (`fallbacks: "default"`).
 * Overriding the model with an older id simply drops the parameter.
 */
const SERVER_FALLBACK_MODELS = new Set([
  'claude-opus-5-5',
  'claude-opus-5',
  'claude-fable-5-1',
  'claude-sonnet-5-5',
])

export function supportsServerSideFallback(model: string): boolean {
  return SERVER_FALLBACK_MODELS.has(model)
}
