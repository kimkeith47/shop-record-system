
/* =================================
   SHOP RECORD SYSTEM
   Main JavaScript Application
================================= */

const ShopApp = {

  getData() {
    try {
      return JSON.parse(
        localStorage.getItem("shopData")
      ) || {
        products: [],
        sales: [],
        employees: []
      };
    } catch {
      return {
        products: [],
        sales: [],
        employees: []
      };
    }
  },

  saveData(data) {
    localStorage.setItem(
      "shopData",
      JSON.stringify(data)
    );
  },

  addProduct(name, buyPrice, sellPrice, quantity, barcode) {
    const data = this.getData();

    const product = {
      id: Date.now(),
      name,
      buyPrice: Number(buyPrice),
      price: Number(sellPrice),
      quantity: Number(quantity),
      barcode: barcode || "SHOP" + Date.now(),
      createdAt: new Date().toISOString()
    };

    if (data.products.some(p => p.barcode === product.barcode)) {
      throw new Error("Barcode already exists.");
    }

    data.products.push(product);
    this.saveData(data);

    return product;
  },

  recordSale(productId, quantity, amountPaid) {
    const data = this.getData();

    const product = data.products.find(
      p => p.id === Number(productId)
    );

    if (!product) throw new Error("Product not found.");

    quantity = Number(quantity);
    amountPaid = Number(amountPaid);

    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new Error("Invalid quantity.");
    }

    if (product.quantity < quantity) {
      throw new Error("Insufficient stock.");
    }

    const total = product.price * quantity;

    if (amountPaid < total) {
      throw new Error("Insufficient payment.");
    }

    product.quantity -= quantity;

    const sale = {
      id: Date.now(),
      productId: product.id,
      productName: product.name,
      quantity,
      total,
      amountPaid,
      change: amountPaid - total,
      date: new Date().toISOString()
    };

    data.sales.push(sale);
    this.saveData(data);

    this.updateDashboard();

    return sale;
  },

  getStats() {
    const data = this.getData();
    const today = new Date().toDateString();

    const todaySales = data.sales
      .filter(s =>
        new Date(s.date).toDateString() === today
      )
      .reduce((sum, s) => sum + s.total, 0);

    return {
      products: data.products.length,
      sales: todaySales,
      employees: data.employees.length,
      lowStock: data.products.filter(
        p => p.quantity <= 5
      ).length
    };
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
    update("lowstock", stats.lowStock);
  }
};


/* =================================
   SECURITY: DISPLAY PRODUCT TEXT
================================= */

function escapeProductText(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}


/* =================================
   DISPLAY REGISTERED PRODUCTS
================================= */

function renderProducts() {
  const data = ShopApp.getData();
  const list = document.getElementById("productList");

  if (!list) return;

  if (data.products.length === 0) {
    list.textContent = "No products registered yet.";
    return;
  }

  list.innerHTML = data.products.map(product => `
    <div style="
      background:white;
      padding:15px;
      margin-bottom:12px;
      border-radius:10px;
      border:1px solid #ddd;
    ">
      <h3>${escapeProductText(product.name)}</h3>

      <p>Buying price: UGX ${Number(product.buyPrice || 0).toLocaleString()}</p>

      <p>Selling price: UGX ${Number(product.price).toLocaleString()}</p>

      <p>Quantity: ${product.quantity}</p>

      <p>Barcode: ${escapeProductText(product.barcode)}</p>

      <svg id="barcode-${product.id}"></svg>
    </div>
  `).join("");

  data.products.forEach(product => {
    const element = document.getElementById(
      "barcode-" + product.id
    );

    if (element && window.JsBarcode) {
      JsBarcode(element, product.barcode, {
        format: "CODE128",
        width: 2,
        height: 55,
        displayValue: true,
        margin: 10
      });
    }
  });
}


/* =================================
   REGISTER NEW PRODUCTS
================================= */

document.addEventListener("DOMContentLoaded", () => {

  const form = document.getElementById("productForm");

  if (form) {
    form.addEventListener("submit", event => {
      event.preventDefault();

      const name = document.getElementById("productName").value.trim();
      const buyPrice = Number(document.getElementById("buyPrice").value);
      const sellPrice = Number(document.getElementById("sellPrice").value);
      const quantity = Number(document.getElementById("productQuantity").value);
      const barcode = document.getElementById("productBarcode").value.trim();

      if (!name || buyPrice < 0 || sellPrice <= 0 ||
          !Number.isInteger(quantity) || quantity <= 0) {
        alert("Please enter valid product details.");
        return;
      }

      if (sellPrice < buyPrice) {
        alert("Selling price is below buying price.");
        return;
      }

      try {
        ShopApp.addProduct(
          name,
          buyPrice,
          sellPrice,
          quantity,
          barcode
        );

        form.reset();
        renderProducts();
        ShopApp.updateDashboard();

        alert("Product registered successfully!");

      } catch (error) {
        alert(error.message);
      }
    });
  }

  renderProducts();
  ShopApp.updateDashboard();

});

 

