import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import type { Env } from './common/env.schema.js';
import { HttpExceptionFilter } from './common/http-exception.filter.js';
import { MaxBodyDepthPipe } from './common/max-body-depth.pipe.js';
import { shallowTransformer } from './common/shallow-transformer.js';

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

  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder().setTitle('Code to Block API').addBearerAuth().build(),
  );
  SwaggerModule.setup('docs', app, document);
}
