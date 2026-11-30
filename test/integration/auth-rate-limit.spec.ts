import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { getTestDatabase, teardownTestDatabase } from './setup.js';

describe('Limite de tentativas em /auth (integração)', () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());
  const tentarLogin = (email: string) =>
    http().post('/auth/login').send({ email, senha: 'senha-errada' });

  // App nova a cada teste: os contadores ficam em memória, então nenhum
  // cenário herda tentativas de outro.
  beforeEach(async () => {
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

  afterEach(() => app?.close());

  afterAll(() => teardownTestDatabase());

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
    for (let i = 0; i < 5; i++) {
      await tentarLogin('bloqueado@example.com').expect(401);
    }
    await tentarLogin('bloqueado@example.com').expect(429);

    await tentarLogin('colega@example.com').expect(401);
  });

  it('retorna 429 após 5 tentativas de cadastro com o mesmo e-mail', async () => {
    // Sem `senha`: o guard conta antes do ValidationPipe (400, sem bcrypt).
    const tentarCadastro = () =>
      http().post('/auth/register').send({ email: 'novo@example.com' });
    for (let i = 0; i < 5; i++) {
      await tentarCadastro().expect(400);
    }

    await tentarCadastro().expect(429);
  });

  it('trocar o e-mail não escapa do teto por IP', async () => {
    for (let i = 0; i < 100; i++) {
      await http()
        .post('/auth/login')
        .send({ email: `x${i}@example.com` })
        .expect(400);
    }

    await http()
      .post('/auth/login')
      .send({ email: 'x100@example.com' })
      .expect(429);
  });
});
