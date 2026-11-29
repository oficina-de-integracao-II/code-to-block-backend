import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { getTestDatabase, teardownTestDatabase } from './setup.js';

describe('Limite de tentativas em /auth (integração)', () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());
  const tentarLogin = (email: string) =>
    http().post('/auth/login').send({ email, senha: 'senha-errada' });

  beforeAll(async () => {
    const { url } = await getTestDatabase();
    process.env.DATABASE_URL = url;

    // Importar somente depois de configurar o ambiente.
    const { AppModule } = await import('../../src/app.module.js');
    const { setupApp } = await import('../../src/setup-app.js');

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    setupApp(app);
    await app.init();
  });

  afterAll(async () => {
    try {
      await app?.close();
    } finally {
      await teardownTestDatabase();
    }
  });

  it('retorna 429 após 5 tentativas de login para o mesmo e-mail', async () => {
    for (let i = 0; i < 5; i++) {
      await tentarLogin('alvo@example.com').expect(401);
    }

    const res = await tentarLogin('ALVO@example.com').expect(429);

    expect(res.body).toEqual({
      statusCode: 429,
      message: 'Muitas tentativas; aguarde um minuto e tente de novo',
      error: 'Too Many Requests',
    });
  });

  it('não bloqueia outro e-mail vindo do mesmo IP (alunos na mesma sala)', async () => {
    await tentarLogin('colega@example.com').expect(401);
  });
});
