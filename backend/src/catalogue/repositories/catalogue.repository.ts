
import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';

export interface ProductListFilters {
  page: number;
  limit: number;
  search?: string;
  brandId?: bigint;
  deviceType?: string;
  sortBy: 'created_at' | 'model';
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
      ...(filters.brandId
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