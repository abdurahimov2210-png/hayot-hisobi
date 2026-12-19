const APP_VERSION = "2.3.3";
const DB_NAME = "hayot-hisobi-db-v2.1";
const DB_VERSION = 1;
let db;

const $ = (id) => document.getElementById(id);
const money = (n) => new Intl.NumberFormat("uz-UZ", { maximumFractionDigits: 0 }).format(Number(n) || 0) + " so‘m";
const today = () => new Date().toLocaleDateString("sv-SE");
const dateLabel = (value) => value ? new Date(value + "T12:00:00").toLocaleDateString("uz-UZ", { day: "numeric", month: "long", year: "numeric" }) : "";
const safe = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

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

const TYPE_TITLE = {
  expense: "Xarajat",
  income: "Daromad",
  debt_taken: "Olingan qarz",
  debt_repaid: "Qaytarilgan qarz",
};

function isPendingEntry(item, todayStr = today()) {
  const d = String(item?.date || "").slice(0, 10);
  if (!d) return false;
  if (item?.status === "pending") return d > todayStr;
  return d > todayStr;
}

function classifyNoteTopic(note, type) {
  const txt = String(note || "").toLowerCase();
  if (type === "debt_taken" || type === "debt_repaid" || /qarz|kredit|bank|nasiya/.test(txt)) return "Qarz va to‘lovlar";
  if (/oylik|avans|daromad|maosh|tarjim|loyiha|bonus|tushum/.test(txt)) return "Ish va daromad";
  if (/non|sut|go‘sht|gosht|osh|tushlik|ovqat|bozor|do‘kon|dokon|suv|choy|kofe|meva|sabzavot|oziq/.test(txt)) return "Oziq-ovqat";
  if (/taksi|yandex|metro|avtobus|yo‘l|yol|benzin|transport|marshrut/.test(txt)) return "Transport";
  if (/ijara|kommunal|gaz|svet|suv to‘lov|internet|aloqa|wifi|telefon|obuna/.test(txt)) return "Uy, ijara va kommunal";
  if (/dori|shifokor|apteka|klinika|tish|sog‘liq|sogliq|analiz/.test(txt)) return "Sog‘liq";
  if (/kurs|kitob|ta’lim|talim|o‘qish|oqish|repetitor|kontrakt/.test(txt)) return "Ta’lim";
  if (/kiyim|oyoq|krossovka|shim|rubashka|ko‘ylak|koylak/.test(txt)) return "Kiyim-kechak";
  return "Boshqa";
}

function toast(message) {
  const el = $("toast");
  if (!el) return;
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove("show"), 2600);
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
      if (!d.objectStoreNames.contains("daily")) d.createObjectStore("daily", { keyPath: "date" });
      if (!d.objectStoreNames.contains("sections")) d.createObjectStore("sections", { keyPath: "id", autoIncrement: true });
      if (!d.objectStoreNames.contains("customEntries")) {
        const s = d.createObjectStore("customEntries", { keyPath: "id", autoIncrement: true });
        s.createIndex("sectionId", "sectionId");
      }
      if (!d.objectStoreNames.contains("recurring")) {
        const s = d.createObjectStore("recurring", { keyPath: "id", autoIncrement: true });
        s.createIndex("date", "date");
      }
      if (!d.objectStoreNames.contains("goals")) d.createObjectStore("goals", { keyPath: "id", autoIncrement: true });
      if (!d.objectStoreNames.contains("impulses")) d.createObjectStore("impulses", { keyPath: "id", autoIncrement: true });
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

async function promoteDueScheduledEntries(fin) {
  const t = today();
  const due = (Array.isArray(fin) ? fin : []).filter(x => x.status === "pending" && String(x.date || "").slice(0, 10) <= t);
  if (!due.length) return false;
  for (const item of due) {
    await put("finance", { ...item, status: "real", promotedAt: new Date().toISOString() });
  }
  toast(`${due.length} ta kutilayotgan yozuv real hisobga o‘tdi`);
  return true;
}

function pickBand(bands, absPct) {
  return bands.find(b => absPct >= b.min && absPct < b.max) || bands[bands.length - 1];
}

