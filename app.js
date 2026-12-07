
/* =========================================
   SHOP RECORD SYSTEM
   Individual item inventory and barcodes
========================================= */

const ShopApp = {

  // Read saved shop data and migrate older records
  getData() {
    let data;

    try {
      data = JSON.parse(localStorage.getItem("shopData")) || {};
    } catch (error) {
      data = {};
    }

    if (!Array.isArray(data.sales)) data.sales = [];
    if (!Array.isArray(data.employees)) data.employees = [];

    // Convert older quantity-based products into individual items
    if (!Array.isArray(data.items)) {
      data.items = [];
      data.nextBarcode = 1;

      const oldProducts = Array.isArray(data.products)
        ? data.products
        : [];

      oldProducts.forEach(product => {
        const quantity = Math.max(
          0,
          Math.floor(Number(product.quantity) || 0)
        );

        for (let i = 0; i < quantity; i++) {
          const code = this.generateCode(data);

          data.items.push({
            id: code,
            barcode: code,
            name: product.name || "Unnamed product",
            unit: product.unit || "piece",
            size: product.size || "",
            buyPrice: Number(product.buyPrice) || 0,
            sellPrice: Number(
              product.sellPrice || product.price
            ) || 0,
            status: "in_stock",
            createdAt: new Date().toISOString()
          });
        }
      });

      delete data.products;
      this.saveData(data);
    }

    // Repair missing or repeated barcodes in existing item records
    const usedCodes = new Set();
    let highestNumber = 0;

    data.items.forEach(item => {
      if (!item || typeof item !== "object") return;

      const existingCode = String(item.barcode || "");
      const match = existingCode.match(/(\d+)$/);

      if (match) {
        highestNumber = Math.max(
          highestNumber,
          Number(match[1])
        );
      }
    });

    data.nextBarcode = Math.max(
      Number(data.nextBarcode) || 1,
      highestNumber + 1
    );

    data.items.forEach(item => {
      if (!item || typeof item !== "object") return;

      let code = String(item.barcode || item.id || "");

      if (!code || usedCodes.has(code)) {
        code = this.generateCode(data);
      }

      item.id = code;
      item.barcode = code;
      item.name = item.name || "Unnamed product";
      item.unit = item.unit || "piece";
      item.size = item.size || "";
      item.buyPrice = Number(item.buyPrice) || 0;
      item.sellPrice = Number(
        item.sellPrice || item.price
      ) || 0;
      item.status = item.status || "in_stock";

      usedCodes.add(code);
    });

    this.saveData(data);
    return data;
  },

  // Create a new barcode that has never been used
  generateCode(data) {
    let code;

    do {
      code = "ITEM-" +
        String(data.nextBarcode++).padStart(6, "0");
    } while (
      data.items.some(item => item.barcode === code)
    );

    return code;
  },

  saveData(data) {
    localStorage.setItem("shopData", JSON.stringify(data));
  },

  // Register a product as separate physical items
  addProduct(name, unit, size, buyPrice, sellPrice, quantity) {
    const data = this.getData();

    for (let i = 0; i < quantity; i++) {
      const code = this.generateCode(data);

      data.items.push({
        id: code,
        barcode: code,
        name: name,
        unit: unit,
        size: size,
        buyPrice: buyPrice,
        sellPrice: sellPrice,
        status: "in_stock",
        createdAt: new Date().toISOString()
      });
    }

    this.saveData(data);
  },

  // Sell one individual item using its barcode
  recordSale(barcode, amountPaid) {
    const data = this.getData();

    const item = data.items.find(
      product => product.barcode === barcode
    );

    if (!item) {
      throw new Error("Barcode not found.");
    }

    if (item.status !== "in_stock") {
      throw new Error("This item has already been sold.");
    }

    amountPaid = Number(amountPaid);
    const total = item.sellPrice;

    if (!Number.isFinite(amountPaid) || amountPaid < total) {
      throw new Error("Payment is not enough.");
    }

    item.status = "sold";
    item.soldAt = new Date().toISOString();

    const sale = {
      id: Date.now(),
      barcode: item.barcode,
      productName: item.name,
      unit: item.unit,
      size: item.size,
      quantity: 1,
      total: total,
      amountPaid: amountPaid,
      change: amountPaid - total,
      date: new Date().toISOString()
    };

    data.sales.push(sale);
    this.saveData(data);
    this.updateDashboard();

    return sale;
  },

  // Calculate dashboard figures
  getStats() {
    const data = this.getData();
    const today = new Date().toDateString();

    const availableItems = data.items.filter(
      item => item.status === "in_stock"
    );

    const groups = this.groupItems(data.items);

    const todaySales = data.sales
      .filter(sale =>
        new Date(sale.date).toDateString() === today
      )
      .reduce(
        (sum, sale) => sum + Number(sale.total || 0),
        0
      );

    const lowStock = Object.values(groups).filter(group =>
      group.items.filter(item =>
        item.status === "in_stock"
      ).length <= 5
    ).length;

    return {
      products: Object.keys(groups).length,
      sales: todaySales,
      employees: data.employees.length,
      lowstock: lowStock,
      items: availableItems.length
    };
  },

  // Group identical product types into one card
  groupItems(items) {
    const groups = {};

    items.forEach(item => {
      const key = JSON.stringify([
        item.name,
        item.unit,
        item.size,
        item.buyPrice,
        item.sellPrice
      ]);

      if (!groups[key]) {
        groups[key] = {
          name: item.name,
          unit: item.unit,
          size: item.size,
          buyPrice: item.buyPrice,
          sellPrice: item.sellPrice,
          items: []
        };
      }

      groups[key].items.push(item);
    });

    return groups;
  },

  updateDashboard() {
    const stats = this.getStats();

    const update = (id, value) => {
      const element = document.getElementById(id);
      if (element) element.textContent = value;
    };

    update("products", stats.products);
    update("sales", "UGX " + stats.sales.toLocaleString());
    update("employees", stats.employees);
    update("lowstock", stats.lowstock);
  }
};


