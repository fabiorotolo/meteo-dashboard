// ========================
// DATI METEO (senza grafica)
// ========================
// Lettura da ThingSpeak, filtri, buchi e previsione per la grafica nuova (nuova.html + nuova.js).
// Le parti fino a "SCARICO DATI" sono copiate identiche da main.js: quando la grafica nuova
// sostituira' index.html, main.js si toglie e questo resta l'unico posto.

// ========================
// CONFIGURAZIONE THINGSPEAK
// ========================

// Canale interno (meteo_data)
const INTERNAL_CHANNEL_ID = 3152991;
const INTERNAL_READ_KEY   = meteoKey("int");

const INTERNAL_FIELDS = {
  temp: 4,   // temp aria Si7021 interna
  hum: 2,    // umidità interna
  press: 3,  // pressione
  cpu: 5     // temp CPU
};

// Canale esterno (ESP32_01)
const EXTERNAL_CHANNEL_ID = 3181129;
const EXTERNAL_READ_KEY   = meteoKey("ext");

const EXTERNAL_FIELDS = {
  hum: 1,    // umidità esterna
  temp: 2    // temp aria esterna
};

// intervalli in ore
const RANGE_HOURS = {
  "1h": 1,
  "3h": 3,
  "6h": 6,
  "12h": 12,
  "1d": 24,
  "1w": 24 * 7,
  "1m": 24 * 30,
  "1y": 24 * 365
};

// ========================
// FILTRI DATI (VALIDAZIONE PUNTI SPORCHI)
// ========================

const LIMITS = {
  tempInt: { min: -10, max: 50 },
  tempExt: { min: -30, max: 50 },
  hum:     { min: 0,   max: 100 },
  press:   { min: 950, max: 1050 },
  cpu:     { min: 0,   max: 100 }
};

const DELTA_LIMITS = {
  tempInt: 10.0,
  tempExt: 10.0,
  press:   6.0,
  humInt:  20,
  humExt:  20
};

function isValid(v, lim) {
  return Number.isFinite(v) && v >= lim.min && v <= lim.max;
}

// Buco nei dati: oltre questo intervallo tra due punti il grafico interrompe
// la linea e il filtro anti-picchi non confronta piu' i due valori.
const MAX_GAP_MS = 15 * 60 * 1000;

// Quanti valori consecutivi scartati, ma coerenti tra loro, servono per
// considerarli un cambiamento vero (e non un picco).
const PICCO_CONFERME = 3;

// Filtro anti-picchi. Scarta un punto se differisce troppo dall'ultimo
// accettato, MA:
//  - dopo un buco di dati (> MAX_GAP_MS) il confronto non si fa: in 3 ore
//    l'umidita' puo' cambiare di 30 punti senza che sia un errore;
//  - se arrivano PICCO_CONFERME valori di fila scartati ma coerenti tra loro,
//    e' un cambiamento reale: vengono accettati. Prima un salto vero restava
//    "bloccato" e tutti i valori successivi venivano scartati (21/10/2026,
//    umidita' esterna sparita dal grafico dopo il riavvio dell'ESP32).
function filterSpikes(points, maxDelta) {
  if (points.length < 2) return points;
  const clean = [points[0]];
  let scartati = [];
  for (let i = 1; i < points.length; i++) {
    const last = clean[clean.length - 1];
    const curr = points[i];
    const dopoBuco = (curr.x - last.x) > MAX_GAP_MS;
    if (dopoBuco || Math.abs(curr.y - last.y) <= maxDelta) {
      clean.push(curr);
      scartati = [];
      continue;
    }
    const coerente = !scartati.length ||
      Math.abs(curr.y - scartati[scartati.length - 1].y) <= maxDelta;
    scartati = coerente ? [...scartati, curr] : [curr];
    if (scartati.length >= PICCO_CONFERME) {
      clean.push(...scartati);
      scartati = [];
    }
  }
  return clean;
}

