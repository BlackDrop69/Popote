(function () {
  const families = () => [...new Set(APP.state.products.map((product) => product.family))].sort();
  const icons = {
    Viande: "🥩",
    Poisson: "🐟",
    Legumes: "🥕",
    Epicerie: "🧂",
    Cremerie: "🧈",
    Boissons: "🥤",
    Emballages: "📦"
  };

  function levelClass(value, max) {
    const level = Math.max(10, Math.min(100, Math.round(((value || 0) / (max || 1)) * 10) * 10));
    return `level-${level}`;
  }

  function bars(data, formatter, extraClass = "") {
    const max = Math.max(...data.map((item) => item.value), 1);
    return `<div class="chart-bars compact ${extraClass}">
      ${data.map((item) => `<div class="bar ${levelClass(item.value, max)}" title="${formatter(item.value)}"><span>${item.label}</span></div>`).join("")}
    </div>`;
  }

  function openProductSheet(productId) {
    const product = APP.product(productId);
    const stock = APP.stockLine(productId);
    const priceHistory = APP.productPriceHistory(product);
    const stockHistory = APP.stockYearHistory(productId);
    const minPrice = Math.min(...priceHistory.map((item) => item.value));
    const maxPrice = Math.max(...priceHistory.map((item) => item.value));
    UI.openModal(
      product.name,
      `
        <div class="metric-grid">
          <div class="metric-card"><span class="kpi-label">Fournisseur</span><strong>${APP.supplierName(product.supplierId)}</strong></div>
          <div class="metric-card"><span class="kpi-label">Prix actuel</span><strong>${APP.money(product.price)} / ${product.unit}</strong></div>
          <div class="metric-card"><span class="kpi-label">Variation</span><strong>${APP.percent(APP.variation(product))}</strong></div>
          <div class="metric-card"><span class="kpi-label">Stock</span><strong>${APP.number(stock?.quantity || 0, 3)} ${product.unit}</strong></div>
        </div>
        <div class="list-item"><div><strong>Fiche fournisseur</strong><p class="subtle">${product.family} - ${product.packaging} - origine ${product.origin} - allergenes: ${product.allergens.length ? product.allergens.join(", ") : "aucun"}</p></div>${UI.badge(APP.variationStatus(product))}</div>
        <section>
          <h3>Evolution du prix fournisseur</h3>
          <p class="subtle">Fourchette annuelle estimee: ${APP.money(minPrice)} a ${APP.money(maxPrice)}.</p>
          ${bars(priceHistory, (value) => APP.money(value))}
        </section>
        <section>
          <h3>Variation de stock sur l'annee</h3>
          <p class="subtle">Lecture saisonniere pour anticiper les besoins et commandes.</p>
          ${bars(stockHistory, (value) => `${APP.number(value, 1)} ${product.unit}`, "stock")}
        </section>
      `,
      `<button class="btn ghost" id="edit-product-sheet">Modifier</button><button class="btn primary" data-close-modal>Fermer</button>`
    );
    document.getElementById("edit-product-sheet").addEventListener("click", () => {
      UI.closeModal();
      openProductDrawer(productId);
    });
  }

  function productForm(product = {}) {
    return `
      <form id="product-form" class="form-grid">
        <input type="hidden" name="id" value="${product.id || ""}">
        <div class="form-row"><label>Nom produit</label><input class="input" name="name" value="${product.name || ""}" required></div>
        <div class="inline-grid">
          <div class="form-row"><label>Fournisseur</label><select class="select" name="supplierId">${APP.state.suppliers.map((s) => `<option value="${s.id}" ${product.supplierId === s.id ? "selected" : ""}>${s.name}</option>`).join("")}</select></div>
          <div class="form-row"><label>Famille</label><input class="input" name="family" value="${product.family || "Epicerie"}"></div>
        </div>
        <div class="inline-grid">
          <div class="form-row"><label>Unite</label><select class="select" name="unit">${["kg", "l", "piece"].map((unit) => `<option ${product.unit === unit ? "selected" : ""}>${unit}</option>`).join("")}</select></div>
          <div class="form-row"><label>Prix HT par unite</label><input class="input" name="price" type="number" step="0.001" value="${product.price || ""}" required></div>
        </div>
        <div class="inline-grid">
          <div class="form-row"><label>Ancien prix</label><input class="input" name="previousPrice" type="number" step="0.001" value="${product.previousPrice || product.price || ""}"></div>
          <div class="form-row"><label>Origine</label><input class="input" name="origin" value="${product.origin || "France"}"></div>
        </div>
        <div class="form-row"><label>Conditionnement</label><input class="input" name="packaging" value="${product.packaging || ""}"></div>
        <div class="form-row"><label>Allergenes separes par virgule</label><input class="input" name="allergens" value="${(product.allergens || []).join(", ")}"></div>
      </form>
    `;
  }

  window.openProductDrawer = function openProductDrawer(productId) {
    const product = productId ? APP.product(productId) : null;
    UI.openDrawer(
      product ? "Modifier un produit" : "Ajouter un produit",
      productForm(product || {}),
      `<button class="btn ghost" data-close-drawer>Annuler</button><button class="btn primary" id="save-product">Enregistrer</button>`
    );
    document.getElementById("save-product").addEventListener("click", () => {
      const data = UI.readForm(document.getElementById("product-form"));
      const payload = {
        id: data.id || APP.uid("prod"),
        name: data.name,
        supplierId: data.supplierId,
        family: data.family,
        unit: data.unit,
        packaging: data.packaging,
        price: Number(data.price),
        previousPrice: Number(data.previousPrice || data.price),
        origin: data.origin,
        allergens: data.allergens ? data.allergens.split(",").map((x) => x.trim()).filter(Boolean) : [],
        updatedAt: APP.iso(0)
      };
      const index = APP.state.products.findIndex((item) => item.id === payload.id);
      if (index >= 0) APP.state.products[index] = payload;
      else APP.state.products.push(payload);
      APP.save();
      UI.closeDrawer();
      UI.toast(product ? "Produit mis a jour." : "Produit ajoute a la mercuriale.");
      APP.renderActive();
    });
  };

  function deleteProduct(id) {
    if (!UI.confirmAction("Supprimer ce produit de la mercuriale ?")) return;
    APP.state.products = APP.state.products.filter((product) => product.id !== id);
    APP.state.stocks = APP.state.stocks.filter((line) => line.productId !== id);
    APP.save();
    UI.toast("Produit supprime.");
    renderMercuriale();
  }

  window.renderMercuriale = function renderMercuriale() {
    const view = document.getElementById("view-mercuriale");
    const search = view.dataset.search || "";
    const supplier = view.dataset.supplier || "";
    const family = view.dataset.family || "";
    const status = view.dataset.status || "";
    const products = APP.state.products.filter((product) => {
      return (!search || product.name.toLowerCase().includes(search.toLowerCase()))
        && (!supplier || product.supplierId === supplier)
        && (!family || product.family === family)
        && (!status || APP.variationStatus(product) === status);
    });
    const familyGroups = families().map((name) => ({
      name,
      products: products.filter((product) => product.family === name)
    })).filter((group) => group.products.length);

    view.innerHTML = `
      <div class="view-header">
        <div>
          <p class="eyebrow">Prix fournisseurs</p>
          <h1>Mercuriale fournisseurs</h1>
          <p class="subtle">Prix, origines, allergenes et variations disponibles pour les fiches techniques.</p>
        </div>
        <button class="btn primary" id="add-product">Ajouter produit</button>
      </div>
      <div class="dropzone" id="mercuriale-dropzone">Glissez une mercuriale, facture ou devis fournisseur ici.</div>
      <div class="category-strip">
        <button class="category-tile ${family ? "" : "active"}" data-family-pick="">
          <span class="pictogram">✨</span>
          <span><strong>Tout voir</strong><small class="subtle">${products.length} produits</small></span>
        </button>
        ${families().map((name) => {
          const count = APP.state.products.filter((product) => product.family === name).length;
          return `<button class="category-tile ${family === name ? "active" : ""}" data-family-pick="${name}">
            <span class="pictogram">${icons[name] || "🏷️"}</span>
            <span><strong>${name}</strong><small class="subtle">${count} produits</small></span>
          </button>`;
        }).join("")}
      </div>
      <div class="toolbar">
        <div class="filter-row">
          <input class="input search" id="product-search" placeholder="Rechercher un produit" value="${search}">
          <select class="select" id="supplier-filter"><option value="">Tous fournisseurs</option>${APP.state.suppliers.map((s) => `<option value="${s.id}" ${supplier === s.id ? "selected" : ""}>${s.name}</option>`).join("")}</select>
          <select class="select" id="family-filter"><option value="">Toutes familles</option>${families().map((name) => `<option ${family === name ? "selected" : ""}>${name}</option>`).join("")}</select>
          <select class="select" id="status-filter"><option value="">Tous statuts</option>${["stable", "hausse", "baisse"].map((name) => `<option value="${name}" ${status === name ? "selected" : ""}>${name}</option>`).join("")}</select>
        </div>
      </div>
      <div class="category-grid">
        ${familyGroups.length ? familyGroups.map((group) => {
          const value = group.products.reduce((sum, product) => sum + ((APP.stockLine(product.id)?.quantity || 0) * product.price), 0);
          return `<section class="category-section">
            <div class="category-head">
              <div class="product-card-top">
                <span class="pictogram">${icons[group.name] || "🏷️"}</span>
                <div><h2>${group.name}</h2><p class="subtle">${group.products.length} produits - stock valorise ${APP.money(value)}</p></div>
              </div>
              ${UI.badge(group.products.some((product) => APP.variationStatus(product) === "hausse") ? "Prix fournisseur en hausse" : "stable")}
            </div>
            <div class="product-card-grid">
              ${group.products.map((product) => {
                const variation = APP.variation(product);
                return `<article class="product-card" data-open-product="${product.id}" tabindex="0">
                  <div class="product-card-top">
                    <div class="product-title"><span class="pictogram">${icons[product.family] || "🏷️"}</span><div><strong>${product.name}</strong><p class="subtle">${APP.supplierName(product.supplierId)}</p></div></div>
                    ${UI.badge(APP.variationStatus(product))}
                  </div>
                  <div class="metric-row"><span>Prix HT</span><strong>${APP.money(product.price)} / ${product.unit}</strong></div>
                  <div class="product-meta">
                    <span>${product.packaging}</span>
                    <span>${product.origin}</span>
                    <span>MAJ ${APP.date(product.updatedAt)}</span>
                    <span>${APP.percent(variation)}</span>
                  </div>
                  <div class="metric-row"><span class="touch-note">Toucher pour voir la fiche</span><div class="row-actions"><button class="btn ghost" data-view-product="${product.id}">Fiche</button><button class="icon-btn" data-edit="${product.id}" title="Modifier">...</button><button class="icon-btn" data-delete="${product.id}" title="Supprimer">x</button></div></div>
                  <span class="subtle">${product.allergens.length ? product.allergens.join(", ") : "Sans allergene renseigne"}</span>
                </article>`;
              }).join("")}
            </div>
          </section>`;
        }).join("") : UI.emptyState("Aucun produit", "Modifiez les filtres ou ajoutez un produit.")}
      </div>
    `;

    document.getElementById("add-product").addEventListener("click", () => openProductDrawer());
    view.querySelectorAll("[data-family-pick]").forEach((btn) => btn.addEventListener("click", () => {
      view.dataset.family = btn.dataset.familyPick;
      renderMercuriale();
    }));
    view.querySelectorAll("[data-edit]").forEach((btn) => btn.addEventListener("click", () => openProductDrawer(btn.dataset.edit)));
    view.querySelectorAll("[data-delete]").forEach((btn) => btn.addEventListener("click", () => deleteProduct(btn.dataset.delete)));
    view.querySelectorAll("[data-view-product]").forEach((btn) => btn.addEventListener("click", (event) => {
      event.stopPropagation();
      openProductSheet(btn.dataset.viewProduct);
    }));
    view.querySelectorAll("[data-open-product]").forEach((card) => {
      card.addEventListener("click", (event) => {
        if (event.target.closest("button")) return;
        openProductSheet(card.dataset.openProduct);
      });
      card.addEventListener("keydown", (event) => {
        if (event.key === "Enter") openProductSheet(card.dataset.openProduct);
      });
    });
    document.getElementById("product-search").addEventListener("input", (event) => { view.dataset.search = event.target.value; renderMercuriale(); });
    document.getElementById("supplier-filter").addEventListener("change", (event) => { view.dataset.supplier = event.target.value; renderMercuriale(); });
    document.getElementById("family-filter").addEventListener("change", (event) => { view.dataset.family = event.target.value; renderMercuriale(); });
    document.getElementById("status-filter").addEventListener("change", (event) => { view.dataset.status = event.target.value; renderMercuriale(); });
    UI.bindDropzone("#mercuriale-dropzone", () => {
      APP.state.products.push({
        id: APP.uid("prod"),
        name: "Champignons bruns importes",
        supplierId: APP.state.suppliers[0]?.id || "",
        family: "Legumes",
        unit: "kg",
        packaging: "Caisse 2 kg",
        price: 4.1,
        previousPrice: 4.35,
        origin: "France",
        allergens: [],
        updatedAt: APP.iso(0)
      });
      APP.save();
      UI.toast("Import traite: nouvelle ligne ajoutee.");
      renderMercuriale();
    });
  };
})();
