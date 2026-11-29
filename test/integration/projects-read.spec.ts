import { type INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import {
  cleanDatabase,
  getTestDatabase,
  teardownTestDatabase,
} from './setup.js';

describe('GET /projects e GET /projects/:id (integração)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  const http = () => request(app.getHttpServer());

  const estadoBlocos = { blocks: { languageVersion: 0, blocks: [] } };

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

  // Cria o usuário no banco e devolve o cabeçalho com um token dele.
  async function authAs(email: string) {
    const user = await prisma.user.create({ data: { nome: 'Ana', email } });
    const token = new JwtService({ secret: process.env.JWT_SECRET }).sign({
      sub: user.id,
      role: user.role,
    });

    return { user, header: `Bearer ${token}` };
  }

  // `dia` define a data da última atualização, para controlar a ordem.
  function createProject(usuarioId: number, nome: string, dia: number) {
    return prisma.project.create({
      data: {
        usuarioId,
        nome,
        codigoFonte: 'Andar();',
        estadoBlocos,
        atualizadoEm: new Date(Date.UTC(2026, 0, dia)),
      },
    });
  }

  const nomes = (body: { items: Array<{ nome: string }> }) =>
    body.items.map((item) => item.nome);

  const get = (path: string, header: string) =>
    http().get(path).set('Authorization', header);

  describe('isolamento entre usuários', () => {
    it('lista só os projetos do usuário do token, e o total só conta eles', async () => {
      const ana = await authAs('ana@example.com');
      const bia = await authAs('bia@example.com');
      await createProject(ana.user.id, 'da Ana', 1);
      await createProject(bia.user.id, 'da Bia 1', 2);
      await createProject(bia.user.id, 'da Bia 2', 3);

      const resAna = await get('/projects', ana.header).expect(200);
      const resBia = await get('/projects', bia.header).expect(200);

      expect(nomes(resAna.body)).toEqual(['da Ana']);
      expect(resAna.body.total).toBe(1);
      expect(nomes(resBia.body)).toEqual(['da Bia 2', 'da Bia 1']);
      expect(resBia.body.total).toBe(2);
    });

    it('ignora usuarioId na query', async () => {
      const ana = await authAs('ana@example.com');
      const bia = await authAs('bia@example.com');
      await createProject(bia.user.id, 'da Bia', 1);

      const res = await get(
        `/projects?usuarioId=${bia.user.id}`,
        ana.header,
      ).expect(200);

      expect(res.body).toEqual({ items: [], page: 1, limit: 10, total: 0 });
    });

    it('responde ao projeto de outro usuário o mesmo 404 de um id inexistente', async () => {
      const ana = await authAs('ana@example.com');
      const bia = await authAs('bia@example.com');
      const daBia = await createProject(bia.user.id, 'da Bia', 1);

      const alheio = await get(`/projects/${daBia.id}`, ana.header).expect(404);
      const inexistente = await get(
        `/projects/${daBia.id + 1000}`,
        ana.header,
      ).expect(404);

      expect(alheio.body).toEqual({
        statusCode: 404,
        message: 'Projeto não encontrado',
        error: 'Not Found',
      });
      expect(alheio.body).toEqual(inexistente.body);
    });
  });

  describe('detalhe', () => {
    it('devolve o projeto do usuário, sem o usuarioId', async () => {
      const { user, header } = await authAs('ana@example.com');
      const projeto = await createProject(user.id, 'Meu robô', 1);

      const res = await get(`/projects/${projeto.id}`, header).expect(200);

      expect(res.body).toEqual({
        id: projeto.id,
        nome: 'Meu robô',
        codigoFonte: 'Andar();',
        estadoBlocos,
        criadoEm: projeto.criadoEm.toISOString(),
        atualizadoEm: projeto.atualizadoEm.toISOString(),
      });
    });

    it.each(['abc', '0', '-1', '1.5', '2147483648'])(
      'retorna 400 para o id %s',
      async (id) => {
        const { header } = await authAs('ana@example.com');

        await get(`/projects/${id}`, header).expect(400);
      },
    );
  });

  describe('ordem e paginação', () => {
    it('ordena pela atualização mais recente, não pela criação', async () => {
      const { user, header } = await authAs('ana@example.com');
      await createProject(user.id, 'meio', 2);
      await createProject(user.id, 'recente', 3);
      await createProject(user.id, 'antigo', 1);

      const res = await get('/projects', header).expect(200);

      expect(nomes(res.body)).toEqual(['recente', 'meio', 'antigo']);
    });

    it.each([
      [1, ['p5', 'p4']],
      [2, ['p3', 'p2']],
      [3, ['p1']],
      [4, []],
    ])('retorna a página %i e o total corretos', async (page, esperados) => {
      const { user, header } = await authAs('ana@example.com');
      const outro = await authAs('bia@example.com');
      for (const dia of [1, 2, 3, 4, 5]) {
        await createProject(user.id, `p${dia}`, dia);
      }
      await createProject(outro.user.id, 'da Bia', 6);

      const res = await get(`/projects?page=${page}&limit=2`, header).expect(
        200,
      );

      expect(nomes(res.body)).toEqual(esperados);
      expect(res.body).toMatchObject({ page, limit: 2, total: 5 });
    });

    it('não repete nem perde itens quando as datas são iguais', async () => {
      const { user, header } = await authAs('ana@example.com');
      for (const nome of ['a', 'b', 'c']) {
        await createProject(user.id, nome, 1);
      }

      const vistos: string[] = [];
      for (const page of [1, 2, 3]) {
        const res = await get(`/projects?page=${page}&limit=1`, header).expect(
          200,
        );
        vistos.push(...nomes(res.body));
      }

      expect(vistos).toEqual(['c', 'b', 'a']);
    });

    it('usa page 1 e limit 10 por padrão', async () => {
      const { user, header } = await authAs('ana@example.com');
      for (let dia = 1; dia <= 11; dia++) {
        await createProject(user.id, `p${dia}`, dia);
      }

      const res = await get('/projects', header).expect(200);

      expect(res.body).toMatchObject({ page: 1, limit: 10, total: 11 });
      expect(res.body.items).toHaveLength(10);
    });

    it('aceita o limit máximo e a maior página', async () => {
      const { header } = await authAs('ana@example.com');

      await get('/projects?limit=50', header).expect(200);
      await get('/projects?page=1000000&limit=50', header).expect(200);
    });

    it.each([
      'limit=51',
      'limit=0',
      'limit=-1',
      'limit=abc',
      'limit=',
      'limit=1&limit=2',
      'page=0',
      'page=1.5',
      'page=1000001',
    ])('retorna 400 para %s', async (query) => {
      const { header } = await authAs('ana@example.com');

      await get(`/projects?${query}`, header).expect(400);
    });
  });

  it.each(['/projects', '/projects/1'])(
    'retorna 401 sem token em GET %s',
    async (path) => {
      await http().get(path).expect(401);
    },
  );
});