// Per i grafici: inserisce un punto vuoto (y = null) dove manca un pezzo di
// dati, cosi' Plotly interrompe la linea invece di unire i punti con una
// retta. Da usare SOLO per x/y delle tracce, non per i calcoli di min/max.
function conBuchi(points) {
  const out = [];
  for (let i = 0; i < points.length; i++) {
    if (i > 0 && (points[i].x - points[i - 1].x) > MAX_GAP_MS) {
      out.push({ x: new Date(points[i - 1].x.getTime() + 1000), y: null });
    }
    out.push(points[i]);
  }
  return {
    x: out.map(p => p.x),
    y: out.map(p => p.y)
  };
}

// Raccordo STIMATO nei buchi di dati: curva morbida (Hermite monotona,
// Fritsch-Carlson) che parte con l'andamento prima del buco e arriva con
// quello dopo, senza mai uscire dall'intervallo tra i due valori (niente
// massimi/minimi inventati). Disegnata tratteggiata e chiara: NON sono misure.
// Non entra nei calcoli di min/max ne' nel tooltip.
function raccordiBuchi(points, colore) {
  const tracce = [];
  for (let i = 1; i < points.length; i++) {
    const p0 = points[i - 1], p1 = points[i];
    const h = (p1.x - p0.x) / 3600000;               // ore
    if (h * 3600000 <= MAX_GAP_MS) continue;
    const d = (p1.y - p0.y) / h;                      // pendenza media nel buco
    const pend = (a, b) => (b.y - a.y) / ((b.x - a.x) / 3600000);
    let m0 = i >= 2 && (p0.x - points[i - 2].x) <= MAX_GAP_MS ? pend(points[i - 2], p0) : d;
    let m1 = i + 1 < points.length && (points[i + 1].x - p1.x) <= MAX_GAP_MS ? pend(p1, points[i + 1]) : d;
    if (d === 0) { m0 = 0; m1 = 0; }
    else {
      if (Math.sign(m0) !== Math.sign(d)) m0 = 0;
      if (Math.sign(m1) !== Math.sign(d)) m1 = 0;
      const a = m0 / d, b = m1 / d, s = a * a + b * b;
      if (s > 9) { const tau = 3 / Math.sqrt(s); m0 = tau * a * d; m1 = tau * b * d; }
    }
    const xs = [], ys = [], N = 24;
    for (let k = 0; k <= N; k++) {
      const t = k / N, t2 = t * t, t3 = t2 * t;
      const y = (2 * t3 - 3 * t2 + 1) * p0.y + (t3 - 2 * t2 + t) * h * m0 +
                (-2 * t3 + 3 * t2) * p1.y + (t3 - t2) * h * m1;
      xs.push(new Date(p0.x.getTime() + t * (p1.x - p0.x)));
      ys.push(y);
    }
    tracce.push({
      x: xs, y: ys, mode: "lines", showlegend: false, hoverinfo: "skip",
      line: { width: 1.5, color: colore, dash: "dot" }, opacity: 0.55
    });
  }
  return tracce;
}

function buildSeries(feeds, field, limits, deltaLimit) {
  const raw = feeds
    .map(f => {
      const v = parseFloat(f.raw[field]);
      if (!isValid(v, limits)) return null;
      return { x: f.time, y: v };
    })
    .filter(Boolean);

  return deltaLimit ? filterSpikes(raw, deltaLimit) : raw;
}

// ora logica usata dalla previsione: sempre adesso
let currentEndTime = new Date();

// Filtra per intervallo in ore rispetto a endTime
function filterByRange(feeds, hours, endTime) {
  if (!feeds.length) return [];
  const start = new Date(endTime.getTime() - hours * 3600 * 1000);
  return feeds.filter(f => f.time >= start && f.time <= endTime);
}

// ========================
// FEATURE & FORECAST LOGIC (porting da forecast.py)
// ========================

const MAX_WINDOW_HOURS = 24.0;
const P_HIGH = 1020.0;
const P_LOW = 1002.0;
const DP3_STRONG = 4.0;
const DP3_MEDIUM = 2.0;

function deltaOverWindow(tsList, values, windowHours) {
  if (!tsList.length || !values.length) return null;
  const tsLast = tsList[tsList.length - 1];
  const cutoff = new Date(tsLast.getTime() - windowHours * 3600 * 1000);

  let firstVal = null;
  let lastVal = null;

  for (let i = 0; i < tsList.length; i++) {
    const t = tsList[i];
    const v = values[i];
    if (t < cutoff) continue;
    if (v == null || Number.isNaN(v)) continue;
    if (firstVal === null) firstVal = v;
    lastVal = v;
  }
  if (firstVal === null || lastVal === null) return null;
  return lastVal - firstVal;
}

function safeLast(values) {
  for (let i = values.length - 1; i >= 0; i--) {
    const v = values[i];
    if (v != null && !Number.isNaN(v)) return v;
  }
  return null;
}

function computeTimeFeatures(tsNow) {
  const hour = tsNow.getHours();
  const startOfYear = new Date(tsNow.getFullYear(), 0, 1);
  const doy = Math.floor((tsNow - startOfYear) / (24 * 3600 * 1000)) + 1;

  const hourAngle = 2 * Math.PI * (hour / 24.0);
  const doyAngle = 2 * Math.PI * (doy / 365.0);

  const hourSin = Math.sin(hourAngle);
  const hourCos = Math.cos(hourAngle);
  const doySin = Math.sin(doyAngle);
  const doyCos = Math.cos(doyAngle);

  return { hour, doy, hourSin, hourCos, doySin, doyCos };
}

function buildForecastFeatures(intFiltered, extFiltered) {
  if (!intFiltered.length) return null;

  const recentPress = filterByRange(intFiltered, MAX_WINDOW_HOURS, currentEndTime);
  if (recentPress.length < 3) return null;

  const tsPress = recentPress.map(p => p.time);
  const pVals = recentPress.map(p => {
    const v = parseFloat(p.raw["field" + INTERNAL_FIELDS.press]);
    return Number.isFinite(v) ? v : null;
  });

  const recentExt = filterByRange(extFiltered, MAX_WINDOW_HOURS, currentEndTime);
  const tsExt = recentExt.map(p => p.time);
  const uExtVals = recentExt.map(p => {
    const v = parseFloat(p.raw["field" + EXTERNAL_FIELDS.hum]);
    return Number.isFinite(v) ? v : null;
  });
  const tExtVals = recentExt.map(p => {
    const v = parseFloat(p.raw["field" + EXTERNAL_FIELDS.temp]);
    return Number.isFinite(v) ? v : null;
  });

  const tsAll = tsPress.length ? tsPress : tsExt;
  if (!tsAll.length) return null;
  const tsNow = tsAll[tsAll.length - 1];

  const pNow = safeLast(pVals);
  const uExtNow = safeLast(uExtVals);
  const tExtNow = safeLast(tExtVals);

  const dp1h = deltaOverWindow(tsPress, pVals, 1.0);
  const dp3h = deltaOverWindow(tsPress, pVals, 3.0);
  const dp6h = deltaOverWindow(tsPress, pVals, 6.0);

  const du3h = deltaOverWindow(tsExt, uExtVals, 3.0);
  const du6h = deltaOverWindow(tsExt, uExtVals, 6.0);

  const timeFeat = computeTimeFeatures(tsNow);

  return {
    tsNow,
    pNow,
    tExtNow,
    uExtNow,
    dp1h,
    dp3h,
    dp6h,
    du3h,
    du6h,
    hour: timeFeat.hour,
    doy: timeFeat.doy,
    hourSin: timeFeat.hourSin,
    hourCos: timeFeat.hourCos,
    doySin: timeFeat.doySin,
    doyCos: timeFeat.doyCos,
    nPoints: recentPress.length
  };
}

