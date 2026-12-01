import {
  InternalServerErrorException,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OAuth2Client } from 'google-auth-library';
import type { Env } from '../common/env.schema.js';

export type GoogleProfile = { googleId: string; email: string; nome: string };
export type GoogleVerifier = (idToken: string) => Promise<GoogleProfile>;

/** Token de injeção: nos testes, o verificador é trocado por um stub. */
export const GOOGLE_VERIFIER = Symbol('GOOGLE_VERIFIER');

/**
 * Valida assinatura, emissor, expiração e audiência do ID token. Sem
 * `GOOGLE_CLIENT_ID` a verificação falha, pois sem audiência a lib aceitaria
 * token de qualquer app. E-mail não verificado é recusado, porque não pode
 * vincular uma conta existente. O log separa token ruim de falha de rede; o
 * cliente recebe 401.
 */
export const googleVerifierProvider = {
  provide: GOOGLE_VERIFIER,
  inject: [ConfigService],
  useFactory: (config: ConfigService<Env, true>): GoogleVerifier => {
    const client = new OAuth2Client();
    const audience = config.get('GOOGLE_CLIENT_ID', { infer: true });
    const logger = new Logger('GoogleVerifier');

    return async (idToken) => {
      if (!audience) {
        throw new InternalServerErrorException(
          'Login com Google não configurado',
        );
      }

      const payload = await client
        .verifyIdToken({ idToken, audience })
        .then((ticket) => ticket.getPayload())
        .catch((error: unknown) => {
          logger.warn(`ID token recusado: ${String(error)}`);
          return undefined;
        });

      if (!payload?.sub || !payload.email || !payload.email_verified) {
        throw new UnauthorizedException('Token do Google inválido');
      }

      return {
        googleId: payload.sub,
        email: payload.email,
        nome: payload.name ?? payload.email.split('@')[0],
      };
    };
  },
};
