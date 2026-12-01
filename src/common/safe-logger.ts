import { ConsoleLogger, type LogLevel } from '@nestjs/common';

/**
 * Chaves mascaradas pelo `redact` nativo do Nest em objetos e erros logados.
 */
const CHAVES_SENSIVEIS = [
  'senha',
  'senhaHash',
  'password',
  'accessToken',
  'idToken',
  'token',
  'authorization',
];

/**
 * O `redact` nativo não olha texto (mensagem, stack). Estes padrões cobrem JWT
 * (nossos e do Google), hash bcrypt e cabeçalho Bearer em strings.
 */
const SEGREDOS_EM_TEXTO = [
  /eyJ[\w-]+\.[\w-]+\.[\w-]*/g,
  /\$2[aby]?\$\d{2}\$[./A-Za-z0-9]{53}/g,
  /Bearer\s+\S+/gi,
];

export function maskSecrets(text: string) {
  return SEGREDOS_EM_TEXTO.reduce(
    (saida, padrao) => saida.replace(padrao, '[REDACTED]'),
    text,
  );
}

/** Logger da aplicação: nunca imprime senha, hash ou token. */
export class SafeLogger extends ConsoleLogger {
  constructor() {
    super({ redact: CHAVES_SENSIVEIS });
  }

  protected formatMessage(
    logLevel: LogLevel,
    message: unknown,
    pidMessage: string,
    formattedLogLevel: string,
    contextMessage: string,
    timestampDiff: string,
    params?: Record<string, any>,
  ) {
    return maskSecrets(
      super.formatMessage(
        logLevel,
        message,
        pidMessage,
        formattedLogLevel,
        contextMessage,
        timestampDiff,
        params,
      ),
    );
  }

  /** O Nest chama com `undefined` quando não há stack, apesar da tipagem. */
  protected printStackTrace(stack: string | undefined) {
    if (stack) super.printStackTrace(maskSecrets(stack));
  }
}
