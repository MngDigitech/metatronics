
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

// Load the .env file from the repository root.
require('dotenv').config({
    path: path.resolve(__dirname, '../../.env')
});

const APPLY_CHANGES = process.argv.includes('--apply');

const DATA_FILE = path.resolve(
    __dirname,
    '../data/cleaned-products.json'
);

const pool = new Pool({
    host: process.env.PGHOST || 'localhost',
    port: Number(process.env.POSTGRES_PORT || 5432),
    database: process.env.POSTGRES_DB,
    user: process.env.POSTGRES_USER,
    password: process.env.POSTGRES_PASSWORD
});

function prepareProduct(product) {
    if (!product.name || !product.category || !product.id) {
        throw new Error('A product is missing its name, category or ID.');
    }

    const price = Number(product.price);

    if (!Number.isFinite(price) || price < 0) {
        throw new Error(`Invalid price for ${product.name}`);
    }

    if (product.id.length > 150) {
        throw new Error(`SKU exceeds 150 characters: ${product.id}`);
    }

    if (!product.image?.desktop) {
        throw new Error(`Missing desktop image for ${product.name}`);
    }

    let model = product.name.replace(
        /^(Apple|Samsung)\s+/i,
        ''
    );

    let storage = null;

    const storageMatch = model.match(
        /\s+(\d+\s?(?:GB|TB))$/i
    );

    if (storageMatch) {
        storage = storageMatch[1].replace(/\s+/g, '').toUpperCase();
        model = model.replace(/\s+\d+\s?(?:GB|TB)$/i, '');
    }

    if (!model) {
        throw new Error(`Could not determine model for ${product.name}`);
    }

    return {
        brand: product.category,
        model,
        storage,
        price,
        sku: product.id,
        image: product.image.desktop
    };
}

async function getOrCreateBrand(client, brandName) {
    const result = await client.query(
        `SELECT id FROM brands
         WHERE LOWER(brand_name) = LOWER($1)`,
        [brandName]
    );

    if (result.rows.length > 0) {
        return result.rows[0].id;
    }

    const inserted = await client.query(
        `INSERT INTO brands (brand_name)
         VALUES ($1)
         RETURNING id`,
        [brandName]
    );

    return inserted.rows[0].id;
}

async function getOrCreateProduct(client, brandId, deviceTypeId, model) {
    const result = await client.query(
        `SELECT id FROM products
         WHERE brand_id = $1
           AND device_type_id = $2
           AND LOWER(model) = LOWER($3)`,
        [brandId, deviceTypeId, model]
    );

    if (result.rows.length > 0) {
        return result.rows[0].id;
    }

    const inserted = await client.query(
        `INSERT INTO products (brand_id, device_type_id, model)
         VALUES ($1, $2, $3)
         RETURNING id`,
        [brandId, deviceTypeId, model]
    );

    return inserted.rows[0].id;
}

async function saveVariant(client, productId, product) {
    const existing = await client.query(
        `SELECT id, product_id FROM product_variants
         WHERE sku = $1
            OR (
                product_id = $2
                AND storage IS NOT DISTINCT FROM $3
                AND colour IS NULL
            )`,
        [product.sku, productId, product.storage]
    );

    if (existing.rows.length > 0) {
        const variant = existing.rows[0];

        if (String(variant.product_id) !== String(productId)) {
            throw new Error(
                `SKU ${product.sku} is already linked to another product.`
            );
        }

        await client.query(
            `UPDATE product_variants
             SET sku = $1,
                 storage = $2,
                 price = $3
             WHERE id = $4`,
            [product.sku, product.storage, product.price, variant.id]
        );

        return;
    }

    await client.query(
        `INSERT INTO product_variants
            (product_id, sku, storage, price)
         VALUES ($1, $2, $3, $4)`,
        [productId, product.sku, product.storage, product.price]
    );
}

async function saveProductImage(client, productId, imagePath) {
    const existing = await client.query(
        `SELECT id FROM product_images
         WHERE product_id = $1
           AND variant_id IS NULL
           AND is_primary = TRUE`,
        [productId]
    );

    if (existing.rows.length > 0) {
        await client.query(
            `UPDATE product_images
             SET image_url = $1
             WHERE id = $2`,
            [imagePath, existing.rows[0].id]
        );

        return;
    }

    await client.query(
        `INSERT INTO product_images
            (product_id, variant_id, image_url, is_primary, sort_order)
         VALUES ($1, NULL, $2, TRUE, 0)`,
        [productId, imagePath]
    );
}

async function migrateProducts() {
    let client;
    let transactionStarted = false;

    try {
        if (!process.env.POSTGRES_DB ||
            !process.env.POSTGRES_USER ||
            !process.env.POSTGRES_PASSWORD) {
            throw new Error('Database settings are missing from the root .env file.');
        }

        if (!fs.existsSync(DATA_FILE)) {
            throw new Error(`Data file not found: ${DATA_FILE}`);
        }

        const rawData = JSON.parse(
            fs.readFileSync(DATA_FILE, 'utf8')
        );

        if (!Array.isArray(rawData) || rawData.length === 0) {
            throw new Error('The cleaned products file is empty or invalid.');
        }

        const products = rawData.map(prepareProduct);

        // Validate source SKUs before touching the database.
        const skus = products.map(product => product.sku);

        if (new Set(skus).size !== skus.length) {
            throw new Error('Duplicate SKUs found in the source data.');
        }

        // Validate product images are consistent across variants.
        const imageByProduct = new Map();

        for (const product of products) {
            const key = `${product.brand}|${product.model}`;
            const previousImage = imageByProduct.get(key);

            if (previousImage && previousImage !== product.image) {
                throw new Error(
                    `Different images found for product ${key}`
                );
            }

            imageByProduct.set(key, product.image);
        }

        client = await pool.connect();

        await client.query('BEGIN');
        transactionStarted = true;

        const deviceResult = await client.query(
            `SELECT id FROM device_types WHERE code = 'phone'`
        );

        if (deviceResult.rows.length === 0) {
            throw new Error('Device type "phone" was not found.');
        }

        const phoneTypeId = deviceResult.rows[0].id;

        const brandCache = new Map();
        const productCache = new Map();

        for (const product of products) {
            if (!brandCache.has(product.brand)) {
                const brandId = await getOrCreateBrand(
                    client,
                    product.brand
                );

                brandCache.set(product.brand, brandId);
            }

            const brandId = brandCache.get(product.brand);
            const productKey = `${product.brand}|${product.model}`;

            if (!productCache.has(productKey)) {
                const productId = await getOrCreateProduct(
                    client,
                    brandId,
                    phoneTypeId,
                    product.model
                );

                productCache.set(productKey, productId);

                await saveProductImage(
                    client,
                    productId,
                    product.image
                );
            }

            const productId = productCache.get(productKey);

            await saveVariant(client, productId, product);
        }

        const counts = await client.query(`
            SELECT
                (SELECT COUNT(*) FROM brands) AS brands,
                (SELECT COUNT(*) FROM products) AS products,
                (SELECT COUNT(*) FROM product_variants) AS variants,
                (SELECT COUNT(*) FROM product_images) AS images
        `);

        const result = counts.rows[0];

        console.log('\n========== MIGRATION SUMMARY ==========');
        console.log(`Source records processed: ${products.length}`);
        console.log(`Unique brands: ${brandCache.size}`);
        console.log(`Unique products processed: ${productCache.size}`);
        console.log(`Variants processed: ${products.length}`);
        console.log(`Database brands: ${result.brands}`);
        console.log(`Database products: ${result.products}`);
        console.log(`Database variants: ${result.variants}`);
        console.log(`Database images: ${result.images}`);

        if (APPLY_CHANGES) {
            await client.query('COMMIT');
            console.log('\nChanges committed successfully.');
        } else {
            await client.query('ROLLBACK');
            console.log('\nDRY RUN: changes rolled back. Database was not modified.');
        }

        transactionStarted = false;

    } catch (error) {
        if (client && transactionStarted) {
            await client.query('ROLLBACK');
        }

        console.error('\nMigration failed:', error.message);
        process.exitCode = 1;

    } finally {
        if (client) {
            client.release();
        }

        await pool.end();
    }
}

migrateProducts();
