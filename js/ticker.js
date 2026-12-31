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

  async function fetchDolarData(forceRefresh = false) {
    const { DOLAR_API_URL, DOLAR_CACHE_KEY, DOLAR_CACHE_TTL_MS } = BF.CONFIG;

    if (!forceRefresh) {
      try {
        const cachedRaw = sessionStorage.getItem(DOLAR_CACHE_KEY);
        if (cachedRaw) {
          const cached = JSON.parse(cachedRaw);
          if (cached && Date.now() - cached.ts < DOLAR_CACHE_TTL_MS && Array.isArray(cached.data)) {
            BF.dolarFetchedAt = new Date(cached.ts);
            return mapDolarItems(cached.data);
          }
        }
      } catch {
        // Ignora errores de sessionStorage
      }
    }

    const res = await fetch(DOLAR_API_URL, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rawList = await res.json();
    const nowTs = Date.now();
    BF.dolarFetchedAt = new Date(nowTs);

    try {
      sessionStorage.setItem(
        DOLAR_CACHE_KEY,
        JSON.stringify({ ts: nowTs, data: rawList })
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

  function setupTickerInteraction(viewport, track) {
    if (!viewport || !track || viewport.dataset.tickerBound === "1") return;
    viewport.dataset.tickerBound = "1";

    const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let isHovered = false;
    let isTouching = false;
    let isDragging = false;
    let hasDragged = false;
    let dragStartX = 0;
    let dragStartScroll = 0;
    let touchResumeTimer = null;
    let scrollPos = viewport.scrollLeft || 0;
    let lastTs = 0;
    const SPEED_PX_PER_SEC = 38;

    const getHalfWidth = () => {
      const firstGroup = track.firstElementChild;
      if (firstGroup) {
        const w = firstGroup.getBoundingClientRect().width;
        if (w > 0) return w;
      }
      return track.scrollWidth / 2;
    };

    const normalizeScroll = (val) => {
      const half = getHalfWidth();
      if (half <= 0) return Math.max(0, val);
      let v = val % half;
      if (v < 0) v += half;
      return v;
    };

    viewport.addEventListener("mouseenter", () => {
      isHovered = true;
    });

    viewport.addEventListener("mouseleave", () => {
      isHovered = false;
      scrollPos = viewport.scrollLeft;
    });

    viewport.addEventListener("focusin", () => {
      isHovered = true;
    });

    viewport.addEventListener("focusout", () => {
      isHovered = false;
      scrollPos = viewport.scrollLeft;
    });

    viewport.addEventListener(
      "touchstart",
      () => {
        isTouching = true;
        if (touchResumeTimer) clearTimeout(touchResumeTimer);
      },
      { passive: true }
    );

    const endTouch = () => {
      if (touchResumeTimer) clearTimeout(touchResumeTimer);
      touchResumeTimer = setTimeout(() => {
        scrollPos = viewport.scrollLeft;
        isTouching = false;
      }, 1200);
    };

    viewport.addEventListener("touchend", endTouch, { passive: true });
    viewport.addEventListener("touchcancel", endTouch, { passive: true });

    viewport.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return;
      isDragging = true;
      hasDragged = false;
      dragStartX = e.clientX;
      dragStartScroll = viewport.scrollLeft;
      viewport.classList.add("is-dragging");
      e.preventDefault();
    });

    window.addEventListener("mousemove", (e) => {
      if (!isDragging) return;
      const dx = e.clientX - dragStartX;
      if (Math.abs(dx) > 4) hasDragged = true;
      const half = getHalfWidth();
      let next = dragStartScroll - dx;
      if (half > 0) {
        while (next < 0) {
          next += half;
          dragStartScroll += half;
        }
        while (next >= half) {
          next -= half;
          dragStartScroll -= half;
        }
      } else if (next < 0) {
        next = 0;
      }
      viewport.scrollLeft = next;
      scrollPos = next;
    });

    const stopDrag = () => {
      if (!isDragging) return;
      isDragging = false;
      viewport.classList.remove("is-dragging");
      scrollPos = viewport.scrollLeft;
      if (hasDragged) {
        setTimeout(() => {
          hasDragged = false;
        }, 50);
      }
    };

    window.addEventListener("mouseup", stopDrag);
    window.addEventListener("blur", stopDrag);

    viewport.addEventListener(
      "click",
      (e) => {
        if (hasDragged) {
          e.preventDefault();
          e.stopPropagation();
          hasDragged = false;
        }
      },
      true
    );

    const step = (ts) => {
      if (!lastTs) lastTs = ts;
      const dt = Math.min((ts - lastTs) / 1000, 0.1);
      lastTs = ts;

      if (!reduceMotion && !isHovered && !isTouching && !isDragging) {
        const half = getHalfWidth();
        if (half > 0) {
          scrollPos += SPEED_PX_PER_SEC * dt;
          if (scrollPos >= half) scrollPos -= half;
          viewport.scrollLeft = scrollPos;
        }
      } else if (!isDragging) {
        scrollPos = normalizeScroll(viewport.scrollLeft);
      }

      requestAnimationFrame(step);
    };

    requestAnimationFrame(step);
  }

  async function initTicker(forceRefresh = false) {
    const dot = document.querySelector(".dolar-pulse-dot");
    const viewport = document.getElementById("dolar-ticker-viewport");
    const track = document.getElementById("dolar-ticker-track");
    const errEl = document.getElementById("dolar-bar-error");

    if (!viewport || !track) return [];

    try {
      const items = await fetchDolarData(forceRefresh);
      if (!items.length) throw new Error("Sin cotizaciones");

      const groupHtml = renderTickerGroup(items);
      track.innerHTML =
        `<div class="dolar-ticker-group">${groupHtml}</div>` +
        `<div class="dolar-ticker-group dolar-ticker-dup" aria-hidden="true">${groupHtml}</div>`;

      if (dot) dot.classList.remove("is-offline");
      if (errEl) errEl.hidden = true;
      viewport.hidden = false;

      setupTickerInteraction(viewport, track);

      BF.dolarItems = items;
      window.dispatchEvent(new CustomEvent("bf:dolar-loaded", { detail: items }));
      return items;
    } catch {
      if (dot) dot.classList.add("is-offline");
      if (errEl) errEl.hidden = false;
      viewport.hidden = true;
      BF.dolarItems = [];
      window.dispatchEvent(new CustomEvent("bf:dolar-loaded", { detail: [] }));
      return [];
    }
  }

  BF.loadDolarData = fetchDolarData;
  BF.initTicker = initTicker;
})();
