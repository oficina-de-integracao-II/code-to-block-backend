import { describe, expect, it } from 'vitest';
import { porIpEEmail } from './auth-throttler.js';

describe('porIpEEmail', () => {
  it('conta por IP + e-mail, ignorando maiúsculas', () => {
    const req = (email: unknown) => ({ ip: '10.0.0.1', body: { email } });

    expect(porIpEEmail(req('Ana@Example.com'))).toBe(
      porIpEEmail(req('ana@example.com')),
    );
    expect(porIpEEmail(req('ana@example.com'))).not.toBe(
      porIpEEmail(req('bia@example.com')),
    );
  });

  it('conta só pelo IP quando o corpo não traz um e-mail em texto', () => {
    expect(porIpEEmail({ ip: '10.0.0.1' })).toBe('10.0.0.1:');
    expect(porIpEEmail({ ip: '10.0.0.1', body: { email: ['a@x.com'] } })).toBe(
      '10.0.0.1:',
    );
  });
});
