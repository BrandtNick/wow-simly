import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify'
import type { ApiError } from 'shared'
import { z, ZodError } from 'zod'

export const apiError = (code: string, message: string, details?: unknown): ApiError => ({
  error: { code, message, details },
})

export const errorHandler = (error: FastifyError | ZodError, request: FastifyRequest, reply: FastifyReply) => {
  if (error instanceof ZodError) {
    return reply.code(400).send(apiError('INVALID_INPUT', z.prettifyError(error), error.issues))
  }
  // Fastify's own client errors, e.g. malformed JSON or a body that is too large.
  if (error.statusCode && error.statusCode < 500) {
    return reply.code(error.statusCode).send(apiError(error.code ?? 'BAD_REQUEST', error.message))
  }
  request.log.error(error)
  return reply.code(500).send(apiError('INTERNAL', 'Something went wrong on the server'))
}
