import { STATUS_CODES } from 'node:http';
import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
  PayloadTooLargeException,
} from '@nestjs/common';
import type { Response } from 'express';

type BodyParserError = {
  type?: unknown;
  status?: unknown;
  expose?: unknown;
  message?: unknown;
};

/**
 * Converte um erro do body-parser (corpo grande demais, JSON malformado,
 * charset não suportado) na HttpException do contrato: eles trazem o status 4xx
 * e, com `expose`, uma mensagem segura para o cliente. O NestJS já os embrulha
 * numa HttpException, com o erro original em `cause`; sem embrulho, sairiam como
 * 500.
 */
function fromBodyParser(exception: unknown) {
  const original =
    exception instanceof HttpException ? exception.cause : exception;
  const { type, status, expose, message } = (original ?? {}) as BodyParserError;

  if (typeof type !== 'string' || !expose || typeof status !== 'number') {
    return exception;
  }
  if (type === 'entity.too.large') {
    return new PayloadTooLargeException(
      'Corpo da requisição excede o limite do servidor',
    );
  }

  return new HttpException(String(message), status);
}

/**
 * Todo erro da API sai como `{ statusCode, message, error }`; erros inesperados
 * não expõem detalhes internos ao cliente.
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(rawException: unknown, host: ArgumentsHost) {
    const exception = fromBodyParser(rawException);
    const isHttp = exception instanceof HttpException;
    const statusCode = isHttp
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;
    const body = isHttp ? exception.getResponse() : undefined;
    const message =
      typeof body === 'string'
        ? body
        : ((body as { message?: unknown } | undefined)?.message ??
          STATUS_CODES[statusCode]);

    if (statusCode >= 500) this.logger.error(exception);

    host
      .switchToHttp()
      .getResponse<Response>()
      .status(statusCode)
      .json({ statusCode, message, error: STATUS_CODES[statusCode] });
  }
}
