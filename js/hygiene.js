(function () {
  window.openTemperatureDrawer = function openTemperatureDrawer() {
    UI.openDrawer(
      "Saisir une temperature",
      `
        <form id="temperature-form" class="form-grid">
          <div class="inline-grid">
            <div class="form-row"><label>Zone</label><input class="input" name="zone" value="Frigo positif 2"></div>
            <div class="form-row"><label>Type</label><select class="select" name="type"><option value="froid positif">froid positif</option><option value="froid negatif">froid negatif</option><option value="chaud">chaud</option></select></div>
          </div>
          <div class="inline-grid">
            <div class="form-row"><label>Valeur C</label><input class="input" name="value" type="number" step="0.1" required></div>
            <div class="form-row"><label>Date</label><input class="input" name="date" type="text" placeholder="JJ-MM-AAAA" value="${APP.date(APP.iso(0))}"></div>
          </div>
          <div class="inline-grid">
            <div class="form-row"><label>Minimum</label><input class="input" name="min" type="number" step="0.1" value="0"></div>
            <div class="form-row"><label>Maximum</label><input class="input" name="max" type="number" step="0.1" value="4"></div>
          </div>
        </form>
      `,
      `<button class="btn ghost" id="simulate-probe">Releve sonde</button><button class="btn primary" id="save-temperature">Enregistrer</button>`
    );
    document.getElementById("simulate-probe").addEventListener("click", () => {
      const form = document.getElementById("temperature-form");
      form.elements.value.value = (Math.random() * 5).toFixed(1);
      UI.toast("Releve sonde prepare.");
    });
    document.getElementById("save-temperature").addEventListener("click", () => {
      const data = UI.readForm(document.getElementById("temperature-form"));
      APP.state.hygiene.temperatures.unshift({ id: APP.uid("tmp"), zone: data.zone, type: data.type, value: Number(data.value), min: Number(data.min), max: Number(data.max), date: APP.toIsoDate(data.date) });
      APP.save();
      UI.closeDrawer();
      UI.toast("Temperature enregistree.");
      APP.renderActive();
    });
  };

  function openDlcDrawer() {
    UI.openDrawer(
      "Creer une etiquette DLC",
      `
        <form id="dlc-form" class="form-grid">
          <div class="form-row"><label>Produit prepare</label><input class="input" name="name" value="Preparation du jour"></div>
          <div class="inline-grid">
            <div class="form-row"><label>Date production</label><input class="input" name="producedAt" type="text" placeholder="JJ-MM-AAAA" value="${APP.date(APP.iso(0))}"></div>
            <div class="form-row"><label>DLC</label><input class="input" name="dlc" type="text" placeholder="JJ-MM-AAAA" value="${APP.date(APP.iso(3))}"></div>
          </div>
          <div class="form-row"><label>Lot</label><input class="input" name="lot" value="LOT-${Date.now().toString().slice(-4)}"></div>
        </form>
      `,
      `<button class="btn ghost" data-close-drawer>Annuler</button><button class="btn primary" id="save-dlc">Enregistrer</button>`
    );
    document.getElementById("save-dlc").addEventListener("click", () => {
      const data = UI.readForm(document.getElementById("dlc-form"));
      APP.state.hygiene.dlcItems.unshift({ id: APP.uid("dlc"), name: data.name, producedAt: APP.toIsoDate(data.producedAt), dlc: APP.toIsoDate(data.dlc), lot: data.lot });
      APP.save();
      UI.closeDrawer();
      UI.toast("Etiquette DLC creee.");
      renderHygiene();
    });
  }

  function openReceptionDrawer() {
    UI.openDrawer(
      "Reception marchandises",
      `
        <form id="reception-form" class="form-grid">
          <div class="inline-grid">
            <div class="form-row"><label>Fournisseur</label><select class="select" name="supplierId">${APP.state.suppliers.map((s) => `<option value="${s.id}">${s.name}</option>`).join("")}</select></div>
            <div class="form-row"><label>Date</label><input class="input" name="date" type="text" placeholder="JJ-MM-AAAA" value="${APP.date(APP.iso(0))}"></div>
          </div>
          <div class="inline-grid">
            <div class="form-row"><label>Produit</label><select class="select" name="productId">${APP.state.products.map((p) => `<option value="${p.id}">${p.name}</option>`).join("")}</select></div>
            <div class="form-row"><label>Quantite recue</label><input class="input" name="quantity" type="number" step="0.001" value="1"></div>
          </div>
          <div class="inline-grid">
            <div class="form-row"><label>Etat</label><select class="select" name="compliant"><option value="true">conforme</option><option value="false">non conforme</option></select></div>
            <div class="form-row"><label>Temperature reception</label><input class="input" name="temperature" type="number" step="0.1"></div>
          </div>
          <label class="list-item"><span>DLC verifiee</span><input name="dlcChecked" type="checkbox" checked></label>
        </form>
      `,
      `<button class="btn ghost" data-close-drawer>Annuler</button><button class="btn primary" id="save-reception">Enregistrer</button>`
    );
    document.getElementById("save-reception").addEventListener("click", () => {
      const form = document.getElementById("reception-form");
      const data = UI.readForm(form);
      APP.state.hygiene.receptions.unshift({
        id: APP.uid("rcp"),
        date: APP.toIsoDate(data.date),
        supplierId: data.supplierId,
        productId: data.productId,
        quantity: Number(data.quantity),
        compliant: data.compliant === "true",
        dlcChecked: form.dlcChecked.checked,
        temperature: data.temperature
      });
      if (data.compliant === "true") APP.applyStockMovement(data.productId, "entree", data.quantity, "Reception HACCP");
      APP.save();
      UI.closeDrawer();
      UI.toast("Reception enregistree.");
      renderHygiene();
    });
  }

  function openTraceDrawer() {
    const trace = APP.state.hygiene.traces[0];
    if (!trace) {
      UI.openDrawer(
        "Scan etiquette",
        UI.emptyState("Aucune trace", "Importez une etiquette produit ou un bon de livraison pour creer une trace."),
        `<button class="btn primary" data-close-drawer>Fermer</button>`
      );
      return;
    }
    UI.openDrawer(
      "Scan etiquette",
      `
        <div class="list-item"><div><strong>Lot ${trace.lot}</strong><p class="subtle">${APP.product(trace.productId)?.name || ""}</p></div>${UI.badge("conforme")}</div>
        <div class="grid">
          <div class="list-item"><strong>Fournisseur</strong><span>${APP.supplierName(trace.supplierId)}</span></div>
          <div class="list-item"><strong>Producteur</strong><span>${trace.producer}</span></div>
          <div class="list-item"><strong>Origine</strong><span>${trace.origin}</span></div>
          <div class="list-item"><strong>Allergenes</strong><span>${(APP.product(trace.productId)?.allergens || []).join(", ") || "-"}</span></div>
          <div class="list-item"><strong>Historique</strong><span>${trace.history}</span></div>
        </div>
      `,
      `<button class="btn primary" data-close-drawer>Fermer</button>`
    );
  }

  function validateCleaning(taskId) {
    const task = APP.byId(APP.state.hygiene.cleaning, taskId);
    if (!task) return;
    task.done = true;
    task.nextDue = APP.iso(task.frequency === "Quotidien" ? 1 : task.frequency === "Hebdomadaire" ? 7 : 30);
    APP.save();
    UI.toast("Tache de nettoyage validee.");
    renderHygiene();
  }

  function deleteDlc(id) {
    APP.state.hygiene.dlcItems = APP.state.hygiene.dlcItems.filter((item) => item.id !== id);
    APP.save();
    UI.toast("Etiquette retiree.");
    renderHygiene();
  }

  function exportDlcPdf(id) {
    const items = id ? APP.state.hygiene.dlcItems.filter((item) => item.id === id) : APP.state.hygiene.dlcItems;
    UI.exportPdf(
      id ? "Etiquette DLC" : "Etiquettes DLC",
      `<div class="label-grid">${items.map((item) => `
        <div class="label">
          <h2>${item.name}</h2>
          <p><strong>Lot:</strong> ${item.lot}</p>
          <p><strong>Production:</strong> ${APP.date(item.producedAt)}</p>
          <p><strong>DLC:</strong> ${APP.date(item.dlc)}</p>
          <p class="muted">A conserver selon protocole HACCP.</p>
        </div>
      `).join("")}</div>`
    );
  }

  window.renderHygiene = function renderHygiene() {
    const view = document.getElementById("view-hygiene");
    view.innerHTML = `
      <div class="view-header">
        <div>
          <p class="eyebrow">Conformite</p>
          <h1>Hygiene / HACCP</h1>
          <p class="subtle">Temperatures, DLC, tracabilite, receptions et plan de nettoyage.</p>
        </div>
        <div class="filter-row">
          <button class="btn primary" id="add-temperature">Saisir temperature</button>
          <button class="btn ghost" id="scan-label">Scan etiquette</button>
        </div>
      </div>

      <div class="grid two">
        <section class="card">
          <div class="toolbar"><h2>Temperatures</h2><button class="btn ghost" id="simulate-temperature">Releve sonde</button></div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Zone</th><th>Type</th><th>Valeur</th><th>Plage</th><th>Date</th><th>Statut</th></tr></thead>
              <tbody>${APP.state.hygiene.temperatures.map((item) => `<tr><td><strong>${item.zone}</strong></td><td>${item.type}</td><td>${APP.number(item.value)} C</td><td>${APP.number(item.min)} / ${APP.number(item.max)} C</td><td>${APP.date(item.date)}</td><td>${UI.badge(APP.temperatureStatus(item))}</td></tr>`).join("")}</tbody>
            </table>
          </div>
        </section>

        <section class="card">
          <div class="toolbar"><h2>DLC / etiquettes</h2><div class="filter-row"><button class="btn ghost" id="export-all-dlc">Exporter PDF</button><button class="btn ghost" id="add-dlc">Nouvelle etiquette</button></div></div>
          <div class="clean-list">
            ${APP.state.hygiene.dlcItems.map((item) => `
              <div class="list-item">
                <div><strong>${item.name}</strong><p class="subtle">Lot ${item.lot} - production ${APP.date(item.producedAt)} - DLC ${APP.date(item.dlc)}</p></div>
                <div class="row-actions">${UI.badge(APP.dlcStatus(item.dlc))}<button class="icon-btn" data-print="${item.id}" title="Exporter PDF">PDF</button><button class="icon-btn" data-delete-dlc="${item.id}" title="Supprimer">x</button></div>
              </div>`).join("")}
          </div>
        </section>
      </div>

      <div class="grid two section-gap">
        <section class="card">
          <div class="toolbar"><h2>Reception marchandises</h2><button class="btn ghost" id="add-reception">Nouvelle reception</button></div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Date</th><th>Fournisseur</th><th>Produit</th><th>Quantite</th><th>Etat</th><th>DLC</th><th>Temp.</th></tr></thead>
              <tbody>${APP.state.hygiene.receptions.map((item) => `<tr><td>${APP.date(item.date)}</td><td>${APP.supplierName(item.supplierId)}</td><td>${APP.product(item.productId)?.name || "-"}</td><td>${APP.number(item.quantity, 3)}</td><td>${UI.badge(item.compliant ? "conforme" : "non conforme")}</td><td>${item.dlcChecked ? "verifiee" : "a verifier"}</td><td>${item.temperature || "-"}</td></tr>`).join("")}</tbody>
            </table>
          </div>
        </section>

        <section class="card">
          <h2>Tracabilite</h2>
          <div class="clean-list">
            ${APP.state.hygiene.traces.map((trace) => `<div class="list-item"><div><strong>Lot ${trace.lot}</strong><p class="subtle">${APP.product(trace.productId)?.name || "-"} - ${trace.origin} - ${trace.producer}</p></div>${UI.badge("conforme")}</div>`).join("")}
          </div>
          <div class="dropzone haccp-dropzone" id="haccp-dropzone">Glissez une etiquette produit ou un bon de livraison ici.</div>
        </section>
      </div>

      <section class="card section-gap">
        <h2>Plan de nettoyage</h2>
        <div class="clean-list">
          ${APP.state.hygiene.cleaning.map((task) => {
            const status = APP.cleaningStatus(task);
            return `<div class="list-item">
              <div><strong>${task.task}</strong><p class="subtle">${task.owner} - ${task.frequency} - prochaine echeance ${APP.date(task.nextDue)}</p></div>
              <div class="row-actions">${UI.badge(status)}<button class="btn ghost" data-clean="${task.id}">Valider</button></div>
            </div>`;
          }).join("")}
        </div>
      </section>
    `;

    document.getElementById("add-temperature").addEventListener("click", () => openTemperatureDrawer());
    document.getElementById("simulate-temperature").addEventListener("click", () => {
      APP.state.hygiene.temperatures.unshift({ id: APP.uid("tmp"), zone: "Sonde connectee", type: "froid positif", value: Number((Math.random() * 6).toFixed(1)), min: 0, max: 4, date: APP.iso(0) });
      APP.save();
      UI.toast("Releve sonde ajoute.");
      renderHygiene();
    });
    document.getElementById("add-dlc").addEventListener("click", () => openDlcDrawer());
    document.getElementById("export-all-dlc").addEventListener("click", () => exportDlcPdf());
    document.getElementById("add-reception").addEventListener("click", () => openReceptionDrawer());
    document.getElementById("scan-label").addEventListener("click", () => openTraceDrawer());
    view.querySelectorAll("[data-clean]").forEach((btn) => btn.addEventListener("click", () => validateCleaning(btn.dataset.clean)));
    view.querySelectorAll("[data-print]").forEach((btn) => btn.addEventListener("click", () => exportDlcPdf(btn.dataset.print)));
    view.querySelectorAll("[data-delete-dlc]").forEach((btn) => btn.addEventListener("click", () => deleteDlc(btn.dataset.deleteDlc)));
    UI.bindDropzone("#haccp-dropzone", () => {
      APP.state.hygiene.traces.unshift({ id: APP.uid("tra"), lot: `SCAN-${Date.now().toString().slice(-4)}`, productId: APP.state.products[0]?.id || "", supplierId: APP.state.suppliers[0]?.id || "", producer: "Import etiquette", origin: "", history: "Scan ajoute au registre" });
      APP.save();
      UI.toast("Etiquette scannee, tracabilite ajoutee.");
      renderHygiene();
    });
  };
})();
