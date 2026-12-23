// ========================
// DATI CONSUMI (senza grafica)
// ========================
// Conti dei consumi per la grafica nuova. Le funzioni tra "DA energia.js" e "FINE" sono copiate identiche:
// quando la grafica nuova sostituira' energia.html, energia.js si toglie e questo resta l'unico posto.
// Usa scarica(), unisci() e finestra() di meteo-dati.js.
const ENERGIA = (() => {
// ---- DA energia.js ----
const ENERGY_CHANNEL_ID = 3489445;
const ENERGY_READ_KEY = meteoKey("energia");

const ENERGY_FIELDS = {
  casa_w: 1, casa_wh_delta: 2,
  prese_w: 3, prese_wh_delta: 4,
  clima_w: 5, clima_wh_delta: 6,
  altro_w: 7, altro_wh_delta: 8
};

const CANALI = [
  { key: "casa", label: "Casa", color: "#3d7cff" },
  { key: "prese", label: "Prese", color: "#66aaff" },
  { key: "clima", label: "Clima", color: "#ff9d4d" },
  { key: "altro", label: "Utenze", color: "#66ff99" }
];

const POWER_LIMIT = { min: -50, max: 20000 };
const ENERGY_LIMIT = { min: -1, max: 20000 };

let TARIFFA_STORICO = [];

async function loadTariffaStorico() {
  try {
    const res = await fetch("tariffa.json");
    if (!res.ok) throw new Error("Errore HTTP " + res.status);
    const dati = await res.json();
    dati.sort((a, b) => new Date(a.valido_dal) - new Date(b.valido_dal));
    return dati;
  } catch (err) {
    console.error("Impossibile caricare tariffa.json, uso valori di riserva:", err);
    return [{
      valido_dal: "2026-06-01",
      prezzo_energia_kwh: 0.234817,
      quota_fissa_mese: 13.785472,
      quota_potenza_kw_mese: 1.944262,
      potenza_impegnata_kw: 3.0,
      accisa_kwh: 0.0227,
      iva: 0.10
    }];
  }
}

function getTariffaPerData(date) {
  const applicabili = TARIFFA_STORICO.filter(t => new Date(t.valido_dal) <= date);
  if (applicabili.length) return applicabili[applicabili.length - 1];
  return TARIFFA_STORICO[0];
}

function daysInMonth(date) {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
}

function isValid(v, lim) {
  return Number.isFinite(v) && v >= lim.min && v <= lim.max;
}

function buildSeries(feeds, fieldNum, limits) {
  return feeds
    .map(f => {
      const v = parseFloat(f.raw["field" + fieldNum]);
      if (!isValid(v, limits)) return null;
      return { x: f.time, y: v };
    })
    .filter(Boolean);
}

function costoEnergiaSenzaFissi(kwh, date) {
  const t = getTariffaPerData(date);
  const variabile = kwh * t.prezzo_energia_kwh;
  const accisa = kwh * t.accisa_kwh;
  const imponibile = variabile + accisa;
  return imponibile * (1 + t.iva);
}

function costoFissoGiorno(date) {
  const t = getTariffaPerData(date);
  const totaleMensile = t.quota_fissa_mese + (t.quota_potenza_kw_mese * t.potenza_impegnata_kw);
  const imponibileGiorno = totaleMensile / daysInMonth(date);
  return imponibileGiorno * (1 + t.iva);
}

function sommaKwhPerCanale(feedsInRange) {
  const kwh = { casa: 0, prese: 0, clima: 0, altro: 0 };
  for (const f of feedsInRange) {
    for (const c of CANALI) {
      const v = parseFloat(f.raw["field" + ENERGY_FIELDS[c.key + "_wh_delta"]]);
      if (isValid(v, ENERGY_LIMIT)) kwh[c.key] += v / 1000;
    }
  }
  return kwh;
}

const STORICO_MESI = 6;
const STORICO_GIORNI_BLOCCO = 10;
const storicoCacheMesi = {}; // "AAAA-MM" -> { kwh, giorniConDati }

function fmtThingSpeakUTC(d) {
  const pad = n => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}%20` +
         `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

async function fetchCampoRange(fieldNum, startDate, endDate) {
  const url =
    `https://api.thingspeak.com/channels/${ENERGY_CHANNEL_ID}/fields/${fieldNum}.json` +
    `?api_key=${ENERGY_READ_KEY}&start=${fmtThingSpeakUTC(startDate)}&end=${fmtThingSpeakUTC(endDate)}&results=8000`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("Errore HTTP " + res.status);
  const data = await res.json();
  return (data.feeds || []).map(f => ({ time: new Date(f.created_at), raw: f }));
}

// kWh del mese e numero di giorni che hanno almeno un dato valido.
// I giorni con dati servono per la quota fissa: cosi' un mese iniziato a meta'
// (installazione) o quello in corso non vengono gonfiati con giorni senza misure.
async function consumoMese(inizioMese, fineRange) {
  const field = ENERGY_FIELDS["casa_wh_delta"];
  const msBlocco = STORICO_GIORNI_BLOCCO * 24 * 3600 * 1000;
  let kwh = 0;
  const giorni = new Set();

  for (let t = inizioMese.getTime(); t < fineRange.getTime(); t += msBlocco) {
    const da = new Date(t);
    const a = new Date(Math.min(t + msBlocco, fineRange.getTime()));
    const feeds = await fetchCampoRange(field, da, a);
    for (const f of feeds) {
      if (f.time >= a && a < fineRange) continue; // il punto sul confine appartiene al blocco successivo
      const v = parseFloat(f.raw["field" + field]);
      if (!isValid(v, ENERGY_LIMIT)) continue;
      kwh += v / 1000;
      giorni.add(f.time.getDate());
    }
  }
  return { kwh, giorniConDati: giorni.size };
}

// ---- FINE ----

const base = { f: [], ok: 0, da: 0 };
let tariffa = null;
async function aggiorna() {
  if (!tariffa) tariffa = loadTariffaStorico().then(t => { TARIFFA_STORICO = t; });
  await tariffa;
  const ora = new Date();
  if (base.ok && ora - base.ok < 60000) return;
  if (!base.ok || ora - base.ok > 20 * ORA) {
    // dal primo del mese (riepilogo costi) e almeno 8 giorni, a pezzi da 25 giorni
    const da = Math.min(new Date(ora.getFullYear(), ora.getMonth(), 1), ora - 8 * GIORNO);
    const f = await finestra(da, +ora, false, ["en"]);
    if (f.mancano) throw new Error("Dati incompleti");
    base.f = f.en; base.da = da;
  }
  base.f = unisci(base.f, await scarica("en", "results=300"));
  base.ok = +ora;
}
const valore = (f, k) => { const v = parseFloat(f.raw["field" + ENERGY_FIELDS[k]]); return isValid(v, k.endsWith("_w") ? POWER_LIMIT : ENERGY_LIMIT) ? v : null; };
const ultimo = () => { const f = base.f.at(-1); return f ? { ora: f.time, casa: valore(f, "casa_w") } : null; };
const copre = da => base.ok && da >= base.da;
async function periodo(da, a, medie) {
  if (!medie && copre(da)) return { en: base.f.filter(f => f.time >= da && f.time <= a) };
  return finestra(da, a, medie, ["en"]);
}
function serie(f) {
  const s = {};
  for (const k in ENERGY_FIELDS) s[k] = buildSeries(f.en, ENERGY_FIELDS[k], k.endsWith("_w") ? POWER_LIMIT : ENERGY_LIMIT);
  return s;
}
// 7 giorni di calendario fino ad "a": kWh per voce e costo del giorno con la quota fissa
async function giorni(a) {
  const g = n => new Date(a.getFullYear(), a.getMonth(), a.getDate() + n), f = await periodo(+g(-6), Math.min(+g(1), Date.now()), false);
  return Array.from({ length: 7 }, (_, i) => {
    const da = g(i - 6), al = g(i - 5), x = f.en.filter(q => q.time >= da && q.time < al);
    if (!x.length) return { data: da, kwh: null };
    const k = sommaKwhPerCanale(x);
    return { data: da, voci: k, kwh: k.prese + k.clima + k.altro, costo: costoEnergiaSenzaFissi(k.casa, da) + costoFissoGiorno(da) };
  });
}
// Oggi e da inizio mese, per voce (stessi conti del "Riepilogo costi")
function riepilogo(now) {
  if (!base.ok || !TARIFFA_STORICO.length) return null;
  const conto = (da, fissi) => {
    const k = sommaKwhPerCanale(base.f.filter(f => f.time >= da && f.time <= now)), c = { fissi, kwh: k.prese + k.clima + k.altro };
    for (const v of ["prese", "clima", "altro"]) c[v] = costoEnergiaSenzaFissi(k[v], now);
    c.totale = c.prese + c.clima + c.altro + fissi;
    return c;
  };
  const fisso = costoFissoGiorno(now);
  return { oggi: conto(new Date(now.getFullYear(), now.getMonth(), now.getDate()), fisso), mese: conto(new Date(now.getFullYear(), now.getMonth(), 1), fisso * now.getDate()) };
}
async function mesi(avanza) {
  const now = new Date(), out = [];
  for (let i = STORICO_MESI - 1; i >= 0; i--) {
    const da = new Date(now.getFullYear(), now.getMonth() - i, 1), a = new Date(da.getFullYear(), da.getMonth() + 1, 1), concluso = a <= now;
    const chiave = `${da.getFullYear()}-${da.getMonth() + 1}`;
    avanza(da);
    let d = concluso ? storicoCacheMesi[chiave] : null;
    if (!d) { d = await consumoMese(da, concluso ? a : now); if (concluso) storicoCacheMesi[chiave] = d; }
    if (!d.giorniConDati) continue;   // mese senza misure
    out.push({ data: da, concluso, kwh: d.kwh, costo: costoEnergiaSenzaFissi(d.kwh, da) + costoFissoGiorno(da) * d.giorniConDati });
  }
  return out;
}
return { chiave: ENERGY_READ_KEY, aggiorna, ultimo, copre, periodo, serie, giorni, riepilogo, mesi };
})();
