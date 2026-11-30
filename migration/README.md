\# Product Data Migration



\## Overview



This folder contains the scripts used to clean, validate and migrate the Apple and Samsung product catalogue into PostgreSQL.



The migration processes the source JSON data and inserts brands, products, variants and product images into the database.



\## Prerequisites



Make sure you have installed:



\- Node.js and npm

\- Docker Desktop

\- Git

\- \[pgAdmin 4](https://www.pgadmin.org/download/)



\## 1. Clone the repository



```powershell

git clone https://github.com/MngDigitech/metatronics.git

cd metatronics

```



\## 2. Configure the database



Create your local environment file:



```powershell

Copy-Item .env.example .env

```



Open `.env` and set your own database password.



If port `5432` is already in use, change `POSTGRES\_PORT` to `5433`.



\*\*Never commit or share your `.env` file or database credentials.\*\*



\## 3. Start PostgreSQL



From the project root, run:



```powershell

docker compose up -d

```



Check that the database is running:



```powershell

docker compose ps

```



Wait until the PostgreSQL container reports that it is healthy.



\## 4. Connect to PostgreSQL using pgAdmin



Open pgAdmin 4 and register a new server.



Use the following connection details:



| Setting | Value |

|---|---|

| Name | Product Catalogue |

| Host | localhost |

| Port | Your `POSTGRES\_PORT` from `.env` |

| Maintenance database | product\_catalogue |

| Username | catalogue\_admin |

| Password | Your `.env` password |



After connecting, navigate to:



`Servers → Product Catalogue → Databases → product\_catalogue → Schemas → public → Tables`



You can right-click a table and select \*\*View/Edit Data → All Rows\*\* to inspect its records.



Each developer connects to their own local database.



\## 5. Install migration dependencies



From the project root:



```powershell

cd migration

npm install

cd ..

```



\## 6. Prepare the product data



Run these commands from the project root, in order:



```powershell

node .\\migration\\src\\inspectProducts.js



node .\\migration\\src\\transformation\\transformProducts.js



node .\\migration\\src\\validation\\validateProducts.js



node .\\migration\\src\\cleaning\\inspectProductNames.js



node .\\migration\\src\\cleaning\\detectDuplicates.js



node .\\migration\\src\\cleaning\\previewNameCleaning.js



node .\\migration\\src\\cleaning\\cleanProducts.js



node .\\migration\\src\\validation\\validateCleanedProducts.js

```



Review the name-cleaning preview before continuing.



The final cleaned data is saved in:



`migration/data/cleaned-products.json`



\## 7. Run the database migration



\*\*First, perform a dry run:\*\*



```powershell

node .\\migration\\src\\migrateProducts.js

```



The dry run checks the migration and rolls back changes without modifying the database.



\*\*If successful, apply the migration:\*\*



```powershell

node .\\migration\\src\\migrateProducts.js --apply

```



\## 8. Verify the results in pgAdmin



In pgAdmin, open the Query Tool for the `product\_catalogue` database.



Run:



```sql

SELECT COUNT(\*) FROM brands;

SELECT COUNT(\*) FROM products;

SELECT COUNT(\*) FROM product\_variants;

SELECT COUNT(\*) FROM product\_images;

```



Expected results for the current dataset:



| Table | Records |

|---|---:|

| Brands | 2 |

| Products | 89 |

| Variants | 136 |

| Product images | 89 |



You can also browse individual tables to inspect the migrated records.



\## Important notes



\- Each developer should use their own local database.

\- Stock defaults to `0` because the source data does not provide stock values.

\- Missing specifications are stored as an empty JSON object.

\- Existing image paths are retained.

\- Do not commit `.env` or local `node\_modules` folders.

\- Avoid `docker compose down -v` unless you intend to delete your local database data.

