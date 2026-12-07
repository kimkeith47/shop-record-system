
 
   
/* =====================================
   SHOP RECORD SYSTEM
   Individual stock barcodes + batch printing
===================================== */

const ShopApp = {
  getData() {
    let data;

    try {
      data = JSON.parse(localStorage.getItem("shopData")) || {};
    } catch {
      data = {};
    }

    data.products = Array.isArray(data.products) ? data.products : [];
    data.sales = Array.isArray(data.sales) ? data.sales : [];
    data.employees = Array.isArray(data.employees) ? data.employees : [];
    data.items = Array.isArray(data.items) ? data.items : [];
    data.pendingPrintIds = Array.isArray(data.pendingPrintIds)
      ? data.pendingPrintIds : [];
    data.nextBarcode = Number(data.nextBarcode) || 1;

    // Migrate old quantity-based stock into individual items once.
    if (!data.itemsMigrated) {
      data.products.forEach(product => {
        const quantity = Math.max(0, Number(product.quantity) || 0);

        for (let i = 0; i < quantity; i++) {
          data.items.push({
            id: this.makeId(),
            barcode: this.generateBarcode(data),
            name: product.name,
            unit: product.unit || "piece",
            size: product.size || "",
            buyPrice: Number(product.buyPrice) || 0,
            sellPrice: Number(product.price) || 0,
            status: "in_stock",
            createdAt: new Date().toISOString()
          });
        }
      });

      data.itemsMigrated = true;
    }

    this.saveData(data);
    return data;
  },

  saveData(data) {
    localStorage.setItem("shopData", JSON.stringify(data));
  },

  makeId() {
    return "ITEM-" + Date.now() + "-" +
      Math.random().toString(36).slice(2, 8);
  },

  generateBarcode(data) {
    let code;

    do {
      code = "SHOP" + String(data.nextBarcode++).padStart(7, "0");
    } while (data.items.some(item => item.barcode === code));

    return code;
  },

  addProduct(name, unit, size, buyPrice, sellPrice, quantity) {
    const data = this.getData();
    const newItems = [];

    for (let i = 0; i < quantity; i++) {
      const item = {
        id: this.makeId(),
        barcode: this.generateBarcode(data),
        name,
        unit,
        size,
        buyPrice: Number(buyPrice),
        sellPrice: Number(sellPrice),
        status: "in_stock",
        createdAt: new Date().toISOString()
      };

      data.items.push(item);
      newItems.push(item.id);
    }

    // Only this newly added batch is queued for printing.
    data.pendingPrintIds = newItems;

    this.saveData(data);
    return newItems;
  },

  getGroups(items) {
    const groups = {};

    items.forEach(item => {
      const key = [
        item.name, item.unit, item.size,
        item.buyPrice, item.sellPrice
      ].join("|");

      if (!groups[key]) {
        groups[key] = {
          ...item,
          items: []
        };
      }

      groups[key].items.push(item);
    });

    return Object.values(groups);
  },

  updateDashboard() {
    const data = this.getData();
    const groups = this.getGroups(data.items);
    const today = new Date().toDateString();

    const todaySales = data.sales
      .filter(s => new Date(s.date).toDateString() === today)
      .reduce((sum, s) => sum + Number(s.total || 0), 0);

    const lowStock = groups.filter(group =>
      group.items.filter(item => item.status === "in_stock").length <= 5
    ).length;

    const update = (id, value) => {
      const el = document.getElementById(id);
      if (el) el.textContent = value;
    };

    update("products", groups.length);
    update("sales", "UGX " + todaySales.toLocaleString());
    update("employees", data.employees.length);
    update("lowstock", lowStock);
  }
};


/* =====================================
   SAFE TEXT DISPLAY
===================================== */

function escapeText(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}


/* =====================================
   PRINT NEWLY ADDED STOCK
===================================== */

function setupPrintButton() {
  const list = document.getElementById("productList");
  if (!list) return;

  let button = document.getElementById("printNewStockButton");

  if (!button) {
    button = document.createElement("button");
    button.id = "printNewStockButton";
    button.type = "button";
    button.textContent = "Print Newly Added Stock";

    button.style.cssText = `
      width:100%;
      padding:14px;
      margin:0 0 16px;
      border:0;
      border-radius:9px;
      background:#1769e0;
      color:white;
      font-size:15px;
      font-weight:bold;
      cursor:pointer;
    `;

    list.parentNode.insertBefore(button, list);
    button.addEventListener("click", printNewStock);
  }

  const data = ShopApp.getData();
  const pending = data.items.filter(item =>
    data.pendingPrintIds.includes(item.id)
  );

  button.disabled = pending.length === 0;
  button.textContent = pending.length
    ? `Print Newly Added Stock (${pending.length} barcodes)`
    : "No New Stock to Print";

  button.style.background = pending.length ? "#1769e0" : "#9ca3af";
  button.style.cursor = pending.length ? "pointer" : "not-allowed";
}

