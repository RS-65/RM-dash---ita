/**
 * data_dummy.js — Database 1.
 *
 * Genera deterministicamente 3 portafogli RM con i relativi clienti.
 * Stessa struttura di window.CIB_DATA usata dalla dashboard: tutte
 * le sezioni sono pienamente operabili.
 */
(function () {
  // ---------- PRNG deterministico (Mulberry32) ----------
  let _seed = 0xC0FFEE;
  function rand() {
    _seed |= 0; _seed = _seed + 0x6D2B79F5 | 0;
    let t = _seed;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  }
  function rint(min, max) { return Math.floor(rand() * (max - min + 1)) + min; }
  function pick(arr) { return arr[Math.floor(rand() * arr.length)]; }
  function chance(p) { return rand() < p; }
  function jitter(base, pct) { return base * (1 + (rand() * 2 - 1) * pct); }
  function round2(x) { return Math.round(x * 100) / 100; }
  function round0(x) { return Math.round(x); }

  // ---------- Dizionari per costruire i clienti finti ----------
  const RM_LIST = [
    "Marco Rossi",      // Portafoglio "Best in class" (alta penetrazione FX, RORAC alto)
    "Anna Bianchi",     // Portafoglio "Bilanciato" (mix, alcuni gap)
    "Luca Verdi",       // Portafoglio "In sviluppo" (dormienti, cross-border non sfruttato)
  ];

  // Profilo per RM: peso clienti attivi FX, scala ricavi, scala fatturato.
  const RM_PROFILE = {
    "Marco Rossi":  { n: 42, pAttivoFx: 0.78, ricMult: 1.45, fatMult: 1.20, roracBase: 32, label: "best-in-class"  },
    "Anna Bianchi": { n: 38, pAttivoFx: 0.55, ricMult: 1.00, fatMult: 1.00, roracBase: 22, label: "bilanciato"     },
    "Luca Verdi":   { n: 45, pAttivoFx: 0.30, ricMult: 0.55, fatMult: 0.90, roracBase: 14, label: "in sviluppo"    },
  };

  const CAPO_INDUSTRY = ["Giulia Fontana", "Pietro Sanna", "Sara Lombardi", "Davide Conti", "Elisa Marchetti"];
  const GRM_LIST     = ["Federico Greco", "Martina Rizzi", "Stefano Galli", "Chiara Moretti"];

  const INDUSTRIES = [
    "ENERGY", "RETAIL & LUXURY", "INDUSTRIAL & MANUFACTURING", "TECHNOLOGY",
    "PHARMA & HEALTHCARE", "CONSTRUCTION", "AUTOMOTIVE", "FOOD & BEVERAGE",
    "TRANSPORT & LOGISTICS", "CHEMICALS",
  ];

  const CLUSTERS_BUSINESS = ["Top Client", "Ambition", "Standard", "No Cluster"];
  const BU = ["Global Corporate", "Mid Corporate", "Strategic Clients"];
  const COUNTRIES = ["ITALY"];
  const UT_LIST = [
    "11001 - MILANO 1 CORPORATE CENTER", "11002 - MILANO 2 CORPORATE CENTER",
    "22001 - TORINO CORPORATE CENTER",   "33001 - ROMA 1 CORP CENTER",
    "44001 - BOLOGNA CORPORATE",          "55001 - VERONA CORPORATE",
    "66001 - NAPOLI CORPORATE",           "77001 - BARI CORPORATE",
  ];

  const FASCE = [
    { lab: "Micro <2M",     min: 0.3e6,  max: 2e6      },
    { lab: "Small 2-10M",   min: 2e6,    max: 10e6     },
    { lab: "Mid 10-50M",    min: 10e6,   max: 50e6     },
    { lab: "Mid+ 50-150M",  min: 50e6,   max: 150e6    },
    { lab: "Large >150M",   min: 150e6,  max: 800e6    },
  ];

  const NAME_PREFIX = ["Alpha", "Beta", "Gamma", "Delta", "Sigma", "Omega", "Nova", "Vega",
                       "Aurora", "Polaris", "Helios", "Atlas", "Orion", "Lyra", "Phoenix",
                       "Cygnus", "Mira", "Tessera", "Quanta", "Forma", "Sintesi", "Voltea",
                       "Ferro", "Pietra", "Onda", "Vela", "Acqua", "Sole", "Terra", "Bosco"];
  const NAME_SUFFIX = ["Industries", "Group", "Holding", "Trading", "Logistics", "Energy",
                       "Foods", "Pharma", "Tech", "Materials", "Mobility", "Solutions",
                       "Partners", "Capital", "Italia", "Engineering"];
  const LEGAL_FORM  = ["S.p.A.", "S.r.l.", "S.p.A.", "S.r.l.", "S.r.l.", "S.p.A."];

  function companyName() {
    return `${pick(NAME_PREFIX)} ${pick(NAME_SUFFIX)} ${pick(LEGAL_FORM)}`;
  }
  function clientId(i) {
    return `Client ${i}`;
  }

  // ---------- TRIGGER LEGEND (identica a quella reale, sono solo codici) ----------
  const TRIGGER_LEGEND = {
    "EXP-01": "Ha CrossBorder", "EXP-02": "CrossBorder >5M", "EXP-03": "CrossBorder >20M",
    "EXP-04": "Ha Trade Finance", "EXP-05": "Ha CC in Divisa", "EXP-06": "Bilancio Conferma FX",
    "EXP-07": "Multi-Divisa LC", "EXP-08": "Multi-Divisa CC", "EXP-09": "Multi-Segnale Potenziale",
    "OPE-01": "Zero Contratti FX", "OPE-02": "Solo SPOT", "OPE-03": "SPOT + FWD",
    "OPE-04": "FWD senza SPOT", "OPE-05": "Opera in FXS", "OPE-06": "Opera in DCS",
    "OPE-07": "Opera in Opzioni", "OPE-08": "SPOT Bassa (1-4)", "OPE-09": "SPOT Media (5-19)",
    "OPE-10": "SPOT Alta (>=20)", "OPE-11": "Contratti Totali >=20", "OPE-12": "Nozionale >5M",
    "OPE-13": "Nozionale >20M",
    "GAP-01": "Potenziale senza Operativita", "GAP-02": "Potenziale senza Coperture",
    "GAP-03": "Solo SPOT con Flussi", "GAP-04": "Coperto da Competitor",
    "GAP-05": "Coperto Multi-Banche", "GAP-06": "Sotto-Coperto",
    "GAP-07": "Non Coperto con CrossBorder", "GAP-08": "Mono-Valuta con Flussi Multi",
    "TRD-01": "Ricavi FX Persi", "TRD-02": "Ricavi FX Forte Calo", "TRD-03": "Ricavi FX in Calo",
    "TRD-04": "Ricavi FX in Forte Crescita", "TRD-05": "Ricavi FX Stabili",
    "TRD-06": "Cliente Nuovo FX", "TRD-07": "Inattivo con Potenziale",
    "TRD-08": "Delta FX PON < -5K", "TRD-09": "Delta VOA Negativo",
    "UPS-01": "SPOT -> FWD", "UPS-02": "FWD -> FXS", "UPS-03": "Verso Strutturati (fuori scope)",
    "UPS-04": "Ampliamento Divise", "UPS-05": "Bassa Intensita con Potenziale",
    "UPS-06": "Media Intensita senza Coperture",
    "CAN-01": "Full Voice", "CAN-02": "Prevalente Voice", "CAN-03": "Full Inbiz",
    "CAN-04": "Prevalente Inbiz", "CAN-05": "Piattaforma Terza", "CAN-06": "Nessuna Operativita",
    "CAN-07": "Misto con Voice", "CAN-08": "Bassa Digitalizzazione",
    "LIN-01": "Linea Disponibile", "LIN-02": "Linea Satura", "LIN-03": "Nessuna Linea",
    "LIN-04": "Linea Disponibile Non Usata", "LIN-05": "Classificazione Professionale",
    "LIN-06": "Classificazione Dettaglio",
    "GRP-01": "Gestione Accentrata", "GRP-02": "Gruppo con Coperture",
    "GRP-03": "Gruppo Multi-Membro (>3)", "GRP-04": "Nozionale Gruppo >10M",
    "GRP-05": "E' Capogruppo",
    "SGN-01": "Ha Suggerimenti", "SGN-02": "Suggerimenti Statistici",
    "SGN-03": "Suggerimenti Trigger", "SGN-04": "Suggerimenti Multipli (>=3)",
  };

  // ---------- Generatore di un cliente coerente ----------
  let _id = 1;
  function makeClient(rmName) {
    const prof = RM_PROFILE[rmName];
    const fascia = pick(FASCE);
    const fatturato = round0(jitter((fascia.min + fascia.max) / 2, 0.55) * prof.fatMult);
    const attivoFx = chance(prof.pAttivoFx);

    // Cross-border indicativo legato a dimensione (con rumore)
    const cbBase = fatturato * (0.05 + rand() * 0.45);
    const cross_border = chance(0.85) ? round0(cbBase * (0.5 + rand() * 2.5)) : 0;

    // Prodotti FX
    const ha_spot = attivoFx ? chance(0.85) : (chance(0.05) ? true : false);
    const ha_fwd  = attivoFx ? chance(0.55) : false;
    const ha_fxs  = attivoFx ? chance(0.20) : false;
    const ha_dcs  = attivoFx ? chance(0.15) : false;
    const num_prodotti_fx = [ha_spot, ha_fwd, ha_fxs, ha_dcs].filter(Boolean).length;

    // Ricavi FX e volumi
    let ricavi_fx = null, vol_fx = null, num_contratti_fx = null;
    let ctv_spot = null, ctv_fwd = null, ctv_fxs = null, ctv_dcs = null;
    let num_spot = null, num_fwd = null, num_fxs = null, num_dcs = null;
    if (attivoFx) {
      const yieldRicavi = (0.0008 + rand() * 0.0025) * prof.ricMult;
      ricavi_fx = round2(fatturato * yieldRicavi * (0.6 + num_prodotti_fx * 0.25));
      vol_fx = round0(fatturato * (0.3 + rand() * 1.2));
      num_contratti_fx = rint(2, 45);
      if (ha_spot) { ctv_spot = round0(vol_fx * (0.3 + rand() * 0.4)); num_spot = rint(1, 28); }
      if (ha_fwd)  { ctv_fwd  = round0(vol_fx * (0.2 + rand() * 0.4)); num_fwd  = rint(1, 15); }
      if (ha_fxs)  { ctv_fxs  = round0(vol_fx * (0.05 + rand() * 0.2)); num_fxs = rint(1, 6); }
      if (ha_dcs)  { ctv_dcs  = round0(vol_fx * (0.05 + rand() * 0.2)); num_dcs = rint(1, 6); }
    }

    // RORAC stimato
    let rorac_stimato = null;
    if (attivoFx && ricavi_fx > 0) {
      rorac_stimato = round2(prof.roracBase + (rand() * 30 - 10));
      if (rorac_stimato < 1) rorac_stimato = round2(1 + rand() * 10);
    }

    // Copertura crossborder
    const copertura_crossborder = attivoFx && cross_border > 0
      ? round2(Math.min(1, vol_fx / Math.max(cross_border, 1)))
      : 0.0;

    // Trigger attivi (coerenti)
    const trigger = [];
    if (cross_border > 0) trigger.push("EXP-01");
    if (cross_border > 5e6) trigger.push("EXP-02");
    if (cross_border > 20e6) trigger.push("EXP-03");
    if (!attivoFx) trigger.push("OPE-01");
    if (ha_spot && !ha_fwd) trigger.push("OPE-02");
    if (ha_spot && ha_fwd) trigger.push("OPE-03");
    if (ha_fwd && !ha_spot) trigger.push("OPE-04");
    if (ha_fxs) trigger.push("OPE-05");
    if (ha_dcs) trigger.push("OPE-06");
    if (num_spot != null && num_spot >= 20) trigger.push("OPE-10");
    else if (num_spot != null && num_spot >= 5) trigger.push("OPE-09");
    else if (num_spot != null) trigger.push("OPE-08");
    if (!attivoFx && cross_border > 0) trigger.push("GAP-01", "GAP-07");
    if (attivoFx && copertura_crossborder < 0.2 && cross_border > 0) trigger.push("GAP-06");
    if (attivoFx && ha_spot && !ha_fwd && cross_border > 1e6) trigger.push("GAP-03");
    if (chance(0.15)) trigger.push("GAP-04");
    if (attivoFx && ricavi_fx > 50000 && chance(0.5)) trigger.push("TRD-04");
    else if (attivoFx && chance(0.4)) trigger.push("TRD-05");
    else if (attivoFx && chance(0.2)) trigger.push("TRD-03");
    if (!attivoFx && cross_border > 5e6) trigger.push("TRD-07");
    if (chance(0.3)) trigger.push("TRD-09");
    if (ha_spot && !ha_fwd && cross_border > 2e6) trigger.push("UPS-01");
    if (ha_fwd && !ha_fxs && chance(0.3)) trigger.push("UPS-02");
    if (attivoFx && num_prodotti_fx <= 1) trigger.push("UPS-05");
    if (!attivoFx) trigger.push("CAN-06");
    else trigger.push(pick(["CAN-01", "CAN-03", "CAN-04", "CAN-07"]));
    trigger.push("LIN-05");
    if (chance(0.5)) trigger.push("LIN-01");
    else if (chance(0.4)) trigger.push("LIN-03");
    if (chance(0.35)) trigger.push("GRP-01");
    if (chance(0.30)) trigger.push("GRP-03");

    const trg_exp_n = trigger.filter(t => t.startsWith("EXP-")).length;
    const trg_gap_n = trigger.filter(t => t.startsWith("GAP-")).length;
    const trg_trd_n = trigger.filter(t => t.startsWith("TRD-")).length;
    const trg_ups_n = trigger.filter(t => t.startsWith("UPS-")).length;
    const trg_totali = trg_exp_n + trg_gap_n + trg_trd_n + trg_ups_n;

    // Potenziale derivato
    let potenziale = "Basso";
    if (cross_border > 20e6 && !attivoFx) potenziale = "Alto";
    else if (cross_border > 5e6 && (!attivoFx || num_prodotti_fx <= 1)) potenziale = "Alto";
    else if (trg_totali >= 6) potenziale = "Alto";
    else if (trg_totali >= 3) potenziale = "Medio";
    else if (attivoFx && num_prodotti_fx >= 3) potenziale = "Trascurabile";
    else if (chance(0.4)) potenziale = "Medio";

    const delta_fx_pon = attivoFx ? round2(ricavi_fx * (rand() * 0.2 - 0.1)) : 0.0;
    const delta_voa_pon = round2((rand() * 2 - 1) * fatturato * 0.05);

    // Valute e dettagli minori (compatibili con app.js)
    const valute = chance(0.6) ? "USD" : (chance(0.5) ? "USD,GBP" : "USD,GBP,CHF");
    const canali_cash = attivoFx ? pick(["Voice", "Inbiz", "Voice+Inbiz"]) : null;

    // Bilancio
    const patrimonio_netto = round0(fatturato * (0.05 + rand() * 0.4));
    const totale_attivo    = round0(fatturato * (0.8 + rand() * 1.5));
    const giornoB = String(rint(1, 28)).padStart(2, "0");
    const meseB   = String(rint(1, 12)).padStart(2, "0");
    const data_bilancio = `${giornoB}/${meseB}/2025`;

    return {
      id_cliente: clientId(_id++),
      ragione_sociale: companyName(),
      unita_territoriale: pick(UT_LIST),
      codice_gruppo: chance(0.3) ? `GR-${rint(10000, 99999)}` : null,
      industry: pick(INDUSTRIES),
      capo_industry: pick(CAPO_INDUSTRY),
      cluster: pick(CLUSTERS_BUSINESS),
      bu: pick(BU),
      grm: pick(GRM_LIST),
      country: pick(COUNTRIES),
      rm: rmName,
      cross_border,
      vol_fx, ricavi_fx, num_contratti_fx,
      ha_spot, ha_fwd, ha_fxs, ha_dcs,
      valute_cash: attivoFx ? valute : null,
      canali_cash,
      pct_volumi_canale: null,
      ctv_spot, ctv_fwd, ctv_fxs, ctv_dcs,
      num_spot, num_fwd, num_fxs, num_dcs,
      divise_spot: ha_spot ? valute : null,
      divise_fwd:  ha_fwd  ? valute : null,
      divise_fxs:  ha_fxs  ? valute : null,
      divise_dcs:  ha_dcs  ? valute : null,
      vol_opzioni: null, num_contratti_opzioni: null,
      valute_opzioni: null, prodotti_opzioni: null,
      forex_derivatives_competitor: chance(0.15) ? "YES" : "NO",
      forex_banche_competitor:      chance(0.20) ? "YES" : "NO",
      cc_valute: attivoFx && chance(0.4) ? valute : null,
      lc_importo: null, lc_divise: null,
      sugg_statistici: trg_totali >= 3 ? rint(2, 8) : null,
      sugg_trigger:   trg_totali >= 3 ? rint(0, 4) : null,
      sugg_totale:    trg_totali >= 3 ? rint(2, 10) : null,
      classificazione: chance(0.85) ? "Professionale" : "Dettaglio",
      fatturato,
      patrimonio_netto, totale_attivo, data_bilancio,
      accordato: null, utilizzato: null, margine_linea: null,
      delta_fx_pon, delta_voa_pon,
      copertura_crossborder,
      num_membri_gruppo: rint(1, 12),
      nozionale_fx_gruppo: chance(0.4) ? round0(vol_fx ? vol_fx * (1 + rand() * 4) : fatturato * 0.3) : 0,
      trg_exp_n, trg_gap_n, trg_trd_n, trg_ups_n, trg_totali,
      trigger_attivi: Array.from(new Set(trigger)),
      fascia_pon: fascia.lab,
      rorac_stimato,
      attivo_fx: attivoFx,
      num_prodotti_fx,
      potenziale,
    };
  }

  // ---------- Build dataset ----------
  const clients = [];
  for (const rmName of RM_LIST) {
    const n = RM_PROFILE[rmName].n;
    for (let i = 0; i < n; i++) clients.push(makeClient(rmName));
  }

  window.CIB_DATA = {
    meta: {
      source: "Database 1",
      sheet: "Database 1",
      n_clients: clients.length,
      n_rm: RM_LIST.length,
      fields_notes: {
        fatturato:    "Proxy 'PON cliente' (dimensione economica)",
        ricavi_fx:    "Totale revenues FX",
        vol_fx:       "Volume FX cash (CTV EUR)",
        rorac_stimato:"Ricavi FX / capitale assorbito stimato (%)",
        trigger_attivi:"Codici trigger commerciali attivi (vedi trigger_legend)",
      },
    },
    trigger_legend: TRIGGER_LEGEND,
    rm_list: RM_LIST.slice().sort(),
    clients,
  };

  try {
    console.info(
      "%cDashboard CIB · Database 1 caricato%c\n" +
      `RM: ${RM_LIST.join(", ")}\nClienti totali: ${clients.length}`,
      "background:#006D3F;color:#fff;padding:4px 8px;border-radius:4px;font-weight:bold",
      "color:#555"
    );
  } catch (e) { /* noop */ }
})();
