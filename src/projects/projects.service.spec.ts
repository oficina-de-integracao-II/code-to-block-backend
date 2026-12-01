import { NotFoundException, UnauthorizedException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ProjectsService } from './projects.service.js';

describe('ProjectsService', () => {
  let service: ProjectsService;

  const prisma = {
    project: {
      create: vi.fn(),
      findMany: vi.fn(),
      findFirst: vi.fn(),
      count: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    $transaction: vi.fn((queries: Promise<unknown>[]) => Promise.all(queries)),
  };

  const dto = {
    nome: 'Meu robô',
    codigoFonte: 'Andar();\nVireEsquerda();',
    estadoBlocos: { blocks: { languageVersion: 0, blocks: [] } },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    service = new ProjectsService(prisma as unknown as PrismaService);
  });

  describe('list', () => {
    it('filtra pelo dono, ordena por atualização e pagina', async () => {
      prisma.project.findMany.mockResolvedValue([{ id: 3 }]);
      prisma.project.count.mockResolvedValue(21);

      await expect(service.list(7, 3, 10)).resolves.toEqual({
        items: [{ id: 3 }],
        page: 3,
        limit: 10,
        total: 21,
      });

      const args = prisma.project.findMany.mock.calls[0][0];
      expect(args).toMatchObject({
        where: { usuarioId: 7 },
        orderBy: [{ atualizadoEm: 'desc' }, { id: 'desc' }],
        skip: 20,
        take: 10,
      });
      expect(args.select).not.toHaveProperty('usuarioId');
      expect(prisma.project.count).toHaveBeenCalledWith({
        where: { usuarioId: 7 },
      });
    });
  });

  describe('findById', () => {
    it('busca pelo id e pelo dono', async () => {
      prisma.project.findFirst.mockResolvedValue({ id: 1 });

      await expect(service.findById(1, 7)).resolves.toEqual({ id: 1 });
      expect(prisma.project.findFirst.mock.calls[0][0].where).toEqual({
        id: 1,
        usuarioId: 7,
      });
    });

    it('responde 404 quando não encontra o projeto do dono', async () => {
      prisma.project.findFirst.mockResolvedValue(null);

      await expect(service.findById(1, 7)).rejects.toThrow(NotFoundException);
    });
  });

  const naoEncontrado = new Prisma.PrismaClientKnownRequestError(
    'erro do banco',
    { code: 'P2025', clientVersion: 'test' },
  );

  describe('update', () => {
    it('atualiza filtrando pelo dono, sem trocá-lo', async () => {
      prisma.project.update.mockResolvedValue({ id: 1 });

      await expect(
        service.update(1, { ...dto, usuarioId: 99 }, 7),
      ).resolves.toEqual({ id: 1 });

      const args = prisma.project.update.mock.calls[0][0];
      expect(args.where).toEqual({ id: 1, usuarioId: 7 });
      expect(args.data).toEqual(dto);
      expect(args.select).not.toHaveProperty('usuarioId');
    });

    it('responde 404 quando não encontra o projeto do dono', async () => {
      prisma.project.update.mockRejectedValue(naoEncontrado);

      await expect(service.update(1, dto, 7)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('repassa erros inesperados do banco', async () => {
      const erro = new Error('conexão perdida');
      prisma.project.update.mockRejectedValue(erro);

      await expect(service.update(1, dto, 7)).rejects.toBe(erro);
    });
  });

  describe('remove', () => {
    it('remove filtrando pelo dono', async () => {
      prisma.project.delete.mockResolvedValue({ id: 1 });

      await expect(service.remove(1, 7)).resolves.toBeUndefined();
      expect(prisma.project.delete.mock.calls[0][0].where).toEqual({
        id: 1,
        usuarioId: 7,
      });
    });

    it('responde 404 quando não encontra o projeto do dono', async () => {
      prisma.project.delete.mockRejectedValue(naoEncontrado);

      await expect(service.remove(1, 7)).rejects.toThrow(NotFoundException);
    });

    it('repassa erros inesperados do banco', async () => {
      const erro = new Error('conexão perdida');
      prisma.project.delete.mockRejectedValue(erro);

      await expect(service.remove(1, 7)).rejects.toBe(erro);
    });
  });

  describe('create', () => {
    it('cria o projeto com o usuário autenticado como dono', async () => {
      const criado = { id: 1, ...dto };
      prisma.project.create.mockResolvedValue(criado);

      await expect(service.create(dto, 7)).resolves.toEqual(criado);

      const args = prisma.project.create.mock.calls[0][0];
      expect(args.data).toEqual({ ...dto, usuarioId: 7 });
    });

    it('ignora usuarioId enviado no corpo e usa o dono do token', async () => {
      prisma.project.create.mockResolvedValue({ id: 1 });

      await service.create({ ...dto, usuarioId: 99 }, 7);

      const args = prisma.project.create.mock.calls[0][0];
      expect(args.data.usuarioId).toBe(7);
    });

    it('responde 401 quando a conta do token foi removida', async () => {
      prisma.project.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('erro do banco', {
          code: 'P2003',
          clientVersion: 'test',
        }),
      );

      await expect(service.create(dto, 7)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('repassa erros inesperados do banco', async () => {
      const erro = new Error('conexão perdida');
      prisma.project.create.mockRejectedValue(erro);

      await expect(service.create(dto, 7)).rejects.toBe(erro);
    });

    it('repassa outros erros conhecidos do Prisma', async () => {
      const erro = new Prisma.PrismaClientKnownRequestError('erro do banco', {
        code: 'P2002',
        clientVersion: 'test',
      });
      prisma.project.create.mockRejectedValue(erro);

      await expect(service.create(dto, 7)).rejects.toBe(erro);
    });

    it('não devolve o dono do projeto na resposta', async () => {
      prisma.project.create.mockResolvedValue({ id: 1 });

      await service.create(dto, 7);

      const args = prisma.project.create.mock.calls[0][0];
      expect(args.select).toEqual({
        id: true,
        nome: true,
        codigoFonte: true,
        estadoBlocos: true,
        criadoEm: true,
        atualizadoEm: true,
      });
    });
  });
});
