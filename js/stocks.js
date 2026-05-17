(function () {
  function movementForm(productId = "") {
    return `
      <form id="movement-form" class="form-grid">
        <div class="form-row">
          <label>Produit</label>
          <select class="select" name="productId">${APP.state.products.map((product) => `<option value="${product.id}" ${product.id === productId ? "selected" : ""}>${product.name}</option>`).join("")}</select>
        </div>
        <div class="inline-grid">
          <div class="form-row"><label>Type</label><select class="select" name="type"><option value="entree">Entree</option><option value="sortie">Sortie</option><option value="perte">Perte</option></select></div>
          <div class="form-row"><label>Quantite</label><input class="input" name="quantity" type="number" step="0.001" required></div>
        </div>
        <div class="form-row"><label>Motif</label><input class="input" name="reason" value="Ajustement inventaire"></div>
      </form>
    `;
  }

  function openMovementDrawer(productId) {
    UI.openDrawer(
      "Mouvement de stock",
      movementForm(productId),
      `<button class="btn ghost" data-close-drawer>Annuler</button><button class="btn primary" id="save-movement">Valider mouvement</button>`
    );
    document.getElementById("save-movement").addEventListener("click", () => {
      const data = UI.readForm(document.getElementById("movement-form"));
      APP.applyStockMovement(data.productId, data.type, data.quantity, data.reason);
      UI.closeDrawer();
      UI.toast("Stock mis a jour.");
      APP.renderActive();
    });
  }

  function adjustThreshold(productId) {
    const line = APP.stockLine(productId);
    UI.openDrawer(
      "Ajuster le seuil",
      `
        <form id="threshold-form" class="form-grid">
          <div class="form-row"><label>Produit</label><input class="input" value="${APP.product(productId)?.name || ""}" disabled></div>
          <div class="form-row"><label>Seuil minimum</label><input class="input" name="minQty" type="number" step="0.001" value="${line?.minQty || 0}"></div>
        </form>
      `,
      `<button class="btn ghost" data-close-drawer>Annuler</button><button class="btn primary" id="save-threshold">Enregistrer</button>`
    );
    document.getElementById("save-threshold").addEventListener("click", () => {
      line.minQty = Number(UI.readForm(document.getElementById("threshold-form")).minQty || 0);
      APP.save();
      UI.closeDrawer();
      UI.toast("Seuil minimum mis a jour.");
      renderStocks();
    });
  }

  window.renderStocks = function renderStocks() {
    const view = document.getElementById("view-stocks");
    const search = view.dataset.search || "";
    const family = view.dataset.family || "";
    const alert = view.dataset.alert || "";
    const families = [...new Set(APP.state.products.map((product) => product.family))].sort();
    const lines = APP.state.stocks.filter((line) => {
      const product = APP.product(line.productId);
      const status = APP.stockStatus(line);
      return product
        && (!search || product.name.toLowerCase().includes(search.toLowerCase()))
        && (!family || product.family === family)
        && (!alert || status !== "OK");
    });
    const totalValue = APP.state.stocks.reduce((sum, line) => sum + APP.stockValue(line), 0);

    view.innerHTML = `
      <div class="view-header">
        <div>
          <p class="eyebrow">Inventaire</p>
          <h1>Stocks</h1>
          <p class="subtle">Valorisation estimee: <strong>${APP.money(totalValue)}</strong></p>
        </div>
        <button class="btn primary" id="add-movement">Ajouter mouvement</button>
      </div>
      <div class="toolbar">
        <div class="filter-row">
          <input class="input search" id="stock-search" placeholder="Rechercher un produit" value="${search}">
          <select class="select" id="stock-family"><option value="">Toutes familles</option>${families.map((name) => `<option ${family === name ? "selected" : ""}>${name}</option>`).join("")}</select>
          <select class="select" id="stock-alert"><option value="">Tous statuts</option><option value="1" ${alert ? "selected" : ""}>Alertes seulement</option></select>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Produit</th><th>Famille</th><th>Quantite</th><th>Unite</th><th>Valeur estimee</th><th>Seuil min</th><th>Statut</th><th>Dernier mouvement</th><th></th></tr></thead>
          <tbody>
            ${lines.map((line) => {
              const product = APP.product(line.productId);
              return `<tr>
                <td><strong>${product.name}</strong></td>
                <td>${product.family}</td>
                <td>${APP.number(line.quantity, 3)}</td>
                <td>${product.unit}</td>
                <td>${APP.money(APP.stockValue(line))}</td>
                <td>${APP.number(line.minQty, 3)}</td>
                <td>${UI.badge(APP.stockStatus(line))}</td>
                <td>${APP.date(line.lastMovement)}</td>
                <td><div class="row-actions"><button class="icon-btn" data-move="${line.productId}" title="Mouvement">+/-</button><button class="icon-btn" data-threshold="${line.productId}" title="Seuil">...</button></div></td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>
      </div>
    `;
    if (!lines.length) view.querySelector("tbody").innerHTML = `<tr><td colspan="9">${UI.emptyState("Aucun stock", "Modifiez les filtres ou ajoutez un mouvement.")}</td></tr>`;
    document.getElementById("add-movement").addEventListener("click", () => openMovementDrawer());
    document.getElementById("stock-search").addEventListener("input", (event) => { view.dataset.search = event.target.value; renderStocks(); });
    document.getElementById("stock-family").addEventListener("change", (event) => { view.dataset.family = event.target.value; renderStocks(); });
    document.getElementById("stock-alert").addEventListener("change", (event) => { view.dataset.alert = event.target.value; renderStocks(); });
    view.querySelectorAll("[data-move]").forEach((btn) => btn.addEventListener("click", () => openMovementDrawer(btn.dataset.move)));
    view.querySelectorAll("[data-threshold]").forEach((btn) => btn.addEventListener("click", () => adjustThreshold(btn.dataset.threshold)));
  };
})();
