const DB_NAME = "hayot-hisobi-db";
const DB_VERSION = 1;
let db;
const $ = (id) => document.getElementById(id);
const money = (n) => new Intl.NumberFormat("uz-UZ", { maximumFractionDigits: 0 }).format(n) + " söm";
const today = () => new Date().toLocaleDateString("sv-SE");
const dateLabel = (value) => value ? new Date(value + "T12:00:00").toLocaleDateString("uz-UZ", { day: "numeric", month: "long", year: "numeric" }) : "";
const safe = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function toast(message) {
  const el = $("toast");
  if (!el) return;
  el.textContent = message;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 2400);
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

function renderPlannerVisuals(fin) {
  const entries = Array.isArray(fin) ? fin : [];
  let inc = 0;
  let exp = 0;
  const byDay = new Map();

  for (const item of entries) {
    const amt = Number(item.amount) || 0;
    const day = String(item.date || "").slice(0, 10);
    if (item.type === "income") inc += amt;
    else exp += amt;

    if (day) {
      const prev = byDay.get(day) || { income: 0, expense: 0 };
      if (item.type === "income") prev.income += amt;
      else prev.expense += amt;
      byDay.set(day, prev);
    }
  }

  const delta = inc - exp;
  const badge = $("plannerDeltaBadge");
  if (badge) {
    const sign = delta > 0 ? "+" : "";
    badge.textContent = `Delta: ${sign}${new Intl.NumberFormat("uz-UZ", { maximumFractionDigits: 0 }).format(delta)} söm`;
  }

  renderSingleDonut(inc, exp, delta);
  renderVectorTrajectory(byDay);
}

