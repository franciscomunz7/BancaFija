(() => {
  "use strict";

  const BF = (window.BancaFija = window.BancaFija || {});

  BF.CONFIG = {
    DATA_URL: "data/bcra_data.json",
    ENTIDADES_EXTRA_URL: "data/entidades_extra.json",
    ENTIDADES_INFO_URL: "data/entidades_info.json",
    DOLAR_API_URL: "https://dolarapi.com/v1/dolares",
    DOLAR_COTIZACIONES_URL: "https://dolarapi.com/v1/cotizaciones",
    DOLAR_CACHE_KEY: "bf_dolar_cache_v1",
    DOLAR_CACHE_TTL_MS: 3 * 60 * 1000,
    FRANKFURTER_RATES_URL: "https://api.frankfurter.dev/v2/rates?base=USD",
    FRANKFURTER_CURRENCIES_URL: "https://api.frankfurter.dev/v2/currencies",
    RIESGO_PAIS_URL: "https://api.argentinadatos.com/v1/finanzas/indices/riesgo-pais/ultimo",
    LIVE_REFRESH_MS: 60 * 1000,
    FX_CACHE_KEY: "bf_fx_frankfurter_v2",
    FX_CACHE_TTL_MS: 10 * 60 * 1000,
    FX_PRIORITY_CURRENCIES: ["ARS", "USD", "EUR", "BRL", "UYU", "CLP", "PYG", "GBP", "JPY", "CAD", "CHF", "MXN", "CNY"],
    CURRENCY_TO_ISO2: {
      ARS: "ar", USD: "us", EUR: "eu", BRL: "br", UYU: "uy", CLP: "cl", PYG: "py",
      GBP: "gb", JPY: "jp", CAD: "ca", CHF: "ch", MXN: "mx", CNY: "cn", AUD: "au",
      NZD: "nz", KRW: "kr", INR: "in", RUB: "ru", ZAR: "za", TRY: "tr", SEK: "se",
      NOK: "no", DKK: "dk", PLN: "pl", CZK: "cz", HUF: "hu", ILS: "il", THB: "th",
      SGD: "sg", HKD: "hk", TWD: "tw", PHP: "ph", IDR: "id", MYR: "my", VND: "vn",
      COP: "co", PEN: "pe", BOB: "bo", VES: "ve", CRC: "cr", DOP: "do", GTQ: "gt",
      HNL: "hn", NIO: "ni", PAB: "pa", AED: "ae", SAR: "sa", EGP: "eg", MAD: "ma",
      NGN: "ng", KES: "ke", ISK: "is", RON: "ro", BGN: "bg", RSD: "rs", UAH: "ua",
      XAF: "cm", XOF: "sn", XCD: "ag", XPF: "pf", ANG: "cw", AWG: "aw", BBD: "bb",
      BHD: "bh", BIF: "bi", BMD: "bm", BND: "bn", BSD: "bs", BWP: "bw", BYN: "by",
      BZD: "bz", CDF: "cd", CUP: "cu", CVE: "cv", DJF: "dj", DZD: "dz", ERN: "er",
      ETB: "et", FJD: "fj", GEL: "ge", GHS: "gh", GIP: "gi", GMD: "gm", GNF: "gn",
      GYD: "gy", HTG: "ht", IQD: "iq", IRR: "ir", JMD: "jm", JOD: "jo", KGS: "kg",
      KHR: "kh", KMF: "km", KWD: "kw", KYD: "ky", KZT: "kz", LAK: "la", LBP: "lb",
      LKR: "lk", LRD: "lr", LSL: "ls", LYD: "ly", MDL: "md", MGA: "mg", MKD: "mk",
      MMK: "mm", MNT: "mn", MOP: "mo", MRU: "mr", MUR: "mu", MVR: "mv", MWK: "mw",
      MZN: "mz", NAD: "na", NPR: "np", OMR: "om", PGK: "pg", PKR: "pk", QAR: "qa",
      RWF: "rw", SBD: "sb", SCR: "sc", SDG: "sd", SHP: "sh", SLE: "sl", SOS: "so",
      SRD: "sr", SSP: "ss", STN: "st", SYP: "sy", SZL: "sz", TJS: "tj", TMT: "tm",
      TND: "tn", TOP: "to", TTD: "tt", TZS: "tz", UGX: "ug", UZS: "uz", VUV: "vu",
      WST: "ws", YER: "ye", ZMW: "zm", ZWG: "zw"
    },
    VIEW_STORAGE_KEY: "bf_view_mode",
    THEME_STORAGE_KEY: "bf_theme",
    PAGE_SIZE: 12,
    MAX_COMPARE: 3,

    ACRONYM_TIPS: {
      TNA: "Tasa Nominal Anual. No incluye intereses compuestos ni gastos.",
      TEA: "Tasa Efectiva Anual. Refleja la ganancia o costo real al reinvertir mes a mes.",
      CFT: "Costo Financiero Total. Es lo que realmente pagás sumando tasa, comisiones y gastos.",
      UVA: "Unidad de Valor Adquisitivo. Su valor se actualiza según la inflación.",
      MEP: "Dólar Bolsa. Dólar legal que se compra y vende mediante bonos.",
      TASA_REAL: "Compara la tasa efectiva mensual actual contra el último dato de inflación publicado (no garantiza inflación futura)."
    },

    DOLAR_ORDER: [
      { casa: "oficial", label: "Oficial", sub: "Ref. Nación" },
      { casa: "blue", label: "Blue", sub: "Informal" },
      { casa: "bolsa", label: "MEP", sub: "Bolsa" },
      { casa: "contadoconliqui", label: "CCL", sub: "Contado c/ liqui" },
      { casa: "tarjeta", label: "Tarjeta", sub: "Gastos exterior" },
      { casa: "mayorista", label: "Mayorista", sub: "Comercio ext." },
      { casa: "cripto", label: "Cripto", sub: "Stablecoins" }
    ],

    SECCIONES: [
      { id: "plazos_fijos", label: "Plazos fijos" },
      { id: "cajas_ahorro", label: "Cajas de ahorro" },
      { id: "paquetes", label: "Paquetes" },
      { id: "tarjetas_credito", label: "Tarjetas" },
      { id: "prestamos_personales", label: "Prést. Personales" },
      { id: "prestamos_hipotecarios", label: "Hipotecarios / UVA" },
      { id: "prestamos_prendarios", label: "Prendarios" },
      { id: "promociones", label: "Promociones" }
    ],

    HIDDEN_KEYS_REGEX: /^(codigo|cod_|id$|id_|codigoentidad|codigoproducto|masinformacion$|nombrecorto$)/i,
    BUREAUCRATIC_KEYS_REGEX: /^(antiguedadLaboralMinimaMeses|edadMaximaSolicitada|relacionCuotaIngreso|relacionMontoTasacion|cargoMaximoCancelacionAnticipada)$/i,

    FIELD_LABELS: {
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
      procesoSimplificadoDebidaDiligencia: "Alta digital",
      extraccionCajeros: "Extracción cajeros (otra red/entidad)",
      territorioValidez: "Territorio",
      fechaInformacion: "Actualizado",
      __ca_tipo: "Tipo y moneda",
      __pf_est: "Ganancia est."
    },

    SECTION_PRIORITY_COLS: {
      cajas_ahorro: [
        "descripcionEntidad",
        "__ca_tipo",
        "procesoSimplificadoDebidaDiligencia"
      ],
      paquetes: [
        "descripcionEntidad",
        "nombreCompleto",
        "productosIntegrantes",
        "comisionMaximaMantenimiento",
        "segmento"
      ],
      plazos_fijos: [
        "descripcionEntidad",
        "nombreCompleto",
        "tasaEfectivaAnualMinima",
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
    },

    // Respaldo local opcional en assets/bancos/ (ej: galicia: "assets/bancos/galicia.svg")
    LOCAL_BANK_LOGOS: {
      nacion: "img/logos/nacion.svg",
      bnamas: "img/logos/nacion.svg",
      formosa: "img/logos/banco-formosa.svg",
      claropay: "img/logos/claropay.svg",
      columbia: "img/logos/columbia.svg",
      bse: "img/logos/bse.svg",
      bmr: "img/logos/bmr.svg",
      bind: "img/logos/bind.svg",
      finansur: "img/logos/finansur.svg",
      bibank: "img/logos/bibank.svg",
      masventas: "img/logos/masventas.svg",
      julio: "img/logos/julio.svg",
      cmf: "img/logos/cmf.svg",
      bst: "img/logos/bst.svg",
      sucredito: "img/logos/sucredito.svg",
      brou: "img/logos/brou.svg",
      cfa: "img/logos/cfa.svg",
      naldo: "img/logos/naldo.svg",
      personalpay: "img/logos/personalpay.svg"
    },

    // Mapa exhaustivo de entidades de Argentina (domain = favicon verificado, url = sitio oficial opcional)
    BANK_LOGO_DOMAINS: [
      { re: /industrial and commercial bank of china|\bicbc\b/i, key: "icbc", domain: "icbc.com", url: "https://www.icbc.com.ar" },
      { re: /banco de galicia|\bgalicia\b/i, key: "galicia", domain: "galicia.ar", url: "https://www.galicia.ar" },
      { re: /banco de la nacion|\bbanco\s*nacion\b|\bnacion argentina\b|\bbna\+?\b/i, key: "nacion", domain: "bna.com.ar", url: "https://www.bna.com.ar" },
      { re: /provincia de buenos aires|\bbapro\b|banco provincia/i, key: "provincia", domain: "bancoprovincia.com.ar", url: "https://www.bancoprovincia.com.ar" },
      { re: /ciudad de buenos aires|\bbanco ciudad\b/i, key: "ciudad", domain: "bancociudad.com.ar", url: "https://www.bancociudad.com.ar" },
      { re: /\bsantander\b/i, key: "santander", domain: "santander.com.ar", url: "https://www.santander.com.ar" },
      { re: /\bbbva\b/i, key: "bbva", domain: "bbva.com.ar", url: "https://www.bbva.com.ar" },
      { re: /banco macro|\bmacro\b/i, key: "macro", domain: "macro.com.ar", url: "https://www.macro.com.ar" },
      { re: /\bhsbc\b/i, key: "hsbc", domain: "hsbc.com", url: "https://www.hsbc.com.ar" },
      { re: /banco patagonia|\bpatagonia\b/i, key: "patagonia", domain: "www.bancopatagonia.com.ar", url: "https://www.bancopatagonia.com.ar" },
      { re: /\bsupervielle\b/i, key: "supervielle", domain: "www.supervielle.com.ar", url: "https://www.supervielle.com.ar" },
      { re: /\bcredicoop\b/i, key: "credicoop", domain: "credicoop.coop", url: "https://www.bancocredicoop.coop" },
      { re: /banco hipotecario|\bhipotecario\b/i, key: "hipotecario", domain: "hipotecario.com.ar", url: "https://www.hipotecario.com.ar" },
      { re: /banco comafi|\bcomafi\b/i, key: "comafi", domain: "www.comafi.com.ar", url: "https://www.comafi.com.ar" },
      { re: /banco columbia|\bcolumbia\b/i, key: "columbia", domain: "bancocolumbia.com.ar", url: "https://www.bancocolumbia.com.ar" },
      { re: /banco piano|\bpiano\b/i, key: "piano", domain: "www.bancopiano.com.ar", url: "https://www.bancopiano.com.ar" },
      { re: /banco roela|\broela\b/i, key: "roela", domain: "bancoroela.com.ar", url: "https://www.bancoroela.com.ar" },
      { re: /banco voii|\bvoii\b/i, key: "voii", domain: "voii.com.ar", url: "https://www.voii.com.ar" },
      { re: /provincia de cordoba|\bbancor\b/i, key: "bancor", domain: "bancor.com.ar", url: "https://www.bancor.com.ar" },
      { re: /santa fe/i, key: "santa-fe", domain: "www.bancosantafe.com.ar", url: "https://www.bancosantafe.com.ar" },
      { re: /entre rios/i, key: "entre-rios", domain: "www.bancoentrerios.com.ar", url: "https://www.bancoentrerios.com.ar" },
      { re: /san juan/i, key: "san-juan", domain: "www.bancosanjuan.com", url: "https://www.bancosanjuan.com" },
      { re: /santa cruz/i, key: "santa-cruz", domain: "www.bancosantacruz.com", url: "https://www.bancosantacruz.com" },
      { re: /tierra del fuego/i, key: "btf", domain: "btf.com.ar", url: "https://www.btf.com.ar" },
      { re: /banco de corrientes/i, key: "corrientes", domain: "bancodecorrientes.com.ar", url: "https://www.bancodecorrientes.com.ar" },
      { re: /banco del chaco|nuevo banco del chaco/i, key: "chaco", domain: "nbch.com.ar", url: "https://www.nbch.com.ar" },
      { re: /banco del chubut/i, key: "chubut", domain: "www.bancochubut.com.ar", url: "https://www.bancochubut.com.ar" },
      { re: /banco de formosa/i, key: "formosa", domain: "bancoformosa.com.ar", url: "https://www.bancoformosa.com.ar" },
      { re: /banco de la pampa/i, key: "la-pampa", domain: "bancodelapampa.com.ar", url: "https://www.bancodelapampa.com.ar" },
      { re: /provincia del neuquen|\bbpn\b/i, key: "bpn", domain: "bpn.com.ar", url: "https://www.bpn.com.ar" },
      { re: /banco rioja/i, key: "rioja", domain: "bancorioja.com.ar", url: "https://www.bancorioja.com.ar" },
      { re: /caja popular de ahorros.*tucuman/i, key: "tucuman", domain: "cajapopular.gov.ar", url: "https://www.cajapopular.gov.ar" },
      { re: /santiago del estero|\bbse\b/i, key: "bse", domain: "bse.com.ar", url: "https://www.bse.com.ar" },
      { re: /municipal de rosario|\bbmr\b/i, key: "bmr", domain: "bmros.com.ar", url: "https://www.bmros.com.ar" },
      { re: /\bbrubank\b/i, key: "brubank", domain: "brubank.com", url: "https://www.brubank.com" },
      { re: /\buala\b/i, key: "uala", domain: "uala.com.ar", url: "https://www.uala.com.ar" },
      { re: /naranja digital|tarjeta naranja|naranja x/i, key: "naranjax", domain: "naranjax.com", url: "https://www.naranjax.com" },
      { re: /\breba\b|rebabank/i, key: "reba", domain: "www.reba.com.ar", url: "https://www.reba.com.ar" },
      { re: /mercado\s?pago|mercadolibre/i, key: "mercadopago", domain: "mercadopago.com.ar", url: "https://www.mercadopago.com.ar" },
      { re: /banco industrial|\bbind\b/i, key: "bind", domain: "bind.com.ar", url: "https://www.bind.com.ar" },
      { re: /banco mariva|\bmariva\b/i, key: "mariva", domain: "mariva.com.ar", url: "https://www.mariva.com.ar" },
      { re: /banco meridian|\bmeridian\b/i, key: "meridian", domain: "bancomeridian.com.ar", url: "https://www.bancomeridian.com.ar" },
      { re: /\bfinansur\b/i, key: "finansur", domain: "bancofinansur.com.ar", url: "https://www.bancofinansur.com.ar" },
      { re: /banco bica|\bbica\b/i, key: "bica", domain: "bancobica.com.ar", url: "https://www.bancobica.com.ar" },
      { re: /banco coinag|\bcoinag\b/i, key: "coinag", domain: "bancocoinag.com", url: "https://www.bancocoinag.com" },
      { re: /banco dino|\bdino\b/i, key: "dino", domain: "bancodino.com.ar", url: "https://www.bancodino.com.ar" },
      { re: /\bbibank\b/i, key: "bibank", domain: "bibank.com.ar", url: "https://www.bibank.com.ar" },
      { re: /banco del sol/i, key: "del-sol", domain: "bancodelsol.com", url: "https://www.bancodelsol.com" },
      { re: /banco masventas/i, key: "masventas", domain: "bancomasventas.com.ar", url: "https://www.bancomasventas.com.ar" },
      { re: /banco julio/i, key: "julio", domain: "bancojulio.com.ar", url: "https://www.bancojulio.com.ar" },
      { re: /banco saenz/i, key: "saenz", domain: "bancosaenz.com.ar", url: "https://www.bancosaenz.com.ar" },
      { re: /banco de comercio/i, key: "comercio", domain: "bancodecomercio.com.ar", url: "https://www.bancodecomercio.com.ar" },
      { re: /banco cmf/i, key: "cmf", domain: "bancocmf.com.ar", url: "https://www.bancocmf.com.ar" },
      { re: /\bbacs\b/i, key: "bacs", domain: "bacs.com.ar", url: "https://www.bacs.com.ar" },
      { re: /servicios y transacciones|\bbst\b/i, key: "bst", domain: "bst.com.ar", url: "https://www.bst.com.ar" },
      { re: /sucredito/i, key: "sucredito", domain: "sucredito.com.ar", url: "https://www.sucredito.com.ar" },
      { re: /banco de la republica oriental del uruguay|\bbrou\b/i, key: "brou", domain: "brou.com.uy", url: "https://www.brou.com.uy" },
      { re: /bank of china/i, key: "boc", domain: "www.bankofchina.com", url: "https://www.bankofchina.com/ar/" },
      { re: /jpmorgan/i, key: "jpmorgan", domain: "jpmorgan.com", url: "https://www.jpmorgan.com" },
      { re: /carrefour/i, key: "carrefour", domain: "carrefour.com.ar", url: "https://www.tarjetacarrefour.com.ar" },
      { re: /american express/i, key: "amex", domain: "americanexpress.com", url: "https://www.americanexpress.com/es-ar/" },
      { re: /citibank/i, key: "citi", domain: "citibank.com", url: "https://www.citibank.com" },
      { re: /compania financiera argentina|efectivo si/i, key: "cfa", domain: "efectivosi.com.ar", url: "https://www.efectivosi.com.ar" },
      { re: /montemar/i, key: "montemar", domain: "montemar.com.ar", url: "https://www.montemar.com.ar" },
      { re: /toyota compania financiera/i, key: "toyota", domain: "toyotacfa.com.ar", url: "https://www.toyotacfa.com.ar" },
      { re: /mercedes-benz/i, key: "mercedes", domain: "mercedes-benz.com.ar", url: "https://www.mercedes-benz.com.ar" },
      { re: /volkswagen financial/i, key: "vw", domain: "vwfs.com.ar", url: "https://www.vwfs.com.ar" },
      { re: /rombo compania/i, key: "rombo", domain: "renault.com.ar", url: "https://www.renault.com.ar" },
      { re: /fca compania/i, key: "fca", domain: "fiat.com.ar", url: "https://www.fiat.com.ar" },
      { re: /psa finance/i, key: "psa", domain: "peugeot.com.ar", url: "https://www.peugeot.com.ar" },
      { re: /gpat compania/i, key: "gpat", domain: "www.gpat.com.ar", url: "https://www.gpat.com.ar" },
      { re: /john deere/i, key: "johndeere", domain: "deere.com.ar", url: "https://www.deere.com.ar" },
      { re: /scania credit/i, key: "scania", domain: "scania.com", url: "https://www.scania.com/ar/es/home.html" },
      { re: /cencosud/i, key: "cencosud", domain: "tarjetacencosud.com.ar", url: "https://www.tarjetacencosud.com.ar" },
      { re: /fravega/i, key: "fravega", domain: "fravega.com", url: "https://www.fravega.com" },
      { re: /cetrogar/i, key: "cetrogar", domain: "cetrogar.com.ar", url: "https://www.cetrogar.com.ar" },
      { re: /coppel/i, key: "coppel", domain: "coppel.com.ar", url: "https://www.coppel.com.ar" },
      { re: /coto centro/i, key: "coto", domain: "coto.com.ar", url: "https://www.coto.com.ar" },
      { re: /\bypf\b/i, key: "ypf", domain: "ypf.com", url: "https://www.ypf.com" },
      { re: /ameport/i, key: "ameport", domain: "ameport.org.ar", url: "https://www.ameport.org.ar" },
      { re: /san cristobal/i, key: "sancristobal", domain: "sancristobal.com.ar", url: "https://www.sancristobal.com.ar" },
      { re: /moni online/i, key: "moni", domain: "moni.com.ar", url: "https://www.moni.com.ar" },
      { re: /credicuotas/i, key: "credicuotas", domain: "credicuotas.com.ar", url: "https://www.credicuotas.com.ar" },
      { re: /naldo lombardi/i, key: "naldo", domain: "naldo.com.ar", url: "https://www.naldo.com.ar" },
      { re: /megatone/i, key: "megatone", domain: "megatone.net", url: "https://www.megatone.net" },
      { re: /personal\s?pay/i, key: "personalpay", domain: "personalpay.com.ar", url: "https://www.personalpay.com.ar" },
      { re: /\bprex\b/i, key: "prex", domain: "prexcard.com.ar", url: "https://www.prexcard.com.ar" },
      { re: /\bmodo\b/i, key: "modo", domain: "modo.com.ar", url: "https://www.modo.com.ar" },
      { re: /\bbelo\b/i, key: "belo", domain: "belo.app", url: "https://www.belo.app" },
      { re: /lemon\s?cash|\blemon\b/i, key: "lemon", domain: "lemon.me", url: "https://www.lemon.me" },
      { re: /astropay/i, key: "astropay", domain: "astropay.com", url: "https://www.astropay.com" },
      { re: /cuenta\s?dni/i, key: "cuentadni", domain: "bancoprovincia.com.ar", url: "https://www.bancoprovincia.com.ar/cuentadni" },
      { re: /bna\+/i, key: "bnamas", domain: "bna.com.ar", url: "https://www.bna.com.ar/Personas/bnamas" },
      { re: /claro\s?pay/i, key: "claropay", domain: "claropay.com.ar", url: "https://www.claropay.com.ar" }
    ]
  };

  const JAMMED_PRODUCT_TOKENS = [
    ["PLAZOFIJO", "Plazo Fijo "],
    ["AJUSTABLEPOR", "Ajustable por "],
    ["PRECANCELABLE", "Precancelable "],
    ["INSTRANSFERIBLE", "Intransferible "],
    ["INTRANSFERIBLE", "Intransferible "],
    ["TRANSFERIBLE", "Transferible "],
    ["INTRANSF", "Intransferible "],
    ["TRADICIONAL", "Tradicional "],
    ["ELECTRONICO", "Electrónico "],
    ["PRESTAMOPERSONAL", "Préstamo Personal "],
    ["PRESTAMOSHIPOTECARIOS", "Préstamos Hipotecarios "],
    ["PRESTAMOHIPOTECARIO", "Préstamo Hipotecario "],
    ["PRESTAMOPRENDARIO", "Préstamo Prendario "],
    ["PRESTAMOS", "Préstamos "],
    ["PRESTAMO", "Préstamo "],
    ["HIPOTECARIOS", "Hipotecarios "],
    ["HIPOTECARIO", "Hipotecario "],
    ["PRENDARIOS", "Prendarios "],
    ["PRENDARIO", "Prendario "],
    ["CAJADEAHORRO", "Caja de Ahorro "],
    ["TARJETADECREDITO", "Tarjeta de Crédito "],
    ["TARJETA", "Tarjeta "],
    ["MASTERCARD", "Mastercard "],
    ["INTERNACIONAL", "Internacional "],
    ["REQUIRENTE", "Requirente "],
    ["PERSONAHUMANA", "Persona Humana "],
    ["PHUMANA", "Persona Humana "],
    ["PJURIDICAS", "Personas Jurídicas "],
    ["PHY", "PH y "],
    ["EFECTIVO", "Efectivo "],
    ["DOLARES", "Dólares "],
    ["DOLAR", "Dólar "],
    ["PESOS", "Pesos "],
    ["MAXIMO", "Máximo "],
    ["MINIMO", "Mínimo "],
    ["EMINENT", "Eminent "],
    ["PLATINUM", "Platinum "],
    ["SIGNATURE", "Signature "],
    ["BLACK", "Black "],
    ["GOLD", "Gold "],
    ["CLASSICO", "Clásico "],
    ["CLASICO", "Clásico "],
    ["DIGITAL", "Digital "],
    ["SPECIAL", "Special "],
    ["ESPECIAL", "Especial "],
    ["COMERCIO", "Comercio "],
    ["ACREDCTAVTO", "Acred. Cta. Vto. "],
    ["HASTA", "hasta "],
    ["WEB", "Web "],
    ["UVA", "UVA "],
    ["BMV", "BMV "]
  ];

  const ACRONYMS_UPPER = new Set([
    "UVA", "UVAS", "PYME", "CABA", "USD", "U$S", "BNA", "BBVA", "ICBC", "HSBC",
    "PF", "BMV", "TNA", "TEA", "CFT", "PH", "PJ", "RI", "CA", "CC", "II", "III",
    "IV", "KM", "BPN", "BCRA", "ANSES", "AFIP", "VIP", "QR"
  ]);

  const LOWER_WORDS = new Set([
    "de", "del", "la", "las", "el", "los", "en", "por", "para", "con", "sin",
    "y", "o", "a", "al", "e", "u"
  ]);

  const WORD_FIXES = {
    prestamo: "Préstamo",
    prestamos: "Préstamos",
    credito: "Crédito",
    creditos: "Créditos",
    adquisicion: "Adquisición",
    construccion: "Construcción",
    refaccion: "Refacción",
    acreditacion: "Acreditación",
    amortizacion: "Amortización",
    garantia: "Garantía",
    unica: "única",
    dolares: "Dólares",
    dolar: "Dólar",
    maximo: "Máximo",
    minimo: "Mínimo",
    electronico: "Electrónico",
    clasico: "Clásico",
    linea: "Línea",
    pension: "Pensión",
    jubilacion: "Jubilación",
    jubilados: "Jubilados",
    termino: "Término",
    nomina: "Nómina",
    vehiculo: "Vehículo",
    automotor: "Automotor",
    automotores: "Automotores",
    campana: "Campaña",
    inscripcion: "Inscripción",
    relacion: "Relación",
    comision: "Comisión",
    renovacion: "Renovación",
    administracion: "Administración",
    financiacion: "Financiación",
    vivinda: "Vivienda",
    cambatientes: "Combatientes",
    identite: "Identité",
    jerarquicos: "Jerárquicos",
    basico: "Básico",
    economico: "Económico",
    publico: "Público",
    deposito: "Depósito",
    intranferibles: "Intransferibles",
    instransferible: "Intransferible",
    "0km": "0 km"
  };

  const failedLogoUrls = new Set();

  function escapeHtml(value) {
    return String(value ?? "")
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

  function cleanDisplayText(raw) {
    if (raw === null || raw === undefined) return "";
    return String(raw)
      .replace(/\s+/g, " ")
      .replace(/\s+([.,;:!?])/g, "$1")
      .replace(/([.,;:])([^\s\d])/g, "$1 $2")
      .replace(/\s{2,}/g, " ")
      .trim();
  }

  function formatProductName(raw) {
    if (raw === null || raw === undefined) return "";
    let s = cleanDisplayText(raw);
    if (!s) return "";

    s = s.replace(/^0+D\s*/i, "").replace(/^D\d{2}\s+/i, "");

    if (/[A-ZÁÉÍÓÚÑ]{11,}/.test(s)) {
      let upper = s.toUpperCase();
      for (const [token, replacement] of JAMMED_PRODUCT_TOKENS) {
        if (upper.includes(token)) {
          upper = upper.split(token).join(` ${replacement}`);
        }
      }
      upper = upper.replace(/([A-ZÁÉÍÓÚÑ])(\d{2,})/g, "$1 $2");
      s = upper;
    }

    s = cleanDisplayText(s);

    return s
      .split(" ")
      .filter(Boolean)
      .map((word, idx) => {
        const clean = word.replace(/[.,;:]+$/g, "");
        const trail = word.slice(clean.length);
        const upper = clean.toUpperCase();
        const lower = clean.toLowerCase();

        if (ACRONYMS_UPPER.has(upper)) return upper + trail;
        if (Object.prototype.hasOwnProperty.call(WORD_FIXES, lower)) {
          const fixed = WORD_FIXES[lower];
          return (idx === 0 ? fixed.charAt(0).toUpperCase() + fixed.slice(1) : fixed) + trail;
        }
        if (idx > 0 && LOWER_WORDS.has(lower)) return lower + trail;
        if (/^\d/.test(clean) || /^c\/|^s\//i.test(clean)) return lower + trail;
        return lower.charAt(0).toUpperCase() + lower.slice(1) + trail;
      })
      .join(" ");
  }

  function fmtKey(k, pfDias = 30) {
    if (k === "__pf_est") return `Ganancia (${pfDias}d)`;
    if (Object.prototype.hasOwnProperty.call(BF.CONFIG.FIELD_LABELS, k)) {
      return BF.CONFIG.FIELD_LABELS[k];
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

  function fmtDate(value) {
    const m = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return escapeHtml(value);
    return `${m[3]}/${m[2]}/${m[1]}`;
  }

  function formatCanalLabel(v) {
    const raw = cleanDisplayText(v);
    if (!raw) return "—";
    const norm = normalizeText(raw).toLowerCase();
    if (/^ventanilla\s+(de|en)\s+sucursal$/.test(norm)) return "Ventanilla";
    if (/^todos\s+los\s+canales$/.test(norm)) return "Todos";
    if (/^linea\s+telefonica$/.test(norm)) return "Telefonía";
    if (/^home\s*banking$/.test(norm)) return "Home banking";
    if (/^electronico$/.test(norm)) return "Electrónico";
    return raw;
  }

  function fmtVal(v, key) {
    if (v === null || v === undefined || v === "") return "—";
    if (key === "nombreCompleto") return escapeHtml(formatProductName(v));
    if (key === "canalConstitucion") return escapeHtml(formatCanalLabel(v));
    if (key === "territorioValidez" && /^\d+$/.test(String(v).trim())) return "—";

    if (key === "procesoSimplificadoDebidaDiligencia") {
      const s = String(v).trim().toUpperCase();
      if (s === "SI") return "Sí";
      if (s === "NO") return "No";
    }

    if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v)) {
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

    if (typeof v === "object") return escapeHtml(JSON.stringify(v));
    return escapeHtml(cleanDisplayText(v));
  }

  function teaToTna(teaPct) {
    if (!Number.isFinite(teaPct) || teaPct <= 0) return null;
    return (Math.pow(1 + teaPct / 100, 1 / 12) - 1) * 12 * 100;
  }

  function calcPlazoFijoYield(monto, dias, teaPct) {
    if (!Number.isFinite(monto) || monto <= 0) return null;
    if (!Number.isFinite(dias) || dias <= 0) return null;
    if (!Number.isFinite(teaPct) || teaPct <= 0) return null;
    const total = monto * Math.pow(1 + teaPct / 100, dias / 365);
    return { ganancia: total - monto, total };
  }

  function getEntityTitle(row) {
    if (!row || typeof row !== "object") return "Entidad";
    const keys = Object.keys(row);
    const pref = keys.find(
      (k) =>
        /descripcionentidad|entidad|banco|nombreentidad/i.test(k) &&
        !BF.CONFIG.HIDDEN_KEYS_REGEX.test(k)
    );
    if (pref && row[pref]) return String(row[pref]);
    const fallback = keys.find(
      (k) => !BF.CONFIG.HIDDEN_KEYS_REGEX.test(k) && typeof row[k] === "string" && row[k].trim()
    );
    return fallback ? String(row[fallback]) : "Entidad";
  }

  function getProductTitle(row) {
    if (row?.nombreCompleto && String(row.nombreCompleto).trim()) {
      return formatProductName(row.nombreCompleto);
    }
    if (row?.segmento && String(row.segmento).trim()) {
      return String(row.segmento).trim();
    }
    return "";
  }

  function isBankEntity(name) {
    const n = normalizeText(name).toLowerCase();
    if (/\b(mutual|cooperativa|coop\.|asociacion)\b/i.test(n) && !/\bcredicoop\b/i.test(n)) {
      return false;
    }
    return /\b(banco|bank|brubank|bibank|credicoop|nacion|provincia|ciudad|galicia|santander|bbva|macro|patagonia|supervielle|hipotecario|comafi|icbc|hsbc)\b/i.test(
      n
    );
  }

  function isGeneralBankEntity(name) {
    if (!isBankEntity(name)) return false;
    const n = normalizeText(name).toLowerCase();
    return !/\b(mutual|mututal|docentes|asociacion|cooperativa|cooperativo)\b/i.test(n);
  }

  function getInitials(name) {
    return (
      normalizeText(name)
        .replace(
          /\b(banco|de|la|el|los|las|del|y|sa|sau|sociedad|anonima|cooperativo|limitado|limitada|ltda|argentina|asociacion|mutual)\b/gi,
          " "
        )
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0] || "")
        .join("")
        .toUpperCase() || "BF"
    );
  }

  function getBankEntry(bankName) {
    const normalized = normalizeText(bankName).toLowerCase();
    for (const entry of BF.CONFIG.BANK_LOGO_DOMAINS) {
      if (entry.re.test(normalized)) return entry;
    }
    return null;
  }

  function getBankLogoUrl(bankName) {
    const entry = getBankEntry(bankName);
    if (!entry) return null;
    if (Object.prototype.hasOwnProperty.call(BF.CONFIG.LOCAL_BANK_LOGOS, entry.key)) {
      return BF.CONFIG.LOCAL_BANK_LOGOS[entry.key];
    }
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(entry.domain)}&sz=64`;
  }

  function getBankWebsiteUrl(bankName) {
    const entry = getBankEntry(bankName);
    if (!entry) return null;
    return entry.url || `https://${entry.domain}`;
  }

  function renderBankAvatarHtml(bankName, size = "sm") {
    const sizeCls =
      size === "lg" ? "bank-avatar--lg" : size === "md" ? "bank-avatar--md" : "bank-avatar--sm";
    return `<span class="bank-avatar ${sizeCls}" data-bank-logo="${escapeHtml(bankName)}" aria-hidden="true">
      <span class="bank-avatar-initials">${escapeHtml(getInitials(bankName))}</span>
    </span>`;
  }

  function hydrateBankAvatars(rootEl) {
    if (!rootEl) return;
    rootEl.querySelectorAll("[data-bank-logo]").forEach((avatarEl) => {
      const bankName = avatarEl.getAttribute("data-bank-logo") || "";
      const url = getBankLogoUrl(bankName);
      if (!url || failedLogoUrls.has(url)) return;

      let img = avatarEl.querySelector(".bank-avatar-img");
      if (!img) {
        img = document.createElement("img");
        img.className = "bank-avatar-img";
        img.alt = `Logo de ${bankName}`;
        img.loading = "lazy";
        img.decoding = "async";
        img.addEventListener(
          "load",
          () => {
            if (img.naturalWidth > 0 && avatarEl.isConnected) {
              avatarEl.classList.add("has-logo");
            }
          },
          { once: true }
        );
        img.addEventListener(
          "error",
          () => {
            failedLogoUrls.add(url);
            avatarEl.classList.remove("has-logo");
            img.remove();
          },
          { once: true }
        );
        avatarEl.appendChild(img);
      }
      if (img.getAttribute("src") !== url) {
        img.setAttribute("src", url);
      }
    });
  }

  function getVisibleKeys(obj, includeBureaucratic = false) {
    return Object.keys(obj).filter((k) => {
      if (BF.CONFIG.HIDDEN_KEYS_REGEX.test(k)) return false;
      if (!includeBureaucratic && BF.CONFIG.BUREAUCRATIC_KEYS_REGEX.test(k)) return false;
      return true;
    });
  }

  function getCols(lista, sectionId) {
    if (!lista || !lista.length) return [];
    const available = new Set(getVisibleKeys(lista[0], false));
    if (sectionId === "plazos_fijos") available.add("__pf_est");
    if (sectionId === "cajas_ahorro") available.add("__ca_tipo");
    if (sectionId === "paquetes") available.delete("territorioValidez");

    const preferred = BF.CONFIG.SECTION_PRIORITY_COLS[sectionId] || [];
    const chosen = preferred.filter((k) => available.has(k));
    if (chosen.length) return chosen;

    const priority = (k) => {
      if (/^descripcionentidad$/i.test(k)) return 1;
      if (/nombrecompleto|producto|tarjeta|segmento/i.test(k)) return 2;
      if (/tasa|tna|tea|cft|costofinanciero|__pf_est/i.test(k)) return 3;
      if (/comision|costo|mantenimiento|renovacion|cuota|monto/i.test(k)) return 4;
      if (/territorio|provincia/i.test(k)) return 5;
      return 6;
    };

    return [...available]
      .sort((a, b) => priority(a) - priority(b))
      .slice(0, 6);
  }

  function getEntitySlug(bankName) {
    const entry = getBankEntry(bankName);
    if (entry && entry.key) return entry.key;
    return (
      normalizeText(bankName)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "entidad"
    );
  }

  function getCurrencyFlagHtml(code, size = "md") {
    const c = String(code || "").toUpperCase();
    const map = BF.CONFIG.CURRENCY_TO_ISO2 || {};
    const iso2 = map[c] || c.slice(0, 2).toLowerCase();
    const w = size === "sm" ? 18 : 20;
    const h = size === "sm" ? 14 : 15;
    return `<img class="bf-flag" src="https://flagcdn.com/24x18/${escapeHtml(iso2)}.png" width="${w}" height="${h}" alt="${escapeHtml(c)}" data-flag-code="${escapeHtml(c)}" loading="lazy" />`;
  }

  BF.utils = {
    escapeHtml,
    normalizeText,
    cleanDisplayText,
    formatProductName,
    fmtKey,
    fmtArs,
    fmtDolarPrice,
    fmtDolarTimestamp,
    parseNum,
    isNumericKey,
    isPercentKey,
    isCurrencyKey,
    fmtDate,
    fmtVal,
    formatCanalLabel,
    teaToTna,
    calcPlazoFijoYield,
    getEntityTitle,
    getEntitySlug,
    getProductTitle,
    isBankEntity,
    isGeneralBankEntity,
    getInitials,
    getBankEntry,
    getBankLogoUrl,
    getBankWebsiteUrl,
    renderBankAvatarHtml,
    hydrateBankAvatars,
    getCurrencyFlagHtml,
    getVisibleKeys,
    getCols
  };
})();
