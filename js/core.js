(function () {
  const STORAGE_KEY = "popote-pilot-v1";
  const DAY = 24 * 60 * 60 * 1000;

  const today = () => new Date();
  const iso = (offset = 0) => new Date(today().getTime() + offset * DAY).toISOString().slice(0, 10);
  const businessIso = (businessOffset = 1) => {
    const date = today();
    let count = 0;
    while (count < businessOffset) {
      date.setDate(date.getDate() + 1);
      const day = date.getDay();
      if (day !== 0 && day !== 6) count += 1;
    }
    return date.toISOString().slice(0, 10);
  };
  const uid = (prefix) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const byId = (collection, id) => collection.find((item) => item.id === id);

  function createInitialData() {
    return {
      company: { name: "", address: "", city: "" },
      meta: {
        activeView: "dashboard",
        sales: Array(7).fill(0),
        salesPreviousWeek: Array(7).fill(0),
        salesPreviousYear: Array(7).fill(0)
      },
      suppliers: [],
      products: [],
      recipes: [],
      stocks: [],
      employees: [],
      shifts: [],
      cashRegister: [],
      cellarProducts: [],
      cellarSales: [],
      weatherForecast: [],
      movements: [],
      orders: [],
      hygiene: {
        temperatures: [],
        dlcItems: [],
        traces: [],
        receptions: [],
        cleaning: []
      }
    };
  }
  const App = {
    state: null,
    STORAGE_KEY,
    uid,
    iso,
    byId,
    money(value) {
      return new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(value || 0);
    },
    number(value, digits = 1) {
      return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: digits }).format(value || 0);
    },
    percent(value) {
      return `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format((value || 0) * 100)} %`;
    },
    date(value) {
      if (!value) return "-";
      const raw = String(value).slice(0, 10);
      const parts = raw.split("-");
      if (parts.length === 3 && parts[0].length === 4) return `${parts[2]}-${parts[1]}-${parts[0]}`;
      return String(value);
    },
    toIsoDate(value) {
      if (!value) return "";
      const raw = String(value).trim();
      if (/^\d{2}-\d{2}-\d{4}$/.test(raw)) {
        const [day, month, year] = raw.split("-");
        return `${year}-${month}-${day}`;
      }
      return raw.slice(0, 10);
    },
    supplierName(id) {
      return byId(this.state.suppliers, id)?.name || "Inconnu";
    },
    product(id) {
      return byId(this.state.products, id);
    },
    variation(product) {
      if (!product?.previousPrice) return 0;
      return (product.price - product.previousPrice) / product.previousPrice;
    },
    variationStatus(product) {
      const variation = this.variation(product);
      if (variation > 0.025) return "hausse";
      if (variation < -0.025) return "baisse";
      return "stable";
    },
    recipeMetrics(recipe) {
      const total = recipe.ingredients.reduce((sum, line) => {
        const product = this.product(line.productId);
        const lossFactor = 1 + ((Number(line.loss) || 0) / 100);
        const costQuantity = line.portionQty ? Number(line.quantity || 0) : Number(line.quantity || 0) * lossFactor;
        return sum + (product ? costQuantity * product.price : 0);
      }, 0);
      const costPerPortion = total / Math.max(Number(recipe.portions) || 1, 1);
      const margin = Number(recipe.salePrice || 0) - costPerPortion;
      const foodCost = recipe.salePrice ? costPerPortion / Number(recipe.salePrice) : 0;
      const marginRate = recipe.salePrice ? margin / Number(recipe.salePrice) : 0;
      const targetFoodCost = 0.3;
      const margedPrice = targetFoodCost ? costPerPortion / targetFoodCost : 0;
      const coefficient = costPerPortion ? Number(recipe.salePrice || 0) / costPerPortion : 0;
      const allergens = [...new Set(recipe.ingredients.flatMap((line) => this.product(line.productId)?.allergens || []))];
      return { total, costPerPortion, margin, marginRate, foodCost, margedPrice, coefficient, targetFoodCost, allergens };
    },
    saleTotal(line) {
      return Number(line.quantity || 0) * Number(line.unitPrice || 0);
    },
    cashLines(period = "today") {
      const start = period === "week" ? -6 : 0;
      const allowed = new Set(Array.from({ length: Math.abs(start) + 1 }, (_, index) => iso(start + index)));
      return (this.state.cashRegister || []).filter((line) => allowed.has(line.date));
    },
    cellarLines(period = "today") {
      const start = period === "week" ? -6 : 0;
      const allowed = new Set(Array.from({ length: Math.abs(start) + 1 }, (_, index) => iso(start + index)));
      return (this.state.cellarSales || []).filter((line) => allowed.has(line.date));
    },
    cashTotal(period = "today") {
      return this.cashLines(period).reduce((sum, line) => sum + this.saleTotal(line), 0);
    },
    dishQuantity(period = "today") {
      return this.cashLines(period).reduce((sum, line) => sum + Number(line.quantity || 0), 0);
    },
    cellarProduct(id) {
      return byId(this.state.cellarProducts || [], id);
    },
    cellarSaleTotal(line) {
      const product = this.cellarProduct(line.productId);
      return product ? Number(line.quantity || 0) * product.salePrice : 0;
    },
    cellarTurnover() {
      return (this.state.cellarSales || []).reduce((sum, line) => sum + this.cellarSaleTotal(line), 0);
    },
    cellarTurnoverFor(period = "today") {
      return this.cellarLines(period).reduce((sum, line) => sum + this.cellarSaleTotal(line), 0);
    },
    productPriceHistory(product) {
      const seed = product.id.split("").reduce((sum, char) => sum + char.charCodeAt(0), 0);
      return Array.from({ length: 12 }, (_, index) => {
        const drift = Math.sin((seed + index) / 2.4) * 0.08;
        const seasonal = Math.cos(index / 2.1) * 0.045;
        return {
          label: this.date(`2026-${String(index + 1).padStart(2, "0")}-01`),
          value: Math.max(0.01, product.price * (1 + drift + seasonal - 0.05 + index * 0.006))
        };
      });
    },
    stockYearHistory(productId) {
      const line = this.stockLine(productId);
      const product = this.product(productId);
      const seed = productId.split("").reduce((sum, char) => sum + char.charCodeAt(0), 0);
      const base = Number(line?.quantity || 5) + Number(line?.minQty || 2);
      return Array.from({ length: 12 }, (_, index) => ({
        label: this.date(`2026-${String(index + 1).padStart(2, "0")}-01`),
        value: Math.max(0, base + Math.sin((index + seed) / 1.8) * base * 0.55 + (product?.family === "Legumes" ? Math.cos(index / 2) * 4 : 0))
      }));
    },
    closeDlcStocks() {
      return this.state.stocks.filter((line) => line.dlc && this.dlcStatus(line.dlc) !== "OK");
    },
    dailyRecipeSuggestions() {
      const closeIds = new Set(this.closeDlcStocks().map((line) => line.productId));
      return this.state.recipes
        .map((recipe) => ({
          recipe,
          matches: recipe.ingredients.filter((line) => closeIds.has(line.productId)).map((line) => this.product(line.productId)?.name).filter(Boolean),
          metrics: this.recipeMetrics(recipe)
        }))
        .filter((item) => item.matches.length)
        .sort((a, b) => b.matches.length - a.matches.length || a.metrics.foodCost - b.metrics.foodCost);
    },
    stockLine(productId) {
      return this.state.stocks.find((line) => line.productId === productId);
    },
    stockStatus(line) {
      if (!line) return "rupture";
      if (Number(line.quantity) <= 0) return "rupture";
      if (line.dlc) {
        const diff = Math.ceil((new Date(line.dlc) - today()) / DAY);
        if (diff <= 2) return "DLC proche";
      }
      if (Number(line.quantity) <= Number(line.minQty)) return "bas";
      return "OK";
    },
    stockValue(line) {
      const product = this.product(line.productId);
      return product ? Number(line.quantity) * product.price : 0;
    },
    orderTotal(order) {
      return order.lines.reduce((sum, line) => sum + ((this.product(line.productId)?.price || 0) * Number(line.quantity || 0)), 0);
    },
    employeeName(id) {
      const employee = byId(this.state.employees || [], id);
      return employee ? `${employee.firstName} ${employee.lastName}` : "Non assigne";
    },
    temperatureStatus(item) {
      const value = Number(item.value);
      return value >= Number(item.min) && value <= Number(item.max) ? "conforme" : "hors plage";
    },
    dlcStatus(date) {
      const diff = Math.ceil((new Date(date) - today()) / DAY);
      if (diff < 0) return "expire";
      if (diff <= 2) return "bientot";
      return "OK";
    },
    cleaningStatus(task) {
      if (task.done) return "OK";
      return new Date(task.nextDue) < new Date(iso(0)) ? "retard" : "a faire";
    },
    applyStockMovement(productId, type, quantity, reason = "Ajustement") {
      let line = this.stockLine(productId);
      if (!line) {
        line = { id: uid("stock"), productId, quantity: 0, minQty: 1, lastMovement: iso(0), dlc: "" };
        this.state.stocks.push(line);
      }
      const qty = Math.abs(Number(quantity) || 0);
      line.quantity = type === "sortie" || type === "perte" ? Math.max(0, Number(line.quantity) - qty) : Number(line.quantity) + qty;
      line.lastMovement = iso(0);
      this.state.movements.unshift({ id: uid("mov"), productId, type, quantity: qty, reason, date: iso(0) });
      this.save();
    },
    receiveOrder(orderId) {
      const order = byId(this.state.orders, orderId);
      if (!order) return;
      order.lines.forEach((line) => this.applyStockMovement(line.productId, "entree", line.quantity, "Reception commande"));
      order.status = "recue";
      this.save();
    },
    save() {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    },
    load() {
      const raw = localStorage.getItem(STORAGE_KEY);
      const initial = createInitialData();
      this.state = raw ? JSON.parse(raw) : initial;
      this.state.company ||= initial.company;
      this.state.suppliers ||= initial.suppliers;
      this.state.products ||= initial.products;
      this.state.recipes ||= initial.recipes;
      this.state.stocks ||= initial.stocks;
      this.state.employees ||= initial.employees;
      this.state.employees.forEach((employee) => {
        employee.overtimeAllowed ??= false;
      });
      this.state.shifts ||= initial.shifts;
      this.state.cashRegister ||= initial.cashRegister;
      this.state.cellarProducts ||= initial.cellarProducts;
      this.state.cellarSales ||= initial.cellarSales;
      this.state.meta ||= initial.meta;
      this.state.meta.sales ||= initial.meta.sales;
      this.state.meta.salesPreviousWeek ||= initial.meta.salesPreviousWeek;
      this.state.meta.salesPreviousYear ||= initial.meta.salesPreviousYear;
      this.state.weatherForecast ||= initial.weatherForecast;
      this.state.movements ||= initial.movements;
      this.state.orders ||= initial.orders;
      this.state.hygiene ||= initial.hygiene;
      this.state.hygiene.temperatures ||= initial.hygiene.temperatures;
      this.state.hygiene.dlcItems ||= initial.hygiene.dlcItems;
      this.state.hygiene.traces ||= initial.hygiene.traces;
      this.state.hygiene.receptions ||= initial.hygiene.receptions;
      this.state.hygiene.cleaning ||= initial.hygiene.cleaning;
      this.save();
    },
    resetData() {
      const activeView = this.state?.meta?.activeView || "dashboard";
      localStorage.removeItem(STORAGE_KEY);
      this.state = createInitialData();
      this.state.meta.activeView = activeView;
      this.save();
      this.renderActive();
    },
    navigate(view) {
      this.state.meta.activeView = view;
      document.querySelectorAll(".view").forEach((el) => el.classList.toggle("active", el.id === `view-${view}`));
      document.querySelectorAll(".nav-item").forEach((el) => el.classList.toggle("active", el.dataset.view === view));
      this.save();
      this.renderActive();
    },
    renderActive() {
      const view = this.state.meta.activeView;
      const renderers = {
        dashboard: window.renderDashboard,
        mercuriale: window.renderMercuriale,
        recipes: window.renderRecipes,
        stocks: window.renderStocks,
        orders: window.renderOrders,
        hygiene: window.renderHygiene,
        cave: window.renderCave,
        planning: window.renderPlanning,
        settings: window.renderSettings
      };
      renderers[view]?.();
    },
    renderAllCurrentData() {
      this.renderActive();
    },
    init() {
      this.load();
      document.querySelectorAll(".nav-item").forEach((item) => {
        item.addEventListener("click", () => this.navigate(item.dataset.view));
      });
      this.navigate(this.state.meta.activeView || "dashboard");
    }
  };

  window.APP = App;
  window.addEventListener("DOMContentLoaded", () => App.init());
})();
