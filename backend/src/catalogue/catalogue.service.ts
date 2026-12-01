
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CatalogueRepository } from './repositories/catalogue.repository.js';
import type { ProductListFilters } from './repositories/catalogue.repository.js';

@Injectable()
export class CatalogueService {
  constructor(
    private readonly catalogueRepository: CatalogueRepository,
  ) {}

  private serialize(data: unknown): unknown {
    const json = JSON.stringify(
      data,
      (_key: string, value: unknown) =>
        typeof value === 'bigint' ? value.toString() : value,
    );

    return json === undefined ? null : JSON.parse(json);
  }

  async findAllProducts(query: Record<string, string | undefined>) {
    const page = this.parsePositiveInteger(query.page, 'page', 1);
    const limit = this.parsePositiveInteger(query.limit, 'limit', 10);

    if (limit > 100) {
      throw new BadRequestException('Limit cannot be greater than 100.');
    }

    const search = query.search?.trim();

    if (search !== undefined && (search.length === 0 || search.length > 200)) {
      throw new BadRequestException(
        'Search must contain between 1 and 200 characters.',
      );
    }

    let brandId: bigint | undefined;

    if (query.brandId !== undefined) {
      if (!/^[1-9]\d*$/.test(query.brandId)) {
        throw new BadRequestException(
          'Brand ID must be a positive integer.',
        );
      }

      brandId = BigInt(query.brandId);
    }

    const deviceType = query.deviceType?.trim();

    if (
      query.deviceType !== undefined &&
      (!deviceType || deviceType.length > 50)
    ) {
      throw new BadRequestException(
        'Device type must contain between 1 and 50 characters.',
      );
    }

    const sortBy = query.sortBy ?? 'created_at';

    if (
      sortBy !== 'created_at' &&
      sortBy !== 'model' &&
      sortBy !== 'price'
    ) {
      throw new BadRequestException(
        'sortBy must be either created_at, model or price.',
      );
    }

    const order = query.order ?? 'desc';

    if (order !== 'asc' && order !== 'desc') {
      throw new BadRequestException('order must be asc or desc.');
    }

    const filters: ProductListFilters = {
      page,
      limit,
      search,
      brandId,
      deviceType,
      sortBy,
      order,
    };

    const result = await this.catalogueRepository.findAllProducts(filters);

    return this.serialize(result);
  }

  private parsePositiveInteger(
    value: string | undefined,
    field: string,
    defaultValue: number,
  ): number {
    if (value === undefined) {
      return defaultValue;
    }

    if (!/^[1-9]\d*$/.test(value)) {
      throw new BadRequestException(
        `${field} must be a positive integer.`,
      );
    }

    const parsed = Number(value);

    if (!Number.isSafeInteger(parsed)) {
      throw new BadRequestException(`${field} is too large.`);
    }

    return parsed;
  }

  async findProductsByModel(model: string): Promise<unknown> {
    const normalizedModel = model.trim();

    if (!normalizedModel || normalizedModel.length > 200) {
      throw new BadRequestException(
        'Model must contain between 1 and 200 characters.',
      );
    }

    const products =
      await this.catalogueRepository.findProductsByModel(normalizedModel);

    if (products.length === 0) {
      throw new NotFoundException('No products found for this model.');
    }

    return this.serialize(products);
  }

  async findProductById(id: string): Promise<unknown> {
    if (!/^[1-9]\d*$/.test(id)) {
      throw new BadRequestException(
        'Product ID must be a positive integer.',
      );
    }

    const product = await this.catalogueRepository.findProductById(
      BigInt(id),
    );

    if (!product) {
      throw new NotFoundException('Product not found.');
    }

    return this.serialize(product);
  }

  async findAllBrands(): Promise<unknown> {
    const brands = await this.catalogueRepository.findAllBrands();
    return this.serialize(brands);
  }

  async findAllDeviceTypes(): Promise<unknown> {
    const deviceTypes =
      await this.catalogueRepository.findAllDeviceTypes();
    return this.serialize(deviceTypes);
  }
}