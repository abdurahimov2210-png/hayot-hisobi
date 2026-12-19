const APP_VERSION = "2.3";
const DB_NAME = "hayot-hisobi-db-v2.1";
const DB_VERSION = 1;
let db;

const $ = (id) => document.getElementById(id);
const money = (n) => new Intl.NumberFormat("uz-UZ", { maximumFractionDigits: 0 }).format(Number(n) || 0) + " so‘m";
const today = () => new Date().toLocaleDateString("sv-SE");
const dateLabel = (value) => value ? new Date(value + "T12:00:00").toLocaleDateString("uz-UZ", { day: "numeric", month: "long", year: "numeric" }) : "";
const safe = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const QUICK_TYPE_META = {
  expense: { label: "Xarajat", bucket: "finance", cashSign: -1, repeat: "once", cats: ["Oziq-ovqat", "Transport", "Kiyim-kechak", "Ta’lim", "Sog‘liq", "Uy-ro‘zg‘or", "Kommunal", "Boshqa"] },
  income: { label: "Daromad", bucket: "finance", cashSign: 1, repeat: "once", cats: ["Ish haqi", "Qo‘shimcha daromad", "Tarjimonlik", "Sovg‘a", "Boshqa"] },
  recurring_expense: { label: "Doimiy xarajat", bucket: "recurring", cashSign: -1, repeat: "monthly", cats: ["Ijara", "Kommunal", "Internet/Aloqa", "Obuna", "Boshqa"] },
  planned_expense: { label: "Kutilayotgan xarajat", bucket: "recurring", cashSign: -1, repeat: "once", cats: ["Ta’mirlash", "Safar", "Texnika", "Tibbiyot", "Boshqa"] },
  planned_income: { label: "Kutilayotgan daromad", bucket: "recurring", cashSign: 1, repeat: "once", cats: ["Bonus", "Loyiha to‘lovi", "Qaytim", "Boshqa"] },
  debt_taken: { label: "Olingan qarz", bucket: "finance", cashSign: 1, repeat: "once", cats: ["Shaxsiy qarz", "Bank/Kredit", "Do‘st/Tanish", "Boshqa"] },
  debt_repaid: { label: "Qaytarilgan qarz", bucket: "finance", cashSign: -1, repeat: "once", cats: ["Qarz to‘lovi", "Kredit to‘lovi", "Boshqa"] },
};

const GAIN_BANDS_5PCT = [
  { min: 0, max: 5, label: "0 → +5%", quote: "0 → +5%: Mol-dunyo — dunyo moli; bugun keldi, ertaga ketadi. Isrofga o‘rgatma." },
  { min: 5, max: 10, label: "+5 → +10%", quote: "+5 → +10%: Nafas rostlanyapti. Boylik o‘tkinchi, shukr va zaxira doimiy." },
  { min: 10, max: 15, label: "+10 → +15%", quote: "+10 → +15%: «Menda bor-ku» deb keraksiz narsaga qo‘l cho‘zma." },
  { min: 15, max: 20, label: "+15 → +20%", quote: "+15 → +20%: Mol qo‘lda tursa, nafs bosh ko‘taradi; isrof barakani yeydi." },
  { min: 20, max: 25, label: "+20 → +25%", quote: "+20 → +25%: Dunyo moli vafosiz — ortiqchasini jamg‘arma zaxirasiga ol." },
  { min: 25, max: 30, label: "+25 → +30%", quote: "+25 → +30%: Oqim yaxshi, lekin shamol o‘zgaruvchan; havasni jilovla." },
  { min: 30, max: 35, label: "+30 → +35%", quote: "+30 → +35%: Ko‘paygan sari hisobni qattiqroq tut — isrof tez yo‘qotadi." },
  { min: 35, max: 40, label: "+35 → +40%", quote: "+35 → +40%: Mol senga xizmat qilsin, sen unga emas; maqsadsiz xaridni kes." },
  { min: 40, max: 1000, label: "+40%+", quote: "+40%+: Kuchli zaxira — lekin dunyo moli sinov; intizomni saqla." }
];

const DEBT_BANDS_5PCT = [
  { min: 0, max: 5, label: "0 → −5%", quote: "0 → −5%: Ehtiyot bo‘l — qarz eshigi qiyalab ochildi. Nafsni tiy." },
  { min: 5, max: 10, label: "−5 → −10%", quote: "−5 → −10%: Qarz — yomon illat. Bugungi «xohlayman»ni o‘chir." },
  { min: 10, max: 15, label: "−10 → −15%", quote: "−10 → −15%: O‘zingni bos! Qo‘ling yetmaydigan narsaga yugurma." },
  { min: 15, max: 20, label: "−15 → −20%", quote: "−15 → −20%: Qarzga kirish — ertangi kuningni garovga qo‘yish. To‘xta." },
  { min: 20, max: 25, label: "−20 → −25%", quote: "−20 → −25%: Nafsni jilovla! Qarz obro‘ bermaydi, faqat bosh og‘rig‘i beradi." },
  { min: 25, max: 30, label: "−25 → −30%", quote: "−25 → −30%: Qattiq ogohlantirish: o‘zingni bos, har bir so‘mni so‘roqlab sarfla." },
  { min: 30, max: 35, label: "−30 → −35%", quote: "−30 → −35%: Qarz girdobiga kiryapsan! Xarajatlarni darhol kes, bahona qilma." },
  { min: 35, max: 40, label: "−35 → −40%", quote: "−35 → −40%: O‘zingga kel! Pulni boshqara olmasang, qarz seni egib qo‘yadi." },
  { min: 40, max: 1000, label: "−40%+", quote: "−40%+: Qizil chiziq! Qarz — eng og‘ir yuk; bir tiyin ham ortiqcha sarflama!" }
];

