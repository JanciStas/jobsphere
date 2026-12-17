/**
 * @jobsphere/ai
 * AI & Matching Package
 */

// CV Parsing
export {
  parseCvText,
  extractCvFromText,
  summarizeCv,
  anonymizeCv,
  generateJobDescription,
  isReadableCvText,
  truncateCvText,
  MIN_CV_TEXT_LENGTH,
  MAX_CV_TEXT_CHARS,
  type CvExtractionResult,
  type CvExtractionFailureReason,
  type CvAiProvider,
  type CvParserConfig,
  type CvParserLogger,
} from './cv-parser'
export {
  extractJsonObject,
  coerceExtractedCv,
  normalizeCvDate,
  isEmptyExtraction,
  CvJsonError,
} from './cv-schema'

// Model ids (central, env-overridable)
export {
  DEFAULT_OPENROUTER_CV_MODEL,
  DEFAULT_ANTHROPIC_CV_MODEL,
  DEFAULT_ANTHROPIC_FAST_MODEL,
  resolveOpenRouterCvModel,
  resolveAnthropicCvModel,
  resolveAnthropicFastModel,
} from './models'

// CV Errors
export { CVParseErrorCode, CVParseException, CVErrors, type CVParseError } from './cv-errors'

// Embeddings
export {
  VoyageEmbeddings,
  OpenAIEmbeddings,
  CohereEmbeddings,
  createEmbeddingProvider,
  embedCvSection,
  embedCvBatch,
} from './embeddings'

// Match Score
export { calculateMatchScore, matchCandidatesToJob, type JobRequirements } from './match-score'

// Assessment Grading
export { gradeAssessmentAnswer } from './assessment'

// Assessment Generation
export { generateAssessment } from './assessment-generator'
export type {
  GeneratedAssessment,
  GeneratedSection,
  GeneratedQuestion,
  GeneratedQuestionType,
} from './assessment-generator'

// Match Explanation
export { explainMatch } from './explain-match'

// Types
export type {
  ExtractedCV,
  Experience,
  Education,
  Language,
  Certification,
  Project,
  MatchScore,
  MatchEvidence,
  EmbeddingProvider,
  AIConfig,
} from './types'
