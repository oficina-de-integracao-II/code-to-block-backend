import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ProjectWriteDto } from './dto/project-write.dto.js';

const NOT_FOUND_MESSAGE = 'Projeto não encontrado';

function toData(dto: ProjectWriteDto) {
  return {
    nome: dto.nome,
    codigoFonte: dto.codigoFonte,
    estadoBlocos: dto.estadoBlocos,
  };
}

// Traduz os erros do banco que fazem parte do contrato da API.
function toHttpError(error: unknown) {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    // P2003: o usuário do token não existe mais (conta removida).
    if (error.code === 'P2003') {
      return new UnauthorizedException('Token inválido ou expirado');
    }
    // P2025: o update ou o delete não achou o id com esse dono.
    if (error.code === 'P2025') {
      return new NotFoundException(NOT_FOUND_MESSAGE);
    }
  }

  return error;
}

// Campos do contrato `Project`; usuarioId fica de fora da resposta.
const projectSelect = {
  id: true,
  nome: true,
  codigoFonte: true,
  estadoBlocos: true,
  criadoEm: true,
  atualizadoEm: true,
} as const;

@Injectable()
export class ProjectsService {
  constructor(private readonly prisma: PrismaService) {}

  // Só os projetos do usuário, do atualizado há menos tempo para o mais antigo.
  async list(usuarioId: number, page: number, limit: number) {
    const where = { usuarioId };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.project.findMany({
        where,
        select: projectSelect,
        // O id desempata datas iguais, para um item não se repetir nem sumir
        // entre uma página e outra.
        orderBy: [{ atualizadoEm: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.project.count({ where }),
    ]);

    return { items, page, limit, total };
  }

  // O dono faz parte da busca: projeto de outro usuário responde o mesmo 404
  // de um id inexistente, sem revelar que ele existe.
  async findById(id: number, usuarioId: number) {
    const project = await this.prisma.project.findFirst({
      where: { id, usuarioId },
      select: projectSelect,
    });

    if (!project) {
      throw new NotFoundException(NOT_FOUND_MESSAGE);
    }

    return project;
  }

  // O dono vem sempre do token; um usuarioId no corpo é ignorado.
  async create(dto: ProjectWriteDto, usuarioId: number) {
    try {
      return await this.prisma.project.create({
        data: { ...toData(dto), usuarioId },
        select: projectSelect,
      });
    } catch (error) {
      throw toHttpError(error);
    }
  }

  // O dono entra no `where` do próprio update (e do delete), então a checagem e
  // a escrita são uma operação só. O atualizadoEm é preenchido pelo Prisma
  // (@updatedAt).
  async update(id: number, dto: ProjectWriteDto, usuarioId: number) {
    try {
      return await this.prisma.project.update({
        where: { id, usuarioId },
        data: toData(dto),
        select: projectSelect,
      });
    } catch (error) {
      throw toHttpError(error);
    }
  }

  async remove(id: number, usuarioId: number) {
    try {
      await this.prisma.project.delete({
        where: { id, usuarioId },
        select: { id: true },
      });
    } catch (error) {
      throw toHttpError(error);
    }
  }
}
