import { type INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { PROJECT_LIMITS } from '../../src/projects/dto/project-write.dto.js';
import {
  cleanDatabase,
  getTestDatabase,
  teardownTestDatabase,
} from './setup.js';

describe('PUT e DELETE /projects/:id (integração)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  const http = () => request(app.getHttpServer());

  const dataAntiga = new Date('2026-01-01T00:00:00.000Z');

  const alteracao = {
    nome: 'Robô novo',
    codigoFonte: 'Pare();',
    estadoBlocos: {
      blocks: { languageVersion: 0, blocks: [{ type: 'Pare', id: 'b2' }] },
    },
  };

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

  // Datas no passado, para a mudança do atualizadoEm não depender do relógio.
  function createProject(usuarioId: number, nome = 'Meu robô') {
    return prisma.project.create({
      data: {
        usuarioId,
        nome,
        codigoFonte: 'Andar();',
        estadoBlocos: { blocks: { languageVersion: 0, blocks: [] } },
        criadoEm: dataAntiga,
        atualizadoEm: dataAntiga,
      },
    });
  }

  const findProject = (id: number) =>
    prisma.project.findUnique({ where: { id } });

  const put = (id: number | string, header: string, body: object = alteracao) =>
    http().put(`/projects/${id}`).set('Authorization', header).send(body);

  const del = (id: number | string, header: string) =>
    http().delete(`/projects/${id}`).set('Authorization', header);

  const notFound = {
    statusCode: 404,
    message: 'Projeto não encontrado',
    error: 'Not Found',
  };

  describe('PUT', () => {
    it('atualiza o projeto do dono e muda o atualizadoEm', async () => {
      const { user, header } = await authAs('ana@example.com');
      const projeto = await createProject(user.id);

      const res = await put(projeto.id, header).expect(200);

      expect(res.body).toEqual({
        id: projeto.id,
        ...alteracao,
        criadoEm: dataAntiga.toISOString(),
        atualizadoEm: expect.any(String),
      });
      expect(Date.parse(res.body.atualizadoEm)).toBeGreaterThan(
        dataAntiga.getTime(),
      );
      await expect(findProject(projeto.id)).resolves.toMatchObject({
        ...alteracao,
        usuarioId: user.id,
        atualizadoEm: new Date(res.body.atualizadoEm),
      });
    });

    it('muda o atualizadoEm mesmo quando os dados são iguais', async () => {
      const { user, header } = await authAs('ana@example.com');
      const projeto = await createProject(user.id);

      const res = await put(projeto.id, header, {
        nome: projeto.nome,
        codigoFonte: projeto.codigoFonte,
        estadoBlocos: projeto.estadoBlocos,
      }).expect(200);

      expect(Date.parse(res.body.atualizadoEm)).toBeGreaterThan(
        dataAntiga.getTime(),
      );
    });

    it('leva o projeto atualizado para o topo da lista', async () => {
      const { user, header } = await authAs('ana@example.com');
      const primeiro = await createProject(user.id, 'primeiro');
      await createProject(user.id, 'segundo');

      await put(primeiro.id, header).expect(200);
      const res = await http()
        .get('/projects')
        .set('Authorization', header)
        .expect(200);

      expect(res.body.items[0].id).toBe(primeiro.id);
    });

    it('ignora usuarioId no corpo e mantém o dono', async () => {
      const ana = await authAs('ana@example.com');
      const bia = await authAs('bia@example.com');
      const projeto = await createProject(ana.user.id);

      await put(projeto.id, ana.header, {
        ...alteracao,
        usuarioId: bia.user.id,
      }).expect(200);

      await expect(findProject(projeto.id)).resolves.toMatchObject({
        usuarioId: ana.user.id,
      });
    });

    it('responde 404 a outro usuário e não altera o projeto', async () => {
      const ana = await authAs('ana@example.com');
      const bia = await authAs('bia@example.com');
      const projeto = await createProject(ana.user.id);

      const res = await put(projeto.id, bia.header).expect(404);

      expect(res.body).toEqual(notFound);
      // Inclui o atualizadoEm: a tentativa não pode mexer em nada.
      await expect(findProject(projeto.id)).resolves.toEqual(projeto);
    });

    it('responde 404 para id inexistente, sem criar projeto', async () => {
      const { header } = await authAs('ana@example.com');

      const res = await put(999_999, header).expect(404);

      expect(res.body).toEqual(notFound);
      await expect(prisma.project.count()).resolves.toBe(0);
    });

    it.each([
      ['sem codigoFonte', { codigoFonte: undefined }],
      ['com nome em branco', { nome: '   ' }],
      ['com estadoBlocos que não é objeto', { estadoBlocos: [] }],
      [
        'com codigoFonte acima do limite',
        { codigoFonte: 'a'.repeat(PROJECT_LIMITS.codigoFonte + 1) },
      ],
      ['com campo desconhecido', { criadoEm: '2026-01-01T00:00:00.000Z' }],
    ])('retorna 400 %s e não altera o projeto', async (_caso, campos) => {
      const { user, header } = await authAs('ana@example.com');
      const projeto = await createProject(user.id);

      await put(projeto.id, header, { ...alteracao, ...campos }).expect(400);

      await expect(findProject(projeto.id)).resolves.toEqual(projeto);
    });
  });

  describe('DELETE', () => {
    it('remove o projeto do dono com 204, e só ele', async () => {
      const { user, header } = await authAs('ana@example.com');
      const removido = await createProject(user.id, 'removido');
      const mantido = await createProject(user.id, 'mantido');

      const res = await del(removido.id, header).expect(204);

      expect(res.text).toBe('');
      await expect(findProject(removido.id)).resolves.toBeNull();
      await expect(findProject(mantido.id)).resolves.not.toBeNull();
    });

    it('responde 404 ao remover de novo', async () => {
      const { user, header } = await authAs('ana@example.com');
      const projeto = await createProject(user.id);

      await del(projeto.id, header).expect(204);
      const res = await del(projeto.id, header).expect(404);

      expect(res.body).toEqual(notFound);
    });

    it('responde 404 a outro usuário e mantém o projeto', async () => {
      const ana = await authAs('ana@example.com');
      const bia = await authAs('bia@example.com');
      const projeto = await createProject(ana.user.id);

      const res = await del(projeto.id, bia.header).expect(404);

      expect(res.body).toEqual(notFound);
      await expect(findProject(projeto.id)).resolves.toEqual(projeto);
    });
  });

  it.each(['abc', '0', '2147483648'])(
    'retorna 400 para o id %s em PUT e DELETE',
    async (id) => {
      const { header } = await authAs('ana@example.com');

      await put(id, header).expect(400);
      await del(id, header).expect(400);
    },
  );

  it('retorna 401 sem token e não mexe no projeto', async () => {
    const { user } = await authAs('ana@example.com');
    const projeto = await createProject(user.id);

    await http().put(`/projects/${projeto.id}`).send(alteracao).expect(401);
    await http().delete(`/projects/${projeto.id}`).expect(401);

    await expect(findProject(projeto.id)).resolves.toEqual(projeto);
  });
});
