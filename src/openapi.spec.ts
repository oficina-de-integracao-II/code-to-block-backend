import { readFileSync } from 'node:fs';
import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { parse } from 'yaml';
import { AppModule } from './app.module.js';
import { PROJECT_LIMITS } from './projects/dto/project-write.dto.js';
import { PROJECT_PAGINATION } from './projects/project-pagination.js';
import { setupApp } from './setup-app.js';

const contract = parse(
  readFileSync(new URL('../openapi.yaml', import.meta.url), 'utf8'),
);

const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;

type Operation = {
  method: (typeof HTTP_METHODS)[number];
  path: string;
  protegida: boolean;
};

const operations = (paths: Record<string, any>): Operation[] =>
  Object.entries(paths).flatMap(([path, item]) =>
    HTTP_METHODS.filter((method) => item[method]).map((method) => ({
      method,
      path,
      protegida: Boolean(item[method].security?.length),
    })),
  );

const routes = (paths: Record<string, any>) =>
  operations(paths)
    .map(({ method, path }) => `${method.toUpperCase()} ${path}`)
    .sort();

describe('Contrato OpenAPI', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    setupApp(app);
    await app.init();
  });

  afterAll(() => app.close());

  it('é o documento servido pelo Swagger em /docs', async () => {
    const res = await request(app.getHttpServer())
      .get('/docs-json')
      .expect(200);

    expect(res.body).toEqual(contract);
  });

  it('documenta exatamente as rotas da aplicação', () => {
    const registradas = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().build(),
    );

    expect(routes(contract.paths)).toEqual(routes(registradas.paths));
  });

  it.each(operations(contract.paths).filter(({ protegida }) => protegida))(
    '$method $path recusa requisição sem token, como o contrato exige',
    async ({ method, path }) => {
      await request(app.getHttpServer())
        [method](path.replace('{id}', '1'))
        .expect(401);
    },
  );

  it('declara os mesmos limites de projetos que o código aplica', () => {
    const { properties } = contract.components.schemas.ProjectWriteRequest;
    const query = Object.fromEntries(
      contract.paths['/projects'].get.parameters.map(
        (param: { name: string; schema: object }) => [param.name, param.schema],
      ),
    );

    expect(properties.nome.maxLength).toBe(PROJECT_LIMITS.nome);
    expect(properties.codigoFonte.maxLength).toBe(PROJECT_LIMITS.codigoFonte);
    expect(query.page).toMatchObject({
      default: 1,
      maximum: PROJECT_PAGINATION.maxPage,
    });
    expect(query.limit).toMatchObject({
      default: PROJECT_PAGINATION.defaultLimit,
      maximum: PROJECT_PAGINATION.maxLimit,
    });
  });
});
