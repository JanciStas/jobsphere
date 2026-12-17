/**
 * CV Parser Pipeline with Multi-Stage Fallbacks
 * Stage 1: Node.js parsers (pdf-parse, mammoth)
 * Stage 2a: Vision OCR (multimodal LLM via OpenRouter) — works on Vercel
 * Stage 2b: Python/Tesseract OCR — only where that service can run (skipped on Vercel)
 * When no stage yields readable text the result is a typed failure
 * (`ok: false, reason: 'unreadable'`) — never a fake "success" built from file metadata.
 */

import { CVParseErrorCode, CVErrors, CVParseException } from '@jobsphere/ai'
import { logger } from './logger'

/** Below this many characters no stage produced usable text. */
const MIN_PIPELINE_TEXT_LENGTH = 20

interface ParseResultBase {
  metadata: {
    filename: string
    mimeType: string
    fileSize: number
    createdAt?: Date
  }
  traceId: string
}

export interface ParseSuccess extends ParseResultBase {
  ok: true
  text: string
  method: 'node_pdf' | 'node_docx' | 'ocr_vision' | 'ocr_tesseract'
  confidence: number
  extractedLength: number
  error?: never
}

export interface ParseFailure extends ParseResultBase {
  ok: false
  /** No stage produced readable text (scanned PDF without OCR, image-only, empty…). */
  reason: 'unreadable'
  text: ''
  method: 'none'
  confidence: 0
  /** Length of the best (unusable) text any stage produced — diagnostics only. */
  extractedLength: number
  error: {
    code: CVParseErrorCode
    message: string
  }
}

export type ParseResult = ParseSuccess | ParseFailure

/**
 * PDF text extraction using pdf-parse
 */
async function extractTextFromPDF(buffer: ArrayBuffer): Promise<string> {
  try {
    // Import pdf-parse v1 via its inner lib entry (NOT the package index): the index
    // runs debug code that reads a bundled test PDF and throws under webpack, and v2's
    // pdf.js loads external worker/font assets that aren't present in the Vercel
    // serverless bundle (extraction silently returned empty -> metadata fallback).
    // v1's self-contained pdf.js works in the bundle and via this entry.
    // @ts-expect-error pdf-parse v1 inner lib entry ships no type declarations
    const mod: any = await import('pdf-parse/lib/pdf-parse.js')
    const pdfParse = mod.default || mod
    const data = await pdfParse(Buffer.from(buffer))
    return data?.text || ''
  } catch (error) {
    logger.warn('PDF parsing error', { error })
    throw new CVParseException(
      CVErrors.corrupted(error instanceof Error ? error.message : 'PDF parse failed'),
    )
  }
}

/**
 * DOCX text extraction using mammoth
 */
async function extractTextFromDOCX(buffer: ArrayBuffer): Promise<string> {
  try {
    const mammoth = await import('mammoth')
    const result = await mammoth.extractRawText({ buffer: Buffer.from(buffer) })

    if (result.messages && result.messages.length > 0) {
      logger.warn('DOCX parsing warnings', { messages: result.messages })
    }

    return result.value || ''
  } catch (error) {
    logger.warn('DOCX parsing error', { error })
    throw new CVParseException(
      CVErrors.corrupted(error instanceof Error ? error.message : 'DOCX parse failed'),
    )
  }
}

/**
 * Check if DOCX contains VBA macros (security risk)
 */
async function checkForMacros(buffer: ArrayBuffer): Promise<boolean> {
  try {
    const JSZip = await import('jszip')
    const zip = await JSZip.default.loadAsync(buffer)

    // Check for vbaProject.bin (indicates VBA macros) — case-insensitive: the OOXML part
    // name is conventionally "word/vbaProject.bin" but a crafted file can vary the casing
    // (VBAProject.bin / vbaproject.bin) to evade a case-sensitive match (SEC-VBA-002).
    const hasMacros = Object.keys(zip.files).some((filename) =>
      filename.toLowerCase().includes('vbaproject.bin'),
    )

    return hasMacros
  } catch (error) {
    logger.warn('Macro detection failed', { error })
    // Fail closed in production — a JSZip crash could be caused by a malformed file
    // designed to bypass detection. Safer to reject and ask user to re-upload.
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Failed to scan file for macros. Please re-upload.')
    }
    return false
  }
}

// Import OCR client (actual implementation)
import { callPythonOCR as callOCR } from './ocr-client'
// Multimodal (vision) OCR fallback — works in serverless where Python OCR does not.
import { visionExtractText } from './vision-ocr'

/**
 * The Python/Tesseract OCR stage needs Docker or a local Python install. Neither exists
 * on Vercel serverless, where the call would only burn time until OCR_TIMEOUT. Run it
 * only where it can work: never on Vercel (`VERCEL` env is set there), and not when
 * ENABLE_OCR=false.
 */
export function isTesseractOcrAvailable(): boolean {
  if (process.env.ENABLE_OCR === 'false') return false
  if (process.env.VERCEL) return false
  return true
}

/**
 * Main parsing pipeline with multi-stage fallbacks
 */
