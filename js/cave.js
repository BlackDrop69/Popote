(function () {
  const caveIcons = {
    Cidre: "🍏",
    Spiritueux: "🥃"
  };

  function caveForm(product = {}) {
    return `
      <form id="cave-form" class="form-grid">
        <input type="hidden" name="id" value="${product.id || ""}">
        <div class="form-row"><label>Produit</label><input class="input" name="name" value="${product.name || ""}" required></div>
        <div class="inline-grid">
          <div class="form-row"><label>Famille</label><select class="select" name="family">${["Cidre", "Spiritueux"].map((item) => `<option ${product.family === item ? "selected" : ""}>${item}</option>`).join("")}</select></div>
          <div class="form-row"><label>Unite</label><input class="input" name="unit" value="${product.unit || "75 cl"}"></div>
        </div>
        <div class="inline-grid">
          <div class="form-row"><label>Producteur</label><input class="input" name="producer" value="${product.producer || ""}"></div>
          <div class="form-row"><label>Origine</label><input class="input" name="origin" value="${product.origin || ""}"></div>
        </div>
        <div class="inline-grid">
          <div class="form-row"><label>Achat HT</label><input class="input" name="purchasePrice" type="number" step="0.01" value="${product.purchasePrice || 0}"></div>
          <div class="form-row"><label>Prix vente</label><input class="input" name="salePrice" type="number" step="0.01" value="${product.salePrice || 0}"></div>
        </div>
        <div class="inline-grid">
          <div class="form-row"><label>Stock</label><input class="input" name="stock" type="number" step="1" value="${product.stock || 0}"></div>
          <div class="form-row"><label>Seuil</label><input class="input" name="minStock" type="number" step="1" value="${product.minStock || 0}"></div>
        </div>
        <div class="form-row"><label>Alcool</label><input class="input" name="alcohol" value="${product.alcohol || ""}"></div>
      </form>
    `;
  }

  function openCaveDrawer(productId) {
    const product = productId ? APP.cellarProduct(productId) : null;
    UI.openDrawer(
      product ? "Modifier produit cave" : "Ajouter produit cave",
      caveForm(product || {}),
      `<button class="btn ghost" data-close-drawer>Annuler</button><button class="btn primary" id="save-cave-product">Enregistrer</button>`
    );
    document.getElementById("save-cave-product").addEventListener("click", () => {
      const data = UI.readForm(document.getElementById("cave-form"));
      const payload = {
        id: data.id || APP.uid("cav"),
        name: data.name,
        family: data.family,
        producer: data.producer,
        origin: data.origin,
        unit: data.unit,
        purchasePrice: Number(data.purchasePrice || 0),
        salePrice: Number(data.salePrice || 0),
        stock: Number(data.stock || 0),
        minStock: Number(data.minStock || 0),
        alcohol: data.alcohol,
        status: Number(data.stock || 0) <= Number(data.minStock || 0) ? "a commander" : "actif"
      };
      const index = APP.state.cellarProducts.findIndex((item) => item.id === payload.id);
      if (index >= 0) APP.state.cellarProducts[index] = payload;
      else APP.state.cellarProducts.push(payload);
      APP.save();
      UI.closeDrawer();
      UI.toast("Produit cave enregistre.");
      renderCave();
    });
  }

  function recordSale(productId) {
    const product = APP.cellarProduct(productId);
    if (!product || product.stock <= 0) return;
    product.stock -= 1;
    product.status = product.stock <= product.minStock ? "a commander" : "actif";
    APP.state.cellarSales.unshift({ id: APP.uid("cs"), date: APP.iso(0), productId, quantity: 1, channel: "Vente a emporter" });
    APP.save();
    UI.toast("Vente cave ajoutee, stock mis a jour.");
    renderCave();
  }

  function deleteProduct(productId) {
    if (!UI.confirmAction("Supprimer ce produit de cave ?")) return;
    APP.state.cellarProducts = APP.state.cellarProducts.filter((item) => item.id !== productId);
    APP.state.cellarSales = APP.state.cellarSales.filter((item) => item.productId !== productId);
    APP.save();
    UI.toast("Produit cave supprime.");
    renderCave();
  }

  window.renderCave = function renderCave() {
    const view = document.getElementById("view-cave");
    const family = view.dataset.family || "";
    const products = APP.state.cellarProducts.filter((product) => !family || product.family === family);
    const stockValue = APP.state.cellarProducts.reduce((sum, product) => sum + product.stock * product.purchasePrice, 0);
    const saleValue = APP.cellarTurnover();
    const lowStock = APP.state.cellarProducts.filter((product) => product.stock <= product.minStock).length;

    view.innerHTML = `
      <div class="view-header">
        <div>
          <p class="eyebrow">Vente a emporter</p>
          <h1>Cave</h1>
          <p class="subtle">Cidres, poires et spiritueux avec suivi stock et marge.</p>
        </div>
        <button class="btn primary" id="add-cave-product">Ajouter produit</button>
      </div>

      <div class="grid three">
        <article class="card kpi"><div class="kpi-top"><span class="kpi-icon">🍾</span></div><span class="kpi-label">CA cave</span><div class="kpi-value">${APP.money(saleValue)}</div><p class="kpi-foot">Ventes a emporter</p></article>
        <article class="card kpi"><div class="kpi-top"><span class="kpi-icon">📦</span></div><span class="kpi-label">Valeur stock</span><div class="kpi-value">${APP.money(stockValue)}</div><p class="kpi-foot">Prix achat HT</p></article>
        <article class="card kpi"><div class="kpi-top"><span class="kpi-icon">⚠️</span></div><span class="kpi-label">A commander</span><div class="kpi-value">${lowStock}</div><p class="kpi-foot">Seuil cave atteint</p></article>
      </div>

      <div class="toolbar">
        <div class="filter-row">
          <button class="btn ghost" data-family="">✨ Tout</button>
          <button class="btn ghost" data-family="Cidre">🍏 Cidres</button>
          <button class="btn ghost" data-family="Spiritueux">🥃 Spiritueux</button>
        </div>
      </div>

      <div class="cave-grid">
        ${products.map((product) => {
          const margin = product.salePrice - product.purchasePrice;
          return `<article class="cave-card">
            <div class="employee-card-head">
              <div class="product-title"><span class="pictogram">${caveIcons[product.family] || "🍾"}</span><div><strong>${product.name}</strong><p class="subtle">${product.producer} - ${product.origin}</p></div></div>
              ${UI.badge(product.stock <= product.minStock ? "a commander" : "OK")}
            </div>
            <div class="metric-grid">
              <div class="metric-card"><span class="kpi-label">Prix vente</span><strong>${APP.money(product.salePrice)}</strong></div>
              <div class="metric-card"><span class="kpi-label">Marge</span><strong>${APP.money(margin)}</strong></div>
              <div class="metric-card"><span class="kpi-label">Stock</span><strong>${product.stock}</strong></div>
            </div>
            <p class="subtle">${product.family} - ${product.unit} - ${product.alcohol}</p>
            <div class="row-actions"><button class="btn ghost" data-sale="${product.id}">Vendre</button><button class="icon-btn" data-edit="${product.id}" title="Modifier">...</button><button class="icon-btn" data-delete="${product.id}" title="Supprimer">x</button></div>
          </article>`;
        }).join("")}
      </div>

      <section class="card section-gap">
        <h2>Dernieres ventes cave</h2>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Date</th><th>Produit</th><th>Canal</th><th>Quantite</th><th>Total</th></tr></thead>
            <tbody>${APP.state.cellarSales.map((sale) => `<tr><td>${APP.date(sale.date)}</td><td>${APP.cellarProduct(sale.productId)?.name || "-"}</td><td>${sale.channel}</td><td>${sale.quantity}</td><td>${APP.money(APP.cellarSaleTotal(sale))}</td></tr>`).join("")}</tbody>
          </table>
        </div>
      </section>
    `;

    document.getElementById("add-cave-product").addEventListener("click", () => openCaveDrawer());
    view.querySelectorAll("[data-family]").forEach((btn) => btn.addEventListener("click", () => {
      view.dataset.family = btn.dataset.family;
      renderCave();
    }));
    view.querySelectorAll("[data-sale]").forEach((btn) => btn.addEventListener("click", () => recordSale(btn.dataset.sale)));
    view.querySelectorAll("[data-edit]").forEach((btn) => btn.addEventListener("click", () => openCaveDrawer(btn.dataset.edit)));
    view.querySelectorAll("[data-delete]").forEach((btn) => btn.addEventListener("click", () => deleteProduct(btn.dataset.delete)));
  };
})();
