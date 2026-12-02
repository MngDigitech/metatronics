document.addEventListener("DOMContentLoaded", function () {
  console.log("Methertech System Initialized.");

  var config = window.METATRONICS_CONFIG;
  var service = window.CatalogueService;

  // Carts saved before the API switch used product names and text prices
  // ("R 3778"). That format doesn't work any more, so the old cart is dropped.
  var CART_KEY = "methertechCart_v2";
  localStorage.removeItem("methertechCart");

  var cart = loadCart();
  var itemsBySku = {}; // every item shown so far, so "Add to cart" can find it
  var defaultItems = []; // what the page shows when the search box is empty

  var cartSidebar = document.getElementById("cart-sidebar");
  var cartToggleBtn = document.getElementById("cart-toggle-btn");
  var closeCartBtn = document.getElementById("close-cart-btn");
  var cartContainer = document.getElementById("cart-items");
  var cartTotalElement = document.getElementById("cart-total");
  var cartCountElement = document.getElementById("cart-count");

  var checkoutBtn = document.getElementById("checkout-btn");
  var checkoutModal = document.getElementById("checkout-modal");
  var closeModalBtn = document.getElementById("close-modal");

  var teaserContainer = document.getElementById("teaser-grid");
  var appleContainer = document.getElementById("apple-grid");
  var samsungContainer = document.getElementById("samsung-grid");
  var gridContainers = [teaserContainer, appleContainer, samsungContainer].filter(
    Boolean,
  );

  // ---------- Small helpers ----------

  // Product names now come from a database, so never put them into the page
  // as raw HTML.
  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function loadCart() {
    try {
      var saved = JSON.parse(localStorage.getItem(CART_KEY)) || [];
      return saved.filter(function (item) {
        return (
          item && item.sku && typeof item.price === "number" && item.quantity > 0
        );
      });
    } catch (error) {
      return [];
    }
  }

  // Toggle Sidebar
  if (cartToggleBtn && cartSidebar) {
    cartToggleBtn.addEventListener("click", function (e) {
      e.preventDefault();
      cartSidebar.classList.add("open");
    });
  }

  if (closeCartBtn && cartSidebar) {
    closeCartBtn.addEventListener("click", function () {
      cartSidebar.classList.remove("open");
    });
  }

  // ---------- Loading, empty and error messages ----------

  // Shows a message in the first grid on the page and clears the others.
  function showMessage(text, withRetry) {
    gridContainers.forEach(function (container, index) {
      if (index > 0) {
        container.innerHTML = "";
        return;
      }

      container.innerHTML =
        '<div class="grid-message" style="grid-column: 1 / -1; text-align: center; padding: 2rem 1rem;">' +
        "<p>" +
        escapeHtml(text) +
        "</p>" +
        (withRetry
          ? '<button type="button" class="retry-btn" style="margin-top: 0.75rem; padding: 0.5rem 1.25rem; cursor: pointer;">Try again</button>'
          : "") +
        "</div>";

      var retryBtn = container.querySelector(".retry-btn");
      if (retryBtn) {
        retryBtn.addEventListener("click", loadInitialProducts);
      }
    });
  }

  function showLoadError(error) {
    console.error("Could not load products:", error);
    showMessage(
      error && error.message
        ? error.message
        : "Something went wrong while loading products.",
      true,
    );
  }

  // ---------- Loading products from the API ----------

  function loadInitialProducts() {
    if (!gridContainers.length) return; // this page has no product grid

    showMessage("Loading products…", false);

    // Home page only needs a few products. The products page needs them all.
    var request = teaserContainer
      ? service.getHomeItems()
      : service.getAllItems();

    request
      .then(function (items) {
        defaultItems = items;
        renderGrid(items, "No products are available yet.");
      })
      .catch(showLoadError);
  }

  // ---------- Search Functionality ----------
  var searchInputs = document.querySelectorAll(".search-input");
  var latestSearch = 0;

  searchInputs.forEach(function (searchInput) {
    searchInput.addEventListener("input", function (e) {
      var searchTerm = e.target.value.trim().toLowerCase();
      var thisSearch = ++latestSearch;

      // Empty box: go back to what the page normally shows.
      if (!searchTerm) {
        if (defaultItems.length) {
          renderGrid(defaultItems, "No products are available yet.");
        } else {
          loadInitialProducts();
        }
        return;
      }

      // Searching needs the whole catalogue (cached after the first time).
      service
        .getAllItems()
        .then(function (allItems) {
          if (thisSearch !== latestSearch) return; // a newer search replaced this one

          var filtered = allItems.filter(function (item) {
            return (item.name + " " + item.brand)
              .toLowerCase()
              .includes(searchTerm);
          });
          renderGrid(filtered, "No products match your search.");
        })
        .catch(showLoadError);
    });
  });

  // ---------- Rendering product cards ----------

  // Reusable function to generate card HTML
  function buildCard(item) {
    var starsHtml = "★★★★½";
    var reviewCount = Math.floor(Math.random() * 2000) + 100;
    var soldOut = config.ENFORCE_STOCK && !item.inStock;

    return `
      <div class="item_card">
        <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}" />
        <h1 class="card-title">${escapeHtml(item.name)}</h1>
        <p class="card-sub">${escapeHtml(item.brand)}</p>
        <div class="card-rating">
          ${starsHtml} <span class="rating-count">(${reviewCount})</span>
        </div>
        <div class="card-footer">
          <span class="card-price">${escapeHtml(service.formatPrice(item.price, item.currency))}</span>
          <button data-sku="${escapeHtml(item.sku)}" class="add-btn"${soldOut ? " disabled" : ""}>${soldOut ? "Out of stock" : "Add to cart"}</button>
        </div>
      </div>
    `;
  }

  function cardsHtml(items, emptyText) {
    if (!items.length) {
      return (
        '<p class="grid-message" style="grid-column: 1 / -1; text-align: center; padding: 2rem 1rem;">' +
        escapeHtml(emptyText) +
        "</p>"
      );
    }
    return items.map(buildCard).join("");
  }

  function renderGrid(data, emptyText) {
    data.forEach(function (item) {
      itemsBySku[item.sku] = item;
    });

    if (teaserContainer) {
      // Home Page: Render the first few items
      var teaserData = data.slice(0, config.HOME_TEASER_COUNT);
      teaserContainer.innerHTML = cardsHtml(teaserData, emptyText);
    }

    if (appleContainer && samsungContainer) {
      // Products Page: Split by brand
      var appleData = data.filter(function (item) {
        return item.brand.toLowerCase() === "apple";
      });
      var samsungData = data.filter(function (item) {
        return item.brand.toLowerCase() === "samsung";
      });

      // If there are no results at all, show the message once (in the first
      // grid). If only one brand has none, leave that brand's grid empty.
      appleContainer.innerHTML = data.length
        ? appleData.map(buildCard).join("")
        : cardsHtml([], emptyText);
      samsungContainer.innerHTML = samsungData.map(buildCard).join("");
    }
  }

  // ---------- Cart ----------

  // One listener for every "Add to cart" button, including ones drawn later.
  document.addEventListener("click", function (e) {
    var button = e.target.closest ? e.target.closest(".add-btn") : null;
    if (!button || button.disabled) return;

    var sku = button.dataset.sku;
    var item = itemsBySku[sku];
    if (!item) return;

    var existingItem = cart.find(function (cartItem) {
      return cartItem.sku === sku;
    });

    if (existingItem) {
      existingItem.quantity += 1;
    } else {
      cart.push({
        sku: item.sku,
        name: item.name,
        price: item.price,
        currency: item.currency,
        image: item.image,
        quantity: 1,
      });
    }

    saveAndRenderCart();
    if (cartSidebar) cartSidebar.classList.add("open");
  });

  function saveAndRenderCart() {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
    cartRender();
  }

  function cartRender() {
    if (!cartContainer) return;

    var html = "";
    var totalAmount = 0;
    var totalItems = 0;

    cart.forEach(function (cartItem) {
      totalAmount += cartItem.price * cartItem.quantity;
      totalItems += cartItem.quantity;

      html += `
        <div class="cart-item-row">
          <div class="cart-item-info">
            <h4>${escapeHtml(cartItem.name)}</h4>
            <p>${escapeHtml(service.formatPrice(cartItem.price, cartItem.currency))} x ${cartItem.quantity}</p>
          </div>
          <button class="remove-btn" data-sku="${escapeHtml(cartItem.sku)}">Remove</button>
        </div>
      `;
    });

    cartContainer.innerHTML = html;

    if (cartTotalElement) {
      // Adding formatting so it looks like R 25,000
      cartTotalElement.innerText = "R " + totalAmount.toLocaleString();
    }

    if (cartCountElement) {
      cartCountElement.innerText = totalItems;
      // Show/hide badge based on count
      cartCountElement.style.display = totalItems > 0 ? "block" : "none";
    }
  }

  // One listener for every "Remove" button in the cart.
  if (cartContainer) {
    cartContainer.addEventListener("click", function (e) {
      var btn = e.target.closest ? e.target.closest(".remove-btn") : null;
      if (!btn) return;

      var itemIndex = cart.findIndex(function (item) {
        return item.sku === btn.dataset.sku;
      });

      if (itemIndex > -1) {
        cart.splice(itemIndex, 1);
      }
      saveAndRenderCart();
    });
  }

  // Checkout Modal
  if (checkoutBtn && checkoutModal && closeModalBtn) {
    checkoutBtn.addEventListener("click", function () {
      if (cart.length > 0) {
        checkoutModal.style.display = "flex";
        if (cartSidebar) cartSidebar.classList.remove("open"); // Close sidebar when modal opens
      } else {
        alert("Your cart is currently empty.");
      }
    });

    closeModalBtn.addEventListener("click", function () {
      checkoutModal.style.display = "none";
    });
  }

  // ---------- Start ----------
  cartRender(); // the cart shows straight away, even if the API is slow or down
  loadInitialProducts();
});

document.addEventListener("DOMContentLoaded", function () {
  var track = document.getElementById("brandTrack");
  var prevBtn = document.getElementById("prevBtn");
  var nextBtn = document.getElementById("nextBtn");

  // Calculate scroll amount based on card width + gap
  var scrollAmount = 340;

  function scrollNext() {
    track.scrollBy({
      left: scrollAmount,
      behavior: "smooth",
    });
  }

  function scrollPrev() {
    track.scrollBy({
      left: -scrollAmount,
      behavior: "smooth",
    });
  }

  // Attach event listeners
  if (nextBtn) {
    nextBtn.addEventListener("click", scrollNext);
  }

  if (prevBtn) {
    prevBtn.addEventListener("click", scrollPrev);
  }
});
