
import { Controller, Get, Param, Query } from '@nestjs/common';
import { CatalogueService } from './catalogue.service.js';

@Controller('api/catalogue')
export class CatalogueController {
  constructor(private readonly catalogueService: CatalogueService) {}

  @Get('products')
  findAllProducts(
    @Query() query: Record<string, string | undefined>,
  ) {
    return this.catalogueService.findAllProducts(query);
  }

  @Get('products/model/:model')
  findProductsByModel(@Param('model') model: string) {
    return this.catalogueService.findProductsByModel(model);
  }

  @Get('products/:id')
  findProductById(@Param('id') id: string) {
    return this.catalogueService.findProductById(id);
  }

  @Get('brands')
  findAllBrands() {
    return this.catalogueService.findAllBrands();
  }

  @Get('device-types')
  findAllDeviceTypes() {
    return this.catalogueService.findAllDeviceTypes();
  }
}