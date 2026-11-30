import { readFileSync } from 'node:fs';
import { Ajv2020 } from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { parse } from 'yaml';

const spec = parse(
  readFileSync(new URL('../../openapi.yaml', import.meta.url), 'utf8'),
);
const ajv = new Ajv2020({ strict: false, allErrors: true });
// ajv-formats é CommonJS: o plugin fica em `.default`.
addFormats.default(ajv);
ajv.addSchema(spec, 'openapi');

const pointer = (...parts: string[]) =>
  'openapi#/' +
  parts.map((p) => p.replaceAll('~', '~0').replaceAll('/', '~1')).join('/');

// Falha se o status não está documentado na rota ou o corpo foge do schema.
export function expectMatchesContract(
  method: string,
  path: string,
  res: { status: number; body: unknown },
) {
  const verb = method.toLowerCase();
  const status = String(res.status);
  const rota = `${verb.toUpperCase()} ${path} → ${status}`;
  const response = spec.paths[path]?.[verb]?.responses?.[status];
  expect(response, `${rota} não está no contrato`).toBeDefined();

  const shared: string | undefined = response.$ref?.split('/').pop();
  const base = shared
    ? ['components', 'responses', shared]
    : ['paths', path, verb, 'responses', status];
  if (!(shared ? spec.components.responses[shared] : response).content) {
    // Sem `content` no contrato (ex.: 204), a resposta não pode ter corpo.
    expect(res.body ?? {}, `${rota} não deveria ter corpo`).toEqual({});
    return;
  }

  const validate = ajv.getSchema(
    pointer(...base, 'content', 'application/json', 'schema'),
  );
  expect(validate, `${rota} sem schema application/json`).toBeDefined();
  const valido = validate!(res.body);
  // `params` traz o detalhe que o errorsText omite (ex.: qual propriedade sobrou).
  const detalhe = JSON.stringify(validate!.errors?.map((e) => e.params));
  expect(
    valido,
    `${rota}: ${ajv.errorsText(validate!.errors, { dataVar: 'corpo' })} ${detalhe}`,
  ).toBe(true);
}
