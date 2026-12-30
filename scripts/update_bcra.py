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


def main():
    os.makedirs("data", exist_ok=True)
    output = {
        "meta": {
            "fuente": "BCRA - API Régimen de Transparencia v1.0 y Estadísticas Cambiarias v1.0",
            "actualizado_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "actualizado_fecha": datetime.now(timezone.utc).strftime("%d/%m/%Y"),
            "estado_endpoints": {},
        },
        "territorios_detectados": [],
        "cotizaciones_usd": None,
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

    output["territorios_detectados"] = collect_territories(output["datos"])

    out_path = os.path.join("data", "bcra_data.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(output, f, ensure_ascii=False, indent=2)

    print(f"Guardado en {out_path}")


if __name__ == "__main__":
    main()
