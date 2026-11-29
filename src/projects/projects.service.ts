import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ProjectWriteDto } from './dto/project-write.dto.js';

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
      throw new NotFoundException('Projeto não encontrado');
    }

    return project;
  }

  // O dono vem sempre do token; um usuarioId no corpo é ignorado.
  async create(dto: ProjectWriteDto, usuarioId: number) {
    try {
      return await this.prisma.project.create({
        data: {
          nome: dto.nome,
          codigoFonte: dto.codigoFonte,
          estadoBlocos: dto.estadoBlocos,
          usuarioId,
        },
        select: projectSelect,
      });
    } catch (error) {
      // P2003: o usuário do token não existe mais (conta removida).
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2003'
      ) {
        throw new UnauthorizedException('Token inválido ou expirado');
      }
      throw error;
    }
  }
}
