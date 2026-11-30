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
  const status = String(res.status);
  const response = spec.paths[path]?.[method]?.responses?.[status];
  expect(
    response,
    `${method.toUpperCase()} ${path} → ${status} não está no contrato`,
  ).toBeDefined();

  const shared: string | undefined = response.$ref?.split('/').pop();
  const base = shared
    ? ['components', 'responses', shared]
    : ['paths', path, method, 'responses', status];
  if (!(shared ? spec.components.responses[shared] : response).content) return;

  const validate = ajv.getSchema(
    pointer(...base, 'content', 'application/json', 'schema'),
  )!;
  expect(validate(res.body), ajv.errorsText(validate.errors)).toBe(true);
}
