/* =====================================
   SHOP RECORD SYSTEM
   Individual stock barcodes + batch printing
=================================== */

/* APPWRITE CONNECTION */
const appwriteClient = new Appwrite.Client()
  .setEndpoint("https://nyc.cloud.appwrite.io/v1")
  .setProject("6b178d1a0020d62ec972");

const appwriteAccount = new Appwrite.Account(appwriteClient);
const appwriteDatabases = new Appwrite.Databases(appwriteClient);

const APPWRITE_DATABASE_ID = "6b178d92003569469733";

const APPWRITE_COLLECTIONS = {
  employees: "6b179fce0038a173d623",
  products: "6b17a917003855f25e4e",
  sales: "6b17ac9c0027b8806118",
  stock: "6b17b0270006f5278c99",
  settings: "6b17b1bd0038a173d623"
};

/* END APPWRITE CONNECTION */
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
  async manageEmployees() {
    const container = document.getElementById("employeeManagement");

    if (!container) return;

    container.textContent = "Loading employees...";

    try {
      const result = await appwriteDatabases.listDocuments(
        APPWRITE_DATABASE_ID,
        APPWRITE_COLLECTIONS.employees
      );

      const employees = result.documents.filter(
        employee =>
          String(employee.Role).toLowerCase() === "employee"
      );

      container.innerHTML = "<h2>Employee Management</h2>";

      if (employees.length === 0) {
        container.textContent = "No employees registered yet.";
        return;
      }

      employees.forEach(employee => {
        const card = document.createElement("div");
        card.style.padding = "12px";
        card.style.margin = "10px 0";
        card.style.border = "1px solid rgba(151,165,194,.12)";
        card.style.borderRadius = "10px";
        card.style.background = "rgba(12,18,32,.64)";

        const name = document.createElement("p");
        name.textContent = "Name: " + (employee.Name || "Not provided");

        const username = document.createElement("p");
        username.textContent = "Username: " + (employee.Username || "");

        const status = document.createElement("p");
        status.textContent = "Status: " + employee.Status;

        card.append(name, username, status);

        if (String(employee.Status).toLowerCase() === "pending") {
          ["Approved", "Rejected"].forEach(newStatus => {
            const button = document.createElement("button");
            button.textContent = newStatus;
            button.style.marginRight = "10px";

            button.addEventListener("click", async () => {
              button.disabled = true;

              try {
                await appwriteDatabases.updateDocument(
                  APPWRITE_DATABASE_ID,
                  APPWRITE_COLLECTIONS.employees,
                  employee.$id,
                  { Status: newStatus }
                );

                await this.manageEmployees();
              } catch (error) {
                alert("Could not update employee: " + error.message);
                button.disabled = false;
              }
            });

            card.appendChild(button);
          });
        }

        container.appendChild(card);
      });

    } catch (error) {
      container.textContent =
        "Could not load employees: " + error.message;
    }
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
      background:#d6ad55;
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

  button.style.background = pending.length ? "#d6ad55" : "#697386";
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
      <details style="padding:12px;margin-bottom:12px;overflow:hidden;">
        <summary style="font-weight:700;cursor:pointer;">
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

/* =====================================
   SALES PAGE - ONE CUSTOMER, ONE TRANSACTION
===================================== */

let salesCart = [];

function setupSalesPage() {
  const salesWorkspace = document.getElementById("salesWorkspace");

  if (!salesWorkspace || document.getElementById("salesSection")) return;

  salesWorkspace.innerHTML = `
    <div class="sales-layout" id="salesSection">
      <div class="sales-panel">
        <h3>New Sale</h3>
        <p>Scan or enter each item's unique barcode.</p>

        <form id="saleBarcodeForm">
          <label for="saleBarcode">Barcode</label>
          <input
            id="saleBarcode"
            type="text"
            placeholder="Enter or scan barcode"
            autocomplete="off"
            required
          >
          <button type="submit">Add Item to Basket</button>
        </form>

        <h3>Customer's Basket</h3>
        <div id="saleBasket">No items added yet.</div>
      </div>

      <div class="sales-panel">
        <h3 id="saleTotal">Total: UGX 0</h3>

        <label for="saleAmountPaid">Amount Paid (UGX)</label>
        <input
          id="saleAmountPaid"
          type="number"
          min="0"
          placeholder="Enter amount paid"
        >

        <h3 id="saleChange">Change: UGX 0</h3>

        <button id="completeSaleButton" type="button">
          Complete Sale
        </button>

        <p id="saleMessage"></p>

        <h3>Recent Sales</h3>
        <div id="salesHistory">No sales recorded yet.</div>
        <button class="secondary-button" type="button"
          onclick="showWorkspace('salesHistoryPage')">
          View Sales History
        </button>
      </div>
    </div>
  `;

  const barcodeForm = document.getElementById("saleBarcodeForm");

  barcodeForm.addEventListener("submit", event => {
    event.preventDefault();

    const input = document.getElementById("saleBarcode");
    const barcode = input.value.trim();

    addItemToBasket(barcode);

    input.value = "";
    input.focus();
  });

  document.getElementById("saleAmountPaid")
    .addEventListener("input", updateSaleTotals);

  document.getElementById("completeSaleButton")
    .addEventListener("click", completeSale);

  document.getElementById("saleBasket")
    .addEventListener("click", event => {
      const button = event.target.closest("[data-remove]");
      if (!button) return;

      const index = Number(button.dataset.remove);
      salesCart.splice(index, 1);
      renderSalesBasket();
    });

  // Connect the existing Quick Action button.
  document.querySelectorAll("button").forEach(button => {
    if (button.textContent.trim() === "Record a Sale") {
      button.removeAttribute("onclick");
      button.addEventListener("click", () => {
        document.getElementById("salesSection")
          .scrollIntoView({ behavior: "smooth" });
        document.getElementById("saleBarcode").focus();
      });
    }
  });

  renderSalesBasket();
  renderSalesHistory();
}

function addItemToBasket(barcode) {
  const data = ShopApp.getData();

  const item = data.items.find(
    product => product.barcode === barcode
  );

  if (!item) {
    alert("Barcode not found. Check the barcode and try again.");
    return;
  }

  if (item.status !== "in_stock") {
    alert("This item has already been sold.");
    return;
  }

  if (salesCart.some(cartItem => cartItem.id === item.id)) {
    alert("This item is already in the basket.");
    return;
  }

  salesCart.push({
    id: item.id,
    barcode: item.barcode,
    name: item.name,
    size: item.size || item.unit,
    price: Number(item.sellPrice)
  });

  renderSalesBasket();
}

function renderSalesBasket() {
  const basket = document.getElementById("saleBasket");
  if (!basket) return;

  if (!salesCart.length) {
    basket.textContent = "No items added yet.";
    updateSaleTotals();
    return;
  }

  basket.innerHTML = `
    <div style="overflow-x:auto;">
      <table style="width:100%;border-collapse:collapse;">
        <thead>
          <tr>
            <th align="left">Item</th>
            <th align="left">Price</th>
            <th>Remove</th>
          </tr>
        </thead>
        <tbody>
          ${salesCart.map((item, index) => `
            <tr>
              <td style="padding:9px 3px;">
                <strong>${escapeText(item.name)}</strong><br>
                <small>${escapeText(item.size)}</small><br>
                <small>${escapeText(item.barcode)}</small>
              </td>
              <td>UGX ${item.price.toLocaleString()}</td>
              <td>
                <button type="button" data-remove="${index}"
                  style="background:#dc2626;padding:8px;">
                  Remove
                </button>
              </td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;

  updateSaleTotals();
}

function updateSaleTotals() {
  const total = salesCart.reduce(
    (sum, item) => sum + item.price, 0
  );

  const paid = Number(
    document.getElementById("saleAmountPaid")?.value
  ) || 0;

  const totalElement = document.getElementById("saleTotal");
  const changeElement = document.getElementById("saleChange");

  if (totalElement) {
    totalElement.textContent =
      "Total: UGX " + total.toLocaleString();
  }

  if (changeElement) {
    changeElement.textContent =
      "Change: UGX " +
      Math.max(0, paid - total).toLocaleString();
  }
}

function completeSale() {
  if (!salesCart.length) {
    alert("Add items to the basket first.");
    return;
  }

  const data = ShopApp.getData();

  const total = salesCart.reduce(
    (sum, item) => sum + item.price, 0
  );

  const paid = Number(
    document.getElementById("saleAmountPaid").value
  );

  if (!Number.isFinite(paid) || paid < total) {
    alert("The amount paid is not enough.");
    return;
  }

  // Confirm every item is still available.
  for (const cartItem of salesCart) {
    const item = data.items.find(
      product => product.id === cartItem.id
    );

    if (!item || item.status !== "in_stock") {
      alert("An item is no longer available. Please check the basket.");
      return;
    }
  }

  const receipt = "SALE-" + Date.now();

  const soldItems = salesCart.map(cartItem => {
    const item = data.items.find(
      product => product.id === cartItem.id
    );

    item.status = "sold";
    item.soldAt = new Date().toISOString();
    item.receipt = receipt;

    return {
      id: item.id,
      barcode: item.barcode,
      name: item.name,
      size: item.size || item.unit,
      price: Number(item.sellPrice)
    };
  });

  const sale = {
    receipt,
    date: new Date().toISOString(),
    items: soldItems,
    total,
    paid,
    change: paid - total
  };

  data.sales.push(sale);
  ShopApp.saveData(data);

  alert(
    "Sale completed successfully!\n" +
    "Receipt: " + receipt + "\n" +
    "Total: UGX " + total.toLocaleString() + "\n" +
    "Change: UGX " + (paid - total).toLocaleString()
  );

  salesCart = [];

  document.getElementById("saleAmountPaid").value = "";
  document.getElementById("saleMessage").textContent =
    "Sale completed. Ready for the next customer.";

  renderSalesBasket();
  renderSalesHistory();
  renderProducts();
  ShopApp.updateDashboard();
}

function renderSalesHistory() {
  const history = document.getElementById("salesHistory");
  const historyPage = document.getElementById("salesHistoryPageList");

  const data = ShopApp.getData();
  const sales = [...data.sales].reverse().slice(0, 10);

  if (!sales.length) {
    if (history) history.textContent = "No sales recorded yet.";
    if (historyPage) {
      historyPage.className = "workspace-empty";
      historyPage.textContent = "No recorded transactions yet.";
    }
    return;
  }

  const markup = sales.map(sale => `
    <div style="padding:12px;border:1px solid rgba(151,165,194,.12);border-radius:10px;margin-bottom:10px;background:rgba(12,18,32,.64);">
      <strong>${escapeText(sale.receipt)}</strong>
      <p>${new Date(sale.date).toLocaleString()}</p>
      <p>Items: ${sale.items.length}</p>
      <p>Total: UGX ${Number(sale.total).toLocaleString()}</p>
      <p>Paid: UGX ${Number(sale.paid).toLocaleString()}</p>
      <p>Change: UGX ${Number(sale.change).toLocaleString()}</p>
    </div>
  `).join("");

  if (history) history.innerHTML = markup;
  if (historyPage) {
    historyPage.className = "";
    historyPage.innerHTML = markup;
  }
}

// Start the Sales page after the existing page setup.
document.addEventListener("DOMContentLoaded", setupSalesPage);





// APPWRITE LOGIN AND SIGN-UP HANDLING
document.addEventListener("DOMContentLoaded", () => {

  const loginBox = document.getElementById("loginBox");
  const signupBox = document.getElementById("signupBox");
  const authSection = document.getElementById("authSection");
  const appDashboard = document.getElementById("appDashboard");
  const authMessage = document.getElementById("authMessage");

  const showMessage = (message) => {
    authMessage.textContent = message;
  };
// LOG OUT
window.logoutUser = async function () {
  try {
    await appwriteAccount.deleteSession("current");
  } catch (error) {
    console.error("Logout error:", error);
  }

  document.getElementById("appDashboard").hidden = true;
  document.getElementById("authSection").hidden = false;
  document.getElementById("loginBox").hidden = false;
  document.getElementById("signupBox").hidden = true;

  showMessage("You have been logged out.");
};
// SEND PASSWORD RECOVERY EMAIL
document.getElementById("forgotPasswordForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  const email = document.getElementById("recoveryEmail").value.trim();
  const button = event.submitter;

  if (button) button.disabled = true;
  showMessage("Sending recovery email...");

  try {
    const recoveryURL =
      window.location.origin + window.location.pathname;

    await appwriteAccount.createRecovery(email, recoveryURL);

    showMessage("Recovery link sent. Please check your email.");
    document.getElementById("forgotPasswordForm").reset();

  } catch (error) {
    console.error("Password recovery error:", error);
    showMessage("We couldn't send the recovery email. Check the email address and try again.");

  } finally {
    if (button) button.disabled = false;
  }
});
// HANDLE PASSWORD RESET LINK
const recoveryParams = new URLSearchParams(window.location.search);
const recoveryUserId = recoveryParams.get("userId");
const recoverySecret = recoveryParams.get("secret");

if (recoveryUserId && recoverySecret) {
  document.getElementById("loginBox").hidden = true;
  document.getElementById("signupBox").hidden = true;
  document.getElementById("forgotPasswordBox").hidden = true;
  document.getElementById("resetPasswordBox").hidden = false;
}

// UPDATE PASSWORD
document.getElementById("resetPasswordForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  const password = document.getElementById("newPassword").value;
  const confirmPassword = document.getElementById("confirmNewPassword").value;
  const button = event.submitter;

  if (password.length < 8) {
    showMessage("Password must contain at least 8 characters.");
    return;
  }

  if (password !== confirmPassword) {
    showMessage("Your passwords do not match.");
    return;
  }

  if (!recoveryUserId || !recoverySecret) {
    showMessage("Invalid or expired recovery link. Request a new one.");
    return;
  }

  if (button) button.disabled = true;
  showMessage("Updating your password...");

  try {
    await appwriteAccount.updateRecovery(
  recoveryUserId,
  recoverySecret,
  password
);

 document.getElementById("resetPasswordForm").reset();
    document.getElementById("resetPasswordBox").hidden = true;
    document.getElementById("loginBox").hidden = false;

    showMessage("Password updated successfully. You can now sign in.");

    window.history.replaceState({}, document.title, window.location.pathname);

  } catch (error) {
    console.error("Password update error:", error);
    showMessage("We couldn't update your password. Your recovery link may have expired.");

  } finally {
    if (button) button.disabled = false;
  }
});
// SHOW FORGOT PASSWORD
window.showForgotPassword = function () {
  document.getElementById("loginBox").hidden = true;
  document.getElementById("signupBox").hidden = true;
  document.getElementById("forgotPasswordBox").hidden = false;
  document.getElementById("authMessage").textContent = "";
};

// RETURN TO LOGIN
window.showLogin = function () {
  document.getElementById("forgotPasswordBox").hidden = true;
  document.getElementById("resetPasswordBox").hidden = true;
  document.getElementById("signupBox").hidden = true;
  document.getElementById("loginBox").hidden = false;
  document.getElementById("authMessage").textContent = "";
};

  // SWITCH TO SIGN-UP
  document.getElementById("showSignup").addEventListener("click", () => {
    loginBox.hidden = true;
    signupBox.hidden = false;
    showMessage("");
  });

  // SWITCH TO LOGIN
  document.getElementById("showLogin").addEventListener("click", () => {
    signupBox.hidden = true;
    loginBox.hidden = false;
    showMessage("");
  });

  // LOGIN
  document.getElementById("loginForm").addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = document.getElementById("loginEmail").value.trim();
const password = document.getElementById("loginPassword").value;
const rememberMe = document.getElementById("rememberMe").checked;

// Save or remove remembered username/email
if (rememberMe) {
  localStorage.setItem("rememberedLogin", email);
} else {
  localStorage.removeItem("rememberedLogin");
}
    const button = event.submitter;

    if (!email || !password) {
      showMessage("Please enter your email and password.");
      return;
    }

    if (button) button.disabled = true;
    showMessage("Signing in...");

    try {
      await appwriteAccount.createEmailPasswordSession({
  email: email,
  password: password
});
      const user = await appwriteAccount.get();

      const result = await appwriteDatabases.listDocuments(
        APPWRITE_DATABASE_ID,
        APPWRITE_COLLECTIONS.employees
      );

      const employee = result.documents.find(
        doc => String(doc.UserID).trim() === String(user.$id).trim()
      );

      if (!employee) {
        await appwriteAccount.deleteSession("current");
        throw new Error("Your employee account could not be found. Contact the Admin.");
      }

      if (String(employee.Status).toLowerCase() !== "approved") {
        await appwriteAccount.deleteSession("current");
        throw new Error("Your account is awaiting Admin approval.");
      }

      window.currentEmployee = employee;

      authSection.hidden = true;
      appDashboard.hidden = false;

      showMessage("");

      if (typeof ShopApp !== "undefined") {
        ShopApp.updateDashboard();
      }

      if (employee.Role.toLowerCase() === "admin" &&
          typeof ShopApp.manageEmployees === "function") {
        ShopApp.manageEmployees();
      }

    } catch (error) {
  console.error("Login error:", error);

  if (
    error.message.includes("awaiting Admin approval") ||
    error.message.includes("could not be found")
  ) {
    showMessage(error.message);
  } else if (error.code === 401) {
    showMessage("Incorrect email or password.");
  } else {
    showMessage(error.message || "Unknown login error.");
  }

} finally {
  if (button) button.disabled = false;
}
  });

  // EMPLOYEE SIGN-UP
  document.getElementById("signupForm").addEventListener("submit", async (event) => {
    event.preventDefault();

    const name = document.getElementById("signupName").value.trim();
    const username = document.getElementById("signupUsername").value.trim();
    const email = document.getElementById("signupEmail").value.trim();
    const password = document.getElementById("signupPassword").value;
    const confirmPassword = document.getElementById("confirmPassword").value;
    const button = event.submitter;

    if (!name || !username || !email || !password || !confirmPassword) {
      showMessage("Please complete all fields.");
      return;
    }

    if (password.length < 8) {
      showMessage("Your password must contain at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      showMessage("Your passwords do not match.");
      return;
    }

    if (button) button.disabled = true;
    showMessage("Creating your account...");

    try {
      const newUser = await appwriteAccount.create(
        Appwrite.ID.unique(),
        email,
        password,
        name
      );

      await appwriteDatabases.createDocument(
        APPWRITE_DATABASE_ID,
        APPWRITE_COLLECTIONS.employees,
        Appwrite.ID.unique(),
        {
          UserID: newUser.$id,
          Name: name,
          Username: username,
          Email: email,
          Role: "Employee",
          Status: "Pending"
        }
      );

      document.getElementById("signupForm").reset();

      signupBox.hidden = true;
      loginBox.hidden = false;

      showMessage("Account created successfully. Await Admin approval.");

    } catch (error) {
      console.error("Sign-up error:", error);

      if (error.code === 409) {
        showMessage("This email or username may already be registered.");
      } else {
        showMessage("We couldn't create your account. Please try again.");
      }

    } finally {
      if (button) button.disabled = false;
    }
  });

});