function classifyPressureLevel(pNow) {
  if (pNow == null) return "unknown";
  if (pNow >= P_HIGH) return "high";
  if (pNow <= P_LOW) return "low";
  return "normal";
}

function classifyPressureTrend(dp3h) {
  if (dp3h == null) return "unknown";
  if (dp3h <= -DP3_STRONG) return "strong_down";
  if (dp3h <= -DP3_MEDIUM) return "down";
  if (dp3h >= DP3_STRONG) return "strong_up";
  if (dp3h >= DP3_MEDIUM) return "up";
  return "stable";
}

function computeInstabilityIndex(feat) {
  let inst = 0.0;
  const list = [
    [1.0, feat.dp3h],
    [0.5, feat.dp6h],
    [0.3, feat.dp1h]
  ];
  for (const [w, dp] of list) {
    if (dp != null) inst += w * Math.abs(dp);
  }

  if (feat.uExtNow != null) {
    inst += 0.02 * Math.max(0, feat.uExtNow - 70);
  }

  const duList = [
    [0.3, feat.du3h],
    [0.5, feat.du6h]
  ];
  for (const [w, du] of duList) {
    if (du != null && du > 0) inst += w * (du / 10.0);
  }

  inst *= 1.0 + 0.1 * feat.doySin;
  return inst;
}

function decideWeather(feat) {
  const level = classifyPressureLevel(feat.pNow);
  const trend = classifyPressureTrend(feat.dp3h);
  const inst = computeInstabilityIndex(feat);

  const tExt = feat.tExtNow;
  const uExt = feat.uExtNow;

  let icon = "cloud";
  let summary = "Condizioni stabili";
  let detail = "Nessuna variazione significativa prevista nelle prossime ore.";
  let iceRisk = false;

  if (feat.pNow == null) {
    if (uExt != null && uExt > 80) {
      icon = "rain";
      summary = "Possibile pioggia";
      detail = "Umidità molto elevata, possibili rovesci locali.";
    } else {
      icon = "cloud";
      summary = "Meteo incerto";
      detail = "Dati di pressione mancanti, previsione poco affidabile.";
    }
    return { icon, summary, detail, iceRisk, trend: "unknown", inst };
  }

  if (trend === "strong_up" || trend === "up") {
    if (level === "high") {
      icon = "sun";
      summary = "Miglioramento, bel tempo";
      detail = "Pressione in aumento su valori alti: cielo generalmente sereno.";
    } else {
      icon = "partly";
      summary = "Tendenza al miglioramento";
      detail = "Pressione in aumento: possibile attenuazione di nubi o precipitazioni.";
    }
  } else if (trend === "strong_down" || trend === "down") {
    if (inst > 6.0) {
      icon = "storm";
      summary = "Peggioramento deciso";
      detail =
        "Pressione in forte calo e atmosfera instabile: possibili rovesci o temporali nelle prossime ore.";
    } else {
      icon = "rain";
      summary = "Peggioramento";
      detail = "Pressione in calo: aumento di nubi e possibili precipitazioni.";
    }
  } else {
    if (level === "high") {
      icon = "sun";
      summary = "Condizioni stabili e buone";
      detail = "Pressione su valori alti e trend stabile: tempo generalmente buono.";
    } else if (level === "low") {
      if (inst > 5.0) {
        icon = "rain";
        summary = "Instabilità persistente";
        detail = "Pressione bassa e atmosfera instabile: possibili rovesci sparsi.";
      } else {
        icon = "cloud";
        summary = "Cielo coperto o variabile";
        detail =
          "Pressione bassa ma poco movimento: prevalenza di nubi, fenomeni limitati.";
      }
    } else {
      if (inst > 5.0) {
        icon = "rain";
        summary = "Instabilità moderata";
        detail =
          "Pressione nella norma ma atmosfera un po' instabile: possibili brevi rovesci locali.";
      } else {
        icon = "partly";
        summary = "Meteo per lo più stabile";
        detail =
          "Leggera variabilità ma senza segnali forti di peggioramento o miglioramento.";
      }
    }
  }

  // neve / ghiaccio
  if (tExt != null) {
    if (tExt >= -3.0 && tExt <= 1.0 && (uExt || 0) >= 80) {
      iceRisk = true;
    }

    if (tExt <= 1.0 && (icon === "rain" || icon === "storm")) {
      if (iceRisk) {
        icon = "ice";
        summary = "Neve o ghiaccio in formazione";
        detail =
          "Precipitazioni con temperature prossime allo zero: possibili nevicate e formazione di ghiaccio al suolo.";
      } else {
        icon = "snow";
        summary = "Possibili nevicate";
        detail =
          "Precipitazioni con temperature basse: possibili nevicate, specie nelle ore più fredde.";
      }
    } else if (iceRisk && (icon === "cloud" || icon === "partly" || icon === "sun")) {
      icon = "ice";
      summary = "Rischio ghiaccio / gelate";
      detail =
        "Temperature attorno allo zero e umidità elevata: possibili gelate su superfici esposte.";
    }
  }

  return { icon, summary, detail, iceRisk, trend, inst, dp3h: feat.dp3h, uExtNow: uExt };
}

