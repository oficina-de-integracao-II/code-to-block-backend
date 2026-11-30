import type { Type } from '@nestjs/common';

/**
 * Substitui o class-transformer no `ValidationPipe`, que percorre o corpo
 * inteiro de forma recursiva: estoura a pilha (500) com JSON muito aninhado e
 * descarta chaves como `constructor` e `prototype`. Só os campos de primeiro
 * nível são copiados para a instância, e os valores aninhados chegam ao
 * controller como foram enviados. Por isso os DTOs não podem usar `@Type` nem
 * `@ValidateNested`.
 */
export const shallowTransformer = {
  plainToInstance<T>(cls: Type<T>, plain: unknown): T {
    return Object.assign(Object.create(cls.prototype) as T & object, plain);
  },
  classToPlain(object: unknown) {
    return { ...(object as Record<string, unknown>) };
  },
};