function getFinancialFeedback(realDelta, realInc, openDebt) {
  const base = Math.max(1, realInc, Math.abs(realDelta));
  const pct = (realDelta / base) * 100;
  const debtNote = openDebt > 0 ? ` · Qarz: ${money(openDebt)}` : "";

  if (realDelta < 0) {
    const absPct = Math.abs(pct);
    const band = pickBand(DEBT_BANDS_5PCT, absPct);
    return {
      tone: "negative",
      bandLabel: band.label,
      quote: band.quote,
      sideText: `${new Intl.NumberFormat("uz-UZ", { maximumFractionDigits: 0 }).format(Math.abs(realDelta))} so‘m qarzdasan.`,
      subText: `Pog‘ona: ${band.label}${debtNote}`
    };
  }

  const band = pickBand(GAIN_BANDS_5PCT, pct);
  return {
    tone: "positive",
    bandLabel: band.label,
    quote: band.quote,
    sideText: `Balansingda ${new Intl.NumberFormat("uz-UZ", { maximumFractionDigits: 0 }).format(realDelta)} so‘m bor.`,
    subText: `Pog‘ona: ${band.label}${debtNote}`
  };
}

function renderPlannerVisuals(realFin, pendingFin = [], recurring = [], goals = []) {
  const entries = Array.isArray(realFin) ? realFin : [];
  const goalList = Array.isArray(goals) ? goals : [];

  let realInc = 0;
  let realExp = 0;
  let debtTaken = 0;
  let debtRepaid = 0;
  const actualByDay = new Map();

  for (const item of entries) {
    const amt = Number(item.amount) || 0;
    const day = String(item.date || "").slice(0, 10);
    const pos = isPositiveCash(item.type);
    if (pos) realInc += amt;
    else realExp += amt;

    if (item.type === "debt_taken") debtTaken += amt;
    if (item.type === "debt_repaid") debtRepaid += amt;

    if (day) {
      const prev = actualByDay.get(day) || { income: 0, expense: 0 };
      if (pos) prev.income += amt;
      else prev.expense += amt;
      actualByDay.set(day, prev);
    }
  }

  const futureMarkerDays = new Set();
  for (const item of (Array.isArray(pendingFin) ? pendingFin : [])) {
    const day = String(item.date || "").slice(0, 10);
    if (day) futureMarkerDays.add(day);
  }
  for (const item of (Array.isArray(recurring) ? recurring : [])) {
    const day = String(item.date || "").slice(0, 10);
    if (day) futureMarkerDays.add(day);
  }

  const openDebt = Math.max(0, debtTaken - debtRepaid);
  const savedTotal = goalList.reduce((s, g) => s + (Number(g.saved) || 0), 0);
  const realDelta = realInc - realExp;

  const badge = $("realBalanceBadge");
  if (badge) {
    const sign = realDelta > 0 ? "+" : "";
    badge.textContent = `Balans: ${sign}${new Intl.NumberFormat("uz-UZ", { maximumFractionDigits: 0 }).format(realDelta)} so‘m`;
  }

  const burnRatio = realInc > 0 ? Math.round((realExp / realInc) * 100) : (realExp > 0 ? 100 : 0);
  const freeCash = Math.max(0, realDelta - savedTotal);
  const safeDaily = Math.round(freeCash / daysLeftInMonth());

  if ($("safeDailyLimit")) $("safeDailyLimit").textContent = money(safeDaily);
  if ($("totalSavingsKpi")) $("totalSavingsKpi").textContent = money(savedTotal);
  if ($("openDebtKpi")) $("openDebtKpi").textContent = money(openDebt);
  if ($("burnRatioKpi")) $("burnRatioKpi").textContent = `${burnRatio}%`;

  const banner = $("debtGuardBanner");
  if (banner) {
    banner.className = "guard-banner";
    if (realDelta < 0) {
      banner.classList.add("danger");
      banner.textContent = `Qarz xavfi: real chiqim kirimdan oshib ketdi${openDebt > 0 ? ` · Qarz qoldig‘i: ${money(openDebt)}` : ""}.`;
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

  const feedback = getFinancialFeedback(realDelta, realInc, openDebt);
  const callout = $("liveBalanceStatus");
  if (callout) {
    callout.className = `balance-callout ${feedback.tone}`;
    if ($("liveBalanceText")) $("liveBalanceText").textContent = feedback.sideText;
    if ($("liveTierSub")) $("liveTierSub").textContent = feedback.subText;
  }

  renderSingleDonut(realInc, realExp, realDelta);
  renderVectorTrajectory(actualByDay, futureMarkerDays, feedback);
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
    { label: delta >= 0 ? "Qoldiq (+)" : "Qarz (−)", value: deltaSlice, color: delta >= 0 ? "#eab308" : "#e11d48" },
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

  const centerText = delta >= 0 ? "Balans" : "Qarzda";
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

function renderVectorTrajectory(actualByDay, futureMarkerDays, feedback) {
  const svg = $("lifeTrajectorySvg");
  if (!svg) return;

  const w = 760, h = 206, midY = h / 2, padX = 40;
  const allDays = [...new Set([...actualByDay.keys(), ...futureMarkerDays])].sort();

  svg.replaceChildren();

  const isNeg = feedback?.tone === "negative";
  const topBg = !isNeg ? "rgba(22,131,93,0.10)" : "rgba(22,131,93,0.03)";
  const botBg = isNeg ? "rgba(225,29,72,0.12)" : "rgba(225,29,72,0.03)";
  svg.appendChild(svgEl("rect", { x: padX, y: 12, width: w - padX * 2, height: midY - 12, rx: 10, fill: topBg }));
  svg.appendChild(svgEl("rect", { x: padX, y: midY, width: w - padX * 2, height: h - midY - 12, rx: 10, fill: botBg }));

  for (const frac of [0.25, 0.5, 0.75]) {
    const yUp = midY - (midY - 12) * frac;
    const yDn = midY + (h - midY - 12) * frac;
    svg.appendChild(svgEl("line", { x1: padX, y1: yUp, x2: w - padX, y2: yUp, stroke: "rgba(165,178,189,0.15)", "stroke-width": 1, "stroke-dasharray": "3 4" }));
    svg.appendChild(svgEl("line", { x1: padX, y1: yDn, x2: w - padX, y2: yDn, stroke: "rgba(165,178,189,0.15)", "stroke-width": 1, "stroke-dasharray": "3 4" }));
  }

  // Faqat bitta matn: real holatga qarab yuqorida (hikmat) yoki pastda (ogohlantirish)
  const quoteText = feedback?.quote || (isNeg ? DEBT_BANDS_5PCT[0].quote : GAIN_BANDS_5PCT[0].quote);
  const quoteEl = svgEl("text", {
    x: w - padX - 10,
    y: isNeg ? h - 22 : 34,
    "text-anchor": "end",
    "font-size": 14,
    "font-weight": 800,
    fill: isNeg ? "#f18b8b" : "#63c69d",
    opacity: 0.92,
  });
  quoteEl.textContent = quoteText;
  svg.appendChild(quoteEl);

  svg.appendChild(svgEl("line", { x1: padX, y1: midY, x2: w - padX, y2: midY, stroke: "#eab308", "stroke-width": 3, "stroke-dasharray": "6 4" }));
  const zeroLbl = svgEl("text", { x: 14, y: midY + 4, "font-size": 12, "font-weight": 700, fill: "#a5b2bd" });
  zeroLbl.textContent = "0";
  svg.appendChild(zeroLbl);

  if (!allDays.length) return;

  let cum = 0;
  const pts = allDays.map((d, i) => {
    const act = actualByDay.get(d);
    if (act) cum += act.income - act.expense;
    const x = padX + (allDays.length === 1 ? (w - padX * 2) / 2 : (i / (allDays.length - 1)) * (w - padX * 2));
    return { x, cum, day: d, hasActual: Boolean(act), isFuture: futureMarkerDays.has(d) };
  });

  const maxAbs = Math.max(1, ...pts.map(p => Math.abs(p.cum)));
  const scaleY = (h * 0.36) / maxAbs;

  // Chiziqlar faqat real balansni (o'sish, pasayish yoki joyida turish) chizadi
  for (let i = 1; i < pts.length; i++) {
    const p0 = pts[i - 1], p1 = pts[i];
    const y0 = midY - p0.cum * scaleY, y1 = midY - p1.cum * scaleY;
    const lineColor = p1.cum >= 0 ? "#63c69d" : "#f18b8b";
    svg.appendChild(svgEl("line", {
      x1: p0.x, y1: y0, x2: p1.x, y2: y1,
      stroke: lineColor, "stroke-width": 3.5, "stroke-linecap": "round",
    }));
  }

  for (const p of pts) {
    const y = midY - p.cum * scaleY;
    if (p.hasActual) {
      svg.appendChild(svgEl("circle", {
        cx: p.x, cy: y, r: 4.5,
        fill: p.cum >= 0 ? "#63c69d" : "#f18b8b",
      }));
    }
    if (p.isFuture) {
      svg.appendChild(svgEl("circle", {
        cx: p.x, cy: y, r: 5.5,
        fill: "#eab308", stroke: "#182a3a", "stroke-width": 1.5,
      }));
    }
  }
}

function renderNoteReport(fin) {
  const el = $("noteReportList");
  if (!el) return;
  const map = new Map();
  for (const x of fin) {
    const topic = classifyNoteTopic(x.note, x.type);
    const prev = map.get(topic) || { count: 0, inSum: 0, outSum: 0 };
    prev.count += 1;
    if (isPositiveCash(x.type)) prev.inSum += Number(x.amount) || 0;
    else prev.outSum += Number(x.amount) || 0;
    map.set(topic, prev);
  }
  const rows = [...map.entries()].sort((a, b) => (b[1].outSum + b[1].inSum) - (a[1].outSum + a[1].inSum));
  el.className = "entry-list" + (rows.length ? "" : " empty");
  el.innerHTML = rows.length
    ? rows.map(([topic, d]) => {
        const net = d.inSum - d.outSum;
        return `<div class="entry-row"><div><div class="entry-title">${safe(topic)}</div><div class="entry-meta">${d.count} ta yozuv · Kirim: ${money(d.inSum)} · Chiqim: ${money(d.outSum)}</div></div><div class="entry-amount ${net >= 0 ? "positive" : "negative"}">${net >= 0 ? "+" : "−"}${money(Math.abs(net))}</div></div>`;
      }).join("")
    : "Tahlil uchun real moliyaviy yozuv yo‘q.";
}

function renderPendingFinance(pendingFin) {
  const el = $("pendingFinanceList");
  const tag = $("pendingCountTag");
  const list = [...(Array.isArray(pendingFin) ? pendingFin : [])].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  if (tag) tag.textContent = `${list.length} ta`;
  if (!el) return;
  el.className = "entry-list" + (list.length ? "" : " empty");
  el.innerHTML = list.length
    ? list.map(x => {
        const pos = isPositiveCash(x.type);
        return `<div class="entry-row"><div><div class="entry-title">${safe(x.note || TYPE_TITLE[x.type] || "Yozuv")}</div><div class="entry-meta">${dateLabel(x.date)} · ${TYPE_TITLE[x.type] || "Yozuv"} · Sana kelganda real bo‘ladi</div></div><div class="entry-amount ${pos ? "positive" : "negative"}">${pos ? "+" : "−"}${money(x.amount)}</div><button class="text-button danger" data-delete-finance="${x.id}">O‘chirish</button></div>`;
      }).join("")
    : "Kelajak sana uchun kutilayotgan yozuv yo‘q.";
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
  let [fin, daily, sections, custom, recurring, goals, impulses] = await Promise.all([
    all("finance"), all("daily"), all("sections"), all("customEntries"), all("recurring"), all("goals"), all("impulses"),
  ]);

  const promoted = await promoteDueScheduledEntries(fin);
  if (promoted) fin = await all("finance");

  const t = today();
  const pendingFin = fin.filter(x => isPendingEntry(x, t));
  const realFin = fin.filter(x => !isPendingEntry(x, t));

  const inc = realFin.filter(x => isPositiveCash(x.type)).reduce((s, x) => s + (Number(x.amount) || 0), 0);
  const exp = realFin.filter(x => !isPositiveCash(x.type)).reduce((s, x) => s + (Number(x.amount) || 0), 0);
  if ($("reportIncome")) $("reportIncome").textContent = money(inc);
  if ($("reportExpense")) $("reportExpense").textContent = money(exp);
  if ($("reportTransactions")) $("reportTransactions").textContent = realFin.length;
  if ($("reportDaily")) $("reportDaily").textContent = daily.length;

  renderPendingFinance(pendingFin);
  renderNoteReport(realFin);
  renderImpulseList(impulses);
  renderGoalsList(goals);

  const recent = [...realFin].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id).slice(0, 6);
  $("recentFinance").className = "entry-list" + (recent.length ? "" : " empty");
  $("recentFinance").innerHTML = recent.length ? recent.map(x => entryHTML(x, true)).join("") : "Hozircha yozuv yo‘q.";

  const full = [...realFin].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  $("financeList").className = "content-card entry-list" + (full.length ? "" : " empty");
  $("financeList").innerHTML = full.length ? full.map(x => entryHTML(x, false)).join("") : "Real moliyaviy yozuvlar hali yo‘q.";

  const td = daily.find(x => x.date === t);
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

  renderPlannerVisuals(realFin, pendingFin, recurring, goals);
}

function typeLabel(t) {
  return ({ number: "Miqdor", money: "Pul (so‘m)", duration: "Vaqt (daqiqa)", text: "Matn", boolean: "Ha / Yo‘q" })[t] || t;
}

function entryHTML(x, compact) {
  const pos = isPositiveCash(x.type);
  const title = x.note ? x.note : (TYPE_TITLE[x.type] || "Yozuv");
  const tag = TYPE_TITLE[x.type] || "Yozuv";
  return `<div class="entry-row"><div><div class="entry-title">${safe(title)}</div><div class="entry-meta">${dateLabel(x.date)} · ${safe(tag)}</div></div><div class="entry-amount ${pos ? "positive" : "negative"}">${pos ? "+" : "−"}${money(x.amount)}</div>${compact ? "" : `<button class="text-button danger" data-delete-finance="${x.id}">O‘chirish</button>`}</div>`;
}

function dailyPreview(x) {
  return [["Vazn", x.weight ? x.weight + " kg" : "—"], ["Uyqu", x.sleep ? x.sleep + " soat" : "—"], ["Ish", x.workHours ? x.workHours + " soat" : "—"], ["Kaloriya", x.calories ? x.calories + " kkal" : "—"]]
    .map(([a, b]) => `<div class="mini-stat"><span>${a}</span><b>${safe(b)}</b></div>`).join("");
}

function setDates() {
  $("quickDate").value = today();
  $("dailyDate").value = today();
  $("todayDate").textContent = dateLabel(today());
}

function switchTab(name) {
  document.querySelectorAll(".tab").forEach(b => b.classList.toggle("active", b.dataset.tab === name));
  document.querySelectorAll(".panel").forEach(p => p.classList.toggle("active", p.id === name));
  if (name === "overview" || name === "reports") {
    render().catch(() => {});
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
  await render();

  $("quickForm").addEventListener("submit", async e => {
    e.preventDefault();
    const amount = Number($("quickAmount").value);
    const note = $("quickNote").value.trim();
    const date = $("quickDate").value;
    if (!Number.isFinite(amount) || amount <= 0 || !note || !date) return;

    const type = $("quickType").value;
    const isFuture = date > today();
    await add("finance", {
      type,
      status: isFuture ? "pending" : "real",
      category: classifyNoteTopic(note, type),
      amount,
      date,
      note,
      createdAt: new Date().toISOString(),
    });
    e.target.reset();
    $("quickDate").value = today();
    await render();
    toast(isFuture
      ? `${TYPE_TITLE[type] || "Yozuv"} ${dateLabel(date)} sanasiga kutilayotgan qilib qo‘shildi`
      : `${TYPE_TITLE[type] || "Yozuv"} real hisobga qo‘shildi`);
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
        await add("finance", {
          type: "expense",
          status: "real",
          category: classifyNoteTopic(item.title, "expense"),
          amount: item.amount,
          date: today(),
          note: "Kutishdan: " + item.title,
          createdAt: new Date().toISOString(),
        });
        await del("impulses", id);
        await render(); toast("Xarajatga o‘tkazildi");
      }
    }
  });

  $("exportBtn").addEventListener("click", exportJSON);
  $("jsonExport").addEventListener("click", exportJSON);
  $("csvFinance").addEventListener("click", async () => {
    const rows = await all("finance");
    download("hayot-hisobi-moliya.csv", csv(rows.map(x => [x.date, isPendingEntry(x) ? "Kutilmoqda" : "Real", TYPE_TITLE[x.type] || x.type, x.category || classifyNoteTopic(x.note, x.type), x.amount, x.note]), ["Sana", "Holat", "Turi", "Guruh", "Summa (UZS)", "Izoh"]), "text/csv;charset=utf-8");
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
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && db) render().catch(() => {});
  });

  if ("serviceWorker" in navigator) {
    try { await navigator.serviceWorker.register("./sw.js?v=2.3.3"); } catch (e) { console.warn("SW xato", e); }
  }
}

function updateConnection() {
  const el = $("connection");
  if (!el) return;
  el.classList.toggle("online", navigator.onLine);
  el.innerHTML = `<i></i>${navigator.onLine ? "Internet mavjud" : "Offline rejim"}`;
}

init().catch(err => { console.error(err); toast("Ilovani ishga tushirishda xatolik"); });
