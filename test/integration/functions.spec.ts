import { type INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { seedFunctionCatalog } from '../../prisma/seed-data.js';
import {
  cleanDatabase,
  getTestDatabase,
  teardownTestDatabase,
} from './setup.js';

describe('catálogo de funções (integração com banco real)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  let authorization: string;
  const http = () => request(app.getHttpServer());
  const get = (path: string) =>
    http().get(path).set('Authorization', authorization);

  beforeAll(async () => {
    const db = await getTestDatabase();
    prisma = db.prisma;

    process.env.DATABASE_URL = db.url;
    process.env.JWT_SECRET ??= 'integration-test-secret';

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

  beforeEach(async () => {
    const user = await prisma.user.create({
      data: { nome: 'Ana', email: 'ana@example.com' },
    });
    const token = new JwtService({ secret: process.env.JWT_SECRET }).sign({
      sub: user.id,
      role: user.role,
    });
    authorization = `Bearer ${token}`;
  });

  afterEach(async () => {
    await cleanDatabase();
  });

  afterAll(async () => {
    try {
      await app?.close();
    } finally {
      await teardownTestDatabase();
    }
  });

  function criarFuncao(nome: string, parametros?: object) {
    return prisma.functionCatalog.create({
      data: {
        nome,
        descricao: `Descrição de ${nome}`,
        codigoArduino: `${nome}();`,
        blocoDefinicao: { type: nome, message0: nome },
        parametros,
      },
    });
  }

  describe.each(['/functions', '/functions/1'])(
    'autenticação em GET %s',
    (path) => {
      it('retorna 401 sem token', async () => {
        await http().get(path).expect(401);
      });

      it('retorna 401 com token inválido', async () => {
        await http()
          .get(path)
          .set('Authorization', 'Bearer token-invalido')
          .expect(401);
      });
    },
  );

  describe('GET /functions', () => {
    it('retorna as seis funções criadas pelo seed', async () => {
      await seedFunctionCatalog(prisma);

      const res = await get('/functions').expect(200);

      expect(res.body).toHaveLength(6);
      expect(res.body.map((fn: { nome: string }) => fn.nome)).toEqual([
        'Andar',
        'ParaFrente',
        'ParaTras',
        'VireEsquerda',
        'VireDireita',
        'Pare',
      ]);
    });

    it('mantém seis funções ao executar o seed duas vezes', async () => {
      await seedFunctionCatalog(prisma);
      await seedFunctionCatalog(prisma);

      const res = await get('/functions').expect(200);

      expect(res.body).toHaveLength(6);
    });

    it('retorna 200 com as funções do catálogo', async () => {
      const a = await criarFuncao('piscar_led', { pino: 13 });
      const b = await criarFuncao('ler_sensor');

      const res = await get('/functions').expect(200);

      expect(res.body).toEqual([
        {
          id: a.id,
          nome: 'piscar_led',
          descricao: 'Descrição de piscar_led',
          codigoArduino: 'piscar_led();',
          blocoDefinicao: { type: 'piscar_led', message0: 'piscar_led' },
        },
        {
          id: b.id,
          nome: 'ler_sensor',
          descricao: 'Descrição de ler_sensor',
          codigoArduino: 'ler_sensor();',
          blocoDefinicao: { type: 'ler_sensor', message0: 'ler_sensor' },
        },
      ]);
    });

    it('retorna 200 com lista vazia quando não há funções', async () => {
      await get('/functions').expect(200, []);
    });
  });

  describe('GET /functions/:id', () => {
    it('retorna 200 com os detalhes da função', async () => {
      const fn = await criarFuncao('piscar_led', { pino: 13 });

      await get(`/functions/${fn.id}`).expect(200, {
        id: fn.id,
        nome: 'piscar_led',
        descricao: 'Descrição de piscar_led',
        codigoArduino: 'piscar_led();',
        blocoDefinicao: { type: 'piscar_led', message0: 'piscar_led' },
        parametros: { pino: 13 },
      });
    });

    it('retorna 404 para id inexistente', async () => {
      const res = await get('/functions/999999').expect(404);

      expect(res.body).toEqual({
        statusCode: 404,
        message: 'Função não encontrada',
        error: 'Not Found',
      });
    });

    it.each(['abc', '0', '99999999999'])(
      'retorna 400 para id inválido (%s)',
      async (id) => {
        await get(`/functions/${id}`).expect(400);
      },
    );
  });
});
