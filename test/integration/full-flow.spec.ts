import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import {
  predefinedFunctions,
  seedFunctionCatalog,
} from '../../prisma/seed-data.js';
import { expectMatchesContract } from './openapi-contract.js';
import {
  cleanDatabase,
  getTestDatabase,
  teardownTestDatabase,
} from './setup.js';

const DOIS_MINUTOS = 120_000;

describe('Fluxo completo da API (integração)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    const db = await getTestDatabase();
    prisma = db.prisma;
    process.env.DATABASE_URL = db.url;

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

  afterEach(() => cleanDatabase());

  afterAll(async () => {
    try {
      await app?.close();
    } finally {
      await teardownTestDatabase();
    }
  });

  it(
    'cadastro → login → listar funções → criar projeto → carregar projeto → logout → token recusado',
    async () => {
      await seedFunctionCatalog(prisma);
      const credenciais = { email: 'aluno@example.com', senha: 'senha-123456' };

      const cadastro = await http()
        .post('/auth/register')
        .send({ nome: 'Aluno', ...credenciais })
        .expect(201);
      expectMatchesContract('post', '/auth/register', cadastro);

      const login = await http()
        .post('/auth/login')
        .send(credenciais)
        .expect(200);
      expectMatchesContract('post', '/auth/login', login);
      const auth = { Authorization: `Bearer ${login.body.accessToken}` };

      const funcoes = await http().get('/functions').set(auth).expect(200);
      expectMatchesContract('get', '/functions', funcoes);
      expect(funcoes.body).toHaveLength(predefinedFunctions.length);

      const projeto = {
        nome: 'Meu primeiro robô',
        codigoFonte: 'ParaFrente();\nVireDireita();',
        estadoBlocos: { blocks: { languageVersion: 0, blocks: [] } },
      };
      const criado = await http()
        .post('/projects')
        .set(auth)
        .send(projeto)
        .expect(201);
      expectMatchesContract('post', '/projects', criado);

      const carregado = await http()
        .get(`/projects/${criado.body.id}`)
        .set(auth)
        .expect(200);
      expectMatchesContract('get', '/projects/{id}', carregado);
      expect(carregado.body).toMatchObject(projeto);

      const logout = await http().post('/auth/logout').set(auth).expect(204);
      expectMatchesContract('post', '/auth/logout', logout);

      const recusado = await http()
        .get(`/projects/${criado.body.id}`)
        .set(auth)
        .expect(401);
      expectMatchesContract('get', '/projects/{id}', recusado);
    },
    DOIS_MINUTOS,
  );

  it('o validador de contrato recusa resposta fora do schema', () => {
    expect(() =>
      expectMatchesContract('get', '/auth/me', {
        status: 200,
        body: { id: 'não-é-número' },
      }),
    ).toThrow();
    expect(() =>
      expectMatchesContract('get', '/auth/me', { status: 418, body: {} }),
    ).toThrow(/não está no contrato/);
  });
});
