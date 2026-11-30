import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';

export interface ProductListFilters {
  page: number;
  limit: number;
  search?: string;
  brandId?: bigint;
  deviceType?: string;
  sortBy: 'created_at' | 'model' | 'price';
  order: 'asc' | 'desc';
}

@Injectable()
export class CatalogueRepository {
  constructor(private readonly prisma: PrismaService) {}

  private readonly productInclude = {
    brands: true,
    device_types: true,
    product_images: {
      where: {
        variant_id: null,
      },
      orderBy: {
        sort_order: 'asc' as const,
      },
    },
    product_variants: {
      where: {
        is_active: true,
      },
      orderBy: {
        created_at: 'desc' as const,
      },
      include: {
        product_images: {
          orderBy: {
            sort_order: 'asc' as const,
          },
        },
      },
    },
  };

  async findAllProducts(filters: ProductListFilters) {
    const where: Prisma.productsWhereInput = {
      is_active: true,
      ...(filters.search
        ? {
            OR: [
              {
                model: {
                  contains: filters.search,
                  mode: 'insensitive',
                },
              },
              {
                brands: {
                  is: {
                    brand_name: {
                      contains: filters.search,
                      mode: 'insensitive',
                    },
                  },
                },
              },
            ],
          }
        : {}),
      ...(filters.brandId !== undefined
        ? {
            brand_id: filters.brandId,
          }
        : {}),
      ...(filters.deviceType
        ? {
            device_types: {
              is: {
                code: filters.deviceType,
              },
            },
          }
        : {}),
    };

    // Price sorting uses the lowest active variant price for each product.
    if (filters.sortBy === 'price') {
      const conditions: Prisma.Sql[] = [Prisma.sql`p.is_active = TRUE`];

      if (filters.search) {
        conditions.push(
          Prisma.sql`(
          STRPOS(LOWER(p.model), LOWER(${filters.search})) > 0
          OR EXISTS (
            SELECT 1
            FROM brands b
            WHERE b.id = p.brand_id
            AND STRPOS(LOWER(b.brand_name), LOWER(${filters.search})) > 0
          )
        )`,
        );
      }

      if (filters.brandId !== undefined) {
        conditions.push(Prisma.sql`p.brand_id = ${filters.brandId}`);
      }

      if (filters.deviceType) {
        conditions.push(
          Prisma.sql`EXISTS (
          SELECT 1
          FROM device_types dt
          WHERE dt.id = p.device_type_id
          AND dt.code = ${filters.deviceType}
        )`,
        );
      }

      const whereSql = Prisma.join(conditions, ' AND ');
      const offset = (filters.page - 1) * filters.limit;

      const [orderedIds, total] = await Promise.all([
        filters.order === 'asc'
          ? this.prisma.$queryRaw<Array<{ id: bigint }>>(Prisma.sql`
            SELECT p.id
            FROM products p
            LEFT JOIN product_variants pv
              ON pv.product_id = p.id
              AND pv.is_active = TRUE
            WHERE ${whereSql}
            GROUP BY p.id
            ORDER BY MIN(pv.price) ASC NULLS LAST, p.id ASC
            LIMIT ${filters.limit}
            OFFSET ${offset}
          `)
          : this.prisma.$queryRaw<Array<{ id: bigint }>>(Prisma.sql`
            SELECT p.id
            FROM products p
            LEFT JOIN product_variants pv
              ON pv.product_id = p.id
              AND pv.is_active = TRUE
            WHERE ${whereSql}
            GROUP BY p.id
            ORDER BY MIN(pv.price) DESC NULLS LAST, p.id ASC
            LIMIT ${filters.limit}
            OFFSET ${offset}
          `),
        this.prisma.products.count({ where }),
      ]);

      const products =
        orderedIds.length === 0
          ? []
          : await this.prisma.products.findMany({
              where: {
                ...where,
                id: {
                  in: orderedIds.map(({ id }) => id),
                },
              },
              include: this.productInclude,
            });

      const orderedProducts = orderedIds.flatMap(({ id }) => {
        const product = products.find((item) => item.id === id);
        return product ? [product] : [];
      });

      return {
        data: orderedProducts,
        meta: {
          total,
          page: filters.page,
          limit: filters.limit,
          totalPages: Math.ceil(total / filters.limit),
        },
      };
    }

    // Default sorting by creation date or model.
    const [products, total] = await Promise.all([
      this.prisma.products.findMany({
        where,
        skip: (filters.page - 1) * filters.limit,
        take: filters.limit,
        orderBy: {
          [filters.sortBy]: filters.order,
        },
        include: this.productInclude,
      }),
      this.prisma.products.count({ where }),
    ]);

    return {
      data: products,
      meta: {
        total,
        page: filters.page,
        limit: filters.limit,
        totalPages: Math.ceil(total / filters.limit),
      },
    };
  }

  async findProductsByModel(model: string) {
    return this.prisma.products.findMany({
      where: {
        model: {
          equals: model,
          mode: 'insensitive',
        },
        is_active: true,
      },
      orderBy: {
        created_at: 'desc',
      },
      include: this.productInclude,
    });
  }

  async findProductById(id: bigint) {
    return this.prisma.products.findFirst({
      where: {
        id,
        is_active: true,
      },
      include: this.productInclude,
    });
  }

  async findAllBrands() {
    return this.prisma.brands.findMany({
      orderBy: {
        brand_name: 'asc',
      },
    });
  }

  async findAllDeviceTypes() {
    return this.prisma.device_types.findMany({
      orderBy: {
        name: 'asc',
      },
    });
  }
}
