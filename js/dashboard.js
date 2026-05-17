(function () {
  function alerts() {
    const stockAlerts = APP.state.stocks
      .filter((line) => APP.stockStatus(line) !== "OK")
      .slice(0, 4)
      .map((line) => ({ label: APP.product(line.productId)?.name, status: APP.stockStatus(line), hint: "Stock a surveiller" }));
    const tempAlerts = APP.state.hygiene.temperatures
      .filter((item) => APP.temperatureStatus(item) !== "conforme")
      .map((item) => ({ label: item.zone, status: "hors plage", hint: `${APP.number(item.value)} C` }));
    const dlcAlerts = APP.state.hygiene.dlcItems
      .filter((item) => APP.dlcStatus(item.dlc) !== "OK")
      .map((item) => ({ label: item.name, status: APP.dlcStatus(item.dlc), hint: `DLC ${APP.date(item.dlc)}` }));
    const cleaningAlerts = APP.state.hygiene.cleaning
      .filter((task) => APP.cleaningStatus(task) === "retard")
      .map((task) => ({ label: task.task, status: "retard", hint: task.owner }));
    return [...stockAlerts, ...tempAlerts, ...dlcAlerts, ...cleaningAlerts].slice(0, 8);
  }

  function quickAction(action) {
    if (action === "invoice") {
      document.querySelector("#dashboard-dropzone")?.scrollIntoView({ behavior: "smooth", block: "center" });
      UI.toast("Deposez une facture dans la zone d'import.");
    }
    if (action === "product") window.openProductDrawer?.();
    if (action === "recipe") window.openRecipeDrawer?.();
    if (action === "temperature") window.openTemperatureDrawer?.();
    if (action === "order") window.openOrderDrawer?.();
    if (action === "planning") APP.navigate("planning");
  }

  function levelClass(value, max) {
    const level = Math.max(10, Math.min(100, Math.round(((value || 0) / (max || 1)) * 10) * 10));
    return `level-${level}`;
  }

  const kpiIcons = {
    today: "💶",
    week: "📈",
    food: "🧾",
    margin: "💎",
    stock: "📦",
    hygiene: "🧼",
    temp: "🌡️",
    dlc: "⏱️",
    weather: "🌦️"
  };

  const familyIcons = {
    Viande: "🥩",
    Poisson: "🐟",
    Legumes: "🥕",
    Epicerie: "🧂",
    Cremerie: "🧈",
    Boissons: "🥤",
    Emballages: "📦"
  };

  function kpiCard(type, label, value, foot) {
    return `<button class="card kpi clickable" data-kpi="${type}">
      <div class="kpi-top"><span class="kpi-icon">${kpiIcons[type]}</span><span class="tap-hint">Voir detail</span></div>
      <div>
        <span class="kpi-label">${label}</span>
        <div class="kpi-value">${value}</div>
        <p class="kpi-foot">${foot}</p>
      </div>
    </button>`;
  }

  function weatherFlash() {
    const items = APP.state.weatherForecast || [];
    const rainy = items.filter((item) => item.rain >= 50).length;
    const hot = items.filter((item) => item.max >= 27).length;
    const sunny = items.filter((item) => ["soleil", "chaud"].includes(item.condition)).length;
    const main = rainy ? items.find((item) => item.rain >= 50) : hot ? items.find((item) => item.max >= 27) : items[0];
    const label = rainy ? "Pluie a prevoir" : hot ? "Chaud devant" : sunny >= 3 ? "Beau temps" : "Meteo calme";
    return {
      icon: main?.icon || "🌦️",
      label,
      foot: `${sunny}/5 jours favorables - ${rainy} jour pluie`,
      main
    };
  }

  function openWeatherDetail() {
    const items = APP.state.weatherForecast || [];
    UI.openModal(
      "Flash meteo - 5 jours ouvres",
      `<div class="weather-strip">${items.map((item) => `
        <article class="weather-day">
          <span class="kpi-icon">${item.icon}</span>
          <strong>${item.label}</strong>
          <span>${APP.date(item.date)}</span>
          <span>${item.min} / ${item.max} C</span>
          <span class="subtle">Pluie ${item.rain} %</span>
          <p class="subtle">${item.note}</p>
        </article>`).join("")}</div>`,
      `<button class="btn primary" data-close-modal>Fermer</button>`
    );
  }

  function revenueChart(current, comparison, mode) {
    const labels = ["J-6", "J-5", "J-4", "J-3", "J-2", "J-1", "J-0"];
    const max = Math.max(...current, ...comparison, 1);
    return `<div class="revenue-chart">
      ${current.map((value, index) => {
        const compare = comparison[index] || 0;
        const delta = value - compare;
        return `<div class="revenue-row">
          <div class="revenue-label"><strong>${labels[index]}</strong><span>${APP.money(value)}</span></div>
          <div class="revenue-track">
            <div class="revenue-bar compare ${levelClass(compare, max)}"></div>
            <div class="revenue-bar current ${levelClass(value, max)}"></div>
          </div>
          <div class="revenue-delta ${delta >= 0 ? "positive" : "negative"}">${delta >= 0 ? "+" : ""}${APP.money(delta)}</div>
        </div>`;
      }).join("")}
      <div class="revenue-legend"><span><i class="legend-current"></i>Semaine actuelle</span><span><i class="legend-compare"></i>${mode === "year" ? "Annee -1" : "Semaine -1"}</span></div>
    </div>`;
  }

  function cashTable(period) {
    const lines = APP.cashLines(period);
    const caveLines = APP.cellarLines(period);
    return `
      <div class="metric-grid">
        <div class="metric-card"><span class="kpi-label">CA alimentaire</span><strong>${APP.money(APP.cashTotal(period))}</strong></div>
        <div class="metric-card"><span class="kpi-label">Plats vendus</span><strong>${APP.dishQuantity(period)}</strong></div>
        <div class="metric-card"><span class="kpi-label">Ticket moyen plat</span><strong>${APP.money(APP.cashTotal(period) / Math.max(APP.dishQuantity(period), 1))}</strong></div>
        <div class="metric-card"><span class="kpi-label">CA cave separe</span><strong>${APP.money(APP.cellarTurnoverFor(period))}</strong></div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Date</th><th>Vente alimentaire</th><th>Categorie</th><th>Quantite</th><th>Prix</th><th>Total</th></tr></thead>
          <tbody>${lines.map((line) => `<tr><td>${APP.date(line.date)}</td><td><strong>${line.label}</strong></td><td>${line.category}</td><td>${line.quantity}</td><td>${APP.money(line.unitPrice)}</td><td>${APP.money(APP.saleTotal(line))}</td></tr>`).join("")}</tbody>
        </table>
      </div>
      <h3>Cave separee</h3>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Date</th><th>Produit cave</th><th>Canal</th><th>Quantite</th><th>Total</th></tr></thead>
          <tbody>${caveLines.map((line) => `<tr><td>${APP.date(line.date)}</td><td><strong>${APP.cellarProduct(line.productId)?.name || "-"}</strong></td><td>${line.channel}</td><td>${line.quantity}</td><td>${APP.money(APP.cellarSaleTotal(line))}</td></tr>`).join("") || `<tr><td colspan="5">Aucune vente cave sur cette periode.</td></tr>`}</tbody>
        </table>
      </div>
    `;
  }

  function openKpiDetail(type) {
    const recipeRows = APP.state.recipes.map((recipe) => ({ recipe, metrics: APP.recipeMetrics(recipe) }));
    const stockRows = APP.state.stocks.filter((line) => APP.stockStatus(line) !== "OK");
    const tempRows = APP.state.hygiene.temperatures.filter((item) => APP.temperatureStatus(item) !== "conforme");
    const dlcRows = [...APP.state.hygiene.dlcItems.filter((item) => APP.dlcStatus(item.dlc) !== "OK").map((item) => ({ label: item.name, detail: `DLC ${APP.date(item.dlc)}`, status: APP.dlcStatus(item.dlc) })),
      ...APP.closeDlcStocks().map((line) => ({ label: APP.product(line.productId)?.name, detail: `Stock ${APP.number(line.quantity, 3)} - DLC ${APP.date(line.dlc)}`, status: "DLC proche" }))];
    const content = {
      today: { title: "CA du jour - remontee caisse", body: cashTable("today") },
      week: { title: "CA semaine - remontee caisse", body: cashTable("week") },
      food: {
        title: "Food cost moyen",
        body: `<div class="table-wrap"><table><thead><tr><th>Fiche technique</th><th>Vendus aujourd'hui</th><th>Prix achat unitaire</th><th>Prix marge</th><th>Prix vente</th><th>Food cost</th></tr></thead><tbody>${recipeRows.map(({ recipe, metrics }) => {
          const sold = APP.cashLines("today").filter((line) => line.recipeId === recipe.id).reduce((sum, line) => sum + line.quantity, 0);
          return `<tr><td><strong>${recipe.name}</strong></td><td>${sold}</td><td>${APP.money(metrics.costPerPortion)}</td><td>${APP.money(metrics.margedPrice)}</td><td>${APP.money(recipe.salePrice)}</td><td>${APP.percent(metrics.foodCost)}</td></tr>`;
        }).join("")}</tbody></table></div>`
      },
      margin: {
        title: "Marge brute estimee",
        body: `<div class="table-wrap"><table><thead><tr><th>Fiche technique</th><th>Vendus aujourd'hui</th><th>Prix achat unitaire</th><th>Prix marge</th><th>Marge portion</th><th>Marge jour estimee</th></tr></thead><tbody>${recipeRows.map(({ recipe, metrics }) => {
          const sold = APP.cashLines("today").filter((line) => line.recipeId === recipe.id).reduce((sum, line) => sum + line.quantity, 0);
          return `<tr><td><strong>${recipe.name}</strong></td><td>${sold}</td><td>${APP.money(metrics.costPerPortion)}</td><td>${APP.money(metrics.margedPrice)}</td><td>${APP.money(metrics.margin)}</td><td>${APP.money(metrics.margin * sold)}</td></tr>`;
        }).join("")}</tbody></table></div>`
      },
      stock: {
        title: "Produits en alerte stock",
        body: `<div class="clean-list">${stockRows.map((line) => `<div class="list-item"><div><strong>${APP.product(line.productId)?.name}</strong><p class="subtle">Quantite ${APP.number(line.quantity, 3)} - seuil ${APP.number(line.minQty, 3)}</p></div>${UI.badge(APP.stockStatus(line))}</div>`).join("") || UI.emptyState("Aucune alerte", "Le stock est sous controle.")}</div>`
      },
      hygiene: {
        title: "Taches hygiene en retard",
        body: `<div class="clean-list">${APP.state.hygiene.cleaning.filter((task) => APP.cleaningStatus(task) === "retard").map((task) => `<div class="list-item"><div><strong>${task.task}</strong><p class="subtle">${task.owner} - echeance ${APP.date(task.nextDue)}</p></div>${UI.badge("retard")}</div>`).join("") || UI.emptyState("Aucun retard", "Le plan de nettoyage est a jour.")}</div>`
      },
      temp: {
        title: "Temperatures hors plage",
        body: `<div class="clean-list">${tempRows.map((item) => `<div class="list-item"><div><strong>${item.zone}</strong><p class="subtle">${APP.number(item.value)} C - plage ${APP.number(item.min)} / ${APP.number(item.max)} C</p></div>${UI.badge("hors plage")}</div>`).join("") || UI.emptyState("Tout est conforme", "Aucune temperature hors plage.")}</div>`
      },
      dlc: {
        title: "DLC proches et plats a pousser",
        body: `<div class="clean-list">${dlcRows.map((item) => `<div class="list-item"><div><strong>${item.label}</strong><p class="subtle">${item.detail}</p></div>${UI.badge(item.status)}</div>`).join("")}</div><h3>Suggestions plats du jour</h3><div class="clean-list">${APP.dailyRecipeSuggestions().map((item) => `<div class="list-item"><div><strong>${item.recipe.name}</strong><p class="subtle">Valorise ${item.matches.join(", ")} - achat unitaire ${APP.money(item.metrics.costPerPortion)} - prix marge ${APP.money(item.metrics.margedPrice)}</p></div>${UI.badge("DLC a valoriser")}</div>`).join("") || UI.emptyState("Pas de suggestion", "Aucune fiche technique ne correspond aux DLC proches.")}</div>`
      }
    }[type];
    const cashContext = ["today", "week"].includes(type) ? "" : `<h3>Remontee caisse du jour</h3>${cashTable("today")}`;
    UI.openModal(content.title, `${content.body}${cashContext}`, `<button class="btn primary" data-close-modal>Fermer</button>`);
  }

  window.renderDashboard = function renderDashboard() {
    const view = document.getElementById("view-dashboard");
    const sales = APP.state.meta.sales;
    const compareMode = view.dataset.caCompare || "week";
    const compareSales = compareMode === "year" ? APP.state.meta.salesPreviousYear : APP.state.meta.salesPreviousWeek;
    const todaySales = APP.cashTotal("today");
    const weekSales = APP.cashTotal("week");
    const recipeMetrics = APP.state.recipes.map((recipe) => APP.recipeMetrics(recipe));
    const averageFoodCost = recipeMetrics.length ? recipeMetrics.reduce((sum, item) => sum + item.foodCost, 0) / recipeMetrics.length : 0;
    const grossMargin = recipeMetrics.length ? recipeMetrics.reduce((sum, item) => sum + item.margin, 0) / recipeMetrics.length : 0;
    const stockAlerts = APP.state.stocks.filter((line) => APP.stockStatus(line) !== "OK").length;
    const lateCleaning = APP.state.hygiene.cleaning.filter((task) => APP.cleaningStatus(task) === "retard").length;
    const tempOut = APP.state.hygiene.temperatures.filter((item) => APP.temperatureStatus(item) !== "conforme").length;
    const dlcClose = APP.state.hygiene.dlcItems.filter((item) => APP.dlcStatus(item.dlc) !== "OK").length;
    const closeStockDlc = APP.closeDlcStocks();
    const suggestions = APP.dailyRecipeSuggestions();
    const maxSale = Math.max(...sales);
    const byFamily = APP.state.stocks.reduce((acc, line) => {
      const product = APP.product(line.productId);
      if (!product) return acc;
      acc[product.family] = (acc[product.family] || 0) + APP.stockValue(line);
      return acc;
    }, {});
    const maxFamily = Math.max(...Object.values(byFamily));
    const alertRows = alerts();
    const weather = weatherFlash();

    view.innerHTML = `
      <div class="view-header">
        <div>
          <p class="eyebrow">Vue du jour</p>
          <h1>Pilotage calme, chiffres nets.</h1>
          <p class="subtle">Stocks, rentabilite et hygiene reunis dans une seule lecture.</p>
        </div>
        <button class="btn ghost" id="reset-data-dashboard">Vider les donnees</button>
      </div>

      <div class="grid kpi-grid">
        ${kpiCard("today", "CA alimentaire jour", APP.money(todaySales), `${APP.dishQuantity("today")} plats vendus - cave exclue`)}
        ${kpiCard("week", "CA alimentaire semaine", APP.money(weekSales), `${APP.dishQuantity("week")} plats vendus - cave exclue`)}
        ${kpiCard("food", "Food cost moyen", APP.percent(averageFoodCost), "Detail par plat vendu")}
        ${kpiCard("margin", "Marge brute estimee", APP.money(grossMargin), "Marge par plat et ventes")}
        ${kpiCard("stock", "Produits en alerte", stockAlerts, "Stock bas, rupture ou DLC proche")}
        ${kpiCard("hygiene", "Taches hygiene en retard", lateCleaning, "Action corrective requise")}
        ${kpiCard("temp", "Temperatures hors plage", tempOut, "Controle HACCP")}
        ${kpiCard("dlc", "DLC proches", dlcClose + closeStockDlc.length, "Suggestions plats du jour")}
        <button class="card kpi clickable" data-weather-detail>
          <div class="kpi-top"><span class="kpi-icon">${weather.icon}</span><span class="tap-hint">5 jours</span></div>
          <div>
            <span class="kpi-label">Flash meteo</span>
            <div class="kpi-value">${weather.label}</div>
            <p class="kpi-foot">${weather.foot}</p>
          </div>
        </button>
      </div>

      <div class="grid two section-gap">
        <section class="card">
          <div class="week-head">
            <h2>Evolution du CA alimentaire</h2>
            <div class="segmented">
              <button class="segment ${compareMode === "week" ? "active" : ""}" data-ca-compare="week">Semaine -1</button>
              <button class="segment ${compareMode === "year" ? "active" : ""}" data-ca-compare="year">Annee -1</button>
            </div>
          </div>
          ${revenueChart(sales, compareSales, compareMode)}
        </section>
        <section class="card">
          <h2>Stock par famille</h2>
          <div class="stock-distribution">
            ${Object.entries(byFamily).map(([family, value]) => `
              <div class="distribution-row">
                <strong><span class="mini-icon">${familyIcons[family] || "🏷️"}</span> ${family}</strong>
                <div class="progress"><span class="${levelClass(value, maxFamily)}"></span></div>
                <span>${APP.money(value)}</span>
              </div>`).join("")}
          </div>
        </section>
      </div>

      <div class="grid two section-gap">
        <section class="card">
          <h2>Plats du jour suggeres</h2>
          <p class="subtle">Base sur les aliments en DLC proche dans le frigo.</p>
          <div class="alert-list">
            ${suggestions.length ? suggestions.slice(0, 4).map((item) => `
              <div class="alert-item">
                <div><strong>${item.recipe.name}</strong><p class="subtle">Utilise: ${item.matches.join(", ")} - food cost ${APP.percent(item.metrics.foodCost)}</p></div>
                ${UI.badge("DLC a valoriser")}
              </div>`).join("") : UI.emptyState("Pas de suggestion", "Aucun aliment en DLC proche ne correspond aux fiches techniques actuelles.")}
          </div>
        </section>
        <section class="card">
          <h2>Alertes principales</h2>
          <div class="alert-list">
            ${alertRows.length ? alertRows.map((item) => `
              <div class="alert-item">
                <div><strong>${item.label}</strong><p class="subtle">${item.hint}</p></div>
                ${UI.badge(item.status)}
              </div>`).join("") : UI.emptyState("Tout est calme", "Aucune alerte prioritaire pour le moment.")}
          </div>
        </section>
        <section class="card">
          <h2>Actions rapides</h2>
          <div class="quick-list">
            <button class="quick-action" data-quick="invoice"><span class="action-icon">📥</span><span class="quick-action-content"><strong>Importer facture</strong><span class="subtle">Ajout local de produits</span></span></button>
            <button class="quick-action" data-quick="product"><span class="action-icon">➕</span><span class="quick-action-content"><strong>Ajouter produit</strong><span class="subtle">Mercuriale fournisseur</span></span></button>
            <button class="quick-action" data-quick="recipe"><span class="action-icon">🍽️</span><span class="quick-action-content"><strong>Creer fiche technique</strong><span class="subtle">Calcul food cost</span></span></button>
            <button class="quick-action" data-quick="temperature"><span class="action-icon">🌡️</span><span class="quick-action-content"><strong>Saisir temperature</strong><span class="subtle">Controle HACCP</span></span></button>
            <button class="quick-action" data-quick="order"><span class="action-icon">🧺</span><span class="quick-action-content"><strong>Creer commande fournisseur</strong><span class="subtle">Bon de commande exportable</span></span></button>
            <button class="quick-action" data-quick="planning"><span class="action-icon">🗓️</span><span class="quick-action-content"><strong>Planifier equipe</strong><span class="subtle">Salaries et services</span></span></button>
          </div>
          <div id="dashboard-dropzone" class="dropzone compact-gap">Glissez une facture, un devis ou une etiquette produit ici.</div>
        </section>
      </div>
    `;

    view.querySelectorAll("[data-quick]").forEach((button) => button.addEventListener("click", () => quickAction(button.dataset.quick)));
    view.querySelectorAll("[data-kpi]").forEach((button) => button.addEventListener("click", () => openKpiDetail(button.dataset.kpi)));
    view.querySelector("[data-weather-detail]")?.addEventListener("click", openWeatherDetail);
    view.querySelectorAll("[data-ca-compare]").forEach((button) => button.addEventListener("click", () => {
      view.dataset.caCompare = button.dataset.caCompare;
      renderDashboard();
    }));
    document.getElementById("reset-data-dashboard").addEventListener("click", () => {
      APP.resetData();
      UI.toast("Donnees locales videes.");
    });
    UI.bindDropzone("#dashboard-dropzone", () => {
      APP.state.products.push({
        id: APP.uid("prod"),
        name: "Produit importe facture",
        supplierId: APP.state.suppliers[0]?.id || "",
        family: "Epicerie",
        unit: "kg",
        packaging: "Import facture",
        price: 4.7,
        previousPrice: 4.9,
        origin: "France",
        allergens: [],
        updatedAt: APP.iso(0)
      });
      APP.save();
      UI.toast("Facture importee: 1 produit ajoute.");
      renderDashboard();
    });
  };

  window.renderSettings = function renderSettings() {
    const view = document.getElementById("view-settings");
    view.innerHTML = `
      <div class="view-header">
        <div>
          <p class="eyebrow">Parametres</p>
          <h1>Configuration locale</h1>
          <p class="subtle">Cette premiere version fonctionne sans serveur et conserve les donnees dans localStorage.</p>
        </div>
      </div>
      <section class="card">
        <h2>Entreprise</h2>
        <div class="list-item"><div><strong>${APP.state.company.name || "Entreprise non renseignee"}</strong><p class="subtle">${[APP.state.company.address, APP.state.company.city].filter(Boolean).join(", ") || "Coordonnees non renseignees"}</p></div>${UI.badge("info")}</div>
      </section>
      <section class="card section-gap">
        <h2>Donnees locales</h2>
        <p class="subtle">Effacer les donnees conservees dans ce navigateur et repartir d'un espace vide.</p>
        <div class="settings-actions">
          <button class="btn primary" id="reset-data-settings">Vider les donnees</button>
          <button class="btn ghost" id="local-export">Exporter une archive</button>
        </div>
      </section>
    `;
    document.getElementById("reset-data-settings").addEventListener("click", () => {
      APP.resetData();
      UI.toast("Donnees locales videes.");
    });
    document.getElementById("local-export").addEventListener("click", () => UI.toast("Export prepare pour archivage."));
  };
})();
