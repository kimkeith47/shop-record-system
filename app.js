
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

