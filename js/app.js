(() => {
  "use strict";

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
        "<p>BancaCheck únicamente guarda en tu navegador la preferencia de tema claro u oscuro. Si en el futuro se incorporan servicios de analítica o publicidad, se actualizará esta sección.</p>"
    },
    fuente: {
      title: "Sobre los datos",
      body:
        "<p>Los datos provienen de las APIs públicas del <strong>Régimen de Transparencia</strong> y <strong>Estadísticas Cambiarias</strong> del Banco Central de la República Argentina (BCRA).</p>"
    }
  };

  // Oculta códigos técnicos internos poco legibles en tablas, tarjetas, fichas y comparador
  const HIDDEN_KEYS_REGEX = /^(codigo|cod_|id$|id_|codigoentidad|codigoproducto|masinformacion$)/i;

  // Etiquetas legibles en español para los campos publicados por el BCRA
  const FIELD_LABELS = {
    descripcionEntidad: "Banco / Entidad",
    nombreCompleto: "Producto",
    nombreCorto: "Nombre corto",
    denominacion: "Moneda / Unidad",
    segmento: "Segmento",
    canalConstitucion: "Canal",
    tasaEfectivaAnualMinima: "TEA mín.",
    tasaEfectivaAnualMaxima: "TEA máx.",
    tasaEfectivaAnualMaximaFinanciacion: "TEA financ. máx.",
    tasaEfectivaAnualMaximaAdelantoEfectivo: "TEA adelanto máx.",
    costoFinancieroEfectivoTotalMaximo: "CFT máx.",
    tipoTasa: "Tipo de tasa",
    comisionMaximaMantenimiento: "Mantenimiento máx.",
    comisionMaximaAdministracionMantenimiento: "Admin. / mant. máx.",
    comisionMaximaRenovacion: "Renovación máx.",
    montoMinimoInvertir: "Inversión mín.",
    plazoMinimoInvertirDias: "Plazo mín.",
    montoMinimoOtorgable: "Monto mín.",
    montoMaximoOtorgable: "Monto máx.",
    plazoMaximoOtorgable: "Plazo máx.",
    cuotaInicial: "Cuota inicial",
    ingresoMinimoMensual: "Ingreso mín.",
    antiguedadLaboralMinimaMeses: "Antigüedad mín.",
    edadMaximaSolicitada: "Edad máx.",
    relacionCuotaIngreso: "Relación cuota/ingreso",
    relacionMontoTasacion: "Relación monto/tasación",
    cargoMaximoCancelacionAnticipada: "Cancelación anticipada",
    destinoFondos: "Destino de fondos",
    beneficiario: "Beneficiarios",
    beneficiarios: "Beneficiarios",
    productosIntegrantes: "Productos incluidos",
    procesoSimplificadoDebidaDiligencia: "Alta simplificada",
    territorioValidez: "Provincia / Territorio",
    fechaInformacion: "Fecha info"
  };

  // Columnas principales priorizadas por categoría (banco, producto, tasas, costos, territorio)
  const SECTION_PRIORITY_COLS = {
    cajas_ahorro: [
      "descripcionEntidad",
      "procesoSimplificadoDebidaDiligencia",
      "fechaInformacion"
    ],
    paquetes: [
      "descripcionEntidad",
      "nombreCompleto",
      "segmento",
      "comisionMaximaMantenimiento",
      "ingresoMinimoMensual",
      "territorioValidez"
    ],
    plazos_fijos: [
      "descripcionEntidad",
      "nombreCompleto",
      "tasaEfectivaAnualMinima",
      "plazoMinimoInvertirDias",
      "montoMinimoInvertir",
      "canalConstitucion",
      "territorioValidez"
    ],
    tarjetas_credito: [
      "descripcionEntidad",
      "nombreCompleto",
      "tasaEfectivaAnualMaximaFinanciacion",
      "comisionMaximaAdministracionMantenimiento",
      "comisionMaximaRenovacion",
      "territorioValidez"
    ],
    prestamos_personales: [
      "descripcionEntidad",
      "nombreCompleto",
      "tasaEfectivaAnualMaxima",
      "costoFinancieroEfectivoTotalMaximo",
      "montoMaximoOtorgable",
      "plazoMaximoOtorgable",
      "territorioValidez"
    ],
    prestamos_hipotecarios: [
      "descripcionEntidad",
      "nombreCompleto",
      "denominacion",
      "tasaEfectivaAnualMaxima",
      "costoFinancieroEfectivoTotalMaximo",
      "montoMaximoOtorgable",
      "territorioValidez"
    ],
    prestamos_prendarios: [
      "descripcionEntidad",
      "nombreCompleto",
      "tasaEfectivaAnualMaxima",
      "costoFinancieroEfectivoTotalMaximo",
      "montoMaximoOtorgable",
      "plazoMaximoOtorgable",
      "territorioValidez"
    ]
  };

  // Aliases ordenados para encontrar logos en assets/bancos/ por nombre comercial
  // Las coincidencias más específicas van primero para evitar falsos positivos.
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
    { re: /rebabank|reba\b/i, slug: "reba" },
    { re: /wilobank/i, slug: "wilobank" },
    { re: /mercado pago/i, slug: "mercadopago" },
    { re: /hsbc/i, slug: "hsbc" },
    { re: /citibank/i, slug: "citi" },
    { re: /american express/i, slug: "amex" }
  ];

  const BANK_LOGO_DIR = "assets/bancos";
  const BANK_LOGO_EXTENSIONS = ["png", "webp", "svg"];

  // Caché en memoria: evita probar repetidamente la misma entidad
  // valor: string (URL válida) | null (sin logo encontrado) | { pending: true, waiters: Function[] }
  const logoResolutionCache = new Map();

  // Identificadores estables por objeto de fila para que la selección VS sobreviva a ordenamientos y filtros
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
    return /tasa|tna|tea|cft|costoFinanciero|comision|monto|cuota|ingreso|plazo|relacion|cargo|edad|antiguedad/i.test(
      String(key || "")
    );
  }

  function isPercentKey(key) {
    return /tasa|tna|tea|cft|costoFinanciero|relacionCuotaIngreso|relacionMontoTasacion|cargoMaximoCancelacionAnticipada/i.test(
      String(key || "")
    );
  }

  function isCurrencyKey(key) {
    return /comision|montoMinimo|montoMaximo|cuotaInicial|ingresoMinimo/i.test(String(key || ""));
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

    if (typeof v === "string" && isDateValue(v)) {
      return fmtDate(v);
    }

    if (typeof v === "number" && Number.isFinite(v)) {
      if (key && isPercentKey(key)) {
        return `${v.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
      }
      if (key && isCurrencyKey(key)) {
        return `$${v.toLocaleString("es-AR", { maximumFractionDigits: 2 })}`;
      }
      if (key === "plazoMinimoInvertirDias") {
        return `${v.toLocaleString("es-AR")} ${v === 1 ? "día" : "días"}`;
      }
      if (key === "plazoMaximoOtorgable" || key === "antiguedadLaboralMinimaMeses") {
        return `${v.toLocaleString("es-AR")} meses`;
      }
      if (key === "edadMaximaSolicitada") {
        return `${v.toLocaleString("es-AR")} años`;
      }
      return v.toLocaleString("es-AR", { maximumFractionDigits: 2 });
    }

    if (typeof v === "object") {
      return escapeHtml(JSON.stringify(v));
    }

    return escapeHtml(v);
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
    if (row.nombreCorto && String(row.nombreCorto).trim()) {
      return String(row.nombreCorto).trim();
    }
    return "";
  }

  function getInitials(name) {
    return (
      normalizeText(name)
        .replace(/\b(banco|de|la|el|los|las|del|y|sa|sau|sociedad|anonima|cooperativo|limitado|argentina)\b/gi, " ")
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

    // Prueba cada candidato una sola vez por banco usando eventos JS (sin onerror inline)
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

  function getVisibleKeys(obj) {
    return Object.keys(obj).filter((k) => !HIDDEN_KEYS_REGEX.test(k));
  }

  function getCols(lista, sectionId = seccionActiva) {
    if (!lista.length) return [];
    const available = new Set(getVisibleKeys(lista[0]));
    const preferred = SECTION_PRIORITY_COLS[sectionId] || [];
    const chosen = preferred.filter((k) => available.has(k));

    if (chosen.length >= 7) return chosen.slice(0, 7);

    const priority = (k) => {
      if (/^descripcionentidad$/i.test(k)) return 1;
      if (/nombrecompleto|producto|tarjeta|segmento/i.test(k)) return 2;
      if (/tasa|tna|tea|cft|costofinanciero/i.test(k)) return 3;
      if (/comision|costo|mantenimiento|renovacion|cuota|monto/i.test(k)) return 4;
      if (/territorio|provincia/i.test(k)) return 5;
      return 6;
    };

    const rest = [...available]
      .filter((k) => !chosen.includes(k) && k !== "nombreCorto")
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

  function filtrarYOrdenar() {
    const lista = dataGlobal?.datos?.[seccionActiva] || [];
    const q = normalizeText(document.getElementById("filtro-buscar").value).toLowerCase();
    const prov = document.getElementById("filtro-provincia").value;
    const provNorm = normalizeText(prov).toLowerCase();

    let res = lista.filter((item) => {
      if (!q && prov === "TODAS") return true;
      const visibleText = normalizeText(
        getVisibleKeys(item)
          .map((k) => item[k] ?? "")
          .join(" ")
      ).toLowerCase();
      if (q && !visibleText.includes(q)) return false;
      if (prov !== "TODAS" && !visibleText.includes(provNorm)) return false;
      return true;
    });

    if (sortCol) {
      res = [...res].sort((a, b) => {
        const na = parseNum(a[sortCol]);
        const nb = parseNum(b[sortCol]);
        if (na !== null && nb !== null) return sortDir === "asc" ? na - nb : nb - na;
        const sa = String(a[sortCol] ?? "").toLowerCase();
        const sb = String(b[sortCol] ?? "").toLowerCase();
        return sortDir === "asc" ? sa.localeCompare(sb, "es") : sb.localeCompare(sa, "es");
      });
    }
    return res;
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
            getVisibleKeys(item)
              .map((k) => item[k] ?? "")
              .join(" ")
          )
            .toLowerCase()
            .includes(q)
        );
        if (!coincidencias.length) return;
      }

      totalFiltrados += coincidencias.length;
      const cols = getCols(coincidencias, sec.id).filter(
        (c) => !/descripcionentidad|entidad|banco/i.test(c)
      );

      const rowsHtml = coincidencias
        .slice(0, 40)
        .map(
          (row) => `
          <tr class="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition">
            ${cols
              .map(
                (c) =>
                  `<td class="px-4 py-2.5 text-zinc-700 dark:text-zinc-300 ${
                    isNumericKey(c) ? "tabular-nums whitespace-nowrap font-medium" : ""
                  }">${fmtVal(row[c], c)}</td>`
              )
              .join("")}
          </tr>
        `
        )
        .join("");

      const extraNote =
        coincidencias.length > 40
          ? `<div class="px-4 py-2 text-[11px] text-zinc-500 dark:text-zinc-400 border-t border-zinc-100 dark:border-zinc-800">Mostrando 40 de ${coincidencias.length} registros. Usá el buscador para filtrar.</div>`
          : "";

      seccionesHtml.push(`
        <section class="bg-white dark:bg-zinc-900/80 rounded-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
          <div class="px-4 py-3 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
            <h3 class="font-bold text-sm">${escapeHtml(sec.label)}</h3>
            <span class="px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-[11px] font-semibold tabular-nums">${coincidencias.length}</span>
          </div>
          <div class="overflow-x-auto">
            <table class="min-w-full text-sm text-left">
              <thead class="bg-zinc-50 dark:bg-zinc-950 text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800">
                <tr>${cols
                  .map((c) => `<th class="px-4 py-2.5 whitespace-nowrap">${escapeHtml(fmtKey(c))}</th>`)
                  .join("")}</tr>
              </thead>
              <tbody class="divide-y divide-zinc-100 dark:divide-zinc-800/70">${rowsHtml}</tbody>
            </table>
          </div>
          ${extraNote}
        </section>
      `);
    });

    container.innerHTML =
      seccionesHtml.join("") ||
      `<div class="bg-white dark:bg-zinc-900/80 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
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
      <div class="bg-white dark:bg-zinc-900/80 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-4">
        <div class="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">Productos listados</div>
        <div class="text-2xl font-bold mt-1 tabular-nums">${totalProductos.toLocaleString("es-AR")}</div>
      </div>
      <div class="bg-white dark:bg-zinc-900/80 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-4">
        <div class="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">Categorías activas</div>
        <div class="text-2xl font-bold mt-1 tabular-nums">${seccionesConOferta} / ${SECCIONES.length}</div>
      </div>
      <div class="bg-white dark:bg-zinc-900/80 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-4">
        <div class="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">Fuente oficial</div>
        <div class="text-2xl font-bold mt-1">BCRA</div>
      </div>
      <div class="bg-white dark:bg-zinc-900/80 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-4">
        <div class="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">Actualizado</div>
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

  function renderKPIs(registros) {
    const strip = document.getElementById("kpi-strip");
    if (!registros.length) {
      strip.innerHTML = "";
      return;
    }
    const entidades = new Set(registros.map((r) => getEntityTitle(r))).size;
    const metricKey = getVisibleKeys(registros[0]).find((k) =>
      /tasaEfectivaAnualMinima|tasaEfectivaAnualMaxima|costoFinancieroEfectivoTotalMaximo|comisionMaximaMantenimiento|comisionMaximaAdministracionMantenimiento|tna|cft|comision|tasa/i.test(
        k
      )
    );
    const nums = metricKey
      ? registros.map((r) => parseNum(r[metricKey])).filter((n) => n !== null && n >= 0)
      : [];

    const cards = [
      {
        label: "Registros",
        value: registros.length.toLocaleString("es-AR"),
        sub: "En esta vista"
      },
      {
        label: "Entidades",
        value: entidades.toLocaleString("es-AR"),
        sub: "Bancos con oferta"
      }
    ];

    if (nums.length) {
      const min = Math.min(...nums);
      const max = Math.max(...nums);
      const short = fmtKey(metricKey);
      cards.push({
        label: `Mín. ${short}`,
        value: fmtVal(min, metricKey),
        sub: "Valor más bajo"
      });
      cards.push({
        label: `Máx. ${short}`,
        value: fmtVal(max, metricKey),
        sub: "Valor más alto"
      });
    } else {
      cards.push({ label: "Fuente", value: "BCRA", sub: "API oficial" });
      cards.push({
        label: "Actualizado",
        value: escapeHtml(dataGlobal?.meta?.actualizado_fecha || "—"),
        sub: "Sincronización semanal"
      });
    }

    strip.innerHTML = cards
      .map(
        (c) => `
        <div class="bg-white dark:bg-zinc-900/80 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-4">
          <div class="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 truncate">${escapeHtml(c.label)}</div>
          <div class="text-xl sm:text-2xl font-bold mt-1 tracking-tight tabular-nums">${c.value}</div>
          <div class="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">${escapeHtml(c.sub)}</div>
        </div>
      `
      )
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
              ? "bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-950 dark:border-zinc-100 shadow-sm"
              : "bg-white dark:bg-zinc-900/90 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600"
          }">
          <span>${escapeHtml(s.label)}</span>
          <span class="px-1.5 py-0.5 rounded-md text-[10px] tabular-nums ${
            active
              ? "bg-white/20 dark:bg-zinc-900/15"
              : "bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400"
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
    const seccionObj = SECCIONES.find((s) => s.id === seccionActiva);
    document.getElementById("titulo-seccion").textContent = seccionObj
      ? seccionObj.label
      : "Resultados";
    document.getElementById("contador-resultados").textContent = registros.length.toLocaleString("es-AR");
    renderKPIs(registros);

    const wrapTable = document.getElementById("wrap-table");
    const wrapCards = document.getElementById("wrap-cards");
    const wrapMore = document.getElementById("wrap-more");
    const visibles = registros.slice(0, limiteVisible);
    wrapMore.classList.toggle("hidden", registros.length <= limiteVisible);

    const activeViewCls =
      "bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 border-zinc-900 dark:border-zinc-100";
    const idleViewCls =
      "bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600";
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
        '<div class="p-10 text-center text-sm text-zinc-500 dark:text-zinc-400">No encontramos registros para los filtros seleccionados.</div>';
      document.getElementById("tabla-head").innerHTML = "";
      document.getElementById("tabla-body").innerHTML = `<tr><td colspan="7">${empty}</td></tr>`;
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
              return `<th data-sort="${escapeHtml(c)}" class="px-4 py-3 whitespace-nowrap cursor-pointer hover:text-zinc-900 dark:hover:text-white select-none transition">${escapeHtml(fmtKey(c))}${arrow}</th>`;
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
            sortDir = "asc";
          }
          renderContenido();
        });
      });

      tbody.innerHTML = visibles
        .map((row, idx) => {
          const rid = getRowId(row, seccionActiva);
          const checked = seleccionados.some((s) => s.id === rid);
          const entity = getEntityTitle(row);
          return `
            <tr class="${
              checked ? "bg-zinc-100/80 dark:bg-zinc-800/50" : "hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
            } transition">
              <td class="px-3 py-2.5 text-center">
                <input type="checkbox" data-idx="${idx}" ${checked ? "checked" : ""}
                  aria-label="Seleccionar ${escapeHtml(entity)} para comparar"
                  class="w-4 h-4 accent-zinc-700 dark:accent-zinc-300 cursor-pointer rounded" />
              </td>
              ${cols
                .map((c, ci) => {
                  if (ci === 0) {
                    return `<td class="px-4 py-2.5 font-semibold whitespace-nowrap">
                      <button type="button" data-bank="${escapeHtml(entity)}" class="flex items-center gap-2.5 text-left hover:underline">
                        ${renderBankAvatarHtml(entity, "sm")}
                        <span>${fmtVal(row[c], c)}</span>
                      </button>
                    </td>`;
                  }
                  return `<td class="px-4 py-2.5 text-zinc-600 dark:text-zinc-300 ${
                    isNumericKey(c) ? "tabular-nums whitespace-nowrap font-medium" : ""
                  }">${fmtVal(row[c], c)}</td>`;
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
          return `
            <article class="rounded-2xl border ${
              checked
                ? "border-zinc-900 dark:border-zinc-200 ring-1 ring-zinc-900 dark:ring-zinc-200"
                : "border-zinc-200 dark:border-zinc-800"
            } bg-zinc-50/70 dark:bg-zinc-950/60 p-4 space-y-3 transition">
              <div class="flex items-start justify-between gap-2">
                <button type="button" data-bank="${escapeHtml(entity)}" class="flex items-center gap-2.5 text-left hover:underline min-w-0">
                  ${renderBankAvatarHtml(entity, "md")}
                  <span class="font-bold text-sm leading-snug truncate">${escapeHtml(entity)}</span>
                </button>
                <label class="inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer shrink-0 select-none">
                  <input type="checkbox" data-idx="${idx}" ${checked ? "checked" : ""}
                    aria-label="Seleccionar ${escapeHtml(entity)} para comparar"
                    class="w-4 h-4 accent-zinc-700 dark:accent-zinc-300" />
                  VS
                </label>
              </div>
              <div class="space-y-1.5">
                ${cols
                  .slice(1)
                  .map(
                    (c) => `
                  <div class="flex justify-between gap-3 text-xs border-b border-zinc-200/70 dark:border-zinc-800 pb-1 last:border-0">
                    <span class="text-zinc-500 dark:text-zinc-400">${escapeHtml(fmtKey(c))}</span>
                    <span class="font-semibold text-right ${isNumericKey(c) ? "tabular-nums" : ""}">${fmtVal(row[c], c)}</span>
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
    const union = new Set();
    items.forEach((item) => {
      getVisibleKeys(item.data).forEach((k) => {
        if (k !== "descripcionEntidad" && k !== "nombreCorto") union.add(k);
      });
    });

    const preferred = SECTION_PRIORITY_COLS[items[0]?.sectionId || seccionActiva] || [];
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

    cont.innerHTML = seleccionados
      .map((item) => {
        const entity = getEntityTitle(item.data);
        const product = getProductTitle(item.data);
        const secLabel =
          SECCIONES.find((s) => s.id === item.sectionId)?.label || "Producto";
        return `
          <div class="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-4 flex flex-col gap-3">
            <div class="flex items-start justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <button type="button" data-compare-bank="${escapeHtml(entity)}" class="flex items-center gap-2.5 text-left hover:underline min-w-0">
                ${renderBankAvatarHtml(entity, "md")}
                <span class="min-w-0">
                  <span class="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">${escapeHtml(secLabel)}</span>
                  <span class="block font-bold text-sm leading-snug truncate">${escapeHtml(entity)}</span>
                  ${product ? `<span class="block text-xs text-zinc-500 dark:text-zinc-400 truncate">${escapeHtml(product)}</span>` : ""}
                </span>
              </button>
              <button type="button" data-remove-compare="${escapeHtml(item.id)}"
                title="Quitar de la comparación"
                class="text-[11px] font-semibold px-2 py-1 rounded-lg border border-zinc-300 dark:border-zinc-700 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-200/60 dark:hover:bg-zinc-800 shrink-0 transition">
                Quitar
              </button>
            </div>
            <div class="space-y-1.5">
              ${keys
                .map((k) => {
                  const val = fmtVal(item.data[k], k);
                  return `
                    <div class="flex justify-between gap-3 text-xs border-b border-zinc-200/60 dark:border-zinc-800/70 pb-1 last:border-0">
                      <span class="text-zinc-500 dark:text-zinc-400">${escapeHtml(fmtKey(k))}</span>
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

  // Tema oscuro por defecto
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
      if (Array.isArray(usd) && usd.length > 0 && usd[0].tipoCotizacion) {
        const bUsd = document.getElementById("badge-usd");
        bUsd.textContent = `USD BCRA: $${Number(usd[0].tipoCotizacion).toLocaleString("es-AR")}`;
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
        "rounded-2xl border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 p-4 text-sm";
      estado.textContent =
        "Todavía no se cargó data/bcra_data.json. Revisá que GitHub Actions haya terminado con tilde verde.";
      estado.classList.remove("hidden");
      renderTabs();
      renderContenido();
    }
  }

  initTheme();
  bindEvents();
  cargarDatos();
})();
