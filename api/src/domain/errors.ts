export type DomainErrorCode =
  | 'validation_error'
  | 'forbidden'
  | 'not_found'
  | 'invalid_transition'
  | 'file_too_large'
  | 'unsupported_type'

// Erro de regra de negócio. Quem escolhe o status HTTP é http/errors.ts.
export class DomainError extends Error {
  constructor(
    public code: DomainErrorCode,
    message: string,
  ) {
    super(message)
  }
}