function renderSingleDonut(income, expense, delta) {
  const svg = $("statusDonutSvg");
  const legend = $("donutLegend");
  if (!svg) return;

  const r = 64;
  const cx = 90;
  const cy = 90;
  const circ = 2 * Math.PI * r;
  const deltaSlice = Math.abs(delta);
  const total = income + expense + deltaSlice || 1;

  const parts = [
    { label: "Daromad", value: income, color: "#16835d" },
    { label: "Xarajat", value: expense, color: "#c24d4d" },
    {
      label: delta >= 0 ? "Delta (+)" : "Delta (−)",
      value: deltaSlice,
      color: delta >= 0 ? "#eab308" : "#e11d48",
    },
  ];

  svg.replaceChildren();
  svg.appendChild(svgEl("circle", { cx, cy, r, fill: "none", stroke: "#30404d", "stroke-width": 22 }));

  let offset = 0;
  for (const p of parts) {
    const len = (p.value / total) * circ;
    svg.appendChild(svgEl("circle", {
      cx,
      cy,
      r,
      fill: "none",
      stroke: p.color,
      "stroke-width": 22,
      "stroke-dasharray": `${len} ${circ}`,
      "stroke-dashoffset": -offset,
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

function renderVectorTrajectory(byDay) {
  const svg = $("lifeTrajectorySvg");
  if (!svg) return;

  const w = 760;
  const h = 180;
  const midY = h / 2;
  const padX = 40;
  const days = [...byDay.keys()].sort();

  svg.replaceChildren();
  svg.appendChild(svgEl("line", {
    x1: padX, y1: midY, x2: w - padX, y2: midY,
    stroke: "#eab308", "stroke-width": 3, "stroke-dasharray": "6 4",
  }));
  const zeroLbl = svgEl("text", { x: 14, y: midY + 4, "font-size": 12, "font-weight": 700, fill: "#a5b2bd" });
  zeroLbl.textContent = "0";
  svg.appendChild(zeroLbl);

  if (!days.length) return;

  let cum = 0;
  const pts = days.map((d, i) => {
    const rec = byDay.get(d);
    cum += rec.income - rec.expense;
    const x = padX + (days.length === 1 ? (w - padX * 2) / 2 : (i / (days.length - 1)) * (w - padX * 2));
    return { x, cum, day: d };
  });

  const maxAbs = Math.max(1, ...pts.map(p => Math.abs(p.cum)));
  const scaleY = (h * 0.38) / maxAbs;

  for (let i = 1; i < pts.length; i++) {
    const p0 = pts[i - 1];
    const p1 = pts[i];
    const y0 = midY - p0.cum * scaleY;
    const y1 = midY - p1.cum * scaleY;

    if ((p0.cum >= 0 && p1.cum < 0) || (p0.cum < 0 && p1.cum >= 0)) {
      const t = Math.abs(p0.cum) / (Math.abs(p0.cum) + Math.abs(p1.cum) || 1);
      const xm = p0.x + (p1.x - p0.x) * t;
      svg.appendChild(svgEl("line", { x1: p0.x, y1: y0, x2: xm, y2: midY, stroke: p0.cum >= 0 ? "#63c69d" : "#f18b8b", "stroke-width": 3.5, "stroke-linecap": "round" }));
      svg.appendChild(svgEl("line", { x1: xm, y1: midY, x2: p1.x, y2: y1, stroke: p1.cum >= 0 ? "#63c69d" : "#f18b8b", "stroke-width": 3.5, "stroke-linecap": "round" }));
    } else {
      svg.appendChild(svgEl("line", { x1: p0.x, y1: y0, x2: p1.x, y2: y1, stroke: p1.cum >= 0 ? "#63c69d" : "#f18b8b", "stroke-width": 3.5, "stroke-linecap": "round" }));
    }
  }

  for (const p of pts) {
    const y = midY - p.cum * scaleY;
    svg.appendChild(svgEl("circle", { cx: p.x, cy: y, r: 4.5, fill: p.cum >= 0 ? "#63c69d" : "#f18b8b" }));
  }
}

async function render() {
  const [fin, daily, sections, custom] = await Promise.all([
    all("finance"),
    all("daily"),
    all("sections"),
    all("customEntries"),
  ]);
  const inc = fin.filter(x => x.type === "income").reduce((s, x) => s + x.amount, 0);
  const exp = fin.filter(x => x.type === "expense").reduce((s, x) => s + x.amount, 0);
  if ($("reportIncome")) $("reportIncome").textContent = money(inc);
  if ($("reportExpense")) $("reportExpense").textContent = money(exp);
  if ($("reportTransactions")) $("reportTransactions").textContent = fin.length;
  if ($("reportDaily")) $("reportDaily").textContent = daily.length;

  const recent = [...fin].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id).slice(0, 6);
  $("recentFinance").className = "entry-list" + (recent.length ? "" : " empty");
  $("recentFinance").innerHTML = recent.length ? recent.map(x => entryHTML(x, true)).join("") : "Hozirça yozuv yöq.";

  const full = [...fin].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  $("financeList").className = "content-card entry-list" + (full.length ? "" : " empty");
  $("financeList").innerHTML = full.length ? full.map(x => entryHTML(x, false)).join("") : "Moliyaviy yozuvlar hali yöq.";

  const td = daily.find(x => x.date === today());
  $("todaySummary").className = td ? "daily-preview" : "daily-preview empty";
  $("todaySummary").innerHTML = td ? dailyPreview(td) : "Bugun uçun kundalik ma’lumot kiritilmagan.";

  const sortedDaily = [...daily].sort((a, b) => b.date.localeCompare(a.date));
  $("dailyList").className = "entry-list" + (sortedDaily.length ? "" : " empty");
  $("dailyList").innerHTML = sortedDaily.length
    ? sortedDaily.map(x => `<div class="entry-row"><div><div class="entry-title">${dateLabel(x.date)}</div><div class="entry-meta">${safe(x.note || "İzoh yöq")}</div></div><div class="entry-amount">${x.weight ? safe(x.weight) + " kg" : "—"}</div><button class="text-button" data-delete-daily="${safe(x.date)}">Öçiriş</button></div>`).join("")
    : "Hozirça kundalik yöq.";

  $("customSections").className = "custom-grid" + (sections.length ? "" : " empty");
  $("customSections").innerHTML = sections.length
    ? sections.map(s => {
        const values = custom.filter(e => e.sectionId === s.id).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4);
        return `<article class="custom-card"><h3>${safe(s.name)}</h3><p>${typeLabel(s.type)} · ${values.length} ta sönggi qayd</p><form data-custom-form="${s.id}"><input name="value" aria-label="${safe(s.name)} qiymati" placeholder="${s.type === "text" ? "Matn kiritinğ" : "Qiymat kiritinğ"}" ${s.type === "number" || s.type === "money" || s.type === "duration" ? 'type="number" step="any"' : ""} required><button class="button button-secondary">Saqlaş</button></form>${values.map(v => `<div class="entry-meta" style="margin-top:7px">${dateLabel(v.date)} · ${safe(v.value)}</div>`).join("")}</article>`;
      }).join("")
    : "Hali şaxsiy bölim yaratilmagan.";

  renderPlannerVisuals(fin);
}

function typeLabel(t) {
  return ({ number: "Miqdor", money: "Pul (söm)", duration: "Vaqt (daqiqa)", text: "Matn", boolean: "Ha / Yöq" })[t] || t;
}

function entryHTML(x, compact) {
  return `<div class="entry-row"><div><div class="entry-title">${safe(x.category)}</div><div class="entry-meta">${dateLabel(x.date)}${x.note ? " · " + safe(x.note) : ""}</div></div><div class="entry-amount ${x.type === "income" ? "positive" : "negative"}">${x.type === "income" ? "+" : "−"}${money(x.amount)}</div>${compact ? "" : `<button class="text-button" data-delete-finance="${x.id}">Öçiriş</button>`}</div>`;
}

function dailyPreview(x) {
  return [["Vazn", x.weight ? x.weight + " kg" : "—"], ["Uyqu", x.sleep ? x.sleep + " soat" : "—"], ["İş", x.workHours ? x.workHours + " soat" : "—"], ["Kaloriya", x.calories ? x.calories + " kkal" : "—"]]
    .map(([a, b]) => `<div class="mini-stat"><span>${a}</span><b>${safe(b)}</b></div>`).join("");
}

function updateCategories() {
  const income = $("quickType").value === "income";
  const opts = income ? ["İş haqi", "Qöşimça daromad", "Sovğa", "Boşqa"] : ["Oziq-ovqat", "Transport", "Kiyim-keçak", "Ta’lim", "Soğliq", "Uy-rözğor", "Kommunal", "Boşqa"];
  $("quickCategory").innerHTML = opts.map(x => `<option>${x}</option>`).join("");
}

function setDates() {
  $("quickDate").value = today();
  $("dailyDate").value = today();
  $("todayDate").textContent = dateLabel(today());
}

function switchTab(name) {
  document.querySelectorAll(".tab").forEach(b => b.classList.toggle("active", b.dataset.tab === name));
  document.querySelectorAll(".panel").forEach(p => p.classList.toggle("active", p.id === name));
  if (name === "finance") {
    all("finance").then(renderPlannerVisuals).catch(() => {});
  }
}

async function exportJSON() {
  const data = {
    app: "Hayot Hisobi",
    version: 1.1,
    exportedAt: new Date().toISOString(),
    finance: await all("finance"),
    daily: await all("daily"),
    sections: await all("sections"),
    customEntries: await all("customEntries"),
  };
  download("hayot-hisobi-zaxira-" + today() + ".json", JSON.stringify(data, null, 2), "application/json");
}

async function importJSON(file) {
  const data = JSON.parse(await file.text());
  if (data.app !== "Hayot Hisobi" || !Array.isArray(data.finance) || !Array.isArray(data.daily) || !Array.isArray(data.sections) || !Array.isArray(data.customEntries)) {
    throw new Error("Zaxira fayli formati nötö‘g‘ri");
  }
  for (const store of ["finance", "daily", "sections", "customEntries"]) {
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
    await add("finance", {
      type: $("quickType").value,
      category: $("quickCategory").value,
      amount,
      date: $("quickDate").value,
      note: $("quickNote").value.trim(),
      createdAt: new Date().toISOString(),
    });
    e.target.reset();
    $("quickDate").value = today();
    updateCategories();
    await render();
    toast("Moliyaviy yozuv saqlandi");
  });

  $("dailyForm").addEventListener("submit", async e => {
    e.preventDefault();
    const obj = {
      date: $("dailyDate").value,
      weight: $("weight").value,
      sleep: $("sleep").value,
      workHours: $("workHours").value,
      calories: $("calories").value,
      note: $("dailyNote").value.trim(),
      updatedAt: new Date().toISOString(),
    };
    await put("daily", obj);
    await render();
    toast("Kundalik saqlandi");
  });

  $("customSectionForm").addEventListener("submit", async e => {
    e.preventDefault();
    await add("sections", {
      name: $("sectionName").value.trim(),
      type: $("sectionType").value,
      createdAt: new Date().toISOString(),
    });
    e.target.reset();
    await render();
    toast("Şaxsiy bölim yaratildi");
  });

  document.addEventListener("submit", async e => {
    const id = e.target.dataset.customForm;
    if (!id) return;
    e.preventDefault();
    const sectionId = Number(id);
    const section = (await all("sections")).find(s => s.id === sectionId);
    const value = new FormData(e.target).get("value");
    if (section.type === "boolean" && !["ha", "yöq", "yoq", "1", "0"].includes(String(value).toLowerCase())) {
      toast("Ha yoki Yöq deb kiritinğ");
      return;
    }
    await add("customEntries", {
      sectionId,
      date: today(),
      value: String(value),
      createdAt: new Date().toISOString(),
    });
    e.target.reset();
    await render();
    toast("Şaxsiy qayd saqlandi");
  });

  document.addEventListener("click", async e => {
    const tab = e.target.closest("[data-tab]");
    if (tab) switchTab(tab.dataset.tab);
    const go = e.target.closest("[data-go]");
    if (go) switchTab(go.dataset.go);
    const delFin = e.target.closest("[data-delete-finance]");
    if (delFin) {
      await del("finance", Number(delFin.dataset.deleteFinance));
      await render();
      toast("Yozuv öçirildi");
    }
    const delDaily = e.target.closest("[data-delete-daily]");
    if (delDaily) {
      await del("daily", delDaily.dataset.deleteDaily);
      await render();
      toast("Kundalik öçirildi");
    }
  });

  $("exportBtn").addEventListener("click", exportJSON);
  $("jsonExport").addEventListener("click", exportJSON);
  $("csvFinance").addEventListener("click", async () => {
    const rows = await all("finance");
    download("hayot-hisobi-moliya.csv", csv(rows.map(x => [x.date, x.type === "income" ? "Daromad" : "Xarajat", x.category, x.amount, x.note]), ["Sana", "Turi", "Kategoriya", "Summa (UZS)", "İzoh"]), "text/csv;charset=utf-8");
  });
  $("csvDaily").addEventListener("click", async () => {
    const rows = await all("daily");
    download("hayot-hisobi-kundalik.csv", csv(rows.map(x => [x.date, x.weight, x.sleep, x.workHours, x.calories, x.note]), ["Sana", "Vazn (kg)", "Uyqu (soat)", "İş (soat)", "Kaloriya (kkal)", "İzoh"]), "text/csv;charset=utf-8");
  });
  $("jsonImport").addEventListener("change", async e => {
    const f = e.target.files[0];
    if (!f) return;
    if (!confirm("Tiklaş mavjud ma’lumotlarni zaxiradagi ma’lumotlar bilan almashtiradi. Davom etasizmi?")) return;
    try {
      await importJSON(f);
    } catch (err) {
      toast(err.message || "Faylni öqişda xatolik");
    }
    e.target.value = "";
  });

  updateConnection();
  window.addEventListener("online", updateConnection);
  window.addEventListener("offline", updateConnection);

  if ("serviceWorker" in navigator) {
    try {
      await navigator.serviceWorker.register("./sw.js");
    } catch (e) {
      console.warn("Service worker röyxatdan ötmaydi", e);
    }
  }
}

function updateConnection() {
  const el = $("connection");
  if (!el) return;
  el.classList.toggle("online", navigator.onLine);
  el.innerHTML = `<i></i>${navigator.onLine ? "İnternet mavjud" : "Offline rejim"}`;
}

init().catch(err => {
  console.error(err);
  toast("İlovani işga tuşirişda xatolik");
});
