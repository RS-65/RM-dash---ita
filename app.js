/* =====================================================================
   CIB Cockpit · Dashboard Gestori Corporate FX
   ---------------------------------------------------------------------
   Logica applicativa front-end. Pensata come single-file ben strutturato
   con sezioni chiaramente separate (fmt, core, tab1, tab2, tab3, init).

   Tutte le funzioni "di backend" (calcolo metriche, classificazioni,
   anomaly detection, peer benchmarking) sono raccolte sotto core.* per
   esplicito mandato del documento di specifiche.
   ===================================================================== */

(function () {
  "use strict";

  // ===================================================================
  // Costanti tema chart (palette Intesa)
  // ===================================================================
  const PALETTE = {
    primary: "#006D3F",
    primaryDark: "#00432A",
    primaryLight: "#3F955E",
    accent: "#C4A572",
    gold: "#A88955",
    info: "#2563EB",
    danger: "#DC2626",
    warning: "#F59E0B",
    success: "#16A34A",
    ink: "#1A2030",
    inkLight: "#6B7385",
    grid: "#E5E8ED",
    bg: "#FFFFFF",
  };

  const CHART_BASE = {
    textStyle: { fontFamily: "Inter, system-ui, sans-serif", color: PALETTE.ink },
    color: [
      PALETTE.primary, PALETTE.accent, PALETTE.info, PALETTE.warning,
      PALETTE.danger, PALETTE.primaryLight, PALETTE.gold, "#7C3AED",
      "#0EA5E9", "#22D3EE",
    ],
  };

  // Helper top-level (accessibile a tutti i moduli interni)
  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // ===================================================================
  // fmt · Formatting helpers
  // ===================================================================
  const fmt = {
    nf0: new Intl.NumberFormat("it-IT", { maximumFractionDigits: 0 }),
    nf1: new Intl.NumberFormat("it-IT", { maximumFractionDigits: 1 }),
    nf2: new Intl.NumberFormat("it-IT", { maximumFractionDigits: 2 }),

    eur(v, decimals = 0) {
      if (v === null || v === undefined || isNaN(v)) return "—";
      return new Intl.NumberFormat("it-IT", {
        style: "currency", currency: "EUR",
        maximumFractionDigits: decimals, minimumFractionDigits: decimals,
      }).format(v);
    },
    eurC(v) {
      // Compact "1,2M €" / "350K €"
      if (v === null || v === undefined || isNaN(v)) return "—";
      const a = Math.abs(v); const s = v < 0 ? "-" : "";
      if (a >= 1e9) return `${s}${fmt.nf1.format(a / 1e9)}B €`;
      if (a >= 1e6) return `${s}${fmt.nf1.format(a / 1e6)}M €`;
      if (a >= 1e3) return `${s}${fmt.nf0.format(a / 1e3)}K €`;
      return `${s}${fmt.nf0.format(a)} €`;
    },
    pct(v, decimals = 1) {
      if (v === null || v === undefined || isNaN(v)) return "—";
      return `${fmt.nf1.format(v)}%`.replace(",0%", "%");
    },
    num(v, decimals = 0) {
      if (v === null || v === undefined || isNaN(v)) return "—";
      const f = decimals === 0 ? fmt.nf0 : (decimals === 1 ? fmt.nf1 : fmt.nf2);
      return f.format(v);
    },
    date(d) {
      if (!d) return "—";
      const dt = d instanceof Date ? d : new Date(d);
      if (isNaN(dt)) return "—";
      return dt.toLocaleDateString("it-IT");
    },
    initials(name) {
      if (!name) return "—";
      return name.split(/\s+/).slice(0, 2).map(s => s[0] || "").join("").toUpperCase();
    },
  };

  // ===================================================================
  // core · Backend functions
  // ===================================================================
  const core = {
    /** Restituisce array clienti già pronto (window.CIB_DATA.clients). */
    loadClientData() {
      if (!window.CIB_DATA || !Array.isArray(window.CIB_DATA.clients)) {
        return { clients: [], rms: [], industries: [], clusters: [], triggerLegend: {} };
      }
      return {
        clients: window.CIB_DATA.clients,
        rms: window.CIB_DATA.rm_list || [],
        industries: window.CIB_DATA.industries || [],
        clusters: window.CIB_DATA.clusters || [],
        triggerLegend: window.CIB_DATA.trigger_legend || {},
      };
    },

    /** Filtra clienti per nome gestore (case-insensitive, match esatto). */
    analyzePortfolioByManager(rmName) {
      const { clients } = core.loadClientData();
      const lc = (rmName || "").trim().toLowerCase();
      return clients.filter(c => (c.rm || "").toLowerCase() === lc);
    },

    /**
     * Calcola tutte le KPI principali del portafoglio di un gestore.
     * Tutte le metriche sono "naïve safe": valori NaN/null escludono il record.
     */
    calculatePortfolioKPIs(clients) {
      const n = clients.length;
      const pon = clients.map(c => c.fatturato || 0);
      const ricFX = clients.map(c => c.ricavi_fx || 0);
      const volFX = clients.map(c => c.vol_fx || 0);
      const cb = clients.map(c => c.cross_border || 0);
      const cov = clients.map(c => c.copertura_crossborder).filter(v => v != null);
      const margine = clients.map(c => c.margine_linea || 0);

      const sum = a => a.reduce((s, v) => s + (v || 0), 0);
      const mean = a => (a.length ? sum(a) / a.length : 0);
      const median = a => {
        const s = a.slice().sort((x, y) => x - y);
        if (!s.length) return 0;
        const m = Math.floor(s.length / 2);
        return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
      };

      const ponSorted = pon.slice().sort((a, b) => b - a);
      const ponTotal = sum(pon);
      const top5pon = sum(ponSorted.slice(0, 5));
      const top10pon = sum(ponSorted.slice(0, 10));

      // Concentrazione su Ricavi FX (= valore portafoglio, mondo CIB FX)
      const ricSorted = ricFX.slice().sort((a, b) => b - a);
      const ricTotal = sum(ricFX);
      const top5rev = sum(ricSorted.slice(0, 5));
      const top10rev = sum(ricSorted.slice(0, 10));

      const attiviFX = clients.filter(c => c.attivo_fx).length;
      const sottoFX = n - attiviFX;
      const ricavoMedioAttivi = attiviFX ? sum(ricFX) / attiviFX : 0;

      // RORAC medio (solo clienti con rorac calcolato)
      const roracs = clients.map(c => c.rorac_stimato).filter(v => v != null);
      const roracMedio = mean(roracs);
      const roracBasso = roracs.filter(v => v < 10).length; // soglia 10%

      const potAlto = clients.filter(c => c.potenziale === "Alto").length;
      const potMedio = clients.filter(c => c.potenziale === "Medio").length;

      // Delta YoY ricavi FX
      const deltaFX = sum(clients.map(c => c.delta_fx_pon || 0));
      const ricPrec = sum(ricFX) - deltaFX;
      const deltaPct = ricPrec > 0 ? (deltaFX / ricPrec) * 100 : 0;

      return {
        n, ponTotal,
        ponMedio: n ? ponTotal / n : 0,
        ponMediano: median(pon),
        ponSorted,
        top5pct: ponTotal > 0 ? (top5pon / ponTotal) * 100 : 0,
        top10pct: ponTotal > 0 ? (top10pon / ponTotal) * 100 : 0,
        top5pctRev: ricTotal > 0 ? (top5rev / ricTotal) * 100 : 0,
        top10pctRev: ricTotal > 0 ? (top10rev / ricTotal) * 100 : 0,
        attiviFX, sottoFX,
        attiviFXPct: n ? (attiviFX / n) * 100 : 0,
        ricavoTotFX: sum(ricFX),
        ricavoMedioAttivi,
        roracMedio, roracBasso,
        potAlto, potMedio,
        cbTotal: sum(cb),
        cbAttivi: clients.filter(c => (c.cross_border || 0) > 0).length,
        covMedia: cov.length ? mean(cov) : 0,
        margineLibero: sum(margine),
        triggerTot: sum(clients.map(c => c.trg_totali || 0)),
        deltaFX, deltaPct,
        volFXTotal: sum(volFX),
      };
    },

    /** Top N clienti per metrica numerica. */
    topByMetric(clients, metric, n = 10) {
      return clients
        .filter(c => (c[metric] || 0) > 0)
        .sort((a, b) => (b[metric] || 0) - (a[metric] || 0))
        .slice(0, n);
    },

    /** Distribuzione conteggio per chiave generica. */
    distByKey(clients, key, topN = 8) {
      const map = new Map();
      clients.forEach(c => {
        const v = c[key] || "Altro";
        map.set(v, (map.get(v) || 0) + 1);
      });
      const arr = Array.from(map.entries()).map(([name, value]) => ({ name, value }));
      arr.sort((a, b) => b.value - a.value);
      if (arr.length <= topN) return arr;
      const head = arr.slice(0, topN);
      const tail = arr.slice(topN).reduce((s, x) => s + x.value, 0);
      head.push({ name: "Altro", value: tail });
      return head;
    },

    /** Curva di concentrazione cumulata (Pareto).
     *  Di default opera sui Ricavi FX = valore portafoglio CIB FX (la metrica
     *  che il RM vuole far crescere). Passando field="fatturato" si calcola
     *  invece la concentrazione dimensionale (PON cliente). */
    paretoCurve(clients, field = "ricavi_fx") {
      const sorted = clients
        .map(c => ({ id: c.id_cliente || "?", val: c[field] || 0 }))
        .sort((a, b) => b.val - a.val)
        .filter(c => c.val > 0);
      const tot = sorted.reduce((s, x) => s + x.val, 0);
      let acc = 0;
      return sorted.map((c, i) => {
        acc += c.val;
        return {
          x: i + 1,
          id: c.id,
          val: c.val,
          // mantengo anche 'pon' per backward-compat (alcune callsite leggono p.pon)
          pon: c.val,
          cum: tot > 0 ? (acc / tot) * 100 : 0,
        };
      });
    },

    /** Heatmap potenziale × penetrazione FX. */
    heatmapPotPen(clients) {
      const PEN = ["0 prod", "1 prod", "2 prod", "3+ prod"];
      const POT = ["Trascurabile", "Basso", "Medio", "Alto"];
      const map = {};
      PEN.forEach(p => { POT.forEach(o => { map[`${p}|${o}`] = 0; }); });
      clients.forEach(c => {
        const np = c.num_prodotti_fx || 0;
        const pen = np >= 3 ? "3+ prod" : np === 0 ? "0 prod" : `${np} prod`;
        const pot = c.potenziale || "Trascurabile";
        map[`${pen}|${pot}`] = (map[`${pen}|${pot}`] || 0) + 1;
      });
      const data = [];
      PEN.forEach((p, i) => POT.forEach((o, j) => {
        data.push([j, i, map[`${p}|${o}`] || 0]);
      }));
      return { x: POT, y: PEN, data };
    },

    /* =================================================================
       Cash flow analysis ("backend")
       ================================================================= */

    /**
     * Riconosce il "tipo" semantico di una controparte/descrizione.
     * Heuristics su keyword italiane e logistica/finanziario.
     */
    classifyCounterparty(name, desc) {
      const s = `${name} ${desc}`.toLowerCase();
      if (/factor|factorit|anticipo fatt/.test(s)) return "Factoring";
      if (/pool|cash pooling|netting|capogruppo|tesoreria/.test(s)) return "Cash Pooling / Tesoreria";
      if (/f24|agenzia entrate|iva|erario|tribut|imposte/.test(s)) return "Tributi / F24";
      if (/leasing|canone leasing/.test(s)) return "Leasing";
      if (/comm.*banc|commissioni|spese cc/.test(s)) return "Commissioni Bancarie";
      if (/terminal|porto|portuali|dogan/.test(s)) return "Terminal Portuali";
      if (/dhl|maersk|trasport|spediz|cargo|logistic|freight/.test(s)) return "Trasporti / Logistica";
      if (/enel|gas|energia|tim|wind|tlc|servizi/.test(s)) return "Servizi / Utilities";
      if (/stipend|paga|salari|dipenden/.test(s)) return "Personale";
      if (/wire|swift|estero|cross|fattura export|invoice|zahlung|rechnung|cross-border/.test(s)) return "Estero / Cross-Border";
      if (/spot|fwd|forward|cambio|fx|currency/.test(s)) return "FX / Cambio";
      if (/cliente|incasso|bonifico fattura|saldo fatt/.test(s)) return "Clienti Commerciali";
      return "Altro";
    },

    /**
     * analyzeBankStatement → riceve `rows` normalizzate ({date, counterparty, description, amount})
     * e restituisce un grosso oggetto con tutte le KPI e tutte le sezioni A/B/C/D/E.
     */
    analyzeBankStatement(rows) {
      // sort & filter
      const r = rows
        .filter(x => x && x.date && !isNaN(x.amount))
        .map(x => ({
          date: new Date(x.date),
          cp: (x.counterparty || "—").trim(),
          desc: (x.description || "").trim(),
          amount: +x.amount,
          category: core.classifyCounterparty(x.counterparty || "", x.description || ""),
          isInflow: +x.amount > 0,
        }))
        .filter(x => !isNaN(x.date))
        .sort((a, b) => a.date - b.date);
      if (!r.length) return null;

      const startDate = r[0].date;
      const endDate = r[r.length - 1].date;
      const days = Math.max(1, Math.round((endDate - startDate) / 86_400_000) + 1);

      const inflows = r.filter(x => x.isInflow);
      const outflows = r.filter(x => !x.isInflow);
      const totIn = inflows.reduce((s, x) => s + x.amount, 0);
      const totOut = outflows.reduce((s, x) => s + x.amount, 0);

      const avgTicketIn = inflows.length ? totIn / inflows.length : 0;
      const avgTicketOut = outflows.length ? Math.abs(totOut) / outflows.length : 0;

      // Saldo giornaliero (cumulato)
      // Ipotesi: saldo iniziale = differenza tra primo saldo reale (se passato) e prima movimentazione.
      // Qui partiamo da 0 cumulato e calcoliamo la curva relativa al saldo iniziale stimato (300K).
      const initialBalance = r[0].saldo != null
        ? r[0].saldo - r[0].amount
        : 320_000;
      // Daily series
      const daily = {};
      r.forEach(x => {
        const k = x.date.toISOString().slice(0, 10);
        daily[k] = daily[k] || { date: k, in: 0, out: 0, n: 0 };
        daily[k].n += 1;
        if (x.isInflow) daily[k].in += x.amount; else daily[k].out += x.amount;
      });
      // Riempi gap giorni e crea cumulato
      const seriesDaily = [];
      let balance = initialBalance;
      for (let d = new Date(startDate); d <= endDate; d = new Date(d.getTime() + 86_400_000)) {
        const k = d.toISOString().slice(0, 10);
        const row = daily[k] || { date: k, in: 0, out: 0, n: 0 };
        balance += row.in + row.out;
        seriesDaily.push({ date: k, balance: Math.round(balance), in: row.in, out: row.out, n: row.n });
      }

      const balances = seriesDaily.map(x => x.balance);
      const meanB = balances.reduce((s, v) => s + v, 0) / balances.length;
      const varB = balances.reduce((s, v) => s + (v - meanB) ** 2, 0) / balances.length;
      const stdB = Math.sqrt(varB);
      const cv = meanB ? (stdB / Math.abs(meanB)) * 100 : 0;
      const ggNeg = seriesDaily.filter(x => x.balance < 0).length;
      const peakThreshold = meanB + 1.5 * stdB;
      const peakDays = seriesDaily.filter(x => x.balance > peakThreshold).length;

      // Aggregati mensili
      const byMonth = new Map();
      r.forEach(x => {
        const k = `${x.date.getFullYear()}-${String(x.date.getMonth() + 1).padStart(2, "0")}`;
        const m = byMonth.get(k) || { month: k, in: 0, out: 0 };
        if (x.isInflow) m.in += x.amount; else m.out += x.amount;
        byMonth.set(k, m);
      });
      const monthly = Array.from(byMonth.values()).sort((a, b) => a.month.localeCompare(b.month));

      // Aggregati per controparte
      const byCp = new Map();
      r.forEach(x => {
        const cur = byCp.get(x.cp) || { cp: x.cp, in: 0, out: 0, n: 0, dates: [], descs: new Set(), category: x.category, amts: [] };
        if (x.isInflow) cur.in += x.amount; else cur.out += x.amount;
        cur.n += 1;
        cur.dates.push(x.date);
        cur.descs.add(x.desc);
        cur.amts.push(x.amount);
        byCp.set(x.cp, cur);
      });
      const cps = Array.from(byCp.values()).map(c => {
        c.dates.sort((a, b) => a - b);
        const intervals = c.dates.slice(1).map((d, i) => (d - c.dates[i]) / 86_400_000);
        const meanInt = intervals.length ? intervals.reduce((s, v) => s + v, 0) / intervals.length : null;
        let freq = "—";
        if (c.n >= 12 && meanInt != null && meanInt <= 9) freq = "Settimanale";
        else if (c.n >= 8 && meanInt != null && meanInt <= 18) freq = "Quindicinale";
        else if (c.n >= 4 && meanInt != null && meanInt <= 40) freq = "Mensile";
        else if (c.n >= 2 && meanInt != null && meanInt <= 95) freq = "Bimestrale/trim.";
        else if (c.n >= 1) freq = "Occasionale";
        c.freq = freq;
        c.tot = c.in + c.out;
        c.absTot = Math.abs(c.tot);
        c.minA = Math.min(...c.amts.map(Math.abs));
        c.maxA = Math.max(...c.amts.map(Math.abs));
        c.recurring = c.n >= 4 && (freq === "Settimanale" || freq === "Quindicinale" || freq === "Mensile");
        return c;
      });

      const topInCp = cps
        .filter(c => c.in > 0)
        .sort((a, b) => b.in - a.in);
      const topOutCp = cps
        .filter(c => c.out < 0)
        .sort((a, b) => a.out - b.out);

      // Concentrazione top5 (su volume totale movimentato)
      const totMovAbs = r.reduce((s, x) => s + Math.abs(x.amount), 0);
      const top5Cp = cps.slice().sort((a, b) => (Math.abs(b.in) + Math.abs(b.out)) - (Math.abs(a.in) + Math.abs(a.out)));
      const top5Tot = top5Cp.slice(0, 5).reduce((s, x) => s + Math.abs(x.in) + Math.abs(x.out), 0);
      const concTop5 = totMovAbs > 0 ? (top5Tot / totMovAbs) * 100 : 0;

      // % flussi ricorrenti
      const recIn = inflows.filter(x => {
        const c = byCp.get(x.cp);
        return c && c.recurring;
      }).reduce((s, x) => s + x.amount, 0);
      const recOut = outflows.filter(x => {
        const c = byCp.get(x.cp);
        return c && c.recurring;
      }).reduce((s, x) => s + Math.abs(x.amount), 0);
      const pctRecIn = totIn ? (recIn / totIn) * 100 : 0;
      const pctRecOut = Math.abs(totOut) ? (recOut / Math.abs(totOut)) * 100 : 0;

      // -------- ANOMALIE (Sezione D) ----------
      const anomalies = core.detectCashFlowAnomalies(r, seriesDaily, cps, {
        meanB, totIn, totOut, pctRecIn, pctRecOut, concTop5, ggNeg, peakDays,
      });

      // -------- OPPORTUNITÀ COMMERCIALI (Sezione E) ----------
      const opportunities = core.generateCommercialOpportunities(r, cps, {
        meanB, totIn, totOut, pctRecIn, pctRecOut, concTop5, peakDays, ggNeg,
        crossBorder: r.filter(x => x.category === "Estero / Cross-Border").length,
      });

      return {
        rows: r, startDate, endDate, days,
        totIn, totOut, saldoNetto: totIn + totOut,
        n: r.length, avgTicketIn, avgTicketOut,
        seriesDaily, monthly,
        cps, topInCp, topOutCp,
        meanB, stdB, cv, ggNeg, peakDays, concTop5, pctRecIn, pctRecOut,
        anomalies, opportunities,
        initialBalance,
      };
    },

    /** Rule-based detection di anomalie tipiche su un estratto conto Corporate. */
    detectCashFlowAnomalies(rows, seriesDaily, cps, agg) {
      const out = [];
      const factCp = cps.filter(c => c.category === "Factoring");
      if (factCp.length) {
        const totFact = factCp.reduce((s, c) => s + c.in, 0);
        const pct = agg.totIn ? (totFact / agg.totIn) * 100 : 0;
        if (pct > 12) {
          out.push({
            evidenza: "Uso massivo di factoring",
            descrizione: `Anticipo fatture per ${fmt.eurC(totFact)} (${fmt.pct(pct)} degli incassi) tramite ${factCp.map(c => c.cp).join(", ")}.`,
            impatto: "Costo finanziario implicito alto; rischio concentrazione su singolo factor.",
            severita: pct > 25 ? "Alta" : "Media",
            azione: "Revisione pricing factoring, valutare alternative di gruppo o cessione pro-soluto.",
          });
        }
      }
      const poolCp = cps.filter(c => c.category === "Cash Pooling / Tesoreria");
      if (poolCp.length) {
        out.push({
          evidenza: "Cash pooling / netting frequente",
          descrizione: `Movimenti ricorrenti verso ${poolCp[0].cp} per ${fmt.eurC(Math.abs(poolCp[0].out))}.`,
          impatto: "Liquidità del cliente non remunerata a livello entità; opportunità di tesoreria centralizzata.",
          severita: "Media",
          azione: "Proporre cash management centralizzato con sweep automatico e remunerazione del pool.",
        });
      }
      if (agg.ggNeg > 0) {
        out.push({
          evidenza: "Saldo negativo in alcuni giorni",
          descrizione: `Il saldo è stato sotto zero in ${agg.ggNeg} giorni del periodo.`,
          impatto: "Rischio sconfinamento e interessi passivi su scoperto.",
          severita: agg.ggNeg > 10 ? "Alta" : "Media",
          azione: "Proporre linea elastic cash o reverse factoring per smoothing.",
        });
      }
      // Saldo costantemente vicino a zero (CV basso e saldo medio < ticket medio)
      if (Math.abs(agg.meanB) < (rows.reduce((s, x) => s + Math.abs(x.amount), 0) / rows.length)) {
        out.push({
          evidenza: "Saldo costantemente vicino a zero",
          descrizione: `Saldo medio ${fmt.eurC(agg.meanB)} contro ticket medio ${fmt.eurC(rows.reduce((s, x) => s + Math.abs(x.amount), 0) / rows.length)}.`,
          impatto: "Cliente con disciplina di tesoreria stretta: bassa liquidità giacente, costi su scoperto possibili.",
          severita: "Media",
          azione: "Cash management dinamico + previsionale flussi 30/60 giorni.",
        });
      }
      // Commissioni bancarie ricorrenti
      const commCp = cps.filter(c => c.category === "Commissioni Bancarie");
      if (commCp.length) {
        const totComm = commCp.reduce((s, c) => s + Math.abs(c.out), 0);
        if (totComm > 5000) {
          out.push({
            evidenza: "Commissioni bancarie ripetute",
            descrizione: `Addebiti commissionali per ${fmt.eurC(totComm)} nel periodo (${commCp[0].n} movimenti su ${commCp[0].cp}).`,
            impatto: "Costo operativo elevato su micro-commissioni.",
            severita: "Bassa",
            azione: "Proporre pacchetto flat bonifici / fee package GTB.",
          });
        }
      }
      // Concentrazione temporale fine mese
      const endMonthMov = rows.filter(x => x.date.getDate() >= 25).length;
      if (endMonthMov / rows.length > 0.35) {
        out.push({
          evidenza: "Concentrazione flussi a fine mese",
          descrizione: `${fmt.pct((endMonthMov / rows.length) * 100)} dei movimenti negli ultimi 5 giorni del mese.`,
          impatto: "Picchi di esposizione operativa; finestra di rischio di liquidità ristretta.",
          severita: "Media",
          azione: "Distribuire flussi su 'payment runs' settimanali e usare execution advisory FX.",
        });
      }
      // Dipendenza pochi pagatori
      if (agg.concTop5 > 60) {
        out.push({
          evidenza: "Dipendenza da pochi pagatori",
          descrizione: `Top 5 controparti pesano ${fmt.pct(agg.concTop5)} dei flussi totali.`,
          impatto: "Rischio concentrazione cliente alto: cash flow vulnerabile.",
          severita: "Alta",
          azione: "Proporre coperture credit insurance e diversificazione canale incassi.",
        });
      }
      // Movimenti estero rilevanti
      const cb = rows.filter(x => x.category === "Estero / Cross-Border");
      if (cb.length) {
        const totCb = cb.reduce((s, x) => s + Math.abs(x.amount), 0);
        out.push({
          evidenza: "Movimenti estero rilevanti",
          descrizione: `${cb.length} movimenti cross-border per ${fmt.eurC(totCb)} (multi-valuta).`,
          impatto: "Esposizione cambio non strutturata; potenziale impatto a P&L.",
          severita: "Alta",
          azione: "Strategia hedging FX Forward/Swap rolling 3-6 mesi su flussi ricorrenti.",
        });
      }
      // Picchi di liquidità non remunerata
      if (agg.peakDays > 5) {
        out.push({
          evidenza: "Picchi di liquidità non remunerata",
          descrizione: `${agg.peakDays} giornate sopra +1.5σ del saldo medio.`,
          impatto: "Liquidità giacente improduttiva su c/c ordinario.",
          severita: "Media",
          azione: "Sweep automatico verso time deposit short term o money market funds.",
        });
      }
      return out;
    },

    /** Genera la lista opportunità commerciali (Sezione E) a partire dalle anomalie e dai pattern. */
    generateCommercialOpportunities(rows, cps, agg) {
      const out = [];
      const cb = rows.filter(x => x.category === "Estero / Cross-Border");
      if (cb.length) {
        out.push({
          area: "FX Risk Management",
          opportunita: "Coperture rolling su flussi USD/EUR ricorrenti",
          razionale: `${cb.length} movimenti cross-border identificati, valore tot ${fmt.eurC(cb.reduce((s, x) => s + Math.abs(x.amount), 0))}.`,
          prodotto: "FX Forward 3-6M + execution advisory",
          priorita: "Alta", impattoRorac: "+1.5 – +2.5 p.p.",
        });
        out.push({
          area: "Trade & International",
          opportunita: "Pagamenti cross-border e servizi estero",
          razionale: "Operatività in più valute con uso di canale Voice non ottimizzato.",
          prodotto: "Pacchetto pagamenti cross-border + Inbiz International",
          priorita: "Media", impattoRorac: "+0.4 – +0.8 p.p.",
        });
      }
      if (cps.some(c => c.category === "Factoring" && c.in > 50000)) {
        out.push({
          area: "Factoring evoluto",
          opportunita: "Revisione pricing factoring e alternative di gruppo",
          razionale: "Anticipo fatture costituisce quota significativa degli incassi.",
          prodotto: "Factoring Pro-Soluto Mediocredito + Reverse",
          priorita: "Alta", impattoRorac: "+0.8 – +1.2 p.p.",
        });
      }
      const commTot = cps.filter(c => c.category === "Commissioni Bancarie").reduce((s, c) => s + Math.abs(c.out), 0);
      if (commTot > 5000) {
        out.push({
          area: "Riduzione costi transazionali",
          opportunita: "Pacchetto flat bonifici e micro-commissioni",
          razionale: `Commissioni operative ${fmt.eurC(commTot)} nel periodo.`,
          prodotto: "Bundle commissioni GTB CIB",
          priorita: "Bassa", impattoRorac: "+0.1 – +0.2 p.p.",
        });
      }
      if (cps.some(c => c.category === "Cash Pooling / Tesoreria")) {
        out.push({
          area: "Cash Management & Tesoreria",
          opportunita: "Ottimizzazione cash pooling e netting di gruppo",
          razionale: "Cash pooling già attivo, ma senza remunerazione e reporting centralizzato.",
          prodotto: "Cash Pooling evoluto + Reporting integrato",
          priorita: "Media", impattoRorac: "+0.5 – +1.0 p.p.",
        });
      }
      if (agg.peakDays > 5) {
        out.push({
          area: "Liquidity Management",
          opportunita: "Remunerare i picchi di liquidità",
          razionale: `${agg.peakDays} giornate con liquidità eccedente non remunerata.`,
          prodotto: "Time deposit short term / MM fund",
          priorita: "Media", impattoRorac: "+0.3 – +0.6 p.p.",
        });
      }
      if (agg.ggNeg > 0) {
        out.push({
          area: "Cash Management",
          opportunita: "Linea elastic cash anti-sconfino",
          razionale: `${agg.ggNeg} giorni con saldo negativo nel periodo.`,
          prodotto: "Hot money / commercial paper line",
          priorita: "Alta", impattoRorac: "+0.4 – +0.7 p.p.",
        });
      }
      if (rows.filter(x => x.category === "Personale").length) {
        out.push({
          area: "Digital Banking",
          opportunita: "Automazione riconciliazioni e pagamenti massivi",
          razionale: "Stipendi e pagamenti ricorrenti presenti.",
          prodotto: "Inbiz Massivo + integrazione contabile",
          priorita: "Bassa", impattoRorac: "+0.1 – +0.3 p.p.",
        });
      }
      return out;
    },

    /* =================================================================
       Peer benchmarking · Tab 3
       ================================================================= */

    /**
     * Confronta il cliente con altri clienti dello stesso settore
     * e fascia di Fatturato. Calcola gap su ricavi FX, numero prodotti,
     * RORAC e copertura.
     */
    benchmarkClientVsPeers(client, allClients) {
      const sameInd = allClients.filter(c =>
        c.id_cliente !== client.id_cliente &&
        c.industry === client.industry &&
        c.fascia_pon === client.fascia_pon
      );
      const peers = sameInd.length >= 10
        ? sameInd
        : allClients.filter(c =>
            c.id_cliente !== client.id_cliente &&
            c.industry === client.industry
          );

      // Stats robuste: per ogni KPI, applico IQR-filter (1.5×) per ridurre
      // l'effetto di pochi peer estremi su media e mediana.
      // robust(arr) → { mean, med, outlierCount, nUsed, nTotal }
      const robust = (arr) => {
        const clean = core.iqrFilter(arr).clean;
        const src = clean.length ? clean : arr;
        const mean = src.length ? src.reduce((s, v) => s + v, 0) / src.length : 0;
        const sorted = src.slice().sort((a, b) => a - b);
        let med = 0;
        if (sorted.length) {
          const i = Math.floor(sorted.length / 2);
          med = sorted.length % 2 ? sorted[i] : (sorted[i - 1] + sorted[i]) / 2;
        }
        return { mean, med, outlierCount: arr.length - clean.length, nUsed: src.length, nTotal: arr.length };
      };

      const peerRic   = peers.map(c => c.ricavi_fx || 0);
      const peerProd  = peers.map(c => c.num_prodotti_fx || 0);
      const peerRorac = peers.map(c => c.rorac_stimato).filter(v => v != null && v > 0);
      const peerCov   = peers.map(c => c.copertura_crossborder).filter(v => v != null && v > 0);
      const peerVol   = peers.map(c => c.vol_fx || 0);
      const peerCB    = peers.map(c => c.cross_border || 0);

      const cur = {
        ricavi: client.ricavi_fx || 0,
        prodotti: client.num_prodotti_fx || 0,
        rorac: client.rorac_stimato || 0,
        cov: client.copertura_crossborder || 0,
        vol: client.vol_fx || 0,
        cb: client.cross_border || 0,
      };
      const peerStat = {
        ricavi: robust(peerRic),
        prodotti: robust(peerProd),
        rorac: robust(peerRorac),
        cov: robust(peerCov),
        vol: robust(peerVol),
        cb: robust(peerCB),
      };

      const gapRicavi = peerStat.ricavi.med - cur.ricavi; // se positivo = sottopenetrato
      const gapProd   = peerStat.prodotti.med - cur.prodotti;
      const gapRorac  = peerStat.rorac.med - cur.rorac;
      const oppStimata = Math.max(0, gapRicavi); // EUR aggiuntivi se allineato a mediana

      const totalOutliersRemoved =
        peerStat.ricavi.outlierCount + peerStat.prodotti.outlierCount +
        peerStat.rorac.outlierCount + peerStat.cov.outlierCount +
        peerStat.vol.outlierCount + peerStat.cb.outlierCount;

      return {
        peers, n: peers.length, peerStat, cur,
        gapRicavi, gapProd, gapRorac, oppStimata,
        totalOutliersRemoved,
      };
    },

    /** Genera la lista suggerimenti su misura per il cliente. */
    generateRORACImprovementSuggestions(client, bench, cashFlow) {
      const out = [];
      const isAttivo = !!client.attivo_fx;
      const numProd = client.num_prodotti_fx || 0;
      const cb = client.cross_border || 0;
      const cov = client.copertura_crossborder || 0;
      const hasFwd = !!client.ha_fwd;
      const hasFxs = !!client.ha_fxs;
      const trgs = client.trigger_attivi || [];
      const ricavi = client.ricavi_fx || 0;

      // 1. Sottopenetrato su FX Forward
      if (cb > 0 && !hasFwd) {
        out.push({
          titolo: "Cliente sottopenetrato su FX Forward",
          prodotto: "FX Forward",
          razionale: `Flussi cross-border ${fmt.eurC(cb)} ma copertura forward non attiva.`,
          evidenza: `Trigger GAP-07 (Non Coperto con CrossBorder) attivo. Copertura attuale ${fmt.pct(cov)}.`,
          peer: `I peer del settore ${client.industry || "—"} con Fatturato simile hanno in media ${fmt.num(bench.peerStat.prodotti.mean, 1)} prodotti FX attivi (qui ${numProd}).`,
          impattoRorac: "+1.0 – +1.8 p.p.",
          effort: "Medio",
          priorita: "Alta",
          prossimaAzione: "Proporre strategia di copertura rolling 3/6 mesi sui flussi USD/EUR ricorrenti.",
        });
      }
      // 2. Alta op. spot con basso margine
      if (isAttivo && (client.num_spot || 0) > 20 && ricavi < bench.peerStat.ricavi.med * 0.7) {
        out.push({
          titolo: "Operatività spot alta ma margine compresso",
          prodotto: "Pricing review + Execution Advisory",
          razionale: `${client.num_spot} contratti spot generano solo ${fmt.eurC(ricavi)} (spread medio basso).`,
          evidenza: "Tante operazioni voice senza pricing tiering.",
          peer: `Mediana ricavi FX peer: ${fmt.eurC(bench.peerStat.ricavi.med)}.`,
          impattoRorac: "+0.6 – +1.0 p.p.",
          effort: "Basso",
          priorita: "Alta",
          prossimaAzione: "Tavolo pricing trimestrale con Trader/Sales + bundle execution advisory.",
        });
      }
      // 3. Cliente nuovo con potenziale (TRD-06 / TRD-07)
      if (trgs.includes("TRD-07") || trgs.includes("GAP-01")) {
        out.push({
          titolo: "Cliente potenziale ma inattivo / latente",
          prodotto: "FX Spot + Forward starter pack",
          razionale: "Trigger 'Inattivo con potenziale' o 'Potenziale senza operatività' attivo.",
          evidenza: `${client.trg_totali || 0} trigger commerciali totali attivi sul cliente.`,
          peer: `Peer simili attivano in media ${fmt.num(bench.peerStat.prodotti.mean, 1)} prodotti FX.`,
          impattoRorac: "+0.8 – +1.2 p.p.",
          effort: "Medio",
          priorita: "Alta",
          prossimaAzione: "Meeting di kick-off FX con CFO/Tesoreria + execution su prima copertura pilota.",
        });
      }
      // 4. Copertura via competitor
      if (trgs.includes("GAP-04")) {
        out.push({
          titolo: "Cliente coperto da banche concorrenti",
          prodotto: "Bundle FX + Trade Finance + reporting",
          razionale: "Datapoint 'Forex derivatives usage = YES' con banche terze.",
          evidenza: "DATAPOINT.Forex - Banche evidenzia presenza competitor.",
          peer: `Peer interni hanno share-of-wallet maggiore con la banca.`,
          impattoRorac: "+1.2 – +2.0 p.p.",
          effort: "Alto",
          priorita: "Alta",
          prossimaAzione: "Costruire offerta competitiva integrata e proposta di lead bank FX.",
        });
      }
      // 5. Upgrade verso FX Swap
      if (hasFwd && !hasFxs) {
        out.push({
          titolo: "Upgrade da FX Forward a FX Swap",
          prodotto: "FX Swap",
          razionale: "Operatività su FWD consolidata; FXS migliora gestione roll-over.",
          evidenza: "Trigger UPS-02 (FWD -> FXS) potenzialmente applicabile.",
          peer: `Peer con più di 2 prodotti FX hanno RORAC medio superiore di ~${fmt.pct(Math.max(0, bench.peerStat.rorac.med - (client.rorac_stimato || 0)))}.`,
          impattoRorac: "+0.5 – +0.8 p.p.",
          effort: "Basso",
          priorita: "Media",
          prossimaAzione: "Workshop tecnico FX Swap con desk Treasury.",
        });
      }
      // 6. Ampliamento valute
      if (numProd > 0 && (client.divise_spot || "").split(",").length < 2 && cb > 0) {
        out.push({
          titolo: "Ampliamento divise FX",
          prodotto: "Multi-currency FX coverage",
          razionale: "Operatività attualmente concentrata su poche divise nonostante flussi multi-paese.",
          evidenza: `Conti correnti in valuta: ${client.cc_valute || "—"}`,
          peer: "Peer benchmark mostra 3-5 divise attive in media.",
          impattoRorac: "+0.3 – +0.6 p.p.",
          effort: "Basso",
          priorita: "Media",
          prossimaAzione: "Mapping flussi per valuta e proposta hedging multi-valuta.",
        });
      }
      // 7. Da estratto conto (se caricato)
      if (cashFlow && cashFlow.rows && cashFlow.rows.some(x => x.category === "Estero / Cross-Border")) {
        out.push({
          titolo: "Evidenze dall'estratto conto: flussi esteri ricorrenti",
          prodotto: "FX Forward rolling + cash management internazionale",
          razionale: `Identificati ${cashFlow.rows.filter(x => x.category === "Estero / Cross-Border").length} movimenti cross-border nell'estratto conto.`,
          evidenza: "Vedi Tab 2 · Sezione D (Anomalie) e Sezione E (Opportunità).",
          peer: "Coerente con pattern peer del settore.",
          impattoRorac: "+0.8 – +1.5 p.p.",
          effort: "Medio",
          priorita: "Alta",
          prossimaAzione: "Cross-referenziare evidenze EC con pricing FX e proporre piano hedging strutturato.",
        });
      }
      // 8. Picchi liquidità (Tab 2)
      if (cashFlow && cashFlow.peakDays > 5) {
        out.push({
          titolo: "Picchi di liquidità non remunerata",
          prodotto: "Time deposit + sweep automatico",
          razionale: `Identificati ${cashFlow.peakDays} giorni con liquidità eccedente nell'estratto conto.`,
          evidenza: "Sezione D Tab 2.",
          peer: "Best practice settoriale: remunerazione automatica picchi >1.5σ.",
          impattoRorac: "+0.2 – +0.4 p.p.",
          effort: "Basso",
          priorita: "Bassa",
          prossimaAzione: "Configurare sweep verso prodotti money market short term.",
        });
      }

      // Ordina per priorità
      const prioRank = { "Alta": 0, "Media": 1, "Bassa": 2 };
      return out.sort((a, b) => prioRank[a.priorita] - prioRank[b.priorita]);
    },

    /** Genera strategia iniziale (3-5 step) prima della chat. */
    generateInitialStrategy(client, suggestions, bench) {
      const top = suggestions.slice(0, 4);
      const steps = top.map((s, i) => `${s.titolo} — ${s.prossimaAzione}`);
      if (!steps.length) {
        steps.push("Approfondimento qualitativo con il cliente per costruire pipeline FX.");
      }
      // Insight di posizionamento
      const ind = client.industry || "—";
      const title = `Piano commerciale ${client.id_cliente?.slice(0, 8) || "Cliente"} · settore ${ind}`;
      return { title, steps };
    },

    /**
     * updateStrategyFromChat → riceve la strategia iniziale + la
     * domanda dell'utente e restituisce la nuova strategia.
     */
    updateStrategyFromChat(initialStrategy, message, client, suggestions, bench, cashFlow) {
      const q = (message || "").toLowerCase();
      const newSteps = initialStrategy.steps.slice();
      let note = "Strategia ricalibrata in base alla richiesta.";
      let title = initialStrategy.title;

      if (/quick win|prioritar|veloce|subito/.test(q)) {
        // Solo bassa-effort, priorità alta
        const qw = suggestions.filter(s => s.effort === "Basso" || s.priorita === "Alta").slice(0, 3);
        return {
          title: `Quick win · ${client.id_cliente?.slice(0, 8) || "Cliente"}`,
          steps: qw.length
            ? qw.map(s => `${s.titolo} — ${s.prossimaAzione}`)
            : ["Pricing review FX su volumi spot esistenti.", "Bundle commissioni GTB.", "Setup execution advisory."],
          note: "Filtro: solo azioni quick-win, effort basso, ROI rapido.",
        };
      }
      if (/conservativ|sicuro|prudent|basso rischio/.test(q)) {
        const cons = suggestions.filter(s => /forward|hedging|cash management|reporting|advisory/i.test(s.prodotto)).slice(0, 4);
        return {
          title: `Strategia conservativa · ${client.id_cliente?.slice(0, 8) || "Cliente"}`,
          steps: cons.length
            ? cons.map(s => `${s.titolo} — ${s.prossimaAzione}`)
            : ["Coperture FX Forward su flussi noti.", "Cash management.", "Reporting integrato."],
          note: "Filtro: prodotti hedging, no strutturati/leveraged.",
        };
      }
      if (/aggressiv|spinta|cross-?sell/.test(q)) {
        const agg = suggestions.slice(0, 6);
        return {
          title: `Strategia aggressiva · ${client.id_cliente?.slice(0, 8) || "Cliente"}`,
          steps: agg.length
            ? agg.map(s => `${s.titolo} — ${s.prossimaAzione}`)
            : initialStrategy.steps,
          note: "Strategia full cross-sell: tutti i suggerimenti attivi.",
        };
      }
      if (/rorac/.test(q)) {
        const r = suggestions.filter(s => /\+1\.|\+2/.test(s.impattoRorac)).slice(0, 4);
        return {
          title: `Focus su RORAC · ${client.id_cliente?.slice(0, 8) || "Cliente"}`,
          steps: r.length ? r.map(s => `${s.titolo} — ${s.prossimaAzione} (impatto ${s.impattoRorac})`) : initialStrategy.steps,
          note: "Filtro: massimo impatto su RORAC stimato.",
        };
      }
      // default fallback: aggiunge un check post-chat
      newSteps.push(`Approfondimento puntuale richiesto: "${message}"`);
      return { title: initialStrategy.title, steps: newSteps, note };
    },

    // =================================================================
    // ============== TAB 4 · PORTFOLIO ANALYTICS CROSS-RM ==============
    // =================================================================

    /**
     * Calcola statistiche aggregate per ciascun RM del database.
     * Restituisce una lista di oggetti, uno per RM, ognuno con KPI.
     * Risultato cached perché il calcolo è pesante (5000+ clienti).
     */
    _rmStatsCache: null,
    computeAllRmStats() {
      if (core._rmStatsCache) return core._rmStatsCache;
      const data = core.loadClientData();
      const byRm = new Map();
      for (const c of data.clients) {
        const rm = c.rm || "—";
        if (!byRm.has(rm)) byRm.set(rm, []);
        byRm.get(rm).push(c);
      }
      const stats = [];
      for (const [rm, clients] of byRm.entries()) {
        if (clients.length === 0) continue;
        const k = core.calculatePortfolioKPIs(clients);
        const ricavoCli = clients.length > 0 ? k.ricavoTotFX / clients.length : 0;
        const ricavoSuPon = k.ponTotal > 0 ? k.ricavoTotFX / k.ponTotal : 0;
        stats.push({
          rm,
          n: clients.length,
          ponTot: k.ponTotal,
          ponMed: k.ponMedio,
          ricavoTotFX: k.ricavoTotFX,
          ricavoCli,
          ricavoSuPon,
          attivipct: k.attiviFXPct,
          nAttivi: k.attiviFX,
          nSotto: k.sottoFX,
          sottopct: clients.length > 0 ? (k.sottoFX / clients.length) * 100 : 0,
          roracMed: k.roracMedio,
          c5: k.top5pct,
          c10: k.top10pct,
          nPotAlto: k.potAlto,
          nPotMed: k.potMedio,
        });
      }
      core._rmStatsCache = stats;
      return stats;
    },

    /**
     * Rimozione outlier con metodo IQR (Tukey fences).
     * Restituisce { clean, outlierCount, lo, hi } dove `clean` è l'array
     * filtrato e `outlierCount` è il numero di valori esclusi.
     * Usa fence k=1.5 (standard); con n < 8 non filtra (campione insufficiente).
     */
    iqrFilter(values, k = 1.5) {
      const arr = values.filter(v => v != null && isFinite(v));
      if (arr.length < 8) return { clean: arr.slice(), outlierCount: 0, lo: -Infinity, hi: Infinity };
      const sorted = arr.slice().sort((a, b) => a - b);
      const quantile = (p) => {
        const i = (sorted.length - 1) * p;
        const lo = Math.floor(i), hi = Math.ceil(i);
        return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
      };
      const q1 = quantile(0.25);
      const q3 = quantile(0.75);
      const iqr = q3 - q1;
      const lo = q1 - k * iqr;
      const hi = q3 + k * iqr;
      const clean = sorted.filter(v => v >= lo && v <= hi);
      return { clean, outlierCount: arr.length - clean.length, lo, hi, q1, q3 };
    },

    /**
     * Benchmark del RM selezionato rispetto a tutti gli altri RM.
     * Media / top quartile / best sono calcolati DOPO rimozione outlier (IQR 1.5×)
     * per evitare che pochi RM estremi distorcano la rappresentazione.
     * Il "best (robusto)" è il massimo dopo aver tagliato i top outlier.
     */
    benchmarkRm(rmSelected) {
      const all = core.computeAllRmStats();
      const self = all.find(x => x.rm === rmSelected);
      if (!self) return null;
      const others = all.filter(x => x.rm !== rmSelected);

      const kpiKeys = [
        { key: "ricavoTotFX",  label: "Ricavi FX totali",   fmt: "eur",      higherBetter: true  },
        { key: "ricavoCli",    label: "Ricavi FX / cliente",fmt: "eur",      higherBetter: true  },
        { key: "ricavoSuPon",  label: "Ricavi FX / Fatturato", fmt: "permille", higherBetter: true  },
        { key: "attivipct",    label: "% Penetrazione FX",  fmt: "pct",      higherBetter: true  },
        { key: "roracMed",     label: "RORAC medio",        fmt: "pct",      higherBetter: true  },
        { key: "sottopct",     label: "% Sottopenetrati",   fmt: "pct",      higherBetter: false },
        { key: "ponTot",       label: "Fatturato aggregato", fmt: "eur",      higherBetter: true  },
        { key: "n",            label: "Numero clienti",     fmt: "num",      higherBetter: true  },
      ];

      const rows = kpiKeys.map(({ key, label, fmt, higherBetter }) => {
        const rawVals = others.map(x => x[key]).filter(v => v != null && isFinite(v));
        const { clean, outlierCount, q1, q3 } = core.iqrFilter(rawVals);
        const cleanSorted = clean.slice().sort((a, b) => a - b);
        const mean = clean.length > 0 ? clean.reduce((s, v) => s + v, 0) / clean.length : 0;
        const q75 = q3 != null ? q3 : (cleanSorted.length > 0 ? cleanSorted[Math.floor(cleanSorted.length * 0.75)] : 0);
        // "Best" robusto: massimo (o minimo) DOPO rimozione outlier estremi
        const best = higherBetter
          ? (cleanSorted[cleanSorted.length - 1] || 0)
          : (cleanSorted[0] || 0);
        const selfVal = self[key] || 0;
        const gap = selfVal - mean;
        // Flag se il valore del RM è esso stesso un outlier (positivo o negativo)
        const selfIsOutlier = cleanSorted.length > 0 && (selfVal < cleanSorted[0] || selfVal > cleanSorted[cleanSorted.length - 1]);
        return {
          key, label, fmt, higherBetter,
          selfVal, mean, q75, best, gap,
          outlierCount, nUsed: clean.length, nTotal: rawVals.length,
          selfIsOutlier,
        };
      });

      // Ranking del RM su ciascun KPI (qui considero TUTTI gli RM, non filtrati)
      const rankings = {};
      kpiKeys.forEach(({ key, higherBetter }) => {
        const sorted = [...all].sort((a, b) =>
          higherBetter ? (b[key] || 0) - (a[key] || 0) : (a[key] || 0) - (b[key] || 0)
        );
        rankings[key] = {
          pos: sorted.findIndex(x => x.rm === rmSelected) + 1,
          total: all.length,
        };
      });

      // ----- OPPORTUNITÀ PORTAFOGLIO -----
      // Calcolo 3 scenari di "uplift" sui Ricavi FX, basati su Ricavi FX/cliente:
      //   - scenario MEDIANA      = se allinei Ricavi FX/cliente alla mediana RM
      //   - scenario TOP QUARTILE = se raggiungi il 75° percentile (target aspirazionale)
      //   - scenario BEST         = se raggiungi il best performer (massimo teorico)
      // Ogni scenario: opportunità = max(0, target − Ricavi FX/cliente RM) × N clienti RM.
      // Le statistiche sono calcolate dopo rimozione outlier (IQR 1.5×).
      //
      // Il KPI principale mostrato in dashboard è il TOP QUARTILE (più indicativo per
      // un piano commerciale ambizioso ma realistico).
      const ricCliBench = (() => {
        const raw = all.map(x => x.ricavoCli).filter(v => v != null && isFinite(v));
        const { clean } = core.iqrFilter(raw);
        const arr = (clean.length ? clean : raw).slice().sort((a, b) => a - b);
        if (!arr.length) return { median: 0, q75: 0, best: 0, nUsed: 0 };
        const median = arr[Math.floor(arr.length / 2)];
        const q75    = arr[Math.floor(arr.length * 0.75)];
        const best   = arr[arr.length - 1];
        return { median, q75, best, nUsed: arr.length };
      })();
      const uplift = (target) => Math.max(0, target - self.ricavoCli) * self.n;
      const oppMediana    = uplift(ricCliBench.median);
      const oppTopQuart   = uplift(ricCliBench.q75);
      const oppBest       = uplift(ricCliBench.best);

      // Quanti outlier complessivi sono stati rimossi (per messaggistica UI)
      const totalOutliersRemoved = rows.reduce((s, r) => s + r.outlierCount, 0);

      return {
        self, others, rows, rankings,
        // KPI principale = scenario top quartile (richiesta gestore)
        oppPortafoglio: oppTopQuart,
        // Tutti gli scenari + i 3 target di riferimento
        oppMediana, oppTopQuart, oppBest,
        targetRicCli: ricCliBench,
        // legacy field
        medianRicCli: ricCliBench.median,
        totalRm: all.length,
        totalOutliersRemoved,
      };
    },

    /**
     * Cluster commerciale dei clienti del RM.
     * Restituisce per ogni cliente il cluster di appartenenza + lista per cluster.
     *
     * Il classifier è robusto ai dati null: usa sia campi numerici che
     * trigger commerciali (trigger_attivi[]) come segnali alternativi.
     */
    classifyClientsForPortfolio(clients) {
      // "Top 5 da difendere" = i 5 clienti che generano più Ricavi FX
      // (sono il valore vero del portafoglio del RM, non la dimensione fatturato).
      const ricSorted = clients.slice().sort((a, b) => (b.ricavi_fx || 0) - (a.ricavi_fx || 0));
      const top5Ids = new Set(ricSorted.filter(c => (c.ricavi_fx || 0) > 0).slice(0, 5).map(c => c.id_cliente));

      // Soglie dimensionali (Fatturato) usate solo per il cluster "Dormienti"
      // (Fatturato significativo ma Ricavi FX ≈ 0).
      const ponVals = clients.map(c => c.fatturato || 0).filter(v => v > 0).sort((a, b) => a - b);
      const medianPon = ponVals.length > 0 ? ponVals[Math.floor(ponVals.length / 2)] : 0;

      const clusters = {
        "Prioritari FX": { color: "#006D3F", icon: "★", clients: [], azione: "Schedulare meeting con il CFO entro 5 giorni e proporre la prima copertura forward." },
        "Repricing":     { color: "#C4A572", icon: "$", clients: [], azione: "Pricing review trimestrale: confrontare spread vs benchmark e proporre uplift selettivo." },
        "Cross-selling": { color: "#3B82F6", icon: "↗", clients: [], azione: "Estendere il set di prodotti FX attivi (forward, swap, multi-currency)." },
        "Difendere":     { color: "#7C3AED", icon: "■", clients: [], azione: "Review commerciale trimestrale + pricing dedicato + presidio relazione senior." },
        "Dormienti":     { color: "#F59E0B", icon: "z", clients: [], azione: "Contatto diretto: verificare se opera FX con altre banche; proporre execution test." },
        "Bassa priorità":{ color: "#94A3B8", icon: "·", clients: [], azione: "Mantenere coverage di base; nessuna spinta commerciale dedicata nel breve." },
      };

      const hasTrigger = (c, codes) => {
        const trg = c.trigger_attivi || [];
        return codes.some(code => trg.includes(code));
      };

      const assignments = new Map();
      clients.forEach(c => {
        const pon = c.fatturato || 0;
        const ric = c.ricavi_fx || 0;
        const cb = c.cross_border || 0;
        const vol = c.vol_fx || 0;
        const nProd = c.num_prodotti_fx || 0;
        const rorac = c.rorac_stimato;
        const pot = c.potenziale || "Trascurabile";
        const attivo = c.attivo_fx === true;
        const trg = c.trg_totali || 0;
        const id = c.id_cliente;

        // ---- 1. DIFENDERE: top 5 per Ricavi FX (valore portafoglio) ----
        if (top5Ids.has(id) && ric > 0) {
          assignments.set(id, "Difendere");
          return;
        }
        // ---- 2. REPRICING: attivo FX con margine basso ----
        //  - rorac_stimato < 10 (esplicito), OPPURE
        //  - trigger TRD-02 (ricavi FX in forte calo) o TRD-03 (in calo) o GAP-06 (sotto-coperto)
        //  - oppure attivo con vol > 100k e ricavi bassi
        if (attivo && (
          (rorac != null && rorac < 10) ||
          hasTrigger(c, ["TRD-02", "TRD-03", "GAP-06"]) ||
          (vol > 100000 && ric < 10000)
        )) {
          assignments.set(id, "Repricing");
          return;
        }
        // ---- 3. CROSS-SELLING: attivo con set parziale ----
        //  - num_prodotti_fx 1-2 esplicito
        //  - oppure trigger UPS-01/UPS-02/UPS-04 (upsell potenziale)
        if (attivo && (
          (nProd >= 1 && nProd <= 2) ||
          hasTrigger(c, ["UPS-01", "UPS-02", "UPS-04"])
        )) {
          assignments.set(id, "Cross-selling");
          return;
        }
        // ---- 4. DORMIENTI: Fatturato alto ma non attivo / ricavi nulli ----
        //  - Fatturato >= mediana AND (non attivo OR ricavi ~0)
        //  - oppure trigger GAP-04 (coperto da competitor) o GAP-07 (non coperto con CB)
        if (
          (pon >= medianPon && (!attivo || ric < 1000)) ||
          (cb > 0 && !attivo) ||
          hasTrigger(c, ["GAP-04", "GAP-07", "TRD-07"])
        ) {
          assignments.set(id, "Dormienti");
          return;
        }
        // ---- 5. PRIORITARI FX: potenziale Alto/Medio non ancora attivato ----
        if (
          (pot === "Alto" || pot === "Medio") &&
          (trg >= 3 || cb > 0)
        ) {
          assignments.set(id, "Prioritari FX");
          return;
        }
        // ---- 6. fallback: bassa priorità ----
        assignments.set(id, "Bassa priorità");
      });

      clients.forEach(c => {
        const cl = assignments.get(c.id_cliente);
        if (clusters[cl]) clusters[cl].clients.push(c);
      });

      return { clusters, assignments };
    },

    /**
     * Score di priorità di un cliente per la pipeline operativa.
     */
    clientPriorityScore(c, peerMedianRicFx) {
      const potBonus = { "Alto": 3, "Medio": 2, "Basso": 1, "Trascurabile": 0 }[c.potenziale || "Trascurabile"] || 0;
      const ric = c.ricavi_fx || 0;
      const gap = Math.max(0, (peerMedianRicFx || 0) - ric);
      const pon = Math.log10(Math.max(1, c.fatturato || 1));
      return potBonus * 3 + (gap / 1000) + pon;
    },

    /**
     * Top clienti prioritari del portafoglio.
     */
    topPriorityClients(clients, limit = 12) {
      const ricSorted = clients.map(c => c.ricavi_fx || 0).sort((a, b) => a - b);
      const peerMedRic = ricSorted.length > 0 ? ricSorted[Math.floor(ricSorted.length / 2)] : 0;
      const { assignments } = core.classifyClientsForPortfolio(clients);
      return clients
        .map(c => ({
          ...c,
          _cluster: assignments.get(c.id_cliente) || "Bassa priorità",
          _score: core.clientPriorityScore(c, peerMedRic),
        }))
        .filter(c => c._cluster !== "Bassa priorità")
        .sort((a, b) => b._score - a._score)
        .slice(0, limit);
    },

    /**
     * Suggerimenti di portafoglio (campagne, non azioni puntuali).
     */
    generatePortfolioSuggestions(rmSelected, clients, bench) {
      const { clusters } = core.classifyClientsForPortfolio(clients);
      const suggs = [];
      const hasTrg = (c, codes) => {
        const trg = c.trigger_attivi || [];
        return codes.some(code => trg.includes(code));
      };

      // 1. Campagna FX Forward su clienti con cross-border senza Forward attivo
      //    Il campo ha_fwd è spesso null: usiamo "non attivo FX" come proxy se nProd=0,
      //    altrimenti il flag esplicito ha_fwd===false.
      const targetFwd = clients.filter(c => {
        const cb = c.cross_border || 0;
        const pon = c.fatturato || 0;
        if (cb <= 0 || pon <= 0) return false;
        // Se ha flag esplicito → uso quello
        if (c.ha_fwd === true) return false;
        if (c.ha_fwd === false) return true;
        // Altrimenti (null) → considero target se non attivo FX o solo SPOT
        if (!c.attivo_fx) return true;
        if (hasTrg(c, ["UPS-01", "OPE-02", "GAP-03"])) return true; // SPOT -> FWD
        return false;
      });
      if (targetFwd.length >= 3) {
        const cbTot = targetFwd.reduce((s, c) => s + (c.cross_border || 0), 0);
        suggs.push({
          titolo: "Campagna FX Forward sui clienti export sottopenetrati",
          cluster: "Prioritari FX + Dormienti",
          nClienti: targetFwd.length,
          clientiPrincipali: targetFwd.sort((a, b) => (b.cross_border || 0) - (a.cross_border || 0)).slice(0, 5).map(c => c.id_cliente),
          evidenza: `${targetFwd.length} clienti con cross-border (totale ${fmt.eurC(cbTot)}) senza copertura FX Forward attiva.`,
          benchmark: bench && bench.rankings.attivipct ? `Posizione RM su penetrazione FX: #${bench.rankings.attivipct.pos}/${bench.rankings.attivipct.total}.` : "",
          prodotto: "FX Forward / FX Swap (rolling)",
          impattoRicavi: `+${fmt.eurC(Math.max(targetFwd.length * 8000, cbTot * 0.0015))}`,
          impattoRorac: "+0.4 – +0.8 p.p.",
          priorita: "Alta",
          effort: "Medio",
          azione: "Estrarre lista, prioritizzare per cross-border decrescente, schedulare 5 meeting/settimana per 4 settimane.",
        });
      }

      // 2. Difendere top 5 (per Ricavi FX = valore portafoglio CIB FX)
      const top5 = clusters["Difendere"].clients;
      const top5Ric = top5.reduce((s, c) => s + (c.ricavi_fx || 0), 0);
      const totRic = clients.reduce((s, c) => s + (c.ricavi_fx || 0), 0);
      const top5Pct = totRic > 0 ? (top5Ric / totRic) * 100 : 0;
      if (top5.length > 0 && top5Pct > 25) {
        suggs.push({
          titolo: "Presidio strutturato sui top 5 contributori del portafoglio FX",
          cluster: "Difendere",
          nClienti: top5.length,
          clientiPrincipali: top5.map(c => c.id_cliente),
          evidenza: `I top 5 clienti generano il <b>${fmt.pct(top5Pct)} dei Ricavi FX</b> del portafoglio (€${fmt.eurC(top5Ric)}). Perderne uno costerebbe tra €${fmt.eurC(top5Ric / top5.length / 2)} e €${fmt.eurC(top5Ric / top5.length)} di ricavi FX/anno.`,
          benchmark: bench ? `Concentrazione top5 RM su Ricavi FX. Vedi sezione B per il confronto vs altri RM.` : "",
          prodotto: "FX Advisory, pricing dedicato, coperture tailor-made",
          impattoRicavi: "Retention (no growth diretto, ma evita perdite)",
          impattoRorac: "Protegge la base ricavi FX attuale",
          priorita: "Alta",
          effort: "Alto",
          azione: "Review commerciale trimestrale + presidio senior/RM + ownership condivisa con responsabile sui top 5 per Ricavi FX.",
        });
      }

      // 3. Repricing selettivo
      const repClients = clusters["Repricing"].clients;
      if (repClients.length >= 2) {
        suggs.push({
          titolo: "Repricing selettivo su clienti con volumi alti e margine basso",
          cluster: "Repricing",
          nClienti: repClients.length,
          clientiPrincipali: repClients.sort((a, b) => (b.vol_fx || 0) - (a.vol_fx || 0)).slice(0, 5).map(c => c.id_cliente),
          evidenza: `${repClients.length} clienti generano volumi FX significativi ma con RORAC sotto la soglia 10%.`,
          benchmark: bench && bench.rankings.roracMed ? `Posizione RM su RORAC medio: #${bench.rankings.roracMed.pos}/${bench.rankings.roracMed.total}.` : "",
          prodotto: "Pricing review FX Spot/Forward",
          impattoRicavi: "+5-10% spread sui clienti target",
          impattoRorac: "+0.3 – +0.6 p.p.",
          priorita: "Media",
          effort: "Medio",
          azione: "Identificare clienti con spread sotto benchmark interno e preparare proposta commerciale con motivazione (es. servizio FX dedicato).",
        });
      }

      // 4. Cross-selling
      const xsell = clusters["Cross-selling"].clients;
      if (xsell.length >= 3) {
        suggs.push({
          titolo: "Cross-selling prodotti FX sui clienti con set parziale",
          cluster: "Cross-selling",
          nClienti: xsell.length,
          clientiPrincipali: xsell.sort((a, b) => (b.fatturato || 0) - (a.fatturato || 0)).slice(0, 5).map(c => c.id_cliente),
          evidenza: `${xsell.length} clienti attivi su 1-2 prodotti FX, mediana peer 2.5. Spazio per upsell.`,
          benchmark: "Mediana prodotti FX peer: ~2.5/4",
          prodotto: "Forward / Swap / DCS",
          impattoRicavi: `+${fmt.eurC(xsell.length * 3000)}`,
          impattoRorac: "+0.2 – +0.4 p.p.",
          priorita: "Media",
          effort: "Basso",
          azione: "Pacchetto upsell dedicato: una proposta semplice per cliente, focus sul prodotto più 'naturale' per il suo business.",
        });
      }

      // 5. Dormienti
      const dorm = clusters["Dormienti"].clients;
      if (dorm.length >= 3) {
        suggs.push({
          titolo: "Riattivazione clienti dormienti FX",
          cluster: "Dormienti",
          nClienti: dorm.length,
          clientiPrincipali: dorm.sort((a, b) => (b.fatturato || 0) - (a.fatturato || 0)).slice(0, 5).map(c => c.id_cliente),
          evidenza: `${dorm.length} clienti con Fatturato sopra mediana ma ricavi FX ~0. Spesso operano FX con altre banche.`,
          benchmark: bench && bench.rankings.sottopct ? `Posizione RM su % sottopenetrati: #${bench.rankings.sottopct.pos}/${bench.rankings.sottopct.total}.` : "",
          prodotto: "FX Spot + pagamenti cross-border + incassi estero",
          impattoRicavi: `+${fmt.eurC(dorm.length * 5000)}`,
          impattoRorac: "+0.3 – +0.5 p.p.",
          priorita: "Media",
          effort: "Medio",
          azione: "Contatto diretto: 'Vediamo se i Vostri flussi esteri possono passare anche da noi'. Test execution su 1 valuta.",
        });
      }

      // 6. Ridurre concentrazione (se top5 sui Ricavi FX > 50%)
      if (top5Pct > 50) {
        const midSize = clients
          .filter(c => !top5.find(t => t.id_cliente === c.id_cliente))
          .filter(c => (c.potenziale === "Alto" || c.potenziale === "Medio"))
          .sort((a, b) => (b.fatturato || 0) - (a.fatturato || 0))
          .slice(0, 15);
        if (midSize.length >= 5) {
          suggs.push({
            titolo: "Riduzione concentrazione Ricavi FX: sviluppare il mid-tier",
            cluster: "Prioritari FX + Cross-selling",
            nClienti: midSize.length,
            clientiPrincipali: midSize.slice(0, 5).map(c => c.id_cliente),
            evidenza: `L'<b>${fmt.pct(top5Pct)} dei Ricavi FX</b> è sui top 5 contributori. Sviluppare i ${midSize.length} clienti mid-tier ad alto potenziale ribilancia il portafoglio e riduce il rischio di churn concentrato.`,
            benchmark: "Best practice: top5 < 40% per portafogli diversificati.",
            prodotto: "Pacchetto base FX + GTB per mid-tier",
            impattoRicavi: `+${fmt.eurC(midSize.length * 4000)}`,
            impattoRorac: "+0.2 – +0.5 p.p.",
            priorita: "Media",
            effort: "Alto",
            azione: "Creare pipeline strutturata su 10-15 mid-tier, almeno 3 contatti/mese su 6 mesi.",
          });
        }
      }

      // Ordine: priorità Alta prima, poi effort basso prima
      const prioRank = { "Alta": 0, "Media": 1, "Bassa": 2 };
      const effRank  = { "Basso": 0, "Medio": 1, "Alto": 2 };
      suggs.sort((a, b) => (prioRank[a.priorita] - prioRank[b.priorita]) || (effRank[a.effort] - effRank[b.effort]));
      return suggs;
    },

    /**
     * Funnel commerciale del portafoglio.
     */
    portfolioFunnel(clients) {
      const total = clients.length;
      const potenziale = clients.filter(c => (c.cross_border || 0) > 0 || (c.trg_totali || 0) >= 2).length;
      const prioritari = clients.filter(c => (c.trg_totali || 0) >= 4).length;
      const contattaSubito = clients.filter(c => (c.trg_totali || 0) >= 4 && (c.potenziale === "Alto" || c.potenziale === "Medio")).length;
      const altoImpatto = clients.filter(c => (c.trg_totali || 0) >= 6 && (c.fatturato || 0) > 5e6).length;
      return [
        { name: "Tutti i clienti", value: total },
        { name: "Con potenziale FX", value: potenziale },
        { name: "Prioritari (4+ trigger)", value: prioritari },
        { name: "Da contattare subito", value: contattaSubito },
        { name: "Ad alto impatto", value: altoImpatto },
      ];
    },

    /**
     * Strategia portafoglio iniziale (pre-chat).
     */
    generatePortfolioStrategy(rmSelected, clients, suggs, bench) {
      const top = suggs.slice(0, 5);
      const steps = top.map(s => `${s.titolo} — ${s.azione} [${s.nClienti} clienti]`);
      const weakest = bench && bench.rows
        ? bench.rows
            .filter(r => r.higherBetter ? r.gap < 0 : r.gap > 0)
            .sort((a, b) => Math.abs(b.gap / (b.mean || 1)) - Math.abs(a.gap / (a.mean || 1)))
        : [];
      const weakLabel = weakest[0] ? weakest[0].label : null;
      return {
        title: `Piano commerciale portafoglio · ${rmSelected}`,
        steps: steps.length ? steps : ["Discovery del portafoglio: identificare i 5 clienti più dimensionalmente rilevanti e qualificare bisogni FX."],
        note: weakLabel
          ? `Focus prioritario: ${weakLabel} (principale gap vs media RM).`
          : "Strategia bilanciata su sviluppo + retention + repricing.",
      };
    },
  };

  // espongo `core` come "backend" per debugging consolle
  window.CIB_CORE = core;

  // ===================================================================
  // ========================================================
  // InfoModal · spiegazioni KPI/Chart/Tabelle/Sezioni
  // ========================================================
  // ===================================================================
  /**
   * Componente modale singleton.
   * Si attiva via attributo data-info-id sull'elemento target. Il valore
   * dell'attributo ha forma "<tipo>:<key>" (es. "kpi:totalPON",
   * "chart:chartConcentration", "table:tblClients", "section:stratPre").
   * Il modulo cerca la definizione corrispondente in window.INFO_DEF e
   * costruisce dinamicamente il body del modale.
   */
  const InfoModal = (function () {
    let backdrop, modal, titleEl, eyebrowEl, bodyEl;
    let isOpen = false;

    function init() {
      backdrop = document.getElementById("info-modal-backdrop");
      modal = document.getElementById("info-modal");
      titleEl = document.getElementById("info-modal-title");
      eyebrowEl = document.getElementById("info-modal-eyebrow");
      bodyEl = document.getElementById("info-modal-body");
      if (!backdrop) return;

      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) close();
      });
      document.getElementById("info-modal-close").addEventListener("click", close);
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && isOpen) close();
      });

      // Delegate clicks on any [data-info-id]
      document.body.addEventListener("click", (e) => {
        const target = e.target.closest("[data-info-id]");
        if (!target) return;
        // Evita interferenze con bottoni interni a card (es. "→ Tab 3")
        if (e.target.closest("button,a,input,select,textarea")) return;
        // Evita doppio fire se è già un info-icon contenuto
        const id = target.getAttribute("data-info-id");
        if (id) {
          e.preventDefault();
          open(id);
        }
      });
    }

    /** Risolve una definizione a partire da una key composta "tipo:nome". */
    function resolve(infoId) {
      if (!infoId || !window.INFO_DEF) return null;
      const [type, key] = String(infoId).split(":");
      const root = window.INFO_DEF[type];
      if (!root) return null;
      const def = root[key];
      if (typeof def === "function") return null; // suggestionDetail usa altro path
      return def ? { ...def, _type: type } : null;
    }

    function open(infoId, customDef) {
      const def = customDef || resolve(infoId);
      if (!def) {
        // Definizione mancante: messaggio neutro
        renderMissing(infoId);
      } else {
        renderDef(def, infoId);
      }
      backdrop.classList.add("open");
      backdrop.setAttribute("aria-hidden", "false");
      isOpen = true;
    }

    function close() {
      if (!backdrop) return;
      backdrop.classList.remove("open");
      backdrop.setAttribute("aria-hidden", "true");
      isOpen = false;
    }

    function eyebrowForType(t) {
      return {
        kpi: "KPI",
        chart: "Grafico",
        table: "Tabella",
        section: "Sezione",
        suggestion: "Suggerimento",
        opportunity: "Opportunità",
      }[t] || "Spiegazione";
    }

    function renderDef(def, infoId) {
      eyebrowEl.textContent = eyebrowForType(def._type || (infoId || "").split(":")[0]);
      titleEl.textContent = def.title || "Spiegazione";
      const sections = [];

      if (def.description) {
        sections.push(`<div class="info-section"><h4>Descrizione</h4><p>${nl2br(escapeHtml(def.description))}</p></div>`);
      }
      if (def.calculation) {
        sections.push(`<div class="info-section"><h4>Metodo di calcolo</h4><p>${nl2br(escapeHtml(def.calculation))}</p></div>`);
      }
      if (def.formula) {
        sections.push(`<div class="info-section"><h4>Formula</h4><pre>${escapeHtml(def.formula)}</pre></div>`);
      }
      if (def.variables && def.variables.length) {
        const tags = def.variables.map(v => `<span class="info-tag">${escapeHtml(v)}</span>`).join("");
        sections.push(`<div class="info-section"><h4>Variabili utilizzate</h4><div>${tags}</div></div>`);
      }
      if (def.assumptions) {
        sections.push(`<div class="info-section"><h4>Assunzioni</h4><p>${nl2br(escapeHtml(def.assumptions))}</p></div>`);
      }
      if (def.managerialInterpretation) {
        sections.push(`<div class="info-section"><h4>Interpretazione manageriale</h4><p>${nl2br(escapeHtml(def.managerialInterpretation))}</p></div>`);
      }
      if (def.suggestedActions && def.suggestedActions.length) {
        const items = def.suggestedActions.map(a => `<li>${nl2br(escapeHtml(a))}</li>`).join("");
        sections.push(`<div class="info-section"><h4>Azioni suggerite</h4><ul>${items}</ul></div>`);
      }
      if (def.notes) {
        sections.push(`<div class="info-section"><h4>Note</h4><p>${nl2br(escapeHtml(def.notes))}</p></div>`);
      }
      bodyEl.innerHTML = sections.join("") ||
        `<div class="info-section"><p>Spiegazione non ancora disponibile per questo elemento.</p></div>`;
    }

    function renderMissing(infoId) {
      eyebrowEl.textContent = "Spiegazione";
      titleEl.textContent = "Definizione non disponibile";
      bodyEl.innerHTML = `<div class="info-section"><p>Per l'elemento <code>${escapeHtml(infoId || "(unknown)")}</code> non è ancora stata registrata una scheda esplicativa. Questo KPI è calcolato utilizzando le colonne disponibili nel file. Alcune variabili teoricamente utili non sono presenti nel dataset.</p></div>`;
    }

    function escapeHtml(s) {
      return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    }
    function nl2br(s) {
      return s.replace(/\n/g, "<br/>");
    }

    return { init, open, close, _resolve: resolve };
  })();
  window.InfoModal = InfoModal;

  // ===================================================================
  // ========================================================
  // Agent · motore chat conversazionale composito (anti-template)
  // ========================================================
  // ===================================================================
  /**
   * Sparring partner commerciale CIB. NON è un LLM ma una macchina
   * di composizione di risposte che evita strutture template-fisse.
   *
   * Architettura:
   *  - detectIntents(msg, history) -> [{ intent, weight, slots }]
   *      Più intent possono essere riconosciuti contemporaneamente
   *      (es. "scrivimi mail aggressiva per il CFO" = mail + tone:aggressive + ruolo:CFO).
   *
   *  - compose(intents, ctx, msg, state, history) -> { html, stateDelta, didUpdateStrategy }
   *      Ogni risposta è costruita assemblando:
   *      1) opener variato (pool random, niente ripetizioni a breve termine)
   *      2) body sostanziale (numeri dinamici dal contesto, non stringhe pre-compilate)
   *      3) recommendation operativa
   *      4) closing question (opzionale, ~50% delle volte)
   *      Ogni componente attinge a un pool di variazioni così la stessa
   *      domanda riformulata produce risposte sintatticamente diverse.
   *
   *  - Memoria conversazionale: lo state contiene tone, focusProducts,
   *    excludeComplex, outputRequests, topicsCovered (intent passati),
   *    lastOpeners (per evitare ripetere lo stesso opener).
   *
   * COLLEGAMENTO LLM FUTURO:
   *   La funzione compose() può essere sostituita 1:1 con una chiamata fetch
   *   a un endpoint /api/{client|portfolio}-strategy-chat passando msg,
   *   history e ctx. Il system prompt è in window.Agent.SYSTEM_PROMPTS.
   *   La parte di update strategia post-chat (stateDelta) resta lato client.
   */
  const Agent = (function () {
    "use strict";

    const SYSTEM_PROMPTS = {
      client:
        "Sei un agente commerciale CIB specializzato in prodotti FX e GTB. Aiuti il Relationship Manager a migliorare il RORAC del cliente selezionato. Rispondi come uno sparring partner commerciale esperto. Usa solo i dati disponibili nella dashboard. Non inventare dati mancanti. Se un dato non è disponibile, dichiaralo chiaramente. Proponi azioni concrete, prioritarie, commercialmente realistiche. Ogni risposta deve poter aggiornare la strategia commerciale post-chat.",
      portfolio:
        "Sei un agente commerciale CIB specializzato in gestione di portafogli Corporate, prodotti FX e GTB. Aiuti il Relationship Manager a migliorare performance, penetrazione FX e RORAC del suo portafoglio. Rispondi come uno sparring partner commerciale esperto. Usa solo i dati disponibili nella dashboard. Non inventare dati mancanti. Se un dato non è disponibile, dichiaralo. Proponi azioni concrete, prioritarie, realistiche. Ogni risposta deve poter aggiornare la strategia portafoglio post-chat.",
    };

    // ========================================================
    // Pool di componenti linguistici
    // ========================================================
    const OPENERS = {
      neutral: [
        "Allora,",
        "Vediamo.",
        "Ok, ragioniamoci.",
        "Guardando i numeri,",
        "Ti rispondo guardando i dati.",
        "Ottima domanda.",
        "Vediamo cosa dicono i dati.",
        "Mi piace la domanda.",
        "Risposta breve:",
        "Provo a darti un punto di vista.",
        "Riassumo come la vedo.",
        "Punto di vista dei dati:",
      ],
      aggressive: [
        "Andiamo sul concreto.",
        "Senza giri di parole:",
        "Direttamente:",
        "Se vuoi fare il numero, ecco la rotta.",
        "Spingere si può, te lo dico subito.",
        "Vado dritto al punto.",
      ],
      conservative: [
        "Procediamo con calma.",
        "Vado prudente.",
        "Con cautela:",
        "Senza forzare la mano:",
        "Approccio difensivo:",
        "Tenendo basso il rischio:",
      ],
      quickwin: [
        "Ti elenco solo cose veloci.",
        "Quick win:",
        "Cose che parti subito:",
        "Roba di 2 settimane:",
        "Azioni rapide:",
      ],
      caution: [
        "Attenzione, qui c'è un caveat.",
        "Occhio a una cosa:",
        "Ti segnalo un rischio:",
        "Mi fermo un momento:",
      ],
    };

    const CONNECTIVES = [
      "Quindi", "Detto questo", "Per cui", "Da qui", "Insomma",
      "Risultato", "Morale", "In pratica", "La mossa è", "Operativamente",
    ];

    const CLOSINGS = {
      open_question: [
        "Vuoi che entriamo nel dettaglio?",
        "Posso espandere su una di queste?",
        "Ti torna come direzione?",
        "Procediamo su questa rotta?",
        "Preferisci un altro angolo?",
        "Ti preparo qualcosa di più operativo?",
        "Vuoi che lo trasformi in mail/script?",
        "Te lo riformulo in modo più sintetico?",
        "Ti elenco i clienti coinvolti uno per uno?",
      ],
      affirmative: [
        "Procedi.",
        "È la direzione giusta.",
        "Su questo non avrei dubbi.",
        "Mossa solida.",
      ],
      empty: [""],
    };

    // ========================================================
    // Util
    // ========================================================
    const rnd = arr => arr[Math.floor(Math.random() * arr.length)];
    /** sceglie un elemento dal pool che NON sia stato usato negli ultimi N (state.lastOpeners) */
    function pickFresh(pool, recent, n = 3) {
      const fresh = pool.filter(x => !recent.includes(x));
      const choice = fresh.length > 0 ? rnd(fresh) : rnd(pool);
      recent.unshift(choice);
      while (recent.length > n) recent.pop();
      return choice;
    }
    function escapeHtml(s) {
      return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    }
    function md(s) {
      // mini markdown → HTML safe
      let h = escapeHtml(s)
        .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
        .replace(/__(.+?)__/g, "<b>$1</b>")
        .replace(/`([^`]+)`/g, '<code class="bg-ink-50 px-1 rounded">$1</code>');
      const lines = h.split("\n");
      const out = []; let inUl = false;
      for (const ln of lines) {
        const isBullet = /^\s*(?:[-•])\s+/.test(ln);
        if (isBullet) {
          if (!inUl) { out.push("<ul>"); inUl = true; }
          out.push(`<li>${ln.replace(/^\s*[-•]\s+/, "")}</li>`);
        } else {
          if (inUl) { out.push("</ul>"); inUl = false; }
          out.push(ln);
        }
      }
      if (inUl) out.push("</ul>");
      return out.join("<br/>").replace(/<br\/>\s*<ul>/g, "<ul>").replace(/<\/ul>\s*<br\/>/g, "</ul>");
    }
    function missingPill(label) {
      return `<span class="missing-data-pill">dato non disponibile</span><span class="text-ink-400 text-[11px]"> ${escapeHtml(label)}</span>`;
    }
    function chooseOpener(state) {
      const recent = (state.lastOpeners = state.lastOpeners || []);
      let pool;
      if (state.tone === "aggressive") pool = [...OPENERS.aggressive, ...OPENERS.neutral.slice(0, 4)];
      else if (state.tone === "conservative") pool = [...OPENERS.conservative, ...OPENERS.neutral.slice(0, 4)];
      else if (state.tone === "quickwin") pool = [...OPENERS.quickwin, ...OPENERS.neutral.slice(0, 4)];
      else pool = OPENERS.neutral;
      return pickFresh(pool, recent, 4);
    }
    function chooseClosing(state, alwaysQuestion = false) {
      const recent = (state.lastClosings = state.lastClosings || []);
      const r = Math.random();
      if (alwaysQuestion || r < 0.55) return pickFresh(CLOSINGS.open_question, recent, 4);
      if (r < 0.75) return pickFresh(CLOSINGS.affirmative, recent, 3);
      return "";
    }
    function refToPast(state) {
      // Se in passato il tono è stato impostato, ne fa un mini riferimento
      const past = state.topicsCovered || [];
      if (state.tone === "conservative" && !state._refdConservative && past.length > 1) {
        state._refdConservative = true;
        return rnd([
          "Coerente con il tono prudente che mi hai chiesto,",
          "Restando nel profilo conservativo:",
          "Tenendo l'approccio low-risk che hai indicato:",
        ]);
      }
      if (state.tone === "aggressive" && !state._refdAggressive && past.length > 1) {
        state._refdAggressive = true;
        return rnd([
          "Sulla linea aggressiva che hai indicato,",
          "In ottica spinta:",
          "Con la pressione che vuoi mettere:",
        ]);
      }
      if (state.focusProducts && state.focusProducts.length === 1 && !state._refdFocus) {
        state._refdFocus = true;
        const p = state.focusProducts[0].toUpperCase();
        return rnd([
          `Dato che vuoi restare su ${p},`,
          `Tenendo il focus su ${p},`,
          `Con la lente solo su ${p},`,
        ]);
      }
      return "";
    }

    // ========================================================
    // Default state
    // ========================================================
    function defaultState() {
      return {
        tone: "default",
        focusProducts: [],
        excludeComplex: false,
        outputRequests: [],
        topicsCovered: [],
        lastOpeners: [],
        lastClosings: [],
        questionCount: 0,
      };
    }

    // ========================================================
    // Intent detection
    // ========================================================
    /**
     * Riconosce uno o più intent dal messaggio.
     * Restituisce array di intent objects. L'ordine è priorità.
     */
    function detectIntents(msg, state, mode) {
      const lc = (msg || "").toLowerCase();
      const intents = [];

      // ---- tone / mood (modificano lo state, ma non sono intent finali da soli) ----
      const toneMatches = [];
      if (/(conservativ|prudent|sicur|basso rischio|low.?risk|niente.?rischio|cautel)/i.test(lc)) toneMatches.push("conservative");
      if (/(aggressiv|spinta|massim|full.?cross|tirare|spingere)/i.test(lc)) toneMatches.push("aggressive");
      if (/(quick.?win|veloce|rapid|subito|in.?fretta|2.?settimane)/i.test(lc)) toneMatches.push("quickwin");
      if (/(rorac|margin|reddit)/i.test(lc)) toneMatches.push("focus_rorac");

      // ---- product focus ----
      if (/forward|fwd|hedging/i.test(lc) && !/(meno.?forward|no.?forward|niente.?forward)/i.test(lc)) {
        if (!state.focusProducts.includes("forward")) state.focusProducts.push("forward");
      }
      if (/\bspot\b/i.test(lc) && !/no.?spot|niente.?spot/i.test(lc)) {
        if (!state.focusProducts.includes("spot")) state.focusProducts.push("spot");
      }
      if (/\bswap\b|fxs/i.test(lc)) {
        if (!state.focusProducts.includes("swap")) state.focusProducts.push("swap");
      }
      if (/(opzioni|tarf|collar|strutturat|barrier)/i.test(lc) && !/(no.?opzioni|niente.?opzion|esclud.*opzion|meno.?opzion)/i.test(lc)) {
        if (!state.focusProducts.includes("options")) state.focusProducts.push("options");
      }
      if (/(no.?opzioni|niente.?opzion|esclud.*opzion|niente.?strutturat|non.?vuole.?prodott.?compless|senza.?compless|più.?sempl)/i.test(lc)) {
        state.excludeComplex = true;
        state.focusProducts = state.focusProducts.filter(x => x !== "options");
      }

      // Apply tone modifications to state
      toneMatches.forEach(t => {
        if (t === "conservative") state.tone = "conservative";
        if (t === "aggressive") state.tone = "aggressive";
        if (t === "quickwin") state.tone = "quickwin";
        if (t === "focus_rorac") { /* keep current tone, just adds focus */ }
      });

      // ---- output requests ----
      if (/(mail|email|e-mail|scriv.*mail|scriv.*email|messaggio.*scritto)/i.test(lc)) {
        intents.push({ intent: "compose_mail", weight: 0.95 });
        if (!state.outputRequests.includes("mail")) state.outputRequests.push("mail");
      }
      if (/(script.*call|script.*chiamat|telefonat.*comm|telefonata|chiamat.*comm)/i.test(lc)) {
        intents.push({ intent: "compose_script", weight: 0.9 });
        if (!state.outputRequests.includes("script")) state.outputRequests.push("script");
      }
      if (/(meeting|incontro|prepar.*riunion|prepar.*meeting|preparami.*incontr)/i.test(lc)) {
        intents.push({ intent: "prepare_meeting", weight: 0.85 });
        if (!state.outputRequests.includes("meeting")) state.outputRequests.push("meeting");
      }
      if (/(agenda|piano.*giorni|piano.*settimana|prossim.*giorni|prossim.*settimana|giorno per giorno)/i.test(lc)) {
        intents.push({ intent: "agenda", weight: 0.95 });
      }
      if (/(follow.?up|follow up.*30|piano.*follow)/i.test(lc)) {
        intents.push({ intent: "followup_plan", weight: 0.9 });
      }
      if (/(mail.*responsabile|mail.*capo|mail.*supervisore|mail.*manager|mail.*head)/i.test(lc)) {
        intents.push({ intent: "internal_mail", weight: 0.92 });
      }

      // ---- Portfolio-specific intents ----
      if (mode === "portfolio") {
        if (/(10.?client|dieci.?client|client.*da.?chiam|client.*chiamar|client.?settimana|chi devo chiama)/i.test(lc)) {
          intents.push({ intent: "p_call_list", weight: 0.95 });
        }
        if (/(confronto.*altri.?rm|altri.?rm|vs.?rm|come mi confronto|vs media|peggior.*media|sotto media|dove sono peggio)/i.test(lc)) {
          intents.push({ intent: "p_vs_rm", weight: 0.9 });
        }
        if (/(soldi.?sul.?tavolo|denaro.?lasciato|opport.*persa|value at stake|tavolo)/i.test(lc)) {
          intents.push({ intent: "p_money_on_table", weight: 0.9 });
        }
        if (/(campagna.?(fx|forward)|piano.*campagna|preparami.*campagna)/i.test(lc)) {
          intents.push({ intent: "p_campaign", weight: 0.9, slots: { product: /forward|fwd/.test(lc) ? "forward" : (/spot/.test(lc) ? "spot" : "fx") } });
        }
        if (/(ridurre.*concentr|diversific|concentrazione.?portaf|meno.?concentrat)/i.test(lc)) {
          intents.push({ intent: "p_reduce_concentration", weight: 0.85 });
        }
        if (/(cluster.*aggred|quale cluster|cluster.?prior)/i.test(lc)) {
          intents.push({ intent: "p_top_cluster", weight: 0.8 });
        }
        if (/(client.*potenz|client.*alto.?potenz|più.?potenz|client.?più.?promet)/i.test(lc)) {
          intents.push({ intent: "p_high_potential", weight: 0.85 });
        }
        if (/(client.?sottopenetrat|piano.?sottopenetrat|sottopenetrat)/i.test(lc)) {
          intents.push({ intent: "p_underpenetrated", weight: 0.82 });
        }
      }

      // ---- Client-specific intents ----
      if (mode === "client") {
        if (/(quale prodott|prodott.*propor|propor.*per primo|cosa propon|prodott.*adatto)/i.test(lc)) {
          intents.push({ intent: "c_product_first", weight: 0.9 });
        }
        if (/(perché.*sottopenetrat|perche.*sotto|perch.*non.?svilupp)/i.test(lc)) {
          intents.push({ intent: "c_why_underpenetrated", weight: 0.85 });
        }
        if (/(peer|stesso settore|chi stai confront|quali peer|confront)/i.test(lc)) {
          intents.push({ intent: "c_peers", weight: 0.8 });
        }
        if (/(domani|oggi|imm.*azione|azione concret|cosa faccio|next best action)/i.test(lc)) {
          intents.push({ intent: "c_next_action", weight: 0.85 });
        }
        if (/(evidenze|argoment|convincere|motivo|razionale)/i.test(lc)) {
          intents.push({ intent: "c_evidence_pitch", weight: 0.8 });
        }
      }

      // ---- Shared intents ----
      if (/(dati mancan|cosa manca|piu precis|dati non.*disponi|info mancante|che dato.*serv)/i.test(lc)) {
        intents.push({ intent: "missing_data", weight: 0.9 });
      }
      if (/(riformul|più.?sintet|sinteti|riassum|breve|sintetizza|più.?corto)/i.test(lc)) {
        intents.push({ intent: "reformulate", weight: 0.85 });
      }
      if (/(perché|spiegami|spiega.*scelta|razionale.*scelta|chiarisci)/i.test(lc)) {
        intents.push({ intent: "explain_choice", weight: 0.5 });
      }
      if (/^(grazie|perfetto|ok grazie|bene grazie|ottimo grazie)$/i.test(lc.trim())) {
        intents.push({ intent: "thanks", weight: 1 });
      }

      // ---- Tone-only intents (richiede ricalibratura senza altri output) ----
      const isToneOnly = toneMatches.length > 0 && intents.length === 0;
      if (isToneOnly) {
        intents.push({ intent: "recalibrate", weight: 0.9 });
      }

      // ---- Fallback ----
      if (intents.length === 0) {
        intents.push({ intent: "free_dialogue", weight: 0.5 });
      }

      // Marca il topic come coperto
      intents.forEach(i => {
        if (!state.topicsCovered.includes(i.intent)) state.topicsCovered.push(i.intent);
      });

      return intents;
    }

    // ========================================================
    // Handlers per intent (mode CLIENT)
    // ========================================================
    function clientName(ctx) { return ctx.client?.id_cliente || "il cliente"; }
    function valOrMissing(v, label, formatter = (x) => x) {
      if (v == null || (typeof v === "number" && !isFinite(v))) return missingPill(label);
      return formatter(v);
    }

    const clientHandlers = {
      c_product_first(ctx, state) {
        const sugg = filterSuggestionsByState(ctx.suggestions || [], state);
        if (!sugg.length) {
          return `Sul portafoglio attuale di <b>${escapeHtml(clientName(ctx))}</b> non ho identificato prodotti con priorità alta. Ti propongo di partire da una discovery call: ${rnd(["capire cash management, valute prevalenti, frequenza pagamenti esteri", "qualificare bisogni FX e GTB", "mappare i flussi cross-border per valuta"])}.`;
        }
        const s = sugg[0];
        const cli = ctx.client;
        const lines = [];
        lines.push(`Per <b>${escapeHtml(cli.id_cliente)}</b> partirei da <b>${escapeHtml(s.titolo)}</b> (prodotto: ${escapeHtml(s.prodotto)}).`);
        const reasonBits = [];
        if (cli.cross_border > 0) reasonBits.push(`flussi cross-border di ${fmt.eurC(cli.cross_border)}`);
        if (cli.num_prodotti_fx === 0) reasonBits.push("nessun prodotto FX attivo (cliente greenfield)");
        else if (cli.num_prodotti_fx === 1) reasonBits.push(`solo ${cli.num_prodotti_fx} prodotto FX attivo`);
        if (cli.copertura_crossborder != null && cli.copertura_crossborder < 30) reasonBits.push(`copertura cambio ${fmt.pct(cli.copertura_crossborder)} (mediana peer ~${fmt.pct(ctx.bench?.peerStat?.cov?.med || 30)})`);
        if (reasonBits.length) lines.push(`Razionale: ${reasonBits.join(", ")}.`);
        lines.push(`Impatto stimato: <b>${escapeHtml(s.impattoRorac)}</b> di RORAC, effort ${escapeHtml(s.effort).toLowerCase()}.`);
        lines.push(`<i>Next:</i> ${escapeHtml(s.prossimaAzione)}`);
        return lines.join("\n");
      },

      c_why_underpenetrated(ctx, state) {
        const cli = ctx.client; const bench = ctx.bench;
        const reasons = [];
        if ((cli.cross_border || 0) > 0 && !cli.ha_fwd) reasons.push(`ha cross-border per ${fmt.eurC(cli.cross_border)} ma <b>nessun FX Forward attivo</b>`);
        if (cli.copertura_crossborder != null && cli.copertura_crossborder < 20) reasons.push(`copertura cambio appena ${fmt.pct(cli.copertura_crossborder)} (peer ~${fmt.pct(bench?.peerStat?.cov?.med || 25)})`);
        if (cli.num_prodotti_fx === 0) reasons.push("è greenfield: nessun prodotto FX attivato");
        else if (cli.num_prodotti_fx === 1 && cli.ha_spot) reasons.push("opera solo spot (mancano forward/swap)");
        if ((cli.trigger_attivi || []).includes("GAP-04")) reasons.push("trigger <b>GAP-04</b>: opera FX con banche concorrenti");
        if ((cli.trg_totali || 0) >= 6) reasons.push(`${cli.trg_totali} trigger commerciali attivi non ancora monetizzati`);
        if (!reasons.length) reasons.push("rispetto ai peer non risulta particolarmente sottopenetrato — il radar in sezione B mostra solo lievi gap");
        const opener = chooseOpener(state);
        const main = reasons.length === 1
          ? `Il motivo principale è uno solo: ${reasons[0]}.`
          : `Più fattori: ${reasons.slice(0, 4).map(r => `(${reasons.indexOf(r)+1}) ${r}`).join("; ")}.`;
        return `${opener} ${main}`;
      },

      c_peers(ctx) {
        const cli = ctx.client; const bench = ctx.bench;
        if (!bench) return missingPill("benchmark peer del cliente");
        const peerInfo = [
          `<b>Settore</b>: ${escapeHtml(cli.industry || "n/d")}`,
          `<b>Fascia fatturato</b>: ${escapeHtml(cli.fascia_pon || "n/d")}`,
          `<b>Numerosità peer</b>: ${bench.n}${bench.n < 10 ? " (filtro rilassato al solo settore — il sottocampione di fascia fatturato era < 10)" : ""}`,
          `<b>Mediana ricavi FX peer</b>: ${fmt.eurC(bench.peerStat.ricavi.med)}`,
          `<b>Mediana N° prodotti FX</b>: ${bench.peerStat.prodotti.med.toFixed(1)}`,
          `<b>Mediana copertura cambio</b>: ${fmt.pct(bench.peerStat.cov.med)}`,
        ];
        return `I peer usati per il confronto:\n- ${peerInfo.join("\n- ")}`;
      },

      c_next_action(ctx, state) {
        const sugg = filterSuggestionsByState(ctx.suggestions || [], state);
        const first = sugg[0];
        const cli = ctx.client;
        if (!first) return `Per ${escapeHtml(cli.id_cliente)} l'azione di domani è una <b>discovery call di 20 minuti</b>: chiedi al CFO valute prevalenti, frequenza pagamenti esteri, copertura attuale. Senza queste 3 info, qualunque proposta sarebbe a indovinare.`;
        return `Per domani mattina: <b>${escapeHtml(first.prossimaAzione)}</b>. Razionale (1 frase): ${escapeHtml(first.razionale)}. Output atteso entro giovedì: ${rnd(["calendario meeting", "primo no/yes dal CFO", "lista valute e flussi"])}.`;
      },

      c_evidence_pitch(ctx) {
        const cli = ctx.client; const bench = ctx.bench;
        const facts = [];
        if ((cli.cross_border || 0) > 0) facts.push(`flussi cross-border <b>${fmt.eurC(cli.cross_border)}</b>`);
        if (cli.num_prodotti_fx === 0) facts.push("nessun prodotto FX attivo");
        else facts.push(`${cli.num_prodotti_fx}/4 prodotti FX attivi (mediana peer ${bench?.peerStat?.prodotti?.med?.toFixed(1) || "n/d"})`);
        if (cli.copertura_crossborder != null) facts.push(`copertura cambio <b>${fmt.pct(cli.copertura_crossborder)}</b>`);
        if (bench && bench.gapRicavi > 0) facts.push(`gap ricavi FX vs peer <b>${fmt.eurC(bench.gapRicavi)}</b>`);
        if (ctx.cashFlow) facts.push(`${(ctx.cashFlow.rows || []).filter(x => x.category === "Estero / Cross-Border").length} movimenti cross-border osservati a estratto conto`);
        if (!facts.length) facts.push(missingPill("evidenze sufficienti — serve qualificare bisogni in discovery"));
        return `<b>Evidenze da usare</b> in pitch su ${escapeHtml(cli.id_cliente)}:\n- ${facts.join("\n- ")}`;
      },

      compose_mail(ctx, state) {
        const cli = ctx.client; const bench = ctx.bench;
        const sugg = filterSuggestionsByState(ctx.suggestions || [], state);
        const first = sugg[0];
        const toneOpener = {
          conservative: "in un'ottica prudente di gestione del rischio cambio",
          aggressive: "con un piano articolato per cogliere appieno l'opportunità",
          quickwin: "con focus su azioni rapide a basso impatto operativo",
        }[state.tone] || "in linea con il vostro profilo operativo";
        const fwdOnly = state.focusProducts.length === 1 && state.focusProducts[0] === "forward";
        const productSentence = fwdOnly
          ? "una strategia di copertura cambio basata su FX Forward, evitando strutturati complessi."
          : first ? `<b>${escapeHtml(first.titolo)}</b>: ${escapeHtml(first.razionale)}` : "una review completa della relazione FX.";

        const subj = rnd([
          `Proposta partnership FX – ${escapeHtml(cli.industry || "vostro settore")}`,
          `Punto su relazione FX – ${escapeHtml(cli.id_cliente)}`,
          `Spunti operativi su flussi cambio – ${escapeHtml(cli.industry || "vostra area")}`,
        ]);
        const opener = rnd([
          "dall'analisi dei flussi della Vostra azienda emergono evidenze che vorremmo condividere",
          "dal lavoro che stiamo facendo sui clienti del Vostro settore ho notato un paio di temi che credo Vi interessino",
          "approfondendo i dati operativi sulla relazione FX ho individuato spazi di miglioramento concreti",
        ]);
        const body = `<div class="bg-ink-50 border border-ink-100 rounded-lg p-3 mt-1 font-mono text-[12px]" style="white-space:pre-wrap; line-height:1.5"><b>Oggetto:</b> ${subj}\n\nGentile [Nome CFO],\n\n${opener} ${escapeHtml(toneOpener)}:\n\n${cli.cross_border > 0 ? `• flussi cross-border 2025 di ${fmt.eurC(cli.cross_border)}\n` : ""}${(cli.num_prodotti_fx < (bench?.peerStat?.prodotti?.med || 2)) ? `• penetrazione FX limitata (${cli.num_prodotti_fx}/4 prodotti vs mediana peer ${(bench?.peerStat?.prodotti?.med || 0).toFixed(1)})\n` : ""}${bench?.oppStimata > 1000 ? `• opportunità stimata di ${fmt.eurC(bench.oppStimata)}/anno se allineati alla mediana del settore\n` : ""}\nProponiamo ${fwdOnly ? "" : "in particolare "}${productSentence}\n\nSaremmo lieti di approfondire in un incontro di 30 minuti con Lei e il Vostro team Tesoreria.\n\nCordiali saluti,\n[Nome Gestore]\nCorporate &amp; Investment Banking</div>`;
        return `Bozza mail per <b>${escapeHtml(cli.id_cliente)}</b> ${state.tone !== "default" ? `(tono: <i>${state.tone}</i>)` : ""}${fwdOnly ? " · focus FX Forward" : ""}:\n${body}`;
      },

      compose_script(ctx, state) {
        const cli = ctx.client; const bench = ctx.bench;
        const sugg = filterSuggestionsByState(ctx.suggestions || [], state);
        const first = sugg[0];
        const cb = cli.cross_border || 0;
        const covPct = cli.copertura_crossborder != null ? fmt.pct(cli.copertura_crossborder) : "non disponibile";
        const peerCov = fmt.pct(bench?.peerStat?.cov?.med || 25);
        const script = [
          `<b>Apertura (15s)</b>: «Buongiorno, sono [Nome] del CIB di [Banca]. La chiamo perché c'è un punto sui Vostri flussi cambio che volevo discutere con Lei.»`,
          `<b>Hook dato (30s)</b>: «Avete movimentato <b>${fmt.eurC(cb)}</b> in cross-border, ma la copertura cambio è ${covPct} — i peer del settore <i>${escapeHtml(cli.industry || "—")}</i> sono mediamente al <b>${peerCov}</b>.»`,
          `<b>Proposta (60s)</b>: «Volevo proporVi <b>${escapeHtml(first?.prodotto || "una review FX strutturata")}</b>. ${escapeHtml(first?.razionale || "Vi spiego in due punti il razionale.")} L'impatto stimato è di <b>${escapeHtml(first?.impattoRorac || "qualche decimo di RORAC")}</b>, con effort commerciale ${escapeHtml(first?.effort || "moderato").toLowerCase()}.»`,
          `<b>Obiezione tipo "quanto ci costa?"</b>: si tratta di execution su flussi che già fate; non aumenta capitale assorbito in modo significativo.`,
          `<b>Close (15s)</b>: «Le mando un'analisi di 1 pagina entro fine settimana e fissiamo 30 min con il Vostro CFO entro 10 giorni?»`,
        ];
        return `Script di call (~3 min) per <b>${escapeHtml(cli.id_cliente)}</b>:\n- ${script.join("\n- ")}`;
      },

      prepare_meeting(ctx, state) {
        const cli = ctx.client; const bench = ctx.bench;
        const sugg = filterSuggestionsByState(ctx.suggestions || [], state);
        const top3 = sugg.slice(0, 3);
        const checklist = [
          `<b>Apertura (3 min)</b>: come si posiziona ${escapeHtml(cli.id_cliente)} nel settore ${escapeHtml(cli.industry || "—")}.`,
          `<b>Hook dati (5 min)</b>: Fatturato ${fmt.eurC(cli.fatturato)}, cross-border ${fmt.eurC(cli.cross_border)}, ${cli.num_prodotti_fx || 0}/4 prodotti FX (vs mediana peer ${(bench?.peerStat?.prodotti?.med || 0).toFixed(1)}).`,
          `<b>Proposta (10 min)</b>: ` + (top3.length ? top3.map((s, i) => `(${i + 1}) ${escapeHtml(s.titolo)}`).join(" · ") : "discovery dei bisogni FX."),
          `<b>Closing (5 min)</b>: opportunità stimata <b>${fmt.eurC(bench?.oppStimata || 0)}</b>/anno; allineare 1-pager + scheduling kick-off entro 2 settimane.`,
        ];
        return `Checklist meeting con CFO di <b>${escapeHtml(cli.id_cliente)}</b>:\n- ${checklist.join("\n- ")}`;
      },
    };

    // ========================================================
    // Handlers per intent (mode PORTFOLIO)
    // ========================================================
    const portfolioHandlers = {
      p_call_list(ctx, state) {
        const top = (ctx.topClients || []).slice(0, 10);
        if (!top.length) return "Non riesco a estrarre una lista significativa: il portafoglio ha pochi clienti qualificati. " + missingPill("dati di priorità");
        const opener = chooseOpener(state);
        const intro = rnd([
          "Ecco i 10 nomi su cui mettere il telefono.",
          "Lista pronta: questi sono i 10 da chiamare.",
          "Te li ho ordinati per impatto stimato.",
        ]);
        const items = top.map((c, i) =>
          `<b>${i + 1}. ${escapeHtml(c.id_cliente)}</b> · ${escapeHtml(c.industry || "—")} · Fatturato ${fmt.eurC(c.fatturato)} · cluster <i>${escapeHtml(c._cluster)}</i>` +
          (c.cross_border > 0 ? ` · cross-border ${fmt.eurC(c.cross_border)}` : "")
        );
        return `${opener} ${intro}\n- ${items.join("\n- ")}\n${rnd(["Vuoi che ti tiri fuori uno script di call dedicato per i primi 3?", "Te li raggruppo per industry, se preferisci?", "Posso preparare una mail-tipo personalizzabile su questi 10."])}`;
      },

      p_vs_rm(ctx, state) {
        const bench = ctx.bench;
        if (!bench) return missingPill("benchmark RM");
        const opener = chooseOpener(state);
        const punti = [];
        const weak = bench.rows.filter(r => r.higherBetter ? r.gap < 0 : r.gap > 0)
          .sort((a, b) => Math.abs(b.gap / (b.mean || 1)) - Math.abs(a.gap / (a.mean || 1))).slice(0, 3);
        const strong = bench.rows.filter(r => r.higherBetter ? r.gap > 0 : r.gap < 0)
          .sort((a, b) => Math.abs(b.gap / (b.mean || 1)) - Math.abs(a.gap / (a.mean || 1))).slice(0, 2);
        if (strong.length) {
          punti.push(`<b>Dove sei sopra media</b>: ${strong.map(r => `${escapeHtml(r.label)} (gap ${formatGap(r)})`).join(", ")}.`);
        }
        if (weak.length) {
          punti.push(`<b>Dove sei sotto media</b>: ${weak.map(r => `${escapeHtml(r.label)} (gap ${formatGap(r)})`).join(", ")}.`);
        }
        const ranks = bench.rankings;
        const rankParts = [];
        if (ranks.ricavoTotFX) rankParts.push(`Ricavi FX #${ranks.ricavoTotFX.pos}/${ranks.ricavoTotFX.total}`);
        if (ranks.attivipct) rankParts.push(`Penetrazione FX #${ranks.attivipct.pos}/${ranks.attivipct.total}`);
        if (ranks.roracMed) rankParts.push(`RORAC #${ranks.roracMed.pos}/${ranks.roracMed.total}`);
        if (rankParts.length) punti.push(`<b>Posizioni</b>: ${rankParts.join(" · ")}.`);
        const focus = weak[0] ? `Il fronte da attaccare per primo è chiaramente <b>${escapeHtml(weak[0].label)}</b>.` : "Sei sopra media su tutti i KPI principali — concentrati su retention.";
        const closing = chooseClosing(state);
        return `${opener} Ti riassumo il confronto.\n${punti.join("\n")}\n\n${focus}${closing ? " " + closing : ""}`;
      },

      p_money_on_table(ctx, state) {
        const bench = ctx.bench;
        if (!bench) return missingPill("benchmark RM");
        const oppQ = bench.oppTopQuart || 0;
        const oppM = bench.oppMediana || 0;
        const sotto = (ctx.clients || []).filter(c => !c.attivo_fx);
        const dorm = sotto.filter(c => (c.fatturato || 0) > 1e6).length;
        const opener = chooseOpener({ ...state, tone: "aggressive" });
        return `${opener} Stima dei soldi <b>fuori dal tavolo</b> per ${escapeHtml(ctx.rm)}:\n` +
          `- <b>${fmt.eurC(oppQ)}/anno</b> se ti allinei al <b>top quartile</b> RM su Ricavi FX/cliente (target aspirazionale).\n` +
          `- <b>${fmt.eurC(oppM)}/anno</b> nello scenario conservativo (mediana RM).\n` +
          `- <b>${dorm}</b> clienti dormienti con Fatturato > 1M oggi a zero ricavi FX (probabilmente operano FX altrove).\n` +
          `- Realisticamente catturabile in 12 mesi (30-50% del gap top quartile): ~${fmt.eurC(oppQ * 0.4)}.\n\n` +
          rnd([
            "Vuoi che lo trasformi in piano operativo per trimestre?",
            "Ti tiro fuori la lista clienti dietro a questo numero?",
            "Procediamo a costruire la campagna Q1 su questo valore?",
          ]);
      },

      p_campaign(ctx, state, slots) {
        const product = (slots && slots.product) || "fx";
        const productName = product === "forward" ? "FX Forward" : product === "spot" ? "FX Spot" : "FX";
        let targets;
        if (product === "forward") {
          targets = (ctx.clients || []).filter(c => !c.ha_fwd && (c.cross_border || 0) > 0).sort((a, b) => (b.cross_border || 0) - (a.cross_border || 0));
        } else if (product === "spot") {
          targets = (ctx.clients || []).filter(c => !c.ha_spot && (c.fatturato || 0) > 1e6).sort((a, b) => (b.fatturato || 0) - (a.fatturato || 0));
        } else {
          targets = (ctx.clients || []).filter(c => !c.attivo_fx && (c.fatturato || 0) > 1e6).sort((a, b) => (b.fatturato || 0) - (a.fatturato || 0));
        }
        const top10 = targets.slice(0, 10);
        if (!top10.length) return `Nel tuo portafoglio non ci sono target adatti a una campagna ${productName} con criteri rigorosi. Vuoi che allarghi i criteri (es. cross-border > 0 invece di > 500k)?`;
        const cbTot = top10.reduce((s, c) => s + (c.cross_border || 0), 0);
        const opener = chooseOpener(state);
        return `${opener} <b>Campagna ${productName}</b> · target ${top10.length} clienti.\n` +
          `- <b>Razionale</b>: clienti senza ${productName} attivo, con dimensione/operatività rilevante. Cross-border target totale ${fmt.eurC(cbTot)}.\n` +
          `- <b>Top 5 prospect</b>: ${top10.slice(0, 5).map(c => `${escapeHtml(c.id_cliente)} (cb ${fmt.eurC(c.cross_border)})`).join(", ")}.\n` +
          `- <b>Pitch base</b>: «Avete cross-border per X ma nessuna copertura forward → vi proponiamo rolling 3M su valuta principale come test».\n` +
          `- <b>Cadenza consigliata</b>: 3-4 meeting/settimana per 4 settimane.\n` +
          `- <b>KPI di campagna</b>: 25% conversion sui contatti = ${Math.round(top10.length * 0.25)} nuove relazioni ${productName} attive.\n\n` +
          rnd(["Ti scrivo la mail apri-campagna da mandare alla lista?", "Vuoi anche uno script di call per il primo round?", "Posso ordinare la lista per accessibilità (RM-friendliness)?"]);
      },

      p_reduce_concentration(ctx, state) {
        const clients = ctx.clients || [];
        // Concentrazione misurata sui RICAVI FX (= valore portafoglio CIB FX)
        const sorted = clients.slice().sort((a, b) => (b.ricavi_fx || 0) - (a.ricavi_fx || 0));
        const top5 = sorted.filter(c => (c.ricavi_fx || 0) > 0).slice(0, 5);
        const top5Ric = top5.reduce((s, c) => s + (c.ricavi_fx || 0), 0);
        const totRic = clients.reduce((s, c) => s + (c.ricavi_fx || 0), 0);
        const top5Pct = totRic > 0 ? (top5Ric / totRic) * 100 : 0;
        // Mid-tier candidati allo sviluppo: clienti FX-attivi tra il 6° e 25° per Ricavi FX
        // con potenziale Alto/Medio. Se ne pochi, allargo a clienti con cross-border > 0.
        let midSize = sorted.slice(5, 25).filter(c => (c.potenziale === "Alto" || c.potenziale === "Medio")).slice(0, 12);
        if (midSize.length < 5) {
          midSize = sorted.slice(5, 50).filter(c => (c.cross_border || 0) > 0 || (c.potenziale === "Alto" || c.potenziale === "Medio")).slice(0, 12);
        }
        if (top5Pct < 30) return `Buona notizia: il portafoglio FX non è particolarmente concentrato (top 5 contributori = <b>${fmt.pct(top5Pct)}</b> dei Ricavi FX). Non c'è un problema strutturale di concentrazione. Vuoi comunque potenziare il mid-tier per crescere i ricavi FX complessivi?`;
        const opener = chooseOpener({ ...state, tone: "conservative" });
        return `${opener} La concentrazione top 5 sui Ricavi FX è al <b>${fmt.pct(top5Pct)}</b> (€${fmt.eurC(top5Ric)} su €${fmt.eurC(totRic)}). La leva non è ridurre i top (sarebbe controproducente), ma <b>sviluppare il mid-tier</b> per crescere il valore portafoglio.\n` +
          `- <b>Top 5 da difendere</b>: ${top5.slice(0, 5).map(c => escapeHtml(c.id_cliente)).join(", ")}.\n` +
          `- <b>Target mid-tier ad alto potenziale</b>: ${midSize.length} clienti con potenziale Alto/Medio o cross-border attivo.\n` +
          `- <b>Esempi</b>: ${midSize.slice(0, 5).map(c => escapeHtml(c.id_cliente)).join(", ")}.\n` +
          `- <b>Mossa</b>: piano commerciale dedicato — 3 contatti/mese × 6 mesi.\n` +
          `- <b>Effetto atteso</b>: ribilanciamento progressivo, top5 sotto il 40% dei Ricavi FX in 12-18 mesi.\n\n` +
          rnd(["Vuoi che costruisca la pipeline mid-tier come piano scritto?", "Devo includere anche un piano di retention sui top 5 per proteggerli?"]);
      },

      p_top_cluster(ctx, state) {
        if (!ctx.clusters) return missingPill("cluster del portafoglio");
        const cl = ctx.clusters;
        const ranked = Object.entries(cl)
          .map(([name, info]) => ({ name, n: info.clients.length, color: info.color, azione: info.azione }))
          .sort((a, b) => b.n - a.n);
        const opener = chooseOpener(state);
        return `${opener} Il cluster da aggredire per primo dipende dall'orizzonte. Ti dò 2 letture:\n` +
          `- <b>Cluster numericamente più grande</b>: ${escapeHtml(ranked[0].name)} (${ranked[0].n} clienti). Azione: ${escapeHtml(ranked[0].azione)}.\n` +
          `- <b>Cluster con maggior impatto rapido</b>: ${cl["Prioritari FX"]?.clients.length ? "Prioritari FX (" + cl["Prioritari FX"].clients.length + " clienti)" : "Repricing (" + (cl["Repricing"]?.clients.length || 0) + " clienti)"} — questi sono i quick win.\n\n` +
          `Per portare il numero del trimestre punta sul secondo. Per costruire base sostenibile attacca il primo. Cosa è prioritario per te?`;
      },

      p_high_potential(ctx, state) {
        // Clienti ad alto potenziale ordinati per dimensione (Fatturato) come proxy
        // del Ricavi FX potenzialmente attivabile: clienti più grandi con potenziale
        // alto = leve di crescita più rapide del valore portafoglio.
        const hp = (ctx.clients || []).filter(c => (c.potenziale === "Alto") || (c.trg_totali || 0) >= 6).sort((a, b) => (b.fatturato || 0) - (a.fatturato || 0)).slice(0, 10);
        if (!hp.length) return "Nel portafoglio non ci sono clienti con potenziale Alto o ≥6 trigger attivi. " + missingPill("trigger commerciali sufficienti");
        return `Clienti ad <b>alto potenziale</b> di crescita Ricavi FX (top 10 per dimensione, ordinati per Fatturato come proxy del potenziale FX):\n- ` +
          hp.map(c => `${escapeHtml(c.id_cliente)} · ${escapeHtml(c.industry || "—")} · Ricavi FX attuali ${fmt.eurC(c.ricavi_fx)} · Fatturato ${fmt.eurC(c.fatturato)} · ${c.trg_totali || 0} trigger`).join("\n- ");
      },

      p_underpenetrated(ctx, state) {
        // Tra i sottopenetrati (non attivi FX) priorizziamo quelli con maggiori flussi
        // cross-border = bisogno FX più alto = potenziale di Ricavi FX rapidamente attivabile.
        // Fallback a Fatturato se cross-border non disponibile.
        const sotto = (ctx.clients || [])
          .filter(c => !c.attivo_fx)
          .sort((a, b) => {
            const cba = a.cross_border || 0, cbb = b.cross_border || 0;
            if (cba !== cbb) return cbb - cba;
            return (b.fatturato || 0) - (a.fatturato || 0);
          });
        const top = sotto.slice(0, 10);
        if (!top.length) return "Tutti i tuoi clienti sono attivi FX — situazione anomala. " + missingPill("sotto-segmentazione del FX attivo");
        const cbTot = top.reduce((s, c) => s + (c.cross_border || 0), 0);
        return `Piano commerciale sui sottopenetrati FX (${sotto.length} clienti totali, top 10 per cross-border = bisogno FX):\n- ` +
          top.map(c => `${escapeHtml(c.id_cliente)} · cb ${fmt.eurC(c.cross_border)} · Fatturato ${fmt.eurC(c.fatturato)}`).join("\n- ") +
          `\n\nCross-border totale top 10: <b>${fmt.eurC(cbTot)}</b>. Mossa: ${cbTot > 1e7 ? "campagna FX Forward dedicata (ricavi FX potenziali stimati ~" + fmt.eurC(cbTot * 0.0015) + "/anno)" : "discovery uno-a-uno per qualificare bisogni"}.`;
      },

      internal_mail(ctx, state) {
        const bench = ctx.bench;
        const rmName = ctx.rm || "—";
        const totSugg = (ctx.suggestions || []).length;
        return `Bozza mail al responsabile:\n<div class="bg-ink-50 border border-ink-100 rounded-lg p-3 mt-1 font-mono text-[12px]" style="white-space:pre-wrap; line-height:1.5"><b>A:</b> [Responsabile Area CIB]\n<b>Oggetto:</b> Piano portafoglio ${escapeHtml(rmName)} – evidenze e priorità Q1\n\nCiao [Nome],\n\nti aggiorno sul piano del portafoglio:\n\n• Diagnosi: ${bench ? `posizione #${bench.rankings.ricavoTotFX?.pos || "n/d"} su ${bench.rankings.ricavoTotFX?.total || "n/d"} per ricavi FX, con gap su ${bench.rows.filter(r => r.higherBetter && r.gap < 0).slice(0,2).map(r => r.label).join(" e ") || "alcuni KPI"}` : "in costruzione"}.\n• Opportunità a tavolo: ${bench ? fmt.eurC(bench.oppTopQuart) : "TBD"}/anno se ricavi FX/cliente allineati al top quartile RM (scenario conservativo mediana: ${bench ? fmt.eurC(bench.oppMediana) : "TBD"}).\n• Iniziative: ${totSugg} suggerimenti aggregati, di cui 2-3 lanciabili come campagne immediate (FX Forward sui sottopenetrati, repricing su clienti volume-heavy).\n• Pipeline: ${(ctx.topClients || []).length} clienti prioritari già identificati.\n• KPI Q1: + ${bench ? fmt.eurC(bench.oppPortafoglio * 0.2) : "TBD"} di ricavi FX, + 5 nuove relazioni FX Forward attive.\n\nVuoi che ne parliamo nello slot di [giorno]?\n\nGrazie,\n${escapeHtml(rmName)}</div>`;
      },

      agenda(ctx, state) {
        const sugg = (ctx.suggestions || []).slice(0, 5);
        const top = (ctx.topClients || []).slice(0, 10);
        const opener = chooseOpener(state);
        const days = ["Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì"];
        const plan = [];
        const top3 = top.slice(0, 3);
        const top4_6 = top.slice(3, 6);
        const top7_10 = top.slice(6, 10);
        plan.push(`<b>${days[0]}</b> — Preparazione: review fascicoli dei top 3 (${top3.map(c => escapeHtml(c.id_cliente)).join(", ") || "—"}). Stesura pitch + 1-pager.`);
        plan.push(`<b>${days[1]}</b> — Call window: contatto top 3 clienti prioritari. Obiettivo 2 meeting fissati.`);
        plan.push(`<b>${days[2]}</b> — Meeting con top client #1 (slot mattutino) + redazione proposta scritta per top #2 nel pomeriggio.`);
        plan.push(`<b>${days[3]}</b> — Call campagna ${sugg[0]?.cluster || "campagna principale"}: ${top4_6.length} contatti rapidi sui clienti ${top4_6.map(c => escapeHtml(c.id_cliente)).join(", ") || "secondari"}.`);
        plan.push(`<b>${days[4]}</b> — Wrap-up: chiusura mail di follow-up, scheduling settimana successiva. Touch leggero su ${top7_10.length} clienti coda (${top7_10.map(c => escapeHtml(c.id_cliente)).slice(0, 3).join(", ")}…).`);
        return `${opener} Agenda operativa per la prossima settimana (focus campagne attive):\n- ${plan.join("\n- ")}\n\nA fine settimana ti aspetti: <b>2-3 meeting calendarizzati</b>, <b>1 proposta scritta inviata</b>, <b>5 contatti di apertura campagna</b>.`;
      },

      followup_plan(ctx, state) {
        const sugg = (ctx.suggestions || []).slice(0, 3);
        const cliName2 = ctx.mode === "client" ? clientName(ctx) : (ctx.rm || "portafoglio");
        return `Piano follow-up <b>30 giorni</b> su ${escapeHtml(cliName2)}:\n` +
          `- <b>Settimana 1</b>: invio 1-pager + scheduling primo meeting.\n` +
          `- <b>Settimana 2</b>: meeting discovery, capire valute prevalenti, frequenza, copertura attuale.\n` +
          `- <b>Settimana 3</b>: invio proposta scritta su <b>${escapeHtml(sugg[0]?.titolo || sugg[0]?.prodotto || "prodotto principale")}</b>.\n` +
          `- <b>Settimana 4</b>: call di chiusura per primo deal pilota o decisione "no-go" motivata.`;
      },
    };

    function formatGap(row) {
      const v = row.gap;
      const sign = v >= 0 ? "+" : "";
      switch (row.fmt) {
        case "eur": return `${sign}${fmt.eurC(v)}`;
        case "pct": return `${sign}${fmt.pct(v)}`;
        case "permille": return `${sign}${(v * 1000).toFixed(2)}‰`;
        case "num": return `${sign}${fmt.num(v)}`;
        default: return `${sign}${v.toFixed(1)}`;
      }
    }

    // ========================================================
    // Handlers comuni
    // ========================================================
    const sharedHandlers = {
      missing_data(ctx, state) {
        const miss = [];
        if (ctx.mode === "client") {
          const cli = ctx.client; const cf = ctx.cashFlow; const bench = ctx.bench;
          if (cli.rorac_stimato == null) miss.push("RORAC ufficiale del cliente (usiamo proxy)");
          if (cli.copertura_crossborder == null) miss.push("rapporto Copertura / CrossBorder esplicito");
          if (!cf) miss.push("estratto conto Tab 2 (non caricato)");
          if (bench && bench.n < 10) miss.push(`peer group ristretto (${bench.n} elementi)`);
          if (!cli.ricavi_fx && cli.attivo_fx) miss.push("dettaglio ricavi FX per canale");
        } else {
          if (!ctx.bench) miss.push("benchmark RM cross-portfolio");
          if (!ctx.suggestions || !ctx.suggestions.length) miss.push("suggerimenti di portafoglio (criteri troppo stringenti?)");
        }
        if (!miss.length) miss.push("tutti i dati principali sono disponibili");
        return `<b>Cosa manca o è surrogato</b>:\n- ${miss.join("\n- ")}`;
      },

      reformulate(ctx, state) {
        // Sintetizza l'ultima risposta dell'agent
        const sugg = filterSuggestionsByState(ctx.suggestions || [], state);
        const first = sugg[0];
        if (ctx.mode === "client") {
          return `<b>In una riga</b>: ${first ? `propon${state.tone === "aggressive" ? "iamo subito" : "iamo"} <b>${escapeHtml(first.prodotto)}</b> per <b>${escapeHtml(ctx.client.id_cliente)}</b>, impatto ${escapeHtml(first.impattoRorac)}.` : `discovery del cliente, manca info per andare oltre.`}`;
        }
        return `<b>In una riga</b>: ${first ? `lancia <b>${escapeHtml(first.titolo)}</b> (${first.nClienti || "n/d"} clienti coinvolti), prioritari ${first.priorita ? first.priorita.toLowerCase() : "—"}.` : "in costruzione dal portafoglio."}`;
      },

      explain_choice(ctx, state) {
        return `La scelta non è arbitraria: ${rnd([
          "è guidata dai trigger attivi nel file sorgente (rule-based su 80+ flag pre-calcolati nella tabella clienti)",
          "deriva dal confronto numerico con i peer dello stesso settore e fascia di fatturato",
          "incrocia evidenze del cliente con le statistiche aggregate degli altri RM",
          "combina dimensione del cliente (Fatturato), gap operativi (volumi/copertura) e potenziale (trigger commerciali)",
        ])}. Vuoi che ti mostri la formula esatta?`;
      },

      recalibrate(ctx, state) {
        const toneIt = { conservative: "prudente", aggressive: "spinto", quickwin: "quick-win", default: "bilanciato", focus_rorac: "focus RORAC" }[state.tone] || "ricalibrato";
        const focusBit = state.focusProducts.length ? ` con focus ${state.focusProducts.join("/")}` : "";
        const excl = state.excludeComplex ? " (esclusi prodotti complessi)" : "";
        return `Tono <b>${toneIt}</b>${focusBit}${excl} attivato. La strategia post-chat la trovi aggiornata qui sopra. ${rnd(["Vuoi che ti elenchi cosa cambia in concreto?", "Procedo a darti il primo output operativo coerente?", "Ti tiro fuori la lista clienti che il filtro ha selezionato?"])}`;
      },

      thanks(ctx, state) {
        return rnd([
          "Figurati. Quando hai bisogno chiedi pure.",
          "Prego. Se serve approfondire un punto, sono qui.",
          "Quando vuoi. Continuiamo quando hai il prossimo dubbio.",
          "Niente. Buon lavoro, e fammi sapere come va sul cliente.",
        ]);
      },

      free_dialogue(ctx, state, message) {
        // Risposta veramente libera: usa numeri freschi dal contesto
        const opener = chooseOpener(state);
        const lastIntent = state.topicsCovered[state.topicsCovered.length - 2];
        const ref = lastIntent && lastIntent !== "free_dialogue" ? rnd([
          `Riprendo da quello che dicevamo prima.`,
          `Restando sul filo del discorso,`,
          `Considerando dove siamo arrivati,`,
          "",
        ]) : "";

        let body;
        if (ctx.mode === "client") {
          const cli = ctx.client; const bench = ctx.bench;
          const sugg = filterSuggestionsByState(ctx.suggestions || [], state);
          const angle = rnd([
            `${escapeHtml(cli.id_cliente)} è in ${escapeHtml(cli.fascia_pon || "—")}, settore ${escapeHtml(cli.industry || "—")}. ${cli.num_prodotti_fx === 0 ? "Zero prodotti FX attivi: è greenfield." : `${cli.num_prodotti_fx}/4 prodotti FX, c'è spazio per upsell.`}`,
            bench ? `Vs peer dello stesso settore e fascia di fatturato: ${bench.gapRicavi > 0 ? `gap ricavi <b>${fmt.eurC(bench.gapRicavi)}</b>, opportunità a tavolo <b>${fmt.eurC(bench.oppStimata)}</b>` : `cliente sopra mediana, focus retention`}.` : "Bench non disponibile per questo cliente.",
            sugg[0] ? `La mossa più immediata sarebbe <b>${escapeHtml(sugg[0].titolo)}</b> (${escapeHtml(sugg[0].prodotto)}).` : "",
          ].filter(Boolean));
          body = `Hai chiesto: «${escapeHtml(message)}». ${ref} ${angle}`;
        } else {
          const bench = ctx.bench;
          const angle = rnd([
            bench && bench.rankings.ricavoTotFX ? `${escapeHtml(ctx.rm)} è in posizione <b>#${bench.rankings.ricavoTotFX.pos}/${bench.rankings.ricavoTotFX.total}</b> per ricavi FX totali.` : "",
            ctx.clients ? `Il portafoglio ha <b>${ctx.clients.length}</b> clienti, di cui <b>${ctx.clients.filter(c => c.attivo_fx).length}</b> attivi FX.` : "",
            (ctx.suggestions && ctx.suggestions.length) ? `Sono pronte <b>${ctx.suggestions.length}</b> mosse di portafoglio, di cui ${(ctx.suggestions.filter(s => s.priorita === "Alta").length)} a priorità alta.` : "",
          ].filter(Boolean));
          body = `Hai scritto: «${escapeHtml(message)}». ${ref} ${angle}`;
        }

        return `${opener} ${body}\n\n${rnd([
          "Vuoi che ti dia una direzione operativa specifica?",
          "Posso entrare nel dettaglio su un aspetto preciso — quale ti serve?",
          "Riformulami la domanda con un focus (cliente / prodotto / azione) così ti rispondo in modo più puntuale.",
          "Su cosa vuoi che mi concentri: prodotto da spingere, cliente da contattare, mail/script da scrivere?",
        ])}`;
      },
    };

    // ========================================================
    // Suggestion filter (per state)
    // ========================================================
    function filterSuggestionsByState(suggList, state) {
      let out = suggList.slice();
      if (state.excludeComplex) {
        out = out.filter(s => !/opzioni|tarf|collar|strutturat/i.test((s.prodotto || "") + " " + (s.titolo || "")));
      }
      if (state.focusProducts && state.focusProducts.length) {
        const productRx = { forward: /forward|fwd/i, spot: /spot/i, swap: /swap|fxs/i, options: /opzion|tarf|collar/i };
        const boosted = [], others = [];
        out.forEach(s => {
          const matches = state.focusProducts.some(p => productRx[p] && productRx[p].test((s.prodotto || "") + " " + (s.titolo || "")));
          if (matches) boosted.push(s); else others.push(s);
        });
        out = boosted.concat(others);
      }
      if (state.tone === "conservative") {
        out.sort((a, b) => {
          const score = s => (/forward|hedging|cash management|reporting|advisory|cover/i.test((s.prodotto || "") + (s.titolo || "")) ? -1 : 0) - (s.priorita === "Alta" ? 0.5 : 0);
          return score(a) - score(b);
        });
      } else if (state.tone === "aggressive") {
        out.sort((a, b) => {
          const score = s => -parseFloat(String(s.impattoRorac || "0").replace(/[^0-9.,-]/g, "").replace(",", "."));
          return score(a) - score(b);
        });
      } else if (state.tone === "quickwin") {
        out.sort((a, b) => {
          const score = s => (s.effort === "Basso" ? -2 : (s.effort === "Medio" ? 0 : 1)) + (s.priorita === "Alta" ? -1 : 0);
          return score(a) - score(b);
        });
      }
      return out;
    }

    // ========================================================
    // Public API
    // ========================================================
    /**
     * Risponde al messaggio dell'utente.
     * Restituisce { html, didUpdateStrategy }.
     */
    function respond(message, ctx, state, history) {
      state.questionCount = (state.questionCount || 0) + 1;
      const intents = detectIntents(message, state, ctx.mode);
      const handlers = ctx.mode === "client" ? clientHandlers : portfolioHandlers;

      // Eseguo handler per ogni intent rilevato (multi-intent)
      const parts = [];
      for (const it of intents) {
        const h = handlers[it.intent] || sharedHandlers[it.intent];
        if (h) {
          try {
            const out = h(ctx, state, it.slots || {}, message);
            if (out) parts.push(out);
          } catch (e) { console.error("Agent handler error:", it.intent, e); }
        }
      }
      if (parts.length === 0) parts.push(sharedHandlers.free_dialogue(ctx, state, message));

      // Reference al passato (se presente) come prefisso al body
      const past = refToPast(state);
      let body = (past ? past + " " : "") + parts.join("\n\n");
      // Closing question opzionale (50%) — solo se il body è "lungo" e non finisce già con domanda
      if (!/[?]\s*$/.test(body.trim()) && body.length > 220) {
        const cl = chooseClosing(state);
        if (cl) body += "\n\n" + cl;
      }

      return {
        html: md(body),
        didUpdateStrategy: intents.some(i => ["recalibrate", "p_campaign", "p_reduce_concentration", "compose_mail", "compose_script", "agenda", "internal_mail", "p_call_list", "p_underpenetrated", "p_money_on_table", "c_product_first", "prepare_meeting"].includes(i.intent)),
      };
    }

    return {
      respond,
      defaultState,
      filterSuggestionsByState,
      SYSTEM_PROMPTS,
    };
  })();
  window.Agent = Agent;

  // ===================================================================
  // ECharts pool
  // ===================================================================
  const charts = {};
  function getChart(id) {
    const el = document.getElementById(id);
    if (!el) return null;
    if (charts[id]) return charts[id];
    const c = echarts.init(el);
    charts[id] = c;
    return c;
  }
  window.addEventListener("resize", () => Object.values(charts).forEach(c => c.resize()));

  // ===================================================================
  // tab switching
  // ===================================================================
  function activateTab(id) {
    document.querySelectorAll("[data-tab]").forEach(b => {
      const on = b.dataset.tab === id;
      b.classList.toggle("active", on);
      if (b.hasAttribute("role")) b.setAttribute("aria-selected", on ? "true" : "false");
    });
    document.querySelectorAll(".tab-content").forEach(s => s.classList.toggle("hidden", s.id !== `tab-${id}`));
    // su mobile, chiudo la sidebar dopo la selezione
    const sb = document.getElementById("app-sidebar");
    if (sb) sb.classList.remove("mobile-open");
    setTimeout(() => Object.values(charts).forEach(c => c.resize()), 60);
  }
  document.getElementById("tab-nav").addEventListener("click", e => {
    const btn = e.target.closest("[data-tab]");
    if (btn) activateTab(btn.dataset.tab);
  });

  // Sidebar toggle (collapse su desktop, overlay su mobile)
  const sidebarToggle = document.getElementById("sidebar-toggle");
  if (sidebarToggle) {
    sidebarToggle.addEventListener("click", () => {
      const shell = document.getElementById("app-shell");
      const sb = document.getElementById("app-sidebar");
      const isMobile = window.matchMedia("(max-width: 900px)").matches;
      if (isMobile) {
        sb.classList.toggle("mobile-open");
      } else {
        shell.classList.toggle("collapsed");
        setTimeout(() => Object.values(charts).forEach(c => c.resize()), 260);
      }
    });
  }

  // ===================================================================
  // Autocomplete generico
  // ===================================================================
  function attachAutocomplete(inputEl, listEl, source, onPick) {
    let cur = -1; let filtered = [];
    function render() {
      if (!filtered.length) { listEl.classList.add("hidden"); return; }
      listEl.innerHTML = filtered.slice(0, 80).map((item, i) =>
        `<div class="ac-item ${i === cur ? "highlight" : ""}" data-i="${i}">${item}</div>`
      ).join("");
      listEl.classList.remove("hidden");
    }
    inputEl.addEventListener("input", () => {
      const q = inputEl.value.trim().toLowerCase();
      if (q.length < 1) { listEl.classList.add("hidden"); return; }
      filtered = source.filter(s => s.toLowerCase().includes(q));
      cur = -1;
      render();
    });
    inputEl.addEventListener("keydown", e => {
      if (e.key === "ArrowDown") { cur = Math.min(filtered.length - 1, cur + 1); render(); e.preventDefault(); }
      else if (e.key === "ArrowUp") { cur = Math.max(0, cur - 1); render(); e.preventDefault(); }
      else if (e.key === "Enter") {
        if (cur >= 0 && filtered[cur]) {
          inputEl.value = filtered[cur]; listEl.classList.add("hidden");
          onPick && onPick(filtered[cur]); e.preventDefault();
        } else if (filtered[0]) {
          inputEl.value = filtered[0]; listEl.classList.add("hidden");
          onPick && onPick(filtered[0]); e.preventDefault();
        }
      } else if (e.key === "Escape") {
        listEl.classList.add("hidden");
      }
    });
    inputEl.addEventListener("blur", () => setTimeout(() => listEl.classList.add("hidden"), 150));
    listEl.addEventListener("mousedown", e => {
      const el = e.target.closest(".ac-item");
      if (el) {
        const v = filtered[+el.dataset.i];
        inputEl.value = v; listEl.classList.add("hidden");
        onPick && onPick(v);
      }
    });
  }

  // ===================================================================
  // ========================================================
  // TAB 1 · PORTAFOGLIO GESTORE
  // ========================================================
  // ===================================================================
  const tab1 = {
    currentRM: null,
    currentClients: [],
    sortKey: "fatturato",
    sortDir: -1,
    filter: "all",

    init() {
      const data = core.loadClientData();
      if (!data.clients.length) {
        document.getElementById("t1-placeholder").innerHTML =
          `<div class="notice notice-err">Nessun dato in <code>data.js</code>. Eseguire <code>py prepare_data.py</code>.</div>`;
        return;
      }
      document.getElementById("dataset-info").textContent =
        `${fmt.num(data.clients.length)} clienti · ${fmt.num(data.rms.length)} gestori`;

      // Autocomplete
      attachAutocomplete(
        document.getElementById("rm-search"),
        document.getElementById("rm-ac"),
        data.rms,
        (rm) => tab1.load(rm)
      );
      document.getElementById("rm-load-btn").addEventListener("click", () => {
        const v = document.getElementById("rm-search").value.trim();
        if (v) tab1.load(v);
      });
      document.getElementById("rm-random-btn").addEventListener("click", () => {
        // Demo RM significativo: portafoglio con almeno 20 clienti, ≥ 3 attivi FX
        // e ricavi FX > 0 → garantisce KPI/grafici visibili invece di "0".
        let stats = core.computeAllRmStats().filter(x =>
          x.n >= 20 && x.nAttivi >= 3 && x.ricavoTotFX > 0
        );
        if (stats.length === 0) stats = core.computeAllRmStats().filter(x => x.n >= 10 && x.ricavoTotFX > 0);
        if (stats.length === 0) stats = core.computeAllRmStats().filter(x => x.n >= 5);
        const pick = stats[Math.floor(Math.random() * stats.length)];
        const rm = pick ? pick.rm : data.rms[0];
        document.getElementById("rm-search").value = rm;
        tab1.load(rm);
      });

      // Suggestion RM (3 gestori "ricchi": tanti clienti + ricavi FX > 0)
      const allStats = core.computeAllRmStats();
      const big = allStats
        .filter(s => s.ricavoTotFX > 0)
        .sort((a, b) => (b.ricavoTotFX - a.ricavoTotFX))
        .slice(0, 6)
        .map(s => ({ rm: s.rm, n: s.n }));
      ["suggest-rm1", "suggest-rm2", "suggest-rm3"].forEach((id, i) => {
        const el = document.getElementById(id);
        if (big[i]) {
          el.textContent = big[i].rm;
          el.classList.add("cursor-pointer", "underline");
          el.addEventListener("click", () => {
            document.getElementById("rm-search").value = big[i].rm;
            tab1.load(big[i].rm);
          });
        }
      });

      // Table sort handlers
      document.querySelectorAll("#tbl-clients thead th[data-sort]").forEach(th => {
        th.style.cursor = "pointer";
        th.addEventListener("click", () => {
          const k = th.dataset.sort;
          if (tab1.sortKey === k) tab1.sortDir = -tab1.sortDir;
          else { tab1.sortKey = k; tab1.sortDir = -1; }
          tab1.renderTable();
        });
      });
      document.getElementById("tbl-search").addEventListener("input", () => tab1.renderTable());
      document.getElementById("tbl-filter").addEventListener("change", e => {
        tab1.filter = e.target.value;
        tab1.renderTable();
      });
    },

    load(rmName) {
      const clients = core.analyzePortfolioByManager(rmName);
      if (!clients.length) {
        alert(`Nessun cliente per il gestore "${rmName}".`);
        return;
      }
      tab1.currentRM = rmName;
      tab1.currentClients = clients;
      document.getElementById("t1-placeholder").classList.add("hidden");
      document.getElementById("t1-dashboard").classList.remove("hidden");

      // Banner profilo
      document.getElementById("rm-name").textContent = rmName;
      document.getElementById("rm-initials").textContent = fmt.initials(rmName);
      const first = clients[0];
      document.getElementById("rm-uog").textContent = first.unita_territoriale || "—";
      document.getElementById("rm-bu").textContent = first.bu || "—";
      document.getElementById("rm-grm").textContent = `GRM: ${first.grm || "—"}`;
      document.getElementById("rm-country").textContent = first.country || "—";

      // KPIs
      const k = core.calculatePortfolioKPIs(clients);
      const el = id => document.getElementById(id);
      el("kpi-n-clienti").textContent = fmt.num(k.n);
      el("kpi-n-clienti-sub").textContent = `${fmt.num(k.attiviFX)} attivi · ${fmt.num(k.sottoFX)} non-FX`;
      el("kpi-pon-tot").textContent = fmt.eurC(k.ponTotal);
      el("kpi-pon-medio").textContent = fmt.eurC(k.ponMedio);
      el("kpi-pon-medio-sub").textContent = `vs mediana ${fmt.eurC(k.ponMediano)}`;
      el("kpi-pon-med").textContent = fmt.eurC(k.ponMediano);
      el("kpi-c5").textContent = fmt.pct(k.top5pctRev);
      el("kpi-c5-sub").textContent = `primi 5 clienti FX · Fatturato: ${fmt.pct(k.top5pct)}`;
      el("kpi-c10").textContent = fmt.pct(k.top10pctRev);
      el("kpi-c10-sub").textContent = `primi 10 clienti FX · Fatturato: ${fmt.pct(k.top10pct)}`;

      el("kpi-attivi-fx").textContent = fmt.num(k.attiviFX);
      el("kpi-attivi-fx-sub").textContent = fmt.pct(k.attiviFXPct);
      el("kpi-sotto").textContent = fmt.num(k.sottoFX);
      el("kpi-sotto-sub").textContent = fmt.pct(100 - k.attiviFXPct);
      el("kpi-ric-tot").textContent = fmt.eurC(k.ricavoTotFX);
      const deltaSign = k.deltaFX >= 0 ? "+" : "";
      el("kpi-ric-tot-sub").innerHTML = `<span class="${k.deltaFX >= 0 ? "text-intesa-600" : "text-red-600"}">${deltaSign}${fmt.eurC(k.deltaFX)} YoY (${fmt.pct(k.deltaPct)})</span>`;
      el("kpi-ric-med").textContent = fmt.eurC(k.ricavoMedioAttivi);
      el("kpi-rorac").textContent = fmt.pct(k.roracMedio);
      el("kpi-rorac-sub").textContent = `${fmt.num(k.roracBasso)} sotto soglia`;
      el("kpi-rorac-low").textContent = fmt.num(k.roracBasso);

      el("kpi-pot-alto").textContent = fmt.num(k.potAlto);
      el("kpi-pot-medio").textContent = fmt.num(k.potMedio);
      el("kpi-cb").textContent = fmt.eurC(k.cbTotal);
      el("kpi-cb-sub").textContent = `${fmt.num(k.cbAttivi)} clienti`;
      el("kpi-cov").textContent = fmt.pct(k.covMedia);
      el("kpi-marg").textContent = fmt.eurC(k.margineLibero);
      el("kpi-trig").textContent = fmt.num(k.triggerTot);

      // Charts
      tab1.renderChartTop10(clients);
      tab1.renderChartConcentration(clients);   // sostituisce il vecchio Pareto
      tab1.renderChartIndustry(clients);
      tab1.renderChartCluster(clients);
      tab1.renderChartScatter(clients);
      tab1.renderChartHeatmap(clients);
      tab1.renderChartTrend(clients, k);
      tab1.renderChartProdMix(clients);

      // Table
      tab1.renderTable();

      // resize
      setTimeout(() => Object.values(charts).forEach(c => c.resize()), 80);
    },

    renderChartTop10(clients) {
      // Top 10 contributori al valore portafoglio = ordinati per Ricavi FX (non per fatturato).
      // Sono i clienti che il RM deve presidiare per retention.
      const top = core.topByMetric(clients, "ricavi_fx", 10).filter(c => (c.ricavi_fx || 0) > 0);
      const rev = top.slice().reverse();
      const truncate = (s, n) => {
        s = String(s || "—");
        return s.length > n ? s.slice(0, n - 1) + "…" : s;
      };
      const c = getChart("ch-top10");
      c.setOption({
        ...CHART_BASE,
        grid: { left: 12, right: 90, top: 14, bottom: 30, containLabel: true },
        tooltip: { trigger: "axis", formatter: p => {
          const cli = rev[p[0].dataIndex];
          return `<b>${cli.id_cliente}</b><br/>Industry: ${cli.industry || "—"}<br/>Ricavi FX: <b>${fmt.eurC(cli.ricavi_fx)}</b><br/>Fatturato: ${fmt.eurC(cli.fatturato)}`;
        } },
        xAxis: { type: "value", axisLabel: { formatter: v => fmt.eurC(v) }, splitLine: { lineStyle: { color: PALETTE.grid } } },
        yAxis: {
          type: "category",
          data: rev.map(cli => truncate(cli.id_cliente, 16)),
          axisLine: { show: false }, axisTick: { show: false },
          axisLabel: { color: PALETTE.ink, fontSize: 11 },
        },
        series: [{
          type: "bar",
          data: rev.map(cli => cli.ricavi_fx || 0),
          barWidth: "62%",
          itemStyle: {
            color: { type: "linear", x: 0, y: 0, x2: 1, y2: 0, colorStops: [
              { offset: 0, color: PALETTE.primaryDark }, { offset: 1, color: PALETTE.primaryLight },
            ]},
            borderRadius: [0, 8, 8, 0],
          },
          label: { show: true, position: "right", formatter: ({ value }) => fmt.eurC(value), color: PALETTE.ink, fontSize: 11, fontWeight: 600 },
        }],
      });
    },

    /**
     * Grafico "Curva di concentrazione Ricavi FX cumulati".
     *
     * Asse X = numero progressivo di clienti FX-attivi (ordinati per Ricavi FX decrescente).
     * Asse Y = % cumulata dei Ricavi FX totali del portafoglio.
     *
     * Aggiunge:
     *  - markPoint visibile sul punto in cui la curva supera l'80%
     *    (label con coordinate esplicite "X clienti · Y% Ricavi FX");
     *  - markLine orizzontale all'80% (guida visiva);
     *  - frase interpretativa automatica sotto al grafico
     *    (concentrazione alta/media/bassa) basata sulla regola:
     *      - 80% raggiunto con < 20% dei clienti  → alta
     *      - 80% raggiunto con 20-40% dei clienti → media
     *      - 80% raggiunto con > 40% dei clienti  → bassa
     */
    renderChartConcentration(clients) {
      // La concentrazione è calcolata sui RICAVI FX (= valore portafoglio CIB FX),
      // non sul fatturato. Solo i clienti che generano effettivamente ricavi FX
      // entrano nella curva.
      const curve = core.paretoCurve(clients, "ricavi_fx");   // [{ x, id, val, cum }, ...]
      const N = curve.length;
      const totalClients = clients.length;
      const activeClients = N; // clienti con ricavi FX > 0

      // Cliente al quale viene raggiunto/superato l'80%
      const idx80 = curve.findIndex(p => p.cum >= 80);
      const point80 = idx80 >= 0 ? curve[idx80] : (curve[curve.length - 1] || null);

      // Concentrazione = % clienti FX-attivi necessari per coprire l'80% dei ricavi FX
      const pctClienti80 = point80 ? (point80.x / Math.max(activeClients, 1)) * 100 : 0;
      let level, levelClass, levelTxt;
      if (point80 == null || N === 0) {
        level = "n/d"; levelClass = "low"; levelTxt = "Dati insufficienti: nessun cliente con Ricavi FX > 0 nel portafoglio.";
      } else if (pctClienti80 < 20) {
        level = "alta"; levelClass = "high";
        levelTxt = "concentrazione <b>alta</b> sui Ricavi FX: pochi clienti generano la maggior parte del valore. Retention strutturata sui top contributori.";
      } else if (pctClienti80 < 40) {
        level = "media"; levelClass = "medium";
        levelTxt = "concentrazione <b>media</b> sui Ricavi FX: portafoglio bilanciato ma con alcuni contributori chiave da presidiare.";
      } else {
        level = "bassa"; levelClass = "low";
        levelTxt = "concentrazione <b>bassa</b> sui Ricavi FX: portafoglio ben diversificato sul valore FX.";
      }

      const c = getChart("ch-concentration");
      c.setOption({
        ...CHART_BASE,
        grid: { left: 60, right: 30, top: 30, bottom: 50, containLabel: true },
        tooltip: {
          trigger: "axis",
          axisPointer: { type: "cross", lineStyle: { color: PALETTE.primary, opacity: .4 } },
          formatter: (p) => {
            const x = curve[p[0].dataIndex];
            return `<b>Primi ${x.x} clienti FX-attivi</b><br/>` +
                   `Ricavi FX cumulati: <b>${fmt.pct(x.cum)}</b><br/>` +
                   `Ricavi FX cliente: ${fmt.eurC(x.val)}`;
          },
        },
        xAxis: {
          type: "value", min: 1, max: Math.max(N, 1),
          name: "# Clienti FX-attivi (ordinati per Ricavi FX decrescente)",
          nameLocation: "middle", nameGap: 32,
          nameTextStyle: { color: PALETTE.inkLight, fontSize: 11 },
          axisLine: { lineStyle: { color: "#C7CCD6" } },
          splitLine: { lineStyle: { color: PALETTE.grid, type: "dashed" } },
        },
        yAxis: {
          type: "value", min: 0, max: 100,
          name: "Ricavi FX cumulati (%)",
          nameLocation: "middle", nameGap: 45,
          nameTextStyle: { color: PALETTE.inkLight, fontSize: 11 },
          axisLabel: { formatter: "{value}%" },
          splitLine: { lineStyle: { color: PALETTE.grid } },
        },
        series: [{
          type: "line",
          smooth: 0.25,
          showSymbol: false,
          sampling: "lttb",
          data: curve.map(p => [p.x, p.cum]),
          lineStyle: { color: PALETTE.primary, width: 3 },
          areaStyle: {
            color: {
              type: "linear", x: 0, y: 0, x2: 0, y2: 1,
              colorStops: [
                { offset: 0, color: "rgba(0,109,63,0.30)" },
                { offset: 1, color: "rgba(0,109,63,0.02)" },
              ],
            },
          },
          markLine: {
            silent: true,
            symbol: "none",
            lineStyle: { color: PALETTE.danger, type: "dashed", width: 1.5 },
            label: { color: PALETTE.danger, fontWeight: 600, formatter: "Soglia 80%" },
            data: [{ yAxis: 80 }],
          },
          markPoint: point80 ? {
            symbol: "circle", symbolSize: 14,
            itemStyle: { color: PALETTE.gold, borderColor: "#fff", borderWidth: 2, shadowBlur: 6, shadowColor: "rgba(0,0,0,.20)" },
            label: {
              show: true, position: "top", distance: 8,
              backgroundColor: "#FFFFFF",
              borderColor: PALETTE.gold, borderWidth: 1.5, borderRadius: 6,
              padding: [4, 8], color: PALETTE.ink, fontWeight: 700, fontSize: 11,
              formatter: `80% Ricavi FX · ${point80.x} clienti su ${activeClients}`,
            },
            data: [{ coord: [point80.x, point80.cum], name: "80% Ricavi FX" }],
          } : undefined,
        }],
      });

      // Frase interpretativa sotto al grafico
      const narrEl = document.getElementById("ch-concentration-narrative");
      if (narrEl) {
        if (!point80 || N === 0) {
          narrEl.style.display = "none";
        } else {
          narrEl.className = `conc-narrative ${levelClass}`;
          narrEl.style.display = "block";
          narrEl.innerHTML =
            `Il portafoglio raggiunge l'<b>80% dei Ricavi FX</b> con <b>${point80.x} clienti su ${activeClients}</b> FX-attivi ` +
            `(${fmt.pct(pctClienti80)} dei clienti FX-attivi · ${fmt.pct((point80.x / Math.max(totalClients,1)) * 100)} del portafoglio totale). Questo indica una ${levelTxt}`;
        }
      }
    },

    renderChartIndustry(clients) {
      const data = core.distByKey(clients, "industry", 8);
      const rev = data.slice().reverse();
      const truncate = (s, n) => (String(s || "—").length > n ? String(s).slice(0, n - 1) + "…" : String(s || "—"));
      const c = getChart("ch-industry");
      c.setOption({
        ...CHART_BASE,
        tooltip: { trigger: "axis", formatter: p => `<b>${rev[p[0].dataIndex].name}</b><br/>${p[0].value} clienti` },
        grid: { left: 12, right: 50, top: 14, bottom: 30, containLabel: true },
        xAxis: { type: "value", splitLine: { lineStyle: { color: PALETTE.grid } } },
        yAxis: {
          type: "category",
          data: rev.map(d => truncate(d.name, 22)),
          axisLine: { show: false },
          axisLabel: { color: PALETTE.ink, fontSize: 11 },
        },
        series: [{
          type: "bar",
          data: rev.map(d => d.value),
          barWidth: "62%",
          itemStyle: { color: PALETTE.accent, borderRadius: [0, 6, 6, 0] },
          label: { show: true, position: "right", color: PALETTE.ink, fontWeight: 600, fontSize: 11 },
        }],
      });
    },

    renderChartCluster(clients) {
      const data = core.distByKey(clients, "cluster", 8);
      const c = getChart("ch-cluster");
      c.setOption({
        ...CHART_BASE,
        tooltip: { trigger: "item", formatter: "{b}: <b>{c}</b> ({d}%)" },
        legend: {
          orient: "vertical", right: 0, top: "middle",
          textStyle: { color: PALETTE.ink, fontSize: 11 },
          icon: "circle", itemWidth: 10, itemHeight: 10,
        },
        series: [{
          type: "pie",
          radius: ["48%", "75%"],
          center: ["38%", "50%"],
          avoidLabelOverlap: true,
          itemStyle: { borderRadius: 6, borderColor: "#fff", borderWidth: 2 },
          label: { show: true, formatter: "{d}%", fontSize: 11, fontWeight: 600, color: "#fff", position: "inside" },
          labelLine: { show: false },
          data,
        }],
      });
    },

    renderChartScatter(clients) {
      const c = getChart("ch-scatter");
      const series = ["Attivo FX", "Non attivo / sottopenetrato"].map((name, i) => ({
        name, type: "scatter",
        symbolSize: d => Math.min(40, Math.max(6, Math.sqrt(d[2] / 1e6 || 0))),
        data: clients
          .filter(cl => (i === 0 ? cl.attivo_fx : !cl.attivo_fx))
          .map(cl => [
            Math.max(cl.fatturato || 0, 1),
            Math.max(cl.ricavi_fx || 0, 1),
            cl.cross_border || 0,
            cl.id_cliente, cl.industry || "—", cl.potenziale,
          ]),
        itemStyle: { color: i === 0 ? PALETTE.primary : PALETTE.warning, opacity: 0.7 },
      }));
      c.setOption({
        ...CHART_BASE,
        grid: { left: 12, right: 24, top: 40, bottom: 52, containLabel: true },
        legend: { top: 4, textStyle: { fontSize: 11 } },
        tooltip: { trigger: "item", formatter: p => {
          const [pon, ric, cb, id, ind, pot] = p.value;
          return `<b>${id}</b><br/>Industry: ${ind}<br/>Fatturato: ${fmt.eurC(pon)}<br/>Ricavi FX: ${fmt.eurC(ric)}<br/>CrossBorder: ${fmt.eurC(cb)}<br/>Potenziale: ${pot}`;
        } },
        xAxis: {
          type: "log", logBase: 10, min: 1,
          name: "Fatturato (€) — scala log", nameLocation: "middle", nameGap: 36,
          nameTextStyle: { color: PALETTE.inkLight, fontSize: 11 },
          axisLabel: { formatter: v => fmt.eurC(v), fontSize: 10 },
          splitLine: { lineStyle: { color: PALETTE.grid } },
        },
        yAxis: {
          type: "log", logBase: 10, min: 1,
          name: "Ricavi FX (€) — scala log", nameLocation: "middle", nameGap: 56,
          nameTextStyle: { color: PALETTE.inkLight, fontSize: 11 },
          axisLabel: { formatter: v => fmt.eurC(v), fontSize: 10 },
          splitLine: { lineStyle: { color: PALETTE.grid } },
        },
        series,
      });
    },

    renderChartHeatmap(clients) {
      const hm = core.heatmapPotPen(clients);
      const max = Math.max(1, ...hm.data.map(d => d[2]));
      const c = getChart("ch-heatmap");
      c.setOption({
        ...CHART_BASE,
        grid: { left: 12, right: 24, top: 28, bottom: 70, containLabel: true },
        tooltip: { position: "top", formatter: p => `${hm.y[p.value[1]]} × ${hm.x[p.value[0]]}<br/><b>${p.value[2]}</b> clienti` },
        xAxis: {
          type: "category", data: hm.x,
          splitArea: { show: true },
          name: "Potenziale commerciale", nameLocation: "middle", nameGap: 28,
          nameTextStyle: { color: PALETTE.inkLight, fontSize: 11 },
          axisLabel: { fontSize: 11, color: PALETTE.ink },
        },
        yAxis: {
          type: "category", data: hm.y,
          splitArea: { show: true },
          name: "Penetrazione FX", nameLocation: "middle", nameGap: 60, nameRotate: 90,
          nameTextStyle: { color: PALETTE.inkLight, fontSize: 11 },
          axisLabel: { fontSize: 11, color: PALETTE.ink },
        },
        visualMap: {
          min: 0, max, calculable: false,
          orient: "horizontal", left: "center", bottom: 4,
          itemWidth: 14, itemHeight: 110,
          textStyle: { color: PALETTE.inkLight, fontSize: 11 },
          inRange: { color: ["#E8F5EE", "#3F955E", "#005931", "#00432A"] },
        },
        series: [{
          type: "heatmap",
          data: hm.data,
          label: { show: true, color: "#0F1421", fontWeight: 700, fontSize: 12,
            formatter: (p) => p.value[2] > 0 ? p.value[2] : "" },
          itemStyle: { borderColor: "#fff", borderWidth: 2 },
          emphasis: { itemStyle: { shadowBlur: 10, shadowColor: "rgba(0,0,0,.2)" } },
        }],
      });
    },

    renderChartTrend(clients, k) {
      const ricPrec = (k.ricavoTotFX || 0) - (k.deltaFX || 0);
      const c = getChart("ch-trend");
      c.setOption({
        ...CHART_BASE,
        grid: { left: 12, right: 30, top: 40, bottom: 30, containLabel: true },
        tooltip: { trigger: "axis", formatter: p => p.map(x => `${x.name}: <b>${fmt.eurC(x.value)}</b>`).join("<br/>") },
        xAxis: {
          type: "category",
          data: ["Anno precedente", "Anno corrente"],
          axisLine: { lineStyle: { color: "#C7CCD6" } },
          axisLabel: { color: PALETTE.ink, fontSize: 11 },
        },
        yAxis: { type: "value", axisLabel: { formatter: v => fmt.eurC(v), fontSize: 10 }, splitLine: { lineStyle: { color: PALETTE.grid } } },
        series: [{
          type: "line", smooth: true,
          areaStyle: { color: { type: "linear", x: 0, y: 0, x2: 0, y2: 1, colorStops: [
            { offset: 0, color: "rgba(0,109,63,0.4)" }, { offset: 1, color: "rgba(0,109,63,0.0)" },
          ] } },
          data: [Math.max(0, ricPrec), k.ricavoTotFX],
          symbolSize: 12,
          lineStyle: { color: PALETTE.primary, width: 3 }, itemStyle: { color: PALETTE.primary, borderColor: "#fff", borderWidth: 2 },
          label: { show: true, formatter: ({ value }) => fmt.eurC(value), position: "top", color: PALETTE.ink, fontWeight: 600, fontSize: 11 },
        }],
      });
    },

    renderChartProdMix(clients) {
      const att = clients.filter(c => c.attivo_fx);
      const mix = [
        { name: "SPOT", value: att.filter(c => c.ha_spot).length },
        { name: "FWD", value: att.filter(c => c.ha_fwd).length },
        { name: "FXS (Swap)", value: att.filter(c => c.ha_fxs).length },
        { name: "DCS", value: att.filter(c => c.ha_dcs).length },
      ];
      const max = Math.max(1, ...mix.map(m => m.value));
      const c = getChart("ch-prodmix");
      c.setOption({
        ...CHART_BASE,
        grid: { left: 12, right: 20, top: 40, bottom: 30, containLabel: true },
        tooltip: { trigger: "axis", formatter: p => `<b>${p[0].name}</b>: ${p[0].value} clienti<br/>${fmt.pct((p[0].value / Math.max(att.length, 1)) * 100)} dei clienti attivi FX` },
        xAxis: { type: "category", data: mix.map(m => m.name), axisLabel: { color: PALETTE.ink, fontSize: 11, fontWeight: 600 } },
        yAxis: { type: "value", max: max * 1.18, splitLine: { lineStyle: { color: PALETTE.grid } } },
        series: [{
          type: "bar",
          data: mix.map((m, i) => ({
            value: m.value,
            itemStyle: {
              color: [PALETTE.primary, PALETTE.primaryLight, PALETTE.accent, PALETTE.info][i],
              borderRadius: [8, 8, 0, 0],
            },
          })),
          barWidth: "50%",
          label: { show: true, position: "top", formatter: ({ value }) => fmt.num(value), fontWeight: 700, color: PALETTE.ink, fontSize: 12 },
        }],
      });
    },

    renderTable() {
      const clients = tab1.currentClients;
      const q = (document.getElementById("tbl-search").value || "").toLowerCase();
      const filter = tab1.filter;
      let rows = clients.slice();
      if (q) {
        rows = rows.filter(c =>
          (c.id_cliente || "").toLowerCase().includes(q) ||
          (c.industry || "").toLowerCase().includes(q) ||
          (c.cluster || "").toLowerCase().includes(q)
        );
      }
      if (filter === "attivi") rows = rows.filter(c => c.attivo_fx);
      else if (filter === "sotto") rows = rows.filter(c => !c.attivo_fx && (c.cross_border || 0) > 0);
      else if (filter === "potenziale") rows = rows.filter(c => c.potenziale === "Alto" || c.potenziale === "Medio");
      else if (filter === "rorac") rows = rows.filter(c => (c.rorac_stimato || 0) > 0 && (c.rorac_stimato || 0) < 10);

      const k = tab1.sortKey, d = tab1.sortDir;
      rows.sort((a, b) => {
        let va = a[k]; let vb = b[k];
        if (va === undefined || va === null) va = "";
        if (vb === undefined || vb === null) vb = "";
        if (typeof va === "number" && typeof vb === "number") return (va - vb) * d;
        return String(va).localeCompare(String(vb)) * d;
      });

      const potBadge = p => ({
        "Alto": '<span class="badge badge-red">Alto</span>',
        "Medio": '<span class="badge badge-amber">Medio</span>',
        "Basso": '<span class="badge badge-blue">Basso</span>',
        "Trascurabile": '<span class="badge badge-grey">Tracc.</span>',
      }[p] || "—");
      const html = rows.slice(0, 200).map(c => `
        <tr>
          <td class="font-mono text-[12px]" title="${c.id_cliente}">${(c.id_cliente || "—").slice(0, 18)}…</td>
          <td>${c.industry || "—"}</td>
          <td><span class="badge badge-grey">${c.cluster || "—"}</span></td>
          <td class="num">${fmt.eurC(c.fatturato)}</td>
          <td class="num">${c.ricavi_fx ? fmt.eurC(c.ricavi_fx) : '<span class="text-ink-300">—</span>'}</td>
          <td class="num">${c.vol_fx ? fmt.eurC(c.vol_fx) : '<span class="text-ink-300">—</span>'}</td>
          <td class="num">${c.num_prodotti_fx || 0}/4</td>
          <td class="num">${c.rorac_stimato != null ? fmt.pct(c.rorac_stimato) : '<span class="text-ink-300">n/a</span>'}</td>
          <td class="num"><span class="badge ${(c.trg_totali || 0) >= 6 ? "badge-red" : (c.trg_totali || 0) >= 3 ? "badge-amber" : "badge-grey"}">${c.trg_totali || 0}</span></td>
          <td>${potBadge(c.potenziale)}</td>
          <td>
            <button class="btn-ghost text-[12px] text-intesa-600 border border-intesa-100 hover:bg-intesa-50" data-cli="${c.id_cliente}">→ Tab 3</button>
          </td>
        </tr>
      `).join("");
      document.querySelector("#tbl-clients tbody").innerHTML = html || `<tr><td colspan="11" class="text-center py-6 text-ink-400">Nessun cliente corrispondente ai filtri.</td></tr>`;
      document.getElementById("tbl-info").textContent = `${rows.length} clienti dopo filtri (mostrati primi ${Math.min(200, rows.length)}).`;

      // Bind row buttons
      document.querySelectorAll("#tbl-clients [data-cli]").forEach(btn => {
        btn.addEventListener("click", () => {
          activateTab("t3");
          document.getElementById("cli-search").value = btn.dataset.cli;
          tab3.load(btn.dataset.cli);
        });
      });
    },
  };

  // ===================================================================
  // ========================================================
  // TAB 2 · CASH FLOW
  // ========================================================
  // ===================================================================
  const tab2 = {
    currentAnalysis: null,

    init() {
      const file = document.getElementById("ec-file");
      const dz = document.getElementById("dropzone");
      dz.addEventListener("dragover", e => { e.preventDefault(); dz.classList.add("border-intesa-500"); });
      dz.addEventListener("dragleave", () => dz.classList.remove("border-intesa-500"));
      dz.addEventListener("drop", e => {
        e.preventDefault(); dz.classList.remove("border-intesa-500");
        const f = e.dataTransfer.files[0]; if (f) tab2.handleFile(f);
      });
      file.addEventListener("change", e => {
        const f = e.target.files[0]; if (f) tab2.handleFile(f);
      });
      document.getElementById("ec-demo-btn").addEventListener("click", () => tab2.loadDemo());
      document.getElementById("ec-clear-btn").addEventListener("click", () => tab2.clear());
    },

    setStatus(html, type = "info") {
      const s = document.getElementById("ec-status");
      s.classList.remove("hidden");
      s.innerHTML = `<div class="notice notice-${type}">${html}</div>`;
    },
    clear() {
      tab2.currentAnalysis = null;
      document.getElementById("t2-placeholder").classList.remove("hidden");
      document.getElementById("t2-dashboard").classList.add("hidden");
      document.getElementById("ec-status").classList.add("hidden");
      document.getElementById("ec-clear-btn").classList.add("hidden");
    },

    handleFile(file) {
      const name = file.name.toLowerCase();
      tab2.setStatus(`Caricamento <b>${file.name}</b>…`, "info");
      if (name.endsWith(".pdf")) tab2.parsePDF(file);
      else if (name.endsWith(".csv")) tab2.parseCSV(file);
      else if (name.endsWith(".xlsx") || name.endsWith(".xls")) tab2.parseXLSX(file);
      else tab2.setStatus("Formato non supportato. Usare PDF, XLSX, XLS o CSV.", "err");
    },

    /** Carica il file XLSX demo da fetch locale, fallback a embedded data. */
    async loadDemo() {
      tab2.setStatus("Caricamento estratto conto demo…", "info");
      try {
        const r = await fetch("estratto_conto_finto_dashboard_cib.xlsx");
        if (!r.ok) throw new Error("fetch failed");
        const buf = await r.arrayBuffer();
        tab2.parseXLSXBuffer(buf, "estratto_conto_finto_dashboard_cib.xlsx");
      } catch (e) {
        // Fallback: generiamo movimenti finti inline
        tab2.setStatus("Estratto demo non trovato come file: uso dati embedded.", "warn");
        tab2.runAnalysis(tab2.embeddedDemoRows(), "demo-embedded");
      }
    },

    parseCSV(file) {
      const reader = new FileReader();
      reader.onload = e => {
        const text = e.target.result;
        const rows = tab2.parseCSVText(text);
        tab2.runAnalysis(rows, file.name);
      };
      reader.readAsText(file);
    },

    parseCSVText(text) {
      const lines = text.split(/\r?\n/).filter(l => l.trim());
      if (!lines.length) return [];
      const delim = lines[0].includes(";") ? ";" : ",";
      const header = lines[0].split(delim).map(s => s.replace(/^"|"$/g, "").trim().toLowerCase());
      const idx = {
        date: header.findIndex(h => /data|date/.test(h)),
        cp: header.findIndex(h => /controparte|counterparty|beneficiario|ordinante/.test(h)),
        desc: header.findIndex(h => /desc|causal|motivo/.test(h)),
        amt: header.findIndex(h => /^importo|^amount|importo$/.test(h)),
        amtIn: header.findIndex(h => /avere|credit|entrata/.test(h)),
        amtOut: header.findIndex(h => /dare|debit|uscita/.test(h)),
        sal: header.findIndex(h => /saldo|balance/.test(h)),
      };
      const rows = [];
      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(delim).map(s => s.replace(/^"|"$/g, "").trim());
        if (cols.length < 2) continue;
        const dt = tab2.parseItDate(cols[idx.date] || cols[0]);
        if (!dt) continue;
        let amt;
        if (idx.amt >= 0) amt = tab2.parseItNumber(cols[idx.amt]);
        else if (idx.amtIn >= 0 || idx.amtOut >= 0) {
          const a = tab2.parseItNumber(cols[idx.amtIn] || "0");
          const b = tab2.parseItNumber(cols[idx.amtOut] || "0");
          amt = (a || 0) - (b || 0);
        }
        if (amt === null || isNaN(amt)) continue;
        rows.push({
          date: dt,
          counterparty: cols[idx.cp] || cols[1] || "—",
          description: cols[idx.desc] || cols[2] || "",
          amount: amt,
          saldo: idx.sal >= 0 ? tab2.parseItNumber(cols[idx.sal]) : null,
        });
      }
      return rows;
    },

    parseItNumber(s) {
      if (!s) return null;
      s = String(s).trim().replace(/€|EUR/i, "").replace(/\./g, "").replace(",", ".");
      const v = parseFloat(s);
      return isNaN(v) ? null : v;
    },
    parseItDate(s) {
      if (!s) return null;
      if (s instanceof Date) return s;
      const m = String(s).match(/(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})/);
      if (m) {
        const y = +m[3] < 100 ? 2000 + +m[3] : +m[3];
        return new Date(y, +m[2] - 1, +m[1]);
      }
      const m2 = String(s).match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
      if (m2) return new Date(+m2[1], +m2[2] - 1, +m2[3]);
      const d = new Date(s); return isNaN(d) ? null : d;
    },

    parseXLSX(file) {
      const reader = new FileReader();
      reader.onload = e => tab2.parseXLSXBuffer(e.target.result, file.name);
      reader.readAsArrayBuffer(file);
    },

    parseXLSXBuffer(buf, fname) {
      try {
        const wb = XLSX.read(buf, { type: "array", cellDates: true });
        const sh = wb.Sheets[wb.SheetNames[0]];
        const json = XLSX.utils.sheet_to_json(sh, { defval: null, raw: true });
        const rows = json.map(r => {
          const keys = Object.keys(r);
          const find = (rx) => keys.find(k => rx.test(k.toLowerCase()));
          const kDate = find(/data|date|val/);
          const kCp = find(/controp|beneficiari|ordinante|counterp/);
          const kDesc = find(/desc|causal|motivo/);
          const kAmt = find(/^importo$|^amount$/);
          const kIn = find(/avere|credit|entrata/);
          const kOut = find(/dare|debit|uscita/);
          const kSal = find(/saldo|balance/);
          let amt = null;
          if (kAmt && r[kAmt] != null) amt = +r[kAmt];
          else {
            const a = kIn && r[kIn] != null ? +r[kIn] : 0;
            const b = kOut && r[kOut] != null ? +r[kOut] : 0;
            amt = (a || 0) - (b || 0);
          }
          const dt = r[kDate];
          return {
            date: dt instanceof Date ? dt : tab2.parseItDate(dt),
            counterparty: kCp ? r[kCp] : "—",
            description: kDesc ? r[kDesc] : "",
            amount: amt,
            saldo: kSal ? +r[kSal] : null,
          };
        }).filter(x => x.date && !isNaN(x.amount) && x.amount !== 0);
        if (!rows.length) {
          tab2.setStatus("Nessun movimento riconosciuto nel file XLSX. Controllare colonne (Data, Controparte, Dare, Avere o Importo).", "warn");
          return;
        }
        tab2.runAnalysis(rows, fname);
      } catch (e) {
        tab2.setStatus(`Errore parsing XLSX: ${e.message}`, "err");
      }
    },

    parsePDF(file) {
      const reader = new FileReader();
      reader.onload = async e => {
        try {
          const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(e.target.result) }).promise;
          let allText = [];
          for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            const tc = await page.getTextContent();
            // Raggruppa per Y per ricostruire righe
            const lines = {};
            tc.items.forEach(it => {
              const y = Math.round(it.transform[5]);
              const x = it.transform[4];
              lines[y] = lines[y] || [];
              lines[y].push({ x, s: it.str });
            });
            const sorted = Object.keys(lines).sort((a, b) => +b - +a);
            for (const y of sorted) {
              const text = lines[y].sort((a, b) => a.x - b.x).map(o => o.s).join(" ").trim();
              if (text) allText.push(text);
            }
          }
          const rows = tab2.extractRowsFromPDFLines(allText);
          if (!rows.length) {
            tab2.setStatus("PDF letto ma nessuna riga di movimento riconosciuta. Provare con XLSX/CSV.", "warn");
            return;
          }
          tab2.runAnalysis(rows, file.name);
        } catch (err) {
          tab2.setStatus(`Errore lettura PDF: ${err.message}`, "err");
        }
      };
      reader.readAsArrayBuffer(file);
    },

    /**
     * Estrazione movimenti da PDF "best-effort": cerca pattern
     *   DD/MM/YYYY ... DESCRIZIONE ... importo
     */
    extractRowsFromPDFLines(lines) {
      const rowRx = /(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/;
      const numRx = /(-?\d{1,3}(?:[\.\s]\d{3})*(?:,\d{2})?)/g;
      const out = [];
      for (const ln of lines) {
        const dm = ln.match(rowRx);
        if (!dm) continue;
        const dt = tab2.parseItDate(dm[1]);
        if (!dt) continue;
        const numbers = [...ln.matchAll(numRx)].map(m => ({ s: m[1], idx: m.index })).filter(x => /\d/.test(x.s) && x.s.length > 2);
        if (numbers.length === 0) continue;
        // amount = ultimo numero che NON sia saldo finale (heuristic: penultimo se ce ne sono >=2)
        const amtStr = numbers.length >= 2 ? numbers[numbers.length - 2].s : numbers[numbers.length - 1].s;
        const saldoStr = numbers.length >= 2 ? numbers[numbers.length - 1].s : null;
        const amt = tab2.parseItNumber(amtStr);
        const saldo = saldoStr ? tab2.parseItNumber(saldoStr) : null;
        if (amt == null) continue;
        // tutto ciò che sta tra date e primo numero = descrizione
        const dEnd = dm.index + dm[0].length;
        const desc = ln.substring(dEnd, numbers[0].idx).trim();
        // counterparty euristica: prendi 2-4 parole più "in maiuscolo"
        let cp = desc.split(/\s{2,}|·|\-|–/)[0] || desc;
        if (cp.length > 60) cp = cp.slice(0, 60);
        // se il segno non è esplicito, prova a dedurlo dal saldo precedente (semplificato: positivo)
        let signedAmt = amt;
        if (/usc|addeb|paga|comm|trasport|f24|stipend/i.test(desc) && signedAmt > 0) signedAmt = -signedAmt;
        out.push({ date: dt, counterparty: cp, description: desc, amount: signedAmt, saldo });
      }
      return out;
    },

    embeddedDemoRows() {
      // Mini fallback (subset di pattern del generator)
      const today = new Date(); const start = new Date(today.getFullYear(), today.getMonth() - 6, 1);
      const rows = []; let saldo = 320000;
      const pat = [
        { cp: "Factorit Spa", desc: "Anticipo Fatture Factoring", days: 7, amt: [80000, 200000] },
        { cp: "Global Logistics USA Inc.", desc: "Pagamento Fattura Export USD", days: 30, amt: [200000, 400000] },
        { cp: "DHL Express Italy", desc: "Pagamento Trasporto", days: 7, amt: [-15000, -40000] },
        { cp: "Maersk Italia Spa", desc: "Container Shipping", days: 14, amt: [-30000, -100000] },
        { cp: "Capogruppo - Cash Pooling", desc: "Giro Cash Pooling", days: 7, amt: [-50000, -300000] },
        { cp: "Agenzia Entrate F24", desc: "Versamento F24", days: 30, amt: [-30000, -80000] },
        { cp: "Banca - Commissioni", desc: "Commissioni Operative", days: 7, amt: [-200, -1500] },
        { cp: "Buste Paga Dipendenti", desc: "Bonifico Stipendi", days: 30, amt: [-210000, -240000] },
      ];
      for (const p of pat) {
        for (let d = new Date(start); d <= today; d = new Date(d.getTime() + p.days * 86400000)) {
          const a = p.amt[0] + Math.random() * (p.amt[1] - p.amt[0]);
          saldo += a;
          rows.push({ date: new Date(d), counterparty: p.cp, description: p.desc, amount: Math.round(a), saldo: Math.round(saldo) });
        }
      }
      return rows.sort((a, b) => a.date - b.date);
    },

    runAnalysis(rows, fname) {
      tab2.setStatus(`Analisi di <b>${rows.length}</b> movimenti da <b>${fname}</b>…`, "ok");
      const an = core.analyzeBankStatement(rows);
      if (!an) { tab2.setStatus("Impossibile analizzare il file: nessun movimento valido.", "err"); return; }
      tab2.currentAnalysis = an;
      window.LAST_CASH_ANALYSIS = an; // condiviso con Tab 3
      document.getElementById("t2-placeholder").classList.add("hidden");
      document.getElementById("t2-dashboard").classList.remove("hidden");
      document.getElementById("ec-clear-btn").classList.remove("hidden");
      tab2.renderAll(an);
    },

    renderAll(an) {
      const el = id => document.getElementById(id);
      el("cf-periodo").textContent = `${fmt.date(an.startDate)} → ${fmt.date(an.endDate)}`;
      el("cf-periodo-giorni").textContent = `${an.days} giorni`;
      el("cf-n-mov").textContent = fmt.num(an.n);
      el("cf-mov-sub").textContent = `≈ ${fmt.num(an.n / (an.days / 30))} / mese`;
      el("cf-tot-in").textContent = fmt.eurC(an.totIn);
      el("cf-tot-in-sub").textContent = `${an.rows.filter(x => x.isInflow).length} mov.`;
      el("cf-tot-out").textContent = fmt.eurC(an.totOut);
      el("cf-tot-out-sub").textContent = `${an.rows.filter(x => !x.isInflow).length} mov.`;
      el("cf-saldo-netto").textContent = fmt.eurC(an.saldoNetto);
      el("cf-gg-neg").textContent = fmt.num(an.ggNeg);
      el("cf-ticket-in").textContent = fmt.eurC(an.avgTicketIn);
      el("cf-ticket-out").textContent = fmt.eurC(an.avgTicketOut);
      el("cf-vol").textContent = fmt.pct(an.cv);
      el("cf-picchi").textContent = fmt.num(an.peakDays);
      el("cf-picchi-sub").textContent = `> +1.5σ`;
      el("cf-conc").textContent = fmt.pct(an.concTop5);
      el("cf-rec-in").textContent = fmt.pct(an.pctRecIn);
      el("cf-rec-in-sub").textContent = `out: ${fmt.pct(an.pctRecOut)}`;

      tab2.chSaldo(an); tab2.chInOut(an); tab2.chWaterfall(an); tab2.chCal(an);
      tab2.chTopIn(an); tab2.chTopOut(an);
      tab2.tblInflows(an); tab2.tblOutflows(an);
      tab2.tblAnomalies(an); tab2.gridOpportunities(an);
      setTimeout(() => Object.values(charts).forEach(c => c.resize()), 60);
    },

    chSaldo(an) {
      const c = getChart("cf-ch-saldo");
      const fmtItDate = d => {
        const [y, m, day] = d.split("-");
        return `${day}/${m}`;
      };
      c.setOption({
        ...CHART_BASE,
        grid: { left: 12, right: 20, top: 24, bottom: 36, containLabel: true },
        tooltip: { trigger: "axis", formatter: p => `<b>${p[0].name}</b><br/>Saldo: <b>${fmt.eurC(p[0].value)}</b>` },
        xAxis: {
          type: "category",
          data: an.seriesDaily.map(d => d.date),
          boundaryGap: false,
          axisLabel: {
            interval: Math.max(1, Math.floor(an.seriesDaily.length / 9)),
            rotate: 0, fontSize: 10, color: PALETTE.inkLight,
            formatter: fmtItDate,
          },
          axisLine: { lineStyle: { color: "#C7CCD6" } },
        },
        yAxis: { type: "value", axisLabel: { formatter: v => fmt.eurC(v), fontSize: 10 }, splitLine: { lineStyle: { color: PALETTE.grid } } },
        series: [{
          type: "line", showSymbol: false, smooth: true, sampling: "lttb",
          data: an.seriesDaily.map(d => d.balance),
          lineStyle: { color: PALETTE.primary, width: 2 },
          areaStyle: { color: { type: "linear", x: 0, y: 0, x2: 0, y2: 1, colorStops: [
            { offset: 0, color: "rgba(0,109,63,0.30)" }, { offset: 1, color: "rgba(0,109,63,0.0)" }] } },
          markLine: { silent: true, symbol: "none",
            lineStyle: { color: PALETTE.danger, type: "dashed" },
            label: { formatter: "Saldo zero", color: PALETTE.danger, fontWeight: 600 },
            data: [{ yAxis: 0 }] },
        }],
      });
    },

    chInOut(an) {
      const c = getChart("cf-ch-inout");
      // Label "2026-04" → "Apr 2026"
      const MONTHS_IT = ["Gen","Feb","Mar","Apr","Mag","Giu","Lug","Ago","Set","Ott","Nov","Dic"];
      const fmtMonth = s => {
        const [y, m] = s.split("-").map(Number);
        return `${MONTHS_IT[(m||1) - 1]} ${String(y).slice(2)}`;
      };
      c.setOption({
        ...CHART_BASE,
        grid: { left: 12, right: 20, top: 40, bottom: 50, containLabel: true },
        legend: { top: 4, textStyle: { fontSize: 11 } },
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" },
          formatter: p => `<b>${fmtMonth(p[0].name)}</b><br/>` + p.map(x => `${x.seriesName}: <b>${fmt.eurC(x.value)}</b>`).join("<br/>") },
        xAxis: {
          type: "category",
          data: an.monthly.map(m => m.month),
          axisLabel: { rotate: an.monthly.length > 6 ? 25 : 0, fontSize: 10, color: PALETTE.ink, formatter: fmtMonth },
        },
        yAxis: { type: "value", axisLabel: { formatter: v => fmt.eurC(v), fontSize: 10 }, splitLine: { lineStyle: { color: PALETTE.grid } } },
        series: [
          { name: "Entrate", type: "bar", data: an.monthly.map(m => m.in), barMaxWidth: 28, itemStyle: { color: PALETTE.primary, borderRadius: [4, 4, 0, 0] } },
          { name: "Uscite", type: "bar", data: an.monthly.map(m => m.out), barMaxWidth: 28, itemStyle: { color: PALETTE.danger, borderRadius: [4, 4, 0, 0] } },
        ],
      });
    },

    chWaterfall(an) {
      const sIni = an.initialBalance;
      const sFin = an.seriesDaily[an.seriesDaily.length - 1].balance;
      const data = [
        { name: "Saldo iniziale", value: sIni, itemStyle: { color: PALETTE.ink } },
        { name: "Entrate", value: an.totIn, itemStyle: { color: PALETTE.primary } },
        { name: "Uscite", value: -Math.abs(an.totOut), itemStyle: { color: PALETTE.danger } },
        { name: "Saldo finale", value: sFin, itemStyle: { color: PALETTE.primaryDark } },
      ];
      // Simulazione waterfall con due serie stack (placeholder trasparente + barra valore).
      const placeholder = [];
      let run = 0;
      data.forEach((d, i) => {
        if (i === 0 || i === data.length - 1) {
          placeholder.push(0);
          run = d.value;
        } else {
          placeholder.push(d.value >= 0 ? run : run + d.value);
          run += d.value;
        }
      });
      const maxV = Math.max(...data.map(d => Math.abs(d.value)));
      const c = getChart("cf-ch-waterfall");
      c.setOption({
        ...CHART_BASE,
        grid: { left: 12, right: 20, top: 50, bottom: 36, containLabel: true },
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, formatter: p => {
          const item = p.find(x => x.seriesName === "Movimento");
          return item ? `<b>${item.name}</b><br/>${fmt.eurC(data[item.dataIndex].value)}` : "";
        }},
        xAxis: {
          type: "category", data: data.map(d => d.name),
          axisLabel: { color: PALETTE.ink, fontSize: 11, fontWeight: 600,
            interval: 0, width: 86, overflow: "break" },
        },
        yAxis: {
          type: "value",
          max: maxV * 1.20,
          axisLabel: { formatter: v => fmt.eurC(v), fontSize: 10 },
          splitLine: { lineStyle: { color: PALETTE.grid } },
        },
        series: [
          { name: "Place", type: "bar", stack: "wf", itemStyle: { color: "transparent" }, emphasis: { itemStyle: { color: "transparent" } }, data: placeholder },
          {
            name: "Movimento", type: "bar", stack: "wf",
            barMaxWidth: 80,
            data: data.map(d => ({ value: Math.abs(d.value), itemStyle: d.itemStyle })),
            label: {
              show: true, position: "top", distance: 6,
              formatter: ({ dataIndex }) => fmt.eurC(data[dataIndex].value),
              color: PALETTE.ink, fontWeight: 700, fontSize: 11,
            },
          },
        ],
      });
    },

    chCal(an) {
      const c = getChart("cf-ch-cal");
      const data = an.seriesDaily.map(d => [d.date, d.n || 0]);
      const max = Math.max(...data.map(d => d[1])) || 1;
      c.setOption({
        ...CHART_BASE,
        tooltip: { position: "top", formatter: p => {
          const [y, m, d] = p.data[0].split("-");
          return `<b>${d}/${m}/${y}</b><br/>${p.data[1]} movimenti`;
        } },
        visualMap: {
          min: 0, max, calculable: false,
          orient: "horizontal", left: "center", bottom: 4,
          itemWidth: 12, itemHeight: 120,
          textStyle: { color: PALETTE.inkLight, fontSize: 11 },
          inRange: { color: ["#E8F5EE", "#3F955E", "#005931", "#00432A"] },
        },
        calendar: {
          top: 30, left: 36, right: 16, bottom: 56,
          range: [an.seriesDaily[0].date, an.seriesDaily[an.seriesDaily.length - 1].date],
          cellSize: ["auto", 14],
          itemStyle: { borderColor: "#fff", borderWidth: 1.5 },
          dayLabel: { color: PALETTE.inkLight, fontSize: 10, nameMap: ["D","L","M","M","G","V","S"] },
          monthLabel: { color: PALETTE.ink, fontWeight: 600, fontSize: 11, nameMap: ["Gen","Feb","Mar","Apr","Mag","Giu","Lug","Ago","Set","Ott","Nov","Dic"] },
          yearLabel: { show: false },
          splitLine: { show: false },
        },
        series: [{ type: "heatmap", coordinateSystem: "calendar", data }],
      });
    },

    chTopIn(an) {
      const top = an.topInCp.slice(0, 8);
      const rev = top.slice().reverse();
      const truncate = (s, n) => (String(s || "—").length > n ? String(s).slice(0, n - 1) + "…" : String(s || "—"));
      const c = getChart("cf-ch-top-in");
      c.setOption({
        ...CHART_BASE,
        grid: { left: 12, right: 100, top: 16, bottom: 36, containLabel: true },
        tooltip: { trigger: "axis", formatter: p => {
          const cp = rev[p[0].dataIndex];
          return `<b>${cp.cp}</b><br/>Tot: ${fmt.eurC(cp.in)}<br/>${cp.n} movimenti · ${cp.freq}`;
        } },
        xAxis: { type: "value", axisLabel: { formatter: v => fmt.eurC(v), fontSize: 10 }, splitLine: { lineStyle: { color: PALETTE.grid } } },
        yAxis: {
          type: "category",
          data: rev.map(t => truncate(t.cp, 28)),
          axisLine: { show: false }, axisTick: { show: false },
          axisLabel: { color: PALETTE.ink, fontSize: 11 },
        },
        series: [{
          type: "bar",
          data: rev.map(t => t.in),
          barMaxWidth: 22,
          itemStyle: { color: PALETTE.primary, borderRadius: [0, 6, 6, 0] },
          label: { show: true, position: "right", formatter: ({ value }) => fmt.eurC(value), color: PALETTE.ink, fontWeight: 600, fontSize: 11 },
        }],
      });
    },

    chTopOut(an) {
      const top = an.topOutCp.slice(0, 8);
      const rev = top.slice().reverse();
      const truncate = (s, n) => (String(s || "—").length > n ? String(s).slice(0, n - 1) + "…" : String(s || "—"));
      const c = getChart("cf-ch-top-out");
      c.setOption({
        ...CHART_BASE,
        grid: { left: 12, right: 100, top: 16, bottom: 36, containLabel: true },
        tooltip: { trigger: "axis", formatter: p => {
          const cp = rev[p[0].dataIndex];
          return `<b>${cp.cp}</b><br/>Tot: ${fmt.eurC(cp.out)}<br/>${cp.n} movimenti · ${cp.freq}`;
        } },
        xAxis: { type: "value", axisLabel: { formatter: v => fmt.eurC(v), fontSize: 10 }, splitLine: { lineStyle: { color: PALETTE.grid } } },
        yAxis: {
          type: "category",
          data: rev.map(t => truncate(t.cp, 28)),
          axisLine: { show: false }, axisTick: { show: false },
          axisLabel: { color: PALETTE.ink, fontSize: 11 },
        },
        series: [{
          type: "bar",
          data: rev.map(t => Math.abs(t.out)),
          barMaxWidth: 22,
          itemStyle: { color: PALETTE.danger, borderRadius: [0, 6, 6, 0] },
          label: { show: true, position: "right", formatter: ({ value }) => fmt.eurC(value), color: PALETTE.ink, fontWeight: 600, fontSize: 11 },
        }],
      });
    },

    tblInflows(an) {
      const rows = an.cps.filter(c => c.in > 0).sort((a, b) => b.in - a.in).slice(0, 12);
      const obs = c => {
        const ob = [];
        if (c.category === "Factoring") ob.push("Incassi ricorrenti da factoring");
        if (c.category === "Estero / Cross-Border") ob.push("Cliente internazionale strategico");
        if (c.recurring && c.freq === "Mensile") ob.push("Pagamenti periodici a saldo fatture");
        if (c.recurring && c.freq === "Settimanale") ob.push("Incassi periodici settimanali");
        if (c.n >= 10) ob.push("Controparte ricorrente alta frequenza");
        if (c.in / an.totIn > 0.20) ob.push("Forte dipendenza da questo incassatore");
        return ob.join(" · ") || "—";
      };
      const html = rows.map(c => `
        <tr>
          <td><b>${c.cp}</b></td>
          <td><span class="badge badge-grey">${c.freq}</span></td>
          <td class="num">${fmt.eurC(c.minA)} – ${fmt.eurC(c.maxA)}</td>
          <td class="num font-semibold text-intesa-700">${fmt.eurC(c.in)}</td>
          <td class="num">${c.n}</td>
          <td class="text-[12px] text-ink-500">${obs(c)}</td>
        </tr>`).join("");
      document.querySelector("#tbl-inflows tbody").innerHTML = html;
    },

    tblOutflows(an) {
      const rows = an.cps.filter(c => c.out < 0).sort((a, b) => a.out - b.out).slice(0, 14);
      const obs = c => {
        const ob = [];
        if (c.category === "Cash Pooling / Tesoreria") ob.push("Cash pooling intra-gruppo");
        if (c.category === "Tributi / F24") ob.push("Versamenti tributari periodici");
        if (c.category === "Personale") ob.push("Stipendi a fine mese");
        if (c.recurring && c.freq === "Settimanale") ob.push("Uscite ad alta frequenza");
        if (c.category === "Commissioni Bancarie") ob.push("Micro-commissioni ripetute");
        if (c.category === "Trasporti / Logistica") ob.push("Spese operative core business");
        return ob.join(" · ") || "—";
      };
      const html = rows.map(c => `
        <tr>
          <td><b>${c.cp}</b></td>
          <td><span class="badge badge-blue">${c.category}</span></td>
          <td><span class="badge badge-grey">${c.freq}</span></td>
          <td class="num">${fmt.eurC(c.minA)} – ${fmt.eurC(c.maxA)}</td>
          <td class="num font-semibold text-red-600">${fmt.eurC(c.out)}</td>
          <td class="num">${c.n}</td>
          <td class="text-[12px] text-ink-500">${obs(c)}</td>
        </tr>`).join("");
      document.querySelector("#tbl-outflows tbody").innerHTML = html;
    },

    tblAnomalies(an) {
      const badge = s => ({
        "Alta": '<span class="badge badge-red">Alta</span>',
        "Media": '<span class="badge badge-amber">Media</span>',
        "Bassa": '<span class="badge badge-blue">Bassa</span>',
      }[s] || s);
      const html = an.anomalies.map(a => `
        <tr>
          <td><b>${a.evidenza}</b></td>
          <td class="text-[12px]">${a.descrizione}</td>
          <td class="text-[12px]">${a.impatto}</td>
          <td>${badge(a.severita)}</td>
          <td class="text-[12px] text-intesa-700">${a.azione}</td>
        </tr>`).join("");
      document.querySelector("#tbl-anomalies tbody").innerHTML = html || `<tr><td colspan="5" class="text-center py-4 text-ink-400">Nessuna anomalia rilevante.</td></tr>`;
    },

    gridOpportunities(an) {
      const prio = p => ({
        "Alta": "prio-alta", "Media": "prio-media", "Bassa": "prio-bassa",
      }[p] || "prio-bassa");
      const html = an.opportunities.map((o, i) => `
        <div class="opp-card cursor-pointer relative" data-opp-idx="${i}">
          <span class="info-icon info-icon-sm absolute" style="top:10px; right:10px;">i</span>
          <div class="flex items-start justify-between mb-1 pr-7">
            <div class="opp-label">${o.area}</div>
            <span class="badge ${prio(o.priorita)}">Priorità ${o.priorita}</span>
          </div>
          <div class="opp-title mb-1">${o.opportunita}</div>
          <div class="text-[12px] text-ink-500 mb-2">${o.razionale}</div>
          <div class="flex flex-wrap items-center gap-2 text-[12px]">
            <span class="badge badge-green">${o.prodotto}</span>
            <span class="text-ink-400">Impatto RORAC: <b class="text-ink-700">${o.impattoRorac}</b></span>
          </div>
        </div>`).join("");
      const grid = document.getElementById("grid-opportunities");
      grid.innerHTML = html || `<div class="text-ink-400 col-span-2 text-center py-4">Nessuna opportunità rilevata.</div>`;
      grid.querySelectorAll("[data-opp-idx]").forEach(card => {
        card.addEventListener("click", () => {
          const idx = +card.dataset.oppIdx;
          const o = an.opportunities[idx];
          if (!o) return;
          const def = (window.INFO_DEF?.suggestion?.suggestionDetail || (() => null))(o);
          if (def) InfoModal.open(`opportunity:#${idx}`, { ...def, _type: "opportunity" });
        });
      });
    },
  };

  // ===================================================================
  // ========================================================
  // TAB 3 · SUGGERIMENTI & AGENT
  // ========================================================
  // ===================================================================
  const tab3 = {
    currentClient: null,
    currentBench: null,
    currentSuggestions: [],
    currentStrategy: null,
    chatHistory: [],     // [{role, text}]
    stratVersion: 1,
    /**
     * Stato conversazionale: usato per chain-aware behaviour.
     * Esempi:
     *   tone = "conservative" → poi "scrivimi la mail" produce mail conservativa
     *   focusProducts = ["forward"] → la prossima strategia filtra per forward
     */
    chatState: null,

    _defaultChatState() {
      return {
        tone: "default",            // default | conservative | aggressive | quickwin | rorac
        focusProducts: [],          // forward | spot | swap | options
        excludeComplex: false,      // se true: niente strutturati/opzioni
        outputRequests: [],         // mail | script | meeting (storico)
        lastQuestion: null,
      };
    },

    init() {
      const data = core.loadClientData();
      const opts = data.clients.map(c => c.id_cliente).filter(Boolean);
      attachAutocomplete(
        document.getElementById("cli-search"),
        document.getElementById("cli-ac"),
        opts,
        (v) => tab3.load(v)
      );
      document.getElementById("cli-load-btn").addEventListener("click", () => {
        const v = document.getElementById("cli-search").value.trim();
        if (v) tab3.load(v);
      });
      document.getElementById("cli-random-btn").addEventListener("click", () => {
        // Solo clienti con parte FX VALORIZZATA (= analisi commerciale ricca):
        //   - attivo_fx = true (ha almeno un prodotto FX)
        //   - ricavi_fx > 0 (genera ricavi misurabili)
        //   - num_prodotti_fx >= 1 (catalogo FX presente)
        //   - cross_border > 0 (ha flussi esteri analizzabili)
        //   - potenziale Alto/Medio (cliente con margine di sviluppo)
        //   - almeno 3 trigger commerciali attivi
        let candidates = data.clients.filter(c =>
          c.attivo_fx === true &&
          (c.ricavi_fx || 0) > 0 &&
          (c.num_prodotti_fx || 0) >= 1 &&
          (c.cross_border || 0) > 0 &&
          (c.potenziale === "Alto" || c.potenziale === "Medio") &&
          (c.trg_totali || 0) >= 3
        );
        // Fallback progressivi se nessun candidato matcha (sicurezza)
        if (candidates.length === 0) {
          candidates = data.clients.filter(c => c.attivo_fx === true && (c.ricavi_fx || 0) > 0);
        }
        if (candidates.length === 0) {
          candidates = data.clients.filter(c => c.attivo_fx === true);
        }
        const pick = candidates[Math.floor(Math.random() * candidates.length)] || data.clients[0];
        document.getElementById("cli-search").value = pick.id_cliente;
        tab3.load(pick.id_cliente);
      });

      // Chat
      document.getElementById("chat-send").addEventListener("click", () => tab3.sendChat());
      document.getElementById("chat-input").addEventListener("keydown", e => {
        if (e.key === "Enter") { e.preventDefault(); tab3.sendChat(); }
      });
      document.querySelectorAll("#chat-suggestions [data-q]").forEach(b => {
        b.addEventListener("click", () => {
          document.getElementById("chat-input").value = b.dataset.q;
          tab3.sendChat();
        });
      });
      // Reset button
      const resetBtn = document.getElementById("chat-reset");
      if (resetBtn) {
        resetBtn.addEventListener("click", () => tab3.resetChat());
      }
    },

    load(idOrName) {
      const data = core.loadClientData();
      const cli = data.clients.find(c => c.id_cliente === idOrName)
        || data.clients.find(c => (c.id_cliente || "").toLowerCase() === (idOrName || "").toLowerCase())
        || data.clients.find(c => (c.codice_gruppo || "").toLowerCase() === (idOrName || "").toLowerCase());
      if (!cli) { alert(`Cliente "${idOrName}" non trovato.`); return; }
      tab3.currentClient = cli;
      tab3.chatHistory = [];
      tab3.chatState = tab3._defaultChatState();
      tab3.stratVersion = 1;
      document.getElementById("t3-placeholder").classList.add("hidden");
      document.getElementById("t3-dashboard").classList.remove("hidden");

      // Sezione A
      const el = id => document.getElementById(id);
      el("cli-id").textContent = (cli.id_cliente || "—");
      el("cli-gruppo").textContent = cli.codice_gruppo || "—";
      el("cli-rm").textContent = cli.rm || "—";
      el("cli-grm").textContent = `GRM ${cli.grm || "—"}`;
      el("cli-industry").textContent = cli.industry || "—";
      el("cli-cluster").textContent = cli.cluster || "—";
      el("cli-pon").textContent = fmt.eurC(cli.fatturato);
      el("cli-fascia").textContent = cli.fascia_pon || "—";
      el("cli-ric").textContent = fmt.eurC(cli.ricavi_fx);
      const deltaTxt = cli.delta_fx_pon != null
        ? `${cli.delta_fx_pon >= 0 ? "+" : ""}${fmt.eurC(cli.delta_fx_pon)} YoY`
        : "—";
      el("cli-ric-delta").innerHTML = `<span class="${(cli.delta_fx_pon || 0) >= 0 ? "text-intesa-600" : "text-red-600"}">${deltaTxt}</span>`;
      el("cli-rorac").textContent = cli.rorac_stimato != null ? fmt.pct(cli.rorac_stimato) : "n/a";
      el("cli-cb").textContent = fmt.eurC(cli.cross_border);
      el("cli-cov").textContent = cli.copertura_crossborder != null ? fmt.pct(cli.copertura_crossborder) : "—";
      const prods = [
        cli.ha_spot && "SPOT", cli.ha_fwd && "FWD", cli.ha_fxs && "FXS", cli.ha_dcs && "DCS",
      ].filter(Boolean);
      el("cli-prod").textContent = prods.join(" · ") || "Nessuno";
      el("cli-prod-n").textContent = `${prods.length}/4 prodotti`;
      el("cli-valute").textContent = (cli.valute_cash || cli.divise_spot || "—").slice(0, 36);
      el("cli-canale").textContent = (cli.canali_cash || "—").slice(0, 30);
      el("cli-canale-mix").textContent = (cli.pct_volumi_canale || "—").slice(0, 36);
      el("cli-trg").textContent = fmt.num(cli.trg_totali || 0);
      el("cli-trg-sub").textContent = `EXP ${cli.trg_exp_n || 0} · GAP ${cli.trg_gap_n || 0} · TRD ${cli.trg_trd_n || 0} · UPS ${cli.trg_ups_n || 0}`;

      // Sezione B - Peer benchmark
      const bench = core.benchmarkClientVsPeers(cli, data.clients);
      tab3.currentBench = bench;
      tab3.renderPeerRadar(cli, bench);
      el("peer-group").textContent = `${cli.industry || "—"} · ${cli.fascia_pon || "—"}`;
      el("peer-group-n").textContent = `${bench.n} peer comparabili`;
      el("peer-gap-ric").innerHTML = bench.gapRicavi > 0
        ? `<span class="text-red-600">- ${fmt.eurC(bench.gapRicavi)}</span> sotto mediana`
        : `<span class="text-intesa-600">+ ${fmt.eurC(-bench.gapRicavi)}</span> sopra mediana`;
      el("peer-gap-prod").innerHTML = bench.gapProd > 0
        ? `<span class="text-red-600">- ${bench.gapProd.toFixed(1)}</span> prodotti vs peer`
        : `<span class="text-intesa-600">+ ${(-bench.gapProd).toFixed(1)}</span> prodotti`;
      el("peer-opp").textContent = fmt.eurC(bench.oppStimata);
      el("peer-narrative").innerHTML = tab3.peerNarrative(cli, bench);

      // Sezione C - Suggerimenti
      const cashFlow = window.LAST_CASH_ANALYSIS || null;
      const suggestions = core.generateRORACImprovementSuggestions(cli, bench, cashFlow);
      tab3.currentSuggestions = suggestions;
      tab3.renderSuggestions(suggestions);

      // Sezione D - Strategia iniziale
      const strat = core.generateInitialStrategy(cli, suggestions, bench);
      tab3.currentStrategy = strat;
      el("strat-initial-title").textContent = strat.title;
      el("strat-initial-list").innerHTML = strat.steps.map(s => `<li>${s}</li>`).join("");
      document.getElementById("strategy-updated").classList.add("hidden");

      // Reset chat con messaggio di benvenuto contestuale
      tab3.renderChat([{ role: "bot", text: tab3._welcomeMessage(cli, suggestions, bench) }]);
      tab3.renderContextTags();
    },

    _welcomeMessage(cli, sugg, bench) {
      const lines = [
        `**Benvenuto.** Ho analizzato il profilo di **${cli.id_cliente}**`,
        `(settore ${cli.industry || "—"}, Fatturato ${fmt.eurC(cli.fatturato)}, ${cli.num_prodotti_fx || 0}/4 prodotti FX attivi).`,
        ``,
        `Ho generato **${sugg.length} suggerimenti commerciali** ordinati per impatto su RORAC, basandomi su: dati cliente, ${bench.n} peer del settore, ${window.LAST_CASH_ANALYSIS ? "analisi dell'estratto conto (Tab 2), " : ""}trigger commerciali attivi.`,
        ``,
        `Scrivimi liberamente: domande di prioritizzazione, ricalibrazione tono (conservativa/aggressiva/quick-win), richieste di output (mail per il CFO, script di call), focus su prodotto specifico (forward/spot/swap), o qualunque altra cosa ti serva. Userò solo i dati realmente disponibili: se manca un'informazione, te lo dichiaro.`,
      ];
      return lines.join("\n");
    },

    renderPeerRadar(cli, bench) {
      const c = getChart("ch-peer-radar");
      const norm = (v, max) => max > 0 ? Math.min(100, (v / max) * 100) : 0;
      const max = {
        ric: Math.max(cli.ricavi_fx || 0, bench.peerStat.ricavi.mean, bench.peerStat.ricavi.med, 1) * 1.1,
        prod: 4,
        rorac: Math.max(cli.rorac_stimato || 0, bench.peerStat.rorac.mean, 30) * 1.1,
        cov: 100,
        vol: Math.max(cli.vol_fx || 0, bench.peerStat.vol.mean, 1) * 1.1,
        cb: Math.max(cli.cross_border || 0, bench.peerStat.cb.mean, 1) * 1.1,
      };
      c.setOption({
        ...CHART_BASE,
        legend: { top: 8, left: "center", textStyle: { color: PALETTE.ink, fontSize: 12 }, itemWidth: 12, itemHeight: 8 },
        tooltip: { trigger: "item" },
        radar: {
          center: ["50%", "56%"],
          radius: "62%",
          indicator: [
            { name: "Ricavi FX", max: 100 },
            { name: "N° prodotti FX", max: 100 },
            { name: "RORAC", max: 100 },
            { name: "Copertura cambio", max: 100 },
            { name: "Volume FX", max: 100 },
            { name: "Cross-Border", max: 100 },
          ],
          shape: "polygon",
          splitArea: { areaStyle: { color: ["rgba(0,109,63,0.03)", "rgba(0,109,63,0.07)"] } },
          axisLine: { lineStyle: { color: "#C7CCD6" } },
          splitLine: { lineStyle: { color: "#D5DAE3" } },
          name: { textStyle: { color: PALETTE.ink, fontSize: 11, fontWeight: 600 }, padding: 3 },
        },
        series: [{
          type: "radar",
          data: [
            { name: "Cliente", value: [
              norm(cli.ricavi_fx || 0, max.ric), norm(cli.num_prodotti_fx || 0, max.prod),
              norm(cli.rorac_stimato || 0, max.rorac), norm(cli.copertura_crossborder || 0, max.cov),
              norm(cli.vol_fx || 0, max.vol), norm(cli.cross_border || 0, max.cb),
            ], lineStyle: { color: PALETTE.primary, width: 3 }, areaStyle: { color: "rgba(0,109,63,0.30)" }, symbol: "circle", symbolSize: 6 },
            { name: "Mediana peer", value: [
              norm(bench.peerStat.ricavi.med, max.ric), norm(bench.peerStat.prodotti.med, max.prod),
              norm(bench.peerStat.rorac.med, max.rorac), norm(bench.peerStat.cov.med, max.cov),
              norm(bench.peerStat.vol.med, max.vol), norm(bench.peerStat.cb.med, max.cb),
            ], lineStyle: { color: PALETTE.accent, type: "dashed", width: 2 }, areaStyle: { color: "rgba(196,165,114,0.20)" }, symbol: "diamond", symbolSize: 6 },
          ],
        }],
      });
    },

    peerNarrative(cli, bench) {
      const parts = [];
      if (bench.gapRicavi > 0) {
        parts.push(`Il cliente risulta <b>sottopenetrato</b> rispetto ai peer del settore <b>${cli.industry || "—"}</b>: i peer con Fatturato simile generano in media <b>${fmt.eurC(bench.peerStat.ricavi.med)}</b> di ricavi FX (qui ${fmt.eurC(cli.ricavi_fx)}, gap <b>${fmt.eurC(bench.gapRicavi)}</b>).`);
      } else {
        parts.push(`Il cliente è <b>sopra mediana</b> per ricavi FX rispetto ai peer del settore <b>${cli.industry || "—"}</b>.`);
      }
      if (bench.gapProd > 0) {
        parts.push(`Penetrazione prodotti FX limitata (${cli.num_prodotti_fx || 0} prodotti su 4 vs mediana ${bench.peerStat.prodotti.med.toFixed(0)}).`);
      }
      if ((cli.cross_border || 0) > 0 && !cli.ha_fwd) {
        parts.push(`Flussi cross-border importanti (${fmt.eurC(cli.cross_border)}) ma <b>FX Forward non attivo</b>: opportunità chiara di hedging.`);
      }
      if (bench.oppStimata > 1000) {
        parts.push(`Opportunità stimata di <b>${fmt.eurC(bench.oppStimata)}</b> di ricavi FX se allineato alla mediana peer.`);
      }
      return parts.join(" ");
    },

    renderSuggestions(sugg) {
      const prio = p => ({
        "Alta": "prio-alta", "Media": "prio-media", "Bassa": "prio-bassa",
      }[p] || "prio-bassa");
      const html = sugg.map((s, i) => `
        <div class="opp-card cursor-pointer relative" data-sugg-idx="${i}">
          <span class="info-icon info-icon-sm absolute" style="top:10px; right:10px;">i</span>
          <div class="flex items-start justify-between mb-2 pr-7">
            <div class="flex items-center gap-2 flex-wrap">
              <div class="w-7 h-7 rounded-full bg-intesa-50 text-intesa-700 flex items-center justify-center font-bold text-[12px]">${i + 1}</div>
              <span class="badge ${prio(s.priorita)}">Priorità ${s.priorita}</span>
              <span class="badge badge-grey">Effort ${s.effort}</span>
            </div>
            <div class="text-right ml-auto">
              <div class="text-[10px] uppercase tracking-wider text-ink-400">Impatto RORAC</div>
              <div class="font-bold text-intesa-700 text-[13px]">${s.impattoRorac}</div>
            </div>
          </div>
          <div class="opp-title mb-1">${s.titolo}</div>
          <div class="text-[12px] text-ink-500 mb-2">${s.razionale}</div>
          <div class="grid grid-cols-1 gap-1.5 text-[12px]">
            <div><b class="text-ink-700">Prodotto:</b> ${s.prodotto}</div>
            <div><b class="text-ink-700">Evidenza:</b> ${s.evidenza}</div>
            <div><b class="text-ink-700">Peer:</b> ${s.peer}</div>
            <div class="pt-2 mt-1 border-t border-ink-100"><b class="text-intesa-700">→ Prossima azione:</b> ${s.prossimaAzione}</div>
          </div>
        </div>`).join("");
      const grid = document.getElementById("grid-suggestions");
      grid.innerHTML = html || `<div class="text-ink-400 col-span-2 text-center py-4">Nessun suggerimento applicabile al cliente.</div>`;
      // Click handler: apre InfoModal con dettaglio del singolo suggerimento
      grid.querySelectorAll("[data-sugg-idx]").forEach(card => {
        card.addEventListener("click", () => {
          const idx = +card.dataset.suggIdx;
          const s = sugg[idx];
          if (!s) return;
          const def = (window.INFO_DEF?.suggestion?.suggestionDetail || (() => null))(s);
          if (def) {
            InfoModal.open(`suggestion:#${idx}`, { ...def, _type: "suggestion" });
          }
        });
      });
    },

    renderChat(msgs) {
      const c = document.getElementById("chat-messages");
      c.innerHTML = "";
      msgs.forEach(m => tab3.appendMsg(m.role, m.text));
    },
    appendMsg(role, text, opts) {
      const c = document.getElementById("chat-messages");
      const d = document.createElement("div");
      d.className = `chat-bubble ${role === "user" ? "chat-user" : "chat-bot"} fade-in`;
      if (opts && opts.html) {
        d.innerHTML = text; // testo già renderizzato (es. risposte strutturate)
      } else {
        d.innerHTML = tab3._mdToHtml(text);
      }
      c.appendChild(d);
      c.scrollTop = c.scrollHeight;
      return d;
    },

    /** Mini-markdown safe: escape + **bold** + linee + bullet. */
    _mdToHtml(text) {
      let s = String(text || "")
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
        .replace(/__(.+?)__/g, "<b>$1</b>")
        .replace(/`([^`]+)`/g, '<code class="bg-ink-50 px-1 rounded">$1</code>');
      // Trasforma righe `- ` o `• ` in <ul>
      const lines = s.split("\n");
      const out = []; let inUl = false;
      for (const ln of lines) {
        const isBullet = /^\s*(?:[-•])\s+/.test(ln);
        if (isBullet) {
          if (!inUl) { out.push("<ul>"); inUl = true; }
          out.push(`<li>${ln.replace(/^\s*[-•]\s+/, "")}</li>`);
        } else {
          if (inUl) { out.push("</ul>"); inUl = false; }
          out.push(ln);
        }
      }
      if (inUl) out.push("</ul>");
      return out.join("<br/>").replace(/<br\/>\s*<ul>/g, "<ul>").replace(/<\/ul>\s*<br\/>/g, "</ul>");
    },

    showTyping() {
      const c = document.getElementById("chat-messages");
      const d = document.createElement("div");
      d.className = "chat-bubble chat-bot fade-in";
      d.id = "chat-typing-indicator";
      d.innerHTML = `<span class="typing-dots"><span></span><span></span><span></span></span>`;
      c.appendChild(d);
      c.scrollTop = c.scrollHeight;
    },
    hideTyping() {
      const el = document.getElementById("chat-typing-indicator");
      if (el) el.remove();
    },

    resetChat() {
      if (!tab3.currentClient) return;
      tab3.chatHistory = [];
      tab3.chatState = tab3._defaultChatState();
      tab3.stratVersion = 1;
      document.getElementById("strategy-updated").classList.add("hidden");
      tab3.renderContextTags();
      tab3.renderChat([{ role: "bot", text: tab3._welcomeMessage(tab3.currentClient, tab3.currentSuggestions, tab3.currentBench) }]);
    },

    /** Renderizza i tag di contesto correnti sotto la strategia post-chat. */
    renderContextTags() {
      const box = document.getElementById("strat-context-tags");
      if (!box) return;
      const st = tab3.chatState || tab3._defaultChatState();
      const tags = [];
      if (st.tone && st.tone !== "default") {
        const map = { conservative: "Tono: conservativo", aggressive: "Tono: aggressivo", quickwin: "Tono: quick win", rorac: "Focus: RORAC" };
        tags.push(map[st.tone] || st.tone);
      }
      if (st.focusProducts.length) tags.push(`Focus prodotti: ${st.focusProducts.join(", ").toUpperCase()}`);
      if (st.excludeComplex) tags.push("Esclusi: strutturati / opzioni");
      if (!tags.length) { box.innerHTML = ""; return; }
      box.innerHTML = `<div class="text-[10px] uppercase tracking-wider opacity-70 mb-1">Contesto chat attivo</div>` +
        tags.map(t => `<span class="badge bg-white/20 text-white" style="margin-right:4px">${t}</span>`).join("");
    },

    /** Aggiorna lo stato conversazionale in base al messaggio dell'utente. */
    _updateChatStateFromMessage(msg) {
      const st = tab3.chatState;
      const lc = msg.toLowerCase();
      // Tono
      if (/(conservativ|prudent|sicur|basso rischio)/i.test(lc)) st.tone = "conservative";
      else if (/(aggressiv|spinta|massim|full cross)/i.test(lc)) st.tone = "aggressive";
      else if (/(quick.?win|veloce|rapid|subito)/i.test(lc)) st.tone = "quickwin";
      else if (/(rorac|margin|reddit)/i.test(lc)) st.tone = "rorac";
      // Focus prodotti
      const addP = p => { if (!st.focusProducts.includes(p)) st.focusProducts.push(p); };
      const removeP = p => { st.focusProducts = st.focusProducts.filter(x => x !== p); };
      if (/forward|fwd/i.test(lc) && !/(meno|no\s+forward|niente forward)/i.test(lc)) addP("forward");
      if (/\bspot\b/i.test(lc) && !/no\s+spot|niente spot/i.test(lc)) addP("spot");
      if (/swap|fxs/i.test(lc)) addP("swap");
      if (/(opzioni|opzion|tarf|collar)/i.test(lc) && !/(no opzioni|niente opzioni|esclud.*opzioni|meno.*opzion)/i.test(lc)) addP("options");
      if (/(no opzioni|niente opzioni|esclud.*opzioni|meno.*opzion|no.*strutturat|niente.*strutturat|non vuole prodott.*compless|senza.*compless)/i.test(lc)) {
        st.excludeComplex = true;
        removeP("options");
      }
      if (/(più\s+orientata.*forward|più\s+forward|focus.*forward|solo forward)/i.test(lc)) {
        st.focusProducts = ["forward"];
      }
      if (/(solo spot|focus.*spot)/i.test(lc)) st.focusProducts = ["spot"];
      if (/(solo swap|focus.*swap)/i.test(lc)) st.focusProducts = ["swap"];
      // Output requests
      if (/(mail|email|e-mail)/i.test(lc) && !st.outputRequests.includes("mail")) st.outputRequests.push("mail");
      if (/(script.*call|script.*chiamat|telefonat)/i.test(lc) && !st.outputRequests.includes("script")) st.outputRequests.push("script");
      if (/(meeting|prepar.*incontr)/i.test(lc) && !st.outputRequests.includes("meeting")) st.outputRequests.push("meeting");
      st.lastQuestion = msg;
    },

    /**
     * Filtra/riordina i suggerimenti in base allo stato conversazionale.
     */
    _filterSuggestionsByState(suggList) {
      const st = tab3.chatState;
      let out = suggList.slice();
      if (st.excludeComplex) {
        out = out.filter(s => !/opzioni|tarf|collar|strutturat/i.test(s.prodotto + " " + (s.titolo || "")));
      }
      if (st.focusProducts.length) {
        const productRx = {
          forward: /forward|fwd/i, spot: /spot/i, swap: /swap|fxs/i, options: /opzion|tarf|collar/i,
        };
        const boosted = [];
        const others = [];
        out.forEach(s => {
          const matches = st.focusProducts.some(p => productRx[p] && productRx[p].test(s.prodotto + " " + s.titolo));
          if (matches) boosted.push(s); else others.push(s);
        });
        out = boosted.concat(others);
      }
      if (st.tone === "conservative") {
        // privilegia hedging, cash, reporting; deprioritizza spinta cross-sell
        out.sort((a, b) => {
          const score = s => (/forward|hedging|cash management|reporting|advisory|cover/i.test(s.prodotto + s.titolo) ? -1 : 0) - (s.priorita === "Alta" ? 0.5 : 0);
          return score(a) - score(b);
        });
      } else if (st.tone === "aggressive") {
        // ordina per impatto RORAC stimato decrescente
        out.sort((a, b) => {
          const score = s => -parseFloat((s.impattoRorac || "0").replace(/[^0-9.,-]/g, "").replace(",", "."));
          return score(a) - score(b);
        });
      } else if (st.tone === "quickwin") {
        out.sort((a, b) => {
          const score = s => (s.effort === "Basso" ? -2 : (s.effort === "Medio" ? 0 : 1)) + (s.priorita === "Alta" ? -1 : 0);
          return score(a) - score(b);
        });
      } else if (st.tone === "rorac") {
        out.sort((a, b) => {
          const score = s => -parseFloat((s.impattoRorac || "0").replace(/[^0-9.,-]/g, "").replace(",", ".")) + (s.effort === "Alto" ? 0.4 : 0);
          return score(a) - score(b);
        });
      }
      return out;
    },

    /** Costruisce la strategy aggiornata in base allo stato conversazionale. */
    _buildStrategyFromState(cli, sugg, bench) {
      const st = tab3.chatState;
      const filtered = tab3._filterSuggestionsByState(sugg);
      let title;
      let limit = 4;
      let note = "";
      switch (st.tone) {
        case "conservative":
          title = `Strategia conservativa · ${cli.id_cliente?.slice(0, 12) || "Cliente"}`;
          note = "Filtro: hedging, cash management, reporting. Esclude strutturati e leveraged.";
          break;
        case "aggressive":
          title = `Strategia aggressiva · ${cli.id_cliente?.slice(0, 12) || "Cliente"}`;
          limit = Math.min(6, filtered.length);
          note = "Cross-sell completo. Massimizza impatto RORAC e share-of-wallet.";
          break;
        case "quickwin":
          title = `Quick win · ${cli.id_cliente?.slice(0, 12) || "Cliente"}`;
          limit = 3;
          note = "Solo azioni effort basso / priorità alta, deliverable in 30 giorni.";
          break;
        case "rorac":
          title = `Focus RORAC · ${cli.id_cliente?.slice(0, 12) || "Cliente"}`;
          note = "Ottimizzazione del ritorno per unità di capitale assorbito.";
          break;
        default:
          title = `Piano commerciale aggiornato · ${cli.id_cliente?.slice(0, 12) || "Cliente"}`;
          note = "Strategia ricalibrata in base alla conversazione corrente.";
      }
      if (st.focusProducts.length) {
        title += ` · focus ${st.focusProducts.map(p => p.toUpperCase()).join("/")}`;
      }
      const top = filtered.slice(0, limit);
      const steps = top.map(s => `${s.titolo} — ${s.prossimaAzione || s.prodotto}`);
      // Aggiungi step di output se richiesti
      if (st.outputRequests.includes("mail")) {
        steps.push("Inviare la mail commerciale al CFO (vedi bozza in chat).");
      }
      if (st.outputRequests.includes("script")) {
        steps.push("Eseguire la call commerciale con lo script preparato.");
      }
      if (st.outputRequests.includes("meeting")) {
        steps.push("Calendarizzare meeting con il CFO con materiale di pitch.");
      }
      if (!steps.length) {
        steps.push("Discovery call per qualificare i bisogni FX e affinare il pitch.");
      }
      return { title, steps, note };
    },

    /** Disegna la card strategia aggiornata. */
    _applyUpdatedStrategy(updated) {
      tab3.stratVersion += 1;
      document.getElementById("strat-version").textContent = `v${tab3.stratVersion}`;
      document.getElementById("strat-updated-title").textContent = updated.title;
      document.getElementById("strat-updated-list").innerHTML = updated.steps.map(s => `<li>${s}</li>`).join("");
      document.getElementById("strat-updated-note").textContent = updated.note || "";
      document.getElementById("strategy-updated").classList.remove("hidden");
      tab3.currentStrategy = updated;
      tab3.renderContextTags();
    },

    sendChat() {
      const input = document.getElementById("chat-input");
      const q = input.value.trim();
      if (!q || !tab3.currentClient) return;
      input.value = "";
      tab3.appendMsg("user", q);
      tab3.chatHistory.push({ role: "user", text: q });

      tab3.showTyping();
      // Latenza realistica (350-750ms)
      const delay = 350 + Math.random() * 400;
      setTimeout(() => {
        tab3.hideTyping();
        const ctx = {
          mode: "client",
          client: tab3.currentClient,
          suggestions: tab3.currentSuggestions || [],
          bench: tab3.currentBench,
          cashFlow: window.LAST_CASH_ANALYSIS,
        };
        let reply;
        try {
          reply = Agent.respond(q, ctx, tab3.chatState, tab3.chatHistory);
        } catch (e) {
          console.error("Agent error:", e);
          reply = { html: `<i>Mi è sfuggito qualcosa nell'elaborare la risposta. Riprovami la domanda in modo diverso o controlla la console.</i>` };
        }
        tab3.appendMsg("bot", reply.html, { html: true });
        tab3.chatHistory.push({ role: "bot", text: "[agent]" });

        // Aggiorna la strategia post-chat
        const updated = tab3._buildStrategyFromState(tab3.currentClient, tab3.currentSuggestions, tab3.currentBench);
        tab3._applyUpdatedStrategy(updated);
      }, delay);
    },

    /** @deprecated Sostituita da window.Agent.respond — mantenuta solo come archivio rule-based. */
    _generateChatReply_legacy(q) {
      const cli = tab3.currentClient;
      const sugg = tab3.currentSuggestions;
      const filtered = tab3._filterSuggestionsByState(sugg);
      const bench = tab3.currentBench;
      const cf = window.LAST_CASH_ANALYSIS;
      const st = tab3.chatState;
      const lc = q.toLowerCase();

      const cliName = cli.id_cliente || "Cliente";
      const ind = cli.industry || "—";
      const missing = (label) => `<span class="missing-data-pill">dato non disponibile</span><span class="text-ink-400 text-[11px]"> ${escapeHtml(label)}</span>`;

      function escapeHtml(s) {
        return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      }
      function block(label, body) {
        return `<div class="chat-reply-block"><strong class="chat-label">${escapeHtml(label)}</strong><br/>${body}</div>`;
      }
      function structured({ sintesi, evidenza, impatto, rischio, prossima, missingFields }) {
        const parts = [];
        if (sintesi) parts.push(block("Sintesi", sintesi));
        if (evidenza) parts.push(block("Evidenza dati", evidenza));
        if (impatto) parts.push(block("Impatto su RORAC", impatto));
        if (rischio) parts.push(block("Rischio / attenzione", rischio));
        if (prossima) parts.push(block("Prossima azione", prossima));
        if (missingFields && missingFields.length) {
          parts.push(block("Dati mancanti dichiarati",
            missingFields.map(f => `${missing(f)}`).join(" · ")));
        }
        return { html: parts.join("") };
      }
      function bullets(arr) { return "<ul>" + arr.map(x => `<li>${x}</li>`).join("") + "</ul>"; }

      // ============================
      // INTENT: prodotto da proporre
      // ============================
      if (/(quale prodott|prodott.*propor|propor.*per primo|prodott.*adatto|cosa propon)/i.test(lc)) {
        const first = filtered[0];
        if (!first) {
          return structured({
            sintesi: `Non ho identificato prodotti ad alta priorità per <b>${cliName}</b> dato il contesto attuale.`,
            prossima: "Schedulare un meeting di discovery per qualificare i bisogni FX/GTB.",
            missingFields: ["dettaglio volumi forward storici", "tariffe pricing esistenti"],
          });
        }
        return structured({
          sintesi: `Per <b>${cliName}</b> il prodotto da proporre per primo è <b>${escapeHtml(first.titolo)}</b> (prodotto bancario: ${escapeHtml(first.prodotto)}).`,
          evidenza: escapeHtml(first.evidenza) + "<br/>" + escapeHtml(first.peer),
          impatto: `Impatto stimato: <b>${escapeHtml(first.impattoRorac)}</b>.`,
          rischio: `Effort commerciale: ${escapeHtml(first.effort)}. Priorità: ${escapeHtml(first.priorita)}.`,
          prossima: escapeHtml(first.prossimaAzione),
        });
      }

      // ============================
      // INTENT: meeting CFO
      // ============================
      if (/(meeting.*cfo|prepar.*meeting|incontro.*cfo|prepar.*riunion)/i.test(lc)) {
        const top3 = filtered.slice(0, 3);
        const checklist = bullets([
          `<b>Apertura</b> (3 min): posizionamento di ${escapeHtml(cliName)} nel settore ${escapeHtml(ind)}.`,
          `<b>Hook dati</b> (5 min): Fatturato ${fmt.eurC(cli.fatturato)}, cross-border ${fmt.eurC(cli.cross_border)}, ${cli.num_prodotti_fx || 0}/4 prodotti FX attivi vs mediana peer ${bench.peerStat.prodotti.med.toFixed(1)}.`,
          `<b>Proposta</b> (10 min): ` + top3.map((s, i) => `(${i + 1}) ${escapeHtml(s.titolo)}`).join(" · "),
          `<b>Closing</b> (5 min): opportunità stimata <b>${fmt.eurC(bench.oppStimata)}</b>/anno se allineato a mediana peer.`,
          `<b>Next step</b>: condividere 1-pager + scheduling kick-off entro 2 settimane.`,
        ]);
        const missingFields = [];
        if (cli.rorac_stimato == null) missingFields.push("RORAC ufficiale (usato proxy)");
        if (bench.n < 10) missingFields.push("peer group ristretto (< 10 elementi)");
        return structured({
          sintesi: `Checklist meeting con CFO di <b>${escapeHtml(cliName)}</b>:`,
          evidenza: checklist,
          impatto: `Combinazione top 3 azioni: impatto cumulato stimato <b>${tab3._sumRorac(top3)}</b> p.p. RORAC.`,
          prossima: "Mandare in anticipo al CFO un 1-pager con queste 3 azioni e relative metriche.",
          missingFields,
        });
      }

      // ============================
      // INTENT: mail (chain-aware con tone)
      // ============================
      if (/(mail|email|e-mail|scriv.*mail)/i.test(lc)) {
        const first = filtered[0];
        const toneOpener = {
          conservative: "in un'ottica di gestione prudente del rischio cambio",
          aggressive:   "con un piano di sviluppo articolato e ambizioso",
          quickwin:     "con focus su azioni rapide a basso effort",
          rorac:        "con focus sull'ottimizzazione del ritorno per capitale assorbito",
        }[st.tone] || "in linea con il vostro profilo operativo";

        const fwdOnly = st.focusProducts.length === 1 && st.focusProducts[0] === "forward";
        const productSentence = fwdOnly
          ? "una strategia di copertura cambio basata su FX Forward, evitando strutturati complessi."
          : first ? `<b>${escapeHtml(first.titolo)}</b>: ${escapeHtml(first.razionale || "")}` : "una review completa della relazione FX.";

        const body = `<div class="bg-ink-50 border border-ink-100 rounded-lg p-3 mt-1 font-mono text-[12px]" style="white-space:pre-wrap; line-height:1.5">` +
          `<b>Oggetto:</b> Proposta partnership FX – ${escapeHtml(ind)}\n\n` +
          `Gentile [Nome CFO],\n\n` +
          `dall'analisi dei flussi della Vostra azienda, condotta dal nostro team CIB, emergono alcune evidenze rilevanti che vorremmo condividere ${escapeHtml(toneOpener)}:\n\n` +
          (cli.cross_border > 0 ? `• flussi cross-border 2025 di ${fmt.eurC(cli.cross_border)}\n` : "") +
          (cli.num_prodotti_fx < (bench.peerStat.prodotti.med || 2) ? `• penetrazione FX limitata (${cli.num_prodotti_fx}/4 prodotti vs mediana peer ${bench.peerStat.prodotti.med.toFixed(1)})\n` : "") +
          (bench.oppStimata > 1000 ? `• opportunità stimata di ${fmt.eurC(bench.oppStimata)}/anno se allineati alla mediana peer del settore\n` : "") +
          (cf ? `• analisi del Vostro estratto conto evidenzia ${cf.rows.filter(x => x.category === "Estero / Cross-Border").length} movimenti cross-border ricorrenti\n` : "") +
          `\nProponiamo ${fwdOnly ? "" : "in particolare "}${productSentence}\n\n` +
          `Saremmo lieti di approfondire in un incontro dedicato di 30 minuti con Lei e il Vostro team Tesoreria.\n\n` +
          `Cordiali saluti,\n[Nome Gestore]\nCorporate & Investment Banking</div>`;

        return structured({
          sintesi: `Bozza mail per <b>${escapeHtml(cliName)}</b> ${st.tone !== "default" ? `(tono: <b>${st.tone}</b>)` : ""}${fwdOnly ? " · focus FX Forward" : ""}:`,
          evidenza: body,
          prossima: "Personalizzare con il nome del CFO, allegare il 1-pager, inviare entro 48h.",
        });
      }

      // ============================
      // INTENT: script di call
      // ============================
      if (/(script|telefonat|chiamat.*comm|telefonata)/i.test(lc)) {
        const first = filtered[0];
        const cb = cli.cross_border || 0;
        const covPct = cli.copertura_crossborder != null ? fmt.pct(cli.copertura_crossborder) : "n/d";
        const peerCov = fmt.pct(bench.peerStat.cov.med);
        const script = bullets([
          `<b>Apertura</b> (15s): "Buongiorno, sono [Nome] del CIB di [Banca]. La chiamo perché abbiamo analizzato i Vostri flussi e c'è un'evidenza che volevo discutere."`,
          `<b>Hook dato</b> (30s): "Avete movimentato <b>${fmt.eurC(cb)}</b> in cross-border ma la copertura cambio è solo <b>${covPct}</b> — i peer del settore ${escapeHtml(ind)} sono mediamente al <b>${peerCov}</b>."`,
          `<b>Proposta</b> (60s): "Volevo proporvi <b>${escapeHtml(first?.prodotto || "una review FX")}</b>. ${escapeHtml(first?.razionale || "")} Impatto potenziale: <b>${escapeHtml(first?.impattoRorac || "TBD")}</b> di RORAC, con effort ${escapeHtml(first?.effort || "limitato")}."`,
          `<b>Obiezione tipo</b>: "Quanto ci costa?" → Spiegare che si tratta di execution su flussi esistenti, niente capitale assorbito straordinario.`,
          `<b>Close</b> (15s): "Le mando un'analisi di 1 pagina e fissiamo 30 min con il Vostro CFO la prossima settimana?"`,
        ]);
        return structured({
          sintesi: `Script di call (~3 min) per <b>${escapeHtml(cliName)}</b>:`,
          evidenza: script,
          prossima: "Esercitare lo script con un collega prima della chiamata; preparare 1-pager da mandare entro 1h dopo.",
          missingFields: cli.copertura_crossborder == null ? ["copertura cambio attuale del cliente"] : [],
        });
      }

      // ============================
      // INTENT: quick win
      // ============================
      if (/(quick.?win|prioritar|veloce|rapid|subito)/i.test(lc)) {
        const qw = filtered.filter(s => s.effort === "Basso" || s.priorita === "Alta").slice(0, 3);
        if (!qw.length) {
          return structured({
            sintesi: `Per <b>${escapeHtml(cliName)}</b> non sono presenti azioni a basso effort/alta priorità identificate.`,
            prossima: "Approfondimento dati o discovery call per identificare leve rapide.",
          });
        }
        const list = bullets(qw.map((s, i) =>
          `<b>(${i + 1}) ${escapeHtml(s.titolo)}</b> — ${escapeHtml(s.prossimaAzione)}<br/><span class="text-ink-400 text-[11px]">Impatto: ${escapeHtml(s.impattoRorac)} · Effort: ${escapeHtml(s.effort)} · Priorità: ${escapeHtml(s.priorita)}</span>`
        ));
        return structured({
          sintesi: `Top quick win per <b>${escapeHtml(cliName)}</b>:`,
          evidenza: list,
          impatto: `Combinazione: impatto stimato <b>${tab3._sumRorac(qw)}</b> p.p. RORAC, time-to-execute < 60 giorni.`,
          prossima: "Iniziare dall'azione (1): può partire entro 2 settimane.",
        });
      }

      // ============================
      // INTENT: conservative
      // ============================
      if (/(conservativ|prudent|sicur|basso rischio|no.*compless)/i.test(lc)) {
        return structured({
          sintesi: `Strategia ricalibrata in tono <b>conservativo</b> per ${escapeHtml(cliName)}.`,
          evidenza: bullets([
            "Privilegiati: FX Forward su flussi noti, cash management strutturato, reporting integrato, execution advisory.",
            "Esclusi: prodotti strutturati, opzioni leveraged, posizioni speculative.",
          ]),
          impatto: "Impatto RORAC più contenuto ma profilo di rischio basso. Pannello 'Strategia aggiornata' riflette il filtro.",
          prossima: "Validare l'approccio con il cliente in apertura di meeting — è coerente con un profilo CFO prudente.",
        });
      }

      // ============================
      // INTENT: aggressive
      // ============================
      if (/(aggressiv|spinta|massim|full cross)/i.test(lc)) {
        return structured({
          sintesi: `Strategia in tono <b>aggressivo</b> per ${escapeHtml(cliName)}: cross-sell completo sui ${filtered.length} suggerimenti identificati.`,
          impatto: `Impatto cumulato stimato: <b>${tab3._sumRorac(filtered.slice(0, 6))}</b> p.p. RORAC sui prossimi 12 mesi.`,
          rischio: "Effort commerciale elevato. Necessaria copertura senior + team prodotto dedicato. Monitorare la profondità della relazione per non saturare il cliente.",
          prossima: "Costruire un piano 90/180/360 giorni con milestones chiare e ownership condivisa.",
        });
      }

      // ============================
      // INTENT: focus prodotto specifico
      // ============================
      if (/forward|fwd/i.test(lc) && (st.focusProducts.includes("forward") || /focus|solo|orient.*forward|più.*forward/i.test(lc))) {
        const cb = cli.cross_border || 0;
        return structured({
          sintesi: `Strategia <b>focus FX Forward</b> per ${escapeHtml(cliName)}.`,
          evidenza: bullets([
            `Cross-border 2025: ${fmt.eurC(cb)}${cb > 0 ? " (base di esposizione)" : " — base esposizione limitata"}.`,
            `FX Forward ${cli.ha_fwd ? "già attivo" : "<b>non ancora attivo</b>"}: ${cli.ha_fwd ? "ampliare a più valute / aumentare quota coperta" : "opportunità greenfield."}`,
            `Coperture peer del settore mediamente al ${fmt.pct(bench.peerStat.cov.med)}, qui ${cli.copertura_crossborder != null ? fmt.pct(cli.copertura_crossborder) : "n/d"}.`,
          ]),
          impatto: "Coperture forward semplici aumentano i ricavi FX senza assorbire molto capitale (RORAC-friendly).",
          rischio: "Importante mappare con il cliente l'orizzonte temporale (3/6/12M) prima di chiudere la prima copertura.",
          prossima: "Proporre una copertura rolling pilota su uno specifico flusso USD/EUR ricorrente.",
          missingFields: cli.copertura_crossborder == null ? ["dettaglio copertura attuale per valuta"] : [],
        });
      }

      // ============================
      // INTENT: rorac improvement
      // ============================
      if (/rorac|margin|reddit/i.test(lc)) {
        return structured({
          sintesi: `Per migliorare il RORAC di <b>${escapeHtml(cliName)}</b> mantenendo il rischio controllato, tre leve principali:`,
          evidenza: bullets([
            "<b>Coperture FX strutturate</b> (Forward/Swap) — aumentano ricavi senza assorbire molto capitale.",
            "<b>Pricing tiering</b> su SPOT esistente — repricing selettivo senza nuovi prodotti.",
            "<b>Cash management efficiente</b> — riduce assorbimento di linea su scoperti tecnici.",
          ]),
          impatto: `Impatto cumulato: <b>${tab3._sumRorac(filtered.filter(s => /forward|cash|pricing|advisory/i.test(s.prodotto)).slice(0, 3))}</b> p.p. RORAC.`,
          rischio: "Il repricing va fatto selettivamente: cliente strategico, occhio a non rompere la relazione.",
          prossima: "Pricing review trimestrale con Trader/Sales + 1 copertura forward pilota nei prossimi 30 giorni.",
          missingFields: cli.rorac_stimato == null ? ["RORAC ufficiale (usato proxy basato su ricavi/capitale assorbito stimato)"] : [],
        });
      }

      // ============================
      // INTENT: peer info
      // ============================
      if (/(peer|stesso settore|chi stai confront|quali peer|confront)/i.test(lc)) {
        return structured({
          sintesi: `Peer group usato per il confronto di <b>${escapeHtml(cliName)}</b>:`,
          evidenza: bullets([
            `Settore: <b>${escapeHtml(cli.industry || "—")}</b>`,
            `Fascia fatturato: <b>${escapeHtml(cli.fascia_pon || "—")}</b>`,
            `Numerosità peer comparabili: <b>${bench.n}</b>`,
            `${bench.n < 10 ? "Peer < 10: ho rilassato il filtro al solo settore (fascia di fatturato ignorata) per avere significatività statistica." : "Peer ≥ 10: filtro settore + fascia di fatturato applicato."}`,
            `Mediana peer · Ricavi FX: <b>${fmt.eurC(bench.peerStat.ricavi.med)}</b>`,
            `Mediana peer · N° prodotti FX: <b>${bench.peerStat.prodotti.med.toFixed(1)}</b>`,
            `Mediana peer · Copertura cambio: <b>${fmt.pct(bench.peerStat.cov.med)}</b>`,
          ]),
        });
      }

      // ============================
      // INTENT: dati mancanti
      // ============================
      if (/(dati mancan|cosa manca|piu precis|dati non.*disponi)/i.test(lc)) {
        const miss = [];
        if (cli.rorac_stimato == null) miss.push("RORAC ufficiale: usato proxy = Ricavi FX / capitale assorbito stimato.");
        if (cli.copertura_crossborder == null) miss.push("Rapporto Copertura vs CrossBorder per questo cliente.");
        if (!cf) miss.push("Estratto conto del cliente (Tab 2 non caricato).");
        if (bench.n < 10) miss.push(`Peer group ristretto (${bench.n} elementi).`);
        if (!cli.ricavi_fx && cli.attivo_fx) miss.push("Dettaglio ricavi FX per canale (Voice/Inbiz/3rd-party).");
        if (!miss.length) miss.push("Tutti i dati principali sono presenti per il cliente.");
        return structured({
          sintesi: `Dati che mancano o sono surrogati per <b>${escapeHtml(cliName)}</b>:`,
          evidenza: bullets(miss.map(m => escapeHtml(m))),
          prossima: !cf
            ? "Caricare l'estratto conto nel Tab 2 per arricchire la diagnosi (anomalie + opportunità Cash Flow)."
            : "Procedere con i dati attuali: sufficienti per costruire un pitch credibile.",
        });
      }

      // ============================
      // INTENT: perché sottopenetrato
      // ============================
      if (/(perché.*sottopenetrat|perche.*sotto|perch.*non.*svilupp)/i.test(lc)) {
        const reasons = [];
        if ((cli.cross_border || 0) > 0 && !cli.ha_fwd) reasons.push(`Ha cross-border ${fmt.eurC(cli.cross_border)} ma <b>FX Forward non attivo</b> (trigger GAP-07).`);
        if (cli.copertura_crossborder != null && cli.copertura_crossborder < 20) reasons.push(`Copertura cambio attuale ${fmt.pct(cli.copertura_crossborder)} (< 20%) vs mediana peer ${fmt.pct(bench.peerStat.cov.med)}.`);
        if ((cli.trigger_attivi || []).includes("GAP-04")) reasons.push("Trigger <b>GAP-04 (Coperto da Competitor)</b>: opera FX con banche concorrenti.");
        if ((cli.trg_totali || 0) >= 6) reasons.push(`Numerosi trigger commerciali attivi (${cli.trg_totali}): contesto fertile ma non ancora monetizzato.`);
        if (!reasons.length) reasons.push("Cliente non particolarmente sottopenetrato: vedi Tab 3 sezione B per il radar di confronto.");
        return structured({
          sintesi: `Perché <b>${escapeHtml(cliName)}</b> risulta sottopenetrato:`,
          evidenza: bullets(reasons),
          prossima: "Trasformare ciascuna evidenza in proposta concreta — usare i suggerimenti della Sezione C come playbook.",
        });
      }

      // ============================
      // INTENT: azione domani mattina
      // ============================
      if (/(domani|oggi|imm.*azione|azione concret|cosa faccio)/i.test(lc)) {
        const first = filtered[0];
        return structured({
          sintesi: `Azione da fare nelle prossime 24h per <b>${escapeHtml(cliName)}</b>:`,
          evidenza: first ? `<b>${escapeHtml(first.titolo)}</b><br/>${escapeHtml(first.razionale)}` : "Discovery call con il cliente per qualificare bisogni FX.",
          prossima: first ? escapeHtml(first.prossimaAzione) : "Schedulare una call di 20 minuti questa settimana.",
          impatto: first ? `Impatto stimato: <b>${escapeHtml(first.impattoRorac)}</b>` : "TBD una volta qualificato il bisogno.",
        });
      }

      // ============================
      // INTENT: senza prodotti complessi
      // ============================
      if (/(non.*compless|senza.*compless|niente.*strutturat|più.*sempl)/i.test(lc)) {
        const simple = filtered.filter(s => !/opzioni|tarf|collar|strutturat/i.test(s.prodotto + s.titolo)).slice(0, 4);
        return structured({
          sintesi: `Strategia <b>senza prodotti complessi</b> per ${escapeHtml(cliName)} (filtro applicato):`,
          evidenza: bullets(simple.map((s, i) => `<b>(${i+1}) ${escapeHtml(s.titolo)}</b> — prodotto: ${escapeHtml(s.prodotto)}`)),
          rischio: "Restano fuori dal piano: opzioni strutturate, TARF, collar, derivati esotici.",
          prossima: simple[0] ? escapeHtml(simple[0].prossimaAzione) : "Discovery call per affinare il pitch su prodotti vanilla.",
        });
      }

      // ============================
      // FALLBACK INTELLIGENTE
      // ============================
      const cliCount = window.CIB_DATA && window.CIB_DATA.clients ? window.CIB_DATA.clients.length : 0;
      return structured({
        sintesi: `Ho preso nota della richiesta: <i>"${escapeHtml(q)}"</i>.`,
        evidenza: `Per <b>${escapeHtml(cliName)}</b> sono disponibili <b>${filtered.length}</b> suggerimenti (top priorità: "${escapeHtml(filtered[0]?.titolo || "—")}"). Il portafoglio gestito include ${cliCount} clienti totali.`,
        prossima: "Posso aiutarti con: <b>prioritizzazione</b> (Quale prodotto FX devo proporre per primo?), <b>tono</b> (rendi conservativa / aggressiva / quick win), <b>output</b> (mail per CFO / script di call), <b>focus prodotto</b> (più forward / meno opzioni), <b>analisi</b> (perché sottopenetrato / quali peer / dati mancanti).",
      });
    },

    /** Somma rapida degli impatti RORAC dichiarati nelle stringhe tipo "+1.0 – +1.8 p.p." */
    _sumRorac(arr) {
      let sumLo = 0, sumHi = 0;
      arr.forEach(s => {
        const m = String(s.impattoRorac || "").match(/([+\-]?\d+[.,]?\d*).*?([+\-]?\d+[.,]?\d*)/);
        if (m) {
          sumLo += parseFloat(m[1].replace(",", ".")) || 0;
          sumHi += parseFloat(m[2].replace(",", ".")) || 0;
        }
      });
      if (sumLo === 0 && sumHi === 0) return "+0.0 – +0.0";
      const sign = v => (v >= 0 ? "+" : "") + v.toFixed(1).replace(".", ",");
      return `${sign(sumLo)} – ${sign(sumHi)}`;
    },
  };

  // espongo tab3 per uso da tab1 (deep link)
  window.tab3 = tab3;

  // ===================================================================
  // ====================== TAB 4 · PORTAFOGLIO & AGENT =================
  // ===================================================================
  const tab4 = {
    currentRm: null,
    currentClients: [],
    currentBench: null,
    currentClusters: null,
    currentSuggestions: [],
    currentTopClients: [],
    chatHistory: [],
    chatState: Agent.defaultState(),
    stratVersion: 1,
    initialStrategy: null,

    init() {
      const data = core.loadClientData();
      const rms = Array.from(new Set(data.clients.map(c => c.rm).filter(Boolean))).sort();
      attachAutocomplete(
        document.getElementById("rm4-search"),
        document.getElementById("rm4-ac"),
        rms,
        v => tab4.load(v)
      );
      document.getElementById("rm4-load-btn").addEventListener("click", () => {
        const v = document.getElementById("rm4-search").value.trim();
        if (v) tab4.load(v);
      });
      document.getElementById("rm4-random-btn").addEventListener("click", () => {
        // Solo RM con portafoglio FX VALORIZZATO:
        //   - almeno 10 clienti totali (significatività statistica)
        //   - almeno 3 clienti attivi FX (sennò non c'è nulla da analizzare)
        //   - ricavi FX totali > 0 (portafoglio non spento)
        //   - almeno il 5% del portafoglio attivo (non puramente dormiente)
        let stats = core.computeAllRmStats().filter(x =>
          x.n >= 10 &&
          x.nAttivi >= 3 &&
          x.ricavoTotFX > 0 &&
          x.attivipct >= 5
        );
        // Fallback progressivi
        if (stats.length === 0) {
          stats = core.computeAllRmStats().filter(x => x.nAttivi >= 1 && x.ricavoTotFX > 0);
        }
        if (stats.length === 0) {
          stats = core.computeAllRmStats().filter(x => x.n >= 5);
        }
        const pick = stats[Math.floor(Math.random() * stats.length)];
        if (!pick) return;
        document.getElementById("rm4-search").value = pick.rm;
        tab4.load(pick.rm);
      });

      // Chat
      document.getElementById("p-chat-send").addEventListener("click", () => tab4.sendChat());
      document.getElementById("p-chat-input").addEventListener("keydown", e => {
        if (e.key === "Enter") { e.preventDefault(); tab4.sendChat(); }
      });
      document.querySelectorAll("#p-chat-suggestions [data-q]").forEach(b => {
        b.addEventListener("click", () => {
          document.getElementById("p-chat-input").value = b.dataset.q;
          tab4.sendChat();
        });
      });
      const resetBtn = document.getElementById("p-chat-reset");
      if (resetBtn) resetBtn.addEventListener("click", () => tab4.resetChat());
    },

    load(rmName) {
      const data = core.loadClientData();
      const lc = (rmName || "").trim().toLowerCase();
      const clients = data.clients.filter(c => (c.rm || "").toLowerCase() === lc);
      if (clients.length === 0) { alert(`RM "${rmName}" non trovato o senza clienti.`); return; }
      // Uso il nome canonico (case dei dati) per coerenza con benchmark cross-RM
      const canonRm = clients[0].rm;
      tab4.currentRm = canonRm;
      tab4.currentClients = clients;
      tab4.chatHistory = [];
      tab4.chatState = Agent.defaultState();
      tab4.stratVersion = 1;
      document.getElementById("t4-placeholder").classList.add("hidden");
      document.getElementById("t4-content").classList.remove("hidden");
      document.getElementById("p-strategy-updated").classList.add("hidden");

      // Compute analytics
      const k = core.calculatePortfolioKPIs(clients);
      const bench = core.benchmarkRm(canonRm);
      const cluObj = core.classifyClientsForPortfolio(clients);
      const sugg = core.generatePortfolioSuggestions(canonRm, clients, bench);
      const top = core.topPriorityClients(clients, 12);
      tab4.currentBench = bench;
      tab4.currentClusters = cluObj.clusters;
      tab4.currentSuggestions = sugg;
      tab4.currentTopClients = top;

      const el = id => document.getElementById(id);

      // KPI Section A
      el("p-rm").textContent = canonRm;
      el("p-grm").textContent = `GRM ${clients[0]?.grm || "—"}`;
      el("p-nclienti").textContent = fmt.num(clients.length);
      el("p-nclienti-sub").textContent = `${k.attiviFX} attivi FX · ${k.sottoFX} sotto`;
      el("p-pontot").textContent = fmt.eurC(k.ponTotal);
      el("p-ponmed").textContent = fmt.eurC(k.ponMedio);
      el("p-ponmediano").textContent = fmt.eurC(k.ponMediano);
      el("p-conctop5").textContent = fmt.pct(k.top5pctRev);
      el("p-conctop5-sub").textContent = `% Ricavi FX sui top 5 · Top 10: ${fmt.pct(k.top10pctRev)}`;

      el("p-ricfx").textContent = fmt.eurC(k.ricavoTotFX);
      el("p-ricfx-sub").textContent = `${k.attiviFX} attivi`;
      el("p-ricfxcli").textContent = fmt.eurC(clients.length > 0 ? k.ricavoTotFX / clients.length : 0);
      el("p-rorac").textContent = isFinite(k.roracMedio) && k.roracMedio > 0 ? fmt.pct(k.roracMedio) : "n/a";
      el("p-attivipct").textContent = fmt.pct(k.attiviFXPct);
      el("p-attivi-abs").textContent = `${k.attiviFX} clienti`;
      const sottoPct = clients.length > 0 ? (k.sottoFX / clients.length) * 100 : 0;
      el("p-sottopct").textContent = fmt.pct(sottoPct);
      el("p-sotto-abs").textContent = `${k.sottoFX} clienti`;
      el("p-potalto").textContent = `${k.potAlto + k.potMedio}`;
      el("p-potalto-sub").textContent = `${k.potAlto} alto + ${k.potMedio} medio`;

      // Section B - benchmark
      if (bench) {
        const fmtRank = r => r ? `#${r.pos} <span class="text-ink-400 text-[12px]">su ${r.total}</span>` : "—";
        el("p-rank-ric").innerHTML = fmtRank(bench.rankings.ricavoTotFX);
        el("p-rank-pen").innerHTML = fmtRank(bench.rankings.attivipct);
        el("p-rank-rorac").innerHTML = fmtRank(bench.rankings.roracMed);
        el("p-opp").textContent = fmt.eurC(bench.oppPortafoglio);
        // 3 scenari di uplift (mediana / top quartile / best performer)
        if (el("p-opp-med"))  el("p-opp-med").textContent  = fmt.eurC(bench.oppMediana);
        if (el("p-opp-q75"))  el("p-opp-q75").textContent  = fmt.eurC(bench.oppTopQuart);
        if (el("p-opp-best")) el("p-opp-best").textContent = fmt.eurC(bench.oppBest);

        // Narrative
        const weak = bench.rows.filter(r => r.higherBetter ? r.gap < 0 : r.gap > 0)
          .sort((a, b) => Math.abs(b.gap / (b.mean || 1)) - Math.abs(a.gap / (a.mean || 1)));
        const narr = weak.length
          ? `Il RM ${escapeHtml(canonRm)} si posiziona sotto la media degli altri RM su <b>${weak.slice(0, 2).map(r => r.label).join(" e ")}</b>. Gap principale: <b>${weak[0].label}</b> con scarto rilevante. Opportunità portafoglio stimata: <b>${fmt.eurC(bench.oppTopQuart)}</b>/anno se allineato al <b>top quartile</b> RM (scenario mediana: ${fmt.eurC(bench.oppMediana)}; scenario best: ${fmt.eurC(bench.oppBest)}).`
          : `Il RM ${escapeHtml(canonRm)} si posiziona sopra media su tutti i KPI principali — focus su retention e protezione del posizionamento.`;
        const outlierNote = bench.totalOutliersRemoved > 0
          ? ` <span class="badge bg-ink-50 border border-ink-100 text-ink-500 text-[10px]" title="Esclusi dal calcolo di media, top quartile e best (metodo IQR 1.5×)">${bench.totalOutliersRemoved} outlier RM esclusi</span>`
          : "";
        el("p-bench-narrative").innerHTML = narr + outlierNote;

        // Table benchmark
        const tbody = el("p-tbl-bench").querySelector("tbody");
        tbody.innerHTML = bench.rows.map(r => {
          const fmtVal = v => {
            switch (r.fmt) {
              case "eur": return fmt.eurC(v);
              case "pct": return fmt.pct(v);
              case "permille": return `${(v * 1000).toFixed(2)}‰`;
              case "num": return fmt.num(v);
              default: return v.toFixed(1);
            }
          };
          const gapV = r.gap;
          const gapClass = (r.higherBetter ? gapV >= 0 : gapV <= 0) ? "text-intesa-600" : "text-red-600";
          const gapSign = gapV >= 0 ? "+" : "";
          const interp = (r.higherBetter ? gapV >= 0 : gapV <= 0) ? "sopra media" : "gap commerciale";
          return `<tr>
            <td><b>${escapeHtml(r.label)}</b></td>
            <td class="text-right num">${fmtVal(r.selfVal)}</td>
            <td class="text-right num text-ink-500">${fmtVal(r.mean)}</td>
            <td class="text-right num text-ink-500">${fmtVal(r.q75)}</td>
            <td class="text-right num text-ink-500">${fmtVal(r.best)}</td>
            <td class="text-right num ${gapClass}"><b>${gapSign}${fmtVal(Math.abs(gapV))}</b></td>
            <td class="text-[12px] ${gapClass}">${interp}</td>
          </tr>`;
        }).join("");
      }

      // Render charts
      tab4.renderBenchChart(bench);
      tab4.renderOppMap(clients, cluObj.assignments, cluObj.clusters);
      tab4.renderFunnel(clients);
      tab4.renderConcentration(clients);
      tab4.renderRankChart(canonRm);

      // Section C - cluster cards
      const clCards = el("p-cluster-cards");
      clCards.innerHTML = Object.entries(cluObj.clusters)
        .filter(([_, info]) => info.clients.length > 0)
        .map(([name, info]) => `
          <div class="border-l-4 rounded-lg p-3 bg-ink-50 hover:bg-white transition cursor-pointer" style="border-color:${info.color}" data-info-id="section:p_sectionClusters">
            <div class="flex items-center justify-between">
              <div class="font-bold text-[14px]" style="color:${info.color}">${info.icon} ${escapeHtml(name)}</div>
              <span class="badge bg-white border border-ink-100">${info.clients.length} clienti</span>
            </div>
            <div class="text-[12px] text-ink-500 mt-1.5">${escapeHtml(info.azione)}</div>
            <div class="text-[11px] text-ink-400 mt-1.5">Esempi: ${info.clients.slice(0, 3).map(c => escapeHtml(c.id_cliente)).join(", ")}${info.clients.length > 3 ? "…" : ""}</div>
          </div>
        `).join("");

      // Top clienti table
      const tblTopBody = el("p-tbl-top").querySelector("tbody");
      tblTopBody.innerHTML = top.map(c => `
        <tr>
          <td><b>${escapeHtml(c.id_cliente)}</b></td>
          <td class="text-[12px]">${escapeHtml(c.industry || "—")}</td>
          <td class="text-right num">${fmt.eurC(c.fatturato)}</td>
          <td class="text-right num">${fmt.eurC(c.ricavi_fx)}</td>
          <td class="text-right num">${c.rorac_stimato != null ? fmt.pct(c.rorac_stimato) : "n/a"}</td>
          <td class="text-[12px]"><span class="badge" style="background:${cluObj.clusters[c._cluster]?.color || "#94a3b8"}20; color:${cluObj.clusters[c._cluster]?.color || "#94a3b8"}; border:1px solid ${cluObj.clusters[c._cluster]?.color || "#94a3b8"}40">${escapeHtml(c._cluster)}</span></td>
          <td class="text-[12px]">${escapeHtml(c.ha_fwd ? "FX Swap / Hedging" : "FX Forward")}</td>
          <td>${(c._cluster === "Difendere" || c._cluster === "Prioritari FX") ? '<span class="badge badge-red">Alta</span>' : '<span class="badge badge-blue">Media</span>'}</td>
          <td class="text-[12px]">${escapeHtml(cluObj.clusters[c._cluster]?.azione || "—").slice(0, 60)}…</td>
        </tr>
      `).join("");

      // Section D - suggerimenti portafoglio
      tab4.renderSuggestions(sugg);

      // Strategia iniziale
      const stratInit = core.generatePortfolioStrategy(canonRm, clients, sugg, bench);
      tab4.initialStrategy = stratInit;
      el("p-strat-initial-title").textContent = stratInit.title;
      el("p-strat-initial-list").innerHTML = stratInit.steps.map(s => `<li>${s}</li>`).join("");
      el("p-strat-initial-note").textContent = stratInit.note || "";

      // Reset chat
      tab4.resetChatUI();
    },

    renderBenchChart(bench) {
      if (!bench || !window.echarts) return;
      // 4 mini-grafici separati, ciascuno con la sua scala/formato nativi.
      // Ognuno mostra: RM | Media altri RM | Top quartile | Best performer.
      const charts = [
        { divId: "p-ch-bench-ric",   key: "ricavoCli",    fmt: "eur",      title: "Ricavi FX / cliente" },
        { divId: "p-ch-bench-pen",   key: "attivipct",    fmt: "pct",      title: "% Penetrazione FX" },
        { divId: "p-ch-bench-rorac", key: "roracMed",     fmt: "pct",      title: "RORAC medio" },
        { divId: "p-ch-bench-yield", key: "ricavoSuPon",  fmt: "permille", title: "Ricavi FX / Fatturato" },
      ];
      const formatVal = (v, f) => {
        if (v == null || !isFinite(v)) return "—";
        if (f === "eur") return fmt.eurC(v);
        if (f === "pct") return fmt.pct(v);
        if (f === "permille") return `${(v * 1000).toFixed(2)}‰`;
        return fmt.num(v);
      };

      charts.forEach(cfg => {
        const el = document.getElementById(cfg.divId);
        if (!el) return;
        const row = bench.rows.find(r => r.key === cfg.key);
        if (!row) return;
        const ch = echarts.getInstanceByDom(el) || echarts.init(el);

        // Categorie con etichette compatte; valori nativi (non normalizzati).
        const labels = ["RM", "Media altri", "Top quartile", "Best"];
        const values = [row.selfVal, row.mean, row.q75, row.best].map(v => +v || 0);
        const colors = ["#006D3F", "#94A3B8", "#3B82F6", "#C4A572"];

        // Per permille mostro asse in ‰ per leggibilità
        const isPermille = cfg.fmt === "permille";
        const displayVals = isPermille ? values.map(v => v * 1000) : values;
        const yAxisFmt = cfg.fmt === "eur"
          ? (v => fmt.eurC(v))
          : cfg.fmt === "pct"
            ? (v => `${v.toFixed(1)}%`)
            : isPermille
              ? (v => `${v.toFixed(2)}‰`)
              : (v => fmt.num(v));

        // Highlight RM con colore più intenso, label sempre visibile sopra
        const outlierNote = row.outlierCount > 0
          ? `${row.outlierCount} outlier esclusi`
          : "";
        ch.setOption({
          tooltip: {
            trigger: "axis",
            axisPointer: { type: "shadow" },
            formatter: (params) => {
              const p = params[0];
              const note = row.outlierCount > 0
                ? `<br/><span style="color:#94a3b8;font-size:10px">Calcolato su ${row.nUsed}/${row.nTotal} RM (${row.outlierCount} outlier esclusi · IQR 1.5×)</span>`
                : "";
              return `<b>${escapeHtml(labels[p.dataIndex])}</b><br/>${escapeHtml(cfg.title)}: <b>${formatVal(values[p.dataIndex], cfg.fmt)}</b>${note}`;
            },
          },
          graphic: outlierNote ? [{
            type: "text",
            right: 6, top: 4,
            style: {
              text: outlierNote,
              fontSize: 9,
              fill: "#94a3b8",
              fontStyle: "italic",
            },
          }] : [],
          grid: { left: 8, right: 12, top: 30, bottom: 28, containLabel: true },
          xAxis: {
            type: "category",
            data: labels,
            axisLabel: { interval: 0, fontSize: 10, color: "#475569" },
            axisLine: { lineStyle: { color: "#cbd5e1" } },
          },
          yAxis: {
            type: "value",
            axisLabel: { formatter: yAxisFmt, fontSize: 9, color: "#94a3b8" },
            splitLine: { lineStyle: { color: "#f1f5f9" } },
          },
          series: [{
            type: "bar",
            data: displayVals.map((v, i) => ({
              value: v,
              itemStyle: { color: colors[i], borderRadius: [4, 4, 0, 0] },
            })),
            barMaxWidth: 36,
            label: {
              show: true,
              position: "top",
              fontSize: 10,
              fontWeight: 600,
              color: "#1e293b",
              formatter: (p) => formatVal(values[p.dataIndex], cfg.fmt),
            },
          }],
        });
      });
    },

    renderOppMap(clients, assignments, clusters) {
      const el = document.getElementById("p-ch-oppmap");
      if (!el || !window.echarts) return;
      const ch = echarts.getInstanceByDom(el) || echarts.init(el);
      const dataByCluster = {};
      Object.keys(clusters).forEach(k => { dataByCluster[k] = []; });
      const potSize = { "Alto": 24, "Medio": 16, "Basso": 9, "Trascurabile": 6 };
      clients.forEach(c => {
        const cl = assignments.get(c.id_cliente) || "Bassa priorità";
        dataByCluster[cl].push({
          value: [Math.max(1, c.fatturato || 1), Math.max(1, c.ricavi_fx || 1)],
          name: c.id_cliente,
          symbolSize: potSize[c.potenziale || "Trascurabile"] || 6,
          itemStyle: { color: clusters[cl].color, opacity: 0.7 },
          cliente: c,
        });
      });
      ch.setOption({
        tooltip: {
          trigger: "item",
          formatter: p => {
            const c = p.data.cliente;
            return `<b>${escapeHtml(c.id_cliente)}</b><br/>${escapeHtml(c.industry || "—")}<br/>Fatturato: ${fmt.eurC(c.fatturato)}<br/>Ricavi FX: ${fmt.eurC(c.ricavi_fx)}<br/>Cluster: <i>${escapeHtml(p.seriesName)}</i><br/>Potenziale: ${escapeHtml(c.potenziale || "—")}`;
          },
        },
        legend: { top: 4, left: "center", textStyle: { fontSize: 10 } },
        grid: { left: 60, right: 20, top: 50, bottom: 50, containLabel: true },
        xAxis: { type: "log", name: "Fatturato (€)", nameLocation: "middle", nameGap: 28, min: 1, axisLabel: { formatter: v => fmt.eurC(v) } },
        yAxis: { type: "log", name: "Ricavi FX (€)", nameLocation: "middle", nameGap: 42, min: 1, axisLabel: { formatter: v => fmt.eurC(v) } },
        series: Object.entries(dataByCluster).filter(([_, arr]) => arr.length > 0).map(([name, data]) => ({
          name, type: "scatter", data,
        })),
      });
    },

    renderFunnel(clients) {
      const el = document.getElementById("p-ch-funnel");
      if (!el || !window.echarts) return;
      const ch = echarts.getInstanceByDom(el) || echarts.init(el);
      const data = core.portfolioFunnel(clients);
      ch.setOption({
        tooltip: { trigger: "item", formatter: "{b}<br/><b>{c}</b> clienti" },
        legend: { show: false },
        series: [{
          name: "Funnel", type: "funnel", left: "8%", right: "8%", top: 20, bottom: 20,
          minSize: "20%", maxSize: "100%", sort: "descending", gap: 4,
          label: { show: true, position: "inside", fontSize: 12, fontWeight: 600, formatter: "{b}\n{c}" },
          labelLine: { show: false },
          itemStyle: { borderColor: "#fff", borderWidth: 2 },
          data: data.map((d, i) => ({ value: d.value, name: d.name, itemStyle: { color: ["#006D3F", "#0F7C50", "#3B82F6", "#C4A572", "#7C3AED"][i] } })),
        }],
      });
    },

    renderConcentration(clients) {
      const el = document.getElementById("p-ch-conc");
      if (!el || !window.echarts) return;
      const ch = echarts.getInstanceByDom(el) || echarts.init(el);
      // Concentrazione calcolata sui RICAVI FX (= valore portafoglio CIB FX).
      const curve = core.paretoCurve(clients, "ricavi_fx");
      if (!curve.length) { ch.clear(); return; }
      const xs = curve.map(p => p.x);
      const ys = curve.map(p => parseFloat(p.cum.toFixed(2)));
      const total = curve.length; // clienti FX-attivi (con Ricavi FX > 0)
      const crossoverIdx = curve.findIndex(p => p.cum >= 80);
      const crossoverX = crossoverIdx >= 0 ? curve[crossoverIdx].x : total;
      const crossoverPct = total > 0 ? (crossoverX / total) * 100 : 100;

      ch.setOption({
        tooltip: { trigger: "axis", formatter: p => `Cliente FX-attivo #${p[0].axisValue}<br/>Ricavi FX cum: <b>${p[0].data}%</b>` },
        grid: { left: 50, right: 20, top: 30, bottom: 40, containLabel: true },
        xAxis: { type: "category", data: xs, name: "Clienti FX-attivi (ordinati per Ricavi FX ↓)", nameLocation: "middle", nameGap: 24, axisLabel: { fontSize: 10, interval: Math.max(1, Math.floor(total / 8)) } },
        yAxis: { type: "value", name: "% Ricavi FX cumulati", max: 100, axisLabel: { formatter: "{value}%", fontSize: 10 } },
        series: [{
          name: "Ricavi FX cumulati", type: "line", data: ys, smooth: true,
          areaStyle: { color: "rgba(0,109,63,0.15)" },
          lineStyle: { color: "#006D3F", width: 2 },
          symbol: "none",
          markLine: {
            silent: true,
            symbol: "none",
            label: { formatter: "80%", position: "end", color: "#C4A572", fontWeight: 700 },
            data: [{ yAxis: 80, lineStyle: { color: "#C4A572", type: "dashed" } }],
          },
          markPoint: crossoverIdx >= 0 ? {
            symbolSize: 50, symbolOffset: [0, -10],
            label: { formatter: () => `80% Ricavi FX\n${crossoverX} su ${total}`, fontSize: 10, fontWeight: 700, color: "#fff" },
            itemStyle: { color: "#C4A572" },
            data: [{ xAxis: String(crossoverX), yAxis: 80 }],
          } : undefined,
        }],
      });

      // Narrative
      const narr = document.getElementById("p-ch-conc-narrative");
      if (narr) {
        let cls = "low"; let msg = "";
        if (crossoverPct <= 20) { cls = "high"; msg = `<b>Alta concentrazione sui Ricavi FX</b>: il 20% dei clienti FX-attivi (${crossoverX}/${total}) genera l'80% dei Ricavi FX. Portafoglio rischioso → priorità retention sui top contributori + diversificazione.`; }
        else if (crossoverPct <= 40) { cls = "med"; msg = `<b>Media concentrazione sui Ricavi FX</b>: l'80% dei Ricavi FX è su ${crossoverX} clienti su ${total} FX-attivi (${fmt.pct(crossoverPct)}). Portafoglio bilanciato, attenzione a non perdere i top.`; }
        else { cls = "low"; msg = `<b>Bassa concentrazione sui Ricavi FX</b>: i Ricavi FX sono distribuiti su ${crossoverX} clienti su ${total} FX-attivi (${fmt.pct(crossoverPct)}). Portafoglio ben diversificato sul valore FX.`; }
        narr.className = `conc-narrative ${cls}`;
        narr.innerHTML = msg;
        narr.style.display = "block";
      }
    },

    renderRankChart(rmName) {
      const el = document.getElementById("p-ch-rank");
      if (!el || !window.echarts) return;
      const ch = echarts.getInstanceByDom(el) || echarts.init(el);
      const stats = core.computeAllRmStats().slice();
      // ordino per penetrazione decrescente
      stats.sort((a, b) => (b.attivipct || 0) - (a.attivipct || 0));
      const labels = stats.map(s => s.rm);
      const vals = stats.map(s => parseFloat((s.attivipct || 0).toFixed(1)));
      const colors = stats.map(s => s.rm === rmName ? "#006D3F" : "#CBD5E1");
      ch.setOption({
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, formatter: p => `${escapeHtml(p[0].name)}<br/>% Penetrazione FX: <b>${p[0].data}%</b>` },
        grid: { left: 60, right: 20, top: 20, bottom: 40, containLabel: true },
        xAxis: { type: "category", data: labels, axisLabel: { show: false }, name: "RM (asc → desc per penetrazione)", nameLocation: "middle", nameGap: 12 },
        yAxis: { type: "value", name: "% Penetrazione FX", max: 100, axisLabel: { formatter: "{value}%" } },
        series: [{ type: "bar", data: vals, itemStyle: { color: (p) => colors[p.dataIndex] } }],
      });
    },

    renderSuggestions(sugg) {
      const grid = document.getElementById("p-grid-sugg");
      if (!grid) return;
      if (!sugg || !sugg.length) {
        grid.innerHTML = `<div class="text-ink-400 text-center p-6">Nessun suggerimento di portafoglio attivo: il portafoglio è ben presidiato sui criteri standard.</div>`;
        return;
      }
      const prioColor = { "Alta": "#DC2626", "Media": "#C4A572", "Bassa": "#94A3B8" };
      grid.innerHTML = sugg.map(s => `
        <div class="border border-ink-100 rounded-lg p-4 hover:shadow-md transition cursor-pointer bg-white" data-port-sugg="${escapeHtml(s.titolo)}">
          <div class="flex items-start justify-between gap-2 mb-2">
            <div class="text-[14px] font-bold text-ink-700">${escapeHtml(s.titolo)}</div>
            <span class="badge text-white" style="background:${prioColor[s.priorita] || "#94A3B8"}">${escapeHtml(s.priorita)}</span>
          </div>
          <div class="text-[11px] text-ink-400 mb-2">Cluster: ${escapeHtml(s.cluster)} · ${s.nClienti} clienti</div>
          <div class="text-[12px] text-ink-600 mb-2"><b>Evidenza:</b> ${escapeHtml(s.evidenza)}</div>
          <div class="text-[11px] text-ink-500 mb-1.5">${escapeHtml(s.benchmark || "")}</div>
          <div class="grid grid-cols-3 gap-2 text-[11px] mb-2 pt-2 border-t border-ink-100">
            <div><div class="text-ink-400">Prodotto</div><div class="font-semibold">${escapeHtml(s.prodotto)}</div></div>
            <div><div class="text-ink-400">Impatto FX</div><div class="font-semibold text-intesa-600">${escapeHtml(s.impattoRicavi)}</div></div>
            <div><div class="text-ink-400">RORAC</div><div class="font-semibold">${escapeHtml(s.impattoRorac)}</div></div>
          </div>
          <div class="text-[11px] text-ink-400 mb-1">Top: ${(s.clientiPrincipali || []).slice(0, 4).map(escapeHtml).join(", ")}</div>
          <div class="text-[12px] text-ink-600 mt-2 pt-2 border-t border-ink-100"><b>Next:</b> ${escapeHtml(s.azione)}</div>
          <div class="text-[11px] text-ink-400 mt-1">Effort: ${escapeHtml(s.effort)}</div>
        </div>
      `).join("");

      // Click → info modal con dettaglio
      grid.querySelectorAll("[data-port-sugg]").forEach((node, idx) => {
        const item = sugg[idx];
        node.addEventListener("click", e => {
          if (window.INFO_DEF && window.INFO_DEF.suggestion && window.INFO_DEF.suggestion.suggestionDetail) {
            const def = window.INFO_DEF.suggestion.suggestionDetail(item);
            InfoModal.open(null, def);
          }
        });
      });
    },

    resetChatUI() {
      const messages = document.getElementById("p-chat-messages");
      if (!messages) return;
      messages.innerHTML = "";
      const opening = `Ciao, sono il tuo sparring partner commerciale per il portafoglio <b>${escapeHtml(tab4.currentRm)}</b>. Ho già letto i ${tab4.currentClients.length} clienti, il benchmark vs gli altri RM e i ${tab4.currentSuggestions.length} suggerimenti di portafoglio attivi. Scrivimi liberamente come faresti con un collega senior: posso ragionarti sopra, prepararti mail/script, costruire un'agenda settimanale o una campagna mirata.`;
      tab4.appendMsg("bot", opening, { html: true });
    },

    appendMsg(role, text, opts) {
      const wrap = document.getElementById("p-chat-messages");
      if (!wrap) return null;
      const div = document.createElement("div");
      // Riusiamo le stesse classi della chat di Tab 3 (definite nel CSS principale).
      div.className = `chat-bubble ${role === "user" ? "chat-user" : "chat-bot"} fade-in`;
      if (opts && opts.html) {
        div.innerHTML = text;
      } else {
        div.textContent = text;
      }
      wrap.appendChild(div);
      wrap.scrollTop = wrap.scrollHeight;
      return div;
    },

    showTyping() {
      const wrap = document.getElementById("p-chat-messages");
      if (!wrap) return;
      const div = document.createElement("div");
      div.id = "p-chat-typing";
      div.className = "chat-bubble chat-bot fade-in";
      div.innerHTML = '<span class="typing-dots"><span></span><span></span><span></span></span>';
      wrap.appendChild(div);
      wrap.scrollTop = wrap.scrollHeight;
    },
    hideTyping() {
      const t = document.getElementById("p-chat-typing");
      if (t) t.remove();
    },

    sendChat() {
      const input = document.getElementById("p-chat-input");
      if (!input) return;
      const q = input.value.trim();
      if (!q) return;
      // Guard: nessun portafoglio caricato → comunichiamolo in chat invece di restare muti.
      if (!tab4.currentRm) {
        tab4.appendMsg(
          "bot",
          "Per usare lo sparring partner di portafoglio devi prima <b>caricare un RM</b>: digita il nome nella barra in alto oppure usa l'icona della lente per un esempio random.",
          { html: true }
        );
        return;
      }
      input.value = "";
      tab4.appendMsg("user", q);
      tab4.chatHistory.push({ role: "user", text: q });
      tab4.showTyping();
      const delay = 400 + Math.random() * 500;
      setTimeout(() => {
        try {
          tab4.hideTyping();
          const ctx = {
            mode: "portfolio",
            rm: tab4.currentRm,
            clients: tab4.currentClients || [],
            bench: tab4.currentBench || null,
            clusters: tab4.currentClusters || null,
            suggestions: tab4.currentSuggestions || [],
            topClients: tab4.currentTopClients || [],
          };
          let reply;
          try {
            reply = Agent.respond(q, ctx, tab4.chatState, tab4.chatHistory);
          } catch (e) {
            console.error("[tab4] Agent.respond error:", e);
            reply = { html: "<i>Si è verificato un errore nell'elaborazione della risposta. Riprova con una formulazione diversa.</i>" };
          }
          if (!reply || !reply.html) {
            reply = { html: "<i>Nessuna risposta generata.</i>" };
          }
          tab4.appendMsg("bot", reply.html, { html: true });
          tab4.chatHistory.push({ role: "bot", text: "[agent]" });
          try {
            tab4._applyUpdatedStrategy();
          } catch (e) {
            console.error("[tab4] _applyUpdatedStrategy error:", e);
          }
        } catch (e) {
          console.error("[tab4] sendChat fatal error:", e);
          tab4.hideTyping();
          tab4.appendMsg("bot", "<i>Errore imprevisto nella chat. Controlla la console per i dettagli.</i>", { html: true });
        }
      }, delay);
    },

    resetChat() {
      tab4.chatHistory = [];
      tab4.chatState = Agent.defaultState();
      tab4.stratVersion = 1;
      document.getElementById("p-strategy-updated").classList.add("hidden");
      tab4.resetChatUI();
    },

    _applyUpdatedStrategy() {
      // Costruisce la strategia post-chat coerente con il chatState
      const st = tab4.chatState || Agent.defaultState();
      // Guard: senza strategia iniziale (es. RM non ancora caricato a fondo) non aggiorniamo nulla.
      if (!tab4.initialStrategy) return;
      const init = tab4.initialStrategy;
      const sugg = Agent.filterSuggestionsByState(tab4.currentSuggestions || [], st);
      const top = (tab4.currentTopClients || []).slice(0, 5);
      let title = init.title || `Piano commerciale portafoglio · ${tab4.currentRm || ""}`;
      let steps = [];
      let note = init.note || "";
      const tagBits = [];
      if (st.tone === "aggressive") {
        title = `Piano aggressivo · ${tab4.currentRm}`;
        steps = sugg.slice(0, 4).map(s => `${s.titolo} (${s.nClienti} clienti, priorità ${s.priorita}) — ${s.azione}`);
        note = "Filtro: massimizzazione impatto, accettato effort più alto.";
        tagBits.push("Tono: <b>aggressivo</b>");
      } else if (st.tone === "conservative") {
        title = `Piano prudente · ${tab4.currentRm}`;
        steps = sugg.slice(0, 4).map(s => `${s.titolo} — ${s.azione}`);
        note = "Filtro: priorità a hedging, retention e azioni a basso rischio.";
        tagBits.push("Tono: <b>conservativo</b>");
      } else if (st.tone === "quickwin") {
        title = `Solo quick win · ${tab4.currentRm}`;
        steps = sugg.filter(s => s.effort === "Basso" || s.effort === "Medio").slice(0, 4).map(s => `${s.titolo} (effort ${s.effort}) — ${s.azione}`);
        note = "Filtro: solo azioni a effort Basso/Medio attivabili in 2-4 settimane.";
        tagBits.push("Tono: <b>quick win</b>");
      } else {
        steps = sugg.slice(0, 4).map(s => `${s.titolo} — ${s.azione}`);
      }
      if (st.focusProducts && st.focusProducts.length) {
        tagBits.push(`Focus prodotti: <b>${st.focusProducts.map(p => p.toUpperCase()).join("/")}</b>`);
      }
      if (st.excludeComplex) tagBits.push("Esclusi prodotti complessi");
      if (st.outputRequests.includes("mail")) tagBits.push("Mail richiesta");
      if (st.outputRequests.includes("script")) tagBits.push("Script richiesto");
      // Intent-specific augmentations
      const last = tab4.chatHistory.filter(m => m.role === "user").pop();
      const lc = (last && last.text || "").toLowerCase();
      if (/agenda|piano.*giorni|5 giorni|prossim.*giorni|settimana/.test(lc)) {
        steps = steps.slice(0, 2).concat([
          "Lun: preparazione fascicoli top 3 + 1-pager.",
          "Mar-Mer: 5-6 call mirate sui clienti prioritari.",
          "Gio-Ven: 1 meeting key client + invio proposte scritte.",
        ]);
        title = `Agenda operativa · ${tab4.currentRm}`;
      }
      if (/ridurre.*concentr|diversific/.test(lc)) {
        steps = ["Mantenere presidio top 5 (review trimestrale).", "Sviluppare mid-tier ad alto potenziale (10-15 clienti).", "3 contatti/mese × 6 mesi."].concat(steps.slice(0, 1));
        title = `Riduzione concentrazione · ${tab4.currentRm}`;
      }
      if (/campagna.*forward|fx forward/.test(lc)) {
        const target = (tab4.currentClients || []).filter(c => !c.ha_fwd && (c.cross_border || 0) > 0).length;
        steps = [
          `Campagna FX Forward su ${target} clienti target`,
          "Mail apri-campagna + script di call",
          "3-4 meeting/settimana per 4 settimane",
          "KPI: 25% conversion = nuove relazioni Forward attive",
        ];
        title = `Campagna FX Forward · ${tab4.currentRm}`;
      }
      if (!steps.length) steps = (init.steps || []).slice();
      tab4.stratVersion += 1;
      const setText = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
      const setHtml = (id, v) => { const el = document.getElementById(id); if (el) el.innerHTML = v; };
      setText("p-strat-updated-title", title);
      setHtml("p-strat-updated-list", steps.map(s => `<li>${s}</li>`).join(""));
      setText("p-strat-updated-note", note);
      setText("p-strat-version", `v${tab4.stratVersion}`);
      setHtml("p-strat-context-tags", tagBits.length
        ? tagBits.map(t => `<span class="badge bg-white/15 text-white border border-white/20 mr-1.5">${t}</span>`).join("")
        : `<span class="badge bg-white/15 text-white border border-white/20">Nessun filtro attivo</span>`);
      const card = document.getElementById("p-strategy-updated");
      if (card) card.classList.remove("hidden");
    },
  };
  window.tab4 = tab4;

  // ===================================================================
  // INIT
  // ===================================================================
  document.addEventListener("DOMContentLoaded", () => {
    if (!window.CIB_DATA) {
      console.error("CIB_DATA mancante. Eseguire prepare_data.py.");
      document.getElementById("t1-placeholder").innerHTML =
        `<div class="notice notice-err">File <code>data.js</code> non caricato.</div>`;
    }
    if (!window.INFO_DEF) {
      console.warn("INFO_DEF mancante (infoDefinitions.js non caricato). Le spiegazioni mostreranno un fallback.");
    }
    InfoModal.init();
    tab1.init();
    tab2.init();
    tab3.init();
    tab4.init();
  });

})();