function computeForecast(intFiltered, extFiltered) {
  const feat = buildForecastFeatures(intFiltered, extFiltered);
  if (!feat) return null;
  return decideWeather(feat);
}

const LAT = 42.12;   // arrotondato (~1 km): basta per alba, tramonto e luna
const LON = 14.40;

// ========================
// SCARICO DATI
// ========================
const CANALI = { int: [INTERNAL_CHANNEL_ID, INTERNAL_READ_KEY], ext: [EXTERNAL_CHANNEL_ID, EXTERNAL_READ_KEY], en: [3489445, meteoKey("energia")] };
const SERIE = {
  ti: ["int", "temp",  INTERNAL_FIELDS, LIMITS.tempInt, DELTA_LIMITS.tempInt],
  ui: ["int", "hum",   INTERNAL_FIELDS, LIMITS.hum,     DELTA_LIMITS.humInt],
  p:  ["int", "press", INTERNAL_FIELDS, LIMITS.press,   DELTA_LIMITS.press],
  te: ["ext", "temp",  EXTERNAL_FIELDS, LIMITS.tempExt, DELTA_LIMITS.tempExt],
  ue: ["ext", "hum",   EXTERNAL_FIELDS, LIMITS.hum,     DELTA_LIMITS.humExt]
};
const ORA = 3600000, GIORNO = 24 * ORA;

// feeds → serie pulite, con gli stessi filtri dei grafici di prima.
// Sulle medie orarie il filtro anti-picchi non serve (e scarterebbe salti veri).
function serieDaFeeds(feeds, medie) {
  const out = {};
  for (const k in SERIE) {
    const [can, nome, campi, lim, delta] = SERIE[k];
    const s = buildSeries(feeds[can], "field" + campi[nome], lim, medie ? null : delta);
    out[k] = medie ? senzaOreSporche(s, delta * 0.4) : s;
  }
  return out;
}

// Medie orarie: una lettura sbagliata sporca solo la sua ora. Se un'ora sola si stacca da entrambe
// le vicine, nello stesso verso, si toglie. Un cambiamento vero dura piu' di un'ora e resta.
function senzaOreSporche(s, max) {
  return s.filter((p, i) => {
    const a = s[i - 1] || s[i + 1], b = s[i + 1] || s[i - 1];
    if (!a || !b) return true;
    const da = p.y - a.y, db = p.y - b.y;
    return !(Math.abs(da) > max && Math.abs(db) > max && Math.sign(da) === Math.sign(db));
  });
}

const dataTS = d => new Date(d).toISOString().slice(0, 19).replace("T", "%20");   // ThingSpeak: UTC

