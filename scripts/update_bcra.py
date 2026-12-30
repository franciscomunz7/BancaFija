import json
import os
import ssl
import urllib.error
import urllib.request
from datetime import datetime, timezone

BASE_TRANSPARENCIA = "https://api.bcra.gob.ar/transparencia/v1.0"
ENDPOINTS = {
    "cajas_ahorro": f"{BASE_TRANSPARENCIA}/CajasAhorros",
    "paquetes": f"{BASE_TRANSPARENCIA}/PaquetesProductos",
    "plazos_fijos": f"{BASE_TRANSPARENCIA}/PlazosFijos",
    "prestamos_personales": f"{BASE_TRANSPARENCIA}/Prestamos/Personales",
    "prestamos_hipotecarios": f"{BASE_TRANSPARENCIA}/Prestamos/Hipotecarios",
    "prestamos_prendarios": f"{BASE_TRANSPARENCIA}/Prestamos/Prendarios",
    "tarjetas_credito": f"{BASE_TRANSPARENCIA}/TarjetasCredito",
}
ENDPOINT_COTIZACIONES = "https://api.bcra.gob.ar/estadisticascambiarias/v1.0/Cotizaciones"


def fetch_json(url: str, timeout: int = 45):
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "BancoCheck-Updater/1.0 (+https://github.com/)",
            "Accept": "application/json",
        },
    )
    ctx = ssl.create_default_context()
    with urllib.request.urlopen(req, timeout=timeout, context=ctx) as resp:
        return json.loads(resp.read().decode("utf-8"))


def normalize_number(value):
    if isinstance(value, (int, float)) or value is None:
        return value
    if isinstance(value, str):
        cleaned = value.strip().replace("%", "").replace("$", "").strip()
        if cleaned == "" or cleaned.lower() in {"n/a", "s/d", "null", "-"}:
            return None
        # Maneja formato argentino "1.234,56" o decimal con coma "45,5"
        if "," in cleaned and "." in cleaned:
            cleaned = cleaned.replace(".", "").replace(",", ".")
        elif "," in cleaned:
            cleaned = cleaned.replace(",", ".")
        try:
            return float(cleaned)
        except ValueError:
            return value
    return value


def extract_records(payload):
    if isinstance(payload, list):
        return payload
    if isinstance(payload, dict):
        if isinstance(payload.get("results"), list):
            return payload["results"]
        if isinstance(payload.get("results"), dict):
            return payload["results"].get("detalle", [payload["results"]])
    return []


def collect_territories(all_sections):
    territories = set()
    keys_hint = ("territorio", "provincia", "jurisdiccion", "alcance")
    for records in all_sections.values():
        if not isinstance(records, list):
            continue
        for item in records:
            if not isinstance(item, dict):
                continue
            for k, v in item.items():
                if any(h in k.lower() for h in keys_hint) and isinstance(v, str) and v.strip():
                    territories.add(v.strip())
    return sorted(territories)


ENDPOINT_MONETARIAS_V4 = "https://api.bcra.gob.ar/estadisticas/v4.0/Monetarias"
ENDPOINT_RIESGO_PAIS = "https://api.argentinadatos.com/v1/finanzas/indices/riesgo-pais/ultimo"

MACRO_VARS_V4 = {
    "uva": 31,
    "ipc_mensual": 27,
    "ipc_interanual": 28,
    "rem_12m": 29,
    "tamar_tna": 44,
    "tamar_tea": 45,
    "reservas_bcra": 1,
}


def load_previous_macro(out_path: str) -> dict:
    try:
        if os.path.exists(out_path):
            with open(out_path, "r", encoding="utf-8") as f:
                prev = json.load(f)
            if isinstance(prev, dict) and isinstance(prev.get("indicadores_macro"), dict):
                return prev["indicadores_macro"]
    except Exception:
        pass
    return {}


def fetch_macro_indicators(prev_macro: dict) -> dict:
    macro = dict(prev_macro) if isinstance(prev_macro, dict) else {}

    # 1. BCRA Estadísticas Monetarias v4.0
    try:
        payload = fetch_json(ENDPOINT_MONETARIAS_V4)
        rows = extract_records(payload)
        by_id = {
            item.get("idVariable"): item
            for item in rows
            if isinstance(item, dict) and item.get("idVariable") is not None
        }
        for key, var_id in MACRO_VARS_V4.items():
            try:
                item = by_id.get(var_id)
                if item and item.get("ultValorInformado") is not None:
                    macro[key] = {
                        "id_variable": var_id,
                        "valor": item.get("ultValorInformado"),
                        "fecha": item.get("ultFechaInformada"),
                        "descripcion": (item.get("descripcion") or "").strip(),
                    }
                    print(f"[OK] macro.{key}: {item.get('ultValorInformado')} ({item.get('ultFechaInformada')})")
            except Exception as exc:
                print(f"[WARN] macro.{key} conservando valor previo: {exc}")
    except Exception as exc:
        print(f"[WARN] BCRA v4.0 Monetarias fallo ({exc}); se conservan valores previos.")

    # 2. Riesgo País (ArgentinaDatos)
    try:
        rp = fetch_json(ENDPOINT_RIESGO_PAIS)
        if isinstance(rp, dict) and rp.get("valor") is not None:
            macro["riesgo_pais"] = {
                "valor": rp.get("valor"),
                "fecha": rp.get("fecha"),
            }
            print(f"[OK] macro.riesgo_pais: {rp.get('valor')} ({rp.get('fecha')})")
    except Exception as exc:
        print(f"[WARN] riesgo_pais fallo ({exc}); se conserva valor previo.")

    return macro


def main():
    os.makedirs("data", exist_ok=True)
    out_path = os.path.join("data", "bcra_data.json")
    prev_macro = load_previous_macro(out_path)

    output = {
        "meta": {
            "fuente": "BCRA - API Régimen de Transparencia v1.0, Estadísticas Cambiarias v1.0 y Monetarias v4.0",
            "actualizado_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "actualizado_fecha": datetime.now(timezone.utc).strftime("%d/%m/%Y"),
            "estado_endpoints": {},
        },
        "territorios_detectados": [],
        "cotizaciones_usd": None,
        "indicadores_macro": {},
        "datos": {},
    }

    for key, url in ENDPOINTS.items():
        try:
            payload = fetch_json(url)
            records = extract_records(payload)
            output["datos"][key] = records
            output["meta"]["estado_endpoints"][key] = {
                "ok": True,
                "registros": len(records),
                "url": url,
            }
            print(f"[OK] {key}: {len(records)} registros")
        except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError, json.JSONDecodeError) as exc:
            output["datos"][key] = []
            output["meta"]["estado_endpoints"][key] = {
                "ok": False,
                "error": str(exc),
                "url": url,
            }
            print(f"[ERROR] {key}: {exc}")

    # Cotización de referencia USD desde Estadísticas Cambiarias
    try:
        cot_payload = fetch_json(ENDPOINT_COTIZACIONES)
        cot_records = extract_records(cot_payload)
        usd_items = [
            item
            for item in cot_records
            if isinstance(item, dict)
            and str(item.get("codigoMoneda", "")).upper() in {"USD", "US$"}
        ]
        output["cotizaciones_usd"] = usd_items or cot_records[:5]
        output["meta"]["estado_endpoints"]["cotizaciones"] = {
            "ok": True,
            "url": ENDPOINT_COTIZACIONES,
        }
        print("[OK] cotizaciones_usd descargadas")
    except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError, json.JSONDecodeError) as exc:
        output["meta"]["estado_endpoints"]["cotizaciones"] = {
            "ok": False,
            "error": str(exc),
            "url": ENDPOINT_COTIZACIONES,
        }
        print(f"[ERROR] cotizaciones: {exc}")

    output["indicadores_macro"] = fetch_macro_indicators(prev_macro)
    output["territorios_detectados"] = collect_territories(output["datos"])

    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(output, f, ensure_ascii=False, indent=2)

    print(f"Guardado en {out_path}")


if __name__ == "__main__":
    main()
