/* SHOP RECORD SYSTEM
   Main application engine
*/

const ShopApp = {

  // Load saved shop data
  getData() {
    return JSON.parse(
      localStorage.getItem("shopData") ||
      '{"products":[],"sales":[],"employees":[]}'
    );
  },

  // Save shop data
  saveData(data) {
    localStorage.setItem(
      "shopData",
      JSON.stringify(data)
    );
  },

  // Add a new product
  addProduct(name, price, quantity, barcode) {
    const data = this.getData();

    const product = {
      id: Date.now(),
      name: name,
      price: Number(price),
      quantity: Number(quantity),
      barcode: barcode,
      createdAt: new Date().toISOString()
    };

    data.products.push(product);
    this.saveData(data);

    return product;
  },

  // Record a sale
  recordSale(productId, quantity, amountPaid) {
    const data = this.getData();

    const product = data.products.find(
      p => p.id === Number(productId)
    );

    if (!product) {
      throw new Error("Product not found");
    }

    quantity = Number(quantity);
    amountPaid = Number(amountPaid);

    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new Error("Invalid quantity");
    }

    if (product.quantity < quantity) {
      throw new Error("Insufficient stock");
    }

    const total = product.price * quantity;

    if (amountPaid < total) {
      throw new Error("Insufficient payment");
    }

    product.quantity -= quantity;

    const sale = {
      id: Date.now(),
      productId: product.id,
      productName: product.name,
      quantity: quantity,
      total: total,
      amountPaid: amountPaid,
      change: amountPaid - total,
      date: new Date().toISOString()
    };

    data.sales.push(sale);
    this.saveData(data);

    return sale;
  },

  // Dashboard statistics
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

  // Update dashboard
  updateDashboard() {
    const stats = this.getStats();

    document.getElementById("products").textContent =
      stats.products;

    document.getElementById("sales").textContent =
      "UGX " + stats.sales.toLocaleString();

    document.getElementById("employees").textContent =
      stats.employees;

    document.getElementById("lowstock").textContent =
      stats.lowStock;
  }
};

// Start application
document.addEventListener("DOMContentLoaded", () => {
  ShopApp.updateDashboard();
});

// PRODUCT REGISTRATION

document.addEventListener("DOMContentLoaded", () => {

  const form = document.getElementById("productForm");

  if (!form) return;

  form.addEventListener("submit", function(event) {
    event.preventDefault();

    const name = document.getElementById("productName").value.trim();
    const buyPrice = Number(document.getElementById("buyPrice").value);
    const sellPrice = Number(document.getElementById("sellPrice").value);
    const quantity = Number(document.getElementById("productQuantity").value);
    const barcodeInput = document.getElementById("productBarcode").value.trim();

    if (!name || buyPrice < 0 || sellPrice <= 0 ||
        !Number.isInteger(quantity) || quantity <= 0) {
      alert("Please enter valid product details.");
      return;
    }

    if (sellPrice < buyPrice) {
      alert("Selling price is below buying price. Please check.");
      return;
    }

    const data = ShopApp.getData();

    const barcode = barcodeInput || "SHOP" + Date.now();

    if (data.products.some(p => p.barcode === barcode)) {
      alert("This barcode already exists.");
      return;
    }

    const product = {
      id: Date.now(),
      name,
      buyPrice,
      price: sellPrice,
      quantity,
      barcode,
      createdAt: new Date().toISOString()
    };

    data.products.push(product);
    ShopApp.saveData(data);

    form.reset();

    renderProducts();
    ShopApp.updateDashboard();

    alert("Product registered successfully!");
  });

  renderProducts();
});

function renderProducts() {
  const data = ShopApp.getData();
  const list = document.getElementById("productList");

  if (!list) return;

  if (data.products.length === 0) {
    list.textContent = "No products registered yet.";
    return;
  }

  list.innerHTML = data.products.map(product => `
    <div style="padding:12px;border-bottom:1px solid #ddd">
      <strong>${escapeProductText(product.name)}</strong>
      <p>Selling price: UGX ${product.price.toLocaleString()}</p>
      <p>Quantity: ${product.quantity}</p>
      <p>Barcode: ${escapeProductText(product.barcode)}</p>
    </div>
  `).join("");
}

function escapeProductText(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}


