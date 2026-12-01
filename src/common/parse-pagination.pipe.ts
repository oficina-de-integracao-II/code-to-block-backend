import {
  BadRequestException,
  Injectable,
  type PipeTransform,
} from '@nestjs/common';

type Options = { name: string; defaultValue: number; max: number };

/**
 * Valida um parâmetro de paginação da query string (inteiro de 1 até `max`) e
 * aplica o padrão quando ele não é enviado. Parâmetro vazio ou repetido (que
 * chega como lista) é inválido.
 */
@Injectable()
export class ParsePaginationPipe implements PipeTransform<unknown, number> {
  constructor(private readonly options: Options) {}

  transform(value: unknown): number {
    const { name, defaultValue, max } = this.options;

    if (value === undefined) {
      return defaultValue;
    }

    const parsed = Number(value);

    if (
      typeof value !== 'string' ||
      !/^\d+$/.test(value) ||
      parsed < 1 ||
      parsed > max
    ) {
      throw new BadRequestException(
        `${name} deve ser um inteiro entre 1 e ${max}`,
      );
    }

    return parsed;
  }
}
