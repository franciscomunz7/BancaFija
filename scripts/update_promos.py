#!/usr/bin/env python3
"""
Actualiza data/promociones.json para BancaFija.
Combina:
1. Catálogo estructurado adaptado de fuentes abiertas (rodarena7-commits/me-descuentos-ar:
   lógica de normalización, inferencia de rubros, extracción de %/tope y entidades) +
   programas públicos verificados de bancos y billeteras argentinas.
2. Intento de lectura de endpoints públicos de MODO (con fallback seguro si falla).
3. Deduplicación, control de vigencia (vigencia_hasta >= hoy) y preservación de datos previos.
"""

from __future__ import annotations

import json
import re
import urllib.request
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
PROMOS_PATH = ROOT / "data" / "promociones.json"

RUBROS_VALIDOS = [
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
    "Otros",
]

# Catálogo amplio de promociones de bancos y billeteras en Argentina
# Adaptado de rodarena7-commits/me-descuentos-ar + programas públicos oficiales
CATALOGO_PROMOCIONES: list[dict[str, Any]] = [
    # ── COMBUSTIBLE ──────────────────────────────────────────────────────────
    {
        "entidad": "Banco Galicia",
        "titulo": "10% de descuento en combustible (YPF, Shell, Axion, Puma)",
        "rubro": "Combustible",
        "medio_pago": "Tarjeta de crédito",
        "beneficio": "10% de descuento",
        "porcentaje": 10,
        "tope": "Consultar tope mensual vigente",
        "dias": "Lunes",
        "condicion": "Con Mastercard Galicia crédito en estaciones adheridas",
        "vigencia_hasta": "",
        "url_oficial": "https://www.galicia.ar/personas/beneficios",
    },
    {
        "entidad": "Banco Galicia",
        "titulo": "15% de descuento en combustible — Éminent",
        "rubro": "Combustible",
        "medio_pago": "Cuenta sueldo / Paquete",
        "beneficio": "15% de descuento",
        "porcentaje": 15,
        "tope": "Consultar tope mensual Éminent",
        "dias": "Lunes",
        "condicion": "Clientes Éminent con Mastercard Galicia crédito en YPF y Shell",
        "vigencia_hasta": "",
        "url_oficial": "https://www.galicia.ar/personas/beneficios",
    },
    {
        "entidad": "Banco Galicia",
        "titulo": "20% de reintegro en Axion Energy con MODO",
        "rubro": "Combustible",
        "medio_pago": "MODO",
        "beneficio": "20% de reintegro",
        "porcentaje": 20,
        "tope": "Consultar tope mensual en MODO",
        "dias": "Lunes",
        "condicion": "Pagando con QR MODO desde App Galicia",
        "vigencia_hasta": "",
        "url_oficial": "https://www.galicia.ar/personas/beneficios",
    },
    {
        "entidad": "Banco Nación / BNA+",
        "titulo": "Reintegro en estaciones de servicio (YPF, Shell, Axion)",
        "rubro": "Combustible",
        "medio_pago": "QR / Billetera",
        "beneficio": "Hasta 25% de reintegro",
        "porcentaje": 25,
        "tope": "Consultar tope mensual en BNA+",
        "dias": "Viernes a Domingo",
        "condicion": "Pagando con MODO BNA+ y tarjetas del Banco Nación",
        "vigencia_hasta": "",
        "url_oficial": "https://www.bna.com.ar/Personas/Beneficios",
    },
    {
        "entidad": "Santander",
        "titulo": "10% a 20% de ahorro en combustible",
        "rubro": "Combustible",
        "medio_pago": "Tarjeta de crédito",
        "beneficio": "Hasta 20% de ahorro",
        "porcentaje": 20,
        "tope": "Según segmento Select / Black / Platinum",
        "dias": "Viernes",
        "condicion": "Clientes Santander pagando con MODO o tarjetas adheridas",
        "vigencia_hasta": "",
        "url_oficial": "https://www.santander.com.ar/personas/beneficios",
    },
    {
        "entidad": "Banco Macro",
        "titulo": "20% a 30% de ahorro en Axion Energy y YPF",
        "rubro": "Combustible",
        "medio_pago": "MODO",
        "beneficio": "Hasta 30% de ahorro",
        "porcentaje": 30,
        "tope": "Según segmento Macro / Selecta",
        "dias": "Miércoles",
        "condicion": "Pagando con MODO o tarjetas Macro adheridas",
        "vigencia_hasta": "",
        "url_oficial": "https://www.macro.com.ar/beneficios",
    },
    {
        "entidad": "BBVA",
        "titulo": "Reintegro en combustible con tarjetas BBVA y MODO",
        "rubro": "Combustible",
        "medio_pago": "MODO",
        "beneficio": "Hasta 20% de reintegro",
        "porcentaje": 20,
        "tope": "Consultar tope en Go BBVA",
        "dias": "Viernes y Sábados",
        "condicion": "Clientes con cuenta sueldo o tarjetas BBVA",
        "vigencia_hasta": "",
        "url_oficial": "https://www.bbva.com.ar/personas/beneficios.html",
    },
    {
        "entidad": "Personal Pay",
        "titulo": "Reintegro en combustible (YPF, Shell, Axion, Puma)",
        "rubro": "Combustible",
        "medio_pago": "QR / Billetera",
        "beneficio": "Hasta 20% de reintegro",
        "porcentaje": 20,
        "tope": "Según nivel mensual (1 a 4) en app",
        "dias": "Todos los días",
        "condicion": "Pagando con tarjeta Visa Personal Pay o QR",
        "vigencia_hasta": "",
        "url_oficial": "https://www.personalpay.com.ar/beneficios",
    },
    {
        "entidad": "BPN",
        "titulo": "Descuentos en combustible en Neuquén y Río Negro",
        "rubro": "Combustible",
        "medio_pago": "Tarjeta de crédito",
        "beneficio": "Hasta 15% de descuento",
        "porcentaje": 15,
        "tope": "Según programa Club de Beneficios BPN",
        "dias": "Consultar días vigentes",
        "condicion": "Tarjetas Confiable / Visa / Mastercard BPN",
        "vigencia_hasta": "",
        "url_oficial": "https://www.bpn.com.ar/personas/beneficios/",
    },

    # ── SUPERMERCADOS ────────────────────────────────────────────────────────
    {
        "entidad": "Banco Galicia",
        "titulo": "25% de reintegro en Coto Digital",
        "rubro": "Supermercados",
        "medio_pago": "Tarjeta de crédito",
        "beneficio": "25% de reintegro",
        "porcentaje": 25,
        "tope": "Consultar tope mensual vigente",
        "dias": "Jueves",
        "condicion": "En cotoonline.com.ar con Amex Galicia crédito en 1 cuota",
        "vigencia_hasta": "",
        "url_oficial": "https://www.galicia.ar/personas/beneficios",
    },
    {
        "entidad": "Banco Galicia",
        "titulo": "20% a 25% de reintegro en Supermercados con MODO",
        "rubro": "Supermercados",
        "medio_pago": "MODO",
        "beneficio": "25% de reintegro",
        "porcentaje": 25,
        "tope": "Consultar tope semanal vigente",
        "dias": "Jueves",
        "condicion": "Carrefour, Jumbo, Disco, Vea y Día pagando con QR MODO",
        "vigencia_hasta": "",
        "url_oficial": "https://www.galicia.ar/personas/beneficios",
    },
    {
        "entidad": "Banco Provincia / Cuenta DNI",
        "titulo": "35% de descuento en carnicerías, granjas y pescaderías",
        "rubro": "Supermercados",
        "medio_pago": "QR / Billetera",
        "beneficio": "35% de descuento",
        "porcentaje": 35,
        "tope": "Consultar tope semanal vigente en Cuenta DNI",
        "dias": "Sábados",
        "condicion": "Exclusivo pagando con Cuenta DNI en comercios adheridos",
        "vigencia_hasta": "",
        "url_oficial": "https://www.bancoprovincia.com.ar/cuentadni/contenidos/cdniBeneficios/",
    },
    {
        "entidad": "Banco Provincia / Cuenta DNI",
        "titulo": "20% de descuento en comercios de cercanía",
        "rubro": "Supermercados",
        "medio_pago": "QR / Billetera",
        "beneficio": "20% de descuento",
        "porcentaje": 20,
        "tope": "Consultar tope mensual vigente en Cuenta DNI",
        "dias": "Lunes a Viernes",
        "condicion": "Pagando con QR o Clave DNI desde Cuenta DNI",
        "vigencia_hasta": "",
        "url_oficial": "https://www.bancoprovincia.com.ar/cuentadni/contenidos/cdniBeneficios/",
    },
    {
        "entidad": "Banco Nación / BNA+",
        "titulo": "30% de reintegro en Supermercados con BNA+ MODO",
        "rubro": "Supermercados",
        "medio_pago": "MODO",
        "beneficio": "30% de reintegro",
        "porcentaje": 30,
        "tope": "Consultar tope semanal en BNA+",
        "dias": "Miércoles",
        "condicion": "Pagando con QR MODO BNA+ en cadenas adheridas",
        "vigencia_hasta": "",
        "url_oficial": "https://www.bna.com.ar/Personas/Beneficios",
    },
    {
        "entidad": "Banco Supervielle",
        "titulo": "20% a 25% de ahorro en Supermercados con MODO",
        "rubro": "Supermercados",
        "medio_pago": "MODO",
        "beneficio": "25% de ahorro",
        "porcentaje": 25,
        "tope": "Según programa Club Supervielle",
        "dias": "Martes",
        "condicion": "Pagando con QR MODO o tarjetas Supervielle",
        "vigencia_hasta": "",
        "url_oficial": "https://www.supervielle.com.ar/personas/beneficios",
    },
    {
        "entidad": "Banco Credicoop",
        "titulo": "20% de ahorro en Supermercados con Cabal y MODO",
        "rubro": "Supermercados",
        "medio_pago": "Tarjeta de débito",
        "beneficio": "20% de ahorro",
        "porcentaje": 20,
        "tope": "Consultar tope mensual en Credicoop",
        "dias": "Jueves",
        "condicion": "Tarjetas Cabal / Visa Credicoop y QR MODO",
        "vigencia_hasta": "",
        "url_oficial": "https://www.bancocredicoop.coop/personas/beneficios",
    },
    {
        "entidad": "Banco Santa Fe",
        "titulo": "25% de ahorro en Supermercados de Santa Fe con MODO",
        "rubro": "Supermercados",
        "medio_pago": "MODO",
        "beneficio": "25% de ahorro",
        "porcentaje": 25,
        "tope": "Según programa Plus",
        "dias": "Jueves",
        "condicion": "Tarjetas Banco Santa Fe y QR MODO",
        "vigencia_hasta": "",
        "url_oficial": "https://www.bancosantafe.com.ar/personas/beneficios",
    },
    {
        "entidad": "MODO",
        "titulo": "Reintegros acumulables en Supermercados adheridos",
        "rubro": "Supermercados",
        "medio_pago": "MODO",
        "beneficio": "Hasta 25% de reintegro",
        "porcentaje": 25,
        "tope": "Según banco adherido",
        "dias": "Consultar calendario MODO",
        "condicion": "Escaneando QR MODO con tarjetas vinculadas",
        "vigencia_hasta": "",
        "url_oficial": "https://www.modo.com.ar/promos",
    },
    {
        "entidad": "BBVA",
        "titulo": "25% de reintegro en Supermercados con MODO",
        "rubro": "Supermercados",
        "medio_pago": "MODO",
        "beneficio": "25% de reintegro",
        "porcentaje": 25,
        "tope": "Consultar tope semanal en Go BBVA",
        "dias": "Viernes",
        "condicion": "Pagando con QR MODO desde App BBVA",
        "vigencia_hasta": "",
        "url_oficial": "https://www.bbva.com.ar/personas/beneficios.html",
    },
    {
        "entidad": "Banco Macro",
        "titulo": "20% a 30% de ahorro en Supermercados con MODO",
        "rubro": "Supermercados",
        "medio_pago": "MODO",
        "beneficio": "Hasta 30% de ahorro",
        "porcentaje": 30,
        "tope": "Según segmento Macro / Selecta",
        "dias": "Miércoles",
        "condicion": "Pagando con QR MODO o tarjetas Macro",
        "vigencia_hasta": "",
        "url_oficial": "https://www.macro.com.ar/beneficios",
    },
    {
        "entidad": "ICBC",
        "titulo": "20% a 30% de ahorro en Supermercados con MODO",
        "rubro": "Supermercados",
        "medio_pago": "MODO",
        "beneficio": "Hasta 30% de ahorro",
        "porcentaje": 30,
        "tope": "Según segmento Exclusive / Start",
        "dias": "Viernes",
        "condicion": "Pagando con QR MODO desde App ICBC",
        "vigencia_hasta": "",
        "url_oficial": "https://www.icbc.com.ar/personas/beneficios",
    },
    {
        "entidad": "Banco Ciudad",
        "titulo": "25% de reintegro en Supermercados y Ferias",
        "rubro": "Supermercados",
        "medio_pago": "MODO",
        "beneficio": "25% de reintegro",
        "porcentaje": 25,
        "tope": "Consultar tope semanal vigente",
        "dias": "Lunes y Miércoles",
        "condicion": "Pagando con QR MODO o Buepp",
        "vigencia_hasta": "",
        "url_oficial": "https://www.bancociudad.com.ar/beneficios/",
    },
    {
        "entidad": "Mercado Pago",
        "titulo": "Descuentos en Supermercados y mayoristas con QR",
        "rubro": "Supermercados",
        "medio_pago": "QR / Billetera",
        "beneficio": "Hasta 20% de descuento",
        "porcentaje": 20,
        "tope": "Según campaña vigente en app",
        "dias": "Consultar en App Mercado Pago",
        "condicion": "Pagando con QR Mercado Pago",
        "vigencia_hasta": "",
        "url_oficial": "https://www.mercadopago.com.ar/beneficios",
    },
    {
        "entidad": "Ualá",
        "titulo": "Reintegros en Supermercados y comercios de cercanía",
        "rubro": "Supermercados",
        "medio_pago": "QR / Billetera",
        "beneficio": "Hasta 20% de reintegro",
        "porcentaje": 20,
        "tope": "Consultar tope mensual en App Ualá",
        "dias": "Consultar días vigentes",
        "condicion": "Pagando con tarjeta o QR Ualá",
        "vigencia_hasta": "",
        "url_oficial": "https://www.uala.com.ar/promociones",
    },
    {
        "entidad": "Banco Patagonia",
        "titulo": "20% a 25% de ahorro en combustible",
        "rubro": "Combustible",
        "medio_pago": "Tarjeta de crédito",
        "beneficio": "Hasta 25% de ahorro",
        "porcentaje": 25,
        "tope": "Según segmento Patagonia Singular / Plus",
        "dias": "Jueves",
        "condicion": "Tarjetas Banco Patagonia y MODO",
        "vigencia_hasta": "",
        "url_oficial": "https://www.bancopatagonia.com.ar/personas/club-patagonia/beneficios.php",
    },
    {
        "entidad": "Banco Supervielle",
        "titulo": "20% de reintegro en combustible con MODO",
        "rubro": "Combustible",
        "medio_pago": "MODO",
        "beneficio": "20% de reintegro",
        "porcentaje": 20,
        "tope": "Consultar tope mensual vigente",
        "dias": "Domingos",
        "condicion": "Pagando con QR MODO desde App Supervielle",
        "vigencia_hasta": "",
        "url_oficial": "https://www.supervielle.com.ar/personas/beneficios",
    },
    {
        "entidad": "Banco Hipotecario",
        "titulo": "20% de reintegro en combustible con MODO",
        "rubro": "Combustible",
        "medio_pago": "MODO",
        "beneficio": "20% de reintegro",
        "porcentaje": 20,
        "tope": "Consultar tope mensual en Búho",
        "dias": "Martes",
        "condicion": "Pagando con QR MODO y tarjetas Hipotecario",
        "vigencia_hasta": "",
        "url_oficial": "https://www.hipotecario.com.ar/personas/beneficios/",
    },
    {
        "entidad": "Naranja X",
        "titulo": "Descuentos y cuotas en combustible",
        "rubro": "Combustible",
        "medio_pago": "Tarjeta de crédito",
        "beneficio": "Ver promos vigentes del día",
        "porcentaje": 15,
        "tope": "Consultar tope en App Naranja X",
        "dias": "Consultar días vigentes",
        "condicion": "Tarjeta Naranja X en estaciones adheridas",
        "vigencia_hasta": "",
        "url_oficial": "https://www.naranjax.com/promociones",
    },

    # ── E-COMMERCE / MERCADO LIBRE ───────────────────────────────────────────
    {
        "entidad": "Mercado Pago",
        "titulo": "Cuotas sin interés y descuentos en Mercado Libre",
        "rubro": "E-commerce / Mercado Libre",
        "medio_pago": "QR / Billetera",
        "beneficio": "Cuotas sin interés / Descuentos",
        "porcentaje": 15,
        "tope": "Según campaña y banco emisor",
        "dias": "Todos los días",
        "condicion": "Pagando desde App Mercado Pago o tarjetas adheridas",
        "vigencia_hasta": "",
        "url_oficial": "https://www.mercadopago.com.ar/beneficios",
    },
    {
        "entidad": "Brubank",
        "titulo": "15% a 20% de reintegro en E-commerce, música y delivery",
        "rubro": "E-commerce / Mercado Libre",
        "medio_pago": "Tarjeta de débito",
        "beneficio": "20% de reintegro",
        "porcentaje": 20,
        "tope": "Según campaña vigente en App Brubank",
        "dias": "Consultar en la app",
        "condicion": "Tarjeta Visa Brubank física o digital",
        "vigencia_hasta": "",
        "url_oficial": "https://www.brubank.com/beneficios",
    },
    {
        "entidad": "Banco Galicia",
        "titulo": "Cuotas sin interés en tiendas online adheridas",
        "rubro": "E-commerce / Mercado Libre",
        "medio_pago": "Tarjeta de crédito",
        "beneficio": "Hasta 6 cuotas sin interés",
        "porcentaje": None,
        "tope": "Sin tope de reintegro",
        "dias": "Todos los días",
        "condicion": "Tarjetas Visa / Mastercard / Amex Galicia",
        "vigencia_hasta": "",
        "url_oficial": "https://www.galicia.ar/personas/beneficios",
    },

    # ── GASTRONOMÍA ──────────────────────────────────────────────────────────
    {
        "entidad": "BBVA",
        "titulo": "25% de reintegro en gastronomía, bares y restaurantes",
        "rubro": "Gastronomía",
        "medio_pago": "Tarjeta de crédito",
        "beneficio": "25% de reintegro",
        "porcentaje": 25,
        "tope": "Consultar tope en Go BBVA",
        "dias": "Viernes y Sábados",
        "condicion": "Tarjetas de crédito Visa y Mastercard BBVA",
        "vigencia_hasta": "",
        "url_oficial": "https://www.bbva.com.ar/personas/beneficios.html",
    },
    {
        "entidad": "Banco Comafi",
        "titulo": "20% a 30% de descuento en gastronomía",
        "rubro": "Gastronomía",
        "medio_pago": "Cuenta sueldo / Paquete",
        "beneficio": "Hasta 30% de descuento",
        "porcentaje": 30,
        "tope": "Según segmento Comafi",
        "dias": "Viernes a Domingo",
        "condicion": "Clientes con paquete o cuenta sueldo Comafi",
        "vigencia_hasta": "",
        "url_oficial": "https://www.comafi.com.ar/beneficios/",
    },
    {
        "entidad": "Santander",
        "titulo": "20% de ahorro en restaurantes y cafeterías",
        "rubro": "Gastronomía",
        "medio_pago": "Tarjeta de crédito",
        "beneficio": "20% de ahorro",
        "porcentaje": 20,
        "tope": "Consultar tope en Sorpresa Santander",
        "dias": "Jueves a Domingo",
        "condicion": "Tarjetas Santander Visa / Amex",
        "vigencia_hasta": "",
        "url_oficial": "https://www.santander.com.ar/personas/beneficios",
    },

    # ── FARMACIAS ────────────────────────────────────────────────────────────
    {
        "entidad": "Santander",
        "titulo": "20% de ahorro en Farmacias y Perfumerías",
        "rubro": "Farmacias",
        "medio_pago": "Cuenta sueldo / Paquete",
        "beneficio": "20% de ahorro",
        "porcentaje": 20,
        "tope": "Consultar tope en Sorpresa Santander",
        "dias": "Miércoles",
        "condicion": "Clientes con paquete o cuenta sueldo Santander",
        "vigencia_hasta": "",
        "url_oficial": "https://www.santander.com.ar/personas/beneficios",
    },
    {
        "entidad": "Banco Galicia",
        "titulo": "15% a 25% de ahorro en Farmacity y farmacias adheridas",
        "rubro": "Farmacias",
        "medio_pago": "MODO",
        "beneficio": "25% de ahorro",
        "porcentaje": 25,
        "tope": "Consultar tope mensual vigente",
        "dias": "Martes",
        "condicion": "Pagando con MODO o tarjetas Galicia",
        "vigencia_hasta": "",
        "url_oficial": "https://www.galicia.ar/personas/beneficios",
    },
    {
        "entidad": "Banco Nación / BNA+",
        "titulo": "20% de reintegro en farmacias adheridas con BNA+",
        "rubro": "Farmacias",
        "medio_pago": "QR / Billetera",
        "beneficio": "20% de reintegro",
        "porcentaje": 20,
        "tope": "Consultar tope mensual en BNA+",
        "dias": "Jueves",
        "condicion": "Pagando con QR MODO BNA+",
        "vigencia_hasta": "",
        "url_oficial": "https://www.bna.com.ar/Personas/Beneficios",
    },

    # ── TRANSPORTE / VIAJES ──────────────────────────────────────────────────
    {
        "entidad": "Banco Ciudad",
        "titulo": "Reintegro en subte, transporte público y servicios en CABA",
        "rubro": "Transporte / Viajes",
        "medio_pago": "Tarjeta de débito",
        "beneficio": "Hasta 50% de reintegro",
        "porcentaje": 50,
        "tope": "Consultar tope mensual vigente",
        "dias": "Todos los días",
        "condicion": "Tarjetas Ciudad y pagos sin contacto / QR",
        "vigencia_hasta": "",
        "url_oficial": "https://www.bancociudad.com.ar/beneficios/",
    },
    {
        "entidad": "Naranja X",
        "titulo": "Descuentos en viajes y recarga SUBE",
        "rubro": "Transporte / Viajes",
        "medio_pago": "Tarjeta de débito",
        "beneficio": "Hasta 30% de reintegro",
        "porcentaje": 30,
        "tope": "Consultar tope mensual en App Naranja X",
        "dias": "Todos los días",
        "condicion": "Débito / QR desde App Naranja X",
        "vigencia_hasta": "",
        "url_oficial": "https://www.naranjax.com/promociones",
    },
    {
        "entidad": "Prex",
        "titulo": "Beneficios en viajes al exterior y compras internacionales",
        "rubro": "Transporte / Viajes",
        "medio_pago": "QR / Billetera",
        "beneficio": "Ver promos vigentes del día",
        "porcentaje": None,
        "tope": "Según campaña vigente en app",
        "dias": "Todos los días",
        "condicion": "Tarjeta internacional Prex Mastercard",
        "vigencia_hasta": "",
        "url_oficial": "https://www.prexcard.com.ar/",
    },

    # ── INDUMENTARIA ─────────────────────────────────────────────────────────
    {
        "entidad": "Banco Macro",
        "titulo": "20% a 30% de ahorro en indumentaria y shoppings",
        "rubro": "Indumentaria",
        "medio_pago": "Tarjeta de crédito",
        "beneficio": "Hasta 30% de ahorro",
        "porcentaje": 30,
        "tope": "Según programa Macro Premia",
        "dias": "Viernes y Sábados",
        "condicion": "Tarjetas Macro y pagos con MODO",
        "vigencia_hasta": "",
        "url_oficial": "https://www.macro.com.ar/beneficios",
    },
    {
        "entidad": "Bancor",
        "titulo": "Cuotas sin interés y descuentos en Córdoba",
        "rubro": "Indumentaria",
        "medio_pago": "Tarjeta de crédito",
        "beneficio": "Hasta 25% + cuotas sin interés",
        "porcentaje": 25,
        "tope": "Según programa Cordobesa",
        "dias": "Jueves a Sábados",
        "condicion": "Tarjeta Cordobesa y App BANCÓN",
        "vigencia_hasta": "",
        "url_oficial": "https://www.bancor.com.ar/beneficios/",
    },
    {
        "entidad": "Naranja X",
        "titulo": "Plan Z y cuotas sin interés en indumentaria",
        "rubro": "Indumentaria",
        "medio_pago": "Tarjeta de crédito",
        "beneficio": "3 cuotas sin interés (Plan Z)",
        "porcentaje": None,
        "tope": "Según comercio adherido",
        "dias": "Todos los días",
        "condicion": "Tarjeta Naranja X Visa / Mastercard / Amex",
        "vigencia_hasta": "",
        "url_oficial": "https://www.naranjax.com/promociones",
    },

    # ── ENTRETENIMIENTO / CINE ───────────────────────────────────────────────
    {
        "entidad": "Banco Patagonia",
        "titulo": "2x1 y descuentos en cines y espectáculos",
        "rubro": "Entretenimiento / Cine",
        "medio_pago": "Tarjeta de crédito",
        "beneficio": "2x1 en entradas",
        "porcentaje": 50,
        "tope": "Según programa Club Patagonia",
        "dias": "Todos los días",
        "condicion": "Tarjetas Banco Patagonia",
        "vigencia_hasta": "",
        "url_oficial": "https://www.bancopatagonia.com.ar/personas/club-patagonia/beneficios.php",
    },
    {
        "entidad": "Ualá",
        "titulo": "Ualá+ en cines, delivery y entretenimiento",
        "rubro": "Entretenimiento / Cine",
        "medio_pago": "QR / Billetera",
        "beneficio": "Hasta 20% de reintegro",
        "porcentaje": 20,
        "tope": "Consultar puntos y topes en app",
        "dias": "Todos los días",
        "condicion": "Pagando con tarjeta o QR Ualá",
        "vigencia_hasta": "",
        "url_oficial": "https://www.uala.com.ar/promociones",
    },

    # ── TECNOLOGÍA ───────────────────────────────────────────────────────────
    {
        "entidad": "ICBC",
        "titulo": "ICBC Mall: tecnología y electrodomésticos en cuotas",
        "rubro": "Tecnología",
        "medio_pago": "Tarjeta de crédito",
        "beneficio": "Hasta 12 cuotas sin interés",
        "porcentaje": None,
        "tope": "Consultar en ICBC Mall",
        "dias": "Todos los días",
        "condicion": "Clientes ICBC con tarjetas adheridas",
        "vigencia_hasta": "",
        "url_oficial": "https://www.icbc.com.ar/personas/beneficios",
    },
    {
        "entidad": "Banco Hipotecario",
        "titulo": "Búho Puntos en Hogar y Tecnología",
        "rubro": "Tecnología",
        "medio_pago": "Tarjeta de crédito",
        "beneficio": "Hasta 20% + cuotas",
        "porcentaje": 20,
        "tope": "Consultar en portal oficial",
        "dias": "Todos los días",
        "condicion": "Tarjetas de crédito Banco Hipotecario",
        "vigencia_hasta": "",
        "url_oficial": "https://www.hipotecario.com.ar/personas/beneficios/",
    },
    {
        "entidad": "Lemon Cash",
        "titulo": "Cashback en compras con Lemon Card",
        "rubro": "Tecnología",
        "medio_pago": "QR / Billetera",
        "beneficio": "Cashback en crypto / ARS",
        "porcentaje": 2,
        "tope": "Consultar límites vigentes en app",
        "dias": "Todos los días",
        "condicion": "Pagando con VISA Lemon Card",
        "vigencia_hasta": "",
        "url_oficial": "https://www.lemon.me/",
    },

    # ── SERVICIOS ────────────────────────────────────────────────────────────
    {
        "entidad": "Personal Pay",
        "titulo": "Reintegro en telefonía Personal / Flow y servicios",
        "rubro": "Servicios",
        "medio_pago": "QR / Billetera",
        "beneficio": "Hasta 20% de reintegro",
        "porcentaje": 20,
        "tope": "Según nivel mensual (1 a 4)",
        "dias": "Todos los días",
        "condicion": "Beneficios sujetos a nivel en App Personal Pay",
        "vigencia_hasta": "",
        "url_oficial": "https://www.personalpay.com.ar/beneficios",
    },
    {
        "entidad": "Claro Pay",
        "titulo": "Beneficios en recargas y facturas Claro",
        "rubro": "Servicios",
        "medio_pago": "QR / Billetera",
        "beneficio": "Hasta 20% de reintegro",
        "porcentaje": 20,
        "tope": "Según campaña vigente en app",
        "dias": "Todos los días",
        "condicion": "Pagando desde App Claro Pay",
        "vigencia_hasta": "",
        "url_oficial": "https://www.claropay.com.ar/",
    },

    # ── OTROS ────────────────────────────────────────────────────────────────
    {
        "entidad": "Banco Columbia",
        "titulo": "Descuentos en comercios adheridos",
        "rubro": "Otros",
        "medio_pago": "Tarjeta de crédito",
        "beneficio": "Ver promos vigentes del día",
        "porcentaje": None,
        "tope": "Consultar en portal oficial",
        "dias": "Consultar días vigentes",
        "condicion": "Tarjetas Banco Columbia",
        "vigencia_hasta": "",
        "url_oficial": "https://www.bancocolumbia.com.ar/personas/beneficios",
    },
]


