(() => {
  "use strict";

  const BF = (window.BancaFija = window.BancaFija || {});

  const rowIdMap = new WeakMap();
  let nextRowSeq = 1;

  let dataGlobal = null;
  let seccionActiva = "plazos_fijos";
  let vistaActiva = "table";
  let sortMode = "best"; // "best" | "bank-asc" | "bank-desc" | "col"
  let sortCol = null;
  let sortDir = "desc";
  let limiteVisible = BF.CONFIG.PAGE_SIZE;
  let seleccionados = [];
  let pfMonto = 1000000;
  let pfDias = 30;
  let pfBank = "";
  let lastFilteredRows = [];

  function getRowId(row, sectionId = seccionActiva) {
    if (!rowIdMap.has(row)) {
      rowIdMap.set(row, `${sectionId}::${nextRowSeq++}`);
    }
    return rowIdMap.get(row);
  }

  function computeBadgeStats(registros, sectionId = seccionActiva) {
    const { parseNum } = BF.utils;
    const stats = {
      maxTea: null,
      p85Tea: null,
      medianTea: null,
      minPosMaint: null,
      minPosCardAdmin: null,
      loanMinCftByCurr: new Map(),
      loanMinTeaByCurr: new Map()
    };
    if (!registros.length) return stats;

    if (sectionId === "plazos_fijos") {
      const teas = registros
        .map((r) => parseNum(r.tasaEfectivaAnualMinima))
        .filter((n) => n !== null && n > 0)
        .sort((a, b) => a - b);

      if (teas.length) {
        stats.maxTea = teas[teas.length - 1];
        stats.medianTea = teas[Math.floor(teas.length / 2)];
        stats.p85Tea = teas[Math.floor(teas.length * 0.85)];
      }
      return stats;
    }

    if (sectionId === "paquetes") {
      const fees = registros
        .map((r) => parseNum(r.comisionMaximaMantenimiento))
        .filter((n) => n !== null && n > 0);
      if (fees.length) stats.minPosMaint = Math.min(...fees);
      return stats;
    }

    if (sectionId === "tarjetas_credito") {
      const fees = registros
        .map((r) => parseNum(r.comisionMaximaAdministracionMantenimiento))
        .filter((n) => n !== null && n > 0);
      if (fees.length) stats.minPosCardAdmin = Math.min(...fees);
      return stats;
    }

    if (
      sectionId === "prestamos_personales" ||
      sectionId === "prestamos_hipotecarios" ||
      sectionId === "prestamos_prendarios"
    ) {
      registros.forEach((r) => {
        const curr = String(r.denominacion || "Sin especificar").trim().toLowerCase();
        const cft = parseNum(r.costoFinancieroEfectivoTotalMaximo);
        const tea = parseNum(r.tasaEfectivaAnualMaxima);

        if (cft !== null && cft > 0) {
          const prev = stats.loanMinCftByCurr.get(curr);
          if (prev === undefined || cft < prev) stats.loanMinCftByCurr.set(curr, cft);
        }
        if (tea !== null && tea > 0) {
          const prev = stats.loanMinTeaByCurr.get(curr);
          if (prev === undefined || tea < prev) stats.loanMinTeaByCurr.set(curr, tea);
        }
      });
    }

    return stats;
  }

  function getRowBadges(row, stats, sectionId = seccionActiva, isTopHighlighted = false) {
    const { parseNum } = BF.utils;
    const badges = [];

    if (isTopHighlighted) {
      badges.push({ text: "Mejor opción", tone: "strong" });
    }

    if (sectionId === "plazos_fijos") {
      const tea = parseNum(row.tasaEfectivaAnualMinima);
      if (!isTopHighlighted && tea !== null && stats.maxTea !== null && tea === stats.maxTea) {
        badges.push({ text: "Mejor tasa", tone: "strong" });
      } else if (
        !isTopHighlighted &&
        tea !== null &&
        stats.p85Tea !== null &&
        stats.medianTea !== null &&
        tea >= stats.p85Tea &&
        tea > stats.medianTea
      ) {
        badges.push({ text: "Tasa alta", tone: "muted" });
      }
      if (/homebanking|digital|web|online|electr|app/i.test(String(row.canalConstitucion || ""))) {
        badges.push({ text: "Online", tone: "default" });
      }
    } else if (sectionId === "cajas_ahorro") {
      if (String(row.procesoSimplificadoDebidaDiligencia || "").trim().toUpperCase() === "SI") {
        badges.push({ text: "Alta digital", tone: isTopHighlighted ? "muted" : "strong" });
      }
    } else if (sectionId === "paquetes") {
      const maint = parseNum(row.comisionMaximaMantenimiento);
      if (maint === 0) {
        badges.push({ text: "Sin mantenimiento", tone: isTopHighlighted ? "muted" : "strong" });
      } else if (maint !== null && stats.minPosMaint !== null && maint === stats.minPosMaint) {
        badges.push({ text: "Más económico", tone: "muted" });
      }
    } else if (sectionId === "tarjetas_credito") {
      const admin = parseNum(row.comisionMaximaAdministracionMantenimiento);
      const renov = parseNum(row.comisionMaximaRenovacion);
      if (admin === 0) {
        badges.push({ text: "Sin mantenimiento", tone: isTopHighlighted ? "muted" : "strong" });
      } else if (admin !== null && stats.minPosCardAdmin !== null && admin === stats.minPosCardAdmin) {
        badges.push({ text: "Más económica", tone: "muted" });
      }
      if (renov === 0) {
        badges.push({ text: "Sin renovación", tone: "default" });
      }
    } else if (
      sectionId === "prestamos_personales" ||
      sectionId === "prestamos_hipotecarios" ||
      sectionId === "prestamos_prendarios"
    ) {
      const curr = String(row.denominacion || "Sin especificar").trim().toLowerCase();
      const cft = parseNum(row.costoFinancieroEfectivoTotalMaximo);
      const tea = parseNum(row.tasaEfectivaAnualMaxima);
      const minCft = stats.loanMinCftByCurr.get(curr);
      const minTea = stats.loanMinTeaByCurr.get(curr);

      if (!isTopHighlighted && cft !== null && minCft !== undefined && cft === minCft) {
        badges.push({ text: "Menor CFT", tone: "strong" });
      }
      if (tea !== null && minTea !== undefined && tea === minTea) {
        badges.push({ text: "Mejor tasa", tone: "muted" });
      }
    }

    return badges.slice(0, 2);
  }

  function renderBadgesHtml(badges) {
    const { escapeHtml } = BF.utils;
    if (!badges || !badges.length) return "";
    return `<div class="bf-badge-row">${badges
      .map((b) => {
        const cls =
          b.tone === "strong"
            ? "bf-badge bf-badge--strong"
            : b.tone === "muted"
            ? "bf-badge bf-badge--muted"
            : "bf-badge";
        return `<span class="${cls}">${escapeHtml(b.text)}</span>`;
      })
      .join("")}</div>`;
  }

  function bankLinkHtml(bankName, size = "sm") {
    const { escapeHtml, renderBankAvatarHtml } = BF.utils;
    const href = `banco.html?entidad=${encodeURIComponent(bankName)}`;
    return `<div class="bf-entity-cell">
      <a href="${href}" aria-label="Ver ficha de ${escapeHtml(bankName)}">${renderBankAvatarHtml(bankName, size)}</a>
      <div>
        <a href="${href}" class="bf-bank-link">${escapeHtml(bankName)}</a>
      </div>
    </div>`;
  }

  // =========================================================================
  // Página 1: Comparador (index.html)
  // =========================================================================
  function populatePfBankSelector() {
    const pfBankSel = document.getElementById("pf-bank");
    if (!pfBankSel || !dataGlobal) return;
    const lista = dataGlobal?.datos?.plazos_fijos || [];
    const banks = [...new Set(lista.map((r) => BF.utils.getEntityTitle(r)).filter(Boolean))].sort((a, b) =>
      a.localeCompare(b, "es")
    );
    pfBankSel.innerHTML = `<option value="">Mejor tasa disponible</option>${banks
      .map((b) => `<option value="${BF.utils.escapeHtml(b)}">${BF.utils.escapeHtml(b)}</option>`)
      .join("")}`;
    if (pfBank && banks.includes(pfBank)) {
      pfBankSel.value = pfBank;
    }
  }

  function populateFiltersForSection() {
    const { normalizeText, getEntityTitle } = BF.utils;
    const bankSel = document.getElementById("filter-bank");
    const extraSel = document.getElementById("filter-extra");
    if (!bankSel || !extraSel || !dataGlobal) return;

    const lista = dataGlobal?.datos?.[seccionActiva] || [];

    const prevBank = bankSel.value;
    const banks = [...new Set(lista.map((r) => getEntityTitle(r)).filter(Boolean))].sort((a, b) =>
      a.localeCompare(b, "es")
    );
    bankSel.innerHTML = `<option value="">Todos los bancos</option>${banks
      .map((b) => `<option value="${BF.utils.escapeHtml(b)}">${BF.utils.escapeHtml(b)}</option>`)
      .join("")}`;
    if (banks.includes(prevBank)) bankSel.value = prevBank;

    const prevExtra = extraSel.value;
    const territories = (dataGlobal?.territorios_detectados || []).filter(
      (t) => t && !/^\d+$/.test(String(t).trim())
    );
    const currencies = [
      ...new Set(lista.map((r) => String(r.denominacion || "").trim()).filter(Boolean))
    ].sort((a, b) => a.localeCompare(b, "es"));

    let opts = `<option value="">Todos los territorios / monedas</option>`;
    if (currencies.length) {
      opts += `<optgroup label="Moneda">${currencies
        .map(
          (c) =>
            `<option value="curr:${BF.utils.escapeHtml(normalizeText(c).toLowerCase())}">${BF.utils.escapeHtml(c)}</option>`
        )
        .join("")}</optgroup>`;
    }
    if (territories.length) {
      opts += `<optgroup label="Territorio">${territories
        .map(
          (t) =>
            `<option value="terr:${BF.utils.escapeHtml(normalizeText(t).toLowerCase())}">${BF.utils.escapeHtml(t)}</option>`
        )
        .join("")}</optgroup>`;
    }
    extraSel.innerHTML = opts;
    if ([...extraSel.options].some((o) => o.value === prevExtra)) {
      extraSel.value = prevExtra;
    }
  }

  function getBestSortRule(sectionId) {
    if (sectionId === "plazos_fijos") return { col: "tasaEfectivaAnualMinima", dir: "desc" };
    if (sectionId === "paquetes") return { col: "comisionMaximaMantenimiento", dir: "asc" };
    if (sectionId === "tarjetas_credito") return { col: "comisionMaximaAdministracionMantenimiento", dir: "asc" };
    if (sectionId === "cajas_ahorro") return { col: "procesoSimplificadoDebidaDiligencia", dir: "desc" };
    return { col: "costoFinancieroEfectivoTotalMaximo", dir: "asc" };
  }

  function filtrarYOrdenar() {
    const { normalizeText, parseNum, getEntityTitle } = BF.utils;
    const lista = dataGlobal?.datos?.[seccionActiva] || [];

    const searchInput = document.getElementById("filter-search");
    const bankSel = document.getElementById("filter-bank");
    const extraSel = document.getElementById("filter-extra");
    const clearBtn = document.getElementById("btn-clear-filters");

    const q = normalizeText(searchInput ? searchInput.value : "").toLowerCase();
    const bankFilter = bankSel ? bankSel.value : "";
    const extraFilter = extraSel ? extraSel.value : "";

    if (clearBtn) {
      clearBtn.hidden = !(q || bankFilter || extraFilter);
    }

    const filtered = lista.filter((item) => {
      if (bankFilter && getEntityTitle(item) !== bankFilter) return false;

      if (extraFilter.startsWith("curr:")) {
        const target = extraFilter.slice(5);
        if (normalizeText(item.denominacion).toLowerCase() !== target) return false;
      } else if (extraFilter.startsWith("terr:")) {
        const target = extraFilter.slice(5);
        const terr = normalizeText(item.territorioValidez).toLowerCase();
        if (terr && terr !== target && !terr.includes("todo el territorio")) return false;
      }

      if (q) {
        const haystack = normalizeText(
          [
            getEntityTitle(item),
            item.nombreCompleto,
            item.segmento,
            item.denominacion,
            item.canalConstitucion,
            item.territorioValidez
          ]
            .filter(Boolean)
            .join(" ")
        ).toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });

    if (sortMode === "bank-asc") {
      filtered.sort((a, b) => getEntityTitle(a).localeCompare(getEntityTitle(b), "es"));
    } else if (sortMode === "bank-desc") {
      filtered.sort((a, b) => getEntityTitle(b).localeCompare(getEntityTitle(a), "es"));
    } else {
      const rule = sortMode === "best" ? getBestSortRule(seccionActiva) : { col: sortCol, dir: sortDir };
      if (rule.col) {
        const effectiveCol = rule.col === "__pf_est" ? "tasaEfectivaAnualMinima" : rule.col;
        filtered.sort((a, b) => {
          const na = parseNum(a[effectiveCol]);
          const nb = parseNum(b[effectiveCol]);
          if (na !== null && nb !== null) {
            return rule.dir === "asc" ? na - nb : nb - na;
          }
          if (na !== null) return -1;
          if (nb !== null) return 1;
          const sa = String(a[effectiveCol] ?? "").toLowerCase();
          const sb = String(b[effectiveCol] ?? "").toLowerCase();
          return rule.dir === "asc" ? sa.localeCompare(sb, "es") : sb.localeCompare(sa, "es");
        });
      }
    }

    return filtered;
  }

  function renderTabs() {
    const nav = document.getElementById("tabs");
    if (!nav || !dataGlobal) return;

    nav.innerHTML = BF.CONFIG.SECCIONES.map((s) => {
      const count = dataGlobal?.datos?.[s.id]?.length ?? 0;
      const active = s.id === seccionActiva;
      return `<button type="button" class="bf-tab ${active ? "is-active" : ""}" data-section="${s.id}" aria-pressed="${active}">
        <span>${BF.utils.escapeHtml(s.label)}</span>
        <span class="bf-tab-count tabular-nums">${count.toLocaleString("es-AR")}</span>
      </button>`;
    }).join("");
  }

  function syncPlazoFijoCalc() {
    const calcBox = document.getElementById("pf-calc");
    const resBankEl = document.getElementById("pf-res-bank");
    const resRateEl = document.getElementById("pf-res-rate");
    const gainEl = document.getElementById("pf-best-gain");
    const totalEl = document.getElementById("pf-res-total");
    if (!calcBox) return;

    const visible = seccionActiva === "plazos_fijos";
    calcBox.hidden = !visible;
    if (!visible || !dataGlobal) return;

    const allPf = dataGlobal?.datos?.plazos_fijos || [];
    const { parseNum, getEntityTitle, calcPlazoFijoYield, teaToTna, fmtArs } = BF.utils;

    const pool = pfBank
      ? allPf.filter((r) => getEntityTitle(r) === pfBank)
      : allPf;

    let bestRow = null;
    let bestTea = -1;
    pool.forEach((r) => {
      const tea = parseNum(r.tasaEfectivaAnualMinima);
      if (tea !== null && tea > bestTea) {
        bestTea = tea;
        bestRow = r;
      }
    });

    if (!bestRow || bestTea <= 0) {
      if (resBankEl) resBankEl.textContent = pfBank || "Sin datos";
      if (resRateEl) resRateEl.textContent = "—";
      if (gainEl) gainEl.textContent = "—";
      if (totalEl) totalEl.textContent = "—";
      return;
    }

    const bankLabel = getEntityTitle(bestRow);
    const tna = teaToTna(bestTea);
    const res = calcPlazoFijoYield(pfMonto, pfDias, bestTea);

    if (resBankEl) resBankEl.textContent = bankLabel;
    if (resRateEl) {
      const tnaTxt = tna !== null ? `${tna.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%` : "—";
      const teaTxt = `${bestTea.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
      resRateEl.textContent = `${tnaTxt} (TEA ${teaTxt})`;
    }
    if (gainEl) gainEl.textContent = res ? `+${fmtArs(res.ganancia, 0)}` : "—";
    if (totalEl) totalEl.textContent = res ? fmtArs(res.total, 0) : "—";
  }

  function renderKPIs(registros, stats) {
    const host = document.getElementById("kpis");
    if (!host) return;
    const { getEntityTitle, parseNum, fmtArs } = BF.utils;

    const entidades = new Set(registros.map((r) => getEntityTitle(r))).size;
    const cards = [
      { label: "Productos vigentes", value: registros.length.toLocaleString("es-AR"), sub: "En esta categoría" },
      { label: "Entidades", value: entidades.toLocaleString("es-AR"), sub: "Bancos y billeteras" }
    ];

    if (seccionActiva === "plazos_fijos") {
      cards.push({
        label: "Mejor TEA",
        value: stats.maxTea !== null ? `${stats.maxTea.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%` : "—",
        sub: "Tope del mercado"
      });
      cards.push({
        label: "TEA mediana",
        value: stats.medianTea !== null ? `${stats.medianTea.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%` : "—",
        sub: "Referencia central"
      });
    } else if (seccionActiva === "cajas_ahorro") {
      const simpleCount = registros.filter(
        (r) => String(r.procesoSimplificadoDebidaDiligencia || "").trim().toUpperCase() === "SI"
      ).length;
      cards.push({
        label: "Con alta digital",
        value: simpleCount.toLocaleString("es-AR"),
        sub: "Proceso simplificado"
      });
      cards.push({
        label: "Fuente oficial",
        value: "BCRA",
        sub: "Régimen de Transparencia"
      });
    } else if (seccionActiva === "paquetes") {
      const zeroCount = registros.filter((r) => parseNum(r.comisionMaximaMantenimiento) === 0).length;
      cards.push({
        label: "Sin mantenimiento",
        value: zeroCount.toLocaleString("es-AR"),
        sub: "Comisión $0 informada"
      });
      cards.push({
        label: "Mín. positivo",
        value: stats.minPosMaint !== null ? fmtArs(stats.minPosMaint, 0) : "—",
        sub: "Menor arancel mensual"
      });
    } else if (seccionActiva === "tarjetas_credito") {
      const zeroMaint = registros.filter((r) => parseNum(r.comisionMaximaAdministracionMantenimiento) === 0).length;
      cards.push({
        label: "Sin mantenimiento",
        value: zeroMaint.toLocaleString("es-AR"),
        sub: "Administración $0"
      });
      cards.push({
        label: "Mín. positivo",
        value: stats.minPosCardAdmin !== null ? fmtArs(stats.minPosCardAdmin, 0) : "—",
        sub: "Menor costo mensual"
      });
    } else {
      const pesosMinCft = stats.loanMinCftByCurr.get("pesos");
      const pesosMinTea = stats.loanMinTeaByCurr.get("pesos");
      cards.push({
        label: "Menor CFT (Pesos)",
        value: pesosMinCft !== undefined ? `${pesosMinCft.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%` : "—",
        sub: "Costo financiero total"
      });
      cards.push({
        label: "Menor TEA (Pesos)",
        value: pesosMinTea !== undefined ? `${pesosMinTea.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%` : "—",
        sub: "Tasa efectiva anual"
      });
    }

    host.innerHTML = cards
      .map(
        (c) => `<div class="bf-card bf-kpi">
        <span class="bf-kpi-label">${BF.utils.escapeHtml(c.label)}</span>
        <strong class="bf-kpi-value tabular-nums">${BF.utils.escapeHtml(c.value)}</strong>
        <span class="bf-kpi-sub">${BF.utils.escapeHtml(c.sub)}</span>
      </div>`
      )
      .join("");
  }

  function renderCellContent(row, col) {
    const { fmtVal, calcPlazoFijoYield, parseNum, fmtArs, getEntityTitle } = BF.utils;
    if (col === "descripcionEntidad") {
      return bankLinkHtml(getEntityTitle(row), "sm");
    }
    if (col === "__pf_est") {
      const tea = parseNum(row.tasaEfectivaAnualMinima);
      const res = calcPlazoFijoYield(pfMonto, pfDias, tea);
      return res ? `<strong class="tabular-nums">+${fmtArs(res.ganancia, 0)}</strong>` : "—";
    }
    return fmtVal(row[col], col);
  }

  function renderResults() {
    const container = document.getElementById("results-container");
    const pagination = document.getElementById("pagination-bar");
    if (!container || !dataGlobal) return;

    const registros = filtrarYOrdenar();
    lastFilteredRows = registros;
    const stats = computeBadgeStats(registros, seccionActiva);

    syncPlazoFijoCalc();
    renderKPIs(registros, stats);

    if (!registros.length) {
      container.innerHTML = `<div class="bf-card bf-empty">No encontramos productos con los filtros actuales. Probá limpiando la búsqueda.</div>`;
      if (pagination) pagination.hidden = true;
      return;
    }

    const visibles = registros.slice(0, limiteVisible);
    const cols = BF.utils.getCols(registros, seccionActiva);

    if (vistaActiva === "table") {
      const activeCol = sortMode === "best" ? getBestSortRule(seccionActiva).col : sortCol;
      const activeDir = sortMode === "best" ? getBestSortRule(seccionActiva).dir : sortDir;

      const thead = `<tr>
        ${cols
          .map((c) => {
            const arrow = sortMode !== "bank-asc" && sortMode !== "bank-desc" && activeCol === c
              ? activeDir === "asc"
                ? " ▲"
                : " ▼"
              : "";
            const numCls = BF.utils.isNumericKey(c) ? "is-num" : "";
            return `<th class="${numCls}" data-sort="${c}">${BF.utils.escapeHtml(BF.utils.fmtKey(c, pfDias))}${arrow}</th>`;
          })
          .join("")}
        <th class="is-num">Comparar</th>
      </tr>`;

      const tbody = visibles
        .map((row, idx) => {
          const rid = getRowId(row, seccionActiva);
          const checked = seleccionados.some((s) => s.id === rid);
          const isTop = idx === 0 && sortMode === "best";
          const badges = getRowBadges(row, stats, seccionActiva, isTop);

          const cells = cols
            .map((c) => {
              const numCls = BF.utils.isNumericKey(c) ? "is-num tabular-nums" : "";
              let content = renderCellContent(row, c);
              if (c === "nombreCompleto" || (c === "descripcionEntidad" && !cols.includes("nombreCompleto"))) {
                content += renderBadgesHtml(badges);
              }
              return `<td class="${numCls}">${content}</td>`;
            })
            .join("");

          return `<tr>
            ${cells}
            <td class="is-num">
              <button type="button" class="bf-btn bf-btn-sm ${checked ? "is-selected" : ""}" data-compare-idx="${idx}">
                ${checked ? "✓ En comparador" : "+ Comparar"}
              </button>
            </td>
          </tr>`;
        })
        .join("");

      container.innerHTML = `<div class="bf-table-wrap">
        <table class="bf-table">
          <thead>${thead}</thead>
          <tbody>${tbody}</tbody>
        </table>
      </div>`;
    } else {
      const metricCols = cols.filter((c) => c !== "descripcionEntidad" && c !== "nombreCompleto").slice(0, 4);
      const cardsHtml = visibles
        .map((row, idx) => {
          const entity = BF.utils.getEntityTitle(row);
          const product = BF.utils.getProductTitle(row) || "Producto financiero";
          const rid = getRowId(row, seccionActiva);
          const checked = seleccionados.some((s) => s.id === rid);
          const isTop = idx === 0 && sortMode === "best";
          const badges = getRowBadges(row, stats, seccionActiva, isTop);

          const metrics = metricCols
            .map(
              (c) => `<div>
              <div class="bf-metric-k">${BF.utils.escapeHtml(BF.utils.fmtKey(c, pfDias))}</div>
              <div class="bf-metric-v tabular-nums">${renderCellContent(row, c)}</div>
            </div>`
            )
            .join("");

          return `<article class="bf-card bf-product-card">
            <div>
              <div class="bf-product-head">${bankLinkHtml(entity, "md")}</div>
              <h3 class="bf-product-title">${BF.utils.escapeHtml(product)}</h3>
              ${renderBadgesHtml(badges)}
            </div>
            <div class="bf-product-metrics">${metrics}</div>
            <div class="bf-product-foot">
              <a href="banco.html?entidad=${encodeURIComponent(entity)}" class="bf-btn bf-btn-sm">Ver banco</a>
              <button type="button" class="bf-btn bf-btn-sm ${checked ? "is-selected" : ""}" data-compare-idx="${idx}">
                ${checked ? "✓ En comparador" : "+ Comparar"}
              </button>
            </div>
          </article>`;
        })
        .join("");

      container.innerHTML = `<div class="bf-cards-grid">${cardsHtml}</div>`;
    }

    BF.utils.hydrateBankAvatars(container);

    if (pagination) {
      if (registros.length > visibles.length) {
        pagination.hidden = false;
        pagination.innerHTML = `<span style="color:var(--text-secondary);font-size:0.8rem;">Mostrando ${visibles.length} de ${registros.length.toLocaleString("es-AR")}</span>
          <button type="button" id="btn-show-more" class="bf-btn bf-btn-sm">Mostrar más</button>`;
      } else {
        pagination.hidden = true;
        pagination.innerHTML = "";
      }
    }
  }

  function updateCompareBar() {
    const bar = document.getElementById("compare-bar");
    const chips = document.getElementById("compare-chips");
    if (!bar || !chips) return;

    if (!seleccionados.length) {
      bar.hidden = true;
      chips.innerHTML = "";
      return;
    }

    bar.hidden = false;
    chips.innerHTML = seleccionados
      .map(
        (s, i) => `<span class="bf-compare-chip">
        <span>${BF.utils.escapeHtml(s.entity)}</span>
        <button type="button" class="bf-compare-chip-remove" data-remove-compare="${i}" aria-label="Quitar ${BF.utils.escapeHtml(s.entity)}">×</button>
      </span>`
      )
      .join("");
  }

  function openCompareModal() {
    const modal = document.getElementById("compare-modal");
    const body = document.getElementById("compare-modal-body");
    if (!modal || !body || !seleccionados.length) return;

    const unionKeys = [];
    seleccionados.forEach((item) => {
      BF.utils.getVisibleKeys(item.data, false).forEach((k) => {
        if (!unionKeys.includes(k)) unionKeys.push(k);
      });
    });

    const colsStyle = `grid-template-columns: repeat(${seleccionados.length}, minmax(220px, 1fr));`;
    body.innerHTML = `<div class="bf-compare-grid" style="${colsStyle}">
      ${seleccionados
        .map((item) => {
          const rowsHtml = unionKeys
            .filter((k) => k !== "descripcionEntidad" && k !== "nombreCompleto")
            .slice(0, 12)
            .map(
              (k) => `<div class="bf-compare-row">
              <span style="color:var(--text-secondary)">${BF.utils.escapeHtml(BF.utils.fmtKey(k, pfDias))}</span>
              <strong class="tabular-nums">${BF.utils.fmtVal(item.data[k], k)}</strong>
            </div>`
            )
            .join("");

          return `<div class="bf-compare-col">
            <div style="margin-bottom:0.75rem;">
              <div style="font-weight:700;font-size:0.95rem;">${BF.utils.escapeHtml(item.entity)}</div>
              <div style="color:var(--text-secondary);font-size:0.78rem;">${BF.utils.escapeHtml(item.product || item.sectionLabel)}</div>
            </div>
            ${rowsHtml}
          </div>`;
        })
        .join("")}
    </div>`;

    modal.hidden = false;
  }

  async function copyCompareSummary() {
    const btn = document.getElementById("btn-compare-copy");
    if (!seleccionados.length) return;

    const lines = ["BancaFija — Resumen comparativo", ""];
    seleccionados.forEach((item, idx) => {
      lines.push(`${idx + 1}. ${item.entity}${item.product ? ` — ${item.product}` : ""}`);
      BF.utils
        .getVisibleKeys(item.data, false)
        .filter((k) => k !== "descripcionEntidad" && k !== "nombreCompleto")
        .slice(0, 6)
        .forEach((k) => {
          const rawVal = item.data[k];
          if (rawVal !== null && rawVal !== undefined && rawVal !== "") {
            const plain = String(BF.utils.fmtVal(rawVal, k)).replace(/<[^>]+>/g, "");
            lines.push(`   • ${BF.utils.fmtKey(k, pfDias)}: ${plain}`);
          }
        });
      lines.push("");
    });

    const text = lines.join("\n");
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }

    if (btn) {
      const prev = btn.textContent;
      btn.textContent = "✓ Copiado";
      setTimeout(() => {
        btn.textContent = prev;
      }, 1800);
    }
  }

  function toggleCompare(idx) {
    const row = lastFilteredRows[idx];
    if (!row) return;
    const rid = getRowId(row, seccionActiva);
    const existingIdx = seleccionados.findIndex((s) => s.id === rid);

    if (existingIdx >= 0) {
      seleccionados.splice(existingIdx, 1);
    } else {
      if (seleccionados.length >= BF.CONFIG.MAX_COMPARE) {
        seleccionados.shift();
      }
      const secObj = BF.CONFIG.SECCIONES.find((s) => s.id === seccionActiva);
      seleccionados.push({
        id: rid,
        sectionId: seccionActiva,
        sectionLabel: secObj ? secObj.label : seccionActiva,
        entity: BF.utils.getEntityTitle(row),
        product: BF.utils.getProductTitle(row),
        data: row
      });
    }

    updateCompareBar();
    renderResults();
  }

  function initComparadorPage() {
    try {
      const savedView = localStorage.getItem(BF.CONFIG.VIEW_STORAGE_KEY);
      if (savedView === "cards" || savedView === "table") {
        vistaActiva = savedView;
      }
    } catch {
      // Ignora errores de localStorage
    }

    const viewTableBtn = document.getElementById("view-table");
    const viewCardsBtn = document.getElementById("view-cards");
    const syncViewButtons = () => {
      if (viewTableBtn) {
        viewTableBtn.classList.toggle("is-active", vistaActiva === "table");
        viewTableBtn.setAttribute("aria-pressed", String(vistaActiva === "table"));
      }
      if (viewCardsBtn) {
        viewCardsBtn.classList.toggle("is-active", vistaActiva === "cards");
        viewCardsBtn.setAttribute("aria-pressed", String(vistaActiva === "cards"));
      }
    };
    syncViewButtons();

    const syncQuickAmountPills = () => {
      document.querySelectorAll("[data-pf-amount]").forEach((btn) => {
        btn.classList.toggle("is-active", Number(btn.dataset.pfAmount) === pfMonto);
      });
    };

    const syncQuickDayPills = () => {
      document.querySelectorAll("[data-pf-days]").forEach((btn) => {
        btn.classList.toggle("is-active", Number(btn.dataset.pfDays) === pfDias);
      });
    };

    document.getElementById("tabs")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-section]");
      if (!btn) return;
      seccionActiva = btn.dataset.section;
      limiteVisible = BF.CONFIG.PAGE_SIZE;
      sortMode = "best";
      const sortSel = document.getElementById("filter-sort");
      if (sortSel) sortSel.value = "best";
      renderTabs();
      populateFiltersForSection();
      renderResults();
    });

    document.getElementById("filter-search")?.addEventListener("input", () => {
      limiteVisible = BF.CONFIG.PAGE_SIZE;
      renderResults();
    });

    document.getElementById("filter-bank")?.addEventListener("change", () => {
      limiteVisible = BF.CONFIG.PAGE_SIZE;
      renderResults();
    });

    document.getElementById("filter-extra")?.addEventListener("change", () => {
      limiteVisible = BF.CONFIG.PAGE_SIZE;
      renderResults();
    });

    document.getElementById("filter-sort")?.addEventListener("change", (e) => {
      sortMode = e.target.value || "best";
      limiteVisible = BF.CONFIG.PAGE_SIZE;
      renderResults();
    });

    document.getElementById("btn-clear-filters")?.addEventListener("click", () => {
      const s = document.getElementById("filter-search");
      const b = document.getElementById("filter-bank");
      const x = document.getElementById("filter-extra");
      const o = document.getElementById("filter-sort");
      if (s) s.value = "";
      if (b) b.value = "";
      if (x) x.value = "";
      if (o) o.value = "best";
      sortMode = "best";
      limiteVisible = BF.CONFIG.PAGE_SIZE;
      renderResults();
    });

    viewTableBtn?.addEventListener("click", () => {
      vistaActiva = "table";
      try { localStorage.setItem(BF.CONFIG.VIEW_STORAGE_KEY, "table"); } catch {}
      syncViewButtons();
      renderResults();
    });

    viewCardsBtn?.addEventListener("click", () => {
      vistaActiva = "cards";
      try { localStorage.setItem(BF.CONFIG.VIEW_STORAGE_KEY, "cards"); } catch {}
      syncViewButtons();
      renderResults();
    });

    document.getElementById("pf-bank")?.addEventListener("change", (e) => {
      pfBank = e.target.value || "";
      syncPlazoFijoCalc();
    });

    document.getElementById("pf-amount")?.addEventListener("input", (e) => {
      const n = Number(e.target.value);
      if (Number.isFinite(n) && n > 0) {
        pfMonto = n;
        syncQuickAmountPills();
        renderResults();
      }
    });

    document.getElementById("pf-days")?.addEventListener("change", (e) => {
      const n = Number(e.target.value);
      if (Number.isFinite(n) && n > 0) {
        pfDias = n;
        syncQuickDayPills();
        renderResults();
      }
    });

    document.getElementById("pf-calc")?.addEventListener("click", (e) => {
      const amtBtn = e.target.closest("[data-pf-amount]");
      if (amtBtn) {
        pfMonto = Number(amtBtn.dataset.pfAmount);
        const inp = document.getElementById("pf-amount");
        if (inp) inp.value = String(pfMonto);
        syncQuickAmountPills();
        renderResults();
        return;
      }

      const dayBtn = e.target.closest("[data-pf-days]");
      if (dayBtn) {
        pfDias = Number(dayBtn.dataset.pfDays);
        const sel = document.getElementById("pf-days");
        if (sel) sel.value = String(pfDias);
        syncQuickDayPills();
        renderResults();
      }
    });

    document.getElementById("results-container")?.addEventListener("click", (e) => {
      const th = e.target.closest("th[data-sort]");
      if (th) {
        const col = th.dataset.sort;
        if (sortMode === "col" && sortCol === col) {
          sortDir = sortDir === "asc" ? "desc" : "asc";
        } else {
          sortMode = "col";
          sortCol = col;
          sortDir = BF.utils.isNumericKey(col) ? "desc" : "asc";
        }
        renderResults();
        return;
      }

      const cmpBtn = e.target.closest("[data-compare-idx]");
      if (cmpBtn) {
        toggleCompare(Number(cmpBtn.dataset.compareIdx));
      }
    });

    document.getElementById("pagination-bar")?.addEventListener("click", (e) => {
      if (e.target.closest("#btn-show-more")) {
        limiteVisible += BF.CONFIG.PAGE_SIZE;
        renderResults();
      }
    });

    document.getElementById("compare-chips")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-remove-compare]");
      if (!btn) return;
      seleccionados.splice(Number(btn.dataset.removeCompare), 1);
      updateCompareBar();
      renderResults();
    });

    document.getElementById("btn-compare-clear")?.addEventListener("click", () => {
      seleccionados = [];
      updateCompareBar();
      renderResults();
    });

    document.getElementById("btn-compare-open")?.addEventListener("click", openCompareModal);
    document.getElementById("btn-compare-copy")?.addEventListener("click", copyCompareSummary);

    const modal = document.getElementById("compare-modal");
    document.getElementById("btn-compare-close")?.addEventListener("click", () => {
      if (modal) modal.hidden = true;
    });
    modal?.addEventListener("click", (e) => {
      if (e.target === modal) modal.hidden = true;
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && modal && !modal.hidden) {
        modal.hidden = true;
      }
      if (e.key === "/" && document.activeElement?.tagName !== "INPUT" && document.activeElement?.tagName !== "SELECT") {
        e.preventDefault();
        document.getElementById("filter-search")?.focus();
      }
    });

    populatePfBankSelector();
    renderTabs();
    populateFiltersForSection();
    renderResults();
  }

  // =========================================================================
  // Página 2: Dólar Hoy (dolar.html)
  // =========================================================================
  async function initDolarPage() {
    const grid = document.getElementById("dolar-grid");
    const convAmount = document.getElementById("conv-amount");
    const convSwap = document.getElementById("conv-swap");
    const convType = document.getElementById("conv-type");
    const convResult = document.getElementById("conv-result");
    const fromLabel = document.getElementById("conv-from-label");
    const toLabel = document.getElementById("conv-to-label");

    let items = [];
    try {
      items = await BF.loadDolarData();
    } catch {
      items = [];
    }

    if (!items.length) {
      if (grid) {
        grid.innerHTML = `<div class="bf-card bf-empty" style="grid-column:1/-1;">No pudimos obtener las cotizaciones en este momento. Intentá nuevamente en unos instantes.</div>`;
      }
      return;
    }

    const oficialVenta = Number(items.find((i) => i.casa === "oficial")?.raw?.venta || 0);
    let arsToUsd = true;

    if (convType) {
      convType.innerHTML = items
        .map(
          (item) =>
            `<option value="${item.casa}" ${item.casa === "bolsa" ? "selected" : ""}>${BF.utils.escapeHtml(item.label)} (${BF.utils.fmtDolarPrice(item.raw.venta)})</option>`
        )
        .join("");
    }

    function updateConverter() {
      if (!convAmount || !convType || !convResult) return;
      const amount = Number(convAmount.value);
      const selected = items.find((i) => i.casa === convType.value) || items[0];
      const rate = Number(selected?.raw?.venta || 0);

      if (fromLabel) fromLabel.textContent = arsToUsd ? "Monto en ARS ($)" : "Monto en USD (US$)";
      if (toLabel) toLabel.textContent = arsToUsd ? "Equivalente en USD" : "Equivalente en ARS";

      if (!Number.isFinite(amount) || amount < 0 || !rate) {
        convResult.textContent = "—";
        return;
      }

      if (arsToUsd) {
        const usd = amount / rate;
        convResult.textContent = `US$ ${usd.toLocaleString("es-AR", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        })}`;
      } else {
        const ars = amount * rate;
        convResult.textContent = BF.utils.fmtArs(ars, 2);
      }
    }

    convAmount?.addEventListener("input", updateConverter);
    convType?.addEventListener("change", updateConverter);
    convSwap?.addEventListener("click", () => {
      arsToUsd = !arsToUsd;
      updateConverter();
    });
    updateConverter();

    if (grid) {
      grid.innerHTML = items
        .map((item) => {
          const compra = Number(item.raw.compra);
          const venta = Number(item.raw.venta);
          const spread = Number.isFinite(compra) && Number.isFinite(venta) && compra > 0 ? venta - compra : null;
          const brecha =
            item.casa !== "oficial" && oficialVenta > 0 && Number.isFinite(venta) && venta > 0
              ? ((venta - oficialVenta) / oficialVenta) * 100
              : null;
          const ts = BF.utils.fmtDolarTimestamp(item.raw.fechaActualizacion);

          return `<article class="bf-card bf-dolar-card">
            <div class="bf-dolar-head">
              <div>
                <h2 style="margin:0;font-size:1.05rem;font-weight:700;">Dólar ${BF.utils.escapeHtml(item.label)}</h2>
                <span style="font-size:0.74rem;color:var(--text-muted);">${BF.utils.escapeHtml(item.sub)}</span>
              </div>
              ${
                brecha !== null
                  ? `<span class="bf-badge bf-badge--muted tabular-nums">Brecha ${brecha >= 0 ? "+" : ""}${brecha.toFixed(1)}%</span>`
                  : `<span class="bf-badge bf-badge--strong">Base</span>`
              }
            </div>
            <div class="bf-dolar-prices">
              <div>
                <div class="bf-metric-k">Compra</div>
                <div class="bf-kpi-value tabular-nums">${BF.utils.fmtDolarPrice(compra)}</div>
              </div>
              <div>
                <div class="bf-metric-k">Venta</div>
                <div class="bf-kpi-value tabular-nums">${BF.utils.fmtDolarPrice(venta)}</div>
              </div>
            </div>
            <div class="bf-dolar-meta tabular-nums">
              <span>Spread: ${spread !== null ? BF.utils.fmtDolarPrice(spread) : "—"}</span>
              <span>${ts ? `Act. ${ts}` : ""}</span>
            </div>
          </article>`;
        })
        .join("");
    }
  }

  // =========================================================================
  // Página 3: Ficha de Banco (banco.html)
  // =========================================================================
  function initBancoPage() {
    const hero = document.getElementById("banco-hero");
    const sectionsEl = document.getElementById("banco-sections");
    if (!hero || !sectionsEl || !dataGlobal) return;

    const params = new URLSearchParams(window.location.search);
    const requestedBank = params.get("entidad") || params.get("banco") || "";
    const { normalizeText, getEntityTitle, escapeHtml, renderBankAvatarHtml, getCols, fmtKey, fmtVal, isNumericKey } =
      BF.utils;

    let bankName = requestedBank;
    if (!bankName) {
      const firstRow = dataGlobal?.datos?.plazos_fijos?.[0] || dataGlobal?.datos?.cajas_ahorro?.[0];
      bankName = firstRow ? getEntityTitle(firstRow) : "";
    }

    const targetNorm = normalizeText(bankName).toLowerCase();
    const matchedSections = [];
    let totalProducts = 0;

    BF.CONFIG.SECCIONES.forEach((sec) => {
      const lista = dataGlobal?.datos?.[sec.id] || [];
      const rows = lista.filter((r) => normalizeText(getEntityTitle(r)).toLowerCase() === targetNorm);
      if (rows.length) {
        totalProducts += rows.length;
        matchedSections.push({ sec, rows });
      }
    });

    if (!matchedSections.length) {
      hero.innerHTML = `<div>
        <h1 style="margin:0 0 0.35rem;font-size:1.35rem;">Entidad no encontrada</h1>
        <p style="margin:0;color:var(--text-secondary);">No encontramos productos informados para "${escapeHtml(bankName)}".</p>
      </div>`;
      sectionsEl.innerHTML = "";
      return;
    }

    const canonicalName = getEntityTitle(matchedSections[0].rows[0]);
    document.title = `BancaFija — ${canonicalName}`;

    hero.innerHTML = `<div style="display:flex;align-items:center;gap:1rem;">
        ${renderBankAvatarHtml(canonicalName, "lg")}
        <div>
          <h1 style="margin:0 0 0.2rem;font-size:1.4rem;letter-spacing:-0.02em;">${escapeHtml(canonicalName)}</h1>
          <p style="margin:0;color:var(--text-secondary);font-size:0.84rem;">
            ${totalProducts.toLocaleString("es-AR")} productos vigentes en ${matchedSections.length} categorías informadas al BCRA
          </p>
        </div>
      </div>`;
    BF.utils.hydrateBankAvatars(hero);

    sectionsEl.innerHTML = matchedSections
      .map(({ sec, rows }) => {
        const cols = getCols(rows, sec.id).filter((c) => c !== "descripcionEntidad" && c !== "__pf_est");
        const thead = `<tr>${cols
          .map((c) => `<th class="${isNumericKey(c) ? "is-num" : ""}">${escapeHtml(fmtKey(c))}</th>`)
          .join("")}</tr>`;
        const tbody = rows
          .map(
            (r) =>
              `<tr>${cols
                .map((c) => `<td class="${isNumericKey(c) ? "is-num tabular-nums" : ""}">${fmtVal(r[c], c)}</td>`)
                .join("")}</tr>`
          )
          .join("");

        return `<section class="bf-card" style="overflow:hidden;">
          <div style="padding:0.95rem 1.15rem;border-bottom:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;">
            <h2 style="margin:0;font-size:0.98rem;font-weight:600;">${escapeHtml(sec.label)}</h2>
            <span class="bf-badge bf-badge--muted tabular-nums">${rows.length}</span>
          </div>
          <div style="overflow-x:auto;">
            <table class="bf-table">
              <thead>${thead}</thead>
              <tbody>${tbody}</tbody>
            </table>
          </div>
        </section>`;
      })
      .join("");
  }

  // =========================================================================
  // Bootstrap global
  // =========================================================================
  async function loadBcraData() {
    const badgeFecha = document.getElementById("badge-fecha");
    const footerFecha = document.getElementById("footer-fecha");
    try {
      const res = await fetch(BF.CONFIG.DATA_URL, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      dataGlobal = await res.json();
      const fecha = dataGlobal?.meta?.actualizado_fecha || "s/d";
      if (badgeFecha) badgeFecha.textContent = `BCRA · ${fecha}`;
      if (footerFecha) footerFecha.textContent = `BCRA · Actualizado: ${fecha}`;
      return true;
    } catch {
      if (badgeFecha) badgeFecha.textContent = "Sin conexión BCRA";
      if (footerFecha) footerFecha.textContent = "BCRA · Actualizado: —";
      return false;
    }
  }

  async function init() {
    const page = document.body?.dataset?.page || "comparador";
    BF.initTicker();

    const ok = await loadBcraData();

    if (page === "comparador") {
      if (!ok) {
        const container = document.getElementById("results-container");
        if (container) {
          container.innerHTML = `<div class="bf-card bf-empty">No pudimos cargar los datos del BCRA. Recargá la página para reintentar.</div>`;
        }
        return;
      }
      initComparadorPage();
    } else if (page === "dolar") {
      await initDolarPage();
    } else if (page === "banco") {
      if (ok) initBancoPage();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
