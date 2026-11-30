// Conta por IP + e-mail: alunos da mesma sala (mesmo IP da escola) não se
// bloqueiam, e uma conta não aceita chutes de senha em série.
// shortcut: atrás de proxy (deploy), sem `trust proxy` todos dividem o IP do proxy; configurar na BE-23.
export function porIpEEmail(req: Record<string, any>) {
  const email: unknown = req.body?.email;
  return `${req.ip}:${typeof email === 'string' ? email.toLowerCase() : ''}`;
}
