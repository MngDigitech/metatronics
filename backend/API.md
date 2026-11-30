# Metatronics Backend API Guide



## Overview



The Metatronics backend provides REST API endpoints for accessing the product catalogue.



**Base URL (local development):**



`http://localhost:3000`



**API prefix:** `/api`



The API uses JSON responses and connects to a PostgreSQL database through Prisma.



## 1. Health Check



### `GET /api/health`



Checks whether the backend can connect to PostgreSQL.



**Successful response — HTTP 200**



```json

{

  "status": "ok",

  "database": "connected",

  "timestamp": "2026-11-30T13:00:00.000Z"

}

```



**Database unavailable — HTTP 503**



```json

{


  "status": "error",

  "database": "disconnected",

  "message": "Database is unavailable."

}

```



## 2. List Products



### `GET /api/catalogue/products`



Returns active products with their brand, device type, product images and active variants.



**Supported query parameters**



| Parameter | Default | Description |

|---|---|---|

| `page` | `1` | Page number |

| `limit` | `10` | Records per page (maximum 100) |

| `search` | — | Search product model or brand name |

| `brandId` | — | Filter by brand ID |

| `deviceType` | — | Filter by device type code |

| `sortBy` | `created_at` | `created_at`, `model` or `price` |

| `order` | `desc` | `asc` or `desc` |



**Example requests**



```http

GET /api/catalogue/products

GET /api/catalogue/products?page=1&limit=10

GET /api/catalogue/products?search=Samsung

GET /api/catalogue/products?brandId=1

GET /api/catalogue/products?deviceType=phone

GET /api/catalogue/products?sortBy=model&order=asc

GET /api/catalogue/products?sortBy=price&order=asc

```



**Example response**



```json

{

  "data": [

    {

      "id": "1",

      "model": "Example Phone",

      "description": "Example product",

      "is_active": true,

      "brands": {

        "id": "1",

        "brand_name": "Example Brand"

      },

      "device_types": {

        "id": "1",

        "code": "phone",

        "name": "Phone"

      },

      "product_images": [],

      "product_variants": []

    }

  ],

  "meta": {

    "total": 1,

    "page": 1,

    "limit": 10,

    "totalPages": 1

  }

}

```



The example product fields are illustrative. Actual product responses also include database fields such as timestamps and other stored product details.



**Price sorting:** Products are sorted using the lowest active variant price. Products without active variants appear last.



## 3. Get Product by ID



### `GET /api/catalogue/products/:id`



Returns one active product using its database ID.



**Example**



```http

GET /api/catalogue/products/1

```



Returns the product with its brand, device type, images and active variants.



**Errors:**

- `400 Bad Request` — invalid product ID.

- `404 Not Found` — product does not exist or is inactive.



## 4. Find Products by Model



### `GET /api/catalogue/products/model/:model`



Finds active products by exact model name. Matching is case-insensitive.



**Example**



```http

GET /api/catalogue/products/model/Example%20Phone

```



Returns an array of matching products.



**Errors:**

- `400 Bad Request` — invalid or excessively long model.

- `404 Not Found` — no matching products.



## 5. List Brands



### `GET /api/catalogue/brands`



Returns all brands, ordered alphabetically by brand name.



**Example**



```http

GET /api/catalogue/brands

```



## 6. List Device Types



### `GET /api/catalogue/device-types`



Returns all available device types, ordered alphabetically by name.



**Example**



```http

GET /api/catalogue/device-types

```



Device type codes currently seeded in the database:



- `phone`

- `tablet`

- `watch`

- `other`



## HTTP Status Codes



| Status | Meaning |

|---|---|

| `200` | Request successful |

| `400` | Invalid request or query parameter |

| `404` | Requested product or model not found |

| `503` | Database unavailable |

| `500` | Unexpected server error |



## Validation Rules



- Page and limit must be positive integers.

- Limit cannot exceed 100.

- Search must contain 1–200 characters.

- Brand ID must be a positive integer.

- Device type must contain 1–50 characters.

- Sort field must be `created_at`, `model` or `price`.

- Sort order must be `asc` or `desc`.

- Product IDs must be positive integers.



## Local Development



Start the PostgreSQL database using the project's Docker Compose configuration.



Configure the backend `DATABASE_URL` environment variable with the appropriate PostgreSQL connection string.



Install dependencies and start the backend:



```bash

npm install

npm run start:dev

```



The backend runs on port `3000` by default, unless another `PORT` is configured.



## Integration Tests



Run the automated test suites:



```bash

npm run test

npm run test:e2e

npm run test:integration

```



The integration tests require the isolated PostgreSQL test database configured on port `5434`. They must not be run against the development database.



---



**Project:** Metatronics Product Catalogue  

**Backend:** NestJS, Prisma and PostgreSQL