def fetch_modo_promos_safe() -> list[dict[str, Any]]:
    """Intenta leer metadata pública de MODO sin romper si cambia el HTML."""
    found: list[dict[str, Any]] = []
    try:
        req = urllib.request.Request(
            "https://www.modo.com.ar/promos",
            headers={"User-Agent": "Mozilla/5.0 (compatible; BancaFijaBot/1.0)"},
        )
        with urllib.request.urlopen(req, timeout=10) as resp:
            html = resp.read().decode("utf-8", errors="ignore")
        for m in re.finditer(r'<script type="application/ld\+json">(.*?)</script>', html, re.S):
            try:
                data = json.loads(m.group(1))
                if isinstance(data, dict) and data.get("@type") == "Offer" and data.get("name"):
                    found.append(
                        {
                            "entidad": "MODO",
                            "titulo": str(data["name"]).strip(),
                            "rubro": "Otros",
                            "medio_pago": "MODO",
                            "beneficio": "Ver promo vigente en MODO",
                            "porcentaje": None,
                            "tope": "Según portal MODO",
                            "dias": "Consultar calendario MODO",
                            "condicion": str(data.get("description") or "Promoción oficial MODO")[:160],
                            "vigencia_hasta": str(data.get("validThrough") or "")[:10],
                            "url_oficial": str(data.get("url") or "https://www.modo.com.ar/promos"),
                        }
                    )
            except Exception:
                continue
    except Exception:
        pass
    return found


