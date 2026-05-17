(function () {
  function closeDrawer() {
    const root = document.getElementById("drawer-root");
    root.classList.remove("open");
    root.setAttribute("aria-hidden", "true");
    root.innerHTML = "";
  }

  function openDrawer(title, body, footer = "") {
    const root = document.getElementById("drawer-root");
    root.innerHTML = `
      <div class="scrim" data-close-drawer></div>
      <aside class="drawer" role="dialog" aria-modal="true" aria-label="${title}">
        <div class="drawer-header">
          <div>
            <p class="eyebrow">Edition rapide</p>
            <h2>${title}</h2>
          </div>
          <button class="icon-btn" data-close-drawer title="Fermer">x</button>
        </div>
        <div class="drawer-body">${body}</div>
        ${footer ? `<div class="drawer-footer">${footer}</div>` : ""}
      </aside>
    `;
    root.classList.add("open");
    root.setAttribute("aria-hidden", "false");
    root.querySelectorAll("[data-close-drawer]").forEach((el) => el.addEventListener("click", closeDrawer));
    makeSortableTables(root);
  }

  function toast(message) {
    const root = document.getElementById("toast-root");
    const item = document.createElement("div");
    item.className = "toast";
    item.textContent = message;
    root.appendChild(item);
    setTimeout(() => item.remove(), 3200);
  }

  function closeModal() {
    const root = document.getElementById("modal-root");
    root.classList.remove("open");
    root.setAttribute("aria-hidden", "true");
    root.innerHTML = "";
  }

  function openModal(title, body, footer = "") {
    const root = document.getElementById("modal-root");
    const modalClass = body.includes("recipe-builder") ? "modal-card builder-modal" : body.includes("technical-sheet") ? "modal-card technical-modal" : "modal-card";
    root.innerHTML = `
      <div class="scrim" data-close-modal></div>
      <section class="${modalClass}" role="dialog" aria-modal="true" aria-label="${title}">
        <div class="modal-header">
          <div>
            <p class="eyebrow">Detail</p>
            <h2>${title}</h2>
          </div>
          <button class="icon-btn" data-close-modal title="Fermer">x</button>
        </div>
        <div class="modal-body">${body}</div>
        ${footer ? `<div class="modal-footer">${footer}</div>` : ""}
      </section>
    `;
    root.classList.add("open");
    root.setAttribute("aria-hidden", "false");
    root.querySelectorAll("[data-close-modal]").forEach((el) => el.addEventListener("click", closeModal));
    makeSortableTables(root);
  }

  function confirmAction(message) {
    return window.confirm(message);
  }

  function badge(status) {
    const normalized = String(status || "").toLowerCase().replace(/\s+/g, "-");
    const label = String(status || "A verifier");
    const css = normalized
      .replace("dlc-proche", "bientot")
      .replace("ok", "ok")
      .replace("hors-plage", "hors")
      .replace("non-conforme", "danger")
      .replace("a-verifier", "warning")
      .replace("prix-fournisseur-en-hausse", "warning")
      .replace("dlc-a-valoriser", "warning")
      .replace("fiche-recette-rentable", "ok")
      .replace("fiche-technique-rentable", "ok")
      .replace("a-faire", "info");
    return `<span class="badge ${css}">${label}</span>`;
  }

  function emptyState(title, text) {
    return `<div class="empty-state"><h3>${title}</h3><p>${text}</p></div>`;
  }

  function bindDropzone(selectorOrElement, callback) {
    const zone = typeof selectorOrElement === "string" ? document.querySelector(selectorOrElement) : selectorOrElement;
    if (!zone) return;
    ["dragenter", "dragover"].forEach((eventName) => {
      zone.addEventListener(eventName, (event) => {
        event.preventDefault();
        zone.classList.add("dragover");
      });
    });
    ["dragleave", "drop"].forEach((eventName) => {
      zone.addEventListener(eventName, (event) => {
        event.preventDefault();
        zone.classList.remove("dragover");
      });
    });
    zone.addEventListener("drop", (event) => {
      callback(event.dataTransfer.files);
    });
  }

  function readForm(form) {
    return Object.fromEntries(new FormData(form).entries());
  }

  function parseSortableValue(value) {
    const text = String(value || "").trim();
    if (!text || text === "-") return { type: "empty", value: "" };

    const dateMatch = text.match(/^(\d{2})-(\d{2})-(\d{4})$/);
    if (dateMatch) {
      const [, day, month, year] = dateMatch;
      return { type: "date", value: new Date(`${year}-${month}-${day}T00:00:00`).getTime() };
    }

    const compact = text
      .replace(/\s/g, "")
      .replace("€", "")
      .replace("%", "")
      .replace(",", ".")
      .replace(/[^\d.-]/g, "");
    if (compact && !Number.isNaN(Number(compact)) && /\d/.test(compact)) {
      return { type: "number", value: Number(compact) };
    }

    return { type: "text", value: text.toLocaleLowerCase("fr-FR") };
  }

  function detectColumnType(rows, index) {
    const found = rows
      .map((row) => parseSortableValue(row.cells[index]?.textContent || ""))
      .find((item) => item.type !== "empty");
    return found?.type || "text";
  }

  function sortTable(table, index, direction) {
    const tbody = table.tBodies[0];
    if (!tbody) return;
    const rows = [...tbody.rows];
    rows.sort((a, b) => {
      const first = parseSortableValue(a.cells[index]?.textContent || "");
      const second = parseSortableValue(b.cells[index]?.textContent || "");
      if (first.type === "empty") return 1;
      if (second.type === "empty") return -1;
      if (first.value > second.value) return direction === "asc" ? 1 : -1;
      if (first.value < second.value) return direction === "asc" ? -1 : 1;
      return 0;
    });
    rows.forEach((row) => tbody.appendChild(row));
  }

  function makeSortableTables(root = document) {
    const tables = root instanceof HTMLTableElement ? [root] : [...root.querySelectorAll?.("table") || []];
    tables.forEach((table) => {
      if (table.dataset.noSort === "true" || table.closest(".technical-sheet")) return;
      if (table.dataset.sortReady === "true") return;
      const headers = [...(table.tHead?.rows[0]?.cells || [])];
      const rows = [...(table.tBodies[0]?.rows || [])];
      headers.forEach((header, index) => {
        if (!header.textContent.trim()) return;
        header.classList.add("sortable-th");
        header.setAttribute("tabindex", "0");
        header.setAttribute("role", "button");
        header.setAttribute("aria-sort", "none");
        header.title = "Trier";

        const arrow = document.createElement("span");
        arrow.className = "sort-arrow";
        arrow.textContent = "↕";
        header.appendChild(arrow);

        const activate = () => {
          const type = detectColumnType(rows, index);
          const current = header.dataset.sortDirection;
          const next = current ? (current === "asc" ? "desc" : "asc") : (type === "date" ? "desc" : "asc");
          headers.forEach((item) => {
            item.dataset.sortDirection = "";
            item.setAttribute("aria-sort", "none");
            const itemArrow = item.querySelector(".sort-arrow");
            if (itemArrow) itemArrow.textContent = "↕";
          });
          header.dataset.sortDirection = next;
          header.setAttribute("aria-sort", next === "asc" ? "ascending" : "descending");
          arrow.textContent = next === "asc" ? "↑" : "↓";
          sortTable(table, index, next);
        };

        header.addEventListener("click", activate);
        header.addEventListener("keydown", (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            activate();
          }
        });
      });
      table.dataset.sortReady = "true";
    });
  }

  function exportPdf(title, body, options = {}) {
    const company = window.APP?.state?.company || { name: "Entreprise", address: "", city: "" };
    const pageSize = options.landscape ? "A4 landscape" : "A4";
    const pageMargin = options.compact ? "7mm" : "14mm";
    const win = window.open("", "_blank", "width=980,height=720");
    if (!win) {
      toast("Le navigateur a bloque la fenetre PDF.");
      return;
    }
    win.document.write(`
      <!doctype html>
      <html lang="fr">
        <head>
          <meta charset="utf-8">
          <title>${title}</title>
          <style>
            @page { size: ${pageSize}; margin: ${pageMargin}; }
            body { font-family: system-ui, -apple-system, BlinkMacSystemFont, "Inter", Arial, sans-serif; color: #1d1d1f; margin: 0; }
            header { display: flex; justify-content: space-between; gap: 20px; border-bottom: 1px solid #d9dce2; padding-bottom: 14px; margin-bottom: 18px; }
            h1 { font-size: 25px; margin: 0 0 6px; }
            h2 { font-size: 17px; margin: 20px 0 8px; }
            p { margin: 0 0 6px; color: #555960; }
            table { width: 100%; border-collapse: collapse; margin-top: 10px; }
            th, td { text-align: left; border-bottom: 1px solid #e4e6eb; padding: 9px 8px; font-size: 12px; }
            th { color: #6e6e73; text-transform: uppercase; font-size: 10px; }
            .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin: 14px 0; }
            .box { border: 1px solid #dfe2e8; border-radius: 8px; padding: 10px; }
            .label-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; }
            .label { border: 1px solid #1d1d1f; border-radius: 8px; padding: 12px; min-height: 120px; }
            .muted { color: #6e6e73; }
            .technical-sheet { color: #111; font-family: Arial, sans-serif; font-size: 10px; }
            .technical-sheet table { margin: 0; min-width: 0; }
            .sheet-grid { display: grid; grid-template-columns: repeat(30, minmax(18px, 1fr)); gap: 0; }
            .sheet-top { margin-bottom: 6px; }
            .sheet-cell { min-height: 20px; border: 1px solid #2f2f2f; padding: 4px 5px; display: flex; align-items: center; justify-content: center; text-align: center; white-space: pre-line; overflow-wrap: anywhere; }
            .sheet-title, .sheet-head, .sheet-band, .sheet-side-title, .sheet-pricing-title, .sheet-divers > div { background: #ccffcc; }
            .sheet-title { min-height: 28px; font-size: 15px; }
            .sheet-spacer { border: 0; background: transparent; }
            .sheet-note { min-height: 94px; align-items: flex-start; justify-content: flex-start; text-align: left; line-height: 1.25; }
            .sheet-service { border: 1px solid #2f2f2f; display: grid; gap: 3px; justify-content: stretch; text-align: left; align-items: start; }
            .sheet-service span { display: block; }
            .span-1 { grid-column: span 1; } .span-2 { grid-column: span 2; } .span-4 { grid-column: span 4; } .span-5 { grid-column: span 5; } .span-9 { grid-column: span 9; } .span-10 { grid-column: span 10; } .span-11 { grid-column: span 11; } .span-14 { grid-column: span 14; } .span-15 { grid-column: span 15; }
            .rows-2 { grid-row: span 2; } .rows-4 { grid-row: span 4; }
            .sheet-beige { background: #c4bd97; }
            .sheet-peach { background: #fbd4b4; }
            .sheet-blue, .blue { background: #8db3e2; }
            .sheet-body-grid { display: grid; grid-template-columns: minmax(0, 1.05fr) minmax(220px, 0.95fr); gap: 8px; }
            .sheet-table { width: 100%; border-collapse: collapse; }
            .sheet-table th, .sheet-table td { border: 1px solid #2f2f2f; padding: 4px 5px; font-size: 9px; color: #111; text-align: center; text-transform: none; }
            .sheet-table th { background: #ccffcc; font-weight: 600; }
            .sheet-table tr.alt td { background: #d8d8d8; }
            .sheet-table td:first-child, .sheet-table th:first-child { text-align: left; width: 30%; }
            .sheet-money { white-space: nowrap; }
            .sheet-pricing, .sheet-divers { margin-top: 6px; border: 1px solid #2f2f2f; }
            .sheet-pricing-title, .sheet-divers > div { padding: 5px; text-align: center; border-bottom: 1px solid #2f2f2f; font-weight: 600; }
            .sheet-price-row { display: grid; grid-template-columns: 2fr repeat(5, 1fr); min-height: 22px; }
            .sheet-price-row > * { border-right: 1px solid #2f2f2f; padding: 4px 5px; display: flex; align-items: center; justify-content: center; }
            .sheet-price-row > *:last-child { border-right: 0; }
            .sheet-divers p { min-height: 42px; color: #111; padding: 6px; margin: 0; white-space: pre-line; }
            .sheet-side { border: 1px solid #2f2f2f; display: grid; align-content: start; }
            .sheet-side-title { border-bottom: 1px solid #2f2f2f; min-height: 24px; display: grid; place-items: center; font-weight: 600; }
            .sheet-side p { min-height: 78px; border-bottom: 1px solid #2f2f2f; color: #111; margin: 0; padding: 8px; white-space: pre-line; }
            @media print {
              header { display: ${options.sheet ? "none" : "flex"}; }
              .technical-sheet { break-inside: avoid; }
            }
          </style>
        </head>
        <body>
          <header>
            <div><h1>${title}</h1><p>${window.APP?.date(new Date().toISOString().slice(0, 10)) || ""}</p></div>
            <div><strong>${company.name}</strong><p>${company.address}<br>${company.city}</p></div>
          </header>
          ${body}
        </body>
      </html>
    `);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 250);
    toast("Export PDF ouvert. Choisissez Enregistrer en PDF dans la fenetre d'impression.");
  }

  window.UI = { openDrawer, closeDrawer, openModal, closeModal, toast, confirmAction, badge, emptyState, bindDropzone, readForm, makeSortableTables, exportPdf };

  window.addEventListener("DOMContentLoaded", () => {
    makeSortableTables(document);
    const observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        mutation.addedNodes.forEach((node) => {
          if (node.nodeType === 1) makeSortableTables(node);
        });
      });
    });
    observer.observe(document.body, { childList: true, subtree: true });
  });
})();
