
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import { DatabaseExceptionFilter } from './../src/common/filters/database-exception.filter.js';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  let prismaMock: {
    brands: {
      findMany: () => Promise<unknown[]>;
    };
  };

  beforeEach(async () => {
    prismaMock = {
      brands: {
        findMany: async () => [],
      },
    };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .compile();

    app = moduleFixture.createNestApplication();

    app.useGlobalFilters(new DatabaseExceptionFilter());

    await app.init();
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('Hello World!');
  });

  it('/api/catalogue/brands returns 503 when database connection fails', () => {
    prismaMock.brands.findMany = async () => {
      throw Object.assign(new Error('Database connection refused'), {
        code: 'ECONNREFUSED',
      });
    };

    return request(app.getHttpServer())
      .get('/api/catalogue/brands')
      .expect(503)
      .expect(({ body }) => {
        expect(body.statusCode).toBe(503);
        expect(body.message).toBe(
          'Database is unavailable. Please try again later.',
        );
      });
  });

  afterEach(async () => {
    if (app) {
      await app.close();
    }
  });
});