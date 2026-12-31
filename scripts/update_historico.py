#!/usr/bin/env python3
"""
Genera y actualiza data/historico.json con series históricas (últimos 60-90 puntos)
para sparklines y variaciones de la barra macro de BancaFija:
- Dólar Oficial, Blue y MEP (ArgentinaDatos)
- Inflación mensual e interanual (ArgentinaDatos)
- Riesgo País (ArgentinaDatos)
- Reservas internacionales del BCRA (API BCRA v4.0 con fallback a snapshot previo)
- Tasa promedio de Plazo Fijo en pesos (snapshot diario desde data/bcra_data.json)
"""

from __future__ import annotations

import json
import ssl
import urllib.request
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
HISTORICO_PATH = ROOT / "data" / "historico.json"
BCRA_PATH = ROOT / "data" / "bcra_data.json"


def fetch_json(url: str, timeout: int = 12, insecure: bool = False) -> Any:
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; BancaFija/1.0)"})
    ctx = ssl._create_unverified_context() if insecure else None
    with urllib.request.urlopen(req, timeout=timeout, context=ctx) as resp:
        return json.loads(resp.read().decode("utf-8"))


def take_last_series(raw_list: Any, value_key: str = "valor", limit: int = 60) -> list[dict[str, Any]]:
    if not isinstance(raw_list, list):
        return []
    out: list[dict[str, Any]] = []
    for item in raw_list[-limit:]:
        if not isinstance(item, dict):
            continue
        f = str(item.get("fecha") or "").strip()[:10]
        v = item.get(value_key)
        if f and v is not None:
            try:
                out.append({"fecha": f, "valor": round(float(v), 2)})
            except (TypeError, ValueError):
                continue
    return out


def fetch_bcra_reservas(limit: int = 60) -> list[dict[str, Any]]:
    try:
        data = fetch_json(f"https://api.bcra.gob.ar/estadisticas/v4.0/Monetarias/1?limit={limit}", insecure=True)
        detalle = (data.get("results") or [{}])[0].get("detalle") or []
        out = []
        for item in detalle:
            f = str(item.get("fecha") or "").strip()[:10]
            v = item.get("valor")
            if f and v is not None:
                out.append({"fecha": f, "valor": round(float(v), 2)})
        out.sort(key=lambda x: x["fecha"])
        return out[-limit:]
    except Exception:
        return []


def compute_avg_pf_tna() -> dict[str, Any] | None:
    if not BCRA_PATH.exists():
        return None
    try:
        bcra = json.loads(BCRA_PATH.read_text(encoding="utf-8"))
        rows = (bcra.get("datos") or {}).get("plazos_fijos") or []
        tnas = []
        for r in rows:
            txt = f"{r.get('denominacion') or ''} {r.get('nombreCompleto') or ''}".lower()
            if "dolar" in txt or "dólar" in txt or "usd" in txt or "uva" in txt:
                continue
            tea = r.get("tasaEfectivaAnualMinima")
            if isinstance(tea, (int, float)) and tea > 0:
                tna = ((1 + tea / 100.0) ** (1 / 12.0) - 1) * 12.0 * 100.0
                tnas.append(tna)
        if not tnas:
            return None
        fecha = str((bcra.get("meta") or {}).get("actualizado_utc") or date.today().isoformat())[:10]
        return {"fecha": fecha, "valor": round(sum(tnas) / len(tnas), 2)}
    except Exception:
        return None


def main() -> None:
    prev: dict[str, Any] = {}
    if HISTORICO_PATH.exists():
        try:
            prev = json.loads(HISTORICO_PATH.read_text(encoding="utf-8"))
        except Exception:
            prev = {}

    series = dict(prev.get("series") or {})

    endpoints = [
        ("inflacion_mensual", "https://api.argentinadatos.com/v1/finanzas/indices/inflacion", "valor", 24),
        ("inflacion_interanual", "https://api.argentinadatos.com/v1/finanzas/indices/inflacionInteranual", "valor", 24),
        ("riesgo_pais", "https://api.argentinadatos.com/v1/finanzas/indices/riesgo-pais", "valor", 60),
        ("dolar_oficial", "https://api.argentinadatos.com/v1/cotizaciones/dolares/oficial", "venta", 60),
        ("dolar_blue", "https://api.argentinadatos.com/v1/cotizaciones/dolares/blue", "venta", 60),
        ("dolar_mep", "https://api.argentinadatos.com/v1/cotizaciones/dolares/bolsa", "venta", 60),
        ("dolar_ccl", "https://api.argentinadatos.com/v1/cotizaciones/dolares/contadoconliqui", "venta", 60),
        ("dolar_tarjeta", "https://api.argentinadatos.com/v1/cotizaciones/dolares/tarjeta", "venta", 60),
        ("dolar_mayorista", "https://api.argentinadatos.com/v1/cotizaciones/dolares/mayorista", "venta", 60),
        ("dolar_cripto", "https://api.argentinadatos.com/v1/cotizaciones/dolares/cripto", "venta", 60),
    ]

    for key, url, val_key, lim in endpoints:
        try:
            raw = fetch_json(url)
            parsed = take_last_series(raw, val_key, lim)
            if parsed:
                series[key] = parsed
        except Exception:
            pass

    of_map = {p["fecha"]: p["valor"] for p in (series.get("dolar_oficial") or []) if p.get("valor", 0) > 0}
    brecha_pts = []
    for p in (series.get("dolar_mep") or []):
        of_v = of_map.get(p["fecha"])
        if of_v and of_v > 0:
            brecha_pts.append({"fecha": p["fecha"], "valor": round(((p["valor"] - of_v) / of_v) * 100.0, 2)})
    if brecha_pts:
        series["brecha_mep"] = brecha_pts[-60:]

    res_bcra = fetch_bcra_reservas(60)
    if res_bcra:
        series["reservas_bcra"] = res_bcra

    pf_snap = compute_avg_pf_tna()
    if pf_snap:
        pf_hist = list(series.get("tasa_pf_promedio") or [])
        if not pf_hist or pf_hist[-1].get("fecha") != pf_snap["fecha"]:
            pf_hist.append(pf_snap)
        else:
            pf_hist[-1] = pf_snap
        series["tasa_pf_promedio"] = pf_hist[-90:]

    payload = {
        "actualizado_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "series": series,
    }

    prev_cmp = prev.get("series") or {}
    if prev_cmp == series:
        print("Sin cambios reales en data/historico.json")
        return

    HISTORICO_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("Actualizado data/historico.json:", {k: len(v) for k, v in series.items()})


if __name__ == "__main__":
    main()