export async function parseCV(
  buffer: ArrayBuffer,
  metadata: { filename: string; mimeType: string; fileSize?: number; locale?: string },
): Promise<ParseResult> {
  const traceId = crypto.randomUUID()
  const startTime = Date.now()

  // No filename in logs: CV files are usually named after the candidate (PII).
  logger.info('CV parse pipeline started', {
    traceId,
    mimeType: metadata.mimeType,
    fileSize: metadata.fileSize || buffer.byteLength,
  })

  let text = ''
  let method: ParseSuccess['method'] = 'node_pdf'
  let confidence = 0.95
  const fileSize = metadata.fileSize || buffer.byteLength

  // Pre-Stage: File size validation (max 10MB)
  const MAX_FILE_SIZE = 10 * 1024 * 1024 // 10MB
  if (fileSize > MAX_FILE_SIZE) {
    logger.warn('File size exceeds limit', {
      traceId,
      fileSize,
      maxSize: MAX_FILE_SIZE,
    })
    throw new CVParseException(CVErrors.fileTooLarge(fileSize, MAX_FILE_SIZE))
  }

  // Stage 0: Security checks (macros). Both DOCX (wordprocessingml) and DOCM
  // (vnd.ms-word.document.macroEnabled.12) are zip-based OOXML that can carry VBA;
  // a DOCM previously bypassed this because its MIME has no "wordprocessing" (SEC-VBA-001).
  const macroScanMime = metadata.mimeType.toLowerCase()
  if (macroScanMime.includes('wordprocessing') || macroScanMime.includes('macroenabled')) {
    const hasMacros = await checkForMacros(buffer)
    if (hasMacros) {
      logger.warn('DOCX contains macros - rejected', { traceId })
      throw new CVParseException(CVErrors.hasMacros())
    }
  }

  // Stage 1: Node.js parsers (fast path)
  try {
    if (metadata.mimeType === 'application/pdf') {
      text = await extractTextFromPDF(buffer)
      method = 'node_pdf'
      logger.info('Node.js PDF parser complete', {
        traceId,
        extractedLength: text.length,
        duration: Date.now() - startTime,
      })
    } else if (metadata.mimeType.includes('wordprocessing')) {
      text = await extractTextFromDOCX(buffer)
      method = 'node_docx'
      logger.info('Node.js DOCX parser complete', {
        traceId,
        extractedLength: text.length,
        duration: Date.now() - startTime,
      })
    }
  } catch (error) {
    // Don't re-throw CVParseException - allow fallback to OCR (Stage 2)
    logger.warn('Node.js parser failed - will attempt OCR fallback', {
      traceId,
      error,
      errorType: error instanceof CVParseException ? 'CVParseException' : 'Unknown',
      errorMessage: error instanceof Error ? error.message : String(error),
    })
    // text remains empty, triggering OCR fallback at line 161
  }

  // Stage 2: OCR fallback if insufficient text
  if (text.length < 50) {
    logger.info('Triggering OCR fallback', {
      traceId,
      nodeExtractedLength: text.length,
      reason: 'insufficient_text',
    })

    // Stage 2a: Vision OCR (multimodal LLM) — reads scanned/image PDFs directly and
    // runs in the serverless environment. Preferred over the Python OCR service.
    try {
      const vision = await visionExtractText(buffer, metadata.mimeType, traceId)
      if (vision.success && vision.text) {
        text = vision.text
        method = 'ocr_vision'
        confidence = vision.confidence ?? 0.6
        logger.info('Vision OCR complete', {
          traceId,
          extractedLength: text.length,
          duration: Date.now() - startTime,
        })
      }
    } catch (error) {
      logger.warn('Vision OCR threw - will try Python OCR', { traceId, error })
    }
  }

  // Stage 2b: Python Tesseract OCR (legacy fallback, e.g. if vision is unavailable).
  // Skipped where the service can't exist (Vercel) instead of waiting for a timeout.
  if (text.length < 50 && !isTesseractOcrAvailable()) {
    logger.info('Tesseract OCR skipped - not available in this environment', { traceId })
  } else if (text.length < 50) {
    try {
      const ocrResult = await callOCR(buffer, metadata, traceId)

      if (ocrResult.success && ocrResult.text) {
        text = ocrResult.text
        method = 'ocr_tesseract'
        // Use OCR's returned confidence, fallback to 0.7 if not provided
        confidence = ocrResult.confidence ?? 0.7

        logger.info('OCR complete', {
          traceId,
          extractedLength: text.length,
          confidence: ocrResult.confidence,
          duration: Date.now() - startTime,
        })
      } else {
        logger.warn('OCR returned no text', { traceId, error: ocrResult.error })
      }
    } catch (error) {
      logger.error('OCR failed', { traceId, error })
      // Continue to Stage 3
    }
  }

  // No text from any stage → typed failure (no fake metadata "CV"). Borderline short
  // texts (< MIN_CV_TEXT_LENGTH) still pass here; /api/cv/parse rejects them with the
  // same `unreadable` reason before any AI call (isReadableCvText).
  if (text.trim().length < MIN_PIPELINE_TEXT_LENGTH) {
    logger.warn('No readable text after all parsers', {
      traceId,
      finalLength: text.length,
      duration: Date.now() - startTime,
    })

    return {
      ok: false,
      reason: 'unreadable',
      text: '',
      method: 'none',
      confidence: 0,
      extractedLength: text.length,
      error: {
        code: CVParseErrorCode.FILE_NO_TEXT,
        message: 'No readable text extracted after all parsing attempts',
      },
      metadata: {
        filename: metadata.filename,
        mimeType: metadata.mimeType,
        fileSize,
      },
      traceId,
    }
  }

  // Success path
  logger.info('CV parse pipeline complete', {
    traceId,
    method,
    extractedLength: text.length,
    confidence,
    duration: Date.now() - startTime,
  })

  return {
    ok: true,
    text,
    method,
    confidence,
    extractedLength: text.length,
    metadata: {
      filename: metadata.filename,
      mimeType: metadata.mimeType,
      fileSize,
    },
    traceId,
  }
}
