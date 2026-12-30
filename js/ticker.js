(() => {
  "use strict";

  const BF = (window.BancaFija = window.BancaFija || {});

  function mapDolarItems(rawList) {
    const byCasa = new Map();
    if (Array.isArray(rawList)) {
      rawList.forEach((item) => {
        if (item && item.casa) {
          byCasa.set(String(item.casa).toLowerCase(), item);
        }
      });
    }

    return BF.CONFIG.DOLAR_ORDER
      .map((meta) => ({
        ...meta,
        raw: byCasa.get(meta.casa) || null
      }))
      .filter((item) => item.raw !== null);
  }

  async function fetchDolarData() {
    const { DOLAR_API_URL, DOLAR_CACHE_KEY, DOLAR_CACHE_TTL_MS } = BF.CONFIG;

    try {
      const cachedRaw = sessionStorage.getItem(DOLAR_CACHE_KEY);
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw);
        if (cached && Date.now() - cached.ts < DOLAR_CACHE_TTL_MS && Array.isArray(cached.data)) {
          return mapDolarItems(cached.data);
        }
      }
    } catch {
      // Ignora errores de sessionStorage
    }

    const res = await fetch(DOLAR_API_URL, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rawList = await res.json();

    try {
      sessionStorage.setItem(
        DOLAR_CACHE_KEY,
        JSON.stringify({ ts: Date.now(), data: rawList })
      );
    } catch {
      // Ignora cuota de almacenamiento
    }

    return mapDolarItems(rawList);
  }

  function renderTickerGroup(items) {
    const { escapeHtml, fmtDolarPrice } = BF.utils;
    return items
      .map((item) => {
        const compra = fmtDolarPrice(item.raw.compra);
        const venta = fmtDolarPrice(item.raw.venta);
        return `<span class="dolar-ticker-item">
          <span class="dolar-ticker-name">${escapeHtml(item.label)}</span>
          <span class="dolar-ticker-vals tabular-nums">${compra} / ${venta}</span>
        </span>`;
      })
      .join("");
  }

  async function initTicker() {
    const dot = document.querySelector(".dolar-pulse-dot");
    const viewport = document.getElementById("dolar-ticker-viewport");
    const track = document.getElementById("dolar-ticker-track");
    const errEl = document.getElementById("dolar-bar-error");

    if (!viewport || !track) return [];

    try {
      const items = await fetchDolarData();
      if (!items.length) throw new Error("Sin cotizaciones");

      const groupHtml = renderTickerGroup(items);
      track.innerHTML =
        `<div class="dolar-ticker-group">${groupHtml}</div>` +
        `<div class="dolar-ticker-group dolar-ticker-dup" aria-hidden="true">${groupHtml}</div>`;

      if (dot) dot.classList.remove("is-offline");
      if (errEl) errEl.hidden = true;
      viewport.hidden = false;

      BF.dolarItems = items;
      return items;
    } catch {
      if (dot) dot.classList.add("is-offline");
      if (errEl) errEl.hidden = false;
      viewport.hidden = true;
      BF.dolarItems = [];
      return [];
    }
  }

  BF.loadDolarData = fetchDolarData;
  BF.initTicker = initTicker;
})();
