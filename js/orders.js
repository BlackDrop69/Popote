(function () {
  function lineFields(order = { lines: [] }) {
    const lines = order.lines.length ? order.lines : [{ productId: APP.state.products[0]?.id, quantity: 1 }];
    return lines.map((line) => `
      <div class="order-line inline-grid">
        <div class="form-row">
          <label>Produit</label>
          <select class="select order-product">${APP.state.products.map((product) => `<option value="${product.id}" ${line.productId === product.id ? "selected" : ""}>${product.name} - ${APP.money(product.price)}/${product.unit}</option>`).join("")}</select>
        </div>
        <div class="inline-grid">
          <div class="form-row"><label>Quantite</label><input class="input order-quantity" type="number" step="0.001" value="${line.quantity || 1}"></div>
          <button type="button" class="btn ghost remove-order-line">Retirer</button>
        </div>
      </div>
    `).join("");
  }

  function collectLines() {
    return [...document.querySelectorAll(".order-line")].map((row) => ({
      productId: row.querySelector(".order-product").value,
      quantity: Number(row.querySelector(".order-quantity").value || 0)
    })).filter((line) => line.productId && line.quantity > 0);
  }

  window.openOrderDrawer = function openOrderDrawer(orderId) {
    const order = orderId ? APP.byId(APP.state.orders, orderId) : null;
    UI.openDrawer(
      order ? "Modifier commande" : "Creer commande fournisseur",
      `
        <form id="order-form" class="form-grid">
          <input type="hidden" name="id" value="${order?.id || ""}">
          <div class="inline-grid">
            <div class="form-row"><label>Fournisseur</label><select class="select" name="supplierId">${APP.state.suppliers.map((s) => `<option value="${s.id}" ${order?.supplierId === s.id ? "selected" : ""}>${s.name}</option>`).join("")}</select></div>
            <div class="form-row"><label>Date prevue</label><input class="input" name="expectedAt" type="text" placeholder="JJ-MM-AAAA" value="${APP.date(order?.expectedAt || APP.iso(1))}"></div>
          </div>
          <div class="form-row"><label>Statut</label><select class="select" name="status">${["brouillon", "envoyee", "recue", "ecart"].map((status) => `<option ${order?.status === status ? "selected" : ""}>${status}</option>`).join("")}</select></div>
          <div class="form-row"><label>Lignes</label><div id="order-lines" class="form-grid">${lineFields(order || { lines: [] })}</div></div>
          <button type="button" class="btn ghost" id="add-order-line">Ajouter produit</button>
          <div class="dropzone">Bon de commande exportable en PDF apres enregistrement.</div>
        </form>
      `,
      `<button class="btn ghost" data-close-drawer>Annuler</button><button class="btn primary" id="save-order">Enregistrer</button>`
    );
    document.getElementById("add-order-line").addEventListener("click", () => {
      document.getElementById("order-lines").insertAdjacentHTML("beforeend", lineFields({ lines: [{ productId: APP.state.products[0]?.id, quantity: 1 }] }));
    });
    document.getElementById("order-lines").addEventListener("click", (event) => {
      if (event.target.classList.contains("remove-order-line")) event.target.closest(".order-line").remove();
    });
    document.getElementById("save-order").addEventListener("click", () => {
      const data = UI.readForm(document.getElementById("order-form"));
      const payload = { id: data.id || APP.uid("ord"), supplierId: data.supplierId, expectedAt: APP.toIsoDate(data.expectedAt), status: data.status, lines: collectLines() };
      const index = APP.state.orders.findIndex((item) => item.id === payload.id);
      if (index >= 0) APP.state.orders[index] = payload;
      else APP.state.orders.push(payload);
      APP.save();
      UI.closeDrawer();
      UI.toast("Commande fournisseur enregistree.");
      APP.renderActive();
    });
  };

  function viewOrder(orderId) {
    const order = APP.byId(APP.state.orders, orderId);
    UI.openDrawer(
      `Commande ${APP.supplierName(order.supplierId)}`,
      `
        <div class="list-item"><div><strong>${APP.supplierName(order.supplierId)}</strong><p class="subtle">Livraison prevue le ${APP.date(order.expectedAt)}</p></div>${UI.badge(order.status)}</div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Produit</th><th>Quantite</th><th>Prix</th><th>Total</th></tr></thead>
            <tbody>${order.lines.map((line) => {
              const product = APP.product(line.productId);
              return `<tr><td>${product?.name || "-"}</td><td>${APP.number(line.quantity, 3)} ${product?.unit || ""}</td><td>${APP.money(product?.price || 0)}</td><td>${APP.money((product?.price || 0) * line.quantity)}</td></tr>`;
            }).join("")}</tbody>
          </table>
        </div>
        <div class="list-item"><strong>Total estime</strong><strong>${APP.money(APP.orderTotal(order))}</strong></div>
      `,
      `<button class="btn ghost" id="export-order-detail">Exporter PDF</button><button class="btn ghost" data-close-drawer>Fermer</button><button class="btn primary" id="receive-order-detail">Receptionner</button>`
    );
    document.getElementById("export-order-detail").addEventListener("click", () => exportOrderPdf(orderId));
    document.getElementById("receive-order-detail").addEventListener("click", () => receive(orderId));
  }

  function exportOrderPdf(orderId) {
    const order = APP.byId(APP.state.orders, orderId);
    UI.exportPdf(
      `Bon de commande - ${APP.supplierName(order.supplierId)}`,
      `
        <p><strong>Fournisseur:</strong> ${APP.supplierName(order.supplierId)}</p>
        <p><strong>Date prevue:</strong> ${APP.date(order.expectedAt)}</p>
        <p><strong>Statut:</strong> ${order.status}</p>
        <table>
          <thead><tr><th>Produit</th><th>Quantite</th><th>Prix HT</th><th>Total HT</th></tr></thead>
          <tbody>${order.lines.map((line) => {
            const product = APP.product(line.productId);
            return `<tr><td>${product?.name || "-"}</td><td>${APP.number(line.quantity, 3)} ${product?.unit || ""}</td><td>${APP.money(product?.price || 0)}</td><td>${APP.money((product?.price || 0) * line.quantity)}</td></tr>`;
          }).join("")}</tbody>
        </table>
        <h2>Total estime: ${APP.money(APP.orderTotal(order))}</h2>
      `
    );
  }

  function receive(orderId) {
    APP.receiveOrder(orderId);
    UI.closeDrawer();
    UI.toast("Commande receptionnee, stock mis a jour.");
    APP.renderActive();
  }

  function deleteOrder(orderId) {
    if (!UI.confirmAction("Supprimer cette commande ?")) return;
    APP.state.orders = APP.state.orders.filter((order) => order.id !== orderId);
    APP.save();
    UI.toast("Commande supprimee.");
    renderOrders();
  }

  window.renderOrders = function renderOrders() {
    const view = document.getElementById("view-orders");
    const supplier = view.dataset.supplier || "";
    const status = view.dataset.status || "";
    const orders = APP.state.orders.filter((order) => (!supplier || order.supplierId === supplier) && (!status || order.status === status));

    view.innerHTML = `
      <div class="view-header">
        <div>
          <p class="eyebrow">Approvisionnements</p>
          <h1>Commandes fournisseurs</h1>
          <p class="subtle">Creation, bon de commande exportable et reception avec mise a jour du stock.</p>
        </div>
        <button class="btn primary" id="add-order">Creer commande</button>
      </div>
      <div class="toolbar">
        <div class="filter-row">
          <select class="select" id="order-supplier"><option value="">Tous fournisseurs</option>${APP.state.suppliers.map((s) => `<option value="${s.id}" ${supplier === s.id ? "selected" : ""}>${s.name}</option>`).join("")}</select>
          <select class="select" id="order-status"><option value="">Tous statuts</option>${["brouillon", "envoyee", "recue", "ecart"].map((item) => `<option ${status === item ? "selected" : ""}>${item}</option>`).join("")}</select>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Fournisseur</th><th>Date prevue</th><th>Montant estime</th><th>Statut</th><th>Lignes</th><th></th></tr></thead>
          <tbody>
            ${orders.map((order) => `
              <tr>
                <td><strong>${APP.supplierName(order.supplierId)}</strong></td>
                <td>${APP.date(order.expectedAt)}</td>
                <td>${APP.money(APP.orderTotal(order))}</td>
                <td>${UI.badge(order.status)}</td>
                <td>${order.lines.length}</td>
                <td><div class="row-actions"><button class="icon-btn" data-view="${order.id}" title="Voir">oeil</button><button class="icon-btn" data-export-order="${order.id}" title="PDF">PDF</button><button class="icon-btn" data-edit="${order.id}" title="Modifier">...</button><button class="icon-btn" data-receive="${order.id}" title="Recevoir">ok</button><button class="icon-btn" data-delete="${order.id}" title="Supprimer">x</button></div></td>
              </tr>`).join("")}
          </tbody>
        </table>
      </div>
    `;
    if (!orders.length) view.querySelector("tbody").innerHTML = `<tr><td colspan="6">${UI.emptyState("Aucune commande", "Creez une commande ou ajustez les filtres.")}</td></tr>`;
    document.getElementById("add-order").addEventListener("click", () => openOrderDrawer());
    document.getElementById("order-supplier").addEventListener("change", (event) => { view.dataset.supplier = event.target.value; renderOrders(); });
    document.getElementById("order-status").addEventListener("change", (event) => { view.dataset.status = event.target.value; renderOrders(); });
    view.querySelectorAll("[data-view]").forEach((btn) => btn.addEventListener("click", () => viewOrder(btn.dataset.view)));
    view.querySelectorAll("[data-export-order]").forEach((btn) => btn.addEventListener("click", () => exportOrderPdf(btn.dataset.exportOrder)));
    view.querySelectorAll("[data-edit]").forEach((btn) => btn.addEventListener("click", () => openOrderDrawer(btn.dataset.edit)));
    view.querySelectorAll("[data-receive]").forEach((btn) => btn.addEventListener("click", () => receive(btn.dataset.receive)));
    view.querySelectorAll("[data-delete]").forEach((btn) => btn.addEventListener("click", () => deleteOrder(btn.dataset.delete)));
  };
})();
