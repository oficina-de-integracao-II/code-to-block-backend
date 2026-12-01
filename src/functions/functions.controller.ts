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
  UseGuards,
} from '@nestjs/common';
import {
  CurrentUser,
  JwtAuthGuard,
  type JwtPayload,
} from '../auth/jwt-auth.guard.js';
import { Roles, RolesGuard } from '../auth/roles.guard.js';
import { ParseIdPipe } from '../common/parse-id.pipe.js';
import { FunctionWriteDto } from './dto/function-write.dto.js';
import { FunctionsService } from './functions.service.js';

/**
 * Catálogo de funções. Toda rota exige usuário autenticado; as de escrita
 * exigem também o perfil ADMIN. O `RolesGuard` de cada rota de escrita roda
 * depois do `JwtAuthGuard` da classe, por isso já recebe o usuário do token.
 */
@UseGuards(JwtAuthGuard)
@Controller('functions')
export class FunctionsController {
  constructor(private readonly functionsService: FunctionsService) {}

  @Get()
  list() {
    return this.functionsService.list();
  }

  @Get(':id')
  findById(@Param('id', ParseIdPipe) id: number) {
    return this.functionsService.findById(id);
  }

  @Post()
  @UseGuards(RolesGuard)
  @Roles('ADMIN')
  create(@Body() dto: FunctionWriteDto, @CurrentUser() user: JwtPayload) {
    return this.functionsService.create(dto, user.sub);
  }

  @Put(':id')
  @UseGuards(RolesGuard)
  @Roles('ADMIN')
  update(@Param('id', ParseIdPipe) id: number, @Body() dto: FunctionWriteDto) {
    return this.functionsService.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(RolesGuard)
  @Roles('ADMIN')
  remove(@Param('id', ParseIdPipe) id: number) {
    return this.functionsService.remove(id);
  }
}
