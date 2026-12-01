
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CatalogueRepository } from './catalogue.repository.js';
import type { PrismaService } from '../../prisma/prisma.service.js';

describe('CatalogueRepository price sorting', () => {
  const prismaMock = {
    $queryRaw: vi.fn(),
    products: {
      findMany: vi.fn(),
      count: vi.fn(),
    },
  };

  let repository: CatalogueRepository;

  beforeEach(() => {
    vi.clearAllMocks();
    repository = new CatalogueRepository(
      prismaMock as unknown as PrismaService,
    );
  });

  it('should sort products by lowest active price ascending', async () => {
    prismaMock.$queryRaw.mockResolvedValue([
      { id: 2n },
      { id: 1n },
    ]);

    // Prisma returns records in a different order.
    prismaMock.products.findMany.mockResolvedValue([
      { id: 1n },
      { id: 2n },
    ]);

    prismaMock.products.count.mockResolvedValue(2);

    const result = await repository.findAllProducts({
      page: 1,
      limit: 10,
      sortBy: 'price',
      order: 'asc',
    });

    expect(result.data.map((product) => product.id)).toEqual([
      2n,
      1n,
    ]);

    expect(result.meta).toEqual({
      total: 2,
      page: 1,
      limit: 10,
      totalPages: 1,
    });

    const sqlQuery = prismaMock.$queryRaw.mock.calls[0][0];

    expect(sqlQuery.sql).toContain(
      'ORDER BY MIN(pv.price) ASC NULLS LAST',
    );
  });

  it('should sort products by lowest active price descending', async () => {
    prismaMock.$queryRaw.mockResolvedValue([
      { id: 1n },
      { id: 2n },
    ]);

    prismaMock.products.findMany.mockResolvedValue([
      { id: 2n },
      { id: 1n },
    ]);

    prismaMock.products.count.mockResolvedValue(2);

    const result = await repository.findAllProducts({
      page: 1,
      limit: 10,
      sortBy: 'price',
      order: 'desc',
    });

    expect(result.data.map((product) => product.id)).toEqual([
      1n,
      2n,
    ]);

    const sqlQuery = prismaMock.$queryRaw.mock.calls[0][0];

    expect(sqlQuery.sql).toContain(
      'ORDER BY MIN(pv.price) DESC NULLS LAST',
    );
  });

  it('should preserve pagination when sorting by price', async () => {
    prismaMock.$queryRaw.mockResolvedValue([
      { id: 3n },
    ]);

    prismaMock.products.findMany.mockResolvedValue([
      { id: 3n },
    ]);

    prismaMock.products.count.mockResolvedValue(21);

    const result = await repository.findAllProducts({
      page: 3,
      limit: 5,
      sortBy: 'price',
      order: 'asc',
    });

    expect(result.meta).toEqual({
      total: 21,
      page: 3,
      limit: 5,
      totalPages: 5,
    });

    expect(prismaMock.products.count).toHaveBeenCalledTimes(1);

    const sqlQuery = prismaMock.$queryRaw.mock.calls[0][0];

    expect(sqlQuery.sql).toContain('LIMIT');
    expect(sqlQuery.sql).toContain('OFFSET');
  });
});
