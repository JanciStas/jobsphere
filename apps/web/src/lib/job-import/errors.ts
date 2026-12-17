/** File-level failure. `code` is a stable key the UI translates (jobImport.fileErrors.*). */
export type ImportFileErrorCode =
  | 'tooLarge'
  | 'tooManyRows'
  | 'empty'
  | 'unsupportedFormat'
  | 'malformedCsv'
  | 'malformedXml'
  | 'doctypeNotAllowed'
  | 'unknownEntity'
  | 'unknownRoot'
  | 'noTitleColumn'

export class ImportFileError extends Error {
  constructor(public readonly code: ImportFileErrorCode) {
    super(code)
    this.name = 'ImportFileError'
  }
}
