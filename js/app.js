(() => {
  "use strict";

  const DOLAR_API_URL = "https://dolarapi.com/v1/dolares";

  const DOLAR_ORDER = [
    { casa: "oficial", label: "Oficial", sub: "Ref. Nación" },
    { casa: "blue", label: "Blue", sub: "Informal" },
    { casa: "bolsa", label: "MEP", sub: "Bolsa" },
    { casa: "contadoconliqui", label: "CCL", sub: "Contado c/ liqui" },
    { casa: "tarjeta", label: "Tarjeta", sub: "Gastos exterior" },
    { casa: "mayorista", label: "Mayorista", sub: "Comercio ext." },
    { casa: "cripto", label: "Cripto", sub: "Stablecoins" }
  ];

  const SECCIONES = [
    { id: "cajas_ahorro", label: "Cajas de ahorro" },
    { id: "paquetes", label: "Paquetes" },
    { id: "plazos_fijos", label: "Plazos fijos" },
    { id: "tarjetas_credito", label: "Tarjetas" },
    { id: "prestamos_personales", label: "Prést. Personales" },
    { id: "prestamos_hipotecarios", label: "Hipotecarios / UVA" },
    { id: "prestamos_prendarios", label: "Prendarios" }
  ];

  const TEXTOS_LEGALES = {
    descargo: {
      title: "Descargo de responsabilidad",
      body:
        "<p><strong>BancaCheck</strong> es una plataforma informativa independiente. No es una entidad bancaria ni brinda asesoramiento financiero.</p>" +
        "<p>Verificá siempre comisiones, tasas y requisitos vigentes directamente en cada banco antes de contratar un producto.</p>"
    },
    privacidad: {
      title: "Política de privacidad",
      body:
        "<p>BancaCheck únicamente guarda en tu navegador la preferencia de tema claro u oscuro. Las cotizaciones del dólar se consultan de forma pública a dolarapi.com sin enviar datos personales.</p>"
    },
    fuente: {
      title: "Sobre los datos",
      body:
        "<p>Los datos bancarios provienen de las APIs públicas del <strong>Régimen de Transparencia</strong> y <strong>Estadísticas Cambiarias</strong> del Banco Central de la República Argentina (BCRA).</p>" +
        "<p>Las cotizaciones de referencia de <strong>Dólar Hoy</strong> provienen de la API pública <strong>dolarapi.com</strong>.</p>"
    }
  };

  // Oculta códigos técnicos internos y campos burocráticos poco útiles para comparar rápido
  const HIDDEN_KEYS_REGEX = /^(codigo|cod_|id$|id_|codigoentidad|codigoproducto|masinformacion$|nombrecorto$)/i;
  const BUREAUCRATIC_KEYS_REGEX = /^(antiguedadLaboralMinimaMeses|edadMaximaSolicitada|relacionCuotaIngreso|relacionMontoTasacion|cargoMaximoCancelacionAnticipada)$/i;

  const FIELD_LABELS = {
    descripcionEntidad: "Banco / Entidad",
    nombreCompleto: "Producto",
    denominacion: "Moneda",
    segmento: "Segmento",
    canalConstitucion: "Canal",
    tasaEfectivaAnualMinima: "TEA",
    tasaEfectivaAnualMaxima: "TEA máx.",
    tasaEfectivaAnualMaximaFinanciacion: "TEA financ.",
    tasaEfectivaAnualMaximaAdelantoEfectivo: "TEA adelanto",
    costoFinancieroEfectivoTotalMaximo: "CFT máx.",
    tipoTasa: "Tipo de tasa",
    comisionMaximaMantenimiento: "Mantenimiento",
    comisionMaximaAdministracionMantenimiento: "Mantenimiento",
    comisionMaximaRenovacion: "Renovación",
    montoMinimoInvertir: "Mín. a invertir",
    plazoMinimoInvertirDias: "Plazo mín.",
    montoMinimoOtorgable: "Monto mín.",
    montoMaximoOtorgable: "Monto máx.",
    plazoMaximoOtorgable: "Plazo máx.",
    cuotaInicial: "Cuota inicial",
    ingresoMinimoMensual: "Ingreso mín.",
    destinoFondos: "Destino",
    beneficiario: "Quién accede",
    beneficiarios: "Quién accede",
    productosIntegrantes: "Incluye",
    procesoSimplificadoDebidaDiligencia: "Alta digital / simple",
    territorioValidez: "Provincia / Territorio",
    fechaInformacion: "Actualizado",
    __pf_est: "Ganancia est."
  };

  // Columnas principales priorizadas por categoría (menos ruido, decisión más rápida)
  const SECTION_PRIORITY_COLS = {
    cajas_ahorro: [
      "descripcionEntidad",
      "procesoSimplificadoDebidaDiligencia",
      "fechaInformacion"
    ],
    paquetes: [
      "descripcionEntidad",
      "nombreCompleto",
      "comisionMaximaMantenimiento",
      "ingresoMinimoMensual",
      "segmento",
      "territorioValidez"
    ],
    plazos_fijos: [
      "descripcionEntidad",
      "nombreCompleto",
      "tasaEfectivaAnualMinima",
      "__pf_est",
      "plazoMinimoInvertirDias",
      "montoMinimoInvertir",
      "canalConstitucion"
    ],
    tarjetas_credito: [
      "descripcionEntidad",
      "nombreCompleto",
      "comisionMaximaAdministracionMantenimiento",
      "comisionMaximaRenovacion",
      "tasaEfectivaAnualMaximaFinanciacion",
      "segmento"
    ],
    prestamos_personales: [
      "descripcionEntidad",
      "nombreCompleto",
      "tasaEfectivaAnualMaxima",
      "costoFinancieroEfectivoTotalMaximo",
      "montoMaximoOtorgable",
      "plazoMaximoOtorgable",
      "denominacion"
    ],
    prestamos_hipotecarios: [
      "descripcionEntidad",
      "nombreCompleto",
      "tasaEfectivaAnualMaxima",
      "costoFinancieroEfectivoTotalMaximo",
      "montoMaximoOtorgable",
      "plazoMaximoOtorgable",
      "denominacion"
    ],
    prestamos_prendarios: [
      "descripcionEntidad",
      "nombreCompleto",
      "tasaEfectivaAnualMaxima",
      "costoFinancieroEfectivoTotalMaximo",
      "montoMaximoOtorgable",
      "plazoMaximoOtorgable",
      "denominacion"
    ]
  };

  // Aliases ordenados para encontrar logos en assets/bancos/ por nombre comercial
  const BANK_LOGO_ALIASES = [
    { re: /industrial and commercial bank of china|\bicbc\b/i, slug: "icbc" },
    { re: /banco de galicia|\bgalicia\b/i, slug: "galicia" },
    { re: /banco de la nacion|\bnacion argentina\b/i, slug: "nacion" },
    { re: /banco de la provincia de buenos aires|\bbapro\b/i, slug: "provincia" },
    { re: /banco de la ciudad de buenos aires|\bbanco ciudad\b/i, slug: "ciudad" },
    { re: /santander consumer/i, slug: "santander-consumer" },
    { re: /\bsantander\b/i, slug: "santander" },
    { re: /\bbbva\b/i, slug: "bbva" },
    { re: /macro solutions/i, slug: "macro-solutions" },
    { re: /banco macro|\bmacro\b/i, slug: "macro" },
    { re: /hipotecario/i, slug: "hipotecario" },
    { re: /credicoop/i, slug: "credicoop" },
    { re: /supervielle/i, slug: "supervielle" },
    { re: /patagonia/i, slug: "patagonia" },
    { re: /comafi/i, slug: "comafi" },
    { re: /brubank/i, slug: "brubank" },
    { re: /\buala\b/i, slug: "uala" },
    { re: /naranja digital|tarjeta naranja|naranja x/i, slug: "naranjax" },
    { re: /banco industrial|\bbind\b/i, slug: "bind" },
    { re: /banco bica|\bbica\b/i, slug: "bica" },
    { re: /banco columbia/i, slug: "columbia" },
    { re: /banco de cordoba|bancor/i, slug: "bancor" },
    { re: /banco de santa fe/i, slug: "santa-fe" },
    { re: /banco de san juan/i, slug: "san-juan" },
    { re: /banco de entre rios/i, slug: "entre-rios" },
    { re: /banco de santa cruz/i, slug: "santa-cruz" },
    { re: /banco de corrientes/i, slug: "corrientes" },
    { re: /banco del chubut/i, slug: "chubut" },
    { re: /banco de la pampa/i, slug: "la-pampa" },
    { re: /banco provincia del neuquen|\bbpn\b/i, slug: "bpn" },
    { re: /banco roela/i, slug: "roela" },
    { re: /banco piano/i, slug: "piano" },
    { re: /banco mariva/i, slug: "mariva" },
    { re: /banco meridian/i, slug: "meridian" },
    { re: /banco julio/i, slug: "julio" },
    { re: /banco saenz/i, slug: "saenz" },
    { re: /banco cmf/i, slug: "cmf" },
    { re: /banco dino/i, slug: "dino" },
    { re: /banco coinag/i, slug: "coinag" },
    { re: /banco del sol/i, slug: "del-sol" },
    { re: /banco voii/i, slug: "voii" },
    { re: /rebabank|\breba\b/i, slug: "reba" },
    { re: /wilobank/i, slug: "wilobank" },
    { re: /mercado pago/i, slug: "mercadopago" },
    { re: /hsbc/i, slug: "hsbc" },
    { re: /citibank/i, slug: "citi" },
    { re: /american express/i, slug: "amex" }
  ];

  const BANK_LOGO_DIR = "assets/bancos";
  const BANK_LOGO_EXTENSIONS = ["png", "webp", "svg"];

  const logoResolutionCache = new Map();
  const rowIdMap = new WeakMap();
  let nextRowSeq = 1;

  let dataGlobal = null;
  let seccionActiva = "plazos_fijos";
  let vistaActiva = "table";
  let sortCol = null;
  let sortDir = "asc";
  let limiteVisible = 60;
  let seleccionados = [];
  let bancoActual = null;
  let toastTimer = null;
  let pfMonto = 100000;
  let pfDias = 30;
  let dolarExpanded = false;

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function normalizeText(value) {
    return String(value ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim();
  }

  function fmtKey(k) {
    if (k === "__pf_est") return `Ganancia (${pfDias}d)`;
    if (Object.prototype.hasOwnProperty.call(FIELD_LABELS, k)) {
      return FIELD_LABELS[k];
    }
    return String(k)
      .replace(/([A-Z])/g, " $1")
      .replace(/_/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/^./, (c) => c.toUpperCase());
  }

  function fmtArs(value, decimals = 0) {
    if (!Number.isFinite(value)) return "—";
    return `$${value.toLocaleString("es-AR", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    })}`;
  }

  function fmtDolarPrice(value) {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return "—";
    const hasDecimals = Math.abs(n - Math.round(n)) > 0.001;
    return `$${n.toLocaleString("es-AR", {
      minimumFractionDigits: hasDecimals ? 2 : 0,
      maximumFractionDigits: 2
    })}`;
  }

  function fmtDolarTimestamp(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    try {
      return new Intl.DateTimeFormat("es-AR", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
      }).format(d);
    } catch {
      return "";
    }
  }

  function parseNum(v) {
    if (typeof v === "number" && Number.isFinite(v)) return v;
    if (typeof v === "string") {
      const s = v.trim().replace(/[$%\s]/g, "");
      if (!s || /^(-|n\/a|s\/d|null)$/i.test(s)) return null;
      const normalized =
        s.includes(",") && s.includes(".")
          ? s.replace(/\./g, "").replace(",", ".")
          : s.replace(",", ".");
      const n = Number(normalized);
      if (Number.isFinite(n)) return n;
    }
    return null;
  }

  function isNumericKey(key) {
    return /tasa|tna|tea|cft|costoFinanciero|comision|monto|cuota|ingreso|plazo|__pf_est/i.test(
      String(key || "")
    );
  }

  function isPercentKey(key) {
    return /tasa|tna|tea|cft|costoFinanciero/i.test(String(key || ""));
  }

  function isCurrencyKey(key) {
    return /comision|montoMinimo|montoMaximo|cuotaInicial|ingresoMinimo|__pf_est/i.test(
      String(key || "")
    );
  }

  function isDateValue(value) {
    return typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value);
  }

  function fmtDate(value) {
    const m = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return escapeHtml(value);
    return `${m[3]}/${m[2]}/${m[1]}`;
  }

  function fmtVal(v, key) {
    if (v === null || v === undefined || v === "") return "—";

    if (key === "territorioValidez" && /^\d+$/.test(String(v).trim())) {
      return "—";
    }

    if (key === "procesoSimplificadoDebidaDiligencia") {
      const s = String(v).trim().toUpperCase();
      if (s === "SI") return "Sí";
      if (s === "NO") return "No";
    }

    if (typeof v === "string" && isDateValue(v)) {
      return fmtDate(v);
    }

    if (typeof v === "number" && Number.isFinite(v)) {
      if (key && isPercentKey(key)) {
        return `${v.toLocaleString("es-AR", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        })}%`;
      }
      if (key && isCurrencyKey(key)) {
        return `$${v.toLocaleString("es-AR", { maximumFractionDigits: 0 })}`;
      }
      if (key === "plazoMinimoInvertirDias") {
        return `${v.toLocaleString("es-AR")} ${v === 1 ? "día" : "días"}`;
      }
      if (key === "plazoMaximoOtorgable") {
        return `${v.toLocaleString("es-AR")} meses`;
      }
      return v.toLocaleString("es-AR", { maximumFractionDigits: 2 });
    }

    if (typeof v === "object") {
      return escapeHtml(JSON.stringify(v));
    }

    return escapeHtml(v);
  }

  function calcPlazoFijoYield(monto, dias, teaPct) {
    if (!Number.isFinite(monto) || monto <= 0) return null;
    if (!Number.isFinite(dias) || dias <= 0) return null;
    if (!Number.isFinite(teaPct) || teaPct <= 0) return null;
    const total = monto * Math.pow(1 + teaPct / 100, dias / 365);
    return { ganancia: total - monto, total };
  }

  function getEntityTitle(row) {
    const keys = Object.keys(row);
    const pref = keys.find(
      (k) =>
        /descripcionentidad|entidad|banco|nombreentidad/i.test(k) &&
        !HIDDEN_KEYS_REGEX.test(k)
    );
    if (pref && row[pref]) return String(row[pref]);
    const fallback = keys.find(
      (k) => !HIDDEN_KEYS_REGEX.test(k) && typeof row[k] === "string" && row[k].trim()
    );
    return fallback ? String(row[fallback]) : "Entidad";
  }

  function getProductTitle(row) {
    if (row.nombreCompleto && String(row.nombreCompleto).trim()) {
      return String(row.nombreCompleto).trim();
    }
    if (row.segmento && String(row.segmento).trim()) {
      return String(row.segmento).trim();
    }
    return "";
  }

  function getInitials(name) {
    return (
      normalizeText(name)
        .replace(
          /\b(banco|de|la|el|los|las|del|y|sa|sau|sociedad|anonima|cooperativo|limitado|argentina)\b/gi,
          " "
        )
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0] || "")
        .join("")
        .toUpperCase() || "BC"
    );
  }

  function slugifyBankName(name) {
    return normalizeText(name)
      .toLowerCase()
      .replace(/\b(s\.?\s?a\.?\s?u?\.?|sociedad anonima|cooperativo limitado|limitada|ltda\.?)\b/g, " ")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .replace(/-{2,}/g, "-");
  }

  function getBankLogoCandidates(bankName) {
    const normalized = normalizeText(bankName).toLowerCase();
    const slugs = [];

    for (const alias of BANK_LOGO_ALIASES) {
      if (alias.re.test(normalized)) {
        if (!slugs.includes(alias.slug)) slugs.push(alias.slug);
        break;
      }
    }

    const fullSlug = slugifyBankName(bankName);
    if (fullSlug && !slugs.includes(fullSlug)) {
      slugs.push(fullSlug);
    }

    const candidates = [];
    for (const slug of slugs) {
      for (const ext of BANK_LOGO_EXTENSIONS) {
        candidates.push(`${BANK_LOGO_DIR}/${slug}.${ext}`);
      }
    }
    return candidates;
  }

  function applyResolvedLogo(avatarEl, logoUrl, bankName) {
    if (!avatarEl) return;
    if (!logoUrl) {
      avatarEl.classList.remove("has-logo");
      const oldImg = avatarEl.querySelector(".bank-avatar-img");
      if (oldImg) oldImg.remove();
      return;
    }

    let img = avatarEl.querySelector(".bank-avatar-img");
    if (!img) {
      img = document.createElement("img");
      img.className = "bank-avatar-img";
      img.alt = `Logo de ${bankName}`;
      img.loading = "lazy";
      img.decoding = "async";
      avatarEl.appendChild(img);
    }
    if (img.getAttribute("src") !== logoUrl) {
      img.setAttribute("src", logoUrl);
    }
    avatarEl.classList.add("has-logo");
  }

  function resolveBankLogo(bankName, onDone) {
    const key = normalizeText(bankName).toLowerCase();
    if (!key) {
      onDone(null);
      return;
    }

    const cached = logoResolutionCache.get(key);
    if (cached === null || typeof cached === "string") {
      onDone(cached);
      return;
    }
    if (cached && cached.pending) {
      cached.waiters.push(onDone);
      return;
    }

    const entry = { pending: true, waiters: [onDone] };
    logoResolutionCache.set(key, entry);

    const candidates = getBankLogoCandidates(bankName);
    if (!candidates.length) {
      logoResolutionCache.set(key, null);
      entry.waiters.forEach((fn) => fn(null));
      return;
    }

    const finish = (url) => {
      logoResolutionCache.set(key, url);
      entry.waiters.forEach((fn) => fn(url));
    };

    let i = 0;
    const tryNext = () => {
      if (i >= candidates.length) {
        finish(null);
        return;
      }
      const candidateUrl = candidates[i++];
      const probe = new Image();
      probe.addEventListener("load", () => finish(candidateUrl), { once: true });
      probe.addEventListener("error", tryNext, { once: true });
      probe.src = candidateUrl;
    };
    tryNext();
  }

  function hydrateBankAvatars(rootEl) {
    if (!rootEl) return;
    const avatars = rootEl.querySelectorAll("[data-bank-logo]");
    avatars.forEach((avatarEl) => {
      const bankName = avatarEl.getAttribute("data-bank-logo") || "";
      resolveBankLogo(bankName, (url) => {
        if (url && avatarEl.isConnected) {
          applyResolvedLogo(avatarEl, url, bankName);
        }
      });
    });
  }

  function renderBankAvatarHtml(bankName, size = "sm") {
    const sizeCls =
      size === "lg" ? "bank-avatar--lg" : size === "md" ? "bank-avatar--md" : "bank-avatar--sm";
    return `<span class="bank-avatar ${sizeCls}" data-bank-logo="${escapeHtml(bankName)}" aria-hidden="true">
      <span class="bank-avatar-initials">${escapeHtml(getInitials(bankName))}</span>
    </span>`;
  }

  function getVisibleKeys(obj, includeBureaucratic = false) {
    return Object.keys(obj).filter((k) => {
      if (HIDDEN_KEYS_REGEX.test(k)) return false;
      if (!includeBureaucratic && BUREAUCRATIC_KEYS_REGEX.test(k)) return false;
      return true;
    });
  }

  function getCols(lista, sectionId = seccionActiva) {
    if (!lista.length) return [];
    const available = new Set(getVisibleKeys(lista[0], false));
    if (sectionId === "plazos_fijos") {
      available.add("__pf_est");
    }

    const preferred = SECTION_PRIORITY_COLS[sectionId] || [];
    const chosen = preferred.filter((k) => available.has(k));
    if (chosen.length >= 7) return chosen.slice(0, 7);

    const priority = (k) => {
      if (/^descripcionentidad$/i.test(k)) return 1;
      if (/nombrecompleto|producto|tarjeta|segmento/i.test(k)) return 2;
      if (/tasa|tna|tea|cft|costofinanciero|__pf_est/i.test(k)) return 3;
      if (/comision|costo|mantenimiento|renovacion|cuota|monto/i.test(k)) return 4;
      if (/territorio|provincia/i.test(k)) return 5;
      return 6;
    };

    const rest = [...available]
      .filter((k) => !chosen.includes(k))
      .sort((a, b) => priority(a) - priority(b));

    return [...chosen, ...rest].slice(0, 7);
  }

  function getRowId(row, sectionId = seccionActiva) {
    if (!rowIdMap.has(row)) {
      rowIdMap.set(row, `${sectionId}::${nextRowSeq++}`);
    }
    return rowIdMap.get(row);
  }

  function showToast(message) {
    const el = document.getElementById("bc-toast");
    if (!el) return;
    el.textContent = message;
    el.classList.remove("is-hidden");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.add("is-hidden");
    }, 2600);
  }

  // =========================================================================
  // Etiquetas automáticas por categoría ("Mejor tasa", "Sin mantenimiento", etc.)
  // =========================================================================
  function computeBadgeStats(registros, sectionId = seccionActiva) {
    const stats = {
      maxTea: null,
      p85Tea: null,
      medianTea: null,
      bestTeaRow: null,
      minPosMaint: null,
      minPosCardAdmin: null,
      loanMinCftByCurr: new Map(),
      loanMinTeaByCurr: new Map()
    };
    if (!registros.length) return stats;

    if (sectionId === "plazos_fijos") {
      const teas = registros
        .map((r) => ({ n: parseNum(r.tasaEfectivaAnualMinima), row: r }))
        .filter((x) => x.n !== null && x.n > 0)
        .sort((a, b) => a.n - b.n);

      if (teas.length) {
        stats.maxTea = teas[teas.length - 1].n;
        stats.bestTeaRow = teas[teas.length - 1].row;
        stats.medianTea = teas[Math.floor(teas.length / 2)].n;
        stats.p85Tea = teas[Math.floor(teas.length * 0.85)].n;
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

  function getRowBadges(row, stats, sectionId = seccionActiva) {
    const badges = [];

    if (sectionId === "plazos_fijos") {
      const tea = parseNum(row.tasaEfectivaAnualMinima);
      if (tea !== null && stats.maxTea !== null && tea === stats.maxTea) {
        badges.push({ text: "Mejor tasa", tone: "emerald" });
      } else if (
        tea !== null &&
        stats.p85Tea !== null &&
        stats.medianTea !== null &&
        tea >= stats.p85Tea &&
        tea > stats.medianTea
      ) {
        badges.push({ text: "Tasa alta", tone: "steel" });
      }
      if (/homebanking|digital|web|online|electr|app/i.test(String(row.canalConstitucion || ""))) {
        badges.push({ text: "Online", tone: "slate" });
      }
    } else if (sectionId === "cajas_ahorro") {
      if (String(row.procesoSimplificadoDebidaDiligencia || "").trim().toUpperCase() === "SI") {
        badges.push({ text: "Alta simple", tone: "emerald" });
      }
    } else if (sectionId === "paquetes") {
      const maint = parseNum(row.comisionMaximaMantenimiento);
      if (maint === 0) {
        badges.push({ text: "Sin mantenimiento", tone: "emerald" });
      } else if (maint !== null && stats.minPosMaint !== null && maint === stats.minPosMaint) {
        badges.push({ text: "Más económico", tone: "steel" });
      }
    } else if (sectionId === "tarjetas_credito") {
      const admin = parseNum(row.comisionMaximaAdministracionMantenimiento);
      const renov = parseNum(row.comisionMaximaRenovacion);
      if (admin === 0) {
        badges.push({ text: "Sin mantenimiento", tone: "emerald" });
      } else if (admin !== null && stats.minPosCardAdmin !== null && admin === stats.minPosCardAdmin) {
        badges.push({ text: "Más económica", tone: "steel" });
      }
      if (renov === 0) {
        badges.push({ text: "Sin renovación", tone: "emerald" });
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

      if (cft !== null && minCft !== undefined && cft === minCft) {
        badges.push({ text: "Menor CFT", tone: "emerald" });
      }
      if (tea !== null && minTea !== undefined && tea === minTea) {
        badges.push({ text: "Mejor tasa", tone: "steel" });
      }
    }

    return badges.slice(0, 2);
  }

  function renderBadgesHtml(badges) {
    if (!badges || !badges.length) return "";
    return badges
      .map(
        (b) =>
          `<span class="bc-badge bc-badge--${escapeHtml(b.tone)}">${escapeHtml(b.text)}</span>`
      )
      .join("");
  }

  // =========================================================================
  // Panel vertical animado "Dólar Hoy" (https://dolarapi.com/v1/dolares)
  // =========================================================================
  function renderDolarRowsHtml(items) {
    return items
      .map((item) => {
        const meta = item.meta;
        const compra = fmtDolarPrice(item.raw.compra);
        const venta = fmtDolarPrice(item.raw.venta);
        const updated = fmtDolarTimestamp(item.raw.fechaActualizacion);
        return `
          <div class="dolar-row">
            <div class="min-w-0">
              <div class="text-xs font-bold leading-tight truncate">${escapeHtml(meta.label)}</div>
              <div class="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5 tabular-nums">
                ${escapeHtml(meta.sub)}${updated ? ` · ${escapeHtml(updated)}` : ""}
              </div>
            </div>
            <div class="text-right text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-300">${escapeHtml(compra)}</div>
            <div class="text-right text-xs font-bold tabular-nums bc-val-positive">${escapeHtml(venta)}</div>
          </div>
        `;
      })
      .join("");
  }

  async function cargarDolarHoy() {
    const dot = document.getElementById("dolar-dot");
    const updatedEl = document.getElementById("dolar-updated");
    const head = document.getElementById("dolar-head");
    const viewport = document.getElementById("dolar-viewport");
    const track = document.getElementById("dolar-track");
    const status = document.getElementById("dolar-status");
    const toggleBtn = document.getElementById("btn-dolar-toggle");
    const hint = document.getElementById("dolar-hint");

    try {
      const res = await fetch(DOLAR_API_URL, { cache: "no-store" });
      if (!res.ok) throw new Error("API dólar no disponible");
      const rawList = await res.json();
      if (!Array.isArray(rawList) || !rawList.length) {
        throw new Error("Respuesta inválida");
      }

      const byCasa = new Map();
      rawList.forEach((entry) => {
        if (entry && typeof entry.casa === "string") {
          byCasa.set(entry.casa.toLowerCase(), entry);
        }
      });

      const ordered = DOLAR_ORDER.map((meta) => ({
        meta,
        raw: byCasa.get(meta.casa)
      })).filter((x) => x.raw && (Number.isFinite(Number(x.raw.compra)) || Number.isFinite(Number(x.raw.venta))));

      if (!ordered.length) throw new Error("Sin cotizaciones válidas");

      const rowsHtml = renderDolarRowsHtml(ordered);
      // Duplicamos el listado para lograr un desplazamiento vertical infinito continuo
      track.innerHTML =
        `<div class="dolar-copy">${rowsHtml}</div>` +
        `<div class="dolar-copy dolar-copy-dup" aria-hidden="true">${rowsHtml}</div>`;

      const latestIso = ordered
        .map((x) => x.raw.fechaActualizacion)
        .filter(Boolean)
        .sort()
        .pop();
      const latestFmt = fmtDolarTimestamp(latestIso);

      updatedEl.textContent = latestFmt ? `Act. ${latestFmt}` : "Cotizaciones actualizadas";
      dot.classList.remove("is-offline");
      head.classList.remove("hidden");
      viewport.classList.remove("hidden");
      status.classList.add("hidden");
      toggleBtn.disabled = false;
      hint.textContent = dolarExpanded
        ? `Mostrando las ${ordered.length} cotizaciones fijas`
        : "Pasá el mouse para pausar";

      // También sincroniza el badge del encabezado con el Dólar Oficial (venta)
      const oficial = byCasa.get("oficial");
      if (oficial && Number.isFinite(Number(oficial.venta))) {
        const bUsd = document.getElementById("badge-usd");
        bUsd.textContent = `USD Oficial: ${fmtDolarPrice(oficial.venta)}`;
        bUsd.classList.remove("hidden");
      }
    } catch {
      dot.classList.add("is-offline");
      updatedEl.textContent = "Sin conexión en vivo";
      head.classList.add("hidden");
      viewport.classList.add("hidden");
      status.textContent = "Cotización temporalmente no disponible";
      status.classList.remove("hidden");
      toggleBtn.disabled = true;
      toggleBtn.classList.add("opacity-50", "cursor-not-allowed");
      hint.textContent = "Reintentá más tarde";
    }
  }

  // =========================================================================
  // Mini Calculadora de Plazo Fijo
  // =========================================================================
  function syncPlazoFijoCalc(registros, stats) {
    const calcBox = document.getElementById("pf-calc");
    const visible = seccionActiva === "plazos_fijos";
    calcBox.classList.toggle("hidden", !visible);
    if (!visible) return;

    document.querySelectorAll(".pf-day-pill").forEach((btn) => {
      const active = Number(btn.dataset.pfDays) === pfDias;
      btn.className = active
        ? "pf-day-pill px-2 py-2 rounded-lg text-[11px] font-semibold border transition shrink-0 bg-slate-900 text-white border-slate-900 dark:bg-blue-500/20 dark:text-blue-300 dark:border-blue-400/40"
        : "pf-day-pill px-2 py-2 rounded-lg text-[11px] font-semibold border transition shrink-0 bg-white dark:bg-[#0a0d12] text-slate-600 dark:text-slate-400 border-slate-300 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-500";
    });

    const ganEl = document.getElementById("pf-res-ganancia");
    const totEl = document.getElementById("pf-res-total");
    const metaEl = document.getElementById("pf-res-meta");

    if (!stats || !stats.maxTea || !stats.bestTeaRow) {
      ganEl.textContent = "—";
      totEl.textContent = "—";
      metaEl.textContent = "Sin tasas válidas en esta vista";
      return;
    }

    const res = calcPlazoFijoYield(pfMonto, pfDias, stats.maxTea);
    if (!res) {
      ganEl.textContent = "—";
      totEl.textContent = "—";
      metaEl.textContent = "Ingresá un monto y plazo válidos";
      return;
    }

    ganEl.textContent = `+${fmtArs(res.ganancia, 0)}`;
    totEl.textContent = fmtArs(res.total, 0);
    const bankName = getEntityTitle(stats.bestTeaRow);
    metaEl.textContent = `TEA ${stats.maxTea.toLocaleString("es-AR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })}% · ${bankName}`;
  }

  function filtrarYOrdenar() {
    const lista = dataGlobal?.datos?.[seccionActiva] || [];
    const q = normalizeText(document.getElementById("filtro-buscar").value).toLowerCase();
    const prov = document.getElementById("filtro-provincia").value;
    const provNorm = normalizeText(prov).toLowerCase();

    let res = lista.filter((item) => {
      if (!q && prov === "TODAS") return true;
      const visibleText = normalizeText(
        getVisibleKeys(item, true)
          .map((k) => item[k] ?? "")
          .join(" ")
      ).toLowerCase();
      if (q && !visibleText.includes(q)) return false;
      if (prov !== "TODAS" && !visibleText.includes(provNorm)) return false;
      return true;
    });

    if (sortCol) {
      const effectiveCol = sortCol === "__pf_est" ? "tasaEfectivaAnualMinima" : sortCol;
      res = [...res].sort((a, b) => {
        const na = parseNum(a[effectiveCol]);
        const nb = parseNum(b[effectiveCol]);
        if (na !== null && nb !== null) return sortDir === "asc" ? na - nb : nb - na;
        const sa = String(a[effectiveCol] ?? "").toLowerCase();
        const sb = String(b[effectiveCol] ?? "").toLowerCase();
        return sortDir === "asc" ? sa.localeCompare(sb, "es") : sb.localeCompare(sa, "es");
      });
    }
    return res;
  }

  function renderCellContent(row, c) {
    if (c === "__pf_est") {
      const tea = parseNum(row.tasaEfectivaAnualMinima);
      const res = calcPlazoFijoYield(pfMonto, pfDias, tea);
      if (!res) return "—";
      return `<span class="bc-val-positive font-semibold">+${fmtArs(res.ganancia, 0)}</span>`;
    }

    const formatted = fmtVal(row[c], c);

    // Resalta tasas positivas en plazos fijos y costos $0
    if (seccionActiva === "plazos_fijos" && c === "tasaEfectivaAnualMinima") {
      const tea = parseNum(row[c]);
      if (tea !== null && tea > 0) {
        return `<span class="bc-val-positive font-semibold">${formatted}</span>`;
      }
    }
    if (
      (c === "comisionMaximaMantenimiento" ||
        c === "comisionMaximaAdministracionMantenimiento" ||
        c === "comisionMaximaRenovacion") &&
      parseNum(row[c]) === 0
    ) {
      return `<span class="bc-val-positive font-semibold">$0</span>`;
    }

    return formatted;
  }

  function renderBankSections(nombreBanco, filterQuery = "") {
    const container = document.getElementById("bank-sections");
    const q = normalizeText(filterQuery).toLowerCase();
    const seccionesHtml = [];
    let totalFiltrados = 0;

    SECCIONES.forEach((sec) => {
      const lista = dataGlobal?.datos?.[sec.id] || [];
      let coincidencias = lista.filter(
        (item) => getEntityTitle(item).toLowerCase() === nombreBanco.toLowerCase()
      );
      if (!coincidencias.length) return;

      if (q) {
        coincidencias = coincidencias.filter((item) =>
          normalizeText(
            getVisibleKeys(item, true)
              .map((k) => item[k] ?? "")
              .join(" ")
          )
            .toLowerCase()
            .includes(q)
        );
        if (!coincidencias.length) return;
      }

      totalFiltrados += coincidencias.length;
      const stats = computeBadgeStats(coincidencias, sec.id);
      const cols = getCols(coincidencias, sec.id).filter(
        (c) => !/descripcionentidad|entidad|banco/i.test(c)
      );

      const rowsHtml = coincidencias
        .slice(0, 40)
        .map((row) => {
          const badges = getRowBadges(row, stats, sec.id);
          return `
            <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/35 transition">
              ${cols
                .map((c, ci) => {
                  const badgeHtml =
                    ci === 0 && badges.length
                      ? `<div class="flex flex-wrap gap-1 mt-1">${renderBadgesHtml(badges)}</div>`
                      : "";
                  const valHtml =
                    c === "__pf_est"
                      ? (() => {
                          const res = calcPlazoFijoYield(
                            pfMonto,
                            pfDias,
                            parseNum(row.tasaEfectivaAnualMinima)
                          );
                          return res
                            ? `<span class="bc-val-positive font-semibold">+${fmtArs(res.ganancia, 0)}</span>`
                            : "—";
                        })()
                      : fmtVal(row[c], c);
                  return `<td class="px-4 py-2.5 text-slate-700 dark:text-slate-300 ${
                    isNumericKey(c) ? "tabular-nums whitespace-nowrap font-medium" : ""
                  }">${valHtml}${badgeHtml}</td>`;
                })
                .join("")}
            </tr>
          `;
        })
        .join("");

      const extraNote =
        coincidencias.length > 40
          ? `<div class="px-4 py-2 text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800">Mostrando 40 de ${coincidencias.length} registros. Usá el buscador para filtrar.</div>`
          : "";

      seccionesHtml.push(`
        <section class="bc-card rounded-2xl overflow-hidden">
          <div class="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between bg-slate-50/50 dark:bg-[#151b26]/70">
            <h3 class="font-bold text-sm">${escapeHtml(sec.label)}</h3>
            <span class="px-2 py-0.5 rounded-full bg-slate-200/70 dark:bg-slate-800 text-[11px] font-semibold tabular-nums">${coincidencias.length}</span>
          </div>
          <div class="overflow-x-auto">
            <table class="min-w-full text-sm text-left">
              <thead class="bg-slate-50 dark:bg-[#0e131b] text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>${cols
                  .map((c) => `<th class="px-4 py-2.5 whitespace-nowrap">${escapeHtml(fmtKey(c))}</th>`)
                  .join("")}</tr>
              </thead>
              <tbody class="divide-y divide-slate-100 dark:divide-slate-800/60">${rowsHtml}</tbody>
            </table>
          </div>
          ${extraNote}
        </section>
      `);
    });

    container.innerHTML =
      seccionesHtml.join("") ||
      `<div class="bc-card rounded-2xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
        ${q ? "No hay productos de esta entidad que coincidan con la búsqueda." : "Sin datos adicionales para esta entidad."}
      </div>`;

    return totalFiltrados;
  }

  function abrirFichaBanco(nombreBanco) {
    if (!dataGlobal?.datos) return;
    bancoActual = nombreBanco;

    document.getElementById("modal-comparar").classList.add("hidden");
    document.getElementById("view-explorer").classList.add("hidden");
    document.getElementById("view-bank").classList.remove("hidden");
    document.getElementById("floating-compare").classList.add("hidden");

    const avatarHost = document.getElementById("bank-avatar");
    avatarHost.className = "bank-avatar bank-avatar--lg";
    avatarHost.setAttribute("data-bank-logo", nombreBanco);
    avatarHost.innerHTML = `<span class="bank-avatar-initials">${escapeHtml(getInitials(nombreBanco))}</span>`;
    hydrateBankAvatars(avatarHost.parentElement);

    document.getElementById("bank-title").textContent = nombreBanco;
    const bankSearch = document.getElementById("bank-search");
    if (bankSearch) bankSearch.value = "";

    let totalProductos = 0;
    let seccionesConOferta = 0;

    SECCIONES.forEach((sec) => {
      const lista = dataGlobal.datos[sec.id] || [];
      const count = lista.filter(
        (item) => getEntityTitle(item).toLowerCase() === nombreBanco.toLowerCase()
      ).length;
      if (count > 0) {
        totalProductos += count;
        seccionesConOferta += 1;
      }
    });

    document.getElementById("bank-summary").innerHTML = `
      <div class="bc-card rounded-2xl p-4">
        <div class="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Productos listados</div>
        <div class="text-2xl font-bold mt-1 tabular-nums">${totalProductos.toLocaleString("es-AR")}</div>
      </div>
      <div class="bc-card rounded-2xl p-4">
        <div class="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Categorías activas</div>
        <div class="text-2xl font-bold mt-1 tabular-nums">${seccionesConOferta} / ${SECCIONES.length}</div>
      </div>
      <div class="bc-card rounded-2xl p-4">
        <div class="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Fuente oficial</div>
        <div class="text-2xl font-bold mt-1">BCRA</div>
      </div>
      <div class="bc-card rounded-2xl p-4">
        <div class="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Actualizado</div>
        <div class="text-xl sm:text-2xl font-bold mt-1 tabular-nums">${escapeHtml(dataGlobal?.meta?.actualizado_fecha || "—")}</div>
      </div>
    `;

    renderBankSections(nombreBanco, "");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function volverAlComparador() {
    bancoActual = null;
    document.getElementById("view-bank").classList.add("hidden");
    document.getElementById("view-explorer").classList.remove("hidden");
    actualizarBarraComparar();
  }

  function renderKPIs(registros, stats) {
    const strip = document.getElementById("kpi-strip");
    if (!registros.length) {
      strip.innerHTML = "";
      return;
    }
    const entidades = new Set(registros.map((r) => getEntityTitle(r))).size;

    const cards = [
      {
        label: "Opciones disponibles",
        value: registros.length.toLocaleString("es-AR"),
        sub: "Según filtros activos",
        tone: ""
      },
      {
        label: "Bancos / Entidades",
        value: entidades.toLocaleString("es-AR"),
        sub: "Con oferta publicada",
        tone: ""
      }
    ];

    if (seccionActiva === "plazos_fijos" && stats.maxTea !== null) {
      cards.push({
        label: "Mejor TEA",
        value: fmtVal(stats.maxTea, "tasaEfectivaAnualMinima"),
        sub: "Tope en esta vista",
        tone: "positive"
      });
      cards.push({
        label: "TEA mediana",
        value: fmtVal(stats.medianTea, "tasaEfectivaAnualMinima"),
        sub: "Referencia del mercado",
        tone: "steel"
      });
    } else if (seccionActiva === "paquetes") {
      const zeroCount = registros.filter((r) => parseNum(r.comisionMaximaMantenimiento) === 0).length;
      cards.push({
        label: "Sin mantenimiento",
        value: zeroCount.toLocaleString("es-AR"),
        sub: "Paquetes con costo $0",
        tone: "positive"
      });
      cards.push({
        label: "Menor costo pago",
        value: stats.minPosMaint !== null ? fmtArs(stats.minPosMaint, 0) : "—",
        sub: "Comisión mensual mín.",
        tone: "steel"
      });
    } else if (seccionActiva === "tarjetas_credito") {
      const zeroMaint = registros.filter(
        (r) => parseNum(r.comisionMaximaAdministracionMantenimiento) === 0
      ).length;
      const zeroRenov = registros.filter(
        (r) => parseNum(r.comisionMaximaRenovacion) === 0
      ).length;
      cards.push({
        label: "Sin mantenimiento",
        value: zeroMaint.toLocaleString("es-AR"),
        sub: "Tarjetas costo $0/mes",
        tone: "positive"
      });
      cards.push({
        label: "Sin renovación",
        value: zeroRenov.toLocaleString("es-AR"),
        sub: "Renovación anual $0",
        tone: "steel"
      });
    } else if (
      seccionActiva === "prestamos_personales" ||
      seccionActiva === "prestamos_hipotecarios" ||
      seccionActiva === "prestamos_prendarios"
    ) {
      const pesosMinCft = stats.loanMinCftByCurr.get("pesos");
      const uvaMinCft = stats.loanMinCftByCurr.get("uva");
      if (pesosMinCft !== undefined) {
        cards.push({
          label: "Menor CFT (Pesos)",
          value: fmtVal(pesosMinCft, "costoFinancieroEfectivoTotalMaximo"),
          sub: "Costo financiero total",
          tone: "positive"
        });
      } else if (uvaMinCft !== undefined) {
        cards.push({
          label: "Menor CFT (UVA)",
          value: fmtVal(uvaMinCft, "costoFinancieroEfectivoTotalMaximo"),
          sub: "Sobre capital ajustado",
          tone: "positive"
        });
      } else {
        cards.push({
          label: "Fuente",
          value: "BCRA",
          sub: "API oficial",
          tone: ""
        });
      }

      const pesosMinTea = stats.loanMinTeaByCurr.get("pesos");
      if (pesosMinTea !== undefined) {
        cards.push({
          label: "Mejor TEA (Pesos)",
          value: fmtVal(pesosMinTea, "tasaEfectivaAnualMaxima"),
          sub: "Tasa efectiva anual",
          tone: "steel"
        });
      } else {
        cards.push({
          label: "Actualizado",
          value: escapeHtml(dataGlobal?.meta?.actualizado_fecha || "—"),
          sub: "Sincronización semanal",
          tone: ""
        });
      }
    } else {
      const simpleCount = registros.filter(
        (r) => String(r.procesoSimplificadoDebidaDiligencia || "").toUpperCase() === "SI"
      ).length;
      cards.push({
        label: "Alta digital / simple",
        value: simpleCount.toLocaleString("es-AR"),
        sub: "Entidades habilitadas",
        tone: "positive"
      });
      cards.push({
        label: "Actualizado",
        value: escapeHtml(dataGlobal?.meta?.actualizado_fecha || "—"),
        sub: "Sincronización semanal",
        tone: ""
      });
    }

    strip.innerHTML = cards
      .map((c) => {
        const valCls =
          c.tone === "positive"
            ? "bc-val-positive"
            : c.tone === "steel"
            ? "bc-val-steel"
            : "";
        return `
          <div class="bc-card rounded-2xl p-4">
            <div class="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">${escapeHtml(c.label)}</div>
            <div class="text-xl sm:text-2xl font-bold mt-1 tracking-tight tabular-nums ${valCls}">${c.value}</div>
            <div class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">${escapeHtml(c.sub)}</div>
          </div>
        `;
      })
      .join("");
  }

  function renderTabs() {
    const nav = document.getElementById("tabs");
    nav.innerHTML = SECCIONES.map((s) => {
      const active = s.id === seccionActiva;
      const count = dataGlobal?.datos?.[s.id]?.length ?? 0;
      return `
        <button type="button" data-tab="${s.id}" aria-pressed="${active}"
          class="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition border whitespace-nowrap ${
            active
              ? "bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-950 dark:border-slate-100 shadow-sm"
              : "bg-white dark:bg-[#11161f] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600"
          }">
          <span>${escapeHtml(s.label)}</span>
          <span class="px-1.5 py-0.5 rounded-md text-[10px] tabular-nums ${
            active
              ? "bg-white/20 dark:bg-slate-900/15"
              : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
          }">${count}</span>
        </button>`;
    }).join("");

    nav.querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (seccionActiva === btn.dataset.tab) return;
        seccionActiva = btn.dataset.tab;
        sortCol = null;
        limiteVisible = 60;
        if (seleccionados.length > 0) {
          seleccionados = [];
          showToast("Se limpió la selección al cambiar de categoría.");
        }
        actualizarBarraComparar();
        renderTabs();
        renderContenido();
      });
    });
  }

  function renderContenido() {
    const registros = filtrarYOrdenar();
    const stats = computeBadgeStats(registros, seccionActiva);
    const seccionObj = SECCIONES.find((s) => s.id === seccionActiva);
    document.getElementById("titulo-seccion").textContent = seccionObj
      ? seccionObj.label
      : "Resultados";
    document.getElementById("contador-resultados").textContent =
      registros.length.toLocaleString("es-AR");

    syncPlazoFijoCalc(registros, stats);
    renderKPIs(registros, stats);

    const wrapTable = document.getElementById("wrap-table");
    const wrapCards = document.getElementById("wrap-cards");
    const wrapMore = document.getElementById("wrap-more");
    const visibles = registros.slice(0, limiteVisible);
    wrapMore.classList.toggle("hidden", registros.length <= limiteVisible);

    const activeViewCls =
      "bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 border-slate-900 dark:border-slate-100";
    const idleViewCls =
      "bg-white dark:bg-[#11161f] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600";
    document.getElementById("view-table").className = `px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition ${
      vistaActiva === "table" ? activeViewCls : idleViewCls
    }`;
    document.getElementById("view-cards").className = `px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition ${
      vistaActiva === "cards" ? activeViewCls : idleViewCls
    }`;

    wrapTable.classList.toggle("hidden", vistaActiva !== "table");
    wrapCards.classList.toggle("hidden", vistaActiva !== "cards");

    if (!registros.length) {
      const empty =
        '<div class="p-10 text-center text-sm text-slate-500 dark:text-slate-400">No encontramos registros para los filtros seleccionados.</div>';
      document.getElementById("tabla-head").innerHTML = "";
      document.getElementById("tabla-body").innerHTML = `<tr><td colspan="8">${empty}</td></tr>`;
      wrapCards.innerHTML = `<div class="col-span-full">${empty}</div>`;
      return;
    }

    const cols = getCols(registros, seccionActiva);

    if (vistaActiva === "table") {
      const thead = document.getElementById("tabla-head");
      const tbody = document.getElementById("tabla-body");

      thead.innerHTML = `
        <tr>
          <th class="px-3 py-3 w-12 text-center" title="Seleccionar hasta 3 para comparar">VS</th>
          ${cols
            .map((c) => {
              const arrow = sortCol === c ? (sortDir === "asc" ? " ▲" : " ▼") : "";
              const align = isNumericKey(c) ? "text-right" : "text-left";
              return `<th data-sort="${escapeHtml(c)}" class="px-4 py-3 ${align} whitespace-nowrap cursor-pointer hover:text-slate-900 dark:hover:text-white select-none transition">${escapeHtml(fmtKey(c))}${arrow}</th>`;
            })
            .join("")}
        </tr>
      `;
      thead.querySelectorAll("th[data-sort]").forEach((th) => {
        th.addEventListener("click", () => {
          const col = th.dataset.sort;
          if (sortCol === col) sortDir = sortDir === "asc" ? "desc" : "asc";
          else {
            sortCol = col;
            sortDir = isNumericKey(col) && seccionActiva === "plazos_fijos" ? "desc" : "asc";
          }
          renderContenido();
        });
      });

      tbody.innerHTML = visibles
        .map((row, idx) => {
          const rid = getRowId(row, seccionActiva);
          const checked = seleccionados.some((s) => s.id === rid);
          const entity = getEntityTitle(row);
          const badges = getRowBadges(row, stats, seccionActiva);
          return `
            <tr class="${
              checked
                ? "bg-blue-500/10 dark:bg-blue-400/10"
                : "hover:bg-slate-50 dark:hover:bg-slate-800/35"
            } transition">
              <td class="px-3 py-2.5 text-center">
                <input type="checkbox" data-idx="${idx}" ${checked ? "checked" : ""}
                  aria-label="Seleccionar ${escapeHtml(entity)} para comparar"
                  class="w-4 h-4 accent-slate-700 dark:accent-blue-400 cursor-pointer rounded" />
              </td>
              ${cols
                .map((c, ci) => {
                  if (ci === 0) {
                    return `<td class="px-4 py-2.5 font-semibold">
                      <button type="button" data-bank="${escapeHtml(entity)}" class="flex items-start gap-2.5 text-left hover:underline group">
                        <span class="mt-0.5">${renderBankAvatarHtml(entity, "sm")}</span>
                        <span class="min-w-0">
                          <span class="block leading-snug">${fmtVal(row[c], c)}</span>
                          ${badges.length ? `<span class="flex flex-wrap gap-1 mt-1">${renderBadgesHtml(badges)}</span>` : ""}
                        </span>
                      </button>
                    </td>`;
                  }
                  const align = isNumericKey(c) ? "text-right tabular-nums whitespace-nowrap font-medium" : "";
                  return `<td class="px-4 py-2.5 text-slate-600 dark:text-slate-300 ${align}">${renderCellContent(row, c)}</td>`;
                })
                .join("")}
            </tr>
          `;
        })
        .join("");

      tbody.querySelectorAll('input[type="checkbox"]').forEach((chk) => {
        chk.addEventListener("change", (e) =>
          toggleSeleccion(Number(e.target.dataset.idx), visibles, e.target)
        );
      });
      tbody.querySelectorAll("button[data-bank]").forEach((btn) => {
        btn.addEventListener("click", () => abrirFichaBanco(btn.dataset.bank));
      });
      hydrateBankAvatars(tbody);
    } else {
      wrapCards.innerHTML = visibles
        .map((row, idx) => {
          const rid = getRowId(row, seccionActiva);
          const checked = seleccionados.some((s) => s.id === rid);
          const entity = getEntityTitle(row);
          const badges = getRowBadges(row, stats, seccionActiva);
          return `
            <article class="rounded-2xl border ${
              checked
                ? "border-blue-500 dark:border-blue-400 ring-1 ring-blue-500/60 dark:ring-blue-400/60"
                : "border-slate-200 dark:border-slate-800/90"
            } bg-slate-50/70 dark:bg-[#0e131b] p-4 flex flex-col gap-3 transition">
              <div class="flex items-start justify-between gap-2">
                <button type="button" data-bank="${escapeHtml(entity)}" class="flex items-center gap-2.5 text-left hover:underline min-w-0">
                  ${renderBankAvatarHtml(entity, "md")}
                  <span class="font-bold text-sm leading-snug truncate">${escapeHtml(entity)}</span>
                </button>
                <label class="inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer shrink-0 select-none">
                  <input type="checkbox" data-idx="${idx}" ${checked ? "checked" : ""}
                    aria-label="Seleccionar ${escapeHtml(entity)} para comparar"
                    class="w-4 h-4 accent-slate-700 dark:accent-blue-400" />
                  VS
                </label>
              </div>
              ${badges.length ? `<div class="flex flex-wrap gap-1">${renderBadgesHtml(badges)}</div>` : ""}
              <div class="space-y-1.5">
                ${cols
                  .slice(1)
                  .map(
                    (c) => `
                  <div class="flex justify-between gap-3 text-xs border-b border-slate-200/70 dark:border-slate-800/70 pb-1 last:border-0">
                    <span class="text-slate-500 dark:text-slate-400">${escapeHtml(fmtKey(c))}</span>
                    <span class="font-semibold text-right ${isNumericKey(c) ? "tabular-nums" : ""}">${renderCellContent(row, c)}</span>
                  </div>
                `
                  )
                  .join("")}
              </div>
            </article>
          `;
        })
        .join("");

      wrapCards.querySelectorAll('input[type="checkbox"]').forEach((chk) => {
        chk.addEventListener("change", (e) =>
          toggleSeleccion(Number(e.target.dataset.idx), visibles, e.target)
        );
      });
      wrapCards.querySelectorAll("button[data-bank]").forEach((btn) => {
        btn.addEventListener("click", () => abrirFichaBanco(btn.dataset.bank));
      });
      hydrateBankAvatars(wrapCards);
    }
  }

  function toggleSeleccion(idx, visibles, checkboxEl) {
    const row = visibles[idx];
    if (!row) return;
    const rid = getRowId(row, seccionActiva);
    if (checkboxEl.checked) {
      if (seleccionados.length >= 3) {
        checkboxEl.checked = false;
        showToast("Podés comparar hasta 3 opciones al mismo tiempo.");
        return;
      }
      if (!seleccionados.some((s) => s.id === rid)) {
        seleccionados.push({ id: rid, sectionId: seccionActiva, data: row });
      }
    } else {
      seleccionados = seleccionados.filter((s) => s.id !== rid);
    }
    actualizarBarraComparar();
    renderContenido();
  }

  function actualizarBarraComparar() {
    const bar = document.getElementById("floating-compare");
    const inBankView = !document.getElementById("view-bank").classList.contains("hidden");
    document.getElementById("float-count").textContent = String(seleccionados.length);
    bar.classList.toggle("hidden", seleccionados.length === 0 || inBankView);
  }

  function getOrderedComparisonKeys(items) {
    const secId = items[0]?.sectionId || seccionActiva;
    const union = new Set();
    items.forEach((item) => {
      getVisibleKeys(item.data, false).forEach((k) => {
        if (k !== "descripcionEntidad") union.add(k);
      });
    });
    if (secId === "plazos_fijos") union.add("__pf_est");

    const preferred = SECTION_PRIORITY_COLS[secId] || [];
    const ordered = preferred.filter((k) => union.has(k));
    const rest = [...union].filter((k) => !ordered.includes(k));
    return [...ordered, ...rest];
  }

  function renderModalComparar() {
    const cont = document.getElementById("compare-content");
    if (!seleccionados.length) {
      document.getElementById("modal-comparar").classList.add("hidden");
      return;
    }

    const keys = getOrderedComparisonKeys(seleccionados);
    const gridCols =
      seleccionados.length === 1
        ? "md:grid-cols-1"
        : seleccionados.length === 2
        ? "md:grid-cols-2"
        : "md:grid-cols-3";
    cont.className = `p-5 overflow-auto grid grid-cols-1 ${gridCols} gap-4`;

    const secId = seleccionados[0]?.sectionId || seccionActiva;
    const stats = computeBadgeStats(
      seleccionados.map((s) => s.data),
      secId
    );

    cont.innerHTML = seleccionados
      .map((item) => {
        const entity = getEntityTitle(item.data);
        const product = getProductTitle(item.data);
        const secLabel =
          SECCIONES.find((s) => s.id === item.sectionId)?.label || "Producto";
        const badges = getRowBadges(item.data, stats, item.sectionId);
        return `
          <div class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0e131b] p-4 flex flex-col gap-3">
            <div class="flex items-start justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
              <button type="button" data-compare-bank="${escapeHtml(entity)}" class="flex items-center gap-2.5 text-left hover:underline min-w-0">
                ${renderBankAvatarHtml(entity, "md")}
                <span class="min-w-0">
                  <span class="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">${escapeHtml(secLabel)}</span>
                  <span class="block font-bold text-sm leading-snug truncate">${escapeHtml(entity)}</span>
                  ${product ? `<span class="block text-xs text-slate-500 dark:text-slate-400 truncate">${escapeHtml(product)}</span>` : ""}
                </span>
              </button>
              <button type="button" data-remove-compare="${escapeHtml(item.id)}"
                title="Quitar de la comparación"
                class="text-[11px] font-semibold px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 shrink-0 transition">
                Quitar
              </button>
            </div>
            ${badges.length ? `<div class="flex flex-wrap gap-1">${renderBadgesHtml(badges)}</div>` : ""}
            <div class="space-y-1.5">
              ${keys
                .map((k) => {
                  const val =
                    k === "__pf_est"
                      ? (() => {
                          const r = calcPlazoFijoYield(
                            pfMonto,
                            pfDias,
                            parseNum(item.data.tasaEfectivaAnualMinima)
                          );
                          return r
                            ? `<span class="bc-val-positive font-semibold">+${fmtArs(r.ganancia, 0)}</span>`
                            : "—";
                        })()
                      : fmtVal(item.data[k], k);
                  return `
                    <div class="flex justify-between gap-3 text-xs border-b border-slate-200/60 dark:border-slate-800/70 pb-1 last:border-0">
                      <span class="text-slate-500 dark:text-slate-400">${escapeHtml(fmtKey(k))}</span>
                      <span class="font-semibold text-right ${isNumericKey(k) ? "tabular-nums" : ""}">${val}</span>
                    </div>
                  `;
                })
                .join("")}
            </div>
          </div>
        `;
      })
      .join("");

    cont.querySelectorAll("[data-compare-bank]").forEach((btn) => {
      btn.addEventListener("click", () => abrirFichaBanco(btn.dataset.compareBank));
    });
    cont.querySelectorAll("[data-remove-compare]").forEach((btn) => {
      btn.addEventListener("click", () => {
        seleccionados = seleccionados.filter((s) => s.id !== btn.dataset.removeCompare);
        actualizarBarraComparar();
        renderContenido();
        renderModalComparar();
      });
    });
    hydrateBankAvatars(cont);
  }

  function abrirModalComparar() {
    if (!seleccionados.length) return;
    renderModalComparar();
    document.getElementById("modal-comparar").classList.remove("hidden");
  }

  function cerrarModales() {
    document.getElementById("modal-comparar").classList.add("hidden");
    document.getElementById("modal-legal").classList.add("hidden");
  }

  function aplicarTema(oscuro) {
    document.documentElement.classList.toggle("dark", oscuro);
    const btn = document.getElementById("btn-theme");
    if (btn) {
      btn.textContent = oscuro ? "☀️" : "🌙";
      btn.setAttribute(
        "aria-label",
        oscuro ? "Cambiar a modo claro" : "Cambiar a modo oscuro"
      );
    }
    try {
      localStorage.setItem("bc_theme", oscuro ? "dark" : "light");
    } catch {
      // Ignorar si el almacenamiento local está bloqueado
    }
  }

  function initTheme() {
    let saved = null;
    try {
      saved = localStorage.getItem("bc_theme");
    } catch {
      saved = null;
    }
    aplicarTema(saved ? saved === "dark" : true);
  }

  function bindEvents() {
    document.getElementById("btn-theme").addEventListener("click", () => {
      aplicarTema(!document.documentElement.classList.contains("dark"));
    });

    document.getElementById("btn-home").addEventListener("click", volverAlComparador);
    document.getElementById("btn-back-explorer").addEventListener("click", volverAlComparador);

    // Toggle expandir / animar Dólar Hoy
    const dolarToggle = document.getElementById("btn-dolar-toggle");
    dolarToggle.addEventListener("click", () => {
      if (dolarToggle.disabled) return;
      dolarExpanded = !dolarExpanded;
      const viewport = document.getElementById("dolar-viewport");
      const hint = document.getElementById("dolar-hint");
      viewport.classList.toggle("is-expanded", dolarExpanded);
      dolarToggle.textContent = dolarExpanded ? "Animar" : "Ver todos";
      dolarToggle.setAttribute("aria-expanded", String(dolarExpanded));
      hint.textContent = dolarExpanded
        ? "Mostrando las cotizaciones fijas"
        : "Pasá el mouse para pausar";
    });

    // Mini calculadora de Plazo Fijo
    const pfMontoInput = document.getElementById("pf-monto");
    const pfDiasInput = document.getElementById("pf-dias");
    pfMontoInput.addEventListener("input", () => {
      const n = Number(pfMontoInput.value);
      pfMonto = Number.isFinite(n) && n > 0 ? n : 0;
      renderContenido();
    });
    pfDiasInput.addEventListener("input", () => {
      const n = Math.floor(Number(pfDiasInput.value));
      pfDias = Number.isFinite(n) && n > 0 ? Math.min(n, 730) : 0;
      renderContenido();
    });
    document.querySelectorAll(".pf-day-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        const d = Number(btn.dataset.pfDays);
        pfDias = d;
        pfDiasInput.value = String(d);
        renderContenido();
      });
    });

    document.getElementById("view-table").addEventListener("click", () => {
      vistaActiva = "table";
      renderContenido();
    });
    document.getElementById("view-cards").addEventListener("click", () => {
      vistaActiva = "cards";
      renderContenido();
    });

    document.getElementById("filtro-buscar").addEventListener("input", () => {
      limiteVisible = 60;
      renderContenido();
    });
    document.getElementById("filtro-provincia").addEventListener("change", () => {
      limiteVisible = 60;
      renderContenido();
    });
    document.getElementById("btn-limpiar-filtros").addEventListener("click", () => {
      document.getElementById("filtro-buscar").value = "";
      document.getElementById("filtro-provincia").value = "TODAS";
      sortCol = null;
      limiteVisible = 60;
      renderContenido();
    });

    document.getElementById("btn-ver-mas").addEventListener("click", () => {
      limiteVisible += 60;
      renderContenido();
    });

    const bankSearch = document.getElementById("bank-search");
    if (bankSearch) {
      bankSearch.addEventListener("input", (e) => {
        if (bancoActual) renderBankSections(bancoActual, e.target.value);
      });
    }

    document.getElementById("btn-abrir-comparar").addEventListener("click", abrirModalComparar);
    document.getElementById("btn-vaciar-comparar").addEventListener("click", () => {
      seleccionados = [];
      actualizarBarraComparar();
      renderContenido();
    });

    const modalComparar = document.getElementById("modal-comparar");
    document.getElementById("close-comparar").addEventListener("click", () => {
      modalComparar.classList.add("hidden");
    });
    modalComparar.addEventListener("click", (e) => {
      if (e.target === modalComparar) modalComparar.classList.add("hidden");
    });

    const modalLegal = document.getElementById("modal-legal");
    document.querySelectorAll("[data-legal]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const info = TEXTOS_LEGALES[btn.dataset.legal];
        if (!info) return;
        document.getElementById("legal-title").textContent = info.title;
        document.getElementById("legal-body").innerHTML = info.body;
        modalLegal.classList.remove("hidden");
      });
    });
    document.getElementById("close-legal").addEventListener("click", () => {
      modalLegal.classList.add("hidden");
    });
    modalLegal.addEventListener("click", (e) => {
      if (e.target === modalLegal) modalLegal.classList.add("hidden");
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") cerrarModales();
    });
  }

  async function cargarDatos() {
    const estado = document.getElementById("estado-box");
    try {
      const res = await fetch("data/bcra_data.json", { cache: "no-store" });
      if (!res.ok) throw new Error("No se encontró data/bcra_data.json");
      dataGlobal = await res.json();

      const fecha = dataGlobal?.meta?.actualizado_fecha || "s/d";
      document.getElementById("badge-fecha").textContent = `Actualizado: ${fecha}`;
      if (dataGlobal?.meta?.fuente) {
        document.getElementById("footer-fuente").textContent = dataGlobal.meta.fuente;
      }

      const usd = dataGlobal?.cotizaciones_usd;
      const bUsd = document.getElementById("badge-usd");
      if (
        bUsd.classList.contains("hidden") &&
        Array.isArray(usd) &&
        usd.length > 0 &&
        usd[0].tipoCotizacion
      ) {
        bUsd.textContent = `USD BCRA: ${fmtDolarPrice(usd[0].tipoCotizacion)}`;
        bUsd.classList.remove("hidden");
      }

      const selectProv = document.getElementById("filtro-provincia");
      const territoriosLegibles = (dataGlobal?.territorios_detectados || []).filter(
        (t) => typeof t === "string" && t.trim() && !/^\d+$/.test(t.trim())
      );
      territoriosLegibles.forEach((t) => {
        const opt = document.createElement("option");
        opt.value = t;
        opt.textContent = t;
        selectProv.appendChild(opt);
      });

      renderTabs();
      renderContenido();
    } catch {
      document.getElementById("badge-fecha").textContent = "Sin datos";
      estado.className =
        "rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-[#11161f] p-4 text-sm";
      estado.textContent =
        "Todavía no se cargó data/bcra_data.json. Revisá que GitHub Actions haya terminado con tilde verde.";
      estado.classList.remove("hidden");
      renderTabs();
      renderContenido();
    }
  }

  initTheme();
  bindEvents();
  cargarDolarHoy();
  cargarDatos();
})();