/* =========================================
   SAFE TEXT DISPLAY
========================================= */

function escapeProductText(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}


/* =========================================
   DISPLAY PRODUCTS AND INDIVIDUAL BARCODES
========================================= */

function renderProducts() {
  const data = ShopApp.getData();
  const list = document.getElementById("productList");

  if (!list) return;

  if (data.items.length === 0) {
    list.textContent = "No products registered yet.";
    return;
  }

  const groups = ShopApp.groupItems(data.items);

  list.innerHTML = Object.values(groups).map((group, index) => {
    const available = group.items.filter(
      item => item.status === "in_stock"
    ).length;

    return `
      <details style="
        background:white;
        padding:12px;
        margin-bottom:12px;
        border:1px solid #ddd;
        border-radius:12px;
        overflow:hidden;
      ">

        <summary style="cursor:pointer;font-weight:bold;">
          ${escapeProductText(group.name)}
          ${escapeProductText(group.size)}
          (${escapeProductText(group.unit)})
          — ${available} in stock
        </summary>

        <p>Buying price: UGX ${group.buyPrice.toLocaleString()}</p>
        <p>Selling price: UGX ${group.sellPrice.toLocaleString()}</p>
        <p>Total individual items: ${group.items.length}</p>

        ${group.items.map(item => `
          <div style="
            border-top:1px solid #e5e7eb;
            padding:12px 0;
            width:100%;
            overflow:hidden;
          ">

            <strong>${escapeProductText(item.id)}</strong>

            <p style="margin:5px 0;">
              Status:
              <span style="
                color:${item.status === "in_stock" ? "green" : "red"};
                font-weight:bold;
              ">
                ${escapeProductText(item.status)}
              </span>
            </p>

            <div style="width:100%;overflow:hidden;">
              <svg
                id="barcode-${escapeProductText(item.id)}"
                style="display:block;max-width:100%;height:auto;"
              ></svg>
            </div>

            <button
              type="button"
              onclick="printBarcode('${escapeProductText(item.id)}')"
              style="
                width:100%;
                padding:10px;
                margin-top:8px;
                border:0;
                border-radius:7px;
                background:#1769e0;
                color:white;
                font-weight:bold;
              "
            >
              Print This Barcode
            </button>

          </div>
        `).join("")}

      </details>
    `;
  }).join("");

  // Draw every barcode separately
  data.items.forEach(item => {
    const element = document.getElementById(
      "barcode-" + item.id
    );

    if (element && window.JsBarcode) {
      JsBarcode(element, item.barcode, {
        format: "CODE128",
        width: 1.5,
        height: 35,
        displayValue: true,
        fontSize: 10,
        margin: 3
      });
    }
  });
}


/* =========================================
   PRINT ONE INDIVIDUAL BARCODE
========================================= */

function printBarcode(itemId) {
  const data = ShopApp.getData();

  const item = data.items.find(
    product => product.id === itemId
  );

  if (!item) {
    alert("Item not found.");
    return;
  }

  const barcodeElement = document.getElementById(
    "barcode-" + itemId
  );

  if (!barcodeElement) {
    alert("Barcode not available.");
    return;
  }

  const printWindow = window.open("", "_blank");

  if (!printWindow) {
    alert("Please allow pop-ups to print.");
    return;
  }

  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Item Barcode</title>
      <style>
        body {
          font-family: Arial, sans-serif;
          text-align: center;
          padding: 20px;
        }
        svg {
          max-width: 100%;
          height: auto;
        }
      </style>
    </head>
    <body>
      <h3>${escapeProductText(item.name)}</h3>
      <p>${escapeProductText(item.size)} ${escapeProductText(item.unit)}</p>
      <p>${escapeProductText(item.id)}</p>
      ${barcodeElement.outerHTML}
      <script>
        window.onload = function() {
          window.print();
        };
      <\/script>
    </body>
    </html>
  `);

  printWindow.document.close();
}


/* =========================================
   REGISTER PRODUCTS
========================================= */

document.addEventListener("DOMContentLoaded", () => {

  const form = document.getElementById("productForm");

  if (form) {
    form.addEventListener("submit", event => {
      event.preventDefault();

      const name = document.getElementById("productName").value.trim();

      const unit = document.getElementById("productUnit")
        ? document.getElementById("productUnit").value
        : "piece";

      const size = document.getElementById("productSize")
        ? document.getElementById("productSize").value.trim()
        : "";

      const buyPrice = Number(
        document.getElementById("buyPrice").value
      );

      const sellPrice = Number(
        document.getElementById("sellPrice").value
      );

      const quantity = Number(
        document.getElementById("productQuantity").value
      );

      if (
        !name ||
        !Number.isFinite(buyPrice) ||
        buyPrice < 0 ||
        !Number.isFinite(sellPrice) ||
        sellPrice <= 0 ||
        !Number.isInteger(quantity) ||
        quantity <= 0
      ) {
        alert("Please enter valid product details.");
        return;
      }

      try {
        ShopApp.addProduct(
          name,
          unit,
          size,
          buyPrice,
          sellPrice,
          quantity
        );

        form.reset();

        renderProducts();
        ShopApp.updateDashboard();

        alert(
          quantity +
          " individual items registered. Each has its own barcode!"
        );

      } catch (error) {
        alert("Could not register product: " + error.message);
      }
    });
  }

  renderProducts();
  ShopApp.updateDashboard();

});