async function scarica(can, query) {
  const [id, chiave] = CANALI[can];
  const res = await fetch(`https://api.thingspeak.com/channels/${id}/feeds.json?api_key=${encodeURIComponent(chiave)}&${query}`);
  if (!res.ok) throw new Error("Errore HTTP " + res.status);
  const d = await res.json();
  if (!d || !Array.isArray(d.feeds)) throw new Error("Risposta non valida");
  return d.feeds.map(f => ({ time: new Date(f.created_at), raw: f })).filter(f => !isNaN(f.time));
}

function unisci(a, b) {
  const m = new Map();
  for (const f of [...a, ...b]) m.set(f.raw.entry_id ?? +f.time, f);
  return [...m.values()].sort((x, y) => x.time - y.time);
}

// Memoria di base: ultimi 8 giorni, poi a ogni giro solo le letture nuove
const BASE = { int: [], ext: [], ok: { int: 0, ext: 0 } };
async function aggiornaBase() {
  const ora = Date.now();
  const esiti = await Promise.allSettled(["int", "ext"].map(async can => {
    const nuovo = !BASE.ok[can] || ora - BASE.ok[can] > 20 * ORA;
    const f = await scarica(can, nuovo ? `start=${dataTS(ora - 8 * GIORNO)}&results=8000` : "results=300");
    BASE[can] = unisci(BASE[can], f).filter(x => x.time > ora - 8.2 * GIORNO);
    BASE.ok[can] = ora;
  }));
  return esiti.every(e => e.status === "fulfilled");
}

// Una lettura qualsiasi del passato. ThingSpeak da' al massimo 8000 letture (circa 27 giorni)
// per richiesta: i periodi lunghi si chiedono a pezzi; per l'anno si chiedono le medie orarie.
const MEMORIA = new Map();
async function finestra(da, a, medie, canali = ["int", "ext"]) {
  const passo = medie ? 3 * ORA : 30 * 60000;
  const chiave = [canali[0], medie ? "m" : "r", Math.floor(da / passo), Math.floor(a / passo)].join();
  if (MEMORIA.has(chiave)) return MEMORIA.get(chiave);
  const pezzi = [];
  for (let s = +da; s < a; s += 25 * GIORNO) for (const can of canali) pezzi.push([can, s, Math.min(a, s + 25 * GIORNO)]);
  const out = { int: [], ext: [], en: [], mancano: 0 };
  const coda = [...pezzi];
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let p; (p = coda.shift());) {
      try { out[p[0]].push(...await scarica(p[0], `start=${dataTS(p[1])}&end=${dataTS(p[2])}` + (medie ? "&average=60" : "&results=8000"))); }
      catch (e) { out.mancano++; }
    }
  }));
  if (out.mancano === pezzi.length) throw new Error("Nessuna risposta");
  for (const can of canali) out[can] = unisci([], out[can]);
  if (!out.mancano) { if (MEMORIA.size > 12) MEMORIA.delete(MEMORIA.keys().next().value); MEMORIA.set(chiave, out); }
  return out;
}

// ========================
// SOLE E LUNA (calcolo locale, un conto solo per tutta la pagina)
// ========================
function astri(ora) {
  const g = SunCalc.getTimes(new Date(ora.getFullYear(), ora.getMonth(), ora.getDate(), 12), LAT, LON);
  const f = SunCalc.getMoonIllumination(ora);
  const nasce = [], cala = [];
  for (let d = -2; d <= 3; d++) {
    const t = SunCalc.getMoonTimes(new Date(ora.getFullYear(), ora.getMonth(), ora.getDate() + d), LAT, LON);
    if (t.rise) nasce.push(t.rise);
    if (t.set) cala.push(t.set);
  }
  // passaggio in corso, altrimenti il prossimo
  let luna = null;
  for (const r of nasce) {
    const s = cala.find(x => x > r);
    if (s && s > ora) { luna = { sorge: r, tramonta: s }; break; }
  }
  return { alba: g.sunrise, tramonto: g.sunset, luna, fase: f.phase, illuminata: f.fraction };
}
