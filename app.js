const DB_NAME = "hayot-hisobi-db";
const DB_VERSION = 1;
let db;
const $ = (id) => document.getElementById(id);
const money = (n) => new Intl.NumberFormat("uz-UZ", {maximumFractionDigits:0}).format(n) + " so‘m";
const today = () => new Date().toLocaleDateString("sv-SE");
const dateLabel = (value) => value ? new Date(value + "T12:00:00").toLocaleDateString("uz-UZ",{day:"numeric",month:"long",year:"numeric"}) : "";
const safe = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function toast(message){const el=$("toast");el.textContent=message;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),2400)}
function openDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open(DB_NAME,DB_VERSION);req.onupgradeneeded=()=>{const d=req.result; if(!d.objectStoreNames.contains("finance")){const s=d.createObjectStore("finance",{keyPath:"id",autoIncrement:true});s.createIndex("date","date")}if(!d.objectStoreNames.contains("daily")){const s=d.createObjectStore("daily",{keyPath:"date"})}if(!d.objectStoreNames.contains("sections"))d.createObjectStore("sections",{keyPath:"id",autoIncrement:true});if(!d.objectStoreNames.contains("customEntries")){const s=d.createObjectStore("customEntries",{keyPath:"id",autoIncrement:true});s.createIndex("sectionId","sectionId")}};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
function request(store,mode,action){return new Promise((resolve,reject)=>{const tx=db.transaction(store,mode);const req=action(tx.objectStore(store));req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
const all = store => request(store,"readonly",s=>s.getAll());
const put = (store,value) => request(store,"readwrite",s=>s.put(value));
const add = (store,value) => request(store,"readwrite",s=>s.add(value));
const del = (store,key) => request(store,"readwrite",s=>s.delete(key));
function download(name,content,type){const blob=new Blob([content],{type});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=name;a.click();URL.revokeObjectURL(url)}
function csv(rows,headers){const quote=v=>'"'+String(v??"").replace(/"/g,'""')+'"';return "\uFEFF"+[headers.map(quote).join(","),...rows.map(r=>r.map(quote).join(","))].join("\r\n")}
async function render(){
 const [fin,daily,sections,custom]=await Promise.all([all("finance"),all("daily"),all("sections"),all("customEntries")]);
 const inc=fin.filter(x=>x.type==="income").reduce((s,x)=>s+x.amount,0), exp=fin.filter(x=>x.type==="expense").reduce((s,x)=>s+x.amount,0);
 $("balance").textContent=money(inc-exp);$("income").textContent=money(inc);$("expense").textContent=money(exp);
 $("recordCount").textContent=fin.filter(x=>x.date===today()).length+daily.filter(x=>x.date===today()).length;
 $("reportIncome").textContent=money(inc);$("reportExpense").textContent=money(exp);$("reportTransactions").textContent=fin.length;$("reportDaily").textContent=daily.length;
 const recent=[...fin].sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id).slice(0,6);
 $("recentFinance").className="entry-list"+(recent.length?"":" empty");
 $("recentFinance").innerHTML=recent.length?recent.map(x=>entryHTML(x,true)).join(""):"Hozircha yozuv yo‘q.";
 const full=[...fin].sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id);
 $("financeList").className="content-card entry-list"+(full.length?"":" empty");
 $("financeList").innerHTML=full.length?full.map(x=>entryHTML(x,false)).join(""):"Moliyaviy yozuvlar hali yo‘q.";
 const td=daily.find(x=>x.date===today());
 $("todaySummary").className=td?"daily-preview":"daily-preview empty";
 $("todaySummary").innerHTML=td?dailyPreview(td):"Bugun uchun kundalik ma’lumot kiritilmagan.";
 const sortedDaily=[...daily].sort((a,b)=>b.date.localeCompare(a.date));
 $("dailyList").className="entry-list"+(sortedDaily.length?"":" empty");
 $("dailyList").innerHTML=sortedDaily.length?sortedDaily.map(x=>`<div class="entry-row"><div><div class="entry-title">${dateLabel(x.date)}</div><div class="entry-meta">${safe(x.note||"Izoh yo‘q")}</div></div><div class="entry-amount">${x.weight?safe(x.weight)+" kg":"—"}</div><button class="text-button" data-delete-daily="${safe(x.date)}">O‘chirish</button></div>`).join(""):"Hozircha kundalik yo‘q.";
 $("customSections").className="custom-grid"+(sections.length?"":" empty");
 $("customSections").innerHTML=sections.length?sections.map(s=>{const values=custom.filter(e=>e.sectionId===s.id).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,4);return `<article class="custom-card"><h3>${safe(s.name)}</h3><p>${typeLabel(s.type)} · ${values.length} ta so‘nggi qayd</p><form data-custom-form="${s.id}"><input name="value" aria-label="${safe(s.name)} qiymati" placeholder="${s.type==="text"?"Matn kiriting":"Qiymat kiriting"}" ${s.type==="number"||s.type==="money"||s.type==="duration"?'type="number" step="any"':''} required><button class="button button-secondary">Saqlash</button></form>${values.map(v=>`<div class="entry-meta" style="margin-top:7px">${dateLabel(v.date)} · ${safe(v.value)}</div>`).join("")}</article>`}).join(""):"Hali shaxsiy bo‘lim yaratilmagan.";
}
function typeLabel(t){return ({number:"Miqdor",money:"Pul (so‘m)",duration:"Vaqt (daqiqa)",text:"Matn",boolean:"Ha / Yo‘q"})[t]||t}
function entryHTML(x,compact){return `<div class="entry-row"><div><div class="entry-title">${safe(x.category)}</div><div class="entry-meta">${dateLabel(x.date)}${x.note?" · "+safe(x.note):""}</div></div><div class="entry-amount ${x.type==="income"?"positive":"negative"}">${x.type==="income"?"+":"−"}${money(x.amount)}</div>${compact?"":`<button class="text-button" data-delete-finance="${x.id}">O‘chirish</button>`}</div>`}
function dailyPreview(x){return [["Vazn",x.weight?x.weight+" kg":"—"],["Uyqu",x.sleep?x.sleep+" soat":"—"],["Ish",x.workHours?x.workHours+" soat":"—"],["Kaloriya",x.calories?x.calories+" kkal":"—"]].map(([a,b])=>`<div class="mini-stat"><span>${a}</span><b>${safe(b)}</b></div>`).join("")}
function updateCategories(){const income=$("quickType").value==="income";const opts=income?["Ish haqi","Qo‘shimcha daromad","Sovg‘a","Boshqa"]:["Oziq-ovqat","Transport","Kiyim-kechak","Ta’lim","Sog‘liq","Uy-ro‘zg‘or","Kommunal","Boshqa"];$("quickCategory").innerHTML=opts.map(x=>`<option>${x}</option>`).join("")}
function setDates(){$("quickDate").value=today();$("dailyDate").value=today();$("todayDate").textContent=dateLabel(today())}
function switchTab(name){document.querySelectorAll(".tab").forEach(b=>b.classList.toggle("active",b.dataset.tab===name));document.querySelectorAll(".panel").forEach(p=>p.classList.toggle("active",p.id===name))}
async function exportJSON(){const data={app:"Hayot Hisobi",version:1,exportedAt:new Date().toISOString(),finance:await all("finance"),daily:await all("daily"),sections:await all("sections"),customEntries:await all("customEntries")};download("hayot-hisobi-zaxira-"+today()+".json",JSON.stringify(data,null,2),"application/json")}
async function importJSON(file){const data=JSON.parse(await file.text());if(data.app!=="Hayot Hisobi"||!Array.isArray(data.finance)||!Array.isArray(data.daily)||!Array.isArray(data.sections)||!Array.isArray(data.customEntries))throw new Error("Zaxira fayli formati noto‘g‘ri.");for(const store of ["finance","daily","sections","customEntries"]){await new Promise((resolve,reject)=>{const tx=db.transaction(store,"readwrite");tx.objectStore(store).clear();tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)})}for(const x of data.finance)await put("finance",x);for(const x of data.daily)await put("daily",x);for(const x of data.sections)await put("sections",x);for(const x of data.customEntries)await put("customEntries",x);await render();toast("Zaxira nusxasi tiklandi")}
async function init(){
 db=await openDB();setDates();updateCategories();await render();
 $("quickType").addEventListener("change",updateCategories);
 $("quickForm").addEventListener("submit",async e=>{e.preventDefault();const amount=Number($("quickAmount").value);if(!Number.isFinite(amount)||amount<=0)return;await add("finance",{type:$("quickType").value,category:$("quickCategory").value,amount,date:$("quickDate").value,note:$("quickNote").value.trim(),createdAt:new Date().toISOString()});e.target.reset();$("quickDate").value=today();updateCategories();await render();toast("Moliyaviy yozuv saqlandi")});
 $("dailyForm").addEventListener("submit",async e=>{e.preventDefault();const obj={date:$("dailyDate").value,weight:$("weight").value,sleep:$("sleep").value,workHours:$("workHours").value,calories:$("calories").value,note:$("dailyNote").value.trim(),updatedAt:new Date().toISOString()};await put("daily",obj);await render();toast("Kundalik saqlandi")});
 $("customSectionForm").addEventListener("submit",async e=>{e.preventDefault();await add("sections",{name:$("sectionName").value.trim(),type:$("sectionType").value,createdAt:new Date().toISOString()});e.target.reset();await render();toast("Shaxsiy bo‘lim yaratildi")});
 document.addEventListener("submit",async e=>{const id=e.target.dataset.customForm;if(!id)return;e.preventDefault();const sectionId=Number(id),section=(await all("sections")).find(s=>s.id===sectionId),value=new FormData(e.target).get("value");if(section.type==="boolean"&& !["ha","yo‘q","yoq","1","0"].includes(String(value).toLowerCase())){toast("Ha yoki Yo‘q deb kiriting");return}await add("customEntries",{sectionId,date:today(),value:String(value),createdAt:new Date().toISOString()});e.target.reset();await render();toast("Shaxsiy qayd saqlandi")});
 document.addEventListener("click",async e=>{const tab=e.target.closest("[data-tab]");if(tab)switchTab(tab.dataset.tab);const go=e.target.closest("[data-go]");if(go)switchTab(go.dataset.go);const delFin=e.target.closest("[data-delete-finance]");if(delFin){await del("finance",Number(delFin.dataset.deleteFinance));await render();toast("Yozuv o‘chirildi")}const delDaily=e.target.closest("[data-delete-daily]");if(delDaily){await del("daily",delDaily.dataset.deleteDaily);await render();toast("Kundalik o‘chirildi")}});
 $("exportBtn").addEventListener("click",exportJSON);$("jsonExport").addEventListener("click",exportJSON);
 $("csvFinance").addEventListener("click",async()=>{const rows=await all("finance");download("hayot-hisobi-moliya.csv",csv(rows.map(x=>[x.date,x.type==="income"?"Daromad":"Xarajat",x.category,x.amount,x.note]),["Sana","Turi","Kategoriya","Summa (UZS)","Izoh"]),"text/csv;charset=utf-8")});
 $("csvDaily").addEventListener("click",async()=>{const rows=await all("daily");download("hayot-hisobi-kundalik.csv",csv(rows.map(x=>[x.date,x.weight,x.sleep,x.workHours,x.calories,x.note]),["Sana","Vazn (kg)","Uyqu (soat)","Ish (soat)","Kaloriya (kkal)","Izoh"]),"text/csv;charset=utf-8")});
 $("jsonImport").addEventListener("change",async e=>{const f=e.target.files[0];if(!f)return;if(!confirm("Tiklash mavjud ma’lumotlarni zaxiradagi ma’lumotlar bilan almashtiradi. Davom etasizmi?"))return;try{await importJSON(f)}catch(err){toast(err.message||"Faylni o‘qishda xatolik")}e.target.value=""});
 updateConnection();window.addEventListener("online",updateConnection);window.addEventListener("offline",updateConnection);
 if("serviceWorker" in navigator){try{await navigator.serviceWorker.register("./sw.js")}catch(e){console.warn("Service worker ro‘yxatdan o‘tmadi",e)}}
}
function updateConnection(){const el=$("connection");el.classList.toggle("online",navigator.onLine);el.innerHTML=`<i></i>${navigator.onLine?"Internet mavjud":"Offline rejim"}`}
init().catch(err=>{console.error(err);toast("Ilovani ishga tushirishda xatolik")});
