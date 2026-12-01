import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SafeLogger } from './safe-logger.js';

describe('SafeLogger', () => {
  const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOjF9.c2lnbmF0dXJh';
  const hash = '$2b$12$ghDE7UBmoOMWD5H.iQcS9eyHNB8w/m.Mf6nEJlB3pjX2661wZ.ytK';
  let saida: string[];

  beforeEach(() => {
    saida = [];
    const captura = (chunk: unknown) => {
      saida.push(String(chunk));
      return true;
    };
    vi.spyOn(process.stdout, 'write').mockImplementation(captura);
    vi.spyOn(process.stderr, 'write').mockImplementation(captura);
  });

  afterEach(() => vi.restoreAllMocks());

  const impresso = () => saida.join('');

  it('mascara senha, hash e tokens em objetos sem esconder o resto', () => {
    new SafeLogger().log({
      email: 'ana@x.com',
      senha: 'senha-secreta',
      senhaHash: hash,
      accessToken: jwt,
      idToken: 'id-token-google',
    });

    expect(impresso()).toContain('ana@x.com');
    expect(impresso()).toContain('[REDACTED]');
    for (const segredo of ['senha-secreta', hash, jwt, 'id-token-google']) {
      expect(impresso()).not.toContain(segredo);
    }
  });

  it('mascara token na mensagem e no stack de erros (ex.: google-auth-library)', () => {
    new SafeLogger().error(new Error(`Invalid token signature: ${jwt}`));

    expect(impresso()).toContain('Invalid token signature');
    expect(impresso()).not.toContain(jwt);
  });

  it('mascara token no stack passado à parte (como o Nest loga um erro 500)', () => {
    new SafeLogger().error(
      'Falha no login com Google',
      `Error: Invalid token signature: ${jwt}\n    at GoogleVerifier.verify (google-verifier.js:10:5)`,
    );

    expect(impresso()).toContain('at GoogleVerifier.verify');
    expect(impresso()).not.toContain(jwt);
  });

  it('mascara JWT, hash e Bearer em mensagens de texto', () => {
    const logger = new SafeLogger();
    logger.warn(`ID token recusado: ${jwt}`);
    logger.log(`hash=${hash}`);
    logger.log('Authorization: Bearer token-opaco-123');

    for (const segredo of [jwt, hash, 'token-opaco-123']) {
      expect(impresso()).not.toContain(segredo);
    }
  });
});