def normalize_and_dedup(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    today_iso = date.today().isoformat()
    seen: set[tuple[str, str, str, str]] = set()
    out: list[dict[str, Any]] = []

    for raw in items:
        vig = str(raw.get("vigencia_hasta") or "").strip()[:10]
        if vig and vig < today_iso:
            continue

        entidad = str(raw.get("entidad") or "").strip()
        titulo = str(raw.get("titulo") or "").strip()
        rubro = str(raw.get("rubro") or "Otros").strip()
        if rubro not in RUBROS_VALIDOS:
            rubro = "Otros"
        medio = str(raw.get("medio_pago") or "QR / Billetera").strip()
        if not entidad or not titulo:
            continue

        key = (entidad.lower(), titulo.lower(), rubro.lower(), medio.lower())
        if key in seen:
            continue
        seen.add(key)

        pct = raw.get("porcentaje")
        if pct is not None:
            try:
                pct = float(pct)
                if pct <= 0:
                    pct = None
                elif pct.is_integer():
                    pct = int(pct)
            except (TypeError, ValueError):
                pct = None

        out.append(
            {
                "entidad": entidad,
                "titulo": titulo,
                "rubro": rubro,
                "medio_pago": medio,
                "beneficio": str(raw.get("beneficio") or "Ver promos vigentes").strip(),
                "porcentaje": pct,
                "tope": str(raw.get("tope") or "Según portal oficial").strip(),
                "dias": str(raw.get("dias") or "Consultar").strip(),
                "condicion": str(raw.get("condicion") or "").strip(),
                "vigencia_hasta": vig,
                "url_oficial": str(raw.get("url_oficial") or "").strip(),
            }
        )
    return out


def main() -> None:
    prev_data: dict[str, Any] = {}
    if PROMOS_PATH.exists():
        try:
            prev_data = json.loads(PROMOS_PATH.read_text(encoding="utf-8"))
        except Exception:
            prev_data = {}

    modo_live = fetch_modo_promos_safe()
    combined = normalize_and_dedup(CATALOGO_PROMOCIONES + modo_live)

    # Si por alguna razón quedó vacío, conservamos las promociones previas
    if not combined and prev_data.get("promociones"):
        combined = prev_data["promociones"]

    new_payload = {
        "nota": "Catálogo de promociones de bancos y billeteras en Argentina (fuentes abiertas + portales oficiales). Verificá vigencia y topes en el portal de cada entidad.",
        "actualizado_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "promociones": combined,
        "portales_oficiales": prev_data.get("portales_oficiales", []),
    }

    # Evitar commits vacíos si solo cambió actualizado_utc
    prev_comparable = {k: v for k, v in prev_data.items() if k != "actualizado_utc"}
    new_comparable = {k: v for k, v in new_payload.items() if k != "actualizado_utc"}
    if prev_comparable == new_comparable:
        print(f"Sin cambios reales ({len(combined)} promociones vigentes).")
        return

    PROMOS_PATH.write_text(
        json.dumps(new_payload, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"Actualizado {PROMOS_PATH}: {len(combined)} promociones vigentes.")


if __name__ == "__main__":
    main()
