import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiPayloadTooLargeResponse,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  CurrentUser,
  JwtAuthGuard,
  type JwtPayload,
} from '../auth/jwt-auth.guard.js';
import { ParseIdPipe } from '../common/parse-id.pipe.js';
import { ParsePaginationPipe } from '../common/parse-pagination.pipe.js';
import { ProjectWriteDto } from './dto/project-write.dto.js';
import { PROJECT_PAGINATION } from './project-pagination.js';
import { ProjectsService } from './projects.service.js';

const pagePipe = new ParsePaginationPipe({
  name: 'page',
  defaultValue: 1,
  max: PROJECT_PAGINATION.maxPage,
});

const limitPipe = new ParsePaginationPipe({
  name: 'limit',
  defaultValue: PROJECT_PAGINATION.defaultLimit,
  max: PROJECT_PAGINATION.maxLimit,
});

/** Todas as rotas de projetos exigem usuário autenticado. */
@ApiTags('Projetos')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@ApiUnauthorizedResponse({ description: 'Token ausente, inválido ou expirado' })
@Controller('projects')
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  @Post()
  @ApiCreatedResponse({ description: 'Projeto criado' })
  @ApiBadRequestResponse({
    description: 'Campos inválidos ou acima do limite de tamanho',
  })
  @ApiPayloadTooLargeResponse({
    description: 'Corpo da requisição acima do limite do servidor',
  })
  create(@Body() dto: ProjectWriteDto, @CurrentUser() user: JwtPayload) {
    return this.projectsService.create(dto, user.sub);
  }

  @Get()
  @ApiQuery({
    name: 'page',
    required: false,
    schema: {
      type: 'integer',
      minimum: 1,
      maximum: PROJECT_PAGINATION.maxPage,
      default: 1,
    },
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    schema: {
      type: 'integer',
      minimum: 1,
      maximum: PROJECT_PAGINATION.maxLimit,
      default: PROJECT_PAGINATION.defaultLimit,
    },
  })
  @ApiOkResponse({ description: 'Página de projetos do usuário' })
  @ApiBadRequestResponse({ description: 'page ou limit inválido' })
  list(
    @Query('page', pagePipe) page: number,
    @Query('limit', limitPipe) limit: number,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.projectsService.list(user.sub, page, limit);
  }

  @Get(':id')
  @ApiOkResponse({ description: 'Projeto encontrado' })
  @ApiBadRequestResponse({ description: 'Id inválido' })
  @ApiNotFoundResponse({ description: 'Projeto não encontrado' })
  findById(
    @Param('id', ParseIdPipe) id: number,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.projectsService.findById(id, user.sub);
  }

  @Put(':id')
  @ApiOkResponse({ description: 'Projeto atualizado' })
  @ApiBadRequestResponse({
    description: 'Id ou campos inválidos, ou acima do limite de tamanho',
  })
  @ApiNotFoundResponse({ description: 'Projeto não encontrado' })
  @ApiPayloadTooLargeResponse({
    description: 'Corpo da requisição acima do limite do servidor',
  })
  update(
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: ProjectWriteDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.projectsService.update(id, dto, user.sub);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Projeto removido' })
  @ApiBadRequestResponse({ description: 'Id inválido' })
  @ApiNotFoundResponse({ description: 'Projeto não encontrado' })
  remove(
    @Param('id', ParseIdPipe) id: number,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.projectsService.remove(id, user.sub);
  }
}
