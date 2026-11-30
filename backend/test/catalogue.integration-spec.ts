import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { DatabaseExceptionFilter } from '../src/common/filters/database-exception.filter.js';

describe('Catalogue API (database integration)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  let brandAId: bigint;
  let brandBId: bigint;
  let phoneId: bigint;
  let tabletId: bigint;
  let phoneWithoutVariantId: bigint;

  const testBrandA = 'IntegrationTestBrandA';
  const testBrandB = 'IntegrationTestBrandB';

  beforeAll(async () => {
    const databaseUrl = process.env.DATABASE_URL;

    if (!databaseUrl) {
      throw new Error('DATABASE_URL is not configured.');
    }

    const parsedUrl = new URL(databaseUrl);

    if (
      parsedUrl.port !== '5434' ||
      parsedUrl.pathname !== '/product_catalogue'
    ) {
      throw new Error(
        'Integration tests must use the isolated test database on port 5434.',
      );
    }

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalFilters(new DatabaseExceptionFilter());
    await app.init();

    prisma = app.get(PrismaService);

    const phoneType = await prisma.device_types.findUnique({
      where: { code: 'phone' },
    });

    const tabletType = await prisma.device_types.findUnique({
      where: { code: 'tablet' },
    });

    if (!phoneType || !tabletType) {
      throw new Error('Required device types are missing from the test database.');
    }

    const brandA = await prisma.brands.create({
      data: { brand_name: testBrandA },
    });

    const brandB = await prisma.brands.create({
      data: { brand_name: testBrandB },
    });

    brandAId = brandA.id;
    brandBId = brandB.id;

    const phone = await prisma.products.create({
      data: {
        brand_id: brandAId,
        device_type_id: phoneType.id,
        model: 'Integration Phone Alpha',
        description: 'Integration test phone with two variants.',
      },
    });

    const tablet = await prisma.products.create({
      data: {
        brand_id: brandBId,
        device_type_id: tabletType.id,
        model: 'Integration Tablet Gamma',
        description: 'Integration test tablet.',
      },
    });

    const phoneWithoutVariant = await prisma.products.create({
      data: {
        brand_id: brandAId,
        device_type_id: phoneType.id,
        model: 'Integration Phone No Variant',
        description: 'Integration test phone without an active variant.',
      },
    });

    phoneId = phone.id;
    tabletId = tablet.id;
    phoneWithoutVariantId = phoneWithoutVariant.id;

    await prisma.product_variants.createMany({
      data: [
        {
          product_id: phoneId,
          sku: 'INT-PHONE-128-BLK',
          storage: '128GB',
          colour: 'Black',
          price: '8999.00',
          currency: 'ZAR',
          stock: 5,
        },
        {
          product_id: phoneId,
          sku: 'INT-PHONE-256-BLK',
          storage: '256GB',
          colour: 'Black',
          price: '9999.00',
          currency: 'ZAR',
          stock: 3,
        },
        {
          product_id: tabletId,
          sku: 'INT-TABLET-128-GRY',
          storage: '128GB',
          colour: 'Grey',
          price: '11999.00',
          currency: 'ZAR',
          stock: 2,
        },
      ],
    });
  }, 15000);

  afterAll(async () => {
    if (prisma) {
      const productIds = [
        phoneId,
        tabletId,
        phoneWithoutVariantId,
      ].filter((id): id is bigint => typeof id === 'bigint');

      if (productIds.length > 0) {
        await prisma.product_images.deleteMany({
          where: { product_id: { in: productIds } },
        });

        await prisma.product_variants.deleteMany({
          where: { product_id: { in: productIds } },
        });

        await prisma.products.deleteMany({
          where: { id: { in: productIds } },
        });
      }

      const brandIds = [brandAId, brandBId].filter(
        (id): id is bigint => typeof id === 'bigint',
      );

      if (brandIds.length > 0) {
        await prisma.brands.deleteMany({
          where: { id: { in: brandIds } },
        });
      }
    }

    if (app) {
      await app.close();
    }
  });

  it('returns the seeded device types from PostgreSQL', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/catalogue/device-types')
      .expect(200);

    expect(response.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'phone' }),
        expect.objectContaining({ code: 'tablet' }),
      ]),
    );
  });

  it('returns brands stored in PostgreSQL', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/catalogue/brands')
      .expect(200);

    expect(response.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ brand_name: testBrandA }),
        expect.objectContaining({ brand_name: testBrandB }),
      ]),
    );
  });

  it('returns products stored in PostgreSQL', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/catalogue/products')
      .expect(200);

    expect(response.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ model: 'Integration Phone Alpha' }),
        expect.objectContaining({ model: 'Integration Tablet Gamma' }),
      ]),
    );
  });

  it('filters products by search term', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/catalogue/products?search=Integration%20Phone%20Alpha')
      .expect(200);

    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].model).toBe('Integration Phone Alpha');
  });

  it('filters products by brand ID', async () => {
    const response = await request(app.getHttpServer())
      .get(`/api/catalogue/products?brandId=${brandAId}`)
      .expect(200);

    expect(response.body.data.length).toBeGreaterThan(0);
    expect(
      response.body.data.every(
        (product: { brand_id: string }) =>
          product.brand_id === brandAId.toString(),
      ),
    ).toBe(true);
  });

  it('filters products by device type', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/catalogue/products?deviceType=tablet')
      .expect(200);

    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].model).toBe('Integration Tablet Gamma');
  });

  it('sorts products by their lowest active variant price', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/catalogue/products?sortBy=price&order=asc')
      .expect(200);

    const models = response.body.data.map(
      (product: { model: string }) => product.model,
    );

    expect(models.indexOf('Integration Phone Alpha')).toBeLessThan(
      models.indexOf('Integration Tablet Gamma'),
    );

    expect(models.indexOf('Integration Phone No Variant')).toBe(
      models.length - 1,
    );
  });

  it('supports pagination', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/catalogue/products?page=1&limit=2')
      .expect(200);

    expect(response.body.data).toHaveLength(2);
    expect(response.body.meta.page).toBe(1);
    expect(response.body.meta.limit).toBe(2);
  });

  it('returns one product by ID', async () => {
    const response = await request(app.getHttpServer())
      .get(`/api/catalogue/products/${phoneId}`)
      .expect(200);

    expect(response.body.id).toBe(phoneId.toString());
    expect(response.body.model).toBe('Integration Phone Alpha');
  });

  it('finds products by exact model', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/catalogue/products/model/Integration%20Phone%20Alpha')
      .expect(200);

    expect(response.body).toHaveLength(1);
    expect(response.body[0].model).toBe('Integration Phone Alpha');
  });

  it('rejects invalid pagination input', async () => {
    await request(app.getHttpServer())
      .get('/api/catalogue/products?page=0')
      .expect(400);
  });

  it('returns 404 for a product that does not exist', async () => {
    await request(app.getHttpServer())
      .get('/api/catalogue/products/999999999999')
      .expect(404);
  });

  it('returns 404 when no product matches the model', async () => {
    await request(app.getHttpServer())
      .get('/api/catalogue/products/model/NoSuchIntegrationModel')
      .expect(404);
  });

  it('reports a healthy database connection', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/health')
      .expect(200);

    expect(response.body).toEqual(
  expect.objectContaining({
    status: 'ok',
    database: 'connected',
  }),
);
  });
});