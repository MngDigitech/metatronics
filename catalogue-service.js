(function () {
  const config = window.METATRONICS_CONFIG;
  const REQUEST_TIMEOUT_MS = 10000;
  const PAGE_SIZE = 100; // the largest page the API allows

  let allItemsPromise = null; //

  // ---------- Talking to the API ----------

  function makeError(message, kind, status) {
    const error = new Error(message);
    error.kind = kind;
    error.status = status;
    return error;
  }

  async function request(path) {
    const controller = new AbortController();
    const timer = setTimeout(function () {
      controller.abort();
    }, REQUEST_TIMEOUT_MS);

    let response;
    try {
      response = await fetch(config.API_BASE_URL + path, {
        signal: controller.signal,
        headers: { Accept: "application/json" },
      });
    } catch (err) {
      // Backend not running, wrong address, blocked by CORS, or timed out.
      throw makeError(
        "We couldn't reach the product service. Please try again shortly.",
        "network",
      );
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      if (response.status === 503) {
        throw makeError(
          "The product database is temporarily unavailable. Please try again shortly.",
          "unavailable",
          503,
        );
      }
      throw makeError(
        "Something went wrong while loading products. Please try again.",
        "server",
        response.status,
      );
    }

    try {
      return await response.json();
    } catch (err) {
      throw makeError(
        "We received an unexpected response from the product service.",
        "server",
        response.status,
      );
    }
  }

  // ---------- Reshaping API data into display items ----------

  function pickImage(list) {
    return (
      (list || []).find(function (image) {
        return image.is_primary;
      }) ||
      (list || [])[0] ||
      null
    );
  }

  function encodeImagePath(url) {
    return url ? String(url).replace(/ /g, "%20") : "";
  }

  function buildName(brand, model, variant) {
    const startsWithBrand =
      brand && model.toLowerCase().indexOf(brand.toLowerCase()) === 0;
    return [
      startsWithBrand ? "" : brand,
      model,
      variant.storage,
      variant.colour,
    ]
      .filter(Boolean)
      .join(" ");
  }

  function productToItems(product) {
    const brand = (product.brands && product.brands.brand_name) || "";
    const model = product.model || "";
    const deviceType = product.device_types ? product.device_types.code : "";

    return (product.product_variants || [])
      .map(function (variant) {
        const image =
          pickImage(variant.product_images) ||
          pickImage(product.product_images);
        const price = Number(variant.price); // the API sends prices as text
        const stock = Number(variant.stock) || 0;

        return {
          sku: variant.sku,
          productId: product.id,
          name: buildName(brand, model, variant),
          brand: brand,
          model: model,
          storage: variant.storage || "",
          colour: variant.colour || "",
          price: price,
          currency: variant.currency || "ZAR",
          stock: stock,
          inStock: stock > 0,
          image: image ? encodeImagePath(image.image_url) : "",
          deviceType: deviceType,
        };
      })
      .filter(function (item) {
        const valid =
          item.sku && Number.isFinite(item.price) && item.price >= 0;
        if (!valid) {
          console.warn(
            "Skipping a product with missing SKU or invalid price:",
            item,
          );
        }
        return valid;
      });
  }

  function productsToItems(products) {
    return products.reduce(function (items, product) {
      return items.concat(productToItems(product));
    }, []);
  }

  // ---------- Public functions ----------

  async function getHomeItems() {
    const count = config.HOME_TEASER_COUNT;
    const body = await request(
      "/catalogue/products?page=1&limit=" +
        count +
        "&" +
        config.HOME_TEASER_QUERY,
    );
    return productsToItems(body.data).slice(0, count);
  }

  function getAllItems() {
    if (!allItemsPromise) {
      allItemsPromise = fetchEverything().catch(function (error) {
        allItemsPromise = null; // allow "Try again" to re-fetch
        throw error;
      });
    }
    return allItemsPromise;
  }

  async function fetchEverything() {
    const products = [];
    let page = 1;
    let totalPages = 1;

    do {
      const body = await request(
        "/catalogue/products?page=" +
          page +
          "&limit=" +
          PAGE_SIZE +
          "&sortBy=model&order=asc",
      );
      products.push.apply(products, body.data);
      totalPages = body.meta.totalPages;
      page += 1;
    } while (page <= totalPages);

    return productsToItems(products);
  }

  function formatPrice(amount, currency) {
    const text = Number.isInteger(amount) ? String(amount) : amount.toFixed(2);
    return (!currency || currency === "ZAR" ? "R" : currency) + " " + text;
  }

  window.CatalogueService = {
    getHomeItems: getHomeItems,
    getAllItems: getAllItems,
    formatPrice: formatPrice,
  };
})();
