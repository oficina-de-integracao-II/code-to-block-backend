import { readFileSync } from 'node:fs';
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { type OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { parse } from 'yaml';
import type { Env } from './common/env.schema.js';
import { HttpExceptionFilter } from './common/http-exception.filter.js';
import { MaxBodyDepthPipe } from './common/max-body-depth.pipe.js';
import { shallowTransformer } from './common/shallow-transformer.js';

/** O caminho vale a partir de `src/` e de `dist/`. */
const OPENAPI_FILE = new URL('../openapi.yaml', import.meta.url);

/**
 * Configuração HTTP usada pelo `main.ts` e pelos testes, para ambos rodarem
 * igual: cabeçalhos de segurança, CORS, validação, erros e Swagger.
 */
export function setupApp(app: INestApplication) {
  const config = app.get(ConfigService<Env, true>);

  app.use(helmet());
  app.enableCors({ origin: config.get('CORS_ORIGIN', { infer: true }) });
  app.useGlobalPipes(
    new MaxBodyDepthPipe(),
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transformerPackage: shallowTransformer,
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());

  const contract = parse(readFileSync(OPENAPI_FILE, 'utf8')) as OpenAPIObject;
  SwaggerModule.setup('docs', app, contract);
}
