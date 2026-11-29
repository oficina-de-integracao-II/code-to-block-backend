import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

// Conta por IP + e-mail: alunos da mesma sala (mesmo IP da escola) não se
// bloqueiam, e uma conta não aceita chutes de senha em série. Rotas sem
// e-mail no corpo (Google, me, logout) contam só por IP.
// shortcut: atrás de proxy (deploy), sem `trust proxy` todos dividem o IP do proxy; configurar na BE-23.
@Injectable()
export class AuthThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Record<string, any>): Promise<string> {
    const email: unknown = req.body?.email;
    return `${req.ip}:${typeof email === 'string' ? email.toLowerCase() : ''}`;
  }
}
