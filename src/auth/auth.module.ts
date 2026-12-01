import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, type JwtSignOptions } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import type { Env } from '../common/env.schema.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { porIpEEmail } from './auth-throttler.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { googleVerifierProvider } from './google-verifier.js';
import { TokenDenylistService } from './token-denylist.service.js';

/**
 * Limites das rotas `/auth`: `ip` é o teto por IP em cada rota (barra spray de
 * senha e cadastro em massa) e `credenciais` permite 5/min por IP + e-mail nas
 * rotas com senha (chute numa conta só). O `JwtModule` é global para o
 * `JwtAuthGuard` funcionar em qualquer módulo.
 */
@Global()
@Module({
  imports: [
    PrismaModule,
    ThrottlerModule.forRoot({
      throttlers: [
        { name: 'ip', ttl: 60_000, limit: 100 },
        { name: 'credenciais', ttl: 60_000, limit: 5, getTracker: porIpEEmail },
      ],
      errorMessage: 'Muitas tentativas; aguarde um minuto e tente de novo',
    }),
    JwtModule.registerAsync({
      global: true,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        secret: config.get('JWT_SECRET', { infer: true }),
        signOptions: {
          expiresIn: config.get('JWT_EXPIRES_IN', {
            infer: true,
          }) as JwtSignOptions['expiresIn'],
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, googleVerifierProvider, TokenDenylistService],
  exports: [TokenDenylistService],
})
export class AuthModule {}
