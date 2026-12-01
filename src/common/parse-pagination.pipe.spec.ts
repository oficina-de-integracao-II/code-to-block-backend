import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { ParsePaginationPipe } from './parse-pagination.pipe.js';

describe('ParsePaginationPipe', () => {
  const pipe = new ParsePaginationPipe({
    name: 'limit',
    defaultValue: 10,
    max: 50,
  });

  it('usa o padrão quando o parâmetro não é enviado', () => {
    expect(pipe.transform(undefined)).toBe(10);
  });

  it.each([
    ['1', 1],
    ['50', 50],
  ])('converte %s', (value, expected) => {
    expect(pipe.transform(value)).toBe(expected);
  });

  it.each(['0', '51', '-1', '1.5', '1e1', ' 1', '', 'abc', ['1', '2'], ['1']])(
    'rejeita %j',
    (value) => {
      expect(() => pipe.transform(value)).toThrow(BadRequestException);
    },
  );
});