function printNewStock() {
  const data = ShopApp.getData();

  const items = data.items.filter(item =>
    data.pendingPrintIds.includes(item.id)
  );

  if (!items.length) return;

  const labels = items.map(item => `
    <div class="label">
      <strong>${escapeText(item.name)}</strong>
      <div>${escapeText(item.size || item.unit)}</div>
      <svg class="barcode" data-code="${escapeText(item.barcode)}"></svg>
      <small>${escapeText(item.barcode)}</small>
    </div>
  `).join("");

  const printWindow = window.open("", "_blank");

  if (!printWindow) {
    alert("Please allow pop-ups so the barcodes can be printed.");
    return;
  }

  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>New Stock Barcodes</title>
      <style>
        body {
          font-family: Arial, sans-serif;
          margin: 10px;
        }
        .label {
          display:inline-block;
          width:220px;
          padding:12px;
          margin:8px;
          border:1px solid #ddd;
          text-align:center;
          page-break-inside:avoid;
          box-sizing:border-box;
        }
        .label strong, .label small {
          display:block;
          margin:5px 0;
        }
        svg {
          max-width:100%;
          height:auto;
        }
        @media print {
          .label { break-inside:avoid; }
        }
      </style>
    </head>
    <body>
      ${labels}
      <script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.6/dist/JsBarcode.all.min.js"><\/script>
      <script>
        window.onload = function() {
          document.querySelectorAll(".barcode").forEach(svg => {
            JsBarcode(svg, svg.dataset.code, {
              format:"CODE128",
              width:1.5,
              height:45,
              displayValue:false,
              margin:5
            });
          });

          setTimeout(() => {
            window.print();
          }, 500);
        };

        window.onafterprint = function() {
          window.close();
        };
      <\/script>
    </body>
    </html>
  `);

  printWindow.document.close();

  // Mark this batch as printed after opening the print job.
  data.pendingPrintIds = [];
  ShopApp.saveData(data);
  setupPrintButton();
}


/* =====================================
   DISPLAY REGISTERED PRODUCTS
===================================== */

function renderProducts() {
  const data = ShopApp.getData();
  const list = document.getElementById("productList");

  if (!list) return;

  const groups = ShopApp.getGroups(data.items);

  if (!groups.length) {
    list.textContent = "No products registered yet.";
    setupPrintButton();
    return;
  }

  list.innerHTML = groups.map((group, index) => {
    const available = group.items.filter(
      item => item.status === "in_stock"
    ).length;

    return `
      <details style="
        background:white;
        padding:12px;
        margin-bottom:12px;
        border:1px solid #ddd;
        border-radius:10px;
        overflow:hidden;
      ">
        <summary style="font-weight:bold;cursor:pointer;">
          ${escapeText(group.name)}
          ${escapeText(group.size || group.unit)}
          — ${available} in stock
        </summary>

        <p>Buying price: UGX ${group.buyPrice.toLocaleString()}</p>
        <p>Selling price: UGX ${group.sellPrice.toLocaleString()}</p>

        ${group.items.map((item, itemIndex) => `
          <div style="
            padding:10px;
            margin-top:10px;
            border:1px solid #eee;
            border-radius:8px;
            overflow:hidden;
          ">
            <strong>Item ${itemIndex + 1}</strong>
            <p>Barcode: ${escapeText(item.barcode)}</p>
            <p>Status: ${item.status === "in_stock" ? "In stock" : "Sold"}</p>
            <svg id="barcode-${escapeText(item.id)}"
              style="display:block;width:100%;max-width:100%;height:auto;">
            </svg>
          </div>
        `).join("")}
      </details>
    `;
  }).join("");

  data.items.forEach(item => {
    const element = document.getElementById("barcode-" + item.id);

    if (element && window.JsBarcode) {
      JsBarcode(element, item.barcode, {
        format:"CODE128",
        width:1.5,
        height:40,
        displayValue:true,
        fontSize:10,
        margin:5
      });
    }
  });

  setupPrintButton();
}


/* =====================================
   REGISTER NEW STOCK
===================================== */

document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("productForm");

  if (form) {
    form.addEventListener("submit", event => {
      event.preventDefault();

      const name = document.getElementById("productName").value.trim();
      const unit = document.getElementById("productUnit")?.value || "piece";
      const size = document.getElementById("productSize")?.value.trim() || "";
      const buyPrice = Number(document.getElementById("buyPrice").value);
      const sellPrice = Number(document.getElementById("sellPrice").value);
      const quantity = Number(document.getElementById("productQuantity").value);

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

      if (sellPrice < buyPrice) {
        alert("Selling price is below buying price.");
        return;
      }

      try {
        ShopApp.addProduct(
          name, unit, size, buyPrice, sellPrice, quantity
        );

        form.reset();
        renderProducts();
        ShopApp.updateDashboard();

        alert(quantity + " individual items added. Their barcodes are ready to print.");

      } catch (error) {
        alert("Could not add stock: " + error.message);
      }
    });
  }

  renderProducts();
  ShopApp.updateDashboard();
});