const isPositiveCash = (t) => t === "income" || t === "debt_taken";
const isIncomeType = (t) => t === "income" || t === "planned_income";
const defaultRepeatFor = (t) => (t === "recurring_expense" || t === "expense" ? "monthly" : "once");
const recTypeLabel = (t) => ({
  income: "Kutilayotgan daromad",
  planned_income: "Kutilayotgan daromad",
  planned_expense: "Kutilayotgan xarajat",
  expense: "Doimiy xarajat",
  recurring_expense: "Doimiy xarajat",
}[t] || "Doimiy xarajat");

function toast(message) {
  const el = $("toast");
  if (!el) return;
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove("show"), 2400);
}

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains("finance")) {
        const s = d.createObjectStore("finance", { keyPath: "id", autoIncrement: true });
        s.createIndex("date", "date");
      }
      if (!d.objectStoreNames.contains("daily")) {
        d.createObjectStore("daily", { keyPath: "date" });
      }
      if (!d.objectStoreNames.contains("sections")) {
        d.createObjectStore("sections", { keyPath: "id", autoIncrement: true });
      }
      if (!d.objectStoreNames.contains("customEntries")) {
        const s = d.createObjectStore("customEntries", { keyPath: "id", autoIncrement: true });
        s.createIndex("sectionId", "sectionId");
      }
      if (!d.objectStoreNames.contains("recurring")) {
        const s = d.createObjectStore("recurring", { keyPath: "id", autoIncrement: true });
        s.createIndex("date", "date");
      }
      if (!d.objectStoreNames.contains("goals")) {
        d.createObjectStore("goals", { keyPath: "id", autoIncrement: true });
      }
      if (!d.objectStoreNames.contains("impulses")) {
        d.createObjectStore("impulses", { keyPath: "id", autoIncrement: true });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function request(store, mode, action) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = action(tx.objectStore(store));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

const all = store => request(store, "readonly", s => s.getAll());
const put = (store, value) => request(store, "readwrite", s => s.put(value));
const add = (store, value) => request(store, "readwrite", s => s.add(value));
const del = (store, key) => request(store, "readwrite", s => s.delete(key));

function download(name, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function csv(rows, headers) {
  const quote = v => '"' + String(v ?? "").replace(/"/g, '""') + '"';
  return "\uFEFF" + [headers.map(quote).join(","), ...rows.map(r => r.map(quote).join(","))].join("\r\n");
}

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

function daysLeftInMonth() {
  const now = new Date();
  const last = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  return Math.max(1, last - now.getDate() + 1);
}

function expandRecurring(plan, horizonMonths = 3) {
  const out = [];
  const baseToday = today();
  const [ty, tm] = baseToday.split("-").map(Number);
  const maxYearMonth = (() => {
    const d = new Date(ty, (tm - 1) + horizonMonths, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  })();

  for (const item of (Array.isArray(plan) ? plan : [])) {
    const rawDate = String(item.date || "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) continue;
    const [y, m, day] = rawDate.split("-").map(Number);
    const repeat = item.repeat || defaultRepeatFor(item.type);

    if (repeat !== "monthly") {
      out.push({ ...item, date: rawDate, isRecurringInstance: false });
      continue;
    }

    let offset = 0;
    while (offset < 24) {
      const targetDate = new Date(y, (m - 1) + offset, 1);
      const lastDay = new Date(targetDate.getFullYear(), targetDate.getMonth() + 1, 0).getDate();
      const clampedDay = Math.min(day, lastDay);
      const ym = `${targetDate.getFullYear()}-${String(targetDate.getMonth() + 1).padStart(2, "0")}`;
      const iso = `${ym}-${String(clampedDay).padStart(2, "0")}`;

      if (ym > maxYearMonth) break;
      if (iso >= rawDate) {
        out.push({ ...item, date: iso, isRecurringInstance: offset > 0 });
      }
      offset += 1;
    }
  }
  return out;
}

function pickBand(bands, absPct) {
  return bands.find(b => absPct >= b.min && absPct < b.max) || bands[bands.length - 1];
}

function getFinancialFeedback(actualDelta, finalDelta, totalInc, openDebt) {
  const base = Math.max(1, totalInc, Math.abs(actualDelta));
  const pct = (actualDelta / base) * 100;
  const debtNote = openDebt > 0 ? ` · Qarz: ${money(openDebt)}` : "";

  if (actualDelta < 0) {
    const absPct = Math.abs(pct);
    const band = pickBand(DEBT_BANDS_5PCT, absPct);
    return {
      tone: "negative",
      bandLabel: band.label,
      quote: band.quote,
      sideText: `${new Intl.NumberFormat("uz-UZ", { maximumFractionDigits: 0 }).format(Math.abs(actualDelta))} so‘m qarzdasan.`,
      subText: `Pog‘ona: ${band.label}${debtNote}`
    };
  }

  const band = pickBand(GAIN_BANDS_5PCT, pct);
  return {
    tone: "positive",
    bandLabel: band.label,
    quote: band.quote,
    sideText: `Balansingda ${new Intl.NumberFormat("uz-UZ", { maximumFractionDigits: 0 }).format(actualDelta)} so‘m bor.`,
    subText: `Pog‘ona: ${band.label}${debtNote}`
  };
}

function renderPlannerVisuals(fin, recurring = [], goals = []) {
  const entries = Array.isArray(fin) ? fin : [];
  const plan = Array.isArray(recurring) ? recurring : [];
  const goalList = Array.isArray(goals) ? goals : [];

  let actualInc = 0;
  let actualExp = 0;
  let debtTaken = 0;
  let debtRepaid = 0;
  const actualByDay = new Map();
  const plannedByDay = new Map();

  for (const item of entries) {
    const amt = Number(item.amount) || 0;
    const day = String(item.date || "").slice(0, 10);
    const pos = isPositiveCash(item.type);
    if (pos) actualInc += amt;
    else actualExp += amt;

    if (item.type === "debt_taken") debtTaken += amt;
    if (item.type === "debt_repaid") debtRepaid += amt;

    if (day) {
      const prev = actualByDay.get(day) || { income: 0, expense: 0 };
      if (pos) prev.income += amt;
      else prev.expense += amt;
      actualByDay.set(day, prev);
    }
  }

  let plannedInc = 0;
  let plannedExp = 0;
  const expandedPlan = expandRecurring(plan, 3);
  for (const item of expandedPlan) {
    const amt = Number(item.amount) || 0;
    const day = String(item.date || "").slice(0, 10);
    const inc = isIncomeType(item.type);
    if (inc) plannedInc += amt;
    else plannedExp += amt;

    if (day) {
      const prev = plannedByDay.get(day) || { income: 0, expense: 0 };
      if (inc) prev.income += amt;
      else prev.expense += amt;
      plannedByDay.set(day, prev);
    }
  }

  const openDebt = Math.max(0, debtTaken - debtRepaid);
  const savedTotal = goalList.reduce((s, g) => s + (Number(g.saved) || 0), 0);
  const totalInc = actualInc + plannedInc;
  const totalExp = actualExp + plannedExp;
  const actualDelta = actualInc - actualExp;
  const finalDelta = totalInc - totalExp;

  const badge = $("plannerDeltaBadge");
  if (badge) {
    const sign = finalDelta > 0 ? "+" : "";
    badge.textContent = `Prognoz: ${sign}${new Intl.NumberFormat("uz-UZ", { maximumFractionDigits: 0 }).format(finalDelta)} so‘m`;
  }

  const burnRatio = totalInc > 0 ? Math.round((totalExp / totalInc) * 100) : (totalExp > 0 ? 100 : 0);
  const freeCash = Math.max(0, actualDelta - savedTotal);
  const safeDaily = Math.round(freeCash / daysLeftInMonth());

  if ($("safeDailyLimit")) $("safeDailyLimit").textContent = money(safeDaily);
  if ($("totalSavingsKpi")) $("totalSavingsKpi").textContent = money(savedTotal);
  if ($("openDebtKpi")) $("openDebtKpi").textContent = money(openDebt);
  if ($("burnRatioKpi")) $("burnRatioKpi").textContent = `${burnRatio}%`;

  const banner = $("debtGuardBanner");
  if (banner) {
    banner.className = "guard-banner";
    if (finalDelta < 0 || actualDelta < 0) {
      banner.classList.add("danger");
      banner.textContent = `Qarz xavfi: xarajat va rejalar daromaddan oshib ketdi${openDebt > 0 ? ` · Qarz qoldig‘i: ${money(openDebt)}` : ""}.`;
    } else if (openDebt > 0 || burnRatio >= 85) {
      banner.classList.add("warn");
      banner.textContent = openDebt > 0
        ? `Diqqat: joriy qarz qoldig‘i ${money(openDebt)}. Avval qarzni yopishni rejalashtiring.`
        : `Diqqat: xarajat daromadning ${burnRatio}% qismiga yetdi. Limitni tekshiring.`;
    } else {
      banner.classList.add("safe");
      banner.textContent = `Nazoratda: erkin kunlik limit ${money(safeDaily)}, jamg‘arma zaxirasi ${money(savedTotal)}.`;
    }
  }

  const feedback = getFinancialFeedback(actualDelta, finalDelta, totalInc, openDebt);
  const callout = $("liveBalanceStatus");
  if (callout) {
    callout.className = `balance-callout ${feedback.tone}`;
    if ($("liveBalanceText")) $("liveBalanceText").textContent = feedback.sideText;
    if ($("liveTierSub")) $("liveTierSub").textContent = feedback.subText;
  }

  renderSingleDonut(totalInc, totalExp, finalDelta);
  renderVectorTrajectory(actualByDay, plannedByDay, feedback);
}

function renderSingleDonut(income, expense, delta) {
  const svg = $("statusDonutSvg");
  const legend = $("donutLegend");
  if (!svg) return;

  const r = 64, cx = 90, cy = 90, circ = 2 * Math.PI * r;
  const deltaSlice = Math.abs(delta);
  const total = income + expense + deltaSlice || 1;

  const parts = [
    { label: "Kirim", value: income, color: "#16835d" },
    { label: "Chiqim", value: expense, color: "#c24d4d" },
    { label: delta >= 0 ? "Delta (+)" : "Qarz (−)", value: deltaSlice, color: delta >= 0 ? "#eab308" : "#e11d48" },
  ];

  svg.replaceChildren();
  svg.appendChild(svgEl("circle", { cx, cy, r, fill: "none", stroke: "#30404d", "stroke-width": 22 }));

  let offset = 0;
  for (const p of parts) {
    const len = (p.value / total) * circ;
    svg.appendChild(svgEl("circle", {
      cx, cy, r, fill: "none", stroke: p.color, "stroke-width": 22,
      "stroke-dasharray": `${len} ${circ}`, "stroke-dashoffset": -offset,
      transform: `rotate(-90 ${cx} ${cy})`,
    }));
    offset += len;
  }

  const centerText = delta >= 0 ? "Foydada" : "Qarzda";
  const centerColor = delta >= 0 ? "#63c69d" : "#f18b8b";

  const t1 = svgEl("text", { x: cx, y: cy - 4, "text-anchor": "middle", "font-size": 14, "font-weight": 700, fill: centerColor });
  t1.textContent = centerText;
  const t2 = svgEl("text", { x: cx, y: cy + 16, "text-anchor": "middle", "font-size": 11, fill: "#a5b2bd" });
  t2.textContent = new Intl.NumberFormat("uz-UZ", { maximumFractionDigits: 0 }).format(Math.abs(delta));
  svg.append(t1, t2);

  if (legend) {
    legend.innerHTML = parts.map(p =>
      `<span class="legend-item"><i style="background:${p.color}"></i>${p.label}: ${Math.round((p.value / total) * 100)}%</span>`
    ).join("");
  }
}

function renderVectorTrajectory(actualByDay, plannedByDay, feedback) {
  const svg = $("lifeTrajectorySvg");
  if (!svg) return;

  const w = 760, h = 206, midY = h / 2, padX = 40;
  const days = [...new Set([...actualByDay.keys(), ...plannedByDay.keys()])].sort();

  svg.replaceChildren();

  const topBg = feedback?.tone === "positive" ? "rgba(22,131,93,0.09)" : "rgba(22,131,93,0.04)";
  const botBg = feedback?.tone === "negative" ? "rgba(225,29,72,0.11)" : "rgba(225,29,72,0.04)";
  svg.appendChild(svgEl("rect", { x: padX, y: 12, width: w - padX * 2, height: midY - 12, rx: 10, fill: topBg }));
  svg.appendChild(svgEl("rect", { x: padX, y: midY, width: w - padX * 2, height: h - midY - 12, rx: 10, fill: botBg }));

  for (const frac of [0.25, 0.5, 0.75]) {
    const yUp = midY - (midY - 12) * frac;
    const yDn = midY + (h - midY - 12) * frac;
    svg.appendChild(svgEl("line", { x1: padX, y1: yUp, x2: w - padX, y2: yUp, stroke: "rgba(165,178,189,0.16)", "stroke-width": 1, "stroke-dasharray": "3 4" }));
    svg.appendChild(svgEl("line", { x1: padX, y1: yDn, x2: w - padX, y2: yDn, stroke: "rgba(165,178,189,0.16)", "stroke-width": 1, "stroke-dasharray": "3 4" }));
  }

  const gainHint = svgEl("text", { x: w - padX - 8, y: 28, "text-anchor": "end", "font-size": 11, "font-weight": 700, fill: "#63c69d", opacity: 0.8 });
  gainHint.textContent = feedback?.tone === "positive" ? feedback.quote : GAIN_BANDS_5PCT[0].quote;
  svg.appendChild(gainHint);

  const debtHint = svgEl("text", { x: w - padX - 8, y: h - 20, "text-anchor": "end", "font-size": 11, "font-weight": 700, fill: "#f18b8b", opacity: 0.88 });
  debtHint.textContent = feedback?.tone === "negative" ? feedback.quote : DEBT_BANDS_5PCT[0].quote;
  svg.appendChild(debtHint);

  svg.appendChild(svgEl("line", { x1: padX, y1: midY, x2: w - padX, y2: midY, stroke: "#eab308", "stroke-width": 3, "stroke-dasharray": "6 4" }));
  const zeroLbl = svgEl("text", { x: 14, y: midY + 4, "font-size": 12, "font-weight": 700, fill: "#a5b2bd" });
  zeroLbl.textContent = "0";
  svg.appendChild(zeroLbl);

  if (!days.length) return;

  let cum = 0;
  const pts = days.map((d, i) => {
    const act = actualByDay.get(d) || { income: 0, expense: 0 };
    const pln = plannedByDay.get(d) || { income: 0, expense: 0 };
    const hasActual = actualByDay.has(d);
    cum += (act.income + pln.income) - (act.expense + pln.expense);
    const x = padX + (days.length === 1 ? (w - padX * 2) / 2 : (i / (days.length - 1)) * (w - padX * 2));
    return { x, cum, day: d, hasActual };
  });

  const maxAbs = Math.max(1, ...pts.map(p => Math.abs(p.cum)));
  const scaleY = (h * 0.36) / maxAbs;

  for (let i = 1; i < pts.length; i++) {
    const p0 = pts[i - 1], p1 = pts[i];
    const y0 = midY - p0.cum * scaleY, y1 = midY - p1.cum * scaleY;
    const isProjected = !p1.hasActual;
    const attrs = {
      x1: p0.x, y1: y0, x2: p1.x, y2: y1,
      stroke: isProjected ? "#83c2dc" : (p1.cum >= 0 ? "#63c69d" : "#f18b8b"),
      "stroke-width": 3.5, "stroke-linecap": "round",
    };
    if (isProjected) attrs["stroke-dasharray"] = "6 5";
    svg.appendChild(svgEl("line", attrs));
  }

  for (const p of pts) {
    const y = midY - p.cum * scaleY;
    svg.appendChild(svgEl("circle", {
      cx: p.x, cy: y, r: 4.5,
      fill: p.hasActual ? (p.cum >= 0 ? "#63c69d" : "#f18b8b") : "#83c2dc",
    }));
  }
}

function renderRecurringList(recurring) {
  const el = $("recurringList");
  if (!el) return;
  const list = [...(Array.isArray(recurring) ? recurring : [])].sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")) || b.id - a.id);
  el.className = "entry-list" + (list.length ? "" : " empty");
  el.innerHTML = list.length
    ? list.map(x => {
        const modeLabel = (x.repeat || defaultRepeatFor(x.type)) === "monthly" ? "Har oy" : "Bir martalik";
        const inc = isIncomeType(x.type);
        return `<div class="entry-row"><div><div class="entry-title">${safe(x.title)}</div><div class="entry-meta">${dateLabel(x.date)} · ${modeLabel} · ${recTypeLabel(x.type)}</div></div><div class="entry-amount ${inc ? "positive" : "negative"}">${inc ? "+" : "−"}${money(x.amount)}</div><button class="text-button danger" data-delete-recurring="${x.id}">O‘chirish</button></div>`;
      }).join("")
    : "Hozircha rejalashtirilgan qayd yo‘q.";
}

function renderImpulseList(impulses) {
  const el = $("impulseList");
  if (!el) return;
  const list = Array.isArray(impulses) ? impulses : [];
  el.className = "entry-list" + (list.length ? "" : " empty");
  el.innerHTML = list.length
    ? list.map(x => `<div class="entry-row"><div><div class="entry-title">${safe(x.title)}</div><div class="entry-meta">Qo‘shilgan: ${dateLabel(x.date)}</div></div><div class="entry-amount">${money(x.amount)}</div><div class="row-actions"><button class="text-button" data-approve-impulse="${x.id}">Xarajatga o‘tkaz</button><button class="text-button danger" data-delete-impulse="${x.id}">Voz kech</button></div></div>`).join("")
    : "Kutilayotgan ortiqcha xaridlar yo‘q.";
}

function renderGoalsList(goals) {
  const el = $("goalsList");
  if (!el) return;
  const list = Array.isArray(goals) ? goals : [];
  el.className = "custom-grid" + (list.length ? "" : " empty");
  el.innerHTML = list.length
    ? list.map(g => {
        const target = Math.max(1, Number(g.target) || 1);
        const saved = Math.max(0, Number(g.saved) || 0);
        const pct = Math.min(100, Math.round((saved / target) * 100));
        return `<article class="custom-card"><h3>${safe(g.name)}</h3><p>${money(saved)} / ${money(target)} (${pct}%)</p><div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div><form data-goal-add="${g.id}"><input name="addAmount" type="number" min="1" step="1" placeholder="Qo‘shish (so‘m)" required><button class="button button-secondary">+ Jamg‘ar</button></form><div style="margin-top:8px;text-align:right"><button class="text-button danger" data-delete-goal="${g.id}">O‘chirish</button></div></article>`;
      }).join("")
    : "Hali jamg‘arma maqsadi qo‘shilmagan.";
}

async function render() {
  const [fin, daily, sections, custom, recurring, goals, impulses] = await Promise.all([
    all("finance"), all("daily"), all("sections"), all("customEntries"), all("recurring"), all("goals"), all("impulses"),
  ]);
  const inc = fin.filter(x => isPositiveCash(x.type)).reduce((s, x) => s + (Number(x.amount) || 0), 0);
  const exp = fin.filter(x => !isPositiveCash(x.type)).reduce((s, x) => s + (Number(x.amount) || 0), 0);
  if ($("reportIncome")) $("reportIncome").textContent = money(inc);
  if ($("reportExpense")) $("reportExpense").textContent = money(exp);
  if ($("reportTransactions")) $("reportTransactions").textContent = fin.length;
  if ($("reportDaily")) $("reportDaily").textContent = daily.length;

  renderRecurringList(recurring);
  renderImpulseList(impulses);
  renderGoalsList(goals);

  const recent = [...fin].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id).slice(0, 6);
  $("recentFinance").className = "entry-list" + (recent.length ? "" : " empty");
  $("recentFinance").innerHTML = recent.length ? recent.map(x => entryHTML(x, true)).join("") : "Hozircha yozuv yo‘q.";

  const full = [...fin].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  $("financeList").className = "content-card entry-list" + (full.length ? "" : " empty");
  $("financeList").innerHTML = full.length ? full.map(x => entryHTML(x, false)).join("") : "Moliyaviy yozuvlar hali yo‘q.";

  const td = daily.find(x => x.date === today());
  $("todaySummary").className = td ? "daily-preview" : "daily-preview empty";
  $("todaySummary").innerHTML = td ? dailyPreview(td) : "Bugun uchun kundalik ma’lumot kiritilmagan.";

  const sortedDaily = [...daily].sort((a, b) => b.date.localeCompare(a.date));
  $("dailyList").className = "entry-list" + (sortedDaily.length ? "" : " empty");
  $("dailyList").innerHTML = sortedDaily.length
    ? sortedDaily.map(x => `<div class="entry-row"><div><div class="entry-title">${dateLabel(x.date)}</div><div class="entry-meta">${safe(x.note || "Izoh yo‘q")}</div></div><div class="entry-amount">${x.weight ? safe(x.weight) + " kg" : "—"}</div><button class="text-button danger" data-delete-daily="${safe(x.date)}">O‘chirish</button></div>`).join("")
    : "Hozircha kundalik yo‘q.";

  $("customSections").className = "custom-grid" + (sections.length ? "" : " empty");
  $("customSections").innerHTML = sections.length
    ? sections.map(s => {
        const values = custom.filter(e => e.sectionId === s.id).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4);
        return `<article class="custom-card"><h3>${safe(s.name)}</h3><p>${typeLabel(s.type)} · ${values.length} ta so‘nggi qayd</p><form data-custom-form="${s.id}"><input name="value" aria-label="${safe(s.name)} qiymati" placeholder="${s.type === "text" ? "Matn kiriting" : "Qiymat kiriting"}" ${s.type === "number" || s.type === "money" || s.type === "duration" ? 'type="number" step="any"' : ""} required><button class="button button-secondary">Saqlash</button></form>${values.map(v => `<div class="entry-meta" style="margin-top:7px">${dateLabel(v.date)} · ${safe(v.value)}</div>`).join("")}</article>`;
      }).join("")
    : "Hali shaxsiy bo‘lim yaratilmagan.";

  renderPlannerVisuals(fin, recurring, goals);
}

function typeLabel(t) {
  return ({ number: "Miqdor", money: "Pul (so‘m)", duration: "Vaqt (daqiqa)", text: "Matn", boolean: "Ha / Yo‘q" })[t] || t;
}

function entryHTML(x, compact) {
  const pos = isPositiveCash(x.type);
  const debtTag = x.type === "debt_taken" ? " · Qarz (olingan)" : (x.type === "debt_repaid" ? " · Qarz (qaytarilgan)" : "");
  return `<div class="entry-row"><div><div class="entry-title">${safe(x.category)}</div><div class="entry-meta">${dateLabel(x.date)}${debtTag}${x.note ? " · " + safe(x.note) : ""}</div></div><div class="entry-amount ${pos ? "positive" : "negative"}">${pos ? "+" : "−"}${money(x.amount)}</div>${compact ? "" : `<button class="text-button danger" data-delete-finance="${x.id}">O‘chirish</button>`}</div>`;
}

function dailyPreview(x) {
  return [["Vazn", x.weight ? x.weight + " kg" : "—"], ["Uyqu", x.sleep ? x.sleep + " soat" : "—"], ["Ish", x.workHours ? x.workHours + " soat" : "—"], ["Kaloriya", x.calories ? x.calories + " kkal" : "—"]]
    .map(([a, b]) => `<div class="mini-stat"><span>${a}</span><b>${safe(b)}</b></div>`).join("");
}

function updateCategories() {
  const type = $("quickType").value;
  const meta = QUICK_TYPE_META[type] || QUICK_TYPE_META.expense;
  $("quickCategory").innerHTML = meta.cats.map(x => `<option>${safe(x)}</option>`).join("");
  if ($("quickRepeat")) {
    $("quickRepeat").value = meta.repeat;
    $("quickRepeat").disabled = meta.bucket !== "recurring";
  }
}

function setDates() {
  $("quickDate").value = today();
  $("dailyDate").value = today();
  $("todayDate").textContent = dateLabel(today());
}

function switchTab(name) {
  document.querySelectorAll(".tab").forEach(b => b.classList.toggle("active", b.dataset.tab === name));
  document.querySelectorAll(".panel").forEach(p => p.classList.toggle("active", p.id === name));
  if (name === "finance" || name === "savings") {
    Promise.all([all("finance"), all("recurring"), all("goals")]).then(([fin, rec, goals]) => renderPlannerVisuals(fin, rec, goals)).catch(() => {});
  }
}

async function exportJSON() {
  const data = {
    app: "Hayot Hisobi",
    version: APP_VERSION,
    exportedAt: new Date().toISOString(),
    finance: await all("finance"),
    daily: await all("daily"),
    sections: await all("sections"),
    customEntries: await all("customEntries"),
    recurring: await all("recurring"),
    goals: await all("goals"),
    impulses: await all("impulses"),
  };
  download("hayot-hisobi-zaxira-" + today() + ".json", JSON.stringify(data, null, 2), "application/json");
}

async function importJSON(file) {
  const data = JSON.parse(await file.text());
  if (data.app !== "Hayot Hisobi" || !Array.isArray(data.finance) || !Array.isArray(data.daily) || !Array.isArray(data.sections) || !Array.isArray(data.customEntries)) {
    throw new Error("Zaxira fayli formati noto‘g‘ri");
  }
  const stores = ["finance", "daily", "sections", "customEntries", "recurring", "goals", "impulses"];
  for (const store of stores) {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(store, "readwrite");
      tx.objectStore(store).clear();
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  }
  for (const x of data.finance) await put("finance", x);
  for (const x of data.daily) await put("daily", x);
  for (const x of data.sections) await put("sections", x);
  for (const x of data.customEntries) await put("customEntries", x);
  for (const x of (data.recurring || [])) await put("recurring", x);
  for (const x of (data.goals || [])) await put("goals", x);
  for (const x of (data.impulses || [])) await put("impulses", x);
  await render();
  toast("Zaxira nusxasi tiklandi");
}

async function init() {
  db = await openDB();
  setDates();
  updateCategories();
  await render();

  $("quickType").addEventListener("change", updateCategories);
  $("quickForm").addEventListener("submit", async e => {
    e.preventDefault();
    const amount = Number($("quickAmount").value);
    if (!Number.isFinite(amount) || amount <= 0) return;

    const type = $("quickType").value;
    const meta = QUICK_TYPE_META[type] || QUICK_TYPE_META.expense;
    const date = $("quickDate").value;
    const category = $("quickCategory").value;
    const note = $("quickNote").value.trim();

    if (meta.bucket === "recurring") {
      const repeat = $("quickRepeat") ? $("quickRepeat").value : meta.repeat;
      await add("recurring", {
        type: type === "planned_income" ? "income" : (type === "recurring_expense" ? "expense" : "planned_expense"),
        repeat,
        title: note ? `${category} — ${note}` : category,
        amount,
        date,
        createdAt: new Date().toISOString(),
      });
      toast(`${meta.label} rejaga qo‘shildi`);
    } else {
      await add("finance", {
        type, category, amount, date, note, createdAt: new Date().toISOString(),
      });
      toast(`${meta.label} hisobga qo‘shildi`);
    }

    e.target.reset(); $("quickDate").value = today(); updateCategories(); await render();
  });

  $("impulseForm").addEventListener("submit", async e => {
    e.preventDefault();
    const amount = Number($("impulseAmount").value);
    const title = $("impulseTitle").value.trim();
    if (!title || !Number.isFinite(amount) || amount <= 0) return;
    await add("impulses", { title, amount, date: today(), createdAt: new Date().toISOString() });
    e.target.reset(); await render();
    toast("Kutish ro‘yxatiga qo‘shildi");
  });

  $("goalForm").addEventListener("submit", async e => {
    e.preventDefault();
    const name = $("goalName").value.trim();
    const target = Number($("goalTarget").value);
    const baseSaved = Math.max(0, Number($("goalSaved").value) || 0);
    const topup = Math.max(0, Number($("goalTopup").value) || 0);
    if (!name || !Number.isFinite(target) || target <= 0) return;
    await add("goals", { name, target, saved: baseSaved + topup, createdAt: new Date().toISOString() });
    e.target.reset(); $("goalSaved").value = "0"; await render();
    toast("Jamg‘arma maqsadi saqlandi");
  });

  $("dailyForm").addEventListener("submit", async e => {
    e.preventDefault();
    await put("daily", {
      date: $("dailyDate").value, weight: $("weight").value, sleep: $("sleep").value,
      workHours: $("workHours").value, calories: $("calories").value, note: $("dailyNote").value.trim(),
      updatedAt: new Date().toISOString(),
    });
    await render(); toast("Kundalik saqlandi");
  });

  $("customSectionForm").addEventListener("submit", async e => {
    e.preventDefault();
    await add("sections", { name: $("sectionName").value.trim(), type: $("sectionType").value, createdAt: new Date().toISOString() });
    e.target.reset(); await render(); toast("Shaxsiy bo‘lim yaratildi");
  });

  document.addEventListener("submit", async e => {
    const goalId = e.target.dataset.goalAdd;
    if (goalId) {
      e.preventDefault();
      const incAmt = Number(new FormData(e.target).get("addAmount"));
      if (!Number.isFinite(incAmt) || incAmt <= 0) return;
      const goals = await all("goals");
      const g = goals.find(x => x.id === Number(goalId));
      if (g) {
        g.saved = (Number(g.saved) || 0) + incAmt;
        await put("goals", g);
        e.target.reset(); await render(); toast("Jamg‘arma oshirildi");
      }
      return;
    }

    const id = e.target.dataset.customForm;
    if (!id) return;
    e.preventDefault();
    const sectionId = Number(id);
    const section = (await all("sections")).find(s => s.id === sectionId);
    const value = new FormData(e.target).get("value");
    if (section.type === "boolean" && !["ha", "yo‘q", "yoq", "yöq", "1", "0"].includes(String(value).toLowerCase())) {
      toast("Ha yoki Yo‘q deb kiriting"); return;
    }
    await add("customEntries", { sectionId, date: today(), value: String(value), createdAt: new Date().toISOString() });
    e.target.reset(); await render(); toast("Shaxsiy qayd saqlandi");
  });

  document.addEventListener("click", async e => {
    const tab = e.target.closest("[data-tab]");
    if (tab) switchTab(tab.dataset.tab);
    const go = e.target.closest("[data-go]");
    if (go) switchTab(go.dataset.go);

    const delFin = e.target.closest("[data-delete-finance]");
    if (delFin) { await del("finance", Number(delFin.dataset.deleteFinance)); await render(); toast("Yozuv o‘chirildi"); }
    const delRec = e.target.closest("[data-delete-recurring]");
    if (delRec) { await del("recurring", Number(delRec.dataset.deleteRecurring)); await render(); toast("Reja o‘chirildi"); }
    const delDaily = e.target.closest("[data-delete-daily]");
    if (delDaily) { await del("daily", delDaily.dataset.deleteDaily); await render(); toast("Kundalik o‘chirildi"); }
    const delGoal = e.target.closest("[data-delete-goal]");
    if (delGoal) { await del("goals", Number(delGoal.dataset.deleteGoal)); await render(); toast("Maqsad o‘chirildi"); }
    const delImp = e.target.closest("[data-delete-impulse]");
    if (delImp) { await del("impulses", Number(delImp.dataset.deleteImpulse)); await render(); toast("Ortiqcha xariddan voz kechildi"); }

    const appImp = e.target.closest("[data-approve-impulse]");
    if (appImp) {
      const id = Number(appImp.dataset.approveImpulse);
      const list = await all("impulses");
      const item = list.find(x => x.id === id);
      if (item) {
        await add("finance", { type: "expense", category: "Boshqa", amount: item.amount, date: today(), note: "Kutishdan: " + item.title, createdAt: new Date().toISOString() });
        await del("impulses", id);
        await render(); toast("Xarajatga o‘tkazildi");
      }
    }
  });

  $("exportBtn").addEventListener("click", exportJSON);
  $("jsonExport").addEventListener("click", exportJSON);
  $("csvFinance").addEventListener("click", async () => {
    const rows = await all("finance");
    download("hayot-hisobi-moliya.csv", csv(rows.map(x => [x.date, isPositiveCash(x.type) ? "Kirim" : "Chiqim", x.category, x.amount, x.note]), ["Sana", "Turi", "Kategoriya", "Summa (UZS)", "Izoh"]), "text/csv;charset=utf-8");
  });
  $("csvDaily").addEventListener("click", async () => {
    const rows = await all("daily");
    download("hayot-hisobi-kundalik.csv", csv(rows.map(x => [x.date, x.weight, x.sleep, x.workHours, x.calories, x.note]), ["Sana", "Vazn (kg)", "Uyqu (soat)", "Ish (soat)", "Kaloriya (kkal)", "Izoh"]), "text/csv;charset=utf-8");
  });
  $("jsonImport").addEventListener("change", async e => {
    const f = e.target.files[0];
    if (!f) return;
    if (!confirm("Tiklash mavjud ma’lumotlarni zaxiradagi ma’lumotlar bilan almashtiradi. Davom etasizmi?")) return;
    try { await importJSON(f); } catch (err) { toast(err.message || "Faylni o‘qishda xatolik"); }
    e.target.value = "";
  });

  updateConnection();
  window.addEventListener("online", updateConnection);
  window.addEventListener("offline", updateConnection);

  if ("serviceWorker" in navigator) {
    try { await navigator.serviceWorker.register("./sw.js?v=2.3"); } catch (e) { console.warn("SW xato", e); }
  }
}

function updateConnection() {
  const el = $("connection");
  if (!el) return;
  el.classList.toggle("online", navigator.onLine);
  el.innerHTML = `<i></i>${navigator.onLine ? "Internet mavjud" : "Offline rejim"}`;
}

init().catch(err => { console.error(err); toast("Ilovani ishga tushirishda xatolik"); });
