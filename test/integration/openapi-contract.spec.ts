import { expectMatchesContract } from './openapi-contract.js';

const user = { id: 1, nome: 'Ana', email: 'ana@example.com', role: 'USER' };

describe('expectMatchesContract', () => {
  it('aceita resposta dentro do contrato', () => {
    expectMatchesContract('get', '/auth/me', { status: 200, body: user });
  });

  it('recusa campo fora do schema (ex.: vazamento de senhaHash)', () => {
    expect(() =>
      expectMatchesContract('post', '/auth/register', {
        status: 201,
        body: { accessToken: 't', user: { ...user, senhaHash: 'x' } },
      }),
    ).toThrow(/senhaHash/);
  });

  it('recusa tipo errado', () => {
    expect(() =>
      expectMatchesContract('get', '/auth/me', {
        status: 200,
        body: { ...user, id: 'não-é-número' },
      }),
    ).toThrow(/corpo\/id must be integer/);
  });

  it('recusa status não documentado', () => {
    expect(() =>
      expectMatchesContract('get', '/auth/me', { status: 418, body: {} }),
    ).toThrow(/não está no contrato/);
  });

  it('valida respostas reutilizadas via $ref (ex.: Unauthorized)', () => {
    expect(() =>
      expectMatchesContract('get', '/projects/{id}', {
        status: 401,
        body: { foo: 1 },
      }),
    ).toThrow(/statusCode/);
  });

  it('recusa corpo em resposta sem conteúdo (204)', () => {
    expect(() =>
      expectMatchesContract('post', '/auth/logout', {
        status: 204,
        body: { qualquer: 1 },
      }),
    ).toThrow(/não deveria ter corpo/);
  });
});
