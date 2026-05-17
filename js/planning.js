(function () {
  const DEFAULT_START = "09:00";
  const DEFAULT_END = "17:00";

  function daysForMode(mode) {
    const count = mode === "jour" ? 1 : mode === "mois" ? 30 : 7;
    return Array.from({ length: count }, (_, index) => APP.iso(index));
  }

  function isoFromDate(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }

  function parseHour(value) {
    const [hours, minutes] = String(value || "00:00").split(":").map(Number);
    return (hours || 0) + (minutes || 0) / 60;
  }

  function shiftHours(shift) {
    return Math.max(0, parseHour(shift.end) - parseHour(shift.start));
  }

  function shiftsFor(employeeId, days) {
    return APP.state.shifts.filter((shift) => shift.employeeId === employeeId && days.includes(shift.date));
  }

  function employeePeriodHours(employeeId, days) {
    return shiftsFor(employeeId, days).reduce((sum, shift) => sum + shiftHours(shift), 0);
  }

  function employeeDayHours(employeeId, date) {
    return APP.state.shifts
      .filter((shift) => shift.employeeId === employeeId && shift.date === date)
      .reduce((sum, shift) => sum + shiftHours(shift), 0);
  }

  function weekDaysFor(date) {
    const base = new Date(`${date}T00:00:00`);
    const day = base.getDay() || 7;
    base.setDate(base.getDate() - day + 1);
    return Array.from({ length: 7 }, (_, index) => {
      const next = new Date(base);
      next.setDate(base.getDate() + index);
      return isoFromDate(next);
    });
  }

  function overtimeBadge(employee, days) {
    const hasDailyOver = days.some((day) => employeeDayHours(employee.id, day) > 8);
    const hasWeekOver = employeePeriodHours(employee.id, weekDaysFor(APP.iso(0))) > 35;
    if (employee.overtimeAllowed && (hasDailyOver || hasWeekOver)) return UI.badge("depassement autorise");
    if (hasDailyOver || hasWeekOver) return UI.badge("depassement");
    return UI.badge("OK");
  }

  function employeeForm(employee = {}) {
    return `
      <form id="employee-form" class="form-grid">
        <input type="hidden" name="id" value="${employee.id || ""}">
        <div class="inline-grid">
          <div class="form-row"><label>Prenom</label><input class="input" name="firstName" value="${employee.firstName || ""}" required></div>
          <div class="form-row"><label>Nom</label><input class="input" name="lastName" value="${employee.lastName || ""}" required></div>
        </div>
        <div class="inline-grid">
          <div class="form-row"><label>Poste</label><input class="input" name="role" value="${employee.role || "Cuisine"}"></div>
          <div class="form-row"><label>Contrat</label><select class="select" name="contract">${["CDI", "CDD", "Extra", "Apprentissage"].map((item) => `<option ${employee.contract === item ? "selected" : ""}>${item}</option>`).join("")}</select></div>
        </div>
        <div class="inline-grid">
          <div class="form-row"><label>Taux horaire</label><input class="input" name="hourlyRate" type="number" step="0.01" value="${employee.hourlyRate || 15}"></div>
          <div class="form-row"><label>Statut</label><select class="select" name="status"><option value="actif" ${employee.status !== "parti" ? "selected" : ""}>actif</option><option value="parti" ${employee.status === "parti" ? "selected" : ""}>parti</option></select></div>
        </div>
        <div class="inline-grid">
          <div class="form-row"><label>Arrivee</label><input class="input" name="startedAt" type="text" placeholder="JJ-MM-AAAA" value="${APP.date(employee.startedAt || APP.iso(0))}"></div>
          <div class="form-row"><label>Depart</label><input class="input" name="endedAt" type="text" placeholder="JJ-MM-AAAA" value="${employee.endedAt ? APP.date(employee.endedAt) : ""}"></div>
        </div>
        <label class="list-item"><span>Depassement horaire autorise</span><input name="overtimeAllowed" type="checkbox" ${employee.overtimeAllowed ? "checked" : ""}></label>
        <div class="form-row"><label>Historique / notes</label><textarea class="textarea" name="notes">${employee.notes || ""}</textarea></div>
      </form>
    `;
  }

  function openEmployeeDrawer(employeeId) {
    const employee = employeeId ? APP.byId(APP.state.employees, employeeId) : null;
    UI.openDrawer(
      employee ? "Modifier salarie" : "Ajouter salarie",
      employeeForm(employee || {}),
      `<button class="btn ghost" data-close-drawer>Annuler</button><button class="btn primary" id="save-employee">Enregistrer</button>`
    );
    document.getElementById("save-employee").addEventListener("click", () => {
      const form = document.getElementById("employee-form");
      const data = UI.readForm(form);
      const payload = {
        id: data.id || APP.uid("emp"),
        firstName: data.firstName,
        lastName: data.lastName,
        role: data.role,
        contract: data.contract,
        hourlyRate: Number(data.hourlyRate || 0),
        status: data.status,
        startedAt: APP.toIsoDate(data.startedAt),
        endedAt: data.status === "parti" ? APP.toIsoDate(data.endedAt || APP.date(APP.iso(0))) : "",
        overtimeAllowed: form.overtimeAllowed.checked,
        notes: data.notes
      };
      const index = APP.state.employees.findIndex((item) => item.id === payload.id);
      if (index >= 0) APP.state.employees[index] = payload;
      else APP.state.employees.push(payload);
      APP.save();
      UI.closeDrawer();
      UI.toast("Salarie enregistre.");
      renderPlanning();
    });
  }

  function shiftForm(shift = {}) {
    const activeEmployees = APP.state.employees.filter((employee) => employee.status === "actif");
    return `
      <form id="shift-form" class="form-grid">
        <input type="hidden" name="id" value="${shift.id || ""}">
        <div class="form-row"><label>Salarie</label><select class="select" name="employeeId">${activeEmployees.map((employee) => `<option value="${employee.id}" ${shift.employeeId === employee.id ? "selected" : ""}>${employee.firstName} ${employee.lastName}</option>`).join("")}</select></div>
        <div class="inline-grid">
          <div class="form-row"><label>Date</label><input class="input" name="date" type="text" placeholder="JJ-MM-AAAA" value="${APP.date(shift.date || APP.iso(0))}"></div>
          <div class="form-row"><label>Poste</label><input class="input" name="station" value="${shift.station || "Production"}"></div>
        </div>
        <div class="inline-grid">
          <div class="form-row"><label>Debut</label><input class="input" name="start" type="time" value="${shift.start || DEFAULT_START}"></div>
          <div class="form-row"><label>Fin</label><input class="input" name="end" type="time" value="${shift.end || DEFAULT_END}"></div>
        </div>
        <div class="form-row"><label>Note</label><input class="input" name="note" value="${shift.note || ""}"></div>
      </form>
    `;
  }

  function canPlaceShift(employee, date, start, end, existingShiftId = "") {
    if (!employee) return { ok: false, message: "Ajoutez d'abord un salarie actif." };
    if (employee.overtimeAllowed) return { ok: true };
    const newHours = Math.max(0, parseHour(end) - parseHour(start));
    const currentDay = APP.state.shifts
      .filter((shift) => shift.id !== existingShiftId && shift.employeeId === employee.id && shift.date === date)
      .reduce((sum, shift) => sum + shiftHours(shift), 0);
    const currentWeek = APP.state.shifts
      .filter((shift) => shift.id !== existingShiftId && shift.employeeId === employee.id && weekDaysFor(date).includes(shift.date))
      .reduce((sum, shift) => sum + shiftHours(shift), 0);
    if (currentDay + newHours > 8) return { ok: false, message: "Limite de 8 h par jour atteinte. Activez le depassement dans la fiche salarie si besoin." };
    if (currentWeek + newHours > 35) return { ok: false, message: "Limite de 35 h par semaine atteinte. Activez le depassement dans la fiche salarie si besoin." };
    return { ok: true };
  }

  function saveShiftFromForm() {
    const data = UI.readForm(document.getElementById("shift-form"));
    const date = APP.toIsoDate(data.date);
    const employee = APP.byId(APP.state.employees, data.employeeId);
    const guard = canPlaceShift(employee, date, data.start, data.end, data.id);
    if (!guard.ok) {
      UI.toast(guard.message);
      return;
    }
    const payload = { id: data.id || APP.uid("shf"), employeeId: data.employeeId, date, start: data.start, end: data.end, station: data.station, note: data.note };
    const index = APP.state.shifts.findIndex((item) => item.id === payload.id);
    if (index >= 0) APP.state.shifts[index] = payload;
    else APP.state.shifts.push(payload);
    APP.save();
    UI.closeDrawer();
    UI.toast("Planning mis a jour.");
    renderPlanning();
  }

  function openShiftDrawer(shiftId, defaults = {}) {
    const shift = shiftId ? APP.byId(APP.state.shifts, shiftId) : defaults;
    UI.openDrawer(
      shiftId ? "Modifier service" : "Ajouter service",
      shiftForm(shift || {}),
      `<button class="btn ghost" data-close-drawer>Annuler</button><button class="btn primary" id="save-shift">Enregistrer</button>`
    );
    document.getElementById("save-shift").addEventListener("click", saveShiftFromForm);
  }

  function createShiftFromDrop(employeeId, date) {
    const employee = APP.byId(APP.state.employees, employeeId);
    if (!employee || employee.status !== "actif") return;
    const guard = canPlaceShift(employee, date, DEFAULT_START, DEFAULT_END);
    if (!guard.ok) {
      UI.toast(guard.message);
      return;
    }
    APP.state.shifts.push({
      id: APP.uid("shf"),
      employeeId,
      date,
      start: DEFAULT_START,
      end: DEFAULT_END,
      station: employee.role || "Production",
      note: "Ajoute par glisser-deposer"
    });
    APP.save();
    UI.toast(`${employee.firstName} planifie le ${APP.date(date)}.`);
    renderPlanning();
  }

  function deleteEmployee(id) {
    if (!UI.confirmAction("Supprimer ce salarie ?")) return;
    APP.state.employees = APP.state.employees.filter((employee) => employee.id !== id);
    APP.state.shifts = APP.state.shifts.filter((shift) => shift.employeeId !== id);
    APP.save();
    UI.toast("Salarie supprime.");
    renderPlanning();
  }

  function deleteShift(id) {
    APP.state.shifts = APP.state.shifts.filter((shift) => shift.id !== id);
    APP.save();
    UI.toast("Service retire du planning.");
    renderPlanning();
  }

  function renderEmployeeCard(employee, days) {
    const periodHours = employeePeriodHours(employee.id, days);
    const weekHours = employeePeriodHours(employee.id, weekDaysFor(APP.iso(0)));
    return `<article class="employee-card draggable-employee" draggable="${employee.status === "actif"}" data-employee-id="${employee.id}">
      <div class="employee-card-head">
        <div><strong>${employee.firstName} ${employee.lastName}</strong><p class="subtle">${employee.role} - ${employee.contract}</p></div>
        ${overtimeBadge(employee, days)}
      </div>
      <div class="metric-row"><span>Periode</span><strong>${APP.number(periodHours)} h</strong></div>
      <div class="metric-row"><span>Semaine</span><strong>${APP.number(weekHours)} / 35 h</strong></div>
      <div class="progress"><span class="${weekHours > 35 ? "level-100" : `level-${Math.max(10, Math.ceil((weekHours / 35) * 10) * 10)}`}"></span></div>
      <p class="subtle">${employee.overtimeAllowed ? "Depassement autorise" : "8 h/jour et 35 h/semaine"}</p>
      <div class="row-actions"><button class="icon-btn" data-edit-employee="${employee.id}" title="Modifier">...</button><button class="icon-btn" data-delete-employee="${employee.id}" title="Supprimer">x</button></div>
    </article>`;
  }

  function renderDayColumn(day, mode) {
    const shifts = APP.state.shifts.filter((shift) => shift.date === day);
    return `<div class="day-column drop-day ${mode === "mois" ? "compact-day" : ""}" data-day="${day}">
      <div class="week-head"><strong>${APP.date(day)}</strong><span class="subtle">${shifts.reduce((sum, shift) => sum + shiftHours(shift), 0)} h</span></div>
      ${shifts.map((shift) => {
        const employee = APP.byId(APP.state.employees, shift.employeeId);
        const daily = employeeDayHours(shift.employeeId, shift.date);
        const warning = !employee?.overtimeAllowed && daily > 8;
        return `<div class="shift-card ${warning ? "shift-warning" : ""}">
          <strong>${APP.employeeName(shift.employeeId)}</strong>
          <span>${shift.start} - ${shift.end}</span>
          <span class="subtle">${shift.station}</span>
          <div class="row-actions"><button class="icon-btn" data-edit-shift="${shift.id}" title="Modifier">...</button><button class="icon-btn" data-delete-shift="${shift.id}" title="Supprimer">x</button></div>
        </div>`;
      }).join("") || `<p class="subtle">Deposez un salarie ici</p>`}
    </div>`;
  }

  window.renderPlanning = function renderPlanning() {
    const view = document.getElementById("view-planning");
    const mode = view.dataset.mode || "semaine";
    const filter = view.dataset.employeeStatus || "actif";
    const days = daysForMode(mode);
    const employees = APP.state.employees.filter((employee) => filter === "tous" || employee.status === filter);
    const activeCount = APP.state.employees.filter((employee) => employee.status === "actif").length;
    const departedCount = APP.state.employees.filter((employee) => employee.status === "parti").length;
    const weeklyHours = APP.state.shifts
      .filter((shift) => weekDaysFor(APP.iso(0)).includes(shift.date))
      .reduce((sum, shift) => sum + shiftHours(shift), 0);

    view.innerHTML = `
      <div class="view-header">
        <div>
          <p class="eyebrow">Equipe</p>
          <h1>Planning & salaries</h1>
          <p class="subtle">Glissez un salarie sur une date. Limites: 8 h par jour et 35 h par semaine, sauf depassement autorise.</p>
        </div>
        <div class="filter-row">
          <button class="btn primary" id="add-shift">Ajouter service</button>
          <button class="btn ghost" id="add-employee">Ajouter salarie</button>
        </div>
      </div>

      <div class="grid three">
        <article class="card kpi"><span class="kpi-label">Salaries actifs</span><div class="kpi-value">${activeCount}</div><p class="kpi-foot">Equipe planifiable</p></article>
        <article class="card kpi"><span class="kpi-label">Heures semaine</span><div class="kpi-value">${APP.number(weeklyHours)} h</div><p class="kpi-foot">Objectif standard 35 h</p></article>
        <article class="card kpi"><span class="kpi-label">Historique partis</span><div class="kpi-value">${departedCount}</div><p class="kpi-foot">Conserve pour suivi RH</p></article>
      </div>

      <section class="planning-layout section-gap">
        <aside class="planning-sidebar card">
          <div class="toolbar">
            <h2>Salaries</h2>
            <select class="select" id="employee-filter"><option value="actif" ${filter === "actif" ? "selected" : ""}>Actifs</option><option value="parti" ${filter === "parti" ? "selected" : ""}>Partis</option><option value="tous" ${filter === "tous" ? "selected" : ""}>Tous</option></select>
          </div>
          <div class="employee-stack">
            ${employees.map((employee) => renderEmployeeCard(employee, days)).join("") || UI.emptyState("Aucun salarie", "Ajoutez un salarie ou changez le filtre.")}
          </div>
        </aside>

        <section class="planning-calendar card">
          <div class="week-head">
            <h2>Calendrier</h2>
            <div class="segmented">
              ${["jour", "semaine", "mois"].map((item) => `<button class="segment ${mode === item ? "active" : ""}" data-mode="${item}">${item}</button>`).join("")}
            </div>
            <button class="btn ghost" id="export-planning">Exporter PDF</button>
          </div>
          <div class="planning-board ${mode === "mois" ? "month" : mode === "jour" ? "day" : ""}">
            ${days.map((day) => renderDayColumn(day, mode)).join("")}
          </div>
        </section>
      </section>
    `;

    document.getElementById("add-shift").addEventListener("click", () => openShiftDrawer());
    document.getElementById("add-employee").addEventListener("click", () => openEmployeeDrawer());
    document.getElementById("employee-filter").addEventListener("change", (event) => {
      view.dataset.employeeStatus = event.target.value;
      renderPlanning();
    });
    view.querySelectorAll("[data-mode]").forEach((button) => button.addEventListener("click", () => {
      view.dataset.mode = button.dataset.mode;
      renderPlanning();
    }));
    document.getElementById("export-planning").addEventListener("click", () => {
      UI.exportPdf("Planning equipe", `<table><thead><tr><th>Date</th><th>Salarie</th><th>Horaires</th><th>Poste</th></tr></thead><tbody>${APP.state.shifts.map((shift) => `<tr><td>${APP.date(shift.date)}</td><td>${APP.employeeName(shift.employeeId)}</td><td>${shift.start} - ${shift.end}</td><td>${shift.station}</td></tr>`).join("")}</tbody></table>`);
    });
    view.querySelectorAll(".draggable-employee").forEach((card) => {
      card.addEventListener("dragstart", (event) => {
        event.dataTransfer.setData("text/plain", card.dataset.employeeId);
      });
    });
    view.querySelectorAll(".drop-day").forEach((column) => {
      column.addEventListener("dragover", (event) => {
        event.preventDefault();
        column.classList.add("dragover");
      });
      column.addEventListener("dragleave", () => column.classList.remove("dragover"));
      column.addEventListener("drop", (event) => {
        event.preventDefault();
        column.classList.remove("dragover");
        createShiftFromDrop(event.dataTransfer.getData("text/plain"), column.dataset.day);
      });
    });
    view.querySelectorAll("[data-edit-shift]").forEach((btn) => btn.addEventListener("click", () => openShiftDrawer(btn.dataset.editShift)));
    view.querySelectorAll("[data-delete-shift]").forEach((btn) => btn.addEventListener("click", () => deleteShift(btn.dataset.deleteShift)));
    view.querySelectorAll("[data-edit-employee]").forEach((btn) => btn.addEventListener("click", () => openEmployeeDrawer(btn.dataset.editEmployee)));
    view.querySelectorAll("[data-delete-employee]").forEach((btn) => btn.addEventListener("click", () => deleteEmployee(btn.dataset.deleteEmployee)));
  };
})();
