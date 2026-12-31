(() => {
  "use strict";

  const BF = (window.BancaFija = window.BancaFija || {});

  const rowIdMap = new WeakMap();
  let nextRowSeq = 1;

  let dataGlobal = null;
  let historicoData = { series: {} };
  let promocionesData = { promociones: [], portales_oficiales: [] };
  let entidadesExtra = [];
  let entidadesInfoMap = {};
  let seccionActiva = "plazos_fijos";

  async function loadHistoricoData() {
    try {
      const res = await fetch("data/historico.json", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      if (json && typeof json === "object" && json.series) {
        historicoData = json;
      }
    } catch {
      // Mantiene vacío si falla
    }
  }

  const MY_ENTITIES_KEY = "bancafija_mis_entidades";
  let misEntidades = [];
  let soloMisEntidades = false;

  function getEntityKey(name) {
    const entry = BF.utils.getBankEntry ? BF.utils.getBankEntry(name) : null;
    if (entry?.key) return entry.key;
    return BF.utils.normalizeText(String(name || "")).toLowerCase().trim();
  }

  function loadMyEntities() {
    try {
      const raw = localStorage.getItem(MY_ENTITIES_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      misEntidades = Array.isArray(arr) ? arr.filter((x) => typeof x === "string" && x) : [];
    } catch {
      misEntidades = [];
    }
  }

  function saveMyEntities() {
    try {
      localStorage.setItem(MY_ENTITIES_KEY, JSON.stringify(misEntidades));
    } catch {}
  }

  function matchesMyEntities(name) {
    if (!misEntidades.length) return true;
    const key = getEntityKey(name);
    return misEntidades.includes(key);
  }

  function renderSparklineSvg(points, opts = {}) {
    if (!Array.isArray(points) || points.length < 2) return "";
    const w = opts.width || 140;
    const h = opts.height || 34;
    const pad = 4;
    const vals = points.map((p) => Number(p.valor)).filter((v) => Number.isFinite(v));
    if (vals.length < 2) return "";
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const range = max - min || 1;
    const coords = points.map((p, idx) => {
      const x = pad + (idx / (points.length - 1)) * (w - pad * 2);
      const y = h - pad - ((Number(p.valor) - min) / range) * (h - pad * 2);
      return { x: x.toFixed(1), y: y.toFixed(1), fecha: p.fecha || "", valor: Number(p.valor) };
    });
    const polyPts = coords.map((c) => `${c.x},${c.y}`).join(" ");
    const last = coords[coords.length - 1];
    const first = coords[0];
    const trendUp = last.valor >= first.valor;
    const stroke = opts.color || (opts.semantic ? (trendUp === opts.upIsGood ? "#22c55e" : "#ef4444") : "#D4AF37");
    const fmtVal = (v) =>
      opts.unit === "$"
        ? `$${v.toLocaleString("es-AR", { maximumFractionDigits: 2 })}`
        : opts.unit === "%"
          ? `${v.toLocaleString("es-AR", { minimumFractionDigits: 1, maximumFractionDigits: 2 })}%`
          : v.toLocaleString("es-AR", { maximumFractionDigits: 0 });
    const titleStr = `${opts.label || "Evolución"}: ${first.fecha} (${fmtVal(first.valor)}) → ${last.fecha} (${fmtVal(last.valor)})`;
    return `<svg class="bf-sparkline" viewBox="0 0 ${w} ${h}" width="100%" height="${h}" role="img" aria-label="${BF.utils.escapeHtml(titleStr)}">
      <title>${BF.utils.escapeHtml(titleStr)}</title>
      <polyline fill="none" stroke="${stroke}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" points="${polyPts}" />
      <circle cx="${last.x}" cy="${last.y}" r="2.4" fill="${stroke}" />
    </svg>`;
  }

  function getTodayIsoDate() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function getActivePromociones() {
    const today = getTodayIsoDate();
    return (promocionesData?.promociones || []).filter((p) => {
      if (!p?.vigencia_hasta) return true;
      return String(p.vigencia_hasta).slice(0, 10) >= today;
    });
  }

  async function loadPromocionesData() {
    try {
      const res = await fetch("data/promociones.json", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      if (json && typeof json === "object") {
        promocionesData = json;
      }
    } catch {
      // Mantiene fallback vacío si falla
    }
  }
  let vistaActiva = "table";
  let sortMode = "best"; // "best" | "bank-asc" | "bank-desc" | "col"
  let sortCol = null;
  let sortDir = "desc";
  let limiteVisible = BF.CONFIG.PAGE_SIZE;
  let seleccionados = [];
  let pfMonto = 1000000;
  let pfDias = 30;
  let pfBank = "__best_bank__";
  let lastFilteredRows = [];

  function getRowId(row, sectionId = seccionActiva) {
    if (!rowIdMap.has(row)) {
      rowIdMap.set(row, `${sectionId}::${nextRowSeq++}`);
    }
    return rowIdMap.get(row);
  }

  function withAcronymInfo(escapedHtml) {
    return String(escapedHtml);
  }

  // =========================================================================
  // Iconos SVG minimalistas para chips de Paquetes
  // =========================================================================
  const PKG_ICONS = {
    card: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>`,
    wallet: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/></svg>`,
    briefcase: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>`,
    lock: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`,
    shield: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
    doc: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`
  };

  function getPackageIcon(label) {
    const s = BF.utils.normalizeText(label).toLowerCase();
    if (/tarjeta/.test(s)) return PKG_ICONS.card;
    if (/caja de ahorro|billetera/.test(s)) return PKG_ICONS.wallet;
    if (/cuenta corriente|sueldo/.test(s)) return PKG_ICONS.briefcase;
    if (/seguridad/.test(s)) return PKG_ICONS.lock;
    if (/seguro/.test(s)) return PKG_ICONS.shield;
    return PKG_ICONS.doc;
  }

  function formatPackageItemLabel(rawItem) {
    const clean = String(rawItem || "").trim();
    if (!clean) return "";
    return clean
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase())
      .replace(/\bDe\b/g, "de")
      .replace(/\bEn\b/g, "en")
      .replace(/\bDolares\b/g, "Dólares")
      .replace(/\bCredito\b/g, "Crédito")
      .replace(/\bDebito\b/g, "Débito")
      .replace(/\bPrestamo\b/g, "Préstamo");
  }

  function parsePackageItems(rawValue) {
    const { normalizeText } = BF.utils;
    if (!rawValue || typeof rawValue !== "string") return [];

    // Protege abreviaturas comunes y números con punto antes de dividir por ". "
    const protectedText = rawValue
      .replace(/\b(S\.A\.U\.|S\.A\.|Opc\.|Cta\.|Nro\.|Art\.|Inc\.|Ej\.|Max\.|Min\.|U\$S\.)/gi, (m) =>
        m.replace(/\./g, "\u0001")
      )
      .replace(/(\d)\.(\d)/g, "$1\u0001$2");

    const rawParts = protectedText.split(/[\n;|]+|,\s*|\.\s+|\.(?=[A-ZÁÉÍÓÚÑ])/);

    const seen = new Set();
    const items = [];
    rawParts.forEach((part) => {
      const restored = part.replace(/\u0001/g, ".").replace(/\.+$/g, "").replace(/\s+/g, " ").trim();
      if (!restored) return;
      const key = normalizeText(restored).toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      items.push(formatPackageItemLabel(restored));
    });

    return items;
  }

  function renderPackageChipsHtml(rawValue) {
    const { escapeHtml } = BF.utils;
    const items = parsePackageItems(rawValue);
    if (!items.length) return "—";

    const maxVisible = 3;
    const head = items.slice(0, maxVisible);
    const tail = items.slice(maxVisible);

    const chipHtml = (label) =>
      `<span class="bf-pkg-chip">${getPackageIcon(label)}<span>${escapeHtml(label)}</span></span>`;

    if (!tail.length) {
      return `<div class="bf-pkg-chips">${head.map(chipHtml).join("")}</div>`;
    }

    return `<div class="bf-pkg-chips">
      ${head.map(chipHtml).join("")}
      <div class="bf-pkg-extra" hidden>${tail.map(chipHtml).join("")}</div>
      <button type="button" class="bf-pkg-more" data-expand-pkg="true" data-more-count="${tail.length}">Ver más (+${tail.length})</button>
    </div>`;
  }

  // =========================================================================
  // Etiquetas automáticas
  // =========================================================================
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
      badges.push({ text: "Mejor opción", tone: "best" });
    }

    if (sectionId === "plazos_fijos") {
      const tea = parseNum(row.tasaEfectivaAnualMinima);
      if (!isTopHighlighted && tea !== null && stats.maxTea !== null && tea === stats.maxTea) {
        badges.push({ text: "Mejor tasa", tone: "best" });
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
        badges.push({ text: "Online", tone: "slate" });
      }
    } else if (sectionId === "cajas_ahorro") {
      if (String(row.procesoSimplificadoDebidaDiligencia || "").trim().toUpperCase() === "SI") {
        badges.push({ text: "Alta digital", tone: "slate" });
      }
    } else if (sectionId === "paquetes") {
      const maint = parseNum(row.comisionMaximaMantenimiento);
      if (maint === 0) {
        badges.push({ text: "Sin mantenimiento", tone: "muted" });
      } else if (maint !== null && stats.minPosMaint !== null && maint === stats.minPosMaint) {
        badges.push({ text: "Más económico", tone: "muted" });
      }
    } else if (sectionId === "tarjetas_credito") {
      const admin = parseNum(row.comisionMaximaAdministracionMantenimiento);
      const renov = parseNum(row.comisionMaximaRenovacion);
      if (admin === 0) {
        badges.push({ text: "Sin mantenimiento", tone: "muted" });
      } else if (admin !== null && stats.minPosCardAdmin !== null && admin === stats.minPosCardAdmin) {
        badges.push({ text: "Más económica", tone: "muted" });
      }
      if (renov === 0) {
        badges.push({ text: "Sin renovación", tone: "slate" });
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
        badges.push({ text: "Menor CFT", tone: "best" });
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
          b.tone === "best"
            ? "bf-badge bf-badge--best"
            : b.tone === "strong"
            ? "bf-badge bf-badge--strong"
            : b.tone === "slate"
            ? "bf-badge bf-badge--slate"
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
  function populateFiltersForSection() {
    const { normalizeText, getEntityTitle, escapeHtml } = BF.utils;
    const bankSel = document.getElementById("filter-bank");
    const extraSel = document.getElementById("filter-extra");
    const medioSel = document.getElementById("filter-medio");
    const sortSel = document.getElementById("filter-sort");
    const viewToggle = document.querySelector(".bf-view-toggle");
    const searchInp = document.getElementById("filter-search");
    if (!bankSel || !extraSel || !dataGlobal) return;

    if (seccionActiva === "promociones") {
      if (searchInp) searchInp.placeholder = "Buscar comercio, rubro o banco (ej. Mercado Libre, YPF, Visa, Galicia)...";
      const activePromos = getActivePromociones();
      const promoBanks = [...new Set(activePromos.map((p) => p.entidad).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b, "es")
      );
      bankSel.innerHTML = `<option value="">Todos los bancos y billeteras</option>${promoBanks
        .map((b) => `<option value="${escapeHtml(b)}">${escapeHtml(b)}</option>`)
        .join("")}`;

      const rubros = [
        "Supermercados",
        "E-commerce / Mercado Libre",
        "Combustible",
        "Gastronomía",
        "Farmacias",
        "Transporte / Viajes",
        "Indumentaria",
        "Entretenimiento / Cine",
        "Tecnología",
        "Servicios",
        "Otros"
      ];
      extraSel.hidden = false;
      extraSel.innerHTML = `<option value="">Todos los rubros</option>${rubros
        .map((r) => `<option value="${escapeHtml(r)}">${escapeHtml(r)}</option>`)
        .join("")}`;

      if (medioSel) {
        const medios = [
          "Tarjeta de crédito",
          "Tarjeta de débito",
          "QR / Billetera",
          "MODO",
          "Cuenta sueldo / Paquete"
        ];
        medioSel.hidden = false;
        medioSel.innerHTML = `<option value="">Todos los medios de pago</option>${medios
          .map((m) => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`)
          .join("")}`;
      }
      if (sortSel) {
        sortSel.hidden = false;
        sortSel.innerHTML = `
          <option value="best">Orden: Mayor % descuento</option>
          <option value="bank-asc">Orden: Entidad A–Z</option>
          <option value="expiring">Orden: Próximo a vencer</option>
        `;
        sortSel.value = sortMode || "best";
      }
      if (viewToggle) viewToggle.hidden = true;
      return;
    }

    if (searchInp) searchInp.placeholder = "Buscar banco, producto o condición...";
    if (medioSel) {
      medioSel.value = "";
      medioSel.hidden = true;
    }
    if (sortSel) {
      sortSel.hidden = false;
      sortSel.innerHTML = `
        <option value="best">Orden: Mejor tasa / Menor costo</option>
        <option value="bank-asc">Orden: Banco A–Z</option>
        <option value="bank-desc">Orden: Banco Z–A</option>
      `;
      sortSel.value = sortMode === "expiring" ? "best" : (sortMode || "best");
    }
    if (viewToggle) viewToggle.hidden = false;

    const lista = dataGlobal?.datos?.[seccionActiva] || [];

    const prevBank = bankSel.value;
    const banks = [...new Set(lista.map((r) => getEntityTitle(r)).filter(Boolean))].sort((a, b) =>
      a.localeCompare(b, "es")
    );
    bankSel.innerHTML = `<option value="">Todos los bancos</option>${banks
      .map((b) => `<option value="${escapeHtml(b)}">${escapeHtml(b)}</option>`)
      .join("")}`;
    if (banks.includes(prevBank)) bankSel.value = prevBank;

    const prevExtra = extraSel.value;
    const currencies = [
      ...new Set(lista.map((r) => String(r.denominacion || "").trim()).filter(Boolean))
    ].sort((a, b) => a.localeCompare(b, "es"));

    if (!currencies.length || seccionActiva === "paquetes" || seccionActiva === "cajas_ahorro" || seccionActiva === "tarjetas_credito") {
      extraSel.value = "";
      extraSel.hidden = true;
      extraSel.innerHTML = `<option value="">Todas las monedas</option>`;
    } else {
      extraSel.hidden = false;
      extraSel.innerHTML = `<option value="">Todas las monedas</option>${currencies
        .map(
          (c) =>
            `<option value="curr:${escapeHtml(normalizeText(c).toLowerCase())}">${escapeHtml(c)}</option>`
        )
        .join("")}`;
      if ([...extraSel.options].some((o) => o.value === prevExtra)) {
        extraSel.value = prevExtra;
      }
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
    const extraFilter = extraSel && !extraSel.hidden ? extraSel.value : "";

    if (clearBtn) {
      clearBtn.hidden = !(q || bankFilter || extraFilter);
    }

    const filtered = lista.filter((item) => {
      if (soloMisEntidades && misEntidades.length && !matchesMyEntities(getEntityTitle(item))) return false;
      if (bankFilter && getEntityTitle(item) !== bankFilter) return false;

      if (extraFilter.startsWith("curr:")) {
        const target = extraFilter.slice(5);
        if (normalizeText(item.denominacion).toLowerCase() !== target) return false;
      }

      if (q) {
        const haystack = normalizeText(
          [
            getEntityTitle(item),
            item.nombreCompleto,
            item.segmento,
            item.denominacion,
            item.canalConstitucion,
            item.productosIntegrantes,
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
          if (seccionActiva === "plazos_fijos" && sortMode === "best") {
            const ga = BF.utils.isGeneralBankEntity(getEntityTitle(a)) ? 1 : 0;
            const gb = BF.utils.isGeneralBankEntity(getEntityTitle(b)) ? 1 : 0;
            if (ga !== gb) return gb - ga;
          }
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
      const count =
        s.id === "promociones"
          ? getActivePromociones().length
          : dataGlobal?.datos?.[s.id]?.length ?? 0;
      const active = s.id === seccionActiva;
      return `<button type="button" class="bf-tab ${active ? "is-active" : ""}" data-section="${s.id}" aria-pressed="${active}">
        <span>${withAcronymInfo(BF.utils.escapeHtml(s.label))}</span>
        <span class="bf-tab-count tabular-nums">${count.toLocaleString("es-AR")}</span>
      </button>`;
    }).join("");
  }

  function renderKPIs(registros, stats) {
    const host = document.getElementById("kpis");
    if (!host) return;
    const { getEntityTitle, parseNum, fmtArs, isGeneralBankEntity } = BF.utils;

    const entidades = new Set(registros.map((r) => getEntityTitle(r))).size;
    const cards = [
      { label: "Productos vigentes", value: registros.length.toLocaleString("es-AR"), sub: "En esta categoría" },
      { label: "Entidades", value: entidades.toLocaleString("es-AR"), sub: "Bancos y billeteras" }
    ];

    if (seccionActiva === "plazos_fijos") {
      const bankTeas = registros
        .filter((r) => isGeneralBankEntity(getEntityTitle(r)))
        .map((r) => parseNum(r.tasaEfectivaAnualMinima))
        .filter((n) => n !== null);
      const topBankTea = bankTeas.length ? Math.max(...bankTeas) : stats.maxTea;
      cards.push({
        label: "Mejor TEA (bancos)",
        value: topBankTea !== null ? `${topBankTea.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%` : "—",
        sub: "Bancos de acceso general"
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

  function calcRealMonthlyRate(teaPct) {
    const ipc = BF.utils.parseNum(dataGlobal?.indicadores_macro?.ipc_mensual?.valor);
    if (!Number.isFinite(teaPct) || teaPct <= 0 || ipc === null) return null;
    const tna = BF.utils.teaToTna(teaPct);
    const tem = tna !== null ? (tna / 100 / 12) * 100 : (Math.pow(1 + teaPct / 100, 1 / 12) - 1) * 100;
    const real = tem - ipc;
    const rem12 = BF.utils.parseNum(dataGlobal?.indicadores_macro?.rem_12m?.valor);
    const remMensual = rem12 !== null ? (rem12 / 100 / 12) * 100 : null;
    const realVsRem = remMensual !== null ? tem - remMensual : null;
    return { tem, ipc, real, remMensual, realVsRem };
  }

  function renderRealRateBadgeHtml(teaPct) {
    const info = calcRealMonthlyRate(teaPct);
    if (!info) return "";
    const absStr = Math.abs(info.real).toLocaleString("es-AR", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1
    });
    const cls = info.real >= 0 ? "bf-badge--real-pos" : "bf-badge--real-neg";
    const sign = info.real > 0 ? "+" : info.real < 0 ? "-" : "";
    const text = `${sign}${absStr} p.p. vs. inflación`;
    const tip = "Rendimiento mensual estimado (TNA/12) vs. última inflación mensual informada";
    return `<span class="bf-badge ${cls}" title="${tip}">${text}</span>`;
  }

  function getCaTypeLabel(row) {
    const raw = `${row?.nombreCompleto || ""} ${row?.denominacion || ""}`.trim();
    if (/d[oó]lar|usd/i.test(raw)) return "Caja de ahorro en dólares";
    if (/extranjera/i.test(raw)) return "Caja de ahorro en moneda extranjera";
    if (/corriente/i.test(raw)) return "Cuenta corriente en pesos";
    return "Caja de ahorro en pesos";
  }

  function renderCellContent(row, col) {
    const { fmtVal, calcPlazoFijoYield, parseNum, fmtArs, getEntityTitle } = BF.utils;
    if (col === "descripcionEntidad") {
      return bankLinkHtml(getEntityTitle(row), "sm");
    }
    if (col === "__ca_tipo") {
      return BF.utils.escapeHtml(getCaTypeLabel(row));
    }
    if (col === "productosIntegrantes") {
      return renderPackageChipsHtml(row[col]);
    }
    if (col === "extraccionCajeros") {
      const val = parseNum(row[col]);
      return val !== null ? fmtArs(val, 0) : `<span style="color:var(--text-muted);">No informado en BCRA</span>`;
    }
    if (col === "__pf_est") {
      const tea = parseNum(row.tasaEfectivaAnualMinima);
      const res = calcPlazoFijoYield(pfMonto, pfDias, tea);
      return res ? `<strong class="tabular-nums">+${fmtArs(res.ganancia, 0)}</strong>` : "—";
    }
    return fmtVal(row[col], col);
  }

  function renderPromocionesSection() {
    const container = document.getElementById("results-container");
    const pagination = document.getElementById("pagination-bar");
    const kpiHost = document.getElementById("kpis");
    if (!container) return;

    const { normalizeText, escapeHtml, renderBankAvatarHtml, fmtDate } = BF.utils;
    const searchInput = document.getElementById("filter-search");
    const bankSel = document.getElementById("filter-bank");
    const rubroSel = document.getElementById("filter-extra");
    const medioSel = document.getElementById("filter-medio");
    const clearBtn = document.getElementById("btn-clear-filters");

    const q = normalizeText(searchInput ? searchInput.value : "").toLowerCase();
    const bankFilter = bankSel ? bankSel.value : "";
    const rubroFilter = rubroSel ? rubroSel.value : "";
    const medioFilter = medioSel && !medioSel.hidden ? medioSel.value : "";

    if (clearBtn) {
      clearBtn.hidden = !(q || bankFilter || rubroFilter || medioFilter);
    }

    const activePromos = getActivePromociones();
    const filtered = activePromos.filter((p) => {
      if (soloMisEntidades && misEntidades.length && !matchesMyEntities(p.entidad)) return false;
      if (bankFilter && p.entidad !== bankFilter) return false;
      if (rubroFilter && p.rubro !== rubroFilter) return false;
      if (medioFilter && p.medio_pago !== medioFilter) return false;
      if (q) {
        const hay = normalizeText(
          `${p.entidad} ${p.titulo} ${p.rubro} ${p.medio_pago} ${p.beneficio} ${p.dias} ${p.condicion}`
        ).toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (sortMode === "bank-asc") {
        return String(a.entidad || "").localeCompare(String(b.entidad || ""), "es");
      }
      if (sortMode === "expiring") {
        const va = a.vigencia_hasta ? String(a.vigencia_hasta) : "9999-12-31";
        const vb = b.vigencia_hasta ? String(b.vigencia_hasta) : "9999-12-31";
        if (va !== vb) return va.localeCompare(vb);
        return (Number(b.porcentaje) || 0) - (Number(a.porcentaje) || 0);
      }
      // "best": Mayor % descuento primero
      const pa = Number(a.porcentaje) || 0;
      const pb = Number(b.porcentaje) || 0;
      if (pb !== pa) return pb - pa;
      return String(a.entidad || "").localeCompare(String(b.entidad || ""), "es");
    });

    const { getBankWebsiteUrl, getBankEntry, isBankEntity } = BF.utils;
    const portalMap = new Map();
    const addPortal = (nombre, categoria, url) => {
      const cleanName = String(nombre || "").trim();
      const cleanUrl = String(url || "").trim();
      if (!cleanName || !cleanUrl) return;
      const entry = getBankEntry ? getBankEntry(cleanName) : null;
      const key = entry?.key || normalizeText(cleanName).toLowerCase();
      if (!portalMap.has(key)) {
        portalMap.set(key, { nombre: cleanName, categoria, url: cleanUrl });
      }
    };

    (promocionesData?.portales_oficiales || []).forEach((pt) => {
      addPortal(pt.nombre, pt.categoria || pt.tipo || "Banco", pt.url);
    });

    (entidadesExtra || []).forEach((e) => {
      const cat = e.categoria === "wallet" ? "Billetera" : "Banco";
      const url = e.web || getBankWebsiteUrl(e.nombre);
      addPortal(e.nombre, cat, url);
    });

    Object.keys(entidadesInfoMap || {}).forEach((name) => {
      const info = entidadesInfoMap[name];
      const url = info?.web || getBankWebsiteUrl(name);
      if (!url) return;
      const isWallet = /billetera|psp/i.test(String(info?.tipo || ""));
      addPortal(name, isWallet ? "Billetera" : (isBankEntity(name) ? "Banco" : "Banco"), url);
    });

    const portales = [...portalMap.values()];
    if (kpiHost) {
      const entidadesCount = new Set(activePromos.map((p) => p.entidad)).size;
      const rubrosCount = new Set(activePromos.map((p) => p.rubro)).size;
      kpiHost.innerHTML = [
        { label: "Promociones activas", value: filtered.length.toLocaleString("es-AR"), sub: "Con vigencia al día" },
        { label: "Entidades", value: entidadesCount.toLocaleString("es-AR"), sub: "Bancos y billeteras" },
        { label: "Rubros", value: rubrosCount.toLocaleString("es-AR"), sub: "Categorías cubiertas" },
        { label: "Portales oficiales", value: portales.length.toLocaleString("es-AR"), sub: "Bancos y billeteras" }
      ]
        .map(
          (k) => `<div class="bf-card bf-kpi">
            <span class="bf-kpi-label">${escapeHtml(k.label)}</span>
            <strong class="bf-kpi-value tabular-nums">${escapeHtml(k.value)}</strong>
            <span class="bf-kpi-sub">${escapeHtml(k.sub)}</span>
          </div>`
        )
        .join("");
    }

    const visibles = filtered.slice(0, limiteVisible);
    if (pagination) {
      if (filtered.length > visibles.length) {
        pagination.hidden = false;
        pagination.innerHTML = `<span class="bf-pagination-info tabular-nums">Mostrando ${visibles.length.toLocaleString("es-AR")} de ${filtered.length.toLocaleString("es-AR")}</span>
          <button type="button" id="btn-load-more-promos" class="bf-btn bf-btn-sm">Ver más</button>`;
        pagination.querySelector("#btn-load-more-promos")?.addEventListener("click", () => {
          limiteVisible += BF.CONFIG.PAGE_SIZE;
          renderPromocionesSection();
        });
      } else {
        pagination.hidden = true;
        pagination.innerHTML = "";
      }
    }

    const counterHtml = `<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:0.5rem;margin-bottom:0.75rem;font-size:0.8rem;color:var(--text-secondary);">
      <span>Mostrando <strong class="tabular-nums" style="color:var(--text-primary);">${visibles.length}</strong> de <strong class="tabular-nums" style="color:var(--text-primary);">${filtered.length}</strong> promociones y <strong class="tabular-nums" style="color:var(--text-primary);">${portales.length}</strong> portales oficiales</span>
    </div>`;

    const cardsHtml = visibles.length
      ? `<div class="bf-cards-grid">
          ${visibles
            .map((p) => {
              const vigStr = p.vigencia_hasta ? fmtDate(p.vigencia_hasta) : "Ver portal oficial";
              return `<article class="bf-card bf-product-card">
                <div class="bf-product-head">
                  ${renderBankAvatarHtml(p.entidad, "sm")}
                  <div style="min-width:0;flex:1;">
                    <div style="font-size:0.78rem;color:var(--text-secondary);font-weight:600;">${escapeHtml(p.entidad)}</div>
                    <h3 class="bf-product-title" style="margin:0.15rem 0 0;font-size:0.95rem;">${escapeHtml(p.titulo)}</h3>
                  </div>
                </div>
                <div class="bf-badge-row">
                  <span class="bf-badge bf-badge-best">${escapeHtml(p.beneficio)}</span>
                  <span class="bf-badge">${escapeHtml(p.rubro)}</span>
                  <span class="bf-badge">${escapeHtml(p.medio_pago)}</span>
                </div>
                <div class="bf-product-metrics">
                  <div><span class="bf-metric-k">Días: </span><strong class="bf-metric-v">${escapeHtml(p.dias || "Consultar")}</strong></div>
                  <div><span class="bf-metric-k">Tope: </span><strong class="bf-metric-v">${escapeHtml(p.tope || "Según portal")}</strong></div>
                </div>
                <p style="margin:0;font-size:0.76rem;color:var(--text-secondary);line-height:1.4;">${escapeHtml(p.condicion || "")}</p>
                <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;padding-top:0.5rem;border-top:1px solid var(--border);margin-top:auto;">
                  <span style="font-size:0.72rem;color:var(--text-muted);" class="tabular-nums">Vigencia: ${escapeHtml(vigStr)}</span>
                  <a href="${escapeHtml(p.url_oficial || "#")}" target="_blank" rel="noopener" class="bf-btn bf-btn-sm">Portal oficial ↗</a>
                </div>
              </article>`;
            })
            .join("")}
        </div>`
      : `<div class="bf-card bf-empty">No encontramos promociones con los filtros actuales. Probá limpiando la búsqueda o consultá los portales oficiales abajo.</div>`;

    const portalsHtml = portales.length
      ? `<details class="bf-card bf-portals-box" open style="margin-top:1rem;">
          <summary class="bf-details-summary" style="font-size:0.92rem;color:var(--text-primary);">
            Ver promociones oficiales de cada banco y billetera (${portales.length})
          </summary>
          <p style="margin:0.5rem 0 0.75rem;font-size:0.76rem;color:var(--text-secondary);line-height:1.45;">
            Las promociones comerciales cambian según cada entidad y no cuentan con una API unificada del BCRA. Verificá vigencia, comercios adheridos y topes en los portales oficiales:
          </p>
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:0.6rem;margin-bottom:0.85rem;">
            <div class="bf-quick-pills" role="group" aria-label="Filtrar portales oficiales">
              <button type="button" class="bf-quick-btn is-active" data-portal-cat="all">Todos (${portales.length})</button>
              <button type="button" class="bf-quick-btn" data-portal-cat="Banco">Bancos (${portales.filter((p) => p.categoria === "Banco").length})</button>
              <button type="button" class="bf-quick-btn" data-portal-cat="Billetera">Billeteras (${portales.filter((p) => p.categoria === "Billetera").length})</button>
            </div>
            <input id="portals-search" type="search" class="bf-input" placeholder="Buscar banco o billetera..." aria-label="Buscar portal oficial" style="max-width:260px;width:100%;" />
          </div>
          <div id="portals-grid" class="bf-portals-grid">
            ${portales
              .map(
                (pt) => `<a href="${escapeHtml(pt.url)}" target="_blank" rel="noopener" class="bf-portal-link" data-portal-item data-cat="${escapeHtml(pt.categoria)}" data-name="${escapeHtml(normalizeText(pt.nombre).toLowerCase())}">
                  <span class="bf-portal-name">${escapeHtml(pt.nombre)}</span>
                  <span class="bf-portal-type">${escapeHtml(pt.categoria)} ↗</span>
                </a>`
              )
              .join("")}
          </div>
        </details>`
      : "";

    container.innerHTML = `${counterHtml}${cardsHtml}${portalsHtml}`;
    BF.utils.hydrateBankAvatars(container);

    const portalsGrid = container.querySelector("#portals-grid");
    const portalsSearch = container.querySelector("#portals-search");
    let activePortalCat = "all";

    const filterPortals = () => {
      if (!portalsGrid) return;
      const pq = normalizeText(portalsSearch ? portalsSearch.value : "").toLowerCase();
      portalsGrid.querySelectorAll("[data-portal-item]").forEach((el) => {
        const matchCat = activePortalCat === "all" || el.dataset.cat === activePortalCat;
        const matchQ = !pq || (el.dataset.name || "").includes(pq);
        el.hidden = !(matchCat && matchQ);
      });
    };

    container.addEventListener("click", (e) => {
      const catBtn = e.target.closest("[data-portal-cat]");
      if (!catBtn) return;
      activePortalCat = catBtn.dataset.portalCat || "all";
      container.querySelectorAll("[data-portal-cat]").forEach((b) => {
        b.classList.toggle("is-active", b === catBtn);
      });
      filterPortals();
    });
    portalsSearch?.addEventListener("input", filterPortals);
  }

  function renderResults() {
    const container = document.getElementById("results-container");
    const pagination = document.getElementById("pagination-bar");
    if (!container || !dataGlobal) return;

    if (seccionActiva === "promociones") {
      renderPromocionesSection();
      return;
    }

    const registros = filtrarYOrdenar();
    lastFilteredRows = registros;
    const stats = computeBadgeStats(registros, seccionActiva);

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

      const getColAlignCls = (c) => {
        if (BF.utils.isNumericKey(c)) return "is-num";
        if (c === "canalConstitucion" || c === "procesoSimplificadoDebidaDiligencia") return "is-center";
        return "";
      };

      const thead = `<tr>
        ${cols
          .map((c) => {
            const arrow = sortMode !== "bank-asc" && sortMode !== "bank-desc" && activeCol === c
              ? activeDir === "asc"
                ? " ▲"
                : " ▼"
              : "";
            const alignCls = getColAlignCls(c);
            return `<th class="${alignCls}" data-sort="${c}">${withAcronymInfo(BF.utils.escapeHtml(BF.utils.fmtKey(c, pfDias)))}${arrow}</th>`;
          })
          .join("")}
        <th class="is-center">Comparar</th>
      </tr>`;

      const tbody = visibles
        .map((row, idx) => {
          const rid = getRowId(row, seccionActiva);
          const checked = seleccionados.some((s) => s.id === rid);
          const isTop = idx === 0 && sortMode === "best";
          const badges = getRowBadges(row, stats, seccionActiva, isTop);

          const cells = cols
            .map((c) => {
              const alignCls = BF.utils.isNumericKey(c)
                ? "is-num tabular-nums"
                : c === "canalConstitucion" || c === "procesoSimplificadoDebidaDiligencia"
                  ? "is-center"
                  : "";
              let content = renderCellContent(row, c);
              if (c === "nombreCompleto" || (c === "descripcionEntidad" && !cols.includes("nombreCompleto"))) {
                content += renderBadgesHtml(badges);
                if (seccionActiva === "plazos_fijos") {
                  const realBadge = renderRealRateBadgeHtml(BF.utils.parseNum(row.tasaEfectivaAnualMinima));
                  if (realBadge) content += `<div class="bf-badge-row">${realBadge}</div>`;
                }
              }
              return `<td class="${alignCls}">${content}</td>`;
            })
            .join("");

          return `<tr>
            ${cells}
            <td class="is-center">
              <button type="button" class="bf-btn bf-btn-sm ${checked ? "is-selected" : ""}" data-compare-idx="${idx}">
                ${checked ? "✓ En comparador" : "+ Comparar"}
              </button>
            </td>
          </tr>`;
        })
        .join("");

      const actionWidth = 11;
      const getColWidth = (c, idx) => {
        if (seccionActiva === "paquetes") {
          const map = {
            descripcionEntidad: 20,
            nombreCompleto: 18,
            productosIntegrantes: 29,
            comisionMaximaMantenimiento: 11,
            segmento: 11
          };
          return `${map[c] || 11}%`;
        }
        if (seccionActiva === "cajas_ahorro") {
          if (c === "descripcionEntidad") return "46%";
          if (c === "__ca_tipo") return "28%";
          return "15%";
        }
        if (cols.length === 5) {
          const w5 = [22, 22, 13, 13, 19];
          return `${w5[idx] || 15}%`;
        }
        const w6 = [22, 22, 11, 11, 13, 10];
        return `${w6[idx] || 12}%`;
      };

      const colgroup = `<colgroup>
        ${cols.map((c, idx) => `<col style="width:${getColWidth(c, idx)};" />`).join("")}
        <col style="width:${actionWidth}%;" />
      </colgroup>`;

      container.innerHTML = `<div class="bf-scroll-hint" aria-hidden="true">Deslizá para ver más →</div>
      <div class="bf-table-wrap">
        <table class="bf-table">
          ${colgroup}
          <thead>${thead}</thead>
          <tbody>${tbody}</tbody>
        </table>
      </div>`;
    } else {
      const metricCols = cols
        .filter((c) => c !== "descripcionEntidad" && c !== "nombreCompleto" && c !== "productosIntegrantes")
        .slice(0, 4);

      const cardsHtml = visibles
        .map((row, idx) => {
          const entity = BF.utils.getEntityTitle(row);
          const product = BF.utils.getProductTitle(row) || "Producto financiero";
          const rid = getRowId(row, seccionActiva);
          const checked = seleccionados.some((s) => s.id === rid);
          const isTop = idx === 0 && sortMode === "best";
          const badges = getRowBadges(row, stats, seccionActiva, isTop);

          const pkgChips =
            seccionActiva === "paquetes" && row.productosIntegrantes
              ? `<div style="margin-top:0.5rem;">${renderPackageChipsHtml(row.productosIntegrantes)}</div>`
              : "";

          const metrics = metricCols
            .map(
              (c) => `<div>
              <div class="bf-metric-k">${BF.utils.escapeHtml(BF.utils.fmtKey(c, pfDias))}</div>
              <div class="bf-metric-v tabular-nums">${renderCellContent(row, c)}</div>
            </div>`
            )
            .join("");

          const realBadgeHtml =
            seccionActiva === "plazos_fijos"
              ? renderRealRateBadgeHtml(BF.utils.parseNum(row.tasaEfectivaAnualMinima))
              : "";

          return `<article class="bf-card bf-product-card">
            <div>
              <div class="bf-product-head">${bankLinkHtml(entity, "md")}</div>
              <h3 class="bf-product-title">${BF.utils.escapeHtml(product)}</h3>
              ${renderBadgesHtml(badges)}
              ${realBadgeHtml ? `<div class="bf-badge-row" style="margin-top:0.3rem;">${realBadgeHtml}</div>` : ""}
              ${pkgChips}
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

  function buildCompareTechnicalRows(item) {
    const d = item?.data || {};
    const sec = item?.sectionId || seccionActiva;
    const {
      parseNum,
      fmtArs,
      fmtDate,
      fmtVal,
      formatProductName,
      formatCanalLabel,
      teaToTna,
      cleanDisplayText,
      escapeHtml,
      getBankWebsiteUrl
    } = BF.utils;

    const notInf = `<span style="color:var(--text-muted);">No informado en BCRA</span>`;
    const fmtPct = (n) =>
      n !== null
        ? `${n.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
        : notInf;
    const fmtMoney = (v) => {
      const n = parseNum(v);
      return n !== null ? fmtArs(n, 0) : notInf;
    };
    const fmtTxt = (v) => {
      const s = cleanDisplayText(v);
      return s && !/^[-0.]+$/.test(s) ? escapeHtml(s) : notInf;
    };
    const cleanInfoText = (v) => {
      const s = cleanDisplayText(v);
      return s && !/^[-0.]+$/.test(s) ? s : "";
    };
    const siteUrl = getBankWebsiteUrl(item.entity);
    const siteHtml = siteUrl
      ? `<a href="${escapeHtml(siteUrl)}" target="_blank" rel="noopener" class="bf-footer-ext">Sitio oficial ↗</a>`
      : notInf;

    const rows = [];
    const add = (label, valHtml) => rows.push({ label, valHtml });

    if (sec === "plazos_fijos") {
      const tea = parseNum(d.tasaEfectivaAnualMinima);
      const tna = tea !== null ? teaToTna(tea) : null;
      const tem = tea !== null && tea > 0 ? (Math.pow(1 + tea / 100, 1 / 12) - 1) * 100 : null;
      const realBadge = tea !== null ? renderRealRateBadgeHtml(tea) : "";
      const minDias = parseNum(d.plazoMinimoInvertirDias);
      const canal = formatCanalLabel(d.canalConstitucion);
      const infoRaw = cleanDisplayText(d.masInformacion);
      let reqCliente = "Consultar si exige cuenta previa";
      if (/no\s+cliente|sin\s+cuenta|web/i.test(infoRaw)) {
        reqCliente = "Disponible para no clientes / web";
      } else if (/cliente|cuenta|home\s*banking/i.test(`${infoRaw} ${d.canalConstitucion || ""}`)) {
        reqCliente = "Requiere cuenta o acceso en la entidad (verificar modalidad no clientes)";
      }

      add("Denominación / Producto", fmtTxt(formatProductName(d.nombreCompleto) || item.product));
      add("Moneda", fmtTxt(d.denominacion || (/uva/i.test(d.nombreCompleto || "") ? "UVA" : "Pesos (BCRA)")));
      add("TNA (estimada)", fmtPct(tna));
      add("TEA mínima", fmtPct(tea));
      add("TEM (mensual)", tem !== null ? `${fmtPct(tem)}${realBadge ? ` <div style="margin-top:0.25rem;">${realBadge}</div>` : ""}` : notInf);
      add("Plazo mínimo / máximo", `${minDias !== null ? `${minDias.toLocaleString("es-AR")} días` : "No informado"} / Máx.: no informado en BCRA`);
      add("Monto mínimo / máximo", `${fmtMoney(d.montoMinimoInvertir)} / Máx.: no informado en BCRA`);
      add("Canal de constitución", escapeHtml(canal));
      add("¿Requiere ser cliente / tener cuenta?", escapeHtml(reqCliente));
      add("Condiciones / Más información", infoRaw ? escapeHtml(infoRaw) : notInf);
      add("Sitio oficial", siteHtml);
    } else if (sec === "cajas_ahorro") {
      const alta = String(d.procesoSimplificadoDebidaDiligencia || "").trim().toUpperCase();
      add("Producto", fmtTxt(formatProductName(d.nombreCompleto) || "Caja de ahorro estándar"));
      add("Tipo y moneda", escapeHtml(getCaTypeLabel(d)));
      add("Alta digital", alta === "SI" ? "Sí" : alta === "NO" ? "No" : notInf);
      add("Comisión de mantenimiento", d.comisionMaximaMantenimiento !== undefined ? fmtMoney(d.comisionMaximaMantenimiento) : notInf);
      add("Comisiones informadas en BCRA", d.masInformacion ? fmtTxt(d.masInformacion) : notInf);
      add("Canal / Requisitos", d.canalConstitucion || d.beneficiario ? fmtTxt(d.canalConstitucion || d.beneficiario) : notInf);
      add("Fecha información BCRA", d.fechaInformacion ? fmtDate(d.fechaInformacion) : notInf);
      add("Sitio oficial", siteHtml);
    } else if (sec === "paquetes") {
      const mens = parseNum(d.comisionMaximaMantenimiento);
      const anual = mens !== null ? mens * 12 : null;
      const reqs = [];
      if (parseNum(d.ingresoMinimoMensual) !== null) reqs.push(`Ingreso mín.: ${fmtArs(parseNum(d.ingresoMinimoMensual), 0)}`);
      if (parseNum(d.antiguedadLaboralMinimaMeses) !== null) reqs.push(`Antigüedad: ${parseNum(d.antiguedadLaboralMinimaMeses)} meses`);
      if (parseNum(d.edadMaximaSolicitada) !== null) reqs.push(`Edad máx.: ${parseNum(d.edadMaximaSolicitada)} años`);

      add("Nombre del paquete", fmtTxt(formatProductName(d.nombreCompleto) || item.product));
      add("Comisión máx. mensual (sin bonif., IVA incl.)", fmtMoney(d.comisionMaximaMantenimiento));
      add("Comisión máx. anual (sin bonif.)", anual !== null ? fmtArs(anual, 0) : notInf);
      add("Productos incluidos", d.productosIntegrantes ? renderPackageChipsHtml(d.productosIntegrantes) : notInf);
      add("Beneficiarios / Segmento", [cleanDisplayText(d.segmento), cleanDisplayText(d.beneficiarios)].filter(Boolean).map(escapeHtml).join(" · ") || notInf);
      add("Requisitos informados", reqs.length ? escapeHtml(reqs.join(" · ")) : notInf);
      add("Condiciones de bonificación", cleanDisplayText(d.masInformacion) ? escapeHtml(cleanDisplayText(d.masInformacion)) : `<span style="color:var(--text-muted);">BCRA no informa monto mínimo para bonificar</span>`);
      add("Sitio oficial", siteHtml);
    } else if (sec === "tarjetas_credito") {
      const mant = parseNum(d.comisionMaximaAdministracionMantenimiento);
      const renov = parseNum(d.comisionMaximaRenovacion);
      const infoTxt = cleanInfoText(d.masInformacion);
      const zeroContext = infoTxt
        ? escapeHtml(infoTxt)
        : "Condición no detallada en BCRA — verificar en tarifario oficial";

      const fmtCardFee = (num, isAnnual = false) => {
        if (num === null) return notInf;
        if (num === 0) {
          return `$0 <div style="font-size:0.74rem;color:var(--text-muted);margin-top:0.2rem;">${zeroContext}</div>`;
        }
        return isAnnual ? fmtArs(num, 0) : `${fmtArs(num, 0)} / mes (${fmtArs(num * 12, 0)} / año)`;
      };

      const reqs = [];
      if (parseNum(d.ingresoMinimoMensual) !== null) reqs.push(`Ingreso mín.: ${fmtArs(parseNum(d.ingresoMinimoMensual), 0)}`);
      if (parseNum(d.antiguedadLaboralMinimaMeses) !== null) reqs.push(`Antigüedad: ${parseNum(d.antiguedadLaboralMinimaMeses)} meses`);
      if (parseNum(d.edadMaximaSolicitada) !== null) reqs.push(`Edad máx.: ${parseNum(d.edadMaximaSolicitada)} años`);

      add("Marca y categoría", [cleanDisplayText(formatProductName(d.nombreCompleto)), cleanDisplayText(d.segmento)].filter(Boolean).map(escapeHtml).join(" · ") || notInf);
      add("Comisión mantenimiento", fmtCardFee(mant, false));
      add("Comisión renovación anual", fmtCardFee(renov, true));
      add("TEA financiación", fmtPct(parseNum(d.tasaEfectivaAnualMaximaFinanciacion)));
      add("TEA adelanto de efectivo", fmtPct(parseNum(d.tasaEfectivaAnualMaximaAdelantoEfectivo)));
      add("Requisitos", reqs.length ? escapeHtml(reqs.join(" · ")) : notInf);
      add("Observaciones / Más información", infoTxt ? escapeHtml(infoTxt) : notInf);
      add("Sitio oficial", siteHtml);
    } else {
      // Préstamos: personales, hipotecarios, prendarios
      const tea = parseNum(d.tasaEfectivaAnualMaxima);
      const tna = tea !== null ? teaToTna(tea) : null;
      const cft = parseNum(d.costoFinancieroEfectivoTotalMaximo);
      const plazoMax = parseNum(d.plazoMaximoOtorgable);
      const relCuota = parseNum(d.relacionCuotaIngreso);
      const relTas = parseNum(d.relacionMontoTasacion);
      const cancel = parseNum(d.cargoMaximoCancelacionAnticipada);
      const reqs = [];
      if (parseNum(d.ingresoMinimoMensual) !== null) reqs.push(`Ingreso mín.: ${fmtArs(parseNum(d.ingresoMinimoMensual), 0)}`);
      if (parseNum(d.antiguedadLaboralMinimaMeses) !== null) reqs.push(`Antigüedad: ${parseNum(d.antiguedadLaboralMinimaMeses)} meses`);
      if (parseNum(d.edadMaximaSolicitada) !== null) reqs.push(`Edad máx.: ${parseNum(d.edadMaximaSolicitada)} años`);

      add("Línea / Producto", fmtTxt(formatProductName(d.nombreCompleto) || item.product));
      add("Moneda / Índice", fmtTxt(d.denominacion));
      add("TNA (estimada)", fmtPct(tna));
      add("TEA máxima", fmtPct(tea));
      add("CFT efectivo anual máx.", fmtPct(cft));
      add("Tipo de tasa", fmtTxt(d.tipoTasa));
      if (sec === "prestamos_hipotecarios" || sec === "prestamos_prendarios") {
        add("% máx. financiación / tasación", relTas !== null ? `${relTas.toLocaleString("es-AR", { maximumFractionDigits: 1 })}%` : notInf);
      }
      add("Monto mínimo / máximo", `${d.montoMinimoOtorgable !== undefined ? fmtMoney(d.montoMinimoOtorgable) : notInf} / ${fmtMoney(d.montoMaximoOtorgable)}`);
      add("Plazo máximo", plazoMax !== null ? `${plazoMax.toLocaleString("es-AR")} meses` : notInf);
      add("Cuota inicial ref.", fmtMoney(d.cuotaInicial));
      add("Relación cuota / ingreso", relCuota !== null ? `${relCuota.toLocaleString("es-AR", { maximumFractionDigits: 1 })}%` : notInf);
      add("Cargo cancelación anticipada", cancel !== null ? `${cancel.toLocaleString("es-AR", { maximumFractionDigits: 2 })}%` : notInf);
      add("Destino / Beneficiarios", [cleanDisplayText(d.destinoFondos), cleanDisplayText(d.beneficiario)].filter(Boolean).map(escapeHtml).join(" · ") || notInf);
      add("Requisitos", reqs.length ? escapeHtml(reqs.join(" · ")) : notInf);
      add("Más información", cleanDisplayText(d.masInformacion) ? escapeHtml(cleanDisplayText(d.masInformacion)) : notInf);
      add("Sitio oficial", siteHtml);
    }

    return rows;
  }

  function openCompareModal() {
    const modal = document.getElementById("compare-modal");
    const body = document.getElementById("compare-modal-body");
    const items = seleccionados.filter((s) => s.sectionId === seccionActiva);
    if (!modal || !body || !items.length) return;

    const colsStyle = `grid-template-columns: repeat(${items.length}, minmax(240px, 1fr));`;
    body.innerHTML = `<div class="bf-compare-grid" style="${colsStyle}">
      ${items
        .map((item) => {
          const rows = buildCompareTechnicalRows(item);
          const rowsHtml = rows
            .map(
              (r) => `<div class="bf-compare-row">
              <span style="color:var(--text-secondary)">${BF.utils.escapeHtml(r.label)}</span>
              <strong class="tabular-nums">${r.valHtml}</strong>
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

  const shareKeyMap = new WeakMap();
  const shareKeySections = new Set();

  function hashStringBase36(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i += 1) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36);
  }

  function ensureSectionShareKeys(sectionId) {
    if (shareKeySections.has(sectionId) || !dataGlobal) return;
    const lista = dataGlobal?.datos?.[sectionId] || [];
    const usedCounts = new Map();
    lista.forEach((row) => {
      const entity = BF.utils.getEntityTitle(row);
      const sig = [
        entity,
        row.codigoEntidad,
        row.codigoProducto,
        row.nombreCompleto,
        row.tasaEfectivaAnualMinima,
        row.tasaEfectivaAnualMaxima,
        row.costoFinancieroEfectivoTotalMaximo,
        row.comisionMaximaMantenimiento,
        row.comisionMaximaAdministracionMantenimiento,
        row.plazoMinimoInvertirDias,
        row.plazoMaximoOtorgable,
        row.montoMinimoInvertir,
        row.montoMaximoOtorgable,
        row.canalConstitucion,
        row.segmento,
        row.denominacion
      ]
        .map((v) => (v === null || v === undefined ? "" : String(v)))
        .join("|");
      const base = `${BF.utils.getEntitySlug(entity)}~${hashStringBase36(sig)}`;
      const count = (usedCounts.get(base) || 0) + 1;
      usedCounts.set(base, count);
      const key = count > 1 ? `${base}~${count}` : base;
      shareKeyMap.set(row, key);
    });
    shareKeySections.add(sectionId);
  }

  function getRowShareKey(row, sectionId = seccionActiva) {
    ensureSectionShareKeys(sectionId);
    return shareKeyMap.get(row) || BF.utils.getEntitySlug(BF.utils.getEntityTitle(row));
  }

  async function copyCompareLink(btnEl) {
    if (!seleccionados.length) return;
    const url = new URL(window.location.href);
    ["b1", "b2", "b3", "sec", "p1", "p2", "p3", "cat"].forEach((k) => url.searchParams.delete(k));

    const secId = seleccionados[0]?.sectionId || seccionActiva;
    url.searchParams.set("cat", secId);
    seleccionados
      .filter((s) => s.sectionId === secId)
      .slice(0, 3)
      .forEach((item, i) => {
        url.searchParams.set(`p${i + 1}`, getRowShareKey(item.data, secId));
      });

    const shareUrl = url.toString();
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = shareUrl;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }

    if (btnEl) {
      const prev = btnEl.textContent;
      btnEl.textContent = "¡Link copiado!";
      setTimeout(() => {
        btnEl.textContent = prev;
      }, 2000);
    }
  }

  function restoreCompareFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const secParam = params.get("cat") || params.get("sec");
    if (secParam && BF.CONFIG.SECCIONES.some((s) => s.id === secParam)) {
      seccionActiva = secParam;
    }

    if (!dataGlobal) return false;
    const lista = dataGlobal?.datos?.[seccionActiva] || [];
    const secObj = BF.CONFIG.SECCIONES.find((s) => s.id === seccionActiva);
    const restored = [];

    const productKeys = [params.get("p1"), params.get("p2"), params.get("p3")]
      .map((s) => (s || "").trim())
      .filter(Boolean);

    if (productKeys.length) {
      ensureSectionShareKeys(seccionActiva);
      productKeys.forEach((pk) => {
        const match = lista.find((row) => getRowShareKey(row, seccionActiva) === pk);
        if (match) {
          const rid = getRowId(match, seccionActiva);
          if (!restored.some((r) => r.id === rid)) {
            restored.push({
              id: rid,
              sectionId: seccionActiva,
              sectionLabel: secObj ? secObj.label : seccionActiva,
              entity: BF.utils.getEntityTitle(match),
              product: BF.utils.getProductTitle(match),
              data: match
            });
          }
        }
      });
    } else {
      const slugs = [params.get("b1"), params.get("b2"), params.get("b3")]
        .map((s) => (s || "").trim().toLowerCase())
        .filter(Boolean);
      if (!slugs.length) return false;

      slugs.forEach((slug) => {
        const match = lista.find((row) => {
          const rid = getRowId(row, seccionActiva);
          if (restored.some((r) => r.id === rid)) return false;
          const entity = BF.utils.getEntityTitle(row);
          const rowSlug = BF.utils.getEntitySlug(entity);
          if (rowSlug === slug) return true;
          const normEntity = BF.utils.normalizeText(entity).toLowerCase();
          return normEntity.includes(slug);
        });
        if (match) {
          const rid = getRowId(match, seccionActiva);
          restored.push({
            id: rid,
            sectionId: seccionActiva,
            sectionLabel: secObj ? secObj.label : seccionActiva,
            entity: BF.utils.getEntityTitle(match),
            product: BF.utils.getProductTitle(match),
            data: match
          });
        }
      });
    }

    if (restored.length) {
      seleccionados = restored
        .filter((r) => r.sectionId === seccionActiva)
        .slice(0, BF.CONFIG.MAX_COMPARE);
      return true;
    }
    return false;
  }

  function toggleCompare(idx) {
    const row = lastFilteredRows[idx];
    if (!row) return;
    seleccionados = seleccionados.filter((s) => s.sectionId === seccionActiva);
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
      // Ignora errores de almacenamiento local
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

    const tabsNav = document.getElementById("tabs");
    if (tabsNav) {
      let isDown = false;
      let startX = 0;
      let startScroll = 0;
      let dragged = false;

      tabsNav.addEventListener("mousedown", (e) => {
        if (e.button !== 0) return;
        isDown = true;
        dragged = false;
        startX = e.pageX;
        startScroll = tabsNav.scrollLeft;
        tabsNav.classList.add("is-dragging");
      });

      window.addEventListener("mousemove", (e) => {
        if (!isDown) return;
        const dx = e.pageX - startX;
        if (Math.abs(dx) > 5) dragged = true;
        tabsNav.scrollLeft = startScroll - dx;
      });

      window.addEventListener("mouseup", () => {
        if (!isDown) return;
        isDown = false;
        tabsNav.classList.remove("is-dragging");
        if (dragged) {
          setTimeout(() => {
            dragged = false;
          }, 0);
        }
      });

      tabsNav.addEventListener(
        "click",
        (e) => {
          if (dragged) {
            e.preventDefault();
            e.stopPropagation();
            dragged = false;
          }
        },
        true
      );

      tabsNav.addEventListener(
        "wheel",
        (e) => {
          if (tabsNav.scrollWidth <= tabsNav.clientWidth) return;
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            e.preventDefault();
            tabsNav.scrollLeft += e.deltaY;
          }
        },
        { passive: false }
      );
    }

    tabsNav?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-section]");
      if (!btn) return;
      const nextSec = btn.dataset.section;
      if (!nextSec || nextSec === seccionActiva) return;

      seccionActiva = nextSec;
      limiteVisible = BF.CONFIG.PAGE_SIZE;
      sortMode = "best";

      seleccionados = [];
      updateCompareBar();

      const searchInp = document.getElementById("filter-search");
      if (searchInp) searchInp.value = "";
      const bankSel = document.getElementById("filter-bank");
      if (bankSel) bankSel.value = "";
      const extraSel = document.getElementById("filter-extra");
      if (extraSel) extraSel.value = "";
      const medioSel = document.getElementById("filter-medio");
      if (medioSel) medioSel.value = "";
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

    document.getElementById("filter-medio")?.addEventListener("change", () => {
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
      const m = document.getElementById("filter-medio");
      const o = document.getElementById("filter-sort");
      if (s) s.value = "";
      if (b) b.value = "";
      if (x) x.value = "";
      if (m) m.value = "";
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

    document.getElementById("results-container")?.addEventListener("click", (e) => {
      const expandBtn = e.target.closest("[data-expand-pkg]");
      if (expandBtn) {
        const wrap = expandBtn.closest(".bf-pkg-chips");
        const extra = wrap?.querySelector(".bf-pkg-extra");
        if (extra) {
          const isHidden = extra.hidden;
          extra.hidden = !isHidden;
          const count = expandBtn.dataset.moreCount || "";
          expandBtn.textContent = isHidden ? "Ver menos" : `Ver más (+${count})`;
        }
        return;
      }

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
    document.getElementById("btn-compare-link")?.addEventListener("click", (e) => copyCompareLink(e.currentTarget));
    document.getElementById("btn-compare-modal-link")?.addEventListener("click", (e) => copyCompareLink(e.currentTarget));

    // Mis bancos y billeteras (localStorage)
    loadMyEntities();
    const btnMyEnt = document.getElementById("btn-my-entities");
    const btnFilterMyEnt = document.getElementById("btn-filter-my-entities");
    const myEntModal = document.getElementById("my-entities-modal");
    const myEntSearch = document.getElementById("my-entities-search");
    const myEntList = document.getElementById("my-entities-list");
    const btnMyEntClear = document.getElementById("btn-my-entities-clear");
    const btnMyEntClose = document.getElementById("btn-my-entities-close");

    const buildEntityCatalog = () => {
      const { getEntityTitle, normalizeText, renderBankAvatarHtml } = BF.utils;
      const map = new Map();
      const addEnt = (displayName) => {
        const clean = String(displayName || "").trim();
        if (!clean) return;
        const key = getEntityKey(clean);
        if (!key) return;
        if (!map.has(key)) {
          map.set(key, { key, label: clean, search: normalizeText(clean).toLowerCase() });
        }
      };
      [
        "Banco Nación / BNA+",
        "Banco Galicia",
        "Santander",
        "BBVA",
        "Banco Macro",
        "Banco Provincia / Cuenta DNI",
        "Banco Ciudad",
        "ICBC",
        "Banco Patagonia",
        "Banco Supervielle",
        "Banco Credicoop",
        "Banco Hipotecario",
        "Banco Comafi",
        "Brubank",
        "Mercado Pago",
        "MODO",
        "Naranja X",
        "Ualá",
        "Personal Pay",
        "Prex",
        "Claro Pay"
      ].forEach(addEnt);
      (BF.CONFIG.SECCIONES || []).forEach((s) => {
        (dataGlobal?.datos?.[s.id] || []).forEach((r) => addEnt(getEntityTitle(r)));
      });
      (promocionesData?.promociones || []).forEach((p) => addEnt(p.entidad));
      (entidadesExtra || []).forEach((e) => addEnt(e.nombre));
      return [...map.values()].sort((a, b) => a.label.localeCompare(b.label, "es"));
    };

    const syncMyEntButtons = () => {
      if (btnMyEnt) btnMyEnt.textContent = `Mis entidades (${misEntidades.length})`;
      if (btnFilterMyEnt) {
        if (!misEntidades.length) soloMisEntidades = false;
        btnFilterMyEnt.classList.toggle("is-active", soloMisEntidades);
        btnFilterMyEnt.setAttribute("aria-pressed", String(soloMisEntidades));
      }
    };

    const renderMyEntitiesModalList = () => {
      if (!myEntList) return;
      const { normalizeText, escapeHtml, renderBankAvatarHtml } = BF.utils;
      const q = normalizeText(myEntSearch ? myEntSearch.value : "").toLowerCase();
      const catalog = buildEntityCatalog().filter((e) => !q || e.search.includes(q));
      myEntList.innerHTML = catalog.length
        ? catalog
            .map((e) => {
              const active = misEntidades.includes(e.key);
              return `<button type="button" class="bf-my-ent-chip ${active ? "is-active" : ""}" data-my-ent-key="${escapeHtml(e.key)}" aria-pressed="${active}">
                ${renderBankAvatarHtml(e.label, "sm")}
                <span>${escapeHtml(e.label)}</span>
              </button>`;
            })
            .join("")
        : `<div class="bf-empty">No encontramos entidades con ese nombre.</div>`;
      BF.utils.hydrateBankAvatars(myEntList);
    };

    btnMyEnt?.addEventListener("click", () => {
      if (!myEntModal) return;
      renderMyEntitiesModalList();
      myEntModal.hidden = false;
      myEntSearch?.focus();
    });

    btnFilterMyEnt?.addEventListener("click", () => {
      if (!misEntidades.length) {
        if (myEntModal) {
          renderMyEntitiesModalList();
          myEntModal.hidden = false;
          myEntSearch?.focus();
        }
        return;
      }
      soloMisEntidades = !soloMisEntidades;
      limiteVisible = BF.CONFIG.PAGE_SIZE;
      syncMyEntButtons();
      renderResults();
    });

    myEntSearch?.addEventListener("input", renderMyEntitiesModalList);

    myEntList?.addEventListener("click", (e) => {
      const chip = e.target.closest("[data-my-ent-key]");
      if (!chip) return;
      const key = chip.dataset.myEntKey;
      if (!key) return;
      const idx = misEntidades.indexOf(key);
      if (idx >= 0) {
        misEntidades.splice(idx, 1);
      } else {
        misEntidades.push(key);
      }
      saveMyEntities();
      syncMyEntButtons();
      renderMyEntitiesModalList();
      if (soloMisEntidades) renderResults();
    });

    btnMyEntClear?.addEventListener("click", () => {
      misEntidades = [];
      soloMisEntidades = false;
      saveMyEntities();
      syncMyEntButtons();
      renderMyEntitiesModalList();
      renderResults();
    });

    btnMyEntClose?.addEventListener("click", () => {
      if (myEntModal) myEntModal.hidden = true;
      renderResults();
    });

    myEntModal?.addEventListener("click", (e) => {
      if (e.target === myEntModal) {
        myEntModal.hidden = true;
        renderResults();
      }
    });

    syncMyEntButtons();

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

    const hasRestored = restoreCompareFromUrl();
    renderTabs();
    populateFiltersForSection();
    renderResults();
    if (hasRestored) {
      updateCompareBar();
      openCompareModal();
    }
  }

  // =========================================================================
  // Página 2: Calculadora de Plazo Fijo (calculadora.html)
  // =========================================================================
  function initCalculadoraPage() {
    if (!dataGlobal) return;
    const {
      parseNum,
      getEntityTitle,
      getProductTitle,
      isBankEntity,
      isGeneralBankEntity,
      calcPlazoFijoYield,
      teaToTna,
      fmtArs,
      fmtDate,
      cleanDisplayText,
      escapeHtml
    } = BF.utils;

    // Cambio de pestañas de calculadora
    const tabsEl = document.getElementById("calc-mode-tabs");
    const panels = document.querySelectorAll("[data-calc-panel]");
    const switchCalcTab = (tabId) => {
      tabsEl?.querySelectorAll("[data-calc-tab]").forEach((btn) => {
        const isOn = btn.getAttribute("data-calc-tab") === tabId;
        btn.classList.toggle("is-active", isOn);
        btn.setAttribute("aria-selected", String(isOn));
      });
      panels.forEach((p) => {
        p.hidden = p.getAttribute("data-calc-panel") !== tabId;
      });
    };

    tabsEl?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-calc-tab]");
      if (!btn) return;
      switchCalcTab(btn.getAttribute("data-calc-tab"));
    });

    const allPf = dataGlobal?.datos?.plazos_fijos || [];
    const isUsdPfRow = (r) =>
      /d[oó]lar|usd/i.test(`${r?.denominacion || ""} ${r?.nombreCompleto || ""}`);
    const isUvaPfRow = (r) =>
      /\buva\b|unidades\s+de\s+valor\s+adquisitivo|ajustable\s*por\s*uva/i.test(
        `${r?.denominacion || ""} ${r?.nombreCompleto || ""}`
      );
    const pfArsRows = allPf.filter(
      (r) => !isUsdPfRow(r) && !isUvaPfRow(r) && parseNum(r.tasaEfectivaAnualMinima) > 0
    );
    const pfUsdRows = allPf.filter((r) => isUsdPfRow(r) && parseNum(r.tasaEfectivaAnualMinima) > 0);

    const formatearDenominacion = (rawStr, tipo = "pf") => {
      const original = cleanDisplayText(rawStr || "");
      if (!original) return tipo === "uva" ? "Hipotecario UVA" : "Plazo Fijo";

      let s = original
        .replace(/PRESTAMOSHIPOTECARIOSUVA/gi, "Préstamos Hipotecarios UVA")
        .replace(/PLAZOFIJOPRECANCELABLEUVA/gi, "Plazo Fijo Precancelable UVA")
        .replace(/PLAZOFIJOAJUSTABLEPORUVA/gi, "Plazo Fijo Ajustable por UVA")
        .replace(/^D80\s+/i, "")
        .replace(/\bPF\b/gi, "Plazo Fijo")
        .replace(/\bPH\b/gi, "Préstamo Hipotecario")
        .replace(/\bTrad\.?\b/gi, "Tradicional")
        .replace(/\bPrecanc\.?\b/gi, "Precancelable")
        .replace(/\bTelef\.?\b/gi, "Telefónico")
        .replace(/\bC\/A\b/gi, "Caja de Ahorro")
        .replace(/\bC\/AH\b/gi, "con Haberes")
        .replace(/\bC\/CUDH\b/gi, "Débito en Haberes")
        .replace(/\bAtm\s*y\s*Hb\b|\bWeb\b|\bHB\b/gi, "Online")
        .replace(/\bAPP\b/gi, "App")
        .replace(/\bRI\b/gi, "Resp. Inscriptos")
        .replace(/\bMONO\b/gi, "Monotributistas")
        .replace(/\bREL\s+DEPEN\b/gi, "Relación de Dependencia")
        .replace(/\b1ER\b/gi, "Primera")
        .replace(/\b2DA\b/gi, "Segunda")
        .replace(/\bVIVINDA\b/gi, "Vivienda")
        .replace(/\bHIPOTEACARIA\b/gi, "Hipotecaria")
        .replace(/\bINSTRANSFERIBLE\b/gi, "Intransferible")
        .replace(/\s+/g, " ")
        .trim();

      if (tipo === "uva") {
        s = s
          .replace(/^Pr[eé]stamos?\s+Hipotecarios?\s+(?:en\s+|ajustables?\s+por\s+)?UVAs?\s*(?:para\s+(?:la\s+)?(?:Compra|Adquisici[oó]n)\s+de\s+)?/i, "Hipotecario UVA · ")
          .replace(/^Con\s+Garant[ií]a\s+Hipotecaria\s+(?:Adquisici[oó]n\s+de\s+)?/i, "Hipotecario UVA · ")
          .replace(/^Hipotecarios?\s+UVA\s+/i, "Hipotecario UVA · ")
          .replace(/\s*·\s*$/, "");
        if (!/^Hipotecario\s+UVA/i.test(s)) {
          s = `Hipotecario UVA · ${s.replace(/\s*\bUVAs?\b/gi, "").trim()}`;
        }
      }

      const lowerConnectors = new Set(["de", "del", "en", "y", "para", "a", "con", "sin", "por", "hasta", "la", "el", "las", "los", "o"]);
      const keepUpper = new Set(["UVA", "USD", "PBA", "CABA", "ARS"]);
      const words = s.split(/\s+/);
      s = words
        .map((w, idx) => {
          const cleanW = w.replace(/[.,;:()]+$/g, "");
          const suffix = w.slice(cleanW.length);
          const upper = cleanW.toUpperCase();
          if (keepUpper.has(upper)) return upper + suffix;
          if (upper === "UVAS") return "UVA" + suffix;
          const low = cleanW.toLowerCase();
          if (idx > 0 && lowerConnectors.has(low) && words[idx - 1] !== "·") {
            return low + suffix;
          }
          if (!cleanW) return w;
          return cleanW.charAt(0).toUpperCase() + cleanW.slice(1).toLowerCase() + suffix;
        })
        .join(" ")
        .replace(/\s+·\s+·\s+/g, " · ")
        .replace(/\s+·\s*$/, "");

      return s;
    };

    const fmtPct = (v) =>
      v !== null && Number.isFinite(v)
        ? `${v.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
        : "—";

    const fmtUsd = (v, dec = 2) =>
      `USD ${v.toLocaleString("es-AR", { minimumFractionDigits: dec, maximumFractionDigits: dec })}`;

    const buildBankOptionsHtml = (rows) => {
      const names = [...new Set(rows.map((r) => getEntityTitle(r)).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b, "es")
      );
      const gen = names.filter((b) => isGeneralBankEntity(b));
      const others = names.filter((b) => !isGeneralBankEntity(b));
      let html = "";
      if (gen.length) {
        html += `<optgroup label="Bancos comerciales y digitales">${gen
          .map((b) => `<option value="${escapeHtml(b)}">${escapeHtml(b)}</option>`)
          .join("")}</optgroup>`;
      }
      if (others.length) {
        html += `<optgroup label="Otras entidades (mutuales / financieras)">${others
          .map((b) => `<option value="${escapeHtml(b)}">${escapeHtml(b)}</option>`)
          .join("")}</optgroup>`;
      }
      return html;
    };

    const renderPfOptionInfo = (row) => {
      if (!row) return "";
      const rawProd = getProductTitle(row) || "Plazo Fijo";
      const prod = formatearDenominacion(rawProd, "pf");
      const minDias = parseNum(row.plazoMinimoInvertirDias);
      const maxDias = parseNum(row.plazoMaximoInvertirDias);
      const minMonto = parseNum(row.montoMinimoInvertir);
      const infoRaw = cleanDisplayText(row.masInformacion);
      const isUsd = isUsdPfRow(row);
      const minMontoStr =
        minMonto !== null ? (isUsd ? fmtUsd(minMonto, 0) : fmtArs(minMonto, 0)) : "No informado";
      const plazoStr =
        minDias !== null
          ? maxDias !== null && maxDias > minDias
            ? `${minDias} a ${maxDias} días`
            : `${minDias} días`
          : "No informado";
      let reqCli = "Consultar condiciones en la entidad";
      if (/no\s+cliente|sin\s+cuenta|web/i.test(infoRaw)) {
        reqCli = "Disponible para no clientes / web";
      } else if (/cliente|cuenta/i.test(infoRaw)) {
        reqCli = "Requiere cuenta en la entidad";
      }
      return `
        <div><strong title="${escapeHtml(rawProd)}">${escapeHtml(prod)}</strong> · Plazo mín.: <strong class="tabular-nums">${plazoStr}</strong> · Mínimo: <strong class="tabular-nums">${minMontoStr}</strong></div>
        <div style="margin-top:0.2rem;color:var(--text-secondary);">${escapeHtml(reqCli)}${infoRaw && !/^[-0.]+$/.test(infoRaw) ? ` · ${escapeHtml(infoRaw)}` : ""}</div>
      `;
    };

    // -----------------------------------------------------------------------
    // 1. Plazo Fijo en Pesos + Top 5
    // -----------------------------------------------------------------------
    const arsBankSel = document.getElementById("pf-ars-bank");
    const arsOptSel = document.getElementById("pf-ars-option");
    const arsAmtInp = document.getElementById("pf-ars-amount");
    const arsDaysInp = document.getElementById("pf-ars-days");
    const arsInfoEl = document.getElementById("pf-ars-option-info");
    const arsErrEl = document.getElementById("pf-ars-error");
    const arsHeadEl = document.getElementById("pf-ars-headline");
    const arsRealEl = document.getElementById("pf-ars-real-row");
    const arsTnaEl = document.getElementById("pf-ars-tna");
    const arsTeaEl = document.getElementById("pf-ars-tea");
    const arsTemEl = document.getElementById("pf-ars-tem");
    const arsIpcEl = document.getElementById("pf-ars-ipc");
    const rankingEl = document.getElementById("pf-ranking-container");

    // Ranking Top 5 bancos de acceso general
    const bestGeneralByBank = new Map();
    pfArsRows
      .filter((r) => isGeneralBankEntity(getEntityTitle(r)))
      .forEach((r) => {
        const name = getEntityTitle(r);
        const tea = parseNum(r.tasaEfectivaAnualMinima);
        if (tea === null || tea <= 0) return;
        const prev = bestGeneralByBank.get(name);
        if (!prev || tea > prev.tea) {
          bestGeneralByBank.set(name, { name, tea, row: r });
        }
      });
    const top5Banks = [...bestGeneralByBank.values()].sort((a, b) => b.tea - a.tea).slice(0, 5);

    const getArsOptionsForBank = (bankName) =>
      pfArsRows
        .filter((r) => getEntityTitle(r) === bankName)
        .sort((a, b) => (parseNum(b.tasaEfectivaAnualMinima) || 0) - (parseNum(a.tasaEfectivaAnualMinima) || 0));

    const populateArsOptions = (bankName, selectRow = null) => {
      if (!arsOptSel) return [];
      const opts = getArsOptionsForBank(bankName);
      arsOptSel.innerHTML = opts
        .map((r, i) => {
          const tea = parseNum(r.tasaEfectivaAnualMinima);
          const tna = teaToTna(tea);
          const label = `${formatearDenominacion(getProductTitle(r) || "Plazo Fijo", "pf")} (${fmtPct(tna)} TNA)`;
          return `<option value="${i}">${escapeHtml(label)}</option>`;
        })
        .join("");
      if (selectRow) {
        const idx = opts.indexOf(selectRow);
        if (idx >= 0) arsOptSel.value = String(idx);
      }
      return opts;
    };

    if (arsBankSel && pfArsRows.length) {
      arsBankSel.innerHTML = buildBankOptionsHtml(pfArsRows);
      const accessibleBest = pfArsRows
        .filter((r) => {
          if (!isGeneralBankEntity(getEntityTitle(r))) return false;
          const m = parseNum(r.montoMinimoInvertir);
          return m === null || m <= 100000;
        })
        .sort((a, b) => (parseNum(b.tasaEfectivaAnualMinima) || 0) - (parseNum(a.tasaEfectivaAnualMinima) || 0))[0];
      const defaultBank = accessibleBest ? getEntityTitle(accessibleBest) : (top5Banks[0]?.name || getEntityTitle(pfArsRows[0]));
      arsBankSel.value = defaultBank;
      populateArsOptions(defaultBank, accessibleBest || top5Banks[0]?.row || null);
    }

    const syncArsPills = () => {
      const m = Number(arsAmtInp?.value);
      const d = Number(arsDaysInp?.value);
      document.querySelectorAll("[data-ars-amount]").forEach((b) => {
        b.classList.toggle("is-active", Number(b.dataset.arsAmount) === m);
      });
      document.querySelectorAll("[data-ars-days]").forEach((b) => {
        b.classList.toggle("is-active", Number(b.dataset.arsDays) === d);
      });
    };

    const renderPfArs = () => {
      if (!arsBankSel || !arsOptSel || !arsHeadEl) return;
      const opts = getArsOptionsForBank(arsBankSel.value);
      const row = opts[Number(arsOptSel.value)] || opts[0];
      if (arsInfoEl) arsInfoEl.innerHTML = renderPfOptionInfo(row);

      const monto = Number(arsAmtInp?.value);
      const dias = Number(arsDaysInp?.value);
      const tea = parseNum(row?.tasaEfectivaAnualMinima);
      const tna = tea !== null ? teaToTna(tea) : null;
      const tem = tea !== null && tea > 0 ? (Math.pow(1 + tea / 100, 1 / 12) - 1) * 100 : null;
      const ipc = parseNum(dataGlobal?.indicadores_macro?.ipc_mensual?.valor);

      if (arsTnaEl) arsTnaEl.textContent = fmtPct(tna);
      if (arsTeaEl) arsTeaEl.textContent = fmtPct(tea);
      if (arsTemEl) arsTemEl.textContent = fmtPct(tem);
      if (arsIpcEl) arsIpcEl.textContent = ipc !== null ? fmtPct(ipc) : "—";

      const minMonto = parseNum(row?.montoMinimoInvertir);
      const minDias = parseNum(row?.plazoMinimoInvertirDias);

      let warn = "";
      if (!Number.isFinite(monto) || monto <= 0) {
        warn = "Ingresá un monto mayor a $0 para calcular cuánto ganás.";
      } else if (minMonto !== null && monto < minMonto) {
        warn = `Este banco pide al menos ${fmtArs(minMonto, 0)} para esta opción de plazo fijo.`;
      } else if (!Number.isFinite(dias) || dias < 1) {
        warn = "Ingresá un plazo en días válido (por ejemplo, 30 días).";
      } else if (minDias !== null && dias < minDias) {
        warn = `El plazo mínimo para esta opción es de ${minDias} días.`;
      }

      if (arsErrEl) {
        arsErrEl.textContent = warn;
        arsErrEl.hidden = !warn;
      }

      if (warn || !row || tea === null) {
        arsHeadEl.textContent = "Completá un monto y plazo válidos para ver el resultado.";
        if (arsRealEl) arsRealEl.innerHTML = "";
        return;
      }

      const res = calcPlazoFijoYield(monto, dias, tea);
      if (!res) {
        arsHeadEl.textContent = "Sin datos suficientes para calcular.";
        return;
      }

      arsHeadEl.innerHTML = `En <strong class="tabular-nums">${dias} días</strong> ganás <strong class="tabular-nums">+${fmtArs(res.ganancia, 0)}</strong> y retirás <strong class="tabular-nums">${fmtArs(res.total, 0)}</strong>`;
      if (arsRealEl) {
        const realInfo = calcRealMonthlyRate(tea);
        if (realInfo) {
          const absStr = Math.abs(realInfo.real).toLocaleString("es-AR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
          const cls = realInfo.real > 0 ? "bf-badge--real-pos" : realInfo.real < 0 ? "bf-badge--real-neg" : "";
          const msg =
            realInfo.real > 0.05
              ? `Le gana a la última inflación mensual por +${absStr} p.p.`
              : realInfo.real < -0.05
                ? `Queda -${absStr} p.p. por debajo de la última inflación mensual`
                : `Empata con la última inflación mensual (${fmtPct(realInfo.ipc)})`;
          arsRealEl.innerHTML = `<span class="bf-badge ${cls}" title="Rendimiento mensual estimado (TNA/12) vs. última inflación mensual informada">${msg}</span>`;
        } else {
          arsRealEl.innerHTML = "";
        }
      }
    };

    arsBankSel?.addEventListener("change", () => {
      populateArsOptions(arsBankSel.value);
      renderPfArs();
    });
    arsOptSel?.addEventListener("change", renderPfArs);
    arsAmtInp?.addEventListener("input", () => {
      syncArsPills();
      renderPfArs();
    });
    arsDaysInp?.addEventListener("input", () => {
      syncArsPills();
      renderPfArs();
    });
    document.getElementById("pf-ars-calc")?.addEventListener("click", (e) => {
      const amtBtn = e.target.closest("[data-ars-amount]");
      if (amtBtn && arsAmtInp) {
        arsAmtInp.value = amtBtn.dataset.arsAmount;
        syncArsPills();
        renderPfArs();
        return;
      }
      const dayBtn = e.target.closest("[data-ars-days]");
      if (dayBtn && arsDaysInp) {
        arsDaysInp.value = dayBtn.dataset.arsDays;
        syncArsPills();
        renderPfArs();
      }
    });

    const renderTop5RankingTable = (container, items, onSimulate) => {
      if (!container) return;
      if (!items.length) {
        container.innerHTML = `<div class="bf-empty">No hay opciones informadas para este ranking.</div>`;
        return;
      }
      container.innerHTML = `<div class="bf-table-scroll">
        <table class="bf-table bf-ranking-table">
          <colgroup>
            <col style="width:6%" />
            <col style="width:24%" />
            <col style="width:32%" />
            <col style="width:12%" />
            <col style="width:12%" />
            <col style="width:14%" />
          </colgroup>
          <thead>
            <tr>
              <th class="is-center">#</th>
              <th>Banco</th>
              <th>Denominación</th>
              <th class="is-num">TNA</th>
              <th class="is-num">TEA</th>
              <th class="is-center">Acción</th>
            </tr>
          </thead>
          <tbody>
            ${items
              .map(
                (item, idx) => `<tr>
                  <td class="is-center tabular-nums"><strong>${idx + 1}</strong></td>
                  <td>${bankLinkHtml(item.bank, "sm")}</td>
                  <td class="bf-ranking-denom" title="${escapeHtml(item.rawDenom || item.denom)}">${escapeHtml(item.denom)}</td>
                  <td class="is-num tabular-nums"><strong>${fmtPct(item.tna)}</strong></td>
                  <td class="is-num tabular-nums" style="color:var(--text-secondary);">${fmtPct(item.tea)}</td>
                  <td class="is-center"><button type="button" class="bf-btn bf-btn-sm" data-sim-rank="${idx}">Simular</button></td>
                </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>`;
      BF.utils.hydrateBankAvatars(container);
      container.addEventListener("click", (e) => {
        const simBtn = e.target.closest("[data-sim-rank]");
        if (!simBtn) return;
        const item = items[Number(simBtn.dataset.simRank)];
        if (item) onSimulate(item);
      });
    };

    renderTop5RankingTable(
      rankingEl,
      top5Banks.map((item) => {
        const rawDenom = getProductTitle(item.row) || "Plazo Fijo";
        return {
          bank: item.name,
          rawDenom,
          denom: formatearDenominacion(rawDenom, "pf"),
          tna: teaToTna(item.tea),
          tea: item.tea,
          row: item.row
        };
      }),
      (item) => {
        if (!arsBankSel) return;
        arsBankSel.value = item.bank;
        populateArsOptions(item.bank, item.row);
        renderPfArs();
        document.getElementById("pf-ars-calc")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    );

    syncArsPills();
    renderPfArs();

    // -----------------------------------------------------------------------
    // 2. Plazo Fijo en Dólares + Top 5
    // -----------------------------------------------------------------------
    const usdBankSel = document.getElementById("pf-usd-bank");
    const usdOptSel = document.getElementById("pf-usd-option");
    const usdAmtInp = document.getElementById("pf-usd-amount");
    const usdDaysInp = document.getElementById("pf-usd-days");
    const usdInfoEl = document.getElementById("pf-usd-option-info");
    const usdErrEl = document.getElementById("pf-usd-error");
    const usdHeadEl = document.getElementById("pf-usd-headline");
    const usdTnaEl = document.getElementById("pf-usd-tna");
    const usdTeaEl = document.getElementById("pf-usd-tea");
    const usdTemEl = document.getElementById("pf-usd-tem");
    const usdRankingEl = document.getElementById("pf-usd-ranking-container");

    const bestGeneralUsdByBank = new Map();
    pfUsdRows
      .filter((r) => isGeneralBankEntity(getEntityTitle(r)))
      .forEach((r) => {
        const name = getEntityTitle(r);
        const tea = parseNum(r.tasaEfectivaAnualMinima);
        if (tea === null || tea <= 0) return;
        const prev = bestGeneralUsdByBank.get(name);
        if (!prev || tea > prev.tea) {
          bestGeneralUsdByBank.set(name, { name, tea, row: r });
        }
      });
    const top5UsdBanks = [...bestGeneralUsdByBank.values()].sort((a, b) => b.tea - a.tea).slice(0, 5);

    const getUsdOptionsForBank = (bankName) =>
      pfUsdRows
        .filter((r) => getEntityTitle(r) === bankName)
        .sort((a, b) => (parseNum(b.tasaEfectivaAnualMinima) || 0) - (parseNum(a.tasaEfectivaAnualMinima) || 0));

    const populateUsdOptions = (bankName, selectRow = null) => {
      if (!usdOptSel) return [];
      const opts = getUsdOptionsForBank(bankName);
      usdOptSel.innerHTML = opts
        .map((r, i) => {
          const tea = parseNum(r.tasaEfectivaAnualMinima);
          const tna = teaToTna(tea);
          return `<option value="${i}">${escapeHtml(`${formatearDenominacion(getProductTitle(r) || "Plazo Fijo USD", "pf")} (${fmtPct(tna)} TNA)`)}</option>`;
        })
        .join("");
      if (selectRow) {
        const idx = opts.indexOf(selectRow);
        if (idx >= 0) usdOptSel.value = String(idx);
      }
      return opts;
    };

    if (usdBankSel) {
      if (!pfUsdRows.length) {
        usdBankSel.innerHTML = `<option value="">Sin entidades informadas</option>`;
        if (usdErrEl) {
          usdErrEl.textContent = "Por el momento no hay plazos fijos en dólares informados en el BCRA.";
          usdErrEl.hidden = false;
        }
      } else {
        usdBankSel.innerHTML = buildBankOptionsHtml(pfUsdRows);
        const topUsd = top5UsdBanks[0]?.row || [...pfUsdRows].sort(
          (a, b) => (parseNum(b.tasaEfectivaAnualMinima) || 0) - (parseNum(a.tasaEfectivaAnualMinima) || 0)
        )[0];
        usdBankSel.value = getEntityTitle(topUsd);
        populateUsdOptions(usdBankSel.value, topUsd);
      }
    }

    renderTop5RankingTable(
      usdRankingEl,
      top5UsdBanks.map((item) => {
        const rawDenom = getProductTitle(item.row) || "Plazo Fijo en Dólares";
        return {
          bank: item.name,
          rawDenom,
          denom: formatearDenominacion(rawDenom, "pf"),
          tna: teaToTna(item.tea),
          tea: item.tea,
          row: item.row
        };
      }),
      (item) => {
        if (!usdBankSel) return;
        usdBankSel.value = item.bank;
        populateUsdOptions(item.bank, item.row);
        renderPfUsd();
        document.getElementById("pf-usd-calc")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    );

    const syncUsdPills = () => {
      const m = Number(usdAmtInp?.value);
      const d = Number(usdDaysInp?.value);
      document.querySelectorAll("[data-usd-amount]").forEach((b) => {
        b.classList.toggle("is-active", Number(b.dataset.usdAmount) === m);
      });
      document.querySelectorAll("[data-usd-days]").forEach((b) => {
        b.classList.toggle("is-active", Number(b.dataset.usdDays) === d);
      });
    };

    const renderPfUsd = () => {
      if (!usdBankSel || !usdOptSel || !usdHeadEl || !pfUsdRows.length) return;
      const opts = getUsdOptionsForBank(usdBankSel.value);
      const row = opts[Number(usdOptSel.value)] || opts[0];
      if (usdInfoEl) usdInfoEl.innerHTML = renderPfOptionInfo(row);

      const monto = Number(usdAmtInp?.value);
      const dias = Number(usdDaysInp?.value);
      const tea = parseNum(row?.tasaEfectivaAnualMinima);
      const tna = tea !== null ? teaToTna(tea) : null;
      const tem = tea !== null && tea > 0 ? (Math.pow(1 + tea / 100, 1 / 12) - 1) * 100 : null;

      if (usdTnaEl) usdTnaEl.textContent = fmtPct(tna);
      if (usdTeaEl) usdTeaEl.textContent = fmtPct(tea);
      if (usdTemEl) usdTemEl.textContent = fmtPct(tem);

      const minMonto = parseNum(row?.montoMinimoInvertir);
      const minDias = parseNum(row?.plazoMinimoInvertirDias);

      let warn = "";
      if (!Number.isFinite(monto) || monto <= 0) {
        warn = "Ingresá un monto mayor a USD 0 para simular.";
      } else if (minMonto !== null && monto < minMonto) {
        warn = `Este banco pide al menos ${fmtUsd(minMonto, 0)} para esta opción.`;
      } else if (!Number.isFinite(dias) || dias < 1) {
        warn = "Ingresá un plazo en días válido.";
      } else if (minDias !== null && dias < minDias) {
        warn = `El plazo mínimo para esta opción es de ${minDias} días.`;
      }

      if (usdErrEl) {
        usdErrEl.textContent = warn;
        usdErrEl.hidden = !warn;
      }

      if (warn || !row || tea === null) {
        usdHeadEl.textContent = "Completá un monto y plazo válidos para ver el resultado.";
        return;
      }

      const res = calcPlazoFijoYield(monto, dias, tea);
      if (!res) return;
      usdHeadEl.innerHTML = `En <strong class="tabular-nums">${dias} días</strong> ganás <strong class="tabular-nums">+${fmtUsd(res.ganancia, 2)}</strong> y retirás <strong class="tabular-nums">${fmtUsd(res.total, 2)}</strong>`;
    };

    usdBankSel?.addEventListener("change", () => {
      populateUsdOptions(usdBankSel.value);
      renderPfUsd();
    });
    usdOptSel?.addEventListener("change", renderPfUsd);
    usdAmtInp?.addEventListener("input", () => {
      syncUsdPills();
      renderPfUsd();
    });
    usdDaysInp?.addEventListener("input", () => {
      syncUsdPills();
      renderPfUsd();
    });
    document.getElementById("pf-usd-calc")?.addEventListener("click", (e) => {
      const amtBtn = e.target.closest("[data-usd-amount]");
      if (amtBtn && usdAmtInp) {
        usdAmtInp.value = amtBtn.dataset.usdAmount;
        syncUsdPills();
        renderPfUsd();
        return;
      }
      const dayBtn = e.target.closest("[data-usd-days]");
      if (dayBtn && usdDaysInp) {
        usdDaysInp.value = dayBtn.dataset.usdDays;
        syncUsdPills();
        renderPfUsd();
      }
    });
    syncUsdPills();
    renderPfUsd();

    // -----------------------------------------------------------------------
    // 3. Simulador guiado de Préstamos UVA por banco + Top 5 Hipotecarios
    // -----------------------------------------------------------------------
    initUvaSimulator(renderTop5RankingTable, formatearDenominacion);
  }

  function initUvaSimulator(renderTop5RankingTable, formatearDenominacion) {
    const bankSel = document.getElementById("uva-bank");
    const lineSel = document.getElementById("uva-line");
    const lineInfoEl = document.getElementById("uva-line-info");
    const amountInp = document.getElementById("uva-loan-amount");
    const monthsInp = document.getElementById("uva-loan-months");
    const uvaValInp = document.getElementById("uva-valor");
    const errEl = document.getElementById("uva-error");
    const headEl = document.getElementById("uva-headline");
    const subEl = document.getElementById("uva-sub-result");
    const tnaEl = document.getElementById("uva-tna");
    const teaEl = document.getElementById("uva-tea");
    const cftEl = document.getElementById("uva-cft");
    const totalUvasEl = document.getElementById("uva-total-uvas");
    const fechaEl = document.getElementById("uva-fecha");
    if (!bankSel || !lineSel || !amountInp || !monthsInp || !headEl) return;

    const {
      parseNum,
      getEntityTitle,
      getProductTitle,
      isGeneralBankEntity,
      teaToTna,
      fmtArs,
      fmtDate,
      cleanDisplayText,
      escapeHtml
    } = BF.utils;

    const uvaMacro = dataGlobal?.indicadores_macro?.uva;
    if (uvaValInp && uvaMacro && parseNum(uvaMacro.valor) > 0) {
      uvaValInp.value = String(uvaMacro.valor);
    }
    if (fechaEl) {
      fechaEl.textContent = uvaMacro?.fecha ? `BCRA ${fmtDate(uvaMacro.fecha)}` : "BCRA";
    }

    const loanCats = [
      { id: "prestamos_hipotecarios", label: "Hipotecario" },
      { id: "prestamos_personales", label: "Personal" },
      { id: "prestamos_prendarios", label: "Prendario" }
    ];

    const uvaLines = [];
    loanCats.forEach((cat) => {
      (dataGlobal?.datos?.[cat.id] || []).forEach((r) => {
        if (!/uva/i.test(String(r.denominacion || ""))) return;
        uvaLines.push({
          catLabel: cat.label,
          bank: getEntityTitle(r),
          row: r
        });
      });
    });

    const banks = [...new Set(uvaLines.map((l) => l.bank))].sort((a, b) => a.localeCompare(b, "es"));
    const genBanks = banks.filter((b) => isGeneralBankEntity(b));
    const otherBanks = banks.filter((b) => !isGeneralBankEntity(b));
    let bankOpts = "";
    if (genBanks.length) {
      bankOpts += `<optgroup label="Bancos">${genBanks.map((b) => `<option value="${escapeHtml(b)}">${escapeHtml(b)}</option>`).join("")}</optgroup>`;
    }
    if (otherBanks.length) {
      bankOpts += `<optgroup label="Otras entidades">${otherBanks.map((b) => `<option value="${escapeHtml(b)}">${escapeHtml(b)}</option>`).join("")}</optgroup>`;
    }
    bankSel.innerHTML = bankOpts || `<option value="">Sin líneas UVA informadas</option>`;
    if (genBanks.length) bankSel.value = genBanks[0];

    const getLinesForBank = (b) =>
      uvaLines
        .filter((l) => l.bank === b)
        .sort((a, b2) => (parseNum(a.row.costoFinancieroEfectivoTotalMaximo) || 999) - (parseNum(b2.row.costoFinancieroEfectivoTotalMaximo) || 999));

    const fmtPct = (v) =>
      v !== null && Number.isFinite(v)
        ? `${v.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
        : "—";

    const populateLines = (b, selectRow = null) => {
      const list = getLinesForBank(b);
      lineSel.innerHTML = list
        .map((item, idx) => {
          const tea = parseNum(item.row.tasaEfectivaAnualMaxima);
          const tna = tea !== null ? teaToTna(tea) : null;
          const cft = parseNum(item.row.costoFinancieroEfectivoTotalMaximo);
          const name = getProductTitle(item.row) || `Préstamo ${item.catLabel} UVA`;
          return `<option value="${idx}">${escapeHtml(`${item.catLabel} · ${name} (TNA ${fmtPct(tna)} · CFT ${fmtPct(cft)})`)}</option>`;
        })
        .join("");
      if (selectRow) {
        const idx = list.findIndex((item) => item.row === selectRow);
        if (idx >= 0) lineSel.value = String(idx);
      }
      return list;
    };

    const syncUvaPills = () => {
      const a = Number(amountInp.value);
      const m = Number(monthsInp.value);
      document.querySelectorAll("[data-uva-amount]").forEach((b) => {
        b.classList.toggle("is-active", Number(b.dataset.uvaAmount) === a);
      });
      document.querySelectorAll("[data-uva-months]").forEach((b) => {
        b.classList.toggle("is-active", Number(b.dataset.uvaMonths) === m);
      });
    };

    const renderUva = () => {
      const list = getLinesForBank(bankSel.value);
      const item = list[Number(lineSel.value)] || list[0];
      const r = item?.row;

      if (lineInfoEl && r) {
        const dest = cleanDisplayText(r.destinoFondos) || item.catLabel;
        const ben = cleanDisplayText(r.beneficiario) || "Consultar requisitos en entidad";
        const maxMonto = parseNum(r.montoMaximoOtorgable);
        const maxPlazo = parseNum(r.plazoMaximoOtorgable);
        lineInfoEl.innerHTML = `
          <div><strong>${escapeHtml(getProductTitle(r) || item.catLabel)}</strong> · Destino: <strong>${escapeHtml(dest)}</strong> · Máximo: <strong class="tabular-nums">${maxMonto !== null ? fmtArs(maxMonto, 0) : "No informado"}</strong> · Plazo máx.: <strong class="tabular-nums">${maxPlazo !== null ? `${maxPlazo} meses` : "No informado"}</strong></div>
          <div style="margin-top:0.2rem;color:var(--text-secondary);">Requisitos: ${escapeHtml(ben)}</div>
        `;
      }

      const tea = parseNum(r?.tasaEfectivaAnualMaxima);
      const tna = tea !== null ? teaToTna(tea) : null;
      const cft = parseNum(r?.costoFinancieroEfectivoTotalMaximo);
      if (tnaEl) tnaEl.textContent = fmtPct(tna);
      if (teaEl) teaEl.textContent = fmtPct(tea);
      if (cftEl) cftEl.textContent = fmtPct(cft);

      const monto = Number(amountInp.value);
      const meses = Number(monthsInp.value);
      const uvaVal = Number(uvaValInp?.value || 2262.32);
      const maxMonto = parseNum(r?.montoMaximoOtorgable);
      const maxPlazo = parseNum(r?.plazoMaximoOtorgable);

      let warn = "";
      if (!r) {
        warn = "No hay líneas UVA disponibles para esa selección.";
      } else if (!Number.isFinite(monto) || monto <= 0) {
        warn = "Ingresá el monto en pesos que necesitás simular.";
      } else if (maxMonto !== null && maxMonto > 0 && monto > maxMonto) {
        warn = `Esta línea presta hasta ${fmtArs(maxMonto, 0)}. Podés bajar el monto o probar otro banco.`;
      } else if (!Number.isFinite(meses) || meses < 1) {
        warn = "Ingresá un plazo en meses válido.";
      } else if (maxPlazo !== null && maxPlazo > 0 && meses > maxPlazo) {
        warn = `El plazo máximo informado para esta línea es de ${maxPlazo} meses (${Math.round(maxPlazo / 12)} años).`;
      } else if (!Number.isFinite(uvaVal) || uvaVal <= 0) {
        warn = "Ingresá un valor de UVA válido mayor a 0.";
      }

      if (errEl) {
        errEl.textContent = warn;
        errEl.hidden = !warn;
      }

      if (warn || !r) {
        headEl.textContent = "Ajustá el monto o plazo para calcular tu primera cuota.";
        if (subEl) subEl.textContent = "—";
        if (totalUvasEl) totalUvasEl.textContent = "—";
        return;
      }

      const principalUva = monto / uvaVal;
      const rateBase = tea !== null && tea >= 0 ? tea : 0;
      const monthlyRate = rateBase > 0 ? Math.pow(1 + rateBase / 100, 1 / 12) - 1 : 0;
      const cuotaUva =
        monthlyRate > 0
          ? (principalUva * monthlyRate) / (1 - Math.pow(1 + monthlyRate, -meses))
          : principalUva / meses;
      const cuotaArs = cuotaUva * uvaVal;

      headEl.innerHTML = `Tu primera cuota sería de <strong class="tabular-nums">~${fmtArs(cuotaArs, 0)} por mes</strong>`;
      if (subEl) {
        subEl.textContent = `Equivale a ${cuotaUva.toLocaleString("es-AR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} UVAs por mes · Total del préstamo: ${principalUva.toLocaleString("es-AR", { minimumFractionDigits: 0, maximumFractionDigits: 0 })} UVAs (UVA hoy: ${fmtArs(uvaVal, 2)})`;
      }
      if (totalUvasEl) {
        totalUvasEl.textContent = `${principalUva.toLocaleString("es-AR", { minimumFractionDigits: 0, maximumFractionDigits: 0 })} UVAs`;
      }
    };

    if (banks.length) {
      populateLines(bankSel.value);
    }
    syncUvaPills();
    renderUva();

    bankSel.addEventListener("change", () => {
      populateLines(bankSel.value);
      renderUva();
    });
    lineSel.addEventListener("change", renderUva);
    amountInp.addEventListener("input", () => {
      syncUvaPills();
      renderUva();
    });
    monthsInp.addEventListener("input", () => {
      syncUvaPills();
      renderUva();
    });
    uvaValInp?.addEventListener("input", renderUva);

    document.getElementById("uva-calc")?.addEventListener("click", (e) => {
      const aBtn = e.target.closest("[data-uva-amount]");
      if (aBtn) {
        amountInp.value = aBtn.dataset.uvaAmount;
        syncUvaPills();
        renderUva();
        return;
      }
      const mBtn = e.target.closest("[data-uva-months]");
      if (mBtn) {
        monthsInp.value = mBtn.dataset.uvaMonths;
        syncUvaPills();
        renderUva();
      }
    });

    // Top 5 Crédito Hipotecario UVA (menor a mayor TNA, bancos de acceso general)
    const uvaRankingEl = document.getElementById("uva-ranking-container");
    if (uvaRankingEl && typeof renderTop5RankingTable === "function") {
      const bestHipByBank = new Map();
      uvaLines
        .filter((item) => item.catLabel === "Hipotecario" && isGeneralBankEntity(item.bank))
        .forEach((item) => {
          const tea = parseNum(item.row.tasaEfectivaAnualMaxima);
          if (tea === null || !Number.isFinite(tea) || tea <= 0) return;
          const tna = teaToTna(tea);
          if (tna === null || !Number.isFinite(tna) || tna <= 0) return;
          const prev = bestHipByBank.get(item.bank);
          if (!prev || tna < prev.tna) {
            const rawDenom = getProductTitle(item.row) || "Crédito Hipotecario UVA";
            bestHipByBank.set(item.bank, {
              bank: item.bank,
              rawDenom,
              denom: formatearDenominacion ? formatearDenominacion(rawDenom, "uva") : rawDenom,
              tna,
              tea,
              row: item.row
            });
          }
        });
      const top5HipUva = [...bestHipByBank.values()].sort((a, b) => a.tna - b.tna).slice(0, 5);
      renderTop5RankingTable(uvaRankingEl, top5HipUva, (item) => {
        bankSel.value = item.bank;
        populateLines(item.bank, item.row);
        renderUva();
        document.getElementById("uva-calc")?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
  }

  // =========================================================================
  // Página 3: Directorio de Bancos (bancos.html)
  // =========================================================================
  function classifyEntity(name, extraItem = null) {
    if (extraItem && extraItem.categoria) return extraItem.categoria;
    const n = BF.utils.normalizeText(name).toUpperCase();
    if (/MERCADOLIBRE|MERCADO\s?PAGO|UALA\s?\(BILLETERA|NARANJA\s?X|PERSONAL\s?PAY|\bPREX\b|\bmodo\b|\bbelo\b|LEMON\s?CASH|ASTROPAY|CUENTA\s?DNI|BNA\+/i.test(n)) {
      return "wallet";
    }
    if (/MUTUAL|ASOCIACION|CAJA\s+DE\s+CREDITO|COOPERATIVA(?!.*BANCO\b)/i.test(n)) {
      return "mutual";
    }
    if (/COMPANIA\s+FINANCIERA|TARJETA\s+NARANJA|TARJETA|CREDICUOTAS|MONI\s+ONLINE|EFECTIVO\s+SI|CENCOSUD|FRAVEGA|CETROGAR|COPPEL|NALDO|MEGATONE|CARREFOUR|SUCREDITO|AMERICAN\s+EXPRESS|JOHN\s+DEERE|SCANIA|VOLKSWAGEN|MERCEDES-BENZ|TOYOTA|ROMBO|FCA|PSA|GPAT|SERVICIOS\s+FINANCIEROS/i.test(n)) {
      return "financial";
    }
    if (BF.utils.isBankEntity(name)) {
      return "bank";
    }
    return "financial";
  }

  function getEntityCategoryLabel(cat, extraItem = null) {
    if (extraItem?.etiquetaTipo) return extraItem.etiquetaTipo;
    if (cat === "wallet") return "PSP / Billetera virtual";
    if (cat === "bank") return "Banco";
    if (cat === "mutual") return "Mutual / Cooperativa";
    return "Financiera";
  }

  function initBancosPage() {
    if (!dataGlobal) return;
    const grid = document.getElementById("banks-grid");
    const searchInp = document.getElementById("banks-search");
    const tabsEl = document.getElementById("banks-category-tabs");
    const countEl = document.getElementById("banks-count");
    if (!grid) return;

    const {
      getEntityTitle,
      normalizeText,
      getBankWebsiteUrl,
      renderBankAvatarHtml,
      parseNum,
      escapeHtml
    } = BF.utils;

    const extraByBcraName = new Map();
    entidadesExtra.forEach((ex) => {
      if (ex.matchBcraName) {
        extraByBcraName.set(normalizeText(ex.matchBcraName).toUpperCase(), ex);
      }
    });

    const entityMap = new Map();
    BF.CONFIG.SECCIONES.forEach((sec) => {
      const rows = dataGlobal?.datos?.[sec.id] || [];
      rows.forEach((r) => {
        const rawName = getEntityTitle(r);
        if (!rawName) return;
        const normKey = normalizeText(rawName).toUpperCase();
        const extraMatch = extraByBcraName.get(normKey) || null;
        const displayName = extraMatch ? extraMatch.nombre : rawName;
        const mapKey = normalizeText(displayName).toUpperCase();
        const existing = entityMap.get(mapKey) || {
          name: displayName,
          bcraName: rawName,
          count: 0,
          paquetesCount: 0,
          extra: extraMatch,
          categoria: classifyEntity(displayName, extraMatch)
        };
        existing.count += 1;
        if (sec.id === "paquetes") existing.paquetesCount += 1;
        entityMap.set(mapKey, existing);
      });
    });

    entidadesExtra.forEach((ex) => {
      if (ex.id === "bna-mas" && entityMap.has("BANCO DE LA NACION ARGENTINA")) return;
      const mapKey = normalizeText(ex.nombre).toUpperCase();
      if (!entityMap.has(mapKey)) {
        entityMap.set(mapKey, {
          name: ex.nombre,
          bcraName: ex.matchBcraName || ex.nombre,
          count: 0,
          paquetesCount: 0,
          extra: ex,
          categoria: ex.categoria || "wallet"
        });
      }
    });

    const catOrder = { bank: 0, wallet: 1, financial: 2, mutual: 3 };
    const allEntities = [...entityMap.values()].sort((a, b) => {
      const ca = catOrder[a.categoria] ?? 9;
      const cb = catOrder[b.categoria] ?? 9;
      if (ca !== cb) return ca - cb;
      return a.name.localeCompare(b.name, "es");
    });

    // Calcular Ranking objetivo (Índice BancaFija) con datos reales de BCRA + Promociones
    const pfBestMap = new Map();
    (dataGlobal?.datos?.plazos_fijos || []).forEach((r) => {
      const txt = `${r?.denominacion || ""} ${r?.nombreCompleto || ""}`;
      if (/d[oó]lar|usd|\buva\b/i.test(txt)) return;
      const tea = parseNum(r?.tasaEfectivaAnualMinima);
      if (tea === null || tea <= 0) return;
      const entKey = getEntityKey(getEntityTitle(r));
      const prev = pfBestMap.get(entKey);
      if (prev === undefined || tea > prev) pfBestMap.set(entKey, tea);
    });

    const pkgMinFeeMap = new Map();
    (dataGlobal?.datos?.paquetes || []).forEach((r) => {
      const rawFee = r?.comisionMaximaMantenimiento;
      if (rawFee === null || rawFee === undefined || rawFee === "") return;
      const fee = parseNum(rawFee);
      if (fee === null || !Number.isFinite(fee) || fee < 0) return;
      const entKey = getEntityKey(getEntityTitle(r));
      const prev = pkgMinFeeMap.get(entKey);
      if (prev === undefined || fee < prev) pkgMinFeeMap.set(entKey, fee);
    });

    const promoCountMap = new Map();
    getActivePromociones().forEach((p) => {
      const entKey = getEntityKey(p.entidad);
      promoCountMap.set(entKey, (promoCountMap.get(entKey) || 0) + 1);
    });

    const maxPfTea = pfBestMap.size ? Math.max(...pfBestMap.values()) : 1;
    const maxPkgFee = pkgMinFeeMap.size ? Math.max(1, ...pkgMinFeeMap.values()) : 1;

    const scoredList = [];
    allEntities.forEach((item) => {
      const key = getEntityKey(item.bcraName || item.name);
      const pfTea = pfBestMap.get(key) ?? null;
      const minFee = pkgMinFeeMap.get(key) ?? null;
      const promos = promoCountMap.get(key) ?? 0;

      if (pfTea === null && minFee === null) {
        item.rank = null;
        item.score = -1;
        return;
      }

      const pfScore = pfTea !== null ? (pfTea / maxPfTea) * 50 : 0;
      const feeScore = minFee !== null ? Math.max(0, 1 - minFee / maxPkgFee) * 30 : 0;
      const promoScore = Math.min(promos, 4) * 5;
      item.score = pfScore + feeScore + promoScore;
      item.pfTea = pfTea;
      scoredList.push(item);
    });

    scoredList.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if ((b.pfTea || 0) !== (a.pfTea || 0)) return (b.pfTea || 0) - (a.pfTea || 0);
      return a.name.localeCompare(b.name, "es", { sensitivity: "base" });
    });
    scoredList.forEach((item, idx) => {
      item.rank = idx + 1;
    });

    let activeCategory = "all";
    let sortMode = "az";
    let viewMode = "cards";
    try {
      const saved = localStorage.getItem("bancafija_bancos_view");
      if (saved === "table" || saved === "cards") viewMode = saved;
    } catch {}

    const sortSel = document.getElementById("banks-sort");
    const viewCardsBtn = document.getElementById("banks-view-cards");
    const viewTableBtn = document.getElementById("banks-view-table");

    const syncBankViewButtons = () => {
      if (viewCardsBtn) {
        viewCardsBtn.classList.toggle("is-active", viewMode === "cards");
        viewCardsBtn.setAttribute("aria-pressed", String(viewMode === "cards"));
      }
      if (viewTableBtn) {
        viewTableBtn.classList.toggle("is-active", viewMode === "table");
        viewTableBtn.setAttribute("aria-pressed", String(viewMode === "table"));
      }
      grid.classList.toggle("bf-banks-grid", viewMode === "cards");
    };
    syncBankViewButtons();

    const BANKS_PAGE_SIZE = 12;
    let bankLimit = BANKS_PAGE_SIZE;
    const banksPagEl = document.getElementById("banks-pagination");

    function renderBanks() {
      const q = normalizeText(searchInp ? searchInp.value : "").toLowerCase();

      const filtered = allEntities
        .filter((item) => {
          if (activeCategory !== "all" && item.categoria !== activeCategory) return false;
          if (q) {
            const hay = normalizeText(`${item.name} ${item.bcraName} ${item.extra?.subtitulo || ""}`).toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        })
        .sort((a, b) => {
          if (sortMode === "ranking") {
            if (a.rank !== null && b.rank !== null) return a.rank - b.rank;
            if (a.rank !== null) return -1;
            if (b.rank !== null) return 1;
            return a.name.localeCompare(b.name, "es", { sensitivity: "base" });
          }
          const cmp = a.name.localeCompare(b.name, "es", { sensitivity: "base" });
          return sortMode === "za" ? -cmp : cmp;
        });

      if (countEl) {
        countEl.textContent = `${filtered.length.toLocaleString("es-AR")} entidades`;
      }

      if (!filtered.length) {
        grid.innerHTML = `<div class="bf-card bf-empty" style="grid-column:1/-1;">No encontramos entidades en esta categoría con esa búsqueda.</div>`;
        if (banksPagEl) banksPagEl.hidden = true;
        return;
      }

      const visibles = filtered.slice(0, bankLimit);
      if (banksPagEl) {
        if (filtered.length > visibles.length) {
          banksPagEl.hidden = false;
          banksPagEl.innerHTML = `<span class="bf-pagination-info tabular-nums">Mostrando ${visibles.length.toLocaleString("es-AR")} de ${filtered.length.toLocaleString("es-AR")}</span>
            <button type="button" id="btn-load-more-banks" class="bf-btn bf-btn-sm">Ver más bancos</button>`;
          banksPagEl.querySelector("#btn-load-more-banks")?.addEventListener("click", () => {
            bankLimit += BANKS_PAGE_SIZE;
            renderBanks();
          });
        } else {
          banksPagEl.hidden = true;
          banksPagEl.innerHTML = "";
        }
      }

      if (viewMode === "table") {
        const rankTip = "Orden objetivo según tasa de Plazo Fijo, comisiones informadas al BCRA y promociones vigentes";
        const rankArrow = sortMode === "ranking" ? " ▲" : "";
        const nameArrow = sortMode === "az" ? " ▲" : sortMode === "za" ? " ▼" : "";
        grid.innerHTML = `<div class="bf-card bf-table-wrap">
          <div class="bf-table-scroll">
            <table class="bf-table" style="min-width:640px;">
              <thead>
                <tr>
                  <th class="is-center" data-bank-sort="ranking" style="width:92px;cursor:pointer;" title="${rankTip}">Ranking${rankArrow}</th>
                  <th data-bank-sort="name" style="cursor:pointer;">Entidad${nameArrow}</th>
                  <th>Tipo</th>
                  <th class="is-center">Sitio oficial</th>
                  <th class="is-center">Ficha</th>
                </tr>
              </thead>
              <tbody>
                ${visibles
                  .map((item) => {
                    const siteUrl = item.extra?.url || getBankWebsiteUrl(item.bcraName) || getBankWebsiteUrl(item.name);
                    const fichaParam = item.bcraName || item.name;
                    const fichaUrl = `banco.html?entidad=${encodeURIComponent(fichaParam)}`;
                    const typeLabel = getEntityCategoryLabel(item.categoria, item.extra);
                    const rankDisplay = item.rank !== null ? `#${item.rank}` : "—";
                    return `<tr>
                      <td class="is-center tabular-nums"><strong>${rankDisplay}</strong></td>
                      <td>
                        <div class="bf-bank-cell">
                          ${renderBankAvatarHtml(item.name, "sm")}
                          <span class="bf-bank-cell-name">${escapeHtml(item.name)}</span>
                        </div>
                      </td>
                      <td><span class="bf-badge">${escapeHtml(typeLabel)}</span></td>
                      <td class="is-center">${
                        siteUrl
                          ? `<a href="${escapeHtml(siteUrl)}" target="_blank" rel="noopener" class="bf-btn bf-btn-sm">Sitio oficial ↗</a>`
                          : "—"
                      }</td>
                      <td class="is-center"><a href="${fichaUrl}" class="bf-btn bf-btn-sm">Ver ficha</a></td>
                    </tr>`;
                  })
                  .join("")}
              </tbody>
            </table>
          </div>
        </div>`;
        BF.utils.hydrateBankAvatars(grid);
        return;
      }

      grid.innerHTML = visibles
        .map((item) => {
          const siteUrl = item.extra?.url || getBankWebsiteUrl(item.bcraName) || getBankWebsiteUrl(item.name);
          const fichaParam = item.bcraName || item.name;
          const fichaUrl = `banco.html?entidad=${encodeURIComponent(fichaParam)}`;
          const typeLabel = getEntityCategoryLabel(item.categoria, item.extra);
          const typeClass = item.categoria === "wallet" ? "bf-entity-type bf-entity-type--wallet" : "bf-entity-type";

          let subText = "";
          if (item.rank !== null) {
            subText = `Ranking #${item.rank}`;
          } else {
            subText = "Sin datos comparables en BCRA";
          }

          return `<article class="bf-card bf-bank-card">
            <div class="bf-bank-card-head">
              ${renderBankAvatarHtml(item.name, "md")}
              <div style="min-width:0;">
                <h2 class="bf-bank-card-title">${escapeHtml(item.name)}</h2>
                <span class="${typeClass}">${escapeHtml(typeLabel)}</span>
                <p class="bf-bank-card-sub tabular-nums" style="margin-top:0.3rem;">${escapeHtml(subText)}</p>
              </div>
            </div>
            <div class="bf-bank-card-actions">
              <a href="${fichaUrl}" class="bf-btn bf-btn-sm">Ver ficha</a>
              ${
                siteUrl
                  ? `<a href="${escapeHtml(siteUrl)}" target="_blank" rel="noopener" class="bf-btn bf-btn-sm">Sitio oficial ↗</a>`
                  : ""
              }
            </div>
          </article>`;
        })
        .join("");

      BF.utils.hydrateBankAvatars(grid);
    }

    grid.addEventListener("click", (e) => {
      if (e.target.closest(".bf-info-btn")) return;
      const th = e.target.closest("th[data-bank-sort]");
      if (!th) return;
      const mode = th.getAttribute("data-bank-sort");
      if (mode === "ranking") {
        sortMode = "ranking";
      } else if (mode === "name") {
        sortMode = sortMode === "az" ? "za" : "az";
      }
      if (sortSel) sortSel.value = sortMode;
      bankLimit = BANKS_PAGE_SIZE;
      renderBanks();
    });

    tabsEl?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-bank-cat]");
      if (!btn) return;
      activeCategory = btn.getAttribute("data-bank-cat") || "all";
      bankLimit = BANKS_PAGE_SIZE;
      tabsEl.querySelectorAll("[data-bank-cat]").forEach((el) => {
        const isOn = el === btn;
        el.classList.toggle("is-active", isOn);
        el.setAttribute("aria-selected", String(isOn));
      });
      renderBanks();
    });

    sortSel?.addEventListener("change", () => {
      const v = sortSel.value;
      sortMode = v === "ranking" || v === "za" ? v : "az";
      bankLimit = BANKS_PAGE_SIZE;
      renderBanks();
    });

    viewCardsBtn?.addEventListener("click", () => {
      viewMode = "cards";
      try { localStorage.setItem("bancafija_bancos_view", "cards"); } catch {}
      syncBankViewButtons();
      renderBanks();
    });

    viewTableBtn?.addEventListener("click", () => {
      viewMode = "table";
      try { localStorage.setItem("bancafija_bancos_view", "table"); } catch {}
      syncBankViewButtons();
      renderBanks();
    });

    searchInp?.addEventListener("input", () => {
      bankLimit = BANKS_PAGE_SIZE;
      renderBanks();
    });
    renderBanks();
  }

  // =========================================================================
  // Página 4: Monedas y Conversor Global (dolar.html)
  // =========================================================================
  async function fetchFrankfurterData(forceRefresh = false) {
    const {
      FRANKFURTER_RATES_URL,
      FRANKFURTER_CURRENCIES_URL,
      FX_CACHE_KEY,
      FX_CACHE_TTL_MS
    } = BF.CONFIG;

    let staleCache = null;
    try {
      const raw = localStorage.getItem(FX_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.rates && typeof parsed.rates === "object") {
          staleCache = parsed;
          if (!forceRefresh && Date.now() - parsed.ts < FX_CACHE_TTL_MS) {
            return parsed;
          }
        }
      }
    } catch {
      // Ignora errores de localStorage
    }

    try {
      const [resRates, resCurrs] = await Promise.all([
        fetch(FRANKFURTER_RATES_URL, { cache: "no-store" }),
        fetch(FRANKFURTER_CURRENCIES_URL, { cache: "no-store" })
      ]);
      if (!resRates.ok) throw new Error(`HTTP ${resRates.status}`);
      const ratesArr = await resRates.json();
      const currsArr = resCurrs.ok ? await resCurrs.json() : [];

      const rates = { USD: 1 };
      let latestDate = "";
      if (Array.isArray(ratesArr)) {
        ratesArr.forEach((item) => {
          const q = String(item?.quote || "").toUpperCase();
          const r = Number(item?.rate);
          if (q && Number.isFinite(r) && r > 0) {
            rates[q] = r;
            if (item.date && item.date > latestDate) latestDate = item.date;
          }
        });
      }

      const names = {};
      const fiatCodes = new Set(["USD"]);
      if (Array.isArray(currsArr)) {
        currsArr.forEach((c) => {
          const code = String(c?.iso_code || "").toUpperCase();
          if (!code) return;
          if (c.type && c.type !== "currency") return;
          fiatCodes.add(code);
          if (c.name) names[code] = c.name;
        });
      } else {
        Object.keys(rates).forEach((k) => fiatCodes.add(k));
      }

      const payload = {
        ts: Date.now(),
        date: latestDate,
        rates,
        names,
        fiatCodes: [...fiatCodes].filter((code) => rates[code] > 0)
      };

      try {
        localStorage.setItem(FX_CACHE_KEY, JSON.stringify(payload));
      } catch {
        // Ignora cuota de almacenamiento
      }

      return payload;
    } catch {
      if (staleCache) return staleCache;
      return {
        ts: 0,
        date: "",
        rates: { USD: 1 },
        names: { USD: "Dólar estadounidense" },
        fiatCodes: ["USD"]
      };
    }
  }

  async function initDolarPage() {
    const grid = document.getElementById("dolar-grid");
    const convAmount = document.getElementById("conv-amount");
    const convFrom = document.getElementById("conv-from");
    const convTo = document.getElementById("conv-to");
    const convSwap = document.getElementById("conv-swap");
    const convType = document.getElementById("conv-type");
    const convRateWrap = document.getElementById("conv-rate-wrap");
    const convResult = document.getElementById("conv-result");
    const convBuySell = document.getElementById("conv-buy-sell");
    const convUnitRate = document.getElementById("conv-unit-rate");
    const convSourceNote = document.getElementById("conv-source-note");
    const convError = document.getElementById("conv-error");
    const toLabel = document.getElementById("conv-to-label");

    let items = [];
    let cotizacionesExtra = [];
    let fxData = null;

    const [dolarRes, cotRes, fxRes] = await Promise.allSettled([
      BF.loadDolarData(),
      fetch(BF.CONFIG.DOLAR_COTIZACIONES_URL, { cache: "no-store" }).then((r) => (r.ok ? r.json() : [])),
      fetchFrankfurterData()
    ]);

    items = dolarRes.status === "fulfilled" && Array.isArray(dolarRes.value) ? dolarRes.value : [];
    cotizacionesExtra = cotRes.status === "fulfilled" && Array.isArray(cotRes.value) ? cotRes.value : [];
    fxData = fxRes.status === "fulfilled" ? fxRes.value : { rates: { USD: 1 }, names: {}, fiatCodes: ["USD"], date: "" };

    if (!items.length && grid) {
      grid.innerHTML = `<div class="bf-card bf-empty" style="grid-column:1/-1;">No pudimos obtener las cotizaciones de DolarApi en este momento. Intentá nuevamente en unos instantes.</div>`;
    }

    const dolarStampEl = document.getElementById("dolar-updated-stamp");
    const refreshBtn = document.getElementById("dolar-refresh-btn");

    const PRIORITY_NAMES = {
      ARS: "Peso argentino",
      USD: "Dólar estadounidense",
      EUR: "Euro",
      BRL: "Real brasileño",
      UYU: "Peso uruguayo",
      CLP: "Peso chileno",
      PYG: "Guaraní paraguayo",
      GBP: "Libra esterlina",
      JPY: "Yen japonés",
      CAD: "Dólar canadiense",
      CHF: "Franco suizo",
      MXN: "Peso mexicano",
      CNY: "Yuan chino"
    };

    const DOLAR_CONVERTER_CASAS = ["oficial", "blue", "bolsa", "contadoconliqui", "tarjeta", "cripto"];
    let dolarConvItems = [];
    let eurDolarApi = null;
    let oficialVenta = 0;

    function updateLiveStamps() {
      if (dolarStampEl && items.length) {
        const latestIso = items
          .map((i) => i.raw?.fechaActualizacion)
          .filter(Boolean)
          .sort()
          .pop();
        const ts = latestIso ? BF.utils.fmtDolarTimestamp(latestIso) : "";
        dolarStampEl.textContent = ts
          ? `Última cotización informada por DolarApi: ${ts}`
          : "Cotización informada por DolarApi";
      }
    }

    function renderDolarPanelsAndGrid() {
      oficialVenta = Number(items.find((i) => i.casa === "oficial")?.raw?.venta || 0);
      const mepVenta = Number(items.find((i) => i.casa === "bolsa")?.raw?.venta || 0);
      const blueVenta = Number(items.find((i) => i.casa === "blue")?.raw?.venta || 0);
      const tarjetaVenta = Number(items.find((i) => i.casa === "tarjeta")?.raw?.venta || 0);

      dolarConvItems = items.filter((i) => DOLAR_CONVERTER_CASAS.includes(i.casa));
      eurDolarApi = cotizacionesExtra.find(
        (c) => String(c?.moneda || "").toUpperCase() === "EUR" && String(c?.casa || "").toLowerCase() === "oficial"
      );

      updateLiveStamps();

      const analysisPanel = document.getElementById("dolar-analysis-panel");
      const analysisStats = document.getElementById("dolar-analysis-stats");
      const tarjetaCallout = document.getElementById("dolar-tarjeta-callout");

      if (analysisPanel && analysisStats && tarjetaCallout && items.length) {
        const brechaMep =
          oficialVenta > 0 && mepVenta > 0 ? ((mepVenta - oficialVenta) / oficialVenta) * 100 : null;
        const brechaBlue =
          oficialVenta > 0 && blueVenta > 0 ? ((blueVenta - oficialVenta) / oficialVenta) * 100 : null;
        const diffTarjetaMepPct =
          mepVenta > 0 && tarjetaVenta > 0 ? ((tarjetaVenta - mepVenta) / mepVenta) * 100 : null;
        const diffTarjetaMep100 =
          mepVenta > 0 && tarjetaVenta > 0 ? (tarjetaVenta - mepVenta) * 100 : null;

        analysisStats.innerHTML = `
          <div class="bf-calc-stat">
            <span class="bf-calc-stat-k">Brecha Oficial vs. MEP</span>
            <strong class="bf-calc-stat-v tabular-nums">${brechaMep !== null ? `${brechaMep >= 0 ? "+" : ""}${brechaMep.toFixed(1)}%` : "Sin dato momentáneo"}</strong>
          </div>
          <div class="bf-calc-stat">
            <span class="bf-calc-stat-k">Brecha Oficial vs. Blue</span>
            <strong class="bf-calc-stat-v tabular-nums">${brechaBlue !== null ? `${brechaBlue >= 0 ? "+" : ""}${brechaBlue.toFixed(1)}%` : "Sin dato momentáneo"}</strong>
          </div>
          <div class="bf-calc-stat">
            <span class="bf-calc-stat-k">Dólar Tarjeta vs. MEP</span>
            <strong class="bf-calc-stat-v tabular-nums">${diffTarjetaMepPct !== null ? `${diffTarjetaMepPct >= 0 ? "+" : ""}${diffTarjetaMepPct.toFixed(1)}%` : "Sin dato momentáneo"}</strong>
          </div>
          <div class="bf-calc-stat">
            <span class="bf-calc-stat-k">Diferencia por USD 1</span>
            <strong class="bf-calc-stat-v tabular-nums">${mepVenta > 0 && tarjetaVenta > 0 ? BF.utils.fmtArs(Math.abs(tarjetaVenta - mepVenta), 2) : "Sin dato momentáneo"}</strong>
          </div>
        `;

        if (diffTarjetaMep100 !== null) {
          if (diffTarjetaMep100 > 0) {
            tarjetaCallout.innerHTML = `Hoy pagando tus consumos en dólares con <strong>Dólar MEP</strong> ahorrás <strong class="tabular-nums">${BF.utils.fmtArs(diffTarjetaMep100, 0)}</strong> cada <strong>USD 100</strong> frente al Dólar Tarjeta (${diffTarjetaMepPct.toFixed(1)}% menos).`;
          } else if (diffTarjetaMep100 < 0) {
            tarjetaCallout.innerHTML = `Hoy el <strong>Dólar Tarjeta</strong> resulta <strong class="tabular-nums">${BF.utils.fmtArs(Math.abs(diffTarjetaMep100), 0)}</strong> más económico cada <strong>USD 100</strong> que el Dólar MEP.`;
          } else {
            tarjetaCallout.textContent = "Hoy el Dólar Tarjeta y el Dólar MEP cotizan prácticamente a la par.";
          }
        } else {
          tarjetaCallout.textContent = "Comparativa Tarjeta vs. MEP: Sin dato momentáneo.";
        }

        analysisPanel.hidden = false;
      }

      if (grid && items.length) {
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
            const histMap = {
              oficial: "dolar_oficial",
              blue: "dolar_blue",
              bolsa: "dolar_mep",
              contadoconliqui: "dolar_ccl",
              tarjeta: "dolar_tarjeta",
              mayorista: "dolar_mayorista",
              cripto: "dolar_cripto"
            };
            const histKey = histMap[item.casa] || "";
            const sparkPts = histKey ? historicoData?.series?.[histKey] : null;
            const sparkHtml =
              Array.isArray(sparkPts) && sparkPts.length >= 2
                ? `<div class="bf-spark-wrap" title="Tendencia últimos ${sparkPts.length} días">${renderSparklineSvg(sparkPts, { label: `Dólar ${item.label}`, unit: "$", height: 34 })}</div>`
                : "";

            return `<article class="bf-card bf-dolar-card">
              <div class="bf-dolar-head">
                <div>
                  <h2 style="margin:0;font-size:1.05rem;font-weight:700;">Dólar ${withAcronymInfo(BF.utils.escapeHtml(item.label))}</h2>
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
              ${sparkHtml}
              <div class="bf-dolar-meta tabular-nums">
                <span>Spread: ${spread !== null ? BF.utils.fmtDolarPrice(spread) : "—"}</span>
                <span>${ts ? `Act. ${ts}` : ""}</span>
              </div>
            </article>`;
          })
          .join("");
      }
    }

    const priorityList = BF.CONFIG.FX_PRIORITY_CURRENCIES || Object.keys(PRIORITY_NAMES);
    const availableSet = new Set([...(fxData.fiatCodes || []), "ARS", "USD"]);
    const priorityCodes = priorityList.filter((c) => availableSet.has(c));
    const otherCodes = [...availableSet]
      .filter((c) => !priorityCodes.includes(c))
      .sort((a, b) => a.localeCompare(b, "en"));

    const getCurrencyName = (code) => PRIORITY_NAMES[code] || fxData.names?.[code] || code;

    function closeAllPickers(except = null) {
      document.querySelectorAll(".bf-fx-picker").forEach((pk) => {
        if (pk === except) return;
        const menu = pk.querySelector(".bf-fx-menu");
        const trig = pk.querySelector(".bf-fx-trigger");
        if (menu) menu.hidden = true;
        if (trig) trig.setAttribute("aria-expanded", "false");
      });
    }

    function createCurrencyPicker(pickerId, initialCode) {
      const root = document.getElementById(pickerId);
      if (!root) return null;
      const hiddenInput = root.querySelector('input[type="hidden"]');
      const trigger = root.querySelector(".bf-fx-trigger");
      const menu = root.querySelector(".bf-fx-menu");
      const search = root.querySelector(".bf-fx-search");
      const list = root.querySelector(".bf-fx-list");
      const { escapeHtml, getCurrencyFlagHtml, normalizeText } = BF.utils;

      const renderTrigger = (code) => {
        if (!trigger) return;
        const name = getCurrencyName(code);
        trigger.innerHTML = `
          ${getCurrencyFlagHtml(code, "md")}
          <span class="bf-fx-trigger-code">${escapeHtml(code)}</span>
          <span class="bf-fx-trigger-name">${escapeHtml(name)}</span>
          <svg class="bf-fx-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
        `;
      };

      const renderList = (query = "") => {
        if (!list) return;
        const q = normalizeText(query).toLowerCase().trim();
        const selected = hiddenInput?.value || initialCode;
        const match = (code) => {
          if (!q) return true;
          const hay = normalizeText(`${code} ${getCurrencyName(code)}`).toLowerCase();
          return hay.includes(q);
        };
        const pList = priorityCodes.filter(match);
        const oList = otherCodes.filter(match);

        const renderOpt = (code) => `
          <button type="button" class="bf-fx-opt ${code === selected ? "is-selected" : ""}" role="option" aria-selected="${code === selected}" data-fx-code="${escapeHtml(code)}">
            ${getCurrencyFlagHtml(code, "md")}
            <span class="bf-fx-opt-code">${escapeHtml(code)}</span>
            <span class="bf-fx-opt-name">${escapeHtml(getCurrencyName(code))}</span>
          </button>
        `;

        let html = "";
        if (pList.length) {
          html += `<div class="bf-fx-group-label">Más usadas</div>${pList.map(renderOpt).join("")}`;
        }
        if (oList.length) {
          html += `<div class="bf-fx-group-label">Otras monedas del mundo</div>${oList.map(renderOpt).join("")}`;
        }
        if (!html) {
          html = `<div style="padding:0.7rem;font-size:0.78rem;color:var(--text-muted);text-align:center;">Sin coincidencias</div>`;
        }
        list.innerHTML = html;
      };

      const setValue = (code, fireChange = false) => {
        if (!hiddenInput) return;
        hiddenInput.value = code;
        renderTrigger(code);
        renderList(search?.value || "");
        if (fireChange) {
          hiddenInput.dispatchEvent(new Event("change", { bubbles: true }));
        }
      };

      trigger?.addEventListener("click", (e) => {
        e.stopPropagation();
        const willOpen = menu?.hidden;
        closeAllPickers(willOpen ? root : null);
        if (menu) menu.hidden = !willOpen;
        trigger.setAttribute("aria-expanded", String(Boolean(willOpen)));
        if (willOpen) {
          if (search) search.value = "";
          renderList("");
          search?.focus();
        }
      });

      search?.addEventListener("input", () => renderList(search.value));
      search?.addEventListener("click", (e) => e.stopPropagation());

      list?.addEventListener("click", (e) => {
        const opt = e.target.closest("[data-fx-code]");
        if (!opt) return;
        const code = opt.getAttribute("data-fx-code");
        if (code) setValue(code, true);
        if (menu) menu.hidden = true;
        trigger?.setAttribute("aria-expanded", "false");
      });

      setValue(initialCode, false);
      return { setValue };
    }

    const fromPicker = createCurrencyPicker("conv-from-picker", "USD");
    const toPicker = createCurrencyPicker("conv-to-picker", "ARS");

    document.addEventListener("click", () => closeAllPickers(null));
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeAllPickers(null);
    });

    function syncRateSelector() {
      if (!convType || !convRateWrap || !convFrom || !convTo) return;
      const from = convFrom.value;
      const to = convTo.value;
      const isArsUsd = (from === "ARS" && to === "USD") || (from === "USD" && to === "ARS");
      const isArsEur = (from === "ARS" && to === "EUR") || (from === "EUR" && to === "ARS");

      if (!isArsUsd && !isArsEur) {
        convRateWrap.hidden = true;
        return;
      }

      convRateWrap.hidden = false;
      const prev = convType.value || "bolsa";

      if (isArsUsd) {
        convType.innerHTML = dolarConvItems
          .map(
            (item) =>
              `<option value="${item.casa}">${BF.utils.escapeHtml(item.label)} (${BF.utils.fmtDolarPrice(item.raw.venta)})</option>`
          )
          .join("");
        convType.value = dolarConvItems.some((i) => i.casa === prev) ? prev : dolarConvItems[0]?.casa || "bolsa";
      } else {
        const opts = [];
        if (eurDolarApi && Number(eurDolarApi.venta) > 0) {
          opts.push(
            `<option value="eur_oficial">Oficial DolarApi (${BF.utils.fmtDolarPrice(eurDolarApi.venta)})</option>`
          );
        }
        dolarConvItems.forEach((item) => {
          if (item.casa !== "oficial" || !eurDolarApi) {
            opts.push(
              `<option value="eur_${item.casa}">${BF.utils.escapeHtml(item.label)} (cruce vía USD)</option>`
            );
          }
        });
        opts.push(`<option value="frankfurter">Referencia internacional (Frankfurter)</option>`);
        convType.innerHTML = opts.join("");
        const preferred = eurDolarApi ? "eur_oficial" : "eur_bolsa";
        convType.value = [...convType.options].some((o) => o.value === prev) ? prev : preferred;
      }
    }

    function fmtFxAmount(val, code) {
      if (!Number.isFinite(val)) return "—";
      const abs = Math.abs(val);
      const maxDec = abs > 0 && abs < 0.1 ? 4 : 2;
      const numStr = val.toLocaleString("es-AR", {
        minimumFractionDigits: 2,
        maximumFractionDigits: maxDec
      });
      return `${code} ${numStr}`;
    }

    function fmtRateNum(val) {
      if (!Number.isFinite(val) || val <= 0) return "—";
      const maxDec = val < 0.1 ? 4 : val < 10 ? 3 : 2;
      return val.toLocaleString("es-AR", {
        minimumFractionDigits: 2,
        maximumFractionDigits: maxDec
      });
    }

    function fmtIsoDateEs(iso) {
      const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
      return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
    }

    function updateQuickChips() {
      const from = convFrom?.value || "";
      const to = convTo?.value || "";
      const currentPair = `${from}:${to}`;
      document.querySelectorAll("[data-fx-pair]").forEach((btn) => {
        btn.classList.toggle("is-active", btn.getAttribute("data-fx-pair") === currentPair);
      });
    }

    function updateConverter() {
      if (!convAmount || !convFrom || !convTo || !convResult) return;

      const from = convFrom.value;
      const to = convTo.value;
      const rawStr = String(convAmount.value || "").trim();
      const amount = Number(rawStr);

      updateQuickChips();

      if (rawStr === "" || !Number.isFinite(amount) || amount < 0) {
        if (convError) {
          convError.textContent = "Ingresá un monto numérico válido mayor o igual a 0.";
          convError.hidden = false;
        }
        convResult.textContent = "—";
        if (convBuySell) convBuySell.hidden = true;
        if (convUnitRate) convUnitRate.textContent = "—";
        if (convSourceNote) convSourceNote.textContent = "";
        return;
      }

      if (convError) convError.hidden = true;
      if (toLabel) toLabel.textContent = `Equivalente en ${to}`;

      if (from === to) {
        convResult.textContent = fmtFxAmount(amount, to);
        if (convBuySell) convBuySell.hidden = true;
        if (convUnitRate) convUnitRate.textContent = `1 ${from} = 1,00 ${to}`;
        if (convSourceNote) convSourceNote.textContent = "Misma moneda seleccionada";
        return;
      }

      const isArsUsd = (from === "ARS" && to === "USD") || (from === "USD" && to === "ARS");
      const isArsEur = (from === "ARS" && to === "EUR") || (from === "EUR" && to === "ARS");
      const frankDate = fmtIsoDateEs(fxData.date);
      const frankNote = `Tasa de referencia internacional: Frankfurter (bancos centrales)${frankDate ? ` · ${frankDate}` : ""}`;

      if (isArsUsd && dolarConvItems.length) {
        const selected = dolarConvItems.find((i) => i.casa === convType?.value) || dolarConvItems[0];
        const compra = Number(selected?.raw?.compra || 0);
        const venta = Number(selected?.raw?.venta || 0);

        if (venta <= 0) {
          convResult.textContent = "Sin dato";
          if (convBuySell) convBuySell.hidden = true;
          return;
        }

        if (from === "USD" && to === "ARS") {
          const outVenta = amount * venta;
          const outCompra = compra > 0 ? amount * compra : null;
          convResult.textContent = BF.utils.fmtArs(outVenta, 2);
          if (convBuySell) {
            convBuySell.innerHTML = outCompra !== null
              ? `Ref. Compra: <strong>${BF.utils.fmtArs(outCompra, 2)}</strong> · Ref. Venta: <strong>${BF.utils.fmtArs(outVenta, 2)}</strong>`
              : `Ref. Venta: <strong>${BF.utils.fmtArs(outVenta, 2)}</strong>`;
            convBuySell.hidden = false;
          }
          if (convUnitRate) {
            convUnitRate.textContent = compra > 0
              ? `1 USD = Compra ${BF.utils.fmtArs(compra, 2)} / Venta ${BF.utils.fmtArs(venta, 2)}`
              : `1 USD = ${BF.utils.fmtArs(venta, 2)} (Venta)`;
          }
        } else {
          const outVenta = amount / venta;
          const outCompra = compra > 0 ? amount / compra : null;
          convResult.textContent = fmtFxAmount(outVenta, "USD");
          if (convBuySell) {
            convBuySell.innerHTML = outCompra !== null
              ? `A tipo Venta: <strong>${fmtFxAmount(outVenta, "USD")}</strong> · A tipo Compra: <strong>${fmtFxAmount(outCompra, "USD")}</strong>`
              : `A tipo Venta: <strong>${fmtFxAmount(outVenta, "USD")}</strong>`;
            convBuySell.hidden = false;
          }
          if (convUnitRate) {
            convUnitRate.textContent = compra > 0
              ? `1 USD = Compra ${BF.utils.fmtArs(compra, 2)} / Venta ${BF.utils.fmtArs(venta, 2)}`
              : `1 USD = ${BF.utils.fmtArs(venta, 2)}`;
          }
        }

        const ts = BF.utils.fmtDolarTimestamp(selected?.raw?.fechaActualizacion);
        if (convSourceNote) {
          convSourceNote.textContent = `Cotización compra/venta: DolarApi (${selected.label})${ts ? ` · ${ts}` : ""}`;
        }
        return;
      }

      if (isArsEur && convType?.value !== "frankfurter") {
        const mode = convType?.value || "";
        if (mode === "eur_oficial" && eurDolarApi && Number(eurDolarApi.venta) > 0) {
          const compra = Number(eurDolarApi.compra || 0);
          const venta = Number(eurDolarApi.venta || 0);
          if (from === "EUR") {
            const outVenta = amount * venta;
            const outCompra = compra > 0 ? amount * compra : null;
            convResult.textContent = BF.utils.fmtArs(outVenta, 2);
            if (convBuySell) {
              convBuySell.innerHTML = outCompra !== null
                ? `Ref. Compra: <strong>${BF.utils.fmtArs(outCompra, 2)}</strong> · Ref. Venta: <strong>${BF.utils.fmtArs(outVenta, 2)}</strong>`
                : "";
              convBuySell.hidden = outCompra === null;
            }
          } else {
            const outVenta = amount / venta;
            const outCompra = compra > 0 ? amount / compra : null;
            convResult.textContent = fmtFxAmount(outVenta, "EUR");
            if (convBuySell) {
              convBuySell.innerHTML = outCompra !== null
                ? `A tipo Venta: <strong>${fmtFxAmount(outVenta, "EUR")}</strong> · A tipo Compra: <strong>${fmtFxAmount(outCompra, "EUR")}</strong>`
                : "";
              convBuySell.hidden = outCompra === null;
            }
          }
          if (convUnitRate) {
            convUnitRate.textContent = compra > 0
              ? `1 EUR = Compra ${BF.utils.fmtArs(compra, 2)} / Venta ${BF.utils.fmtArs(venta, 2)}`
              : `1 EUR = ${BF.utils.fmtArs(venta, 2)}`;
          }
          if (convSourceNote) convSourceNote.textContent = "Cotización compra/venta: DolarApi (Euro Oficial)";
          return;
        }

        const casaKey = mode.replace(/^eur_/, "");
        const usdItem = dolarConvItems.find((i) => i.casa === casaKey) || dolarConvItems[0];
        const eurPerUsd = Number(fxData.rates?.EUR || 0);
        const usdPerEur = eurPerUsd > 0 ? 1 / eurPerUsd : 0;
        const usdCompra = Number(usdItem?.raw?.compra || 0);
        const usdVenta = Number(usdItem?.raw?.venta || 0);

        if (usdPerEur > 0 && usdVenta > 0) {
          const eurVentaArs = usdVenta * usdPerEur;
          const eurCompraArs = usdCompra > 0 ? usdCompra * usdPerEur : 0;

          if (from === "EUR") {
            const outVenta = amount * eurVentaArs;
            const outCompra = eurCompraArs > 0 ? amount * eurCompraArs : null;
            convResult.textContent = BF.utils.fmtArs(outVenta, 2);
            if (convBuySell) {
              convBuySell.innerHTML = outCompra !== null
                ? `Ref. Compra: <strong>${BF.utils.fmtArs(outCompra, 2)}</strong> · Ref. Venta: <strong>${BF.utils.fmtArs(outVenta, 2)}</strong>`
                : "";
              convBuySell.hidden = outCompra === null;
            }
          } else {
            const outVenta = amount / eurVentaArs;
            const outCompra = eurCompraArs > 0 ? amount / eurCompraArs : null;
            convResult.textContent = fmtFxAmount(outVenta, "EUR");
            if (convBuySell) {
              convBuySell.innerHTML = outCompra !== null
                ? `A tipo Venta: <strong>${fmtFxAmount(outVenta, "EUR")}</strong> · A tipo Compra: <strong>${fmtFxAmount(outCompra, "EUR")}</strong>`
                : "";
              convBuySell.hidden = outCompra === null;
            }
          }
          if (convUnitRate) {
            convUnitRate.textContent = `1 EUR = ${BF.utils.fmtArs(eurVentaArs, 2)} (vía ${usdItem.label})`;
          }
          if (convSourceNote) {
            convSourceNote.textContent = `Cruce DolarApi (${usdItem.label}) + Frankfurter (EUR/USD)`;
          }
          return;
        }
      }

      const rFrom = Number(fxData.rates?.[from] || 0);
      const rTo = Number(fxData.rates?.[to] || 0);
      if (rFrom > 0 && rTo > 0) {
        const unitRate = rTo / rFrom;
        const invRate = rFrom / rTo;
        const converted = amount * unitRate;
        convResult.textContent = to === "ARS" ? BF.utils.fmtArs(converted, 2) : fmtFxAmount(converted, to);
        if (convBuySell) convBuySell.hidden = true;
        if (convUnitRate) {
          convUnitRate.textContent = `1 ${from} = ${fmtRateNum(unitRate)} ${to} · 1 ${to} = ${fmtRateNum(invRate)} ${from}`;
        }
        if (convSourceNote) convSourceNote.textContent = frankNote;
      } else {
        convResult.textContent = "Sin dato";
        if (convBuySell) convBuySell.hidden = true;
        if (convUnitRate) convUnitRate.textContent = "Par temporalmente no disponible";
        if (convSourceNote) convSourceNote.textContent = frankNote;
      }
    }

    renderDolarPanelsAndGrid();
    syncRateSelector();
    updateConverter();

    convAmount?.addEventListener("input", updateConverter);
    convFrom?.addEventListener("change", () => {
      syncRateSelector();
      updateConverter();
    });
    convTo?.addEventListener("change", () => {
      syncRateSelector();
      updateConverter();
    });
    convType?.addEventListener("change", updateConverter);
    convSwap?.addEventListener("click", () => {
      if (!convFrom || !convTo) return;
      const tmp = convFrom.value;
      fromPicker?.setValue(convTo.value, false);
      toPicker?.setValue(tmp, false);
      syncRateSelector();
      updateConverter();
    });

    document.querySelectorAll("[data-fx-pair]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pair = (btn.getAttribute("data-fx-pair") || "").split(":");
        if (pair.length !== 2 || !convFrom || !convTo) return;
        fromPicker?.setValue(pair[0], false);
        toPicker?.setValue(pair[1], false);
        syncRateSelector();
        updateConverter();
      });
    });

    async function refreshAllMarkets() {
      if (refreshBtn) {
        refreshBtn.disabled = true;
        refreshBtn.textContent = "↻ Actualizando...";
      }
      const [dRes, cRes, fxRes2] = await Promise.allSettled([
        BF.initTicker(true),
        fetch(BF.CONFIG.DOLAR_COTIZACIONES_URL, { cache: "no-store" }).then((r) => (r.ok ? r.json() : [])),
        fetchFrankfurterData(true),
        fetchLiveRiesgoPais()
      ]);
      if (dRes.status === "fulfilled" && Array.isArray(dRes.value) && dRes.value.length) {
        items = dRes.value;
      }
      if (cRes.status === "fulfilled" && Array.isArray(cRes.value) && cRes.value.length) {
        cotizacionesExtra = cRes.value;
      }
      if (fxRes2.status === "fulfilled" && fxRes2.value) {
        fxData = fxRes2.value;
      }
      renderDolarPanelsAndGrid();
      syncRateSelector();
      updateConverter();
      if (refreshBtn) {
        refreshBtn.disabled = false;
        refreshBtn.textContent = "↻ Actualizar ahora";
      }
    }

    refreshBtn?.addEventListener("click", refreshAllMarkets);

    window.addEventListener("bf:dolar-loaded", (e) => {
      if (Array.isArray(e.detail) && e.detail.length) {
        items = e.detail;
        renderDolarPanelsAndGrid();
        syncRateSelector();
        updateConverter();
      }
    });
  }

  // =========================================================================
  // Página 5: Ficha de Banco (banco.html)
  // =========================================================================
  function findEntityInfo(canonicalName, extraEntry) {
    const norm = BF.utils.normalizeText(canonicalName).toUpperCase();
    for (const [k, v] of Object.entries(entidadesInfoMap || {})) {
      if (BF.utils.normalizeText(k).toUpperCase() === norm) return v;
    }
    if (extraEntry?.nombre) {
      const extraNorm = BF.utils.normalizeText(extraEntry.nombre).toUpperCase();
      for (const [k, v] of Object.entries(entidadesInfoMap || {})) {
        if (BF.utils.normalizeText(k).toUpperCase() === extraNorm) return v;
      }
    }
    return null;
  }

  function initBancoPage() {
    const hero = document.getElementById("banco-hero");
    const tabsEl = document.getElementById("banco-tabs");
    const sectionsEl = document.getElementById("banco-sections");
    if (!hero || !sectionsEl || !dataGlobal) return;

    const params = new URLSearchParams(window.location.search);
    const requestedBank = params.get("entidad") || params.get("banco") || "";
    const {
      normalizeText,
      getEntityTitle,
      escapeHtml,
      renderBankAvatarHtml,
      getBankWebsiteUrl,
      getCols,
      fmtKey,
      fmtVal,
      isNumericKey
    } = BF.utils;

    let bankName = requestedBank;
    if (!bankName) {
      const firstRow = dataGlobal?.datos?.plazos_fijos?.[0] || dataGlobal?.datos?.cajas_ahorro?.[0];
      bankName = firstRow ? getEntityTitle(firstRow) : "";
    }

    const targetNorm = normalizeText(bankName).toLowerCase();

    // Buscar coincidencia en entidades_extra (por nombre o por matchBcraName)
    const extraEntry =
      entidadesExtra.find(
        (ex) =>
          normalizeText(ex.nombre).toLowerCase() === targetNorm ||
          (ex.matchBcraName && normalizeText(ex.matchBcraName).toLowerCase() === targetNorm)
      ) || null;

    const bcraMatchTarget = extraEntry?.matchBcraName
      ? normalizeText(extraEntry.matchBcraName).toLowerCase()
      : targetNorm;

    const matchedSections = [];
    let totalProducts = 0;

    BF.CONFIG.SECCIONES.forEach((sec) => {
      const lista = dataGlobal?.datos?.[sec.id] || [];
      const rows = lista.filter((r) => normalizeText(getEntityTitle(r)).toLowerCase() === bcraMatchTarget);
      if (rows.length) {
        totalProducts += rows.length;
        matchedSections.push({ sec, rows });
      }
    });

    if (!matchedSections.length && !extraEntry) {
      hero.innerHTML = `<div>
        <h1 style="margin:0 0 0.35rem;font-size:1.35rem;">Entidad no encontrada</h1>
        <p style="margin:0;color:var(--text-secondary);">No encontramos información para "${escapeHtml(bankName)}".</p>
      </div>`;
      sectionsEl.innerHTML = "";
      return;
    }

    const bcraName = matchedSections.length ? getEntityTitle(matchedSections[0].rows[0]) : extraEntry.nombre;
    const displayName = extraEntry ? extraEntry.nombre : bcraName;
    const category = classifyEntity(displayName, extraEntry);
    const info = findEntityInfo(bcraName, extraEntry);
    const siteUrl = extraEntry?.url || getBankWebsiteUrl(bcraName) || getBankWebsiteUrl(displayName);
    const rawCode = matchedSections[0]?.rows?.[0]?.codigoEntidad || info?.codigoBcra || null;
    const bcraCodeStr = rawCode ? String(rawCode).padStart(5, "0") : null;
    const bcraUrl =
      info?.bcraUrl ||
      (bcraCodeStr && category !== "wallet"
        ? `https://www.bcra.gob.ar/SistemasFinancierosYdePagos/Entidades_financieras.asp?bco=${encodeURIComponent(bcraCodeStr)}`
        : "https://www.bcra.gob.ar/SistemasFinancierosYdePagos/Entidades_financieras.asp");

    const tipoEntidad = info?.tipo || getEntityCategoryLabel(category, extraEntry);

    document.title = `BancaFija — ${displayName}`;

    hero.innerHTML = `<div style="display:flex;align-items:center;gap:1rem;">
        ${renderBankAvatarHtml(displayName, "lg")}
        <div>
          <h1 style="margin:0 0 0.25rem;font-size:1.4rem;letter-spacing:-0.02em;">${escapeHtml(displayName)}</h1>
          <div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;">
            <span class="${category === "wallet" ? "bf-entity-type bf-entity-type--wallet" : "bf-entity-type"}" style="margin-top:0;">${escapeHtml(tipoEntidad)}</span>
            <span style="color:var(--text-secondary);font-size:0.84rem;">
              ${
                totalProducts > 0
                  ? `${totalProducts.toLocaleString("es-AR")} productos vigentes en ${matchedSections.length} categorías BCRA`
                  : "Sin paquetes informados en el Régimen de Transparencia del BCRA"
              }
            </span>
          </div>
        </div>
      </div>
      ${
        siteUrl
          ? `<a href="${escapeHtml(siteUrl)}" target="_blank" rel="noopener" class="bf-btn bf-btn-sm">Sitio oficial ↗</a>`
          : ""
      }`;
    BF.utils.hydrateBankAvatars(hero);

    const renderMissing = (label = "No cargado — ver sitio oficial / BCRA") =>
      `<span class="bf-inst-muted">${escapeHtml(label)}</span>`;

    function renderSectionTables(sectionIds, emptyMessage) {
      const subset = matchedSections.filter((m) => sectionIds.includes(m.sec.id));
      if (!subset.length) {
        return `<div class="bf-card bf-empty" style="padding:1.5rem;">
          <p style="margin:0 0 0.5rem;font-weight:600;color:var(--text-primary);">${escapeHtml(emptyMessage)}</p>
          ${
            extraEntry?.notaBcra
              ? `<p style="margin:0;font-size:0.84rem;color:var(--text-secondary);">${escapeHtml(extraEntry.notaBcra)}</p>`
              : ""
          }
        </div>`;
      }

      return subset
        .map(({ sec, rows }) => {
          const cols = getCols(rows, sec.id).filter((c) => c !== "descripcionEntidad" && c !== "__pf_est");
          const thead = `<tr>${cols
            .map((c) => `<th class="${isNumericKey(c) ? "is-num" : ""}">${withAcronymInfo(escapeHtml(fmtKey(c)))}</th>`)
            .join("")}</tr>`;
          const tbody = rows
            .map(
              (r) =>
                `<tr>${cols
                  .map((c) => {
                    let valHtml = "";
                    if (c === "productosIntegrantes") {
                      valHtml = renderPackageChipsHtml(r[c]);
                    } else if (c === "extraccionCajeros") {
                      const num = BF.utils.parseNum(r[c]);
                      valHtml = num !== null ? BF.utils.fmtArs(num, 0) : `<span style="color:var(--text-muted);">No informado en BCRA</span>`;
                    } else {
                      valHtml = fmtVal(r[c], c);
                    }
                    return `<td class="${isNumericKey(c) ? "is-num tabular-nums" : ""}">${valHtml}</td>`;
                  })
                  .join("")}</tr>`
            )
            .join("");

          return `<section class="bf-card" style="overflow:hidden;">
            <div style="padding:0.95rem 1.15rem;border-bottom:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;">
              <h2 style="margin:0;font-size:0.98rem;font-weight:600;">${escapeHtml(sec.label)}</h2>
              <span class="bf-badge bf-badge--muted tabular-nums">${rows.length}</span>
            </div>
            <div class="bf-table-scroll">
              <table class="bf-table">
                <thead>${thead}</thead>
                <tbody>${tbody}</tbody>
              </table>
            </div>
          </section>`;
        })
        .join("");
    }

    function renderInfoTab() {
      const casaCentralHtml = info?.casaCentral
        ? escapeHtml(info.casaCentral)
        : renderMissing();

      const alcanceHtml = info?.alcance
        ? escapeHtml(info.alcance)
        : renderMissing("No cargado — ver sitio oficial / BCRA");

      const sucursalesBtn = info?.sucursalesUrl
        ? `<div class="bf-inst-links"><a href="${escapeHtml(info.sucursalesUrl)}" target="_blank" rel="noopener" class="bf-btn bf-btn-sm">Buscador oficial de sucursales ↗</a></div>`
        : "";

      const telefonoHtml = info?.telefono
        ? `<span class="tabular-nums">${escapeHtml(info.telefono)}</span>`
        : renderMissing("No cargado — ver sitio oficial");

      const cuitCodeParts = [];
      if (info?.cuit) cuitCodeParts.push(`CUIT: ${info.cuit}`);
      if (bcraCodeStr) cuitCodeParts.push(`Código BCRA: ${bcraCodeStr}`);
      const idHtml = cuitCodeParts.length
        ? `<span class="tabular-nums">${escapeHtml(cuitCodeParts.join(" · "))}</span>`
        : renderMissing("No cargado — ver ficha BCRA");

      let regulacionText = info?.regulacion || "";
      if (!regulacionText) {
        if (category === "wallet") {
          regulacionText =
            extraEntry?.notaBcra ||
            "Proveedor de Servicios de Pago (PSP) / billetera virtual. No es una entidad bancaria tradicional de la Ley 21.526.";
        } else if (category === "mutual") {
          regulacionText =
            "Entidad mutual o cooperativa. Puede encontrarse bajo supervisión de INAES y/o informando productos en el Régimen de Transparencia del BCRA.";
        } else {
          regulacionText =
            "Entidad financiera informante en el Régimen de Transparencia del Banco Central de la República Argentina (BCRA).";
        }
      }

      return `<div class="bf-inst-grid">
        <article class="bf-card bf-inst-card">
          <div class="bf-inst-label">Tipo de entidad</div>
          <div class="bf-inst-val">${escapeHtml(tipoEntidad)}</div>
          ${
            extraEntry?.razonSocial
              ? `<div style="font-size:0.8rem;color:var(--text-secondary);">Razón social: ${escapeHtml(extraEntry.razonSocial)}</div>`
              : ""
          }
        </article>

        <article class="bf-card bf-inst-card">
          <div class="bf-inst-label">Casa central</div>
          <div class="bf-inst-val">${casaCentralHtml}</div>
        </article>

        <article class="bf-card bf-inst-card">
          <div class="bf-inst-label">Alcance / Sucursales</div>
          <div class="bf-inst-val">${alcanceHtml}</div>
          ${sucursalesBtn}
        </article>

        <article class="bf-card bf-inst-card">
          <div class="bf-inst-label">Datos útiles y atención</div>
          <div class="bf-inst-val" style="display:flex;flex-direction:column;gap:0.25rem;">
            <div>Tel. atención al cliente: ${telefonoHtml}</div>
            <div>Identificación: ${idHtml}</div>
          </div>
          <div class="bf-inst-links">
            ${
              siteUrl
                ? `<a href="${escapeHtml(siteUrl)}" target="_blank" rel="noopener" class="bf-btn bf-btn-sm">Sitio oficial ↗</a>`
                : ""
            }
            <a href="${escapeHtml(bcraUrl)}" target="_blank" rel="noopener" class="bf-btn bf-btn-sm">Ficha oficial BCRA ↗</a>
          </div>
        </article>

        <article class="bf-card bf-inst-card bf-inst-card--full">
          <div class="bf-inst-label">Regulación y alcance</div>
          <div class="bf-inst-val">${escapeHtml(regulacionText)}</div>
        </article>
      </div>`;
    }

    let activeTab = "info";

    function renderActiveTab() {
      if (activeTab === "info") {
        sectionsEl.innerHTML = renderInfoTab();
      } else if (activeTab === "paquetes") {
        sectionsEl.innerHTML = renderSectionTables(
          ["paquetes", "cajas_ahorro", "tarjetas_credito"],
          "Sin paquetes, cajas de ahorro ni tarjetas informados en el BCRA."
        );
      } else if (activeTab === "tasas") {
        sectionsEl.innerHTML = renderSectionTables(
          ["plazos_fijos", "prestamos_personales", "prestamos_hipotecarios", "prestamos_prendarios"],
          "Sin plazos fijos ni préstamos informados en el BCRA."
        );
      }
    }

    if (tabsEl) {
      tabsEl.hidden = false;
      tabsEl.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-banco-tab]");
        if (!btn) return;
        activeTab = btn.getAttribute("data-banco-tab") || "info";
        tabsEl.querySelectorAll("[data-banco-tab]").forEach((el) => {
          const isOn = el === btn;
          el.classList.toggle("is-active", isOn);
          el.setAttribute("aria-selected", String(isOn));
        });
        renderActiveTab();
      });
    }

    renderActiveTab();

    sectionsEl.addEventListener("click", (e) => {
      const expandBtn = e.target.closest("[data-expand-pkg]");
      if (expandBtn) {
        const wrap = expandBtn.closest(".bf-pkg-chips");
        const extra = wrap?.querySelector(".bf-pkg-extra");
        if (extra) {
          const isHidden = extra.hidden;
          extra.hidden = !isHidden;
          const count = expandBtn.dataset.moreCount || "";
          expandBtn.textContent = isHidden ? "Ver menos" : `Ver más (+${count})`;
        }
      }
    });
  }

  function initTheme() {
    const btn = document.getElementById("btn-theme");
    const key = BF.CONFIG.THEME_STORAGE_KEY || "bf_theme";

    const applyTheme = (isLight) => {
      document.documentElement.classList.toggle("theme-light", isLight);
      if (btn) {
        btn.setAttribute("aria-pressed", String(isLight));
        btn.setAttribute("title", isLight ? "Cambiar a modo oscuro" : "Cambiar a modo claro");
      }
    };

    let saved = "dark";
    try {
      saved = localStorage.getItem(key) || "dark";
    } catch {
      saved = "dark";
    }
    applyTheme(saved === "light");

    btn?.addEventListener("click", () => {
      const nextIsLight = !document.documentElement.classList.contains("theme-light");
      applyTheme(nextIsLight);
      try {
        localStorage.setItem(key, nextIsLight ? "light" : "dark");
      } catch {
        // Ignora errores de almacenamiento local
      }
    });
  }

  function initContactoPage() {
    const form = document.getElementById("contact-form");
    const submitBtn = document.getElementById("contact-submit");
    const successBox = document.getElementById("contact-success");
    const errorBox = document.getElementById("contact-error");
    if (!form) return;

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (successBox) successBox.hidden = true;
      if (errorBox) {
        errorBox.hidden = true;
        errorBox.textContent = "";
      }

      const prevText = submitBtn ? submitBtn.textContent : "Enviar consulta";
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Enviando...";
      }

      try {
        const formData = new FormData(form);
        const res = await fetch(form.action, {
          method: "POST",
          body: formData,
          headers: { Accept: "application/json" }
        });
        const data = await res.json().catch(() => ({}));

        if (res.ok && data.success) {
          if (successBox) successBox.hidden = false;
          form.reset();
        } else {
          if (errorBox) {
            errorBox.textContent =
              "No pudimos enviar tu consulta en este momento. Por favor, intentá nuevamente en unos minutos.";
            errorBox.hidden = false;
          }
        }
      } catch {
        if (errorBox) {
          errorBox.textContent =
            "No pudimos enviar tu consulta en este momento. Por favor, intentá nuevamente en unos minutos.";
          errorBox.hidden = false;
        }
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = prevText;
        }
      }
    });
  }

  // =========================================================================
  // Bootstrap global
  // =========================================================================
  function renderMacroBar() {
    const bar = document.getElementById("macro-bar");
    const inner = document.getElementById("macro-bar-inner");
    const macro = dataGlobal?.indicadores_macro;
    if (!bar || !inner || !macro || typeof macro !== "object") return;

    const { parseNum, fmtDolarPrice, escapeHtml, getEntityTitle, teaToTna } = BF.utils;
    const fmtFullDate = (iso) => {
      const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
      return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
    };
    const fmtPct = (v) =>
      `${v.toLocaleString("es-AR", { minimumFractionDigits: 1, maximumFractionDigits: 2 })}%`;
    const tipAttr = (tipKey, fallbackText, dateIso) => {
      const base = BF.CONFIG.ACRONYM_TIPS?.[tipKey] || fallbackText || "";
      const d = fmtFullDate(dateIso);
      const fullTip = [base, d ? `Dato al ${d}.` : ""].filter(Boolean).join(" ");
      return fullTip ? ` title="${escapeHtml(fullTip)}"` : "";
    };

    const getLastTwo = (seriesKey, currVal, prevFallback) => {
      const arr = historicoData?.series?.[seriesKey];
      if (Array.isArray(arr) && arr.length >= 2) {
        const last = parseNum(arr[arr.length - 1]?.valor);
        const prev = parseNum(arr[arr.length - 2]?.valor);
        if (last !== null && prev !== null) return { curr: currVal ?? last, prev };
      }
      return { curr: currVal, prev: prevFallback };
    };

    const renderDeltaArrow = (curr, prev, upIsGood, tipText) => {
      if (curr === null || prev === null || !Number.isFinite(curr) || !Number.isFinite(prev)) return "";
      let sym = "=";
      let cls = "macro-delta--flat";
      if (curr > prev) {
        sym = "▲";
        cls = upIsGood ? "macro-delta--good" : "macro-delta--bad";
      } else if (curr < prev) {
        sym = "▼";
        cls = upIsGood ? "macro-delta--bad" : "macro-delta--good";
      }
      return `<span class="macro-delta ${cls}" title="${escapeHtml(tipText)}" aria-label="${escapeHtml(tipText)}">${sym}</span>`;
    };

    const chips = [];

    // 1. Inflación mensual
    const ipcPair = getLastTwo("inflacion_mensual", parseNum(macro.ipc_mensual?.valor), parseNum(macro.ipc_mensual?.valor_anterior));
    if (ipcPair.curr !== null) {
      const arrow = renderDeltaArrow(ipcPair.curr, ipcPair.prev, false, "vs. mes anterior");
      chips.push(
        `<span class="macro-chip"><span class="macro-chip-k"${tipAttr("IPC", "Variación mensual del Índice de Precios al Consumidor (INDEC / BCRA).", macro.ipc_mensual?.fecha)}>Inflación mensual${arrow}</span><span class="macro-chip-v tabular-nums">${fmtPct(ipcPair.curr)}</span></span>`
      );
    }

    // 2. Inflación interanual
    const ipcIaPair = getLastTwo("inflacion_interanual", parseNum(macro.ipc_interanual?.valor), parseNum(macro.ipc_interanual?.valor_anterior));
    if (ipcIaPair.curr !== null) {
      const arrow = renderDeltaArrow(ipcIaPair.curr, ipcIaPair.prev, false, "vs. mes anterior");
      chips.push(
        `<span class="macro-chip"><span class="macro-chip-k"${tipAttr("IPC_IA", "Variación interanual del Índice de Precios al Consumidor (INDEC / BCRA).", macro.ipc_interanual?.fecha)}>Inflación interanual${arrow}</span><span class="macro-chip-v tabular-nums">${fmtPct(ipcIaPair.curr)}</span></span>`
      );
    }

    // 3. Riesgo País
    const rpPair = getLastTwo("riesgo_pais", parseNum(macro.riesgo_pais?.valor), parseNum(macro.riesgo_pais?.valor_anterior));
    if (rpPair.curr !== null) {
      const arrow = renderDeltaArrow(rpPair.curr, rpPair.prev, false, "vs. cierre previo");
      chips.push(
        `<span class="macro-chip"><span class="macro-chip-k"${tipAttr("RIESGO_PAIS", "Índice EMBI+ de J.P. Morgan medido en puntos básicos (pb).", macro.riesgo_pais?.fecha)}>Riesgo País${arrow}</span><span class="macro-chip-v tabular-nums">${Math.round(rpPair.curr).toLocaleString("es-AR")} pb</span></span>`
      );
    }

    // 4. Reservas
    const resPair = getLastTwo("reservas_bcra", parseNum(macro.reservas_bcra?.valor), parseNum(macro.reservas_bcra?.valor_anterior));
    if (resPair.curr !== null) {
      const resStr = `USD ${Math.round(resPair.curr).toLocaleString("es-AR")} M`;
      const arrow = renderDeltaArrow(resPair.curr, resPair.prev, true, "vs. cierre previo");
      chips.push(
        `<span class="macro-chip"><span class="macro-chip-k"${tipAttr("RESERVAS_BCRA", "Reservas internacionales brutas del BCRA (en millones de USD).", macro.reservas_bcra?.fecha)}>Reservas${arrow}</span><span class="macro-chip-v tabular-nums">${resStr}</span></span>`
      );
    }

    // 5. Brecha MEP / Oficial (en vivo desde DolarApi)
    const dolarList = Array.isArray(BF.dolarItems) ? BF.dolarItems : [];
    const ofVenta = Number(dolarList.find((i) => i.casa === "oficial")?.raw?.venta || 0);
    const mepVenta = Number(dolarList.find((i) => i.casa === "bolsa")?.raw?.venta || 0);
    if (ofVenta > 0 && mepVenta > 0) {
      const brecha = ((mepVenta - ofVenta) / ofVenta) * 100;
      const sign = brecha >= 0 ? "+" : "";
      const ofHist = historicoData?.series?.dolar_oficial;
      const mepHist = historicoData?.series?.dolar_mep;
      let prevBrecha = null;
      if (Array.isArray(ofHist) && ofHist.length >= 2 && Array.isArray(mepHist) && mepHist.length >= 2) {
        const pOf = Number(ofHist[ofHist.length - 2]?.valor);
        const pMep = Number(mepHist[mepHist.length - 2]?.valor);
        if (pOf > 0 && pMep > 0) prevBrecha = ((pMep - pOf) / pOf) * 100;
      }
      const arrow = renderDeltaArrow(Number(brecha.toFixed(1)), prevBrecha !== null ? Number(prevBrecha.toFixed(1)) : null, false, "vs. cierre previo");
      chips.push(
        `<span class="macro-chip"><span class="macro-chip-k"${tipAttr("BRECHA_MEP", "Diferencia porcentual en vivo entre Dólar MEP y Dólar Oficial (DolarApi).")}>Brecha MEP${arrow}</span><span class="macro-chip-v tabular-nums">${sign}${brecha.toLocaleString("es-AR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%</span></span>`
      );
    }

    // 6. Mejor PF (TNA) desde bcra_data.json (solo bancos comerciales/digitales de acceso general)
    const pfRowsAll = Array.isArray(dataGlobal?.datos?.plazos_fijos) ? dataGlobal.datos.plazos_fijos : [];
    const pfRows = pfRowsAll.filter((r) => BF.utils.isGeneralBankEntity(getEntityTitle(r)));
    const pfPool = pfRows.length ? pfRows : pfRowsAll;
    let bestTea = -1;
    let bestRow = null;
    pfPool.forEach((r) => {
      const tea = parseNum(r?.tasaEfectivaAnualMinima);
      if (tea !== null && tea > bestTea) {
        bestTea = tea;
        bestRow = r;
      }
    });
    if (bestRow && bestTea > 0) {
      const bestTna = teaToTna(bestTea);
      const bankName = getEntityTitle(bestRow) || "Entidad";
      const tipText = `Mejor Tasa Nominal Anual de Plazo Fijo en bancos de acceso general (${bankName}).`;
      const isComparador = document.body?.dataset?.page === "comparador";
      const href = isComparador ? "#results-container" : "index.html#results-container";
      chips.push(
        `<span class="macro-chip"><span class="macro-chip-k"${tipAttr("MEJOR_PF", tipText)}>Mejor PF</span><a href="${href}" id="macro-best-pf-link" class="macro-chip-v macro-chip-link tabular-nums" title="Ver tabla de Plazos Fijos">${fmtPct(bestTna)} TNA</a></span>`
      );
    }

    let hasMacroSparks = false;
    try {
      hasMacroSparks =
        (historicoData?.series?.inflacion_mensual?.length || 0) >= 2 ||
        (historicoData?.series?.inflacion_interanual?.length || 0) >= 2 ||
        (historicoData?.series?.riesgo_pais?.length || 0) >= 2 ||
        (historicoData?.series?.reservas_bcra?.length || 0) >= 2 ||
        (historicoData?.series?.brecha_mep?.length || 0) >= 2;
    } catch {
      hasMacroSparks = false;
    }

    if (chips.length) {
      const toggleHtml = hasMacroSparks
        ? `<button type="button" id="macro-spark-toggle" class="bf-btn bf-btn-sm macro-spark-toggle" aria-expanded="false">Evolución ▾</button>`
        : "";
      inner.innerHTML = `<div class="macro-chips-scroll">${chips.join("")}</div>${toggleHtml}`;
      bar.hidden = false;

      if (hasMacroSparks) {
        try {
          let drawer = document.getElementById("macro-spark-drawer");
          if (!drawer) {
            drawer = document.createElement("div");
            drawer.id = "macro-spark-drawer";
            drawer.className = "macro-spark-drawer container";
            drawer.hidden = true;
            bar.appendChild(drawer);
          }
          const sparkCards = [
            {
              title: "Inflación mensual",
              pts: historicoData?.series?.inflacion_mensual,
              unit: "%",
              semantic: true,
              upIsGood: false
            },
            {
              title: "Inflación interanual",
              pts: historicoData?.series?.inflacion_interanual,
              unit: "%",
              semantic: true,
              upIsGood: false
            },
            {
              title: "Riesgo País (pb)",
              pts: historicoData?.series?.riesgo_pais,
              unit: "",
              semantic: true,
              upIsGood: false
            },
            {
              title: "Reservas BCRA (M USD)",
              pts: historicoData?.series?.reservas_bcra,
              unit: "",
              semantic: true,
              upIsGood: true
            },
            {
              title: "Brecha MEP (%)",
              pts: historicoData?.series?.brecha_mep,
              unit: "%",
              semantic: true,
              upIsGood: false
            }
          ]
            .filter((c) => Array.isArray(c.pts) && c.pts.length >= 2)
            .map(
              (c) => `<div class="macro-spark-card">
                <div class="macro-spark-title">${escapeHtml(c.title)}</div>
                ${renderSparklineSvg(c.pts, { label: c.title, unit: c.unit, semantic: c.semantic, upIsGood: c.upIsGood, height: 32 })}
              </div>`
            )
            .join("");
          drawer.innerHTML = `<div class="macro-spark-grid">${sparkCards}</div>`;

          const sparkGrid = drawer.querySelector(".macro-spark-grid");
          if (sparkGrid) {
            let isDragging = false;
            let startX = 0;
            let startScrollLeft = 0;

            sparkGrid.addEventListener("mousedown", (e) => {
              if (e.button !== 0) return;
              isDragging = true;
              startX = e.clientX;
              startScrollLeft = sparkGrid.scrollLeft;
              sparkGrid.classList.add("is-dragging");
            });

            const stopDrag = () => {
              if (!isDragging) return;
              isDragging = false;
              sparkGrid.classList.remove("is-dragging");
            };

            window.addEventListener("mouseup", stopDrag);
            sparkGrid.addEventListener("mouseleave", stopDrag);

            sparkGrid.addEventListener("mousemove", (e) => {
              if (!isDragging) return;
              e.preventDefault();
              const walk = (e.clientX - startX) * 1.25;
              sparkGrid.scrollLeft = startScrollLeft - walk;
            });

            sparkGrid.addEventListener(
              "wheel",
              (e) => {
                if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
                  e.preventDefault();
                  sparkGrid.scrollLeft += e.deltaY;
                }
              },
              { passive: false }
            );
          }

          const toggleBtn = document.getElementById("macro-spark-toggle");
          toggleBtn?.addEventListener("click", () => {
            const isHidden = drawer.hidden;
            drawer.hidden = !isHidden;
            toggleBtn.setAttribute("aria-expanded", String(isHidden));
            toggleBtn.textContent = isHidden ? "Evolución ▴" : "Evolución ▾";
          });
        } catch (err) {
          console.warn("Evolución drawer error:", err);
        }
      }

      const pfLink = document.getElementById("macro-best-pf-link");
      if (pfLink && isComparador) {
        pfLink.addEventListener("click", (e) => {
          e.preventDefault();
          const pfTab = document.querySelector('#tabs [data-section="plazos_fijos"]');
          if (pfTab) pfTab.click();
          const target = document.getElementById("results-container");
          target?.scrollIntoView({ behavior: "smooth", block: "start" });
        });
      }
    }
  }

  window.addEventListener("bf:dolar-loaded", () => {
    if (dataGlobal) renderMacroBar();
  });

  async function fetchLiveRiesgoPais() {
    try {
      const res = await fetch(BF.CONFIG.RIESGO_PAIS_URL, { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      if (json && json.valor !== undefined && json.valor !== null && dataGlobal) {
        dataGlobal.indicadores_macro = dataGlobal.indicadores_macro || {};
        dataGlobal.indicadores_macro.riesgo_pais = {
          valor: json.valor,
          fecha: json.fecha || dataGlobal.indicadores_macro.riesgo_pais?.fecha || ""
        };
        renderMacroBar();
      }
    } catch {
      // Mantiene el valor previo de bcra_data.json si falla
    }
  }

  async function loadBcraData() {
    const badgeFecha = document.getElementById("badge-fecha");
    const legalUpdated = document.getElementById("legal-updated");
    try {
      const res = await fetch(BF.CONFIG.DATA_URL, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      dataGlobal = await res.json();

      let fecha = dataGlobal?.meta?.actualizado_fecha || "";
      if (!fecha && dataGlobal?.meta?.actualizado_utc) {
        const dt = new Date(dataGlobal.meta.actualizado_utc);
        if (!Number.isNaN(dt.getTime())) {
          fecha = new Intl.DateTimeFormat("es-AR", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric"
          }).format(dt);
        }
      }

      if (!fecha) {
        const lm = res.headers.get("Last-Modified");
        if (lm) {
          const d = new Date(lm);
          if (!Number.isNaN(d.getTime())) {
            fecha = new Intl.DateTimeFormat("es-AR", {
              day: "2-digit",
              month: "2-digit",
              year: "numeric"
            }).format(d);
          }
        }
      }
      const fechaLabel = fecha || "s/d";
      if (badgeFecha) badgeFecha.textContent = fechaLabel;
      if (legalUpdated) legalUpdated.textContent = fechaLabel;
      try {
        renderMacroBar();
      } catch (err) {
        console.warn("renderMacroBar error:", err);
      }
      return true;
    } catch {
      if (badgeFecha) badgeFecha.textContent = "—";
      return false;
    }
  }

  function initTooltips() {
    const tips = BF.CONFIG.ACRONYM_TIPS || {};
    let tipEl = document.getElementById("bf-tooltip");
    if (!tipEl) {
      tipEl = document.createElement("div");
      tipEl.id = "bf-tooltip";
      tipEl.className = "bf-tooltip";
      tipEl.setAttribute("role", "tooltip");
      tipEl.hidden = true;
      document.body.appendChild(tipEl);
    }

    let activeBtn = null;
    let openedByClick = false;

    const positionTip = (btn) => {
      const rect = btn.getBoundingClientRect();
      tipEl.hidden = false;
      const tipRect = tipEl.getBoundingClientRect();
      const left = Math.max(12, Math.min(rect.left + rect.width / 2 - tipRect.width / 2, window.innerWidth - tipRect.width - 12));
      let top = rect.top - tipRect.height - 8;
      if (top < 12) {
        top = rect.bottom + 8;
      }
      tipEl.style.left = `${Math.round(left)}px`;
      tipEl.style.top = `${Math.round(top)}px`;
    };

    const showTip = (btn, fromClick = false) => {
      const key = btn.getAttribute("data-tip");
      const custom = btn.getAttribute("data-tip-text");
      const text = custom || tips[key];
      if (!text) return;
      if (activeBtn && activeBtn !== btn) activeBtn.classList.remove("is-open");
      activeBtn = btn;
      openedByClick = fromClick;
      btn.classList.add("is-open");
      tipEl.textContent = text;
      positionTip(btn);
    };

    const hideTip = () => {
      if (activeBtn) activeBtn.classList.remove("is-open");
      activeBtn = null;
      openedByClick = false;
      tipEl.hidden = true;
    };

    document.addEventListener("mouseover", (e) => {
      const btn = e.target.closest(".bf-info-btn[data-tip]");
      if (btn) showTip(btn, false);
    });

    document.addEventListener("mouseout", (e) => {
      const btn = e.target.closest(".bf-info-btn[data-tip]");
      if (btn && !btn.contains(e.relatedTarget) && !openedByClick) hideTip();
    });

    document.addEventListener("focusin", (e) => {
      const btn = e.target.closest(".bf-info-btn[data-tip]");
      if (btn) showTip(btn, false);
    });

    document.addEventListener("focusout", (e) => {
      const btn = e.target.closest(".bf-info-btn[data-tip]");
      if (btn && !openedByClick) hideTip();
    });

    document.addEventListener(
      "click",
      (e) => {
        const btn = e.target.closest(".bf-info-btn[data-tip]");
        if (btn) {
          e.preventDefault();
          e.stopPropagation();
          if (activeBtn === btn && openedByClick && !tipEl.hidden) {
            hideTip();
          } else {
            showTip(btn, true);
          }
          return;
        }
        if (activeBtn) hideTip();
      },
      true
    );

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && activeBtn) hideTip();
    });

    window.addEventListener("scroll", hideTip, { passive: true });
    window.addEventListener("resize", hideTip, { passive: true });
  }

  function registerServiceWorker() {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }

  async function loadExtraDatasets() {
    try {
      const [resExtra, resInfo] = await Promise.all([
        fetch(BF.CONFIG.ENTIDADES_EXTRA_URL, { cache: "no-store" }),
        fetch(BF.CONFIG.ENTIDADES_INFO_URL, { cache: "no-store" })
      ]);
      if (resExtra.ok) {
        const json = await resExtra.json();
        entidadesExtra = Array.isArray(json?.entidades) ? json.entidades : [];
      }
      if (resInfo.ok) {
        const json = await resInfo.json();
        entidadesInfoMap = json?.entidades && typeof json.entidades === "object" ? json.entidades : {};
      }
    } catch {
      // Mantiene listas vacías si falla la carga auxiliar
    }
  }

  function initFlagFallbacks() {
    document.addEventListener(
      "error",
      (e) => {
        const img = e.target;
        if (!(img instanceof HTMLImageElement) || !img.classList.contains("bf-flag")) return;
        const code = (img.dataset.flagCode || img.alt || "FX").slice(0, 3);
        const span = document.createElement("span");
        span.className = "bf-flag-fallback";
        span.textContent = code;
        img.replaceWith(span);
      },
      true
    );
  }

  function startLiveRefreshLoop() {
    const intervalMs = BF.CONFIG.LIVE_REFRESH_MS || 60000;
    let lastRefreshTs = Date.now();

    const triggerRefresh = () => {
      if (document.visibilityState !== "visible") return;
      lastRefreshTs = Date.now();
      BF.initTicker(true);
      fetchLiveRiesgoPais();
    };

    setInterval(triggerRefresh, intervalMs);

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && Date.now() - lastRefreshTs >= intervalMs) {
        triggerRefresh();
      }
    });
  }

  async function init() {
    const page = document.body?.dataset?.page || "comparador";
    initTheme();
    initTooltips();
    initFlagFallbacks();
    registerServiceWorker();
    try {
      BF.initTicker();
    } catch (err) {
      console.warn("initTicker error:", err);
    }

    const [ok] = await Promise.all([loadBcraData(), loadHistoricoData()]);
    if (ok) {
      try {
        renderMacroBar();
      } catch (err) {
        console.warn("renderMacroBar error:", err);
      }
      fetchLiveRiesgoPais();
    }
    startLiveRefreshLoop();

    if (page === "comparador") {
      if (!ok) {
        const container = document.getElementById("results-container");
        if (container) {
          container.innerHTML = `<div class="bf-card bf-empty">No pudimos cargar los datos del BCRA. Recargá la página para reintentar.</div>`;
        }
        return;
      }
      await Promise.all([loadPromocionesData(), loadExtraDatasets()]);
      initComparadorPage();
    } else if (page === "calculadora") {
      if (ok) initCalculadoraPage();
    } else if (page === "bancos") {
      await Promise.all([loadExtraDatasets(), loadPromocionesData()]);
      if (ok) initBancosPage();
    } else if (page === "dolar") {
      await initDolarPage();
    } else if (page === "banco") {
      await loadExtraDatasets();
      if (ok) initBancoPage();
    } else if (page === "contacto") {
      initContactoPage();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
