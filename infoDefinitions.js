/* =====================================================================
   infoDefinitions.js
   ---------------------------------------------------------------------
   Modulo centralizzato di TUTTE le definizioni esplicative per KPI,
   grafici, tabelle, sezioni e suggerimenti della dashboard CIB.

   Struttura di ogni definizione:
   {
     title:                    string,        // titolo modal
     description:              string,        // descrizione breve
     calculation?:             string,        // metodo di calcolo
     formula?:                 string,        // formula matematica
     variables?:               string[],      // variabili usate
     assumptions?:             string,        // assunzioni
     managerialInterpretation: string,        // lettura manageriale
     suggestedActions?:        string[],      // azioni commerciali
     notes?:                   string,        // note / limiti
   }

   Tutto carica su window.INFO_DEF
   ===================================================================== */

window.INFO_DEF = (function () {
  "use strict";

  // ===================================================================
  // KPI definitions
  // ===================================================================
  const kpi = {
    // ---------- TAB 1 ----------
    totalClients: {
      title: "Numero totale clienti",
      description: "Quanti clienti appartengono al portafoglio del gestore selezionato.",
      calculation: "Conteggio dei clienti unici associati al gestore selezionato.",
      formula: "Numero clienti = count(distinct ID cliente | RM = gestore)",
      variables: ["RM (gestore)", "ID cliente"],
      assumptions: "Ogni cliente ha un identificativo univoco nel file sorgente.",
      managerialInterpretation: "Dà la dimensione commerciale del portafoglio. Un numero alto può indicare frammentazione, un numero basso può indicare un portafoglio molto concentrato su pochi clienti rilevanti.",
      suggestedActions: [
        "Valutare se il portafoglio è troppo frammentato (molti clienti piccoli) o troppo concentrato (pochi clienti grandi)",
        "Leggere il dato insieme alla curva di concentrazione del Fatturato",
      ],
    },
    totalPON: {
      title: "Fatturato aggregato del portafoglio",
      description: "Somma dei fatturati di tutti i clienti del gestore. Misura la DIMENSIONE clienti, non la performance: il valore del portafoglio nel mondo CIB FX si legge sui Ricavi FX.",
      calculation: "Somma del Fatturato di tutti i clienti del gestore (colonna Excel 'Fatturato').",
      formula: "Fatturato aggregato = Σ Fatturato(cliente i)  per i ∈ portafoglio gestore",
      variables: ["RM", "ID cliente", "Fatturato (colonna Excel 'Fatturato')"],
      assumptions: "Nel jargon CIB il termine 'PON' a livello cliente è equivalente al fatturato — qui si usa la dicitura 'Fatturato' per evitare ambiguità tra dimensione cliente e valore del portafoglio (Ricavi FX).",
      managerialInterpretation: "Indica quanto sono 'grandi' (per fatturato) i clienti del portafoglio. NON è una metrica di performance del gestore: per quella usa 'Ricavi FX totali'.",
      suggestedActions: [
        "Confrontare con la concentrazione Top 5 / Top 10 per capire se la dimensione dipende da pochi clienti",
        "Usare insieme a Ricavi FX totali per capire se il valore FX è proporzionato alla dimensione clienti",
      ],
    },
    avgPON: {
      title: "Fatturato medio per cliente",
      description: "Dimensione media dei clienti del portafoglio (fatturato).",
      calculation: "Media aritmetica del Fatturato sui clienti del gestore.",
      formula: "Fatturato medio = Fatturato aggregato / Numero clienti",
      variables: ["Fatturato cliente (colonna Excel 'Fatturato')", "Numero clienti"],
      assumptions: "Una media è sensibile agli outlier: confrontare sempre con la mediana.",
      managerialInterpretation: "Se la media è molto più alta della mediana, ci sono clienti molto grandi che 'tirano' la media. Significa portafoglio con cluster polarizzato (pochi grandi vs molti piccoli).",
      suggestedActions: [
        "Se media >> mediana, segmentare ulteriormente il portafoglio per priorità commerciale",
      ],
    },
    medianPON: {
      title: "Fatturato mediano per cliente",
      description: "Il fatturato 'tipico' del portafoglio, resistente agli outlier.",
      calculation: "Mediana del Fatturato sui clienti del gestore.",
      formula: "Fatturato mediano = mediana(Fatturato cliente)",
      variables: ["Fatturato cliente (colonna Excel 'Fatturato')"],
      managerialInterpretation: "È un indicatore più robusto della media per descrivere il cliente 'tipico' del gestore.",
      suggestedActions: [
        "Confrontare media e mediana per capire il livello di skewness del portafoglio",
      ],
    },
    top5Concentration: {
      title: "Concentrazione Top 5 sui Ricavi FX",
      description: "Quota dei RICAVI FX del portafoglio generata dai 5 clienti che producono più ricavi FX. È la concentrazione del VALORE del portafoglio CIB FX. La sub-label riporta anche la concentrazione sul Fatturato (= dimensione clienti) per riferimento.",
      calculation: "Ordina i clienti per Ricavi FX decrescente, somma i Ricavi FX dei primi 5, dividi per i Ricavi FX totali del portafoglio.",
      formula: "Top5 % Ricavi FX = Σ Ricavi FX(top5 per ricavi) / Ricavi FX totali × 100",
      variables: ["Ricavi FX per cliente (Totale Revenues Cash)", "Ricavi FX totali portafoglio"],
      assumptions: "I clienti non attivi su FX (Ricavi FX = 0) non contribuiscono né al numeratore né alla classifica top 5. Se il portafoglio ha pochi clienti attivi FX, la concentrazione sarà naturalmente alta.",
      managerialInterpretation: "Misura quanto i ricavi FX dipendono da pochi clienti. > 60% = portafoglio FX molto fragile (perdere un top client significa perdere ~10-15% dei ricavi del RM). < 30% = portafoglio FX diversificato.",
      suggestedActions: [
        "Se > 60%: piano retention strutturato sui top 5 contributori FX + sviluppo mid-tier per ribilanciare",
        "Se < 30%: focus su crescita aggregata (più sottopenetrati attivati, più cross-sell)",
        "Confrontare con peer RM (Tab 2): se concentrazione molto sopra la media, il modello è più rischioso",
      ],
    },
    top10Concentration: {
      title: "Concentrazione Top 10 sui Ricavi FX",
      description: "Quota dei Ricavi FX del portafoglio generata dai 10 clienti più contributori. Sub-label riporta anche la versione su Fatturato come riferimento.",
      calculation: "Stesso calcolo della Top 5 ma sui primi 10 clienti ordinati per Ricavi FX.",
      formula: "Top10 % Ricavi FX = Σ Ricavi FX(top10) / Ricavi FX totali × 100",
      variables: ["Ricavi FX per cliente", "Ricavi FX totali portafoglio"],
      managerialInterpretation: "Se la Top 10 supera l'80-90% dei Ricavi FX, il portafoglio è strutturalmente concentrato e richiede coverage dedicata sui top contributori.",
      suggestedActions: [
        "Vedi anche il grafico 'Curva di concentrazione Ricavi FX'",
        "Lavorare sul mid-tier (6°-30° per Ricavi FX) per allungare la coda di contribuzione",
      ],
    },
    activeFX: {
      title: "Clienti attivi FX",
      description: "Quanti clienti del portafoglio hanno operatività FX in corso.",
      calculation: "Conteggio dei clienti con almeno un contratto FX oppure ricavi FX > 0.",
      formula: "Attivi FX = count(cliente | num_contratti_FX > 0 OR ricavi_FX > 0)",
      variables: ["Num Contratti FX", "Totale Revenues Cash FX"],
      assumptions: "Operatività FX rilevata via Database 1; clienti che operano FX solo con banche terze non risultano qui (questi sono identificati invece dal trigger GAP-04).",
      managerialInterpretation: "Misura la penetrazione del prodotto FX nel portafoglio. Più è alta, più la base FX è consolidata; più è bassa, più c'è potenziale di sviluppo greenfield.",
      suggestedActions: [
        "Confrontare con i clienti 'sottopenetrati' per identificare la pipeline di sviluppo",
      ],
    },
    underPenFX: {
      title: "Clienti sottopenetrati su FX",
      description: "Clienti del portafoglio attualmente non attivi sul prodotto FX (o sotto-soglia).",
      calculation: "Differenza tra clienti totali e clienti attivi FX.",
      formula: "Sottopenetrati = Numero clienti totali − Clienti attivi FX",
      variables: ["Numero clienti", "Clienti attivi FX"],
      managerialInterpretation: "Sono il bacino primario di sviluppo. Filtrando per cross-border > 0 si identificano i target più caldi per attività di proposizione FX.",
      suggestedActions: [
        "Usare il filtro 'Sotto-penetrati' nella tabella clienti per estrarre la pipeline",
        "Prioritizzare per fascia di fatturato e presenza di flussi cross-border",
      ],
    },
    totalRevFX: {
      title: "Ricavi FX totali (VALORE PORTAFOGLIO)",
      description: "KPI principale del portafoglio del gestore CIB FX: identifica il VALORE del portafoglio. È il riferimento per qualsiasi confronto vs peer e per il calcolo delle opportunità.",
      calculation: "Somma dei ricavi FX (Totale Revenues Cash) di tutti i clienti del gestore.",
      formula: "Ricavi FX totali = Σ Ricavi FX(cliente i)",
      variables: ["Totale Revenues Cash - CTV EUR"],
      assumptions: "Include solo ricavi FX cash via Database 1; non include opzioni o derivati strutturati. I clienti non attivi su FX contribuiscono 0 (nel file Excel originale erano NaN → trattati come 0).",
      managerialInterpretation: "È il KPI economico principale di performance FX del gestore. Va letto insieme alla variazione YoY (Delta FX) e al confronto vs altri RM (Tab 2). A livello portafoglio il valore di business è qui (i ricavi FX), non sul fatturato aggregato.",
      suggestedActions: [
        "Confrontare con la mediana/top quartile dei peer RM (Tab 2) per capire il proprio posizionamento",
        "Identificare i top contributori e i clienti in calo (trigger TRD-02/03)",
        "Spingere attivazione FX dei sottopenetrati se il valore è sotto la mediana peer",
      ],
    },
    avgRevFX: {
      title: "Ricavi FX medi per cliente attivo",
      description: "Ricavo FX medio per ogni cliente attivo sul prodotto FX.",
      calculation: "Ricavi FX totali diviso il numero di clienti attivi FX (non sul totale dei clienti).",
      formula: "Ricavo medio = Ricavi FX totali / Clienti attivi FX",
      variables: ["Ricavi FX", "Clienti attivi FX"],
      managerialInterpretation: "Misura la profondità di penetrazione FX per cliente attivo. Un valore basso può indicare pricing aggressivo o operatività limitata a spot.",
      suggestedActions: [
        "Se basso → review pricing su spot + upsell verso forward/swap",
      ],
    },
    avgRorac: {
      title: "RORAC medio (stimato)",
      description: "RORAC medio del portafoglio, calcolato come proxy.",
      calculation: "Per ogni cliente con ricavi FX > 0, si calcola RORAC = Ricavi FX / capitale assorbito stimato. Poi se ne fa la media.",
      formula: "RORAC cliente = Ricavi FX / max(Margine linea NATURA 04 , Totale Attivo × 10%)",
      variables: ["Ricavi FX", "MARGINE UTILIZZO NATURA 04", "Totale Attivo"],
      assumptions: "Il file sorgente non contiene un RORAC esplicito. Il valore è un PROXY didattico costruito sulla migliore informazione disponibile (margine linea o, in mancanza, totale attivo × 10% come capitale economico stimato).",
      managerialInterpretation: "Indicatore di qualità della relazione FX. Un RORAC elevato (>15%) indica una relazione molto remunerativa rispetto al capitale assorbito; valori bassi richiedono review pricing o repricing selettivo.",
      suggestedActions: [
        "Identificare clienti con RORAC < soglia per pricing review",
        "Cercare leve di cross-sell FX a basso assorbimento di capitale (es. spot, forward semplici)",
      ],
      notes: "RORAC dichiarato esplicitamente come 'stimato' anche nelle UI per non confonderlo con il RORAC ufficiale di banca.",
    },
    lowRorac: {
      title: "Clienti con RORAC sotto soglia",
      description: "Quanti clienti del portafoglio hanno RORAC stimato < 10%.",
      calculation: "Conteggio dei clienti con RORAC stimato calcolabile e inferiore alla soglia di 10%.",
      formula: "Low RORAC count = count(cliente | RORAC < 10%)",
      variables: ["RORAC stimato"],
      assumptions: "Soglia 10% scelta arbitrariamente come cut-off prudente; configurabile.",
      managerialInterpretation: "Pool di clienti da rivedere prioritariamente: o si recupera margine via repricing/cross-sell, o si valuta una de-prioritizzazione commerciale.",
      suggestedActions: [
        "Filtrare la tabella su 'RORAC sotto soglia' e generare una lista di repricing review",
        "Distinguere tra RORAC basso strutturale (cliente piccolo) e RORAC basso anomalo (cliente grande male prezzato)",
      ],
    },
    potHigh: {
      title: "Clienti con potenziale Alto",
      description: "Clienti che combinano forti trigger commerciali attivi e sotto-penetrazione FX.",
      calculation: "Cliente con ≥ 6 trigger commerciali totali attivi E ricavi FX < 5.000 €.",
      formula: "Pot. Alto = count(cliente | # Trigger Totali Attivi ≥ 6 AND Ricavi FX < 5.000 €)",
      variables: ["# Trigger Totali Attivi", "Ricavi FX"],
      assumptions: "Combinazione di alto numero di segnali commerciali (CrossBorder, GAP, TRD, UPS) e basso volume FX corrente: è il profilo target dello sviluppo.",
      managerialInterpretation: "È la pipeline più calda. Sono clienti dove dati e business case sono già allineati: serve solo l'azione commerciale.",
      suggestedActions: [
        "Schedulare almeno un meeting/call commerciale per ognuno entro il trimestre",
        "Usare la Tab 3 per generare il piano cliente-per-cliente",
      ],
    },
    potMedium: {
      title: "Clienti con potenziale Medio",
      description: "Clienti con discreto numero di trigger attivi ma profilo già parzialmente sviluppato.",
      calculation: "Cliente con ≥ 4 trigger commerciali totali attivi che non sono già classificati 'Alto'.",
      formula: "Pot. Medio = count(cliente | # Trigger Totali Attivi ∈ [4, 5])",
      variables: ["# Trigger Totali Attivi"],
      managerialInterpretation: "Pipeline secondaria. Sviluppo tipicamente via upsell e ampliamento di prodotti già attivi.",
      suggestedActions: [
        "Approfondire con peer benchmarking nel Tab 3 per identificare i gap specifici",
      ],
    },
    crossBorderTot: {
      title: "Volumi CrossBorder totali",
      description: "Volume aggregato di flussi import/export del portafoglio.",
      calculation: "Somma dei volumi cross-border 2025 di tutti i clienti del gestore.",
      formula: "CrossBorder tot = Σ Volumi CrossBorder 2025(cliente)",
      variables: ["Totali Volumi CrossBorder 2025"],
      assumptions: "Volumi rilevati da EBSO (Estero Bancario Sistema Operativo).",
      managerialInterpretation: "Misura la base potenziale di domanda FX latente nel portafoglio (ogni € di cross-border è esposizione cambio potenziale).",
      suggestedActions: [
        "Confrontare con il Rapporto di Copertura medio: se basso, opportunità enorme di hedging",
      ],
    },
    fxCoverage: {
      title: "Copertura cambio media",
      description: "Quota media dei flussi cross-border coperti via prodotti FX strutturati.",
      calculation: "Media (sui clienti con dato disponibile) del rapporto tra coperture FX e volumi cross-border.",
      formula: "Copertura % = media(Nozionale FX / Volumi CrossBorder)",
      variables: ["Nozionale FX cliente", "Totali Volumi CrossBorder"],
      assumptions: "Calcolato solo sui clienti con copertura > 0; clienti senza copertura non sono inclusi nella media.",
      managerialInterpretation: "Tipicamente è bassa (< 20%) e segnala una grossa opportunità di hedging strutturato (FX Forward/Swap rolling).",
      suggestedActions: [
        "Lanciare campagna FX Forward su clienti con cross-border > 5M e copertura < 20%",
      ],
    },
    freeMargin: {
      title: "Margine linee FX libero",
      description: "Capacità inutilizzata di linee FX (natura 04) sul portafoglio.",
      calculation: "Somma del margine non utilizzato delle linee FX dei clienti del portafoglio.",
      formula: "Margine libero = Σ (Accordato − |Utilizzato|) per Natura 04",
      variables: ["ACCORDATO NATURA 04", "UTILIZZATO NATURA 04"],
      managerialInterpretation: "Capacità immediatamente disponibile per nuove operazioni FX senza dover passare per delibere di linea.",
      suggestedActions: [
        "Mappa clienti con margine alto E zero operatività: target perfetto per execution rapida",
      ],
    },
    triggerTotal: {
      title: "Trigger commerciali totali",
      description: "Somma di tutti i trigger commerciali attivi sui clienti del portafoglio.",
      calculation: "Somma del campo '# Trigger Totali Attivi' su tutti i clienti del gestore.",
      formula: "Trigger tot = Σ # Trigger Totali Attivi(cliente)",
      variables: ["# Trigger EXP/GAP/TRD/UPS/CAN/LIN/GRP Attivi"],
      assumptions: "I trigger sono 80+ flag rule-based pre-calcolati nel file sorgente (vedi foglio 'Nota Metodologica Trigger').",
      managerialInterpretation: "Indicatore aggregato della 'temperatura commerciale' del portafoglio.",
      suggestedActions: [
        "Drill-down per cliente nella tabella in basso per vedere chi ha più trigger attivi",
      ],
    },

    // ---------- TAB 2 ----------
    cfPeriod: {
      title: "Periodo analizzato",
      description: "Range temporale coperto dai movimenti caricati dall'estratto conto.",
      calculation: "Data minima e massima dei movimenti validi nel file caricato.",
      variables: ["Data movimento"],
      managerialInterpretation: "Un periodo lungo (≥ 6 mesi) consente analisi stagionali e identificazione di pattern ricorrenti più affidabili.",
    },
    cfNumMov: {
      title: "Numero movimenti",
      description: "Quanti movimenti validi sono presenti nell'estratto conto caricato.",
      calculation: "Conteggio righe valide (data + importo non nullo).",
      formula: "Numero mov. = count(movimento)",
      variables: ["Data", "Importo"],
      managerialInterpretation: "Volume operativo del conto. Volumi alti (es. > 500/mese) suggeriscono automazione e cash management strutturato.",
    },
    cfTotIn: {
      title: "Totale entrate",
      description: "Somma di tutti i flussi in entrata nel periodo.",
      calculation: "Somma degli importi positivi (Avere).",
      formula: "Tot. entrate = Σ importo(mov. | importo > 0)",
      variables: ["Importo movimento (segno positivo)"],
      managerialInterpretation: "Misura il volume di incassi nel periodo. Va letto rispetto al fatturato cliente per stimare la share-of-wallet della relazione bancaria.",
      suggestedActions: [
        "Confrontare con il Fatturato del cliente: se totale entrate << Fatturato, il cliente opera anche con altre banche",
      ],
    },
    cfTotOut: {
      title: "Totale uscite",
      description: "Somma di tutti i flussi in uscita nel periodo.",
      calculation: "Somma degli importi negativi (Dare).",
      formula: "Tot. uscite = Σ importo(mov. | importo < 0)",
      variables: ["Importo movimento (segno negativo)"],
      managerialInterpretation: "Volume operativo passivo. Una concentrazione su poche categorie (es. trasporti, F24) caratterizza il business model.",
    },
    cfNetBalance: {
      title: "Saldo netto periodo",
      description: "Differenza tra entrate e uscite nel periodo.",
      calculation: "Totale entrate − totale uscite (in valore assoluto).",
      formula: "Saldo netto = Σ importo entrate − |Σ importo uscite|",
      variables: ["Importo movimento", "Segno movimento"],
      managerialInterpretation: "Positivo = generazione di cassa nel periodo. Vicino a zero o negativo = assorbimento di cassa, possibile bisogno di linee elastic o ottimizzazione tesoreria.",
      suggestedActions: [
        "Se negativo: indagare se è stagionale o strutturale",
        "Se molto positivo: proporre remunerazione picchi (time deposit, MM fund)",
      ],
    },
    cfNegDays: {
      title: "Giorni con saldo negativo",
      description: "Quanti giorni del periodo il saldo è stato sotto zero.",
      calculation: "Costruzione della serie giornaliera del saldo cumulato e conteggio dei giorni con saldo < 0.",
      formula: "GG neg = count(giorno | saldo(giorno) < 0)",
      variables: ["Saldo giornaliero", "Saldo iniziale stimato"],
      assumptions: "Se il file non contiene il saldo iniziale, viene stimato a 320.000 € (assunzione documentata).",
      managerialInterpretation: "Rischio sconfinamento e costo interessi passivi su scoperto. Anche pochi giorni > 0 implicano una linea elastic non ottimizzata.",
      suggestedActions: [
        "Proporre linea hot money / commercial paper line",
        "Reverse factoring per smoothing dei pagamenti",
      ],
    },
    cfTicketIn: {
      title: "Ticket medio incassi",
      description: "Valore medio di un singolo movimento in entrata.",
      formula: "Ticket medio in = Tot. entrate / Numero movimenti entrata",
      variables: ["Importo movimento entrata", "Numero movimenti entrata"],
      managerialInterpretation: "Identifica il modello commerciale del cliente: ticket alto = pochi clienti grandi (B2B); ticket basso = molti clienti piccoli (retail/wholesale).",
    },
    cfTicketOut: {
      title: "Ticket medio uscite",
      description: "Valore medio di un singolo movimento in uscita.",
      formula: "Ticket medio out = |Tot. uscite| / Numero movimenti uscita",
      variables: ["Importo movimento uscita", "Numero movimenti uscita"],
      managerialInterpretation: "Molti ticket piccoli = potenziale ottimizzazione su pacchetti flat bonifici. Pochi ticket grandi = focus su FX e payment hedging.",
    },
    cfVolatility: {
      title: "Volatilità saldo (CV)",
      description: "Coefficient of Variation del saldo giornaliero: misura quanto oscilla il saldo nel periodo.",
      calculation: "Deviazione standard del saldo / valore assoluto del saldo medio.",
      formula: "CV % = (σ saldo / |μ saldo|) × 100",
      variables: ["Saldo giornaliero"],
      managerialInterpretation: "Volatilità alta (> 50%) indica una tesoreria non smoothed: opportunità di cash management dinamico, sweep automatico, time deposit short term.",
    },
    cfPeakDays: {
      title: "Giorni con picchi di liquidità",
      description: "Quanti giorni il saldo ha superato +1.5σ rispetto al saldo medio.",
      calculation: "Identifica i giorni in cui il saldo è 'anormalmente alto' (sopra +1.5σ).",
      formula: "Picchi = count(giorno | saldo > μ + 1.5σ)",
      variables: ["Saldo giornaliero", "σ saldo", "μ saldo"],
      managerialInterpretation: "Liquidità giacente improduttiva sul c/c ordinario. Sono opportunità immediate di remunerazione.",
      suggestedActions: [
        "Sweep automatico verso time deposit o money market fund",
      ],
    },
    cfTop5Conc: {
      title: "Concentrazione Top 5 controparti",
      description: "% del volume totale movimentato concentrato sui primi 5 partner di transazione.",
      calculation: "Volume cumulato (entrate + uscite) dei top 5 partner diviso il volume totale movimentato.",
      formula: "Top5 % = Σ |volume(top5 controparti)| / Σ |volume| × 100",
      variables: ["Importo movimento", "Controparte"],
      managerialInterpretation: "Valori > 60% segnalano dipendenza forte da pochi partner: rischio commerciale alto.",
      suggestedActions: [
        "Per gli incassi: valutare credit insurance",
        "Per le uscite: rinegoziare condizioni con i top fornitori",
      ],
    },
    cfRecInflows: {
      title: "% incassi ricorrenti",
      description: "Quota degli incassi proveniente da controparti con pattern ricorrente.",
      calculation: "Una controparte è 'ricorrente' se ha ≥ 4 movimenti con cadenza settimanale, quindicinale o mensile. Il KPI è la quota dei suoi incassi sul totale.",
      formula: "% rec. in = Σ incassi(controparti ricorrenti) / Σ incassi totali × 100",
      variables: ["Importo entrata", "Numero movimenti per controparte", "Intervalli medi"],
      managerialInterpretation: "Quota alta = base ricavi prevedibile. Quota bassa = business one-shot, maggiore variabilità.",
    },

    // ---------- TAB 3 ----------
    cliId: {
      title: "Identificativo cliente",
      description: "ID univoco del cliente nel sistema CIB e codice del gruppo commerciale di appartenenza.",
      variables: ["ID cliente", "Codice Gruppo Commerciale"],
      managerialInterpretation: "Un cliente che appartiene a un gruppo commerciale numeroso può richiedere coordinamento multi-rapporto.",
    },
    cliRm: {
      title: "Gestore (RM) e GRM",
      description: "Relationship Manager titolare e Group RM di riferimento.",
      variables: ["RM", "GRM"],
      managerialInterpretation: "Conoscere la struttura RM/GRM è fondamentale per attivare i giusti livelli di escalation o di partnership commerciale.",
    },
    cliIndustry: {
      title: "Settore e cluster commerciale",
      description: "Industry di appartenenza e cluster commerciale (Ambition, Top Client, ecc.).",
      variables: ["Industry", "Cluster Commerciale"],
      managerialInterpretation: "Determina il peer group di benchmarking e il livello di intensità commerciale atteso.",
    },
    cliPon: {
      title: "Fatturato del cliente",
      description: "Dimensione economica del cliente espressa via fatturato (colonna Excel 'Fatturato').",
      formula: "Fatturato cliente = colonna 'Fatturato' (da bilancio più recente disponibile)",
      variables: ["Fatturato", "Data bilancio"],
      assumptions: "Il termine 'PON cliente' è equivalente al fatturato nella prassi CIB italiana.",
      managerialInterpretation: "Determina la fascia dimensionale (Micro / Small / Mid / Large / Corporate) e influenza il peer group.",
    },
    cliRicaviFx: {
      title: "Ricavi FX del cliente",
      description: "Ricavi FX generati dal cliente nell'anno corrente, con variazione YoY.",
      formula: "Ricavi FX = Totale Revenues Cash FX; ΔYoY = Delta FX (variazione anno su anno)",
      variables: ["Totale Revenues Cash - CTV EUR", "Delta FX YoY"],
      managerialInterpretation: "Variazione negativa significativa (TRD-02 'Forte Calo') è un campanello d'allarme: indagare cause + competitor activity.",
    },
    cliRorac: {
      title: "RORAC stimato cliente",
      description: "RORAC stimato del cliente basato sui ricavi FX e sul capitale economico.",
      formula: "RORAC = Ricavi FX / max(Margine linea, Totale Attivo × 10%) × 100",
      variables: ["Ricavi FX", "MARGINE NATURA 04", "Totale Attivo"],
      assumptions: "Valore stimato. Vedi anche la card 'RORAC medio (stimato)' del Tab 1.",
      managerialInterpretation: "Migliorare il RORAC richiede o aumento ricavi o riduzione capitale assorbito. Le coperture FX semplici (forward) tipicamente aumentano i ricavi senza consumare molta linea.",
    },
    cliCrossBorder: {
      title: "Volumi CrossBorder cliente",
      description: "Flussi import/export del cliente nel 2025 rilevati da EBSO.",
      variables: ["Totali Volumi CrossBorder 2025"],
      managerialInterpretation: "Base di esposizione cambio teorica. Se grande ma copertura bassa = grande opportunità FX.",
    },
    cliCoverage: {
      title: "Copertura cambio cliente",
      description: "% dei flussi cross-border coperti via prodotti FX bancari.",
      formula: "Copertura = Nozionale FX / Volumi CrossBorder × 100",
      variables: ["Nozionale FX", "Totali Volumi CrossBorder"],
      managerialInterpretation: "Una copertura del 0% con cross-border importanti = trigger GAP-07 attivo = opportunità immediata.",
    },
    cliProductsFx: {
      title: "Prodotti FX attivi",
      description: "Quali prodotti FX (SPOT/FWD/FXS/DCS) il cliente usa attualmente con la banca.",
      variables: ["Ha SPOT", "Ha FWD", "Ha FXS", "Ha DCS"],
      managerialInterpretation: "0 prodotti = greenfield. 1 prodotto (tipicamente SPOT) = upsell verso FWD. 2+ prodotti = relazione strutturata, focus su retention e pricing.",
    },
    cliCurrencies: {
      title: "Valute attive",
      description: "Divise sulle quali il cliente opera con la banca.",
      variables: ["Valute CASH", "Divise SPOT/FWD/FXS/DCS"],
      managerialInterpretation: "Una sola valuta attiva con flussi multi-paese = trigger GAP-08 = opportunità multi-currency coverage.",
    },
    cliChannel: {
      title: "Canale prevalente",
      description: "Mix dei canali di esecuzione FX (Voice, Inbiz, Piattaforma Terza).",
      variables: ["Canali CASH", "% Volumi per Canale"],
      managerialInterpretation: "Operatività Voice al 100% su volumi grandi → opportunità di migrazione digitale (Inbiz) e di execution advisory.",
    },
    cliTriggers: {
      title: "Trigger commerciali attivi",
      description: "Numero e tipologia di trigger commerciali rule-based attivi sul cliente.",
      variables: ["# Trigger EXP/GAP/TRD/UPS/CAN/LIN/GRP/SGN/ESC"],
      managerialInterpretation: "Sintetizza in un numero quanti segnali commerciali sono attivi. ≥6 = profilo molto caldo. La distribuzione per categoria suggerisce DOVE intervenire (EXP = esposizione, GAP = copertura, TRD = trend, UPS = upsell, CAN = canale).",
    },
    peerGapRicavi: {
      title: "Gap Ricavi FX vs peer",
      description: "Differenza tra mediana ricavi FX dei peer e ricavi FX del cliente.",
      formula: "Gap ricavi = Mediana(Ricavi FX peer) − Ricavi FX cliente",
      variables: ["Ricavi FX", "Industry", "Fascia fatturato"],
      assumptions: "I peer sono clienti dello stesso settore e fascia di fatturato; se < 10 peer, si rilassa al solo settore.",
      managerialInterpretation: "Positivo = cliente sottopenetrato rispetto ai pari. È la stima diretta del 'denaro lasciato sul tavolo'.",
      suggestedActions: [
        "Costruire business case di pitch usando questo gap come benchmark",
      ],
    },
    peerGapProd: {
      title: "Gap penetrazione prodotti FX vs peer",
      description: "Differenza tra il numero mediano di prodotti FX attivi sui peer e quello del cliente.",
      formula: "Gap prodotti = Mediana(N prodotti FX peer) − N prodotti FX cliente",
      variables: ["Ha SPOT/FWD/FXS/DCS", "Industry", "Fascia fatturato"],
      managerialInterpretation: "Se positivo, il cliente è meno 'attrezzato' dei peer: opportunità di product cross-selling.",
    },
    peerOpportunity: {
      title: "Opportunità stimata",
      description: "Stima dei ricavi FX aggiuntivi annui se il cliente fosse allineato alla mediana dei peer.",
      formula: "Opportunità = max(0, Mediana Ricavi FX peer − Ricavi FX cliente)",
      variables: ["Ricavi FX cliente", "Ricavi FX peer (mediana)"],
      assumptions: "Stima di massimo teorico assumendo execution perfetta; in pratica le campagne commerciali catturano una frazione del gap (tipicamente 30-50%).",
      managerialInterpretation: "Numero da portare in meeting con il CFO come 'value at stake'.",
    },

    // ---------- TAB 4 · PORTAFOGLIO & AGENT ----------
    p_rm: {
      title: "RM e GRM del portafoglio",
      description: "Relationship Manager titolare e Group Relationship Manager di riferimento.",
      variables: ["RM", "GRM"],
      managerialInterpretation: "Identifica la struttura organizzativa che gestisce il portafoglio.",
    },
    p_nclienti: {
      title: "Numero clienti del portafoglio",
      description: "Quanti clienti sono nel portafoglio del RM selezionato.",
      calculation: "Conteggio dei clienti unici associati al RM.",
      variables: ["RM", "ID cliente"],
      managerialInterpretation: "Va sempre letto insieme alla concentrazione: un portafoglio con molti clienti può essere frammentato; uno con pochi può essere concentrato.",
    },
    p_pontot: {
      title: "Fatturato aggregato del portafoglio",
      description: "Somma dei fatturati dei clienti gestiti dal RM. È una misura di DIMENSIONE clienti, non di valore portafoglio. Per il valore vedi 'Ricavi FX totali'.",
      formula: "Fatturato aggregato = Σ Fatturato(cliente i ∈ RM)",
      variables: ["RM", "Fatturato (colonna Excel 'Fatturato')"],
      assumptions: "Nel jargon CIB italiano 'PON cliente' è equivalente al fatturato. A livello PORTAFOGLIO la dimensione di business si misura però sui Ricavi FX (mondo CIB FX). Questo KPI serve solo come contesto dimensionale.",
      managerialInterpretation: "Confronto della 'taglia' clienti del portafoglio. NON usarlo come KPI di performance del RM (per quello usa Ricavi FX totali).",
    },
    p_ponmed: {
      title: "Fatturato medio per cliente",
      description: "Dimensione media dei clienti del RM (per fatturato).",
      formula: "Fatturato medio = Fatturato aggregato / Numero clienti",
      managerialInterpretation: "Se è molto > mediana, ci sono clienti molto grandi che alzano la media (skew).",
    },
    p_ponmediano: {
      title: "Fatturato mediano per cliente",
      description: "Cliente 'tipico' del portafoglio (per fatturato), robusto agli outlier.",
      formula: "Fatturato mediano = mediana(Fatturato cliente)",
      managerialInterpretation: "Indicatore della dimensione tipica del cliente del RM. Più affidabile della media in caso di pochi grandi clienti.",
    },
    p_conctop5: {
      title: "Concentrazione Top 5 sui Ricavi FX",
      description: "% dei RICAVI FX del portafoglio generata dai 5 clienti più contributori. Sub-label riporta anche Top 10 sui Ricavi FX.",
      formula: "Top5 % Ricavi FX = Σ Ricavi FX(top5 per ricavi) / Ricavi FX totali × 100",
      variables: ["Ricavi FX per cliente (Totale Revenues Cash)", "Ricavi FX totali portafoglio"],
      assumptions: "Misura la concentrazione del VALORE del portafoglio FX (i 5 clienti che generano più ricavi FX, non i 5 più grandi per fatturato). Solo clienti FX-attivi entrano nella classifica.",
      managerialInterpretation: "> 60% = portafoglio FX molto dipendente da pochi clienti → priorità retention strutturata e sviluppo del mid-tier. < 30% = portafoglio FX ben diversificato → focus su crescita aggregata.",
    },
    p_ricfx: {
      title: "Ricavi FX totali del portafoglio (VALORE PORTAFOGLIO)",
      description: "KPI principale del portafoglio del gestore. Identifica il VALORE del portafoglio nel mondo CIB FX.",
      formula: "Ricavi FX totali = Σ 'Totale Revenues Cash - CTV EUR' per ogni cliente del RM",
      variables: ["Totale Revenues Cash FX"],
      assumptions: "I clienti non attivi su FX contribuiscono 0. Nel file Excel di partenza il campo è NaN per i non attivi → trattato come 0.",
      managerialInterpretation: "Il vero KPI di performance del RM. Tutti i confronti con altri RM e tutte le opportunità si costruiscono su questo.",
      commercialActions: "Confronta con peer RM (sezione B): se sei sotto la mediana → focus su attivazione FX dei sottopenetrati. Se sei sopra il top quartile → focus su retention e upsell prodotti strutturati.",
    },
    p_ricfxcli: {
      title: "Ricavi FX per cliente",
      description: "Ricavi FX medi del portafoglio (su tutti i clienti, non solo attivi).",
      formula: "Ricavi FX / cliente = Ricavi FX totali / Numero clienti",
      managerialInterpretation: "Confrontalo con la media degli altri RM per capire la 'densità FX' del portafoglio.",
    },
    p_rorac: {
      title: "RORAC medio del portafoglio",
      description: "Media dei RORAC stimati dei clienti del RM (solo clienti con RORAC calcolabile).",
      assumptions: "RORAC stimato come proxy (vedi card 'RORAC medio' del Tab 1). I clienti senza ricavi FX non rientrano nella media.",
      managerialInterpretation: "Indicatore di qualità della relazione FX del portafoglio.",
    },
    p_attivipct: {
      title: "% clienti attivi FX",
      description: "Quota del portafoglio che opera FX con la banca.",
      formula: "% attivi = Clienti attivi FX / Numero clienti × 100",
      managerialInterpretation: "La penetrazione FX del portafoglio: confrontala con la media degli altri RM (sezione B) per capire dove c'è gap di sviluppo.",
    },
    p_sottopct: {
      title: "% clienti sottopenetrati FX",
      description: "Quota del portafoglio non attiva (o sotto-soglia) su FX.",
      formula: "% sotto = (Clienti totali − Clienti attivi FX) / Clienti totali × 100",
      managerialInterpretation: "La 'pipeline grezza' di sviluppo FX. Da incrociare con cross-border e potenziale per estrarre la pipeline qualificata.",
    },
    p_potalto: {
      title: "Clienti potenziale alto/medio",
      description: "Numero clienti del RM classificati come potenziale 'Alto' o 'Medio' (= ≥ 4 trigger commerciali attivi).",
      variables: ["# Trigger Totali Attivi", "Ricavi FX"],
      managerialInterpretation: "Pipeline qualificata: sono i clienti su cui agire prioritariamente.",
    },
    p_rankRic: {
      title: "Ranking · Ricavi FX totali",
      description: "Posizione del RM rispetto a tutti gli altri RM del database per ricavi FX totali.",
      formula: "Posizione = 1 + count(RM con Ricavi FX > Ricavi FX(RM selezionato))",
      managerialInterpretation: "Più la posizione è bassa, meglio è. Esempio: '#3 su 132' = RM molto performante.",
    },
    p_rankPen: {
      title: "Ranking · % Penetrazione FX",
      description: "Posizione del RM per % clienti attivi FX.",
      managerialInterpretation: "Un ranking alto su penetrazione e basso su ricavi totali può segnalare clienti piccoli (molti attivi ma con poco volume per cliente).",
    },
    p_rankRorac: {
      title: "Ranking · RORAC medio",
      description: "Posizione del RM per RORAC medio del portafoglio.",
      managerialInterpretation: "Un ranking alto su RORAC indica pricing efficace, eventualmente compensa volumi più bassi.",
    },
    p_oppPort: {
      title: "Opportunità portafoglio stimata (€/anno)",
      description:
        "Quanti ricavi FX aggiuntivi all'anno il RM può fare se il portafoglio si allinea ad altri RM su Ricavi FX/cliente. " +
        "Vengono mostrati 3 scenari (mediana, top quartile, best performer) per dare un range completo. " +
        "Il valore principale è lo scenario TOP QUARTILE.",
      formula:
        "Opportunità(scenario) = max(0, RicavoCli_target − RicavoCli_RM) × N clienti RM\n" +
        "dove RicavoCli_target è:\n" +
        "  • Mediana       = 50° percentile dei RM (target conservativo)\n" +
        "  • Top quartile  = 75° percentile dei RM (target aspirazionale realistico)\n" +
        "  • Best performer= massimo dei RM (target teorico massimo)",
      variables: ["Ricavi FX / cliente RM selezionato", "Distribuzione Ricavi FX / cliente di tutti gli RM", "Numero clienti del RM"],
      assumptions:
        "Tutti i target di riferimento sono calcolati con rimozione outlier (IQR 1.5×) per evitare distorsioni da pochi RM estremi. " +
        "Il valore è 'value at stake' teorico: in pratica una campagna commerciale ben eseguita cattura tipicamente 30-50% del gap stimato in 12 mesi.",
      managerialInterpretation:
        "Lo scenario top quartile è il riferimento più utile per costruire un piano commerciale ambizioso ma raggiungibile. " +
        "Es. se il RM ha 60 clienti e Ricavi FX/cliente €1k vs top quartile €4k, l'opportunità è (4k − 1k) × 60 = €180k/anno aggiuntivi.",
      suggestedActions: [
        "Definire % di cattura realistica (30-50%) come obiettivo Q1",
        "Trasformare il numero in N clienti da attivare/sviluppare per raggiungerlo",
      ],
    },
  };

  // ===================================================================
  // CHART definitions
  // ===================================================================
  const chart = {
    chartTop10: {
      title: "Top 10 clienti per Ricavi FX",
      description: "Bar chart orizzontale dei 10 clienti che generano più Ricavi FX nel portafoglio del gestore — sono i principali contributori al VALORE del portafoglio CIB FX.",
      calculation: "Si filtra il portafoglio sul gestore, si tengono solo i clienti con Ricavi FX > 0, si ordina per Ricavi FX decrescente e si prendono i primi 10.",
      formula: "Top10 = sort(clienti FX-attivi, by=Ricavi FX, desc)[0:10]",
      variables: ["RM", "ID cliente", "Ricavi FX (Totale Revenues Cash)", "Fatturato (per tooltip)"],
      managerialInterpretation: "Identifica i 'key contributor' FX del gestore: i clienti la cui perdita avrebbe l'impatto più immediato sui ricavi del RM. Priorità retention.",
      suggestedActions: [
        "Garantire copertura senior e relazione strutturata sui Top 3 contributori FX",
        "Verificare RORAC dei Top 10 nel dettaglio (tabella): contributori grandi ma a basso RORAC vanno re-prezzati, non solo difesi",
        "Confrontare la concentrazione dei top 10 con quella dei peer RM (Tab 2)",
      ],
    },
    chartConcentration: {
      title: "Curva di concentrazione Ricavi FX",
      description: "Mostra quanti clienti FX-attivi servono per raggiungere progressivamente il 100% dei Ricavi FX del portafoglio. È il vero indicatore di concentrazione del VALORE del portafoglio CIB FX.",
      calculation: "I clienti del gestore con Ricavi FX > 0 sono ordinati per Ricavi FX decrescente. Per ogni posizione N si calcola la quota cumulata dei Ricavi FX totali rappresentata dai primi N clienti.",
      formula: "Ricavi FX cum %(N) = Σ Ricavi FX(top N clienti FX-attivi) / Ricavi FX totali × 100",
      variables: ["Cliente", "Ricavi FX cliente", "Ricavi FX totali portafoglio"],
      assumptions: "Calcolo limitato ai soli clienti con Ricavi FX > 0 (i sottopenetrati / non-FX non entrano nella curva). Il marker 80% indica quanti clienti FX-attivi spiegano l'80% del valore.",
      managerialInterpretation: "Curva 'a gomito ripido' (80% raggiunto con < 20% dei clienti attivi) = portafoglio FX molto concentrato → priorità retention sui top contributori. Curva piatta = portafoglio FX diversificato → focus su volume aggregato.",
      suggestedActions: [
        "Identificare i clienti che compongono l'80% dei Ricavi FX e mettere su loro retention strutturata",
        "Se la curva è ripida, sviluppare il mid-tier (clienti tra 80% e 95%) per allungare la coda di contribuzione",
        "Confrontare l'inclinazione con quella di peer RM dello stesso BU per capire se il modello è anomalo",
      ],
    },
    chartIndustry: {
      title: "Distribuzione clienti per Industry",
      description: "Bar chart orizzontale che mostra quanti clienti del portafoglio appartengono a ciascun settore (top 8).",
      calculation: "Conteggio clienti per industry, top 8 settori; gli altri raggruppati in 'Altro'.",
      variables: ["Industry"],
      managerialInterpretation: "Indica la specializzazione settoriale del portafoglio. Una forte verticalità su 1-2 settori richiede team dedicati di prodotto.",
    },
    chartCluster: {
      title: "Distribuzione per cluster commerciale",
      description: "Donut chart dei cluster commerciali (Ambition, Top Client, No Cluster, ecc.).",
      calculation: "Conteggio clienti per cluster.",
      variables: ["Cluster Commerciale"],
      managerialInterpretation: "Mix qualitativo del portafoglio: alti % di 'Top Client' e 'Ambition' indicano portafoglio di alto valore strategico.",
    },
    chartScatter: {
      title: "Fatturato vs Ricavi FX",
      description: "Scatter plot in scala log-log: ogni punto è un cliente, posizionato per Fatturato (x) e Ricavi FX (y), separato per attivo/non attivo FX.",
      calculation: "Plot log-log su tutti i clienti del gestore. Dimensione del marker proporzionale al cross-border. Colore in base allo stato FX.",
      variables: ["Fatturato", "Ricavi FX", "CrossBorder", "Attivo FX"],
      managerialInterpretation: "Quadrante 'alto Fatturato / basso ricavi FX' = clienti sottopenetrati (in basso a destra). Quadrante 'alto Fatturato / alto ricavi FX' = clienti già ben sviluppati.",
      suggestedActions: [
        "Focalizzare l'azione commerciale FX sui clienti in alto a sinistra del grafico",
      ],
    },
    chartHeatmap: {
      title: "Heatmap potenziale × penetrazione FX",
      description: "Matrice 4×4 che incrocia il potenziale commerciale del cliente con il numero di prodotti FX già attivi.",
      calculation: "Per ogni cliente, si calcolano (a) il potenziale Trascurabile/Basso/Medio/Alto, (b) il numero di prodotti FX attivi (0/1/2/3+). Le celle contano i clienti in ogni combinazione.",
      variables: ["Potenziale", "Num prodotti FX attivi"],
      managerialInterpretation: "Le celle in alto a destra (Alto potenziale + 0 prodotti) sono target prioritari di sviluppo greenfield. Le celle in basso a destra (Alto potenziale + 3+ prodotti) sono target di retention strutturata.",
    },
    chartTrend: {
      title: "Trend ricavi FX YoY",
      description: "Confronto ricavi FX anno corrente vs anno precedente del portafoglio.",
      calculation: "Anno precedente stimato come Ricavi FX correnti − Delta FX YoY sommati su tutto il portafoglio.",
      formula: "Ricavi FX(t-1) = Ricavi FX(t) − Σ Delta FX YoY",
      variables: ["Ricavi FX corrente", "Delta FX YoY"],
      assumptions: "Stima YoY semplificata: il file non contiene la serie storica completa.",
      managerialInterpretation: "Pendenza positiva forte = portafoglio in crescita; pendenza piatta o negativa = serve azione commerciale.",
    },
    chartProdMix: {
      title: "Mix prodotti FX sui clienti attivi",
      description: "Quanti clienti attivi FX usano ciascuno dei 4 prodotti (SPOT / FWD / FXS / DCS).",
      calculation: "Conteggio dei clienti attivi FX che hanno il flag 'Ha [prodotto]' = TRUE.",
      variables: ["Ha SPOT", "Ha FWD", "Ha FXS", "Ha DCS"],
      managerialInterpretation: "Sproporzione SPOT >> FWD = scarsa cultura hedging tra i clienti; opportunità di education + cross-selling.",
    },

    // ---------- TAB 2 ----------
    chartBalance: {
      title: "Saldo giornaliero",
      description: "Andamento giornaliero del saldo di conto nel periodo analizzato.",
      calculation: "Costruzione della serie giornaliera del saldo cumulando entrate e uscite a partire dal saldo iniziale stimato.",
      formula: "saldo(d) = saldo(d-1) + entrate(d) − |uscite(d)|",
      variables: ["Data movimento", "Importo movimento"],
      assumptions: "Saldo iniziale stimato a 320.000 € se il file non lo contiene esplicitamente.",
      managerialInterpretation: "Linea piatta vicino a zero = tesoreria smoothed (cash pooling intenso). Linea volatile = liquidità non gestita. Linee sotto zero = sconfino.",
    },
    chartInOut: {
      title: "Entrate vs Uscite (mensile)",
      description: "Bar chart che confronta entrate (positive) e uscite (negative) aggregate per mese.",
      calculation: "Aggregazione per anno-mese di tutti i movimenti, separati per segno.",
      variables: ["Data movimento", "Importo movimento"],
      managerialInterpretation: "Permette di vedere stagionalità e mesi 'critici' (uscite >> entrate).",
    },
    chartWaterfall: {
      title: "Waterfall: saldo iniziale → entrate → uscite → saldo finale",
      description: "Visualizzazione cascading dell'evoluzione del saldo nel periodo.",
      calculation: "Quattro barre: saldo iniziale (base), entrate (incremento), uscite (decremento), saldo finale (base).",
      variables: ["Saldo iniziale", "Totale entrate", "Totale uscite", "Saldo finale"],
      managerialInterpretation: "Comunicazione immediata della 'storia' del periodo: capisco a colpo d'occhio se il cliente ha generato o consumato cassa.",
    },
    chartCalendar: {
      title: "Calendar heatmap movimenti",
      description: "Heatmap a calendario che colora ogni giorno in base al numero di movimenti.",
      calculation: "Conteggio movimenti per ogni giorno del periodo.",
      variables: ["Data movimento"],
      managerialInterpretation: "Permette di identificare giorni 'hot' (fine mese, scadenze fiscali) e proporre payment runs schedulati.",
    },
    chartTopIn: {
      title: "Top controparti in entrata",
      description: "Le 8 controparti che più hanno contribuito agli incassi del periodo.",
      calculation: "Aggregazione delle entrate per controparte, ordinamento decrescente, top 8.",
      variables: ["Controparte", "Importo entrata"],
      managerialInterpretation: "Concentrazione su pochi clienti = dipendenza commerciale. Per gli incassi internazionali è anche segnale FX rilevante.",
    },
    chartTopOut: {
      title: "Top fornitori in uscita",
      description: "Gli 8 fornitori/categorie che più hanno assorbito cassa nel periodo.",
      calculation: "Aggregazione delle uscite per controparte, ordinamento per valore assoluto decrescente, top 8.",
      variables: ["Controparte", "Importo uscita"],
      managerialInterpretation: "I top fornitori sono leve di reverse factoring e supply chain finance. Se nella lista compaiono fornitori esteri = trigger FX/trade finance.",
    },

    // ---------- TAB 3 ----------
    // ---------- TAB 4 chart ----------
    p_chBenchRic: {
      title: "Benchmark · Ricavi FX per cliente",
      description: "Confronta il valore di Ricavi FX per cliente del RM selezionato con: media degli altri RM, top quartile (75° percentile) e best performer.",
      formula: "Ricavi FX / cliente = Ricavi FX totali del portafoglio / Numero clienti",
      managerialInterpretation: "Indica la 'densità FX' del portafoglio. Sotto la media = potenziale di sviluppo cliente per cliente.",
    },
    p_chBenchPen: {
      title: "Benchmark · % Penetrazione FX",
      description: "Confronto della quota di clienti attivi FX (almeno un prodotto attivo) sul totale clienti.",
      formula: "% Penetrazione = Clienti attivi FX / Numero totale clienti × 100",
      managerialInterpretation: "Misura quanti clienti del portafoglio sono già monetizzati su FX. Sotto la media = pipeline grezza ampia.",
    },
    p_chBenchRorac: {
      title: "Benchmark · RORAC medio",
      description: "RORAC medio dei clienti del RM (solo clienti con RORAC stimabile) confrontato con altri RM.",
      assumptions: "RORAC stimato come proxy (Ricavi FX / capitale assorbito stimato).",
      managerialInterpretation: "Misura la redditività della relazione FX. Sotto la media = pricing inefficace o mix prodotto poco profittevole.",
    },
    p_chBenchYield: {
      title: "Benchmark · Ricavi FX / Fatturato",
      description: "'Yield' del portafoglio: quanti euro di ricavi FX si estraggono per ogni euro di Fatturato. Espresso in per mille (‰).",
      formula: "Yield ‰ = Ricavi FX / Fatturato × 1000",
      managerialInterpretation: "Indipendente dalla dimensione del portafoglio: misura quanto bene il RM 'estrae valore FX' dal proprio book. Sotto la media = mix cliente o execution sub-ottimale.",
    },
    p_chOppMap: {
      title: "Mappa opportunità clienti",
      description: "Scatter del portafoglio: ogni punto è un cliente, posizionato per Fatturato (x) e Ricavi FX (y), colorato per cluster commerciale e dimensionato per potenziale.",
      managerialInterpretation: "I cluster 'Prioritari FX' e 'Cross-selling' in basso a destra (Fatturato alto, Ricavi FX bassi) sono i target di sviluppo principali.",
    },
    p_chFunnel: {
      title: "Funnel commerciale del portafoglio",
      description: "Pipeline dai clienti totali → con potenziale → prioritari → da contattare subito → ad alto impatto.",
      calculation: "Filtri progressivi: totale clienti → con cross-border > 0 → con almeno 4 trigger attivi → priorità Alta + effort Basso/Medio → impatto stimato > soglia.",
      managerialInterpretation: "Definisce la pipeline operativa del RM: dall'alto verso il basso ogni step richiede maggiore qualificazione.",
    },
    p_chConc: {
      title: "Curva di concentrazione Ricavi FX",
      description: "Mostra la concentrazione del VALORE del portafoglio del RM: quanti clienti FX-attivi generano l'80% dei Ricavi FX. Stessa logica del Tab 1.",
      formula: "Ricavi FX cum %(N) = Σ Ricavi FX(top N FX-attivi) / Ricavi FX totali × 100",
      assumptions: "Solo clienti con Ricavi FX > 0. Sotto-penetrati esclusi (sono pipeline, non valore attuale).",
      managerialInterpretation: "Curva ripida → portafoglio FX dipende da pochi clienti, priorità retention. Curva piatta → portafoglio diversificato, focus su crescita aggregata. Confronta l'inclinazione con peer RM.",
    },
    p_chRank: {
      title: "Ranking RM per % Penetrazione FX",
      description: "Distribuzione di tutti gli RM ordinati per % penetrazione FX, con il RM selezionato evidenziato.",
      managerialInterpretation: "Permette di capire se il RM è in 'tail performance' (in fondo) o tra i performer top.",
    },

    peerBenchRobust: {
      title: "Note sul benchmark peer del cliente",
      description: "Le statistiche dei peer (media, mediana ricavi FX, prodotti, RORAC, copertura) sono calcolate con rimozione outlier IQR 1.5× per essere più robuste.",
      calculation: "Per ogni metrica si calcolano Q1 e Q3, si esclude ogni peer fuori da [Q1−1.5·IQR, Q3+1.5·IQR]. Su < 8 peer il filtro non si attiva.",
      managerialInterpretation: "Garantisce che un solo peer estremo non distorca la rappresentazione del 'cliente tipo' del settore/fascia di fatturato.",
    },

    chartPeerRadar: {
      title: "Radar cliente vs mediana peer",
      description: "Confronto multidimensionale tra il cliente e la mediana dei suoi peer su 6 assi: Ricavi FX, Prodotti FX, RORAC, Copertura, Volume FX, Cross-Border.",
      calculation: "Per ogni asse: valore cliente vs mediana dei peer (clienti dello stesso settore e fascia di fatturato). Tutti i valori sono normalizzati 0-100 sul massimo dei due.",
      variables: ["Ricavi FX", "N prodotti FX", "RORAC", "Copertura FX", "Volume FX", "CrossBorder"],
      assumptions: "Peer group = clienti stesso settore + stessa fascia di fatturato (almeno 10 peer, altrimenti solo settore).",
      managerialInterpretation: "Area cliente più piccola della mediana peer = sottopenetrazione. Le 'punte' della mediana peer che il cliente non raggiunge sono i gap commerciali specifici.",
      suggestedActions: [
        "Usare i gap su singoli assi (Prodotti, Copertura) come argomenti specifici di pitch",
      ],
    },
  };

  // ===================================================================
  // TABLES & SECTIONS
  // ===================================================================
  const table = {
    tblClients: {
      title: "Tabella clienti del portafoglio",
      description: "Anagrafica analitica di tutti i clienti del gestore selezionato con KPI fondamentali e link al Tab 3.",
      calculation: "Una riga per cliente; campi calcolati: Fatturato, Ricavi FX, Volume FX, Numero prodotti FX, RORAC stimato, Numero trigger, Potenziale commerciale.",
      variables: ["Tutti i campi del cliente"],
      managerialInterpretation: "Strumento operativo di drill-down. Usare i filtri (Solo attivi FX / Sotto-penetrati / Potenziale alto / RORAC sotto soglia) per costruire liste di lavoro.",
      suggestedActions: [
        "Filtro 'Sotto-penetrati' → estrai lista di clienti per campagna FX Forward",
        "Filtro 'RORAC sotto soglia' → estrai lista per pricing review",
        "Click sul pulsante '→ Tab 3' di una riga per generare il piano cliente",
      ],
    },
    tblInflows: {
      title: "Sezione B · Principali incassi ricorrenti",
      description: "Tabella delle controparti che hanno pagato il cliente in modo ricorrente nel periodo.",
      calculation: "Aggregazione movimenti per controparte (solo entrate); frequenza dedotta dalla mediana degli intervalli temporali tra movimenti. Una controparte è 'ricorrente' se ha ≥ 4 movimenti con intervallo medio settimanale/quindicinale/mensile.",
      variables: ["Controparte", "Data", "Importo", "Categoria"],
      managerialInterpretation: "Le 'osservazioni' automatiche (Factoring, Cliente internazionale strategico, alta frequenza, alta dipendenza) indicano dove c'è opportunità FX, trade finance o credit insurance.",
      suggestedActions: [
        "Se compare Factoring con quota > 12% degli incassi: revisione pricing factoring",
        "Se compare cliente internazionale ricorrente: FX Forward dedicato",
      ],
    },
    tblOutflows: {
      title: "Sezione C · Principali fornitori e uscite",
      description: "Tabella delle controparti che hanno ricevuto pagamenti dal cliente, categorizzate per macro-area.",
      calculation: "Classificazione automatica della controparte/descrizione tramite keyword (es. 'maersk' → Trasporti, 'F24' → Tributi).",
      variables: ["Controparte", "Categoria (Trasporti/Logistica/Terminal/Leasing/Finanziario/Servizi/F24/Commissioni/Personale)"],
      managerialInterpretation: "Aiuta a costruire il profilo operativo del cliente. La presenza di fornitori esteri attiva l'opportunità FX cross-border; la presenza di leasing/F24 attiva l'opportunità di pagamenti programmati.",
    },
    tblAnomalies: {
      title: "Sezione D · Anomalie nei cash flow",
      description: "Pattern atipici rilevati nei movimenti tramite rule-based detection.",
      calculation: "8 regole indipendenti (uso massivo factoring, cash pooling intenso, saldi negativi, commissioni ripetute, concentrazione fine mese, dipendenza pagatori, movimenti estero, picchi liquidità non remunerata). Ogni regola ha una soglia e produce 0 o 1 anomalia con severità.",
      variables: ["Categoria controparte", "Frequenza", "Importi", "Saldo giornaliero"],
      managerialInterpretation: "Ogni anomalia è un'opportunità mascherata: trasformarla in un'azione commerciale (vedi Sezione E).",
    },
    tblOpportunities: {
      title: "Sezione E · Opportunità commerciali GTB/FX",
      description: "Cards con le opportunità commerciali derivate dalle anomalie e dai pattern osservati nell'estratto conto.",
      calculation: "Mapping dalle anomalie + pattern ai prodotti GTB/FX della banca: ogni opportunità ha area, razionale data-driven, prodotto suggerito, priorità e impatto stimato su RORAC.",
      variables: ["Anomalie rilevate", "Categorie controparti", "Pattern temporali"],
      managerialInterpretation: "Sono le 'azioni concrete' che il gestore può portare al cliente la mattina dopo. Ordinate per priorità.",
    },
    p_tblBench: {
      title: "Tabella benchmark KPI vs altri RM",
      description: "Confronto numerico tra il RM e gli altri sui principali KPI (Ricavi FX totali, Ricavi FX/cliente, % attivi FX, RORAC medio, Ricavi FX/Fatturato, % sottopenetrati).",
      calculation: "Per ogni KPI: valore RM, media altri RM, top quartile (75° percentile), best performer (massimo). Il gap è valore_RM − media_altri.",
      managerialInterpretation: "Lo scopo è capire DOVE il RM è dietro e di QUANTO. Gap negativo = punto di miglioramento prioritario.",
    },
    p_tblTop: {
      title: "Top clienti prioritari",
      description: "Lista dei clienti del RM ordinati per priorità commerciale.",
      calculation: "Score = w1 × potenziale + w2 × gap vs peer + w3 × dimensione (Fatturato). I top 12 vengono mostrati con cluster e azione suggerita.",
      managerialInterpretation: "Pipeline operativa: chi chiamare per primo.",
      suggestedActions: ["Schedulare contatto entro 5 giorni sui top 5"],
    },
    p_tblSuggestions: {
      title: "Suggerimenti commerciali di portafoglio",
      description: "Suggerimenti aggregati per cluster di clienti, non per singolo cliente.",
      calculation: "Ogni suggerimento aggrega 1-N clienti del portafoglio che condividono lo stesso pattern (es. 'sottopenetrati con cross-border').",
      managerialInterpretation: "Sono mosse di portafoglio, non azioni singole. Vanno gestite come 'campagne' commerciali con timeline e ownership.",
    },

    tblSuggestions: {
      title: "Sezione C · Suggerimenti commerciali del cliente",
      description: "Cards con i suggerimenti specifici per il cliente selezionato, prioritizzati per impatto su RORAC.",
      calculation: "Generati combinando profilo cliente, trigger attivi, peer benchmarking e (se disponibile) l'analisi dell'estratto conto del Tab 2.",
      variables: ["Profilo cliente", "Peer mediana", "Trigger attivi", "Eventuale analisi cash flow"],
      managerialInterpretation: "Ogni card ha: razionale data-driven, evidenza specifica, confronto peer, impatto RORAC, effort commerciale, priorità, prossima azione. È il 'playbook' del meeting cliente.",
      suggestedActions: [
        "Click sulla card per la spiegazione di dettaglio",
        "Usare la chat agent in basso per ricalibrare i suggerimenti (conservativa, aggressiva, focus FWD, ecc.)",
      ],
    },
  };

  const section = {
    sectionProfile: {
      title: "Sezione A · Profilo cliente",
      description: "Anagrafica e KPI fondamentali del cliente selezionato.",
      managerialInterpretation: "È la 'scheda cliente' di apertura: tutto ciò che serve per un primo briefing operativo.",
    },
    sectionPeer: {
      title: "Sezione B · Peer benchmarking",
      description: "Confronto sistematico del cliente con i suoi peer (stesso settore e fascia di fatturato) su sei dimensioni FX.",
      calculation: "Peer = clienti stesso settore + stessa fascia di fatturato (almeno 10 elementi, fallback al solo settore).",
      managerialInterpretation: "Standard di confronto oggettivo per costruire il pitch al cliente: 'i tuoi peer fanno X, tu sei a Y'.",
    },
    stratPre: {
      title: "Strategia commerciale iniziale (pre-chat)",
      description: "Piano d'azione automatico generato a partire dai suggerimenti commerciali prioritari.",
      calculation: "Prende i top 4 suggerimenti per priorità e li trasforma in step azionabili.",
      managerialInterpretation: "È la 'baseline strategy' prima di qualunque interazione con la chat. Serve da punto di partenza per il pitch.",
    },
    stratPost: {
      title: "Strategia commerciale aggiornata (post-chat)",
      description: "Strategia ricalibrata in tempo reale dopo le interazioni del gestore con la chat agent.",
      calculation: "L'agent interpreta le richieste del gestore (es. 'più conservativa', 'quick win', 'focus forward') e riordina/filtra i suggerimenti coerentemente. La versione (v1, v2, …) aumenta ad ogni interazione rilevante.",
      managerialInterpretation: "Permette di adattare la strategia alle preferenze del gestore o alle peculiarità del cliente in tempo reale.",
      suggestedActions: [
        "Chiedere all'agent: 'rendi più conservativa', 'solo quick win', 'focus forward', 'come miglioro il RORAC senza più rischio'",
      ],
    },
    p_sectionProfile: {
      title: "Sezione A · Profilo portafoglio RM",
      description: "KPI sintetici del portafoglio del Relationship Manager selezionato.",
      managerialInterpretation: "Open con la dimensione (Fatturato aggregato, # clienti) e con la performance FX (Ricavi FX, % attivi, RORAC). Sono i numeri di apertura di qualunque conversazione su questo RM.",
    },
    p_sectionBench: {
      title: "Sezione B · Benchmark vs altri RM",
      description: "Confronto sistematico del RM con tutti gli altri RM del database su 6+ KPI.",
      calculation:
        "Per ogni KPI: si calcolano media, top quartile (75° percentile) e best performer su tutti gli RM (escluso il selezionato).\n" +
        "Prima del calcolo, si rimuovono gli outlier con metodo IQR (Tukey fences) a soglia k = 1.5: " +
        "vengono esclusi i valori sotto Q1 − 1.5·IQR e sopra Q3 + 1.5·IQR. " +
        "Questo evita che pochi RM con performance estreme (positive o negative) drogano media e 'best performer'.\n" +
        "Se il campione ha meno di 8 RM, il filtro non si applica.\n" +
        "Il ranking del RM è invece calcolato su TUTTI gli RM (gli outlier non vengono nascosti dal ranking).",
      managerialInterpretation: "Lo scopo è identificare i gap relativi a un benchmark robusto: dove il RM sta sotto media (esclusi outlier) è prioritario per piano di miglioramento.",
    },
    p_sectionClusters: {
      title: "Sezione C · Cluster opportunità",
      description: "Segmentazione dei clienti del RM in 6 cluster commerciali.",
      calculation:
        "1. Prioritari FX: Fatturato alto + Ricavi FX bassi + potenziale alto (= upside FX più rapido)\n" +
        "2. Repricing: alta operatività FX (volumi/contratti) ma RORAC basso\n" +
        "3. Cross-selling: pochi prodotti FX vs mediana peer\n" +
        "4. Difendere: top 5 per RICAVI FX (key contributor da retentare)\n" +
        "5. Dormienti: Fatturato significativo ma Ricavi FX ≈ 0 (operano FX con altre banche)\n" +
        "6. Bassa priorità: tutti gli altri (no upside FX evidente)",
      managerialInterpretation: "Ogni cluster ha una 'mossa' commerciale dedicata. Lavorare per cluster anziché per singolo cliente moltiplica l'effort.",
      suggestedActions: ["Iniziare da Prioritari + Repricing (impatto rapido), poi Cross-selling + Dormienti (sviluppo), poi Difendere (retention)"],
    },
    p_stratPre: {
      title: "Strategia portafoglio iniziale (pre-chat)",
      description: "Piano d'azione automatico generato dall'analisi del portafoglio e dal benchmarking RM.",
      calculation: "Si selezionano i top 4-5 suggerimenti di portafoglio per priorità e impatto e li si trasforma in step azionabili settimanali.",
      managerialInterpretation: "Baseline strategy: punto di partenza prima della conversazione con l'agent.",
    },
    p_stratPost: {
      title: "Strategia portafoglio aggiornata (post-chat)",
      description: "Strategia ricalibrata in real-time dopo le interazioni con l'agent commerciale.",
      managerialInterpretation: "L'agent interpreta richieste libere (più aggressiva, quick win, focus FWD, agenda settimana, ridurre concentrazione, mail al responsabile) e aggiorna il piano coerentemente.",
      suggestedActions: ["Esempio richieste utili: 'Quali 10 clienti devo chiamare', 'Preparami una campagna FX Forward', 'Agenda 5 giorni', 'Riduci la concentrazione', 'Dove sto lasciando soldi sul tavolo'"],
    },
    p_chatAgent: {
      title: "Chat Agent commerciale · Portafoglio",
      description: "Sparring partner conversazionale che ragiona sull'intero portafoglio del RM (non sul singolo cliente).",
      calculation: "Considera: dati portafoglio RM, confronto con tutti gli altri RM, ranking, cluster clienti, concentrazione, suggerimenti aggregati, storico conversazione.",
      managerialInterpretation: "Scrivere liberamente come si farebbe con un collega senior che conosce il portafoglio. L'agent compone risposte ad-hoc (no template fissi) e aggiorna la strategia post-chat.",
      assumptions: "Fallback rule-based con risposte composite (opener + analisi + closing question). Pronto a essere collegato a un LLM reale via /api/portfolio-strategy-chat (vedi commenti nel codice).",
    },

    chatAgent: {
      title: "Chat Agent commerciale CIB",
      description: "Assistente conversazionale specializzato su FX e GTB che usa tutti i dati della dashboard.",
      calculation: "L'agent considera (1) dati cliente selezionato, (2) portafoglio del gestore, (3) peer benchmarking, (4) suggerimenti commerciali generati, (5) analisi cash flow del Tab 2 se caricata, (6) storico della conversazione corrente.",
      managerialInterpretation: "Si può scrivere liberamente: domande di prioritizzazione, richieste di output (mail, script di call), ricalibrazioni di strategia. Ogni messaggio rilevante aggiorna la 'Strategia post-chat' sopra.",
      assumptions: "Non inventa numeri: se un dato manca, lo dichiara esplicitamente. È un fallback rule-based ricco; il prompt è progettato per essere collegato a un LLM reale in futuro senza modificare la UI.",
      suggestedActions: [
        "Esempi di prompt: 'Quale prodotto FX devo proporre per primo?', 'Preparami una mail per il CFO', 'Focus solo su quick win', 'Quali peer stai usando?'",
        "Reset → pulisci la conversazione e riparti dalla strategia iniziale",
      ],
      notes: "La chat ricorda il contesto della sessione: se prima chiedi 'rendi più conservativa' e poi 'scrivimi la mail', la mail rifletterà il tono conservativo.",
    },
  };

  // ===================================================================
  // SUGGESTION / OPPORTUNITY (per dettaglio singolo)
  // ===================================================================
  const suggestion = {
    suggestionDetail: (s) => ({
      title: s.titolo || s.opportunita || "Suggerimento",
      description: s.razionale || s.descrizione || "—",
      calculation: "Generato combinando i dati del cliente, i trigger commerciali attivi, il confronto con i peer e (se disponibile) l'analisi dell'estratto conto.",
      formula: null,
      variables: ["Profilo cliente", "Trigger commerciali", "Peer mediana", "Cash flow"],
      managerialInterpretation:
        (s.evidenza ? `Evidenza dati: ${s.evidenza}\n\n` : "") +
        (s.peer ? `Posizionamento peer: ${s.peer}\n\n` : "") +
        (s.impattoRorac ? `Impatto stimato su RORAC: ${s.impattoRorac}\n` : "") +
        (s.effort ? `Effort commerciale: ${s.effort}\n` : "") +
        (s.priorita ? `Priorità: ${s.priorita}` : ""),
      suggestedActions: s.prossimaAzione ? [s.prossimaAzione] : [],
      notes: s.prodotto ? `Prodotto proposto: ${s.prodotto}` : null,
    }),
  };

  return { kpi, chart, table, section, suggestion };
})();