/* =====================================
   SHOW / HIDE PASSWORD
===================================== */

window.togglePassword = function (inputId, button) {
  const input = document.getElementById(inputId);

  if (!input) return;

  const showing = input.type === "password";

  input.type = showing ? "text" : "password";

  button.innerHTML = showing
    ? `<svg viewBox="0 0 24 24" width="22" height="22"
         fill="none" stroke="currentColor" stroke-width="2"
         stroke-linecap="round" stroke-linejoin="round">
         <path d="M3 3l18 18"/>
         <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8"/>
         <path d="M9.9 5.2A11 11 0 0 1 12 5c6.5 0 10 7 10 7a13 13 0 0 1-3.2 3.8"/>
         <path d="M6.2 6.2C3.5 8 2 12 2 12s3.5 7 10 7c1 0 2-.2 2.9-.5"/>
       </svg>`
    : `<svg viewBox="0 0 24 24" width="22" height="22"
         fill="none" stroke="currentColor" stroke-width="2"
         stroke-linecap="round" stroke-linejoin="round">
         <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/>
         <circle cx="12" cy="12" r="3"/>
       </svg>`;

  button.setAttribute(
    "aria-label",
    showing ? "Hide password" : "Show password"
  );
};
/* RESTORE REMEMBERED LOGIN */

document.addEventListener("DOMContentLoaded", () => {
  const savedLogin = localStorage.getItem("rememberedLogin");

  if (savedLogin) {
    document.getElementById("loginEmail").value = savedLogin;
    document.getElementById("rememberMe").checked = true;
  }
});

