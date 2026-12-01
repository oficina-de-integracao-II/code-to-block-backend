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
@UseGuards(JwtAuthGuard)
@Controller('projects')
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  @Post()
  create(@Body() dto: ProjectWriteDto, @CurrentUser() user: JwtPayload) {
    return this.projectsService.create(dto, user.sub);
  }

  @Get()
  list(
    @Query('page', pagePipe) page: number,
    @Query('limit', limitPipe) limit: number,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.projectsService.list(user.sub, page, limit);
  }

  @Get(':id')
  findById(
    @Param('id', ParseIdPipe) id: number,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.projectsService.findById(id, user.sub);
  }

  @Put(':id')
  update(
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: ProjectWriteDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.projectsService.update(id, dto, user.sub);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @Param('id', ParseIdPipe) id: number,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.projectsService.remove(id, user.sub);
  }
}
