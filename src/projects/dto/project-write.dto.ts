import {
  Allow,
  IsObject,
  IsString,
  Matches,
  MaxLength,
  ValidateBy,
} from 'class-validator';
import { NoNullChar } from '../../common/no-null-char.validator.js';
import type { Prisma } from '../../generated/prisma/client.js';

/**
 * Limites por campo, em caracteres (`estadoBlocos` é medido como JSON
 * serializado). Para texto ASCII, somados cabem no limite padrão de 100 kB do
 * corpo: assim, um campo grande demais recebe 400 dizendo qual passou do
 * limite. Corpo acima de 100 kB é recusado antes, com 413.
 */
export const PROJECT_LIMITS = {
  nome: 100,
  codigoFonte: 10_000,
  estadoBlocos: 50_000,
} as const;

/**
 * Limita o tamanho de um JSON depois de serializado. Campo ausente passa aqui e
 * é recusado pelos outros validadores.
 */
function MaxJsonLength(max: number) {
  return ValidateBy({
    name: 'maxJsonLength',
    constraints: [max],
    validator: {
      validate: (value) => JSON.stringify(value ?? null).length <= max,
      defaultMessage: (args) =>
        `${args?.property} excede o tamanho máximo de ${max} caracteres`,
    },
  });
}

/** Corpo do POST /projects e do PUT /projects/:id. */
export class ProjectWriteDto {
  /** Não aceita só espaços: o editor exige um nome para guardar o projeto. */
  @IsString()
  @Matches(/\S/, { message: 'nome não pode ficar em branco' })
  @MaxLength(PROJECT_LIMITS.nome)
  @NoNullChar()
  nome!: string;

  @IsString()
  @MaxLength(PROJECT_LIMITS.codigoFonte)
  @NoNullChar()
  codigoFonte!: string;

  @IsObject()
  @MaxJsonLength(PROJECT_LIMITS.estadoBlocos)
  @NoNullChar()
  estadoBlocos!: Prisma.InputJsonObject;

  /** Aceito e ignorado: o dono do projeto é sempre o usuário do token. */
  @Allow()
  usuarioId?: unknown;
}
