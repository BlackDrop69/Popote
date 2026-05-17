(function () {
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);

  function technicalDefaults(recipe = {}, index = 0) {
    const parts = Number(recipe.portions || 10);
    const ingredients = (recipe.ingredients || [])
      .map((line) => {
        const product = APP.product(line.productId);
        return product ? `${APP.number(line.quantity, 3)} ${product.unit} ${product.name}` : "";
      })
      .filter(Boolean)
      .join("\n");
    const progression = (recipe.ingredients || [])
      .map((line) => APP.product(line.productId)?.name)
      .filter(Boolean)
      .slice(0, 4)
      .join(", ");

    return {
      number: index + 1,
      createdAt: APP.iso(-30 - index * 4),
      revisedAt: APP.iso(0),
      initialPortions: parts,
      cookedPortions: parts,
      tva: 0.1,
      targetRatio: 0.3,
      contingency: 0.05,
      serviceAdvice: recipe.category === "Dessert" ? "Dressage minute, service tempere" : "Service net, assiette chaude si necessaire",
      pairing: recipe.category === "Dessert" ? "Cidre doux ou poire" : "Accord met et vins : Cidre Poire",
      productKnowledge: "Origines et fournisseurs verifies dans la mercuriale",
      calories: "",
      composition: ingredients,
      progression: progression ? `Preparer et peser ${progression}.\nRespecter la mise en place, les pertes indiquees et le refroidissement si production anticipee.` : "",
      divers: "Valoriser les parures utilisables, noter toute substitution ingredient et archiver les etiquettes de lot."
    };
  }

  function technicalData(recipe = {}) {
    const foundIndex = APP.state.recipes.findIndex((item) => item.id === recipe.id);
    const index = recipe.id && foundIndex >= 0 ? foundIndex : APP.state.recipes.length;
    return { ...technicalDefaults(recipe, index), ...(recipe.technical || {}) };
  }

  function sheetMetrics(recipe) {
    const technical = technicalData(recipe);
    const initialPortions = Math.max(Number(technical.initialPortions || recipe.portions || 1), 1);
    const cookedPortions = Math.max(Number(technical.cookedPortions || recipe.portions || 1), 1);
    const factor = cookedPortions / initialPortions;
    const rows = (recipe.ingredients || []).map((line) => {
      const product = APP.product(line.productId);
      const initialQty = Number(line.quantity || 0);
      const cookedQty = initialQty * factor;
      const lossFactor = 1 + Number(line.loss || 0) / 100;
      const costQuantity = line.portionQty ? cookedQty : cookedQty * lossFactor;
      const total = product ? costQuantity * Number(product.price || 0) : 0;
      return { line, product, initialQty, cookedQty, total };
    });
    const rawTotal = rows.reduce((sum, row) => sum + row.total, 0);
    const contingency = Number(technical.contingency || 0);
    const totalWithContingency = rawTotal * (1 + contingency);
    const costPerPortion = totalWithContingency / cookedPortions;
    const tva = Number(technical.tva || 0);
    const targetRatio = Number(technical.targetRatio || 0.3);
    const htSalePrice = Number(recipe.salePrice || 0) / (1 + tva);
    const minimumPrice = targetRatio ? (costPerPortion / targetRatio) * (1 + tva) : 0;
    const realRatio = htSalePrice ? costPerPortion / htSalePrice : 0;
    const margin = htSalePrice - costPerPortion;
    const marginRate = htSalePrice ? margin / htSalePrice : 0;
    const coefficient = costPerPortion ? Number(recipe.salePrice || 0) / costPerPortion : 0;
    const allergens = [...new Set(rows.flatMap((row) => row.product?.allergens || []))];

    return {
      technical,
      rows,
      initialPortions,
      cookedPortions,
      factor,
      rawTotal,
      contingency,
      totalWithContingency,
      costPerPortion,
      tva,
      targetRatio,
      minimumPrice,
      realRatio,
      margin,
      marginRate,
      coefficient,
      allergens
    };
  }

  function productPortionDefaults(product) {
    if (!product) return { portionQty: 100, portionUnit: "g", totalQuantity: 1 };
    const packaging = String(product.packaging || "");
    const match = packaging.match(/(\d+(?:[.,]\d+)?)\s*(kg|g|l|cl|piece|pieces|ml)/i);
    const pieceMatch = packaging.match(/(\d+(?:[.,]\d+)?)/);
    let totalQuantity = Number(product.unit === "piece" ? 1 : 1);
    if (match) {
      const amount = Number(match[1].replace(",", "."));
      const unit = match[2].toLowerCase();
      if (product.unit === "kg") totalQuantity = unit === "g" ? amount / 1000 : amount;
      else if (product.unit === "l") totalQuantity = unit === "cl" ? amount / 100 : unit === "ml" ? amount / 1000 : amount;
      else if (product.unit === "piece") totalQuantity = amount;
    } else if (product.unit === "piece" && pieceMatch) {
      totalQuantity = Number(pieceMatch[1].replace(",", "."));
    }
    if (product.family === "Viande" || product.family === "Poisson") return { portionQty: 120, portionUnit: "g", totalQuantity };
    if (product.family === "Legumes") return { portionQty: 80, portionUnit: "g", totalQuantity };
    if (product.family === "Cremerie" && product.unit === "l") return { portionQty: 3, portionUnit: "cl", totalQuantity };
    if (product.family === "Cremerie") return { portionQty: 25, portionUnit: "g", totalQuantity };
    if (product.family === "Epicerie" && product.unit === "l") return { portionQty: 2, portionUnit: "cl", totalQuantity };
    if (product.family === "Epicerie") return { portionQty: 20, portionUnit: "g", totalQuantity };
    if (product.family === "Boissons") return { portionQty: 10, portionUnit: "cl", totalQuantity };
    return { portionQty: product.unit === "piece" ? 1 : 50, portionUnit: product.unit === "piece" ? "piece" : "g", totalQuantity };
  }

  function portionUnitForProduct(product) {
    if (!product) return "g";
    if (product.unit === "kg") return "g";
    if (product.unit === "l") return "cl";
    return "piece";
  }

  function portionToProductUnit(product, portionQty, portionUnit) {
    const qty = Number(portionQty || 0);
    if (!product) return qty;
    if (product.unit === "kg" && portionUnit === "g") return qty / 1000;
    if (product.unit === "l" && portionUnit === "cl") return qty / 100;
    if (product.unit === "l" && portionUnit === "ml") return qty / 1000;
    return qty;
  }

  function productUnitToPortion(product, quantity) {
    const qty = Number(quantity || 0);
    if (!product) return qty;
    if (product.unit === "kg") return qty * 1000;
    if (product.unit === "l") return qty * 100;
    return qty;
  }

  function builderLineStats(product, totalQuantity, portionQty, portionUnit, loss) {
    const total = Math.max(Number(totalQuantity || 0), 0);
    const lossRate = Math.max(Number(loss || 0), 0) / 100;
    const portionInProductUnit = portionToProductUnit(product, portionQty, portionUnit);
    const usable = total * Math.max(0, 1 - lossRate);
    const possiblePortions = portionInProductUnit > 0 ? Math.floor(usable / portionInProductUnit) : 0;
    const totalCost = product ? total * Number(product.price || 0) : 0;
    const costPerPortion = possiblePortions > 0 ? totalCost / possiblePortions : 0;
    return { totalCost, possiblePortions, costPerPortion, portionInProductUnit };
  }

  function recipeBuilderStats(lines, tva = 0.1, targetRatio = 0.3) {
    const computed = lines.map((line) => {
      const product = APP.product(line.productId);
      return { ...line, product, ...builderLineStats(product, line.quantity, line.portionQty, line.portionUnit, line.loss) };
    });
    const possiblePortions = computed.length ? Math.min(...computed.map((line) => line.possiblePortions)) || 0 : 0;
    const totalCost = computed.reduce((sum, line) => sum + line.totalCost, 0);
    const costPerPortion = possiblePortions > 0 ? totalCost / possiblePortions : 0;
    const suggestedPrice = targetRatio ? (costPerPortion / targetRatio) * (1 + Number(tva || 0)) : 0;
    return { lines: computed, possiblePortions, totalCost, costPerPortion, suggestedPrice };
  }

  function ingredientRows(recipe = { ingredients: [] }) {
    if (!APP.state.products.length && !recipe.ingredients?.length) {
      return UI.emptyState("Aucun produit", "Ajoutez d'abord un produit dans la mercuriale.");
    }
    const lines = recipe.ingredients?.length ? recipe.ingredients : [{ productId: APP.state.products[0]?.id, quantity: 1, loss: 0 }];
    const portions = Math.max(Number(recipe.technical?.cookedPortions || recipe.portions || 10), 1);
    return lines.map((line) => {
      const product = APP.product(line.productId) || APP.state.products[0];
      const defaults = productPortionDefaults(product);
      const portionUnit = line.portionUnit || portionUnitForProduct(product);
      const portionQty = line.portionQty ?? productUnitToPortion(product, Number(line.quantity || defaults.totalQuantity) / portions);
      const totalQuantity = line.quantity ?? defaults.totalQuantity;
      const stats = builderLineStats(product, totalQuantity, portionQty, portionUnit, line.loss || 0);
      return `
        <article class="ingredient-row builder-ingredient">
          <div class="form-row ingredient-picker">
            <label>Ingredient</label>
            <select class="select ingredient-product" name="productId">
              ${APP.state.products.map((item) => `<option value="${item.id}" ${line.productId === item.id ? "selected" : ""}>${escapeHtml(item.name)} - ${APP.money(item.price)}/${escapeHtml(item.unit)}</option>`).join("")}
            </select>
          </div>
          <div class="form-row">
            <label>Quantite dispo</label>
            <div class="input-with-unit">
              <input class="input ingredient-quantity" type="number" step="0.001" value="${Number(totalQuantity || 0)}">
              <span>${escapeHtml(product?.unit || "")}</span>
            </div>
          </div>
          <div class="form-row">
            <label>Portion assiette</label>
            <div class="input-with-unit">
              <input class="input ingredient-portion" type="number" step="0.1" min="0" value="${APP.number(portionQty, 1).replace(/\s/g, "").replace(",", ".")}">
              <select class="select mini-select ingredient-portion-unit">
                ${["g", "cl", "piece"].map((unit) => `<option value="${unit}" ${portionUnit === unit ? "selected" : ""}>${unit}</option>`).join("")}
              </select>
            </div>
          </div>
          <div class="form-row">
            <label>Perte %</label>
            <input class="input ingredient-loss" type="number" step="0.1" value="${Number(line.loss || 0)}">
          </div>
          <div class="ingredient-line-result">
            <strong>${stats.possiblePortions || 0}</strong>
            <span>portions possibles</span>
            <small>${APP.money(stats.costPerPortion)} / portion</small>
          </div>
          <button type="button" class="icon-btn remove-ingredient" title="Retirer">x</button>
        </article>
      `;
    }).join("");
  }

  function technicalFormFields(recipe = {}) {
    const technical = technicalData(recipe);
    return `
      <details class="form-section" open>
        <summary>Presentation fiche technique</summary>
        <div class="inline-grid">
          <div class="form-row"><label>N°</label><input class="input" name="technicalNumber" value="${escapeHtml(technical.number)}"></div>
          <div class="form-row"><label>Date creation</label><input class="input" name="createdAt" placeholder="JJ-MM-AAAA" value="${APP.date(technical.createdAt)}"></div>
        </div>
        <div class="inline-grid">
          <div class="form-row"><label>Date revision</label><input class="input" name="revisedAt" placeholder="JJ-MM-AAAA" value="${APP.date(technical.revisedAt)}"></div>
          <div class="form-row"><label>TVA</label><input class="input" name="tva" type="number" step="0.01" value="${Number(technical.tva || 0.1)}"></div>
        </div>
        <div class="inline-grid">
          <div class="form-row"><label>Parts initiales</label><input class="input" name="initialPortions" type="number" step="1" min="1" value="${Number(technical.initialPortions || recipe.portions || 1)}"></div>
          <div class="form-row"><label>Parts cuisinees</label><input class="input" name="cookedPortions" type="number" step="1" min="1" value="${Number(technical.cookedPortions || recipe.portions || 1)}"></div>
        </div>
        <div class="inline-grid">
          <div class="form-row"><label>Ratio budgete</label><input class="input" name="targetRatio" type="number" step="0.01" value="${Number(technical.targetRatio || 0.3)}"></div>
          <div class="form-row"><label>Aleas</label><input class="input" name="contingency" type="number" step="0.01" value="${Number(technical.contingency || 0.05)}"></div>
        </div>
      </details>
      <details class="form-section">
        <summary>Progression, service et divers</summary>
        <div class="form-row"><label>Composition courte</label><textarea class="textarea" name="composition">${escapeHtml(technical.composition)}</textarea></div>
        <div class="form-row"><label>Progression</label><textarea class="textarea" name="progression">${escapeHtml(technical.progression)}</textarea></div>
        <div class="form-row"><label>Conseils service</label><input class="input" name="serviceAdvice" value="${escapeHtml(technical.serviceAdvice)}"></div>
        <div class="form-row"><label>Accord met et vins</label><input class="input" name="pairing" value="${escapeHtml(technical.pairing)}"></div>
        <div class="form-row"><label>Connaissance produits</label><input class="input" name="productKnowledge" value="${escapeHtml(technical.productKnowledge)}"></div>
        <div class="form-row"><label>Calories</label><input class="input" name="calories" value="${escapeHtml(technical.calories)}"></div>
        <div class="form-row"><label>Divers</label><textarea class="textarea" name="divers">${escapeHtml(technical.divers)}</textarea></div>
      </details>
    `;
  }

  function formSeedLines(recipe = {}) {
    if (!APP.state.products.length && !recipe.ingredients?.length) return [];
    const source = recipe.ingredients?.length ? recipe.ingredients : [{ productId: APP.state.products[0]?.id, quantity: productPortionDefaults(APP.state.products[0]).totalQuantity, loss: 0 }];
    const portions = Math.max(Number(recipe.technical?.cookedPortions || recipe.portions || 10), 1);
    return source.map((line) => {
      const product = APP.product(line.productId) || APP.state.products[0];
      const defaults = productPortionDefaults(product);
      return {
        productId: line.productId || product?.id || "",
        quantity: Number(line.quantity ?? defaults.totalQuantity),
        loss: Number(line.loss || 0),
        portionQty: Number(line.portionQty ?? productUnitToPortion(product, Number(line.quantity ?? defaults.totalQuantity) / portions)),
        portionUnit: line.portionUnit || portionUnitForProduct(product)
      };
    });
  }

  function recipeForm(recipe = {}) {
    const technical = technicalData(recipe);
    const stats = recipeBuilderStats(formSeedLines(recipe), technical.tva, technical.targetRatio);
    return `
      <form id="recipe-form" class="recipe-builder" data-price-touched="${recipe.id ? "true" : "false"}">
        <input type="hidden" name="id" value="${escapeHtml(recipe.id || "")}">
        <input type="hidden" name="portions" id="builder-portions-field" value="${stats.possiblePortions || recipe.portions || 1}">
        <div class="builder-layout">
          <section class="builder-main">
            <div class="builder-hero">
              <div class="form-row">
                <label>Nom du plat</label>
                <input class="input builder-title-input" name="name" required placeholder="Nom du plat" value="${escapeHtml(recipe.name || "")}">
              </div>
              <div class="inline-grid">
                <div class="form-row"><label>Categorie</label><input class="input" name="category" value="${escapeHtml(recipe.category || "Plat")}"></div>
                <div class="form-row"><label>Prix de vente TTC carte</label><input class="input" id="sale-price-input" name="salePrice" type="number" step="0.01" value="${Number(recipe.salePrice || stats.suggestedPrice || 12).toFixed(2)}"></div>
              </div>
            </div>
            <section class="builder-card">
              <div class="builder-section-head">
                <div>
                  <h3>Ingredients et portions assiette</h3>
                  <p class="subtle">Indique la quantite disponible, la portion souhaitee par assiette et la perte. Les petites bases sont pre-remplies.</p>
                </div>
                <button type="button" class="btn ghost" id="add-ingredient">Ajouter ingredient</button>
              </div>
              <div id="ingredient-list" class="ingredient-builder-list">${ingredientRows(recipe)}</div>
            </section>
            ${technicalFormFields(recipe)}
          </section>
          <aside class="builder-summary" aria-live="polite">
            <div class="builder-summary-top">
              <span class="kpi-icon">FT</span>
              <div>
                <p class="eyebrow">Calcul automatique</p>
                <h3>Synthese production</h3>
              </div>
            </div>
            <div class="metric-grid compact-builder">
              <div class="metric-card"><span class="kpi-label">Portions possibles</span><strong id="builder-portions">${stats.possiblePortions || 0}</strong></div>
              <div class="metric-card"><span class="kpi-label">Cout par portion</span><strong id="builder-cost">${APP.money(stats.costPerPortion)}</strong></div>
              <div class="metric-card"><span class="kpi-label">Prix conseille</span><strong id="builder-price">${APP.money(stats.suggestedPrice)}</strong></div>
              <div class="metric-card"><span class="kpi-label">Cout total</span><strong id="builder-total">${APP.money(stats.totalCost)}</strong></div>
            </div>
            <div class="builder-summary-note">
              <strong>Logique</strong>
              <p class="subtle">Le nombre de portions est limite par l'ingredient le plus court. Exemple : 2 kg de filet avec 120 g par assiette donne 16 portions avant pertes.</p>
            </div>
          </aside>
        </div>
      </form>
    `;
  }

  function collectIngredients() {
    return [...document.querySelectorAll(".ingredient-row")].map((row) => ({
      productId: row.querySelector(".ingredient-product").value,
      quantity: Number(row.querySelector(".ingredient-quantity").value || 0),
      loss: Number(row.querySelector(".ingredient-loss").value || 0),
      portionQty: Number(row.querySelector(".ingredient-portion").value || 0),
      portionUnit: row.querySelector(".ingredient-portion-unit").value
    })).filter((line) => line.productId && line.quantity > 0);
  }

  function refreshBuilder() {
    const form = document.getElementById("recipe-form");
    if (!form) return;
    const lines = collectIngredients();
    const tva = Number(form.elements.tva?.value || 0.1);
    const targetRatio = Number(form.elements.targetRatio?.value || 0.3);
    const stats = recipeBuilderStats(lines, tva, targetRatio);
    document.getElementById("builder-portions").textContent = stats.possiblePortions || 0;
    document.getElementById("builder-cost").textContent = APP.money(stats.costPerPortion);
    document.getElementById("builder-price").textContent = APP.money(stats.suggestedPrice);
    document.getElementById("builder-total").textContent = APP.money(stats.totalCost);
    document.getElementById("builder-portions-field").value = stats.possiblePortions || 1;
    if (form.elements.initialPortions) form.elements.initialPortions.value = stats.possiblePortions || 1;
    if (form.elements.cookedPortions) form.elements.cookedPortions.value = stats.possiblePortions || 1;

    const saleInput = document.getElementById("sale-price-input");
    if (saleInput && form.dataset.priceTouched !== "true") saleInput.value = stats.suggestedPrice ? stats.suggestedPrice.toFixed(2) : "";

    [...document.querySelectorAll(".ingredient-row")].forEach((row, index) => {
      const line = stats.lines[index];
      if (!line) return;
      const target = row.querySelector(".ingredient-line-result");
      target.innerHTML = `<strong>${line.possiblePortions || 0}</strong><span>portions possibles</span><small>${APP.money(line.costPerPortion)} / portion</small>`;
    });
  }

  function collectTechnical(data, recipe) {
    const defaults = technicalData(recipe);
    const possiblePortions = Number(data.portions || defaults.cookedPortions || 1);
    return {
      number: data.technicalNumber || defaults.number,
      createdAt: APP.toIsoDate(data.createdAt || defaults.createdAt),
      revisedAt: APP.toIsoDate(data.revisedAt || defaults.revisedAt),
      initialPortions: Number(data.initialPortions || possiblePortions || 1),
      cookedPortions: Number(data.cookedPortions || possiblePortions || 1),
      tva: Number(data.tva || defaults.tva || 0),
      targetRatio: Number(data.targetRatio || defaults.targetRatio || 0.3),
      contingency: Number(data.contingency || defaults.contingency || 0),
      composition: data.composition || defaults.composition || "",
      progression: data.progression || defaults.progression || "",
      serviceAdvice: data.serviceAdvice || defaults.serviceAdvice || "",
      pairing: data.pairing || defaults.pairing || "",
      productKnowledge: data.productKnowledge || defaults.productKnowledge || "",
      calories: data.calories || defaults.calories || "",
      divers: data.divers || defaults.divers || ""
    };
  }

  window.openRecipeDrawer = function openRecipeDrawer(recipeId) {
    const recipe = recipeId ? APP.byId(APP.state.recipes, recipeId) : null;
    UI.openModal(
      recipe ? "Modifier une fiche technique" : "Creer une fiche technique",
      recipeForm(recipe || {}),
      `<button class="btn ghost" data-close-modal>Annuler</button><button class="btn primary" id="save-recipe">Enregistrer</button>`
    );
    const form = document.getElementById("recipe-form");
    document.getElementById("add-ingredient").addEventListener("click", () => {
      document.getElementById("ingredient-list").insertAdjacentHTML("beforeend", ingredientRows({ ingredients: [{ productId: APP.state.products[0]?.id, loss: 0 }] }));
      refreshBuilder();
    });
    form.addEventListener("input", (event) => {
      if (event.target.id === "sale-price-input") form.dataset.priceTouched = "true";
      refreshBuilder();
    });
    form.addEventListener("change", (event) => {
      if (event.target.classList.contains("ingredient-product")) {
        const row = event.target.closest(".ingredient-row");
        const product = APP.product(event.target.value);
        const defaults = productPortionDefaults(product);
        row.querySelector(".ingredient-quantity").value = defaults.totalQuantity;
        row.querySelector(".ingredient-portion").value = defaults.portionQty;
        row.querySelector(".ingredient-portion-unit").value = defaults.portionUnit;
        row.querySelector(".input-with-unit span").textContent = product?.unit || "";
      }
      refreshBuilder();
    });
    document.getElementById("ingredient-list").addEventListener("click", (event) => {
      if (event.target.classList.contains("remove-ingredient")) {
        event.target.closest(".ingredient-row").remove();
        refreshBuilder();
      }
    });
    document.getElementById("save-recipe").addEventListener("click", () => {
      const data = UI.readForm(document.getElementById("recipe-form"));
      const ingredients = collectIngredients();
      const stats = recipeBuilderStats(ingredients, Number(data.tva || 0.1), Number(data.targetRatio || 0.3));
      const payload = {
        id: data.id || APP.uid("rec"),
        name: data.name,
        category: data.category,
        portions: Number(stats.possiblePortions || data.portions || 1),
        salePrice: Number(data.salePrice || 0),
        ingredients
      };
      payload.technical = collectTechnical(data, payload);
      const index = APP.state.recipes.findIndex((item) => item.id === payload.id);
      if (index >= 0) APP.state.recipes[index] = payload;
      else APP.state.recipes.push(payload);
      APP.save();
      UI.closeModal();
      UI.toast("Fiche technique enregistree.");
      APP.renderActive();
    });
    refreshBuilder();
  };

  function deleteRecipe(id) {
    if (!UI.confirmAction("Supprimer cette fiche technique ?")) return;
    APP.state.recipes = APP.state.recipes.filter((recipe) => recipe.id !== id);
    APP.save();
    UI.toast("Fiche technique supprimee.");
    renderRecipes();
  }

  function moneyCell(value) {
    return `<span class="sheet-money">${APP.money(value)}</span>`;
  }

  function percentCell(value) {
    return `<span class="sheet-money">${APP.percent(value)}</span>`;
  }

  function technicalSheet(recipe) {
    const metrics = sheetMetrics(recipe);
    const t = metrics.technical;
    const visibleRows = metrics.rows.length ? metrics.rows : [{ product: null, initialQty: 0, cookedQty: 0, total: 0, line: { loss: 0 } }];
    const filler = Array.from({ length: Math.max(0, 14 - visibleRows.length) }, () => null);
    const allRows = [...visibleRows, ...filler];
    const ingredientTotal = Math.max(metrics.rawTotal, 0.0001);
    const company = APP.state.company || {};
    const control = Number(recipe.salePrice || 0) >= metrics.minimumPrice ? "OK" : "A ajuster";

    return `
      <article class="technical-sheet">
        <div class="sheet-grid sheet-top">
          <div class="sheet-cell sheet-title span-4">Fiche technique</div>
          <div class="sheet-cell sheet-title span-10">${escapeHtml(recipe.name)}</div>
          <div class="sheet-cell sheet-spacer"></div>
          <div class="sheet-cell sheet-title span-4">Fiche technique</div>
          <div class="sheet-cell sheet-title span-11">${escapeHtml(recipe.name)}</div>

          <div class="sheet-cell sheet-head">N°</div>
          <div class="sheet-cell sheet-head span-2">Categorie</div>
          <div class="sheet-cell sheet-head span-2">Date Creation</div>
          <div class="sheet-cell sheet-head span-2">Date Revision</div>
          <div class="sheet-cell sheet-head span-2 sheet-beige">Parts Initiales</div>
          <div class="sheet-cell sheet-head span-2 sheet-peach">Parts Cuisinees</div>
          <div class="sheet-cell sheet-head sheet-blue">Ratio reel</div>
          <div class="sheet-cell sheet-head">PV Carte TTC</div>
          <div class="sheet-cell sheet-head sheet-blue">Marge Brute</div>
          <div class="sheet-cell sheet-spacer"></div>
          <div class="sheet-cell sheet-note span-5 rows-4">${escapeHtml(t.composition)}</div>
          <div class="sheet-cell sheet-note span-1 rows-4"></div>
          <div class="sheet-cell sheet-note span-9 rows-4">${escapeHtml(t.progression)}</div>

          <div class="sheet-cell rows-2">${escapeHtml(t.number)}</div>
          <div class="sheet-cell span-2 rows-2">${escapeHtml(recipe.category)}</div>
          <div class="sheet-cell span-2 rows-2">${APP.date(t.createdAt)}</div>
          <div class="sheet-cell span-2 rows-2">${APP.date(t.revisedAt)}</div>
          <div class="sheet-cell span-2 rows-2 sheet-beige">${APP.number(metrics.initialPortions, 0)}</div>
          <div class="sheet-cell span-2 rows-2 sheet-peach">${APP.number(metrics.cookedPortions, 0)}</div>
          <div class="sheet-cell rows-2 sheet-blue">${APP.percent(metrics.realRatio)}</div>
          <div class="sheet-cell rows-2">${APP.money(recipe.salePrice)}</div>
          <div class="sheet-cell rows-2 sheet-blue">${APP.money(metrics.margin)}</div>

          <div class="sheet-cell sheet-band span-14"></div>
          <div class="sheet-cell sheet-spacer"></div>
          <div class="sheet-cell span-15 sheet-service">
            <strong>Conseils service</strong>
            <span>${escapeHtml(t.serviceAdvice)}</span>
            <span>${escapeHtml(t.pairing)}</span>
            <span>${escapeHtml(t.productKnowledge)}</span>
            <span>Calories : ${escapeHtml(t.calories || "-")}</span>
            <span>Allergenes : ${metrics.allergens.length ? escapeHtml(metrics.allergens.join(", ")) : "Aucun"}</span>
          </div>
        </div>

        <div class="sheet-body-grid">
          <div>
            <table class="sheet-table" data-no-sort="true">
              <thead>
                <tr>
                  <th class="span-name">Ingredients</th>
                  <th>Unite utilisee</th>
                  <th>P.U.A.H.T</th>
                  <th class="sheet-beige">Quantite initiales</th>
                  <th class="sheet-peach">Quantite parts cuisinees</th>
                  <th>Total</th>
                  <th>% Cout</th>
                </tr>
              </thead>
              <tbody>
                ${allRows.map((row, index) => {
                  if (!row) return `<tr class="${index % 2 ? "alt" : ""}"><td></td><td></td><td></td><td></td><td></td><td>${moneyCell(0)}</td><td>${percentCell(0)}</td></tr>`;
                  return `<tr class="${index % 2 ? "" : "alt"}">
                    <td>${escapeHtml(row.product?.name || "-")}</td>
                    <td>${escapeHtml(row.product?.unit || "-")}</td>
                    <td>${moneyCell(row.product?.price || 0)}</td>
                    <td>${APP.number(row.initialQty, 3)}</td>
                    <td>${APP.number(row.cookedQty, 3)}</td>
                    <td>${moneyCell(row.total)}</td>
                    <td>${percentCell(row.total / ingredientTotal)}</td>
                  </tr>`;
                }).join("")}
              </tbody>
            </table>

            <div class="sheet-pricing">
              <div class="sheet-pricing-title">Prix minimum fixe avec le ratio cout matiere budgete</div>
              <div class="sheet-price-row"><span>Cout de revient pour</span><strong>${APP.number(metrics.cookedPortions, 0)}</strong><span>portions</span><strong>${APP.money(metrics.rawTotal)}</strong><strong>${APP.percent(1)}</strong></div>
              <div class="sheet-price-row"><span>Total cout incluant les aleas de</span><strong>${APP.percent(metrics.contingency)}</strong><strong>${APP.money(metrics.totalWithContingency)}</strong></div>
              <div class="sheet-price-row"><span>Cout matiere pour</span><strong>1</strong><span>portion</span><strong>${APP.money(metrics.costPerPortion)}</strong></div>
              <div class="sheet-price-row"><span>Prix de vente TTC</span><span>TVA</span><strong>${APP.percent(metrics.tva)}</strong><span>Ratio</span><strong>${APP.percent(metrics.targetRatio)}</strong><strong>${APP.money(metrics.minimumPrice)}</strong></div>
            </div>

            <div class="sheet-pricing marketing">
              <div class="sheet-pricing-title blue">Prix fixe par le marketing : le bon prix pour le client</div>
              <div class="sheet-price-row"><span>Prix defini sur la carte</span><strong>${APP.money(recipe.salePrice)}</strong></div>
              <div class="sheet-price-row"><span>Ratio reel</span><strong>${APP.percent(metrics.realRatio)}</strong><strong>Coeff. ${APP.number(metrics.coefficient, 2)}</strong></div>
              <div class="sheet-price-row"><span>Marge Brute</span><strong>${APP.money(metrics.margin)}</strong><strong>${APP.percent(metrics.marginRate)}</strong></div>
              <div class="sheet-price-row"><span>Controle</span><strong>${control}</strong></div>
            </div>

            <div class="sheet-divers">
              <div>DIVERS</div>
              <p>${escapeHtml(t.divers)}</p>
            </div>
          </div>

          <aside class="sheet-side">
            <div class="sheet-side-title">PROGRESSION</div>
            <p>${escapeHtml(t.progression)}</p>
            <div class="sheet-side-title">Entreprise</div>
            <p><strong>${escapeHtml(company.name || "Entreprise")}</strong><br>${escapeHtml(company.address || "-")}<br>${escapeHtml(company.city || "-")}</p>
            <div class="sheet-side-title">Synthese</div>
            <p>Prix achat unitaire ${APP.money(metrics.costPerPortion)}<br>Prix marge ${APP.money(metrics.minimumPrice)}<br>Marge ${APP.money(metrics.margin)} (${APP.percent(metrics.marginRate)})</p>
          </aside>
        </div>
      </article>
    `;
  }

  function recipePdfBody(recipe) {
    return technicalSheet(recipe);
  }

  function exportRecipePdf(recipeId) {
    const recipe = APP.byId(APP.state.recipes, recipeId);
    UI.exportPdf(`Fiche technique - ${recipe.name}`, recipePdfBody(recipe), { landscape: true, compact: true, sheet: true });
  }

  function openPriceDrawer(recipeId) {
    const recipe = APP.byId(APP.state.recipes, recipeId);
    const metrics = sheetMetrics(recipe);
    UI.openDrawer(
      "Fixer le prix de vente",
      `
        <form id="price-form" class="form-grid">
          <div class="list-item"><div><strong>${escapeHtml(recipe.name)}</strong><p class="subtle">Cout portion ${APP.money(metrics.costPerPortion)} - ratio reel ${APP.percent(metrics.realRatio)}</p></div></div>
          <div class="form-row"><label>Prix de vente TTC carte</label><input class="input" name="salePrice" type="number" step="0.01" value="${Number(recipe.salePrice || 0)}"></div>
        </form>
      `,
      `<button class="btn ghost" data-close-drawer>Annuler</button><button class="btn primary" id="save-price">Enregistrer</button>`
    );
    document.getElementById("save-price").addEventListener("click", () => {
      recipe.salePrice = Number(UI.readForm(document.getElementById("price-form")).salePrice || 0);
      APP.save();
      UI.closeDrawer();
      UI.toast("Prix de vente mis a jour.");
      renderRecipes();
    });
  }

  function detail(recipeId) {
    const recipe = APP.byId(APP.state.recipes, recipeId);
    UI.openModal(
      recipe.name,
      technicalSheet(recipe),
      `<button class="btn ghost" id="export-recipe-detail">Exporter PDF</button><button class="btn ghost" data-close-modal>Fermer</button><button class="btn primary" id="edit-recipe-detail">Modifier</button>`
    );
    document.getElementById("export-recipe-detail").addEventListener("click", () => exportRecipePdf(recipeId));
    document.getElementById("edit-recipe-detail").addEventListener("click", () => {
      UI.closeModal();
      openRecipeDrawer(recipeId);
    });
  }

  window.renderRecipes = function renderRecipes() {
    const view = document.getElementById("view-recipes");
    const search = view.dataset.search || "";
    const category = view.dataset.category || "";
    const categories = [...new Set(APP.state.recipes.map((recipe) => recipe.category))];
    const recipes = APP.state.recipes.filter((recipe) => (!search || recipe.name.toLowerCase().includes(search.toLowerCase())) && (!category || recipe.category === category));

    view.innerHTML = `
      <div class="view-header">
        <div>
          <p class="eyebrow">Rentabilite</p>
          <h1>Fiches techniques</h1>
          <p class="subtle">Un vrai format fiche technique : progression, chiffrage, prix carte, controle et divers.</p>
        </div>
        <button class="btn primary" id="add-recipe">Creer fiche technique</button>
      </div>
      <div class="toolbar">
        <div class="filter-row">
          <input class="input search" id="recipe-search" placeholder="Rechercher une fiche technique" value="${escapeHtml(search)}">
          <select class="select" id="recipe-category"><option value="">Toutes categories</option>${categories.map((name) => `<option ${category === name ? "selected" : ""}>${escapeHtml(name)}</option>`).join("")}</select>
        </div>
      </div>
      <div class="recipe-summary-grid">
        ${recipes.map((recipe) => {
          const metrics = sheetMetrics(recipe);
          return `<article class="summary-card technical-summary">
            <div><strong>${escapeHtml(recipe.name)}</strong><p class="subtle">N° ${escapeHtml(metrics.technical.number)} - ${escapeHtml(recipe.category)} - revision ${APP.date(metrics.technical.revisedAt)}</p></div>
            <div class="metric-grid">
              <div class="metric-card"><span class="kpi-label">PV carte TTC</span><strong>${APP.money(recipe.salePrice)}</strong></div>
              <div class="metric-card"><span class="kpi-label">Prix achat unitaire</span><strong>${APP.money(metrics.costPerPortion)}</strong></div>
              <div class="metric-card"><span class="kpi-label">Prix minimum marge</span><strong>${APP.money(metrics.minimumPrice)}</strong></div>
              <div class="metric-card"><span class="kpi-label">Ratio reel</span><strong>${APP.percent(metrics.realRatio)}</strong></div>
              <div class="metric-card"><span class="kpi-label">Marge brute</span><strong>${APP.money(metrics.margin)} / ${APP.percent(metrics.marginRate)}</strong></div>
            </div>
            <p class="subtle">${escapeHtml(metrics.technical.serviceAdvice)} - ${metrics.allergens.length ? `Allergenes: ${escapeHtml(metrics.allergens.join(", "))}` : "Aucun allergene renseigne"}</p>
            <div class="row-actions"><button class="btn ghost" data-edit="${recipe.id}">Modifier</button><button class="btn ghost" data-price="${recipe.id}">Prix</button><button class="btn ghost" data-view="${recipe.id}">Synthese</button><button class="btn ghost" data-export="${recipe.id}">PDF</button></div>
          </article>`;
        }).join("")}
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Fiche technique</th><th>Categorie</th><th>Revision</th><th>Parts cuisinees</th><th>Cout total</th><th>Prix achat unitaire</th><th>Prix minimum marge</th><th>PV carte TTC</th><th>Marge EUR</th><th>Marge %</th><th>Ratio reel</th><th>Allergenes</th><th></th></tr></thead>
          <tbody>
            ${recipes.map((recipe) => {
              const metrics = sheetMetrics(recipe);
              return `<tr>
                <td><strong>${escapeHtml(recipe.name)}</strong></td>
                <td>${escapeHtml(recipe.category)}</td>
                <td>${APP.date(metrics.technical.revisedAt)}</td>
                <td>${APP.number(metrics.cookedPortions, 0)}</td>
                <td>${APP.money(metrics.totalWithContingency)}</td>
                <td>${APP.money(metrics.costPerPortion)}</td>
                <td>${APP.money(metrics.minimumPrice)}</td>
                <td>${APP.money(recipe.salePrice)}</td>
                <td>${APP.money(metrics.margin)}</td>
                <td>${APP.percent(metrics.marginRate)}</td>
                <td>${UI.badge(metrics.realRatio <= metrics.targetRatio ? "OK" : "a verifier")} ${APP.percent(metrics.realRatio)}</td>
                <td>${metrics.allergens.length ? escapeHtml(metrics.allergens.join(", ")) : "-"}</td>
                <td><div class="row-actions"><button class="icon-btn" data-view="${recipe.id}" title="Voir">oeil</button><button class="icon-btn" data-price="${recipe.id}" title="Prix">prix</button><button class="icon-btn" data-export="${recipe.id}" title="PDF">PDF</button><button class="icon-btn" data-edit="${recipe.id}" title="Modifier">...</button><button class="icon-btn" data-delete="${recipe.id}" title="Supprimer">x</button></div></td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>
      </div>
    `;
    if (!recipes.length) view.querySelector("tbody").innerHTML = `<tr><td colspan="13">${UI.emptyState("Aucune fiche", "Creez une fiche technique ou modifiez les filtres.")}</td></tr>`;
    document.getElementById("add-recipe").addEventListener("click", () => openRecipeDrawer());
    document.getElementById("recipe-search").addEventListener("input", (event) => { view.dataset.search = event.target.value; renderRecipes(); });
    document.getElementById("recipe-category").addEventListener("change", (event) => { view.dataset.category = event.target.value; renderRecipes(); });
    view.querySelectorAll("[data-view]").forEach((btn) => btn.addEventListener("click", () => detail(btn.dataset.view)));
    view.querySelectorAll("[data-price]").forEach((btn) => btn.addEventListener("click", () => openPriceDrawer(btn.dataset.price)));
    view.querySelectorAll("[data-export]").forEach((btn) => btn.addEventListener("click", () => exportRecipePdf(btn.dataset.export)));
    view.querySelectorAll("[data-edit]").forEach((btn) => btn.addEventListener("click", () => openRecipeDrawer(btn.dataset.edit)));
    view.querySelectorAll("[data-delete]").forEach((btn) => btn.addEventListener("click", () => deleteRecipe(btn.dataset.delete)));
  };
})();
