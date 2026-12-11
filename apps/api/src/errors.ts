import { Prisma } from '@prisma/client'
import type { ErrorRequestHandler, RequestHandler } from 'express'
import { ZodError } from 'zod'

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code: string = 'REQUEST_ERROR',
  ) {
    super(message)
    this.name = 'HttpError'
  }
}

export const apiNotFound: RequestHandler = (_req, _res, next) => {
  next(new HttpError(404, 'Recurso não encontrado.', 'NOT_FOUND'))
}

export const handleError: ErrorRequestHandler = (error: unknown, req, res, next) => {
  if (res.headersSent) {
    next(error)
    return
  }

  if (error instanceof HttpError) {
    res.status(error.status).json({ error: { code: error.code, message: error.message } })
    return
  }

  if (error instanceof ZodError) {
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Confira os dados enviados.',
        details: error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      },
    })
    return
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    const mapping: Record<string, HttpError> = {
      P2002: new HttpError(409, 'Já existe um registro com esses dados.', 'DUPLICATE'),
      P2003: new HttpError(409, 'O registro possui vínculos ativos.', 'REFERENCE_CONFLICT'),
      P2025: new HttpError(404, 'Registro não encontrado.', 'NOT_FOUND'),
      P2034: new HttpError(
        409,
        'O registro foi alterado. Atualize a página e tente novamente.',
        'CONCURRENT_UPDATE',
      ),
    }
    const response = mapping[error.code]
    if (response) {
      res.status(response.status).json({ error: { code: response.code, message: response.message } })
      return
    }
  }

  if (typeof error === 'object' && error !== null && 'status' in error) {
    if (error.status === 413) {
      res
        .status(413)
        .json({ error: { code: 'BODY_TOO_LARGE', message: 'A requisição é muito grande.' } })
      return
    }
    if (error.status === 400) {
      res
        .status(400)
        .json({ error: { code: 'INVALID_REQUEST', message: 'A requisição contém dados inválidos.' } })
      return
    }
  }

  req.log?.error(
    { errorType: error instanceof Error ? error.name : 'Unknown' },
    'Falha ao processar requisição',
  )
  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Ocorreu um erro interno.' } })
}
