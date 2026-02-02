// Openings 3D Calculator – single-page app (no build step)
// Authoring note: This is a production-ready MVP structure, intentionally readable.

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { PointerLockControls } from "three/addons/controls/PointerLockControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

/* ---------------------------
   Helpers
----------------------------*/
const $ = (id) => document.getElementById(id);
const fmtCzk = (n) => new Intl.NumberFormat("cs-CZ", { style:"currency", currency:"CZK", maximumFractionDigits:0 }).format(n || 0);
const fmtNum = (n, digits=2) => new Intl.NumberFormat("cs-CZ", { minimumFractionDigits:digits, maximumFractionDigits:digits }).format(n || 0);

function uid(prefix="ID"){
  return `${prefix}-${Math.random().toString(16).slice(2,6).toUpperCase()}${Math.random().toString(16).slice(2,6).toUpperCase()}`;
}

function clamp(v, a, b){ return Math.max(a, Math.min(b, v)); }

function toast(msg){
  const el = $("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(()=> el.classList.remove("show"), 2200);
}

/* ---------------------------
   Catalog (sample, inspired by public info)
   Prices are MODEL (not official).
----------------------------*/
const SERIES = [
  // VEKRA / PKS inspired naming, but kept generic and model-priced.
  { id:"vekra_komfort_evo", label:"VEKRA – Komfort EVO (PVC)", material:"pvc", basePerM2: 10800, minPerPc: 6900, premium: 1.08 },
  { id:"vekra_design_evo", label:"VEKRA – Design EVO (PVC)", material:"pvc", basePerM2: 11200, minPerPc: 7200, premium: 1.10 },
  { id:"vekra_wood_classic", label:"VEKRA – Dřevo Classic", material:"wood", basePerM2: 16800, minPerPc: 9800, premium: 1.12 },
  { id:"vekra_alu_line", label:"VEKRA – Alu Line", material:"alu", basePerM2: 19200, minPerPc: 11500, premium: 1.15 },
  { id:"pks_pvc_76", label:"PKS – PVC 76 (standard)", material:"pvc", basePerM2: 9800, minPerPc: 6200, premium: 1.05 },
  { id:"pks_pvc_88", label:"PKS – PVC 88 (izolační)", material:"pvc", basePerM2: 11000, minPerPc: 7200, premium: 1.10 },
  { id:"pks_woodalu_quadrat", label:"PKS – Dřevohliník QUADRAT", material:"woodalu", basePerM2: 22500, minPerPc: 14000, premium: 1.18 },
  { id:"pks_alu_modern", label:"PKS – Hliník Modern", material:"alu", basePerM2: 20500, minPerPc: 12500, premium: 1.15 },
];

const PRICING_RULES = {
  glazing: {
    double: { label:"Dvojsklo", mult: 1.00, uHint:"standard" },
    triple: { label:"Trojsklo", mult: 1.14, uHint:"vyšší izolace" },
  },
  colors: {
    white: { label:"Bílá", addPerM2: 0 },
    anthracite: { label:"Antracit", addPerM2: 950 },
    oak: { label:"Zlatý dub", addPerM2: 1300 },
    natural: { label:"Přírodní", addPerM2: 700 },
  },
  typeMult: {
    window: 1.00,
    door: 1.25,
    balcony: 1.18,
    psk: 1.85,
    hs: 2.40
  },
  shapeMult: {
    rect: 1.00,
    arch: 1.12,
    triangle: 1.10
  },
  works: {
    removeOldPerPc: 850,
    disposePerPc: 520,
    install: {
      basic: { label:"Základní", perM2: 1650, perimPerM: 170 },
      i3: { label:"i3", perM2: 2250, perimPerM: 240 },
      premium: { label:"Premium", perM2: 2950, perimPerM: 280 }
    },
    plaster: {
      none: { label:"Bez", perM2: 0 },
      standard: { label:"Standard", perM2: 680 },
      plus: { label:"Plus", perM2: 980 }
    },
    sills: {
      innerPerM: 520,
      outerPerM: 690
    },
    insect: { perM2: 420 },
    shades: { perM2: 1350 }
  }
};

/* ---------------------------
   State
----------------------------*/
const storeKey = "openings_3d_calculator_v1";

let state = {
  project: {
    id: uid("PRJ"),
    client: { name:"", email:"", phone:"" },
    site: { address:"" },
    meta: { currency:"CZK", vatMode:"with_vat", validDays: 14 },
  },
  openings: [],
  pricing: { marginPct: 18, discountPct: 0, travelFee: 0 }
};

let editId = null;

/* ---------------------------
   UI – init
----------------------------*/
function fillSeriesOptions(){
  const sel = $("opSeries");
  sel.innerHTML = "";
  for (const s of SERIES){
    const opt = document.createElement("option");
    opt.value = s.id;
    opt.textContent = s.label;
    sel.appendChild(opt);
  }
  // default: first matching by selected material
  syncSeriesToMaterial();
}
function syncSeriesToMaterial(){
  const mat = $("opMaterial").value;
  const sel = $("opSeries");
  const options = [...sel.options];
  const match = options.find(o => {
    const s = SERIES.find(x=>x.id===o.value);
    return s?.material === mat || (mat==="woodalu" && s?.material==="woodalu");
  });
  if (match) sel.value = match.value;
}
$("opMaterial").addEventListener("change", syncSeriesToMaterial);

function bindProjectInputs(){
  $("clientName").addEventListener("input", e => state.project.client.name = e.target.value);
  $("clientEmail").addEventListener("input", e => state.project.client.email = e.target.value);
  $("clientPhone").addEventListener("input", e => state.project.client.phone = e.target.value);
  $("siteAddress").addEventListener("input", e => state.project.site.address = e.target.value);

  $("vatMode").addEventListener("change", e => { state.project.meta.vatMode = e.target.value; recalcAndRender(); });
  $("marginPct").addEventListener("input", e => { state.pricing.marginPct = clamp(+e.target.value || 0, 0, 100); recalcAndRender(); });
  $("discountPct").addEventListener("input", e => { state.pricing.discountPct = clamp(+e.target.value || 0, 0, 80); recalcAndRender(); });
  $("travelFee").addEventListener("input", e => { state.pricing.travelFee = Math.max(0, +e.target.value || 0); recalcAndRender(); });
}

function resetForm(){
  $("opType").value = "window";
  $("opShape").value = "rect";
  $("opW").value = 1200;
  $("opH").value = 1500;
  $("opQty").value = 1;
  $("opTag").value = "Fasáda J";
  $("opMaterial").value = "pvc";
  $("opGlazing").value = "triple";
  $("opColor").value = "white";
  syncSeriesToMaterial();

  $("wkRemoveOld").checked = true;
  $("wkDispose").checked = true;
  $("wkInstall").value = "i3";
  $("wkPlaster").value = "standard";
  $("wkSillInner").checked = true;
  $("wkSillOuter").checked = true;
  $("wkInsect").checked = false;
  $("wkShades").checked = false;
}

function readForm(){
  const w = Math.max(300, +$("opW").value || 0);
  const h = Math.max(300, +$("opH").value || 0);
  const qty = Math.max(1, +$("opQty").value || 1);
  return {
    id: editId || uid("OP"),
    type: $("opType").value,
    shape: $("opShape").value,
    w_mm: w,
    h_mm: h,
    qty,
    tag: $("opTag").value.trim() || "",
    material: $("opMaterial").value,
    glazing: $("opGlazing").value,
    seriesId: $("opSeries").value,
    color: $("opColor").value,
    works: {
      removeOld: $("wkRemoveOld").checked,
      dispose: $("wkDispose").checked,
      install: $("wkInstall").value,
      plaster: $("wkPlaster").value,
      sillInner: $("wkSillInner").checked,
      sillOuter: $("wkSillOuter").checked,
      insect: $("wkInsect").checked,
      shades: $("wkShades").checked
    }
  };
}

function populateForm(op){
  $("opType").value = op.type;
  $("opShape").value = op.shape;
  $("opW").value = op.w_mm;
  $("opH").value = op.h_mm;
  $("opQty").value = op.qty;
  $("opTag").value = op.tag || "";
  $("opMaterial").value = op.material;
  $("opGlazing").value = op.glazing;
  fillSeriesOptions();
  $("opSeries").value = op.seriesId;
  $("opColor").value = op.color;

  $("wkRemoveOld").checked = !!op.works.removeOld;
  $("wkDispose").checked = !!op.works.dispose;
  $("wkInstall").value = op.works.install;
  $("wkPlaster").value = op.works.plaster;
  $("wkSillInner").checked = !!op.works.sillInner;
  $("wkSillOuter").checked = !!op.works.sillOuter;
  $("wkInsect").checked = !!op.works.insect;
  $("wkShades").checked = !!op.works.shades;
}

function setEditMode(on){
  $("btnAdd").disabled = on;
  $("btnUpdate").disabled = !on;
  $("btnCancelEdit").disabled = !on;
}

/* ---------------------------
   Pricing
----------------------------*/
function calcOpening(op){
  const areaM2 = (op.w_mm/1000) * (op.h_mm/1000);
  const perimM = 2 * ((op.w_mm/1000) + (op.h_mm/1000));

  const series = SERIES.find(s=>s.id===op.seriesId) || SERIES[0];
  const glazing = PRICING_RULES.glazing[op.glazing] || PRICING_RULES.glazing.double;
  const color = PRICING_RULES.colors[op.color] || PRICING_RULES.colors.white;

  const typeMult = PRICING_RULES.typeMult[op.type] || 1;
  const shapeMult = PRICING_RULES.shapeMult[op.shape] || 1;

  // Product model price: base per m² + minimum per piece, with multipliers
  let productPerPc = Math.max(series.minPerPc, areaM2 * series.basePerM2);
  productPerPc *= glazing.mult;
  productPerPc += areaM2 * (color.addPerM2 || 0);
  productPerPc *= typeMult * shapeMult * series.premium;

  // Works / accessories
  let worksPerPc = 0;
  if (op.works.removeOld) worksPerPc += PRICING_RULES.works.removeOldPerPc;
  if (op.works.dispose) worksPerPc += PRICING_RULES.works.disposePerPc;

  const install = PRICING_RULES.works.install[op.works.install] || PRICING_RULES.works.install.basic;
  worksPerPc += (areaM2 * install.perM2) + (perimM * install.perimPerM);

  const plaster = PRICING_RULES.works.plaster[op.works.plaster] || PRICING_RULES.works.plaster.none;
  worksPerPc += areaM2 * plaster.perM2;

  // Sills: width approximated from opening width (outer/inner)
  const sillLenM = op.w_mm / 1000;
  if (op.works.sillInner) worksPerPc += sillLenM * PRICING_RULES.works.sills.innerPerM;
  if (op.works.sillOuter) worksPerPc += sillLenM * PRICING_RULES.works.sills.outerPerM;

  if (op.works.insect) worksPerPc += areaM2 * PRICING_RULES.works.insect.perM2;
  if (op.works.shades) worksPerPc += areaM2 * PRICING_RULES.works.shades.perM2;

  return {
    areaM2,
    perimM,
    productPerPc,
    worksPerPc,
    subtotalPerPc: productPerPc + worksPerPc,
    subtotal: (productPerPc + worksPerPc) * op.qty
  };
}

function calcTotals(){
  let area = 0, perim = 0, products = 0, works = 0;
  const lines = state.openings.map(op => {
    const c = calcOpening(op);
    area += c.areaM2 * op.qty;
    perim += c.perimM * op.qty;
    products += c.productPerPc * op.qty;
    works += c.worksPerPc * op.qty;
    return { op, calc:c };
  });

  const marginMult = 1 + (state.pricing.marginPct/100);
  let subtotal = (products + works) * marginMult + (state.pricing.travelFee || 0);

  const discount = subtotal * (state.pricing.discountPct/100);
  subtotal -= discount;

  return {
    lines,
    area,
    perim,
    products: products * marginMult,
    works: works * marginMult,
    discount,
    total: subtotal
  };
}

/* ---------------------------
   Table render
----------------------------*/
function renderTable(totals){
  const tbody = $("tblOpenings").querySelector("tbody");
  tbody.innerHTML = "";
  for (const {op, calc} of totals.lines){
    const tr = document.createElement("tr");
    tr.dataset.id = op.id;
    const typeLabel = ({window:"Okno",door:"Dveře",balcony:"Balk. dveře",hs:"HS",psk:"PSK"})[op.type] || op.type;
    const matLabel = ({pvc:"PVC",wood:"Dřevo",alu:"Hliník",woodalu:"Dřevohliník"})[op.material] || op.material;

    tr.innerHTML = `
      <td><b>${typeLabel}</b><div class="hint">${escapeHtml(op.tag || "")}</div></td>
      <td>${op.w_mm}×${op.h_mm} mm<div class="hint">${escapeHtml(op.shape)}</div></td>
      <td>${op.qty}×</td>
      <td>${matLabel}<div class="hint">${escapeHtml(op.glazing)}</div></td>
      <td><b>${fmtCzk(calc.subtotal)}</b></td>
      <td style="text-align:right; padding-right:8px">
        <button class="iconbtn" data-act="focus" title="Zobrazit v 3D">👁</button>
        <button class="iconbtn" data-act="del" title="Smazat">🗑</button>
      </td>
    `;
    tbody.appendChild(tr);
  }

  tbody.onclick = (e) => {
    const tr = e.target.closest("tr");
    if (!tr) return;
    const id = tr.dataset.id;
    const actBtn = e.target.closest("button");
    if (actBtn){
      const act = actBtn.dataset.act;
      if (act === "del"){
        state.openings = state.openings.filter(o=>o.id!==id);
        if (editId === id){ editId = null; setEditMode(false); resetForm(); }
        recalcAndRender();
        rebuild3D();
        toast("Odebráno.");
        return;
      }
      if (act === "focus"){
        focus3D(id);
        toast("Zvýrazněno v 3D.");
        return;
      }
    }

    // row click = edit
    const op = state.openings.find(o=>o.id===id);
    if (!op) return;
    editId = id;
    populateForm(op);
    setEditMode(true);
    focus3D(id);
    $("kpiSel").textContent = id;
  };
}

function escapeHtml(s){
  return (s || "").replace(/[&<>"']/g, m => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"
  }[m]));
}

/* ---------------------------
   Summary render
----------------------------*/
function renderSummary(t){
  $("sumArea").textContent = `${fmtNum(t.area,2)} m²`;
  $("sumPerim").textContent = `${fmtNum(t.perim,1)} bm`;
  $("sumProducts").textContent = fmtCzk(t.products);
  $("sumWorks").textContent = fmtCzk(t.works + (state.pricing.travelFee||0));
  $("sumDiscount").textContent = `- ${fmtCzk(t.discount)}`;
  $("sumTotal").textContent = fmtCzk(t.total);

  $("pricingHint").textContent = `Model ceny: plocha + minimum/kus + příplatky (zasklení, barva, typ) + práce. Marže ${state.pricing.marginPct}% • Sleva ${state.pricing.discountPct}%`;
  $("projectIdChip").textContent = state.project.id;
}

function recalcAndRender(){
  const t = calcTotals();
  renderTable(t);
  renderSummary(t);
  saveLocalDraft();
}

/* ---------------------------
   Persistence
----------------------------*/
function saveLocalDraft(){
  // lightweight draft; user still has explicit Save button too
  try{
    localStorage.setItem(storeKey, JSON.stringify(state));
  }catch{}
}

function loadLocalDraft(){
  try{
    const raw = localStorage.getItem(storeKey);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    if (!parsed?.project?.id) return false;
    state = parsed;
    return true;
  }catch{
    return false;
  }
}

function setUIFromState(){
  $("projectIdChip").textContent = state.project.id;
  $("clientName").value = state.project.client.name || "";
  $("clientEmail").value = state.project.client.email || "";
  $("clientPhone").value = state.project.client.phone || "";
  $("siteAddress").value = state.project.site.address || "";

  $("vatMode").value = state.project.meta.vatMode || "with_vat";
  $("marginPct").value = state.pricing.marginPct ?? 18;
  $("discountPct").value = state.pricing.discountPct ?? 0;
  $("travelFee").value = state.pricing.travelFee ?? 0;
}

/* ---------------------------
   PDF generation
----------------------------*/
function generatePdf(){
  const { jsPDF } = window.jspdf || {};
  if (!jsPDF){
    toast("jsPDF se nenačetlo.");
    return;
  }

  const t = calcTotals();
  const doc = new jsPDF({ unit:"pt", format:"a4" });

  const margin = 40;
  const W = doc.internal.pageSize.getWidth();
  let y = 48;

  // Header
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("NABÍDKA – výměna oken/dveří", margin, y);
  y += 16;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  const metaLines = [
    `Projekt: ${state.project.id}`,
    `Zákazník: ${state.project.client.name || "—"}`,
    `Kontakt: ${(state.project.client.email||"").trim() || "—"} • ${(state.project.client.phone||"").trim() || "—"}`,
    `Adresa: ${state.project.site.address || "—"}`,
    `Datum: ${new Date().toLocaleDateString("cs-CZ")}`,
    `Platnost: ${state.project.meta.validDays || 14} dní`
  ];
  for (const line of metaLines){
    doc.text(line, margin, y);
    y += 14;
  }
  y += 6;

  // Table header
  const cols = [
    { t:"Položka", w: 220 },
    { t:"Specifikace", w: 190 },
    { t:"Ks", w: 40 },
    { t:"Cena", w: 80 }
  ];

  function rowBg(yy){
    doc.setDrawColor(220);
    doc.setFillColor(245);
    doc.rect(margin, yy-10, W - margin*2, 18, "F");
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  rowBg(y);
  let x = margin;
  for (const c of cols){
    doc.text(c.t, x+4, y+2);
    x += c.w;
  }
  y += 22;
  doc.setFont("helvetica", "normal");

  const lineRows = [];
  for (const {op, calc} of t.lines){
    const typeLabel = ({window:"Okno",door:"Dveře",balcony:"Balkónové dveře",hs:"HS portál",psk:"PSK portál"})[op.type] || op.type;
    const series = SERIES.find(s=>s.id===op.seriesId)?.label || op.seriesId;
    const spec = `${op.w_mm}×${op.h_mm}mm • ${series} • ${op.glazing} • ${op.color}`;
    lineRows.push({
      item: typeLabel,
      spec,
      qty: String(op.qty),
      price: fmtCzk(calc.subtotal)
    });
  }

  function addRow(r){
    const h = 18;
    if (y > 780){
      doc.addPage();
      y = 48;
    }
    doc.setDrawColor(230);
    doc.rect(margin, y-10, W - margin*2, h, "S");

    let xx = margin;
    doc.text(r.item, xx+4, y+2); xx += cols[0].w;
    doc.text(doc.splitTextToSize(r.spec, cols[1].w-8), xx+4, y+2); xx += cols[1].w;
    doc.text(r.qty, xx+4, y+2); xx += cols[2].w;
    doc.text(r.price, xx+4, y+2);
    y += h;
  }

  for (const r of lineRows) addRow(r);

  y += 18;
  doc.setFont("helvetica","bold");
  doc.text(`Plocha otvorů: ${fmtNum(t.area,2)} m²`, margin, y); y+=14;
  doc.text(`Obvod spár: ${fmtNum(t.perim,1)} bm`, margin, y); y+=18;

  doc.setFont("helvetica","normal");
  const lines2 = [
    `Produkty (s marží): ${fmtCzk(t.products)}`,
    `Práce & doplňky (s marží) + doprava: ${fmtCzk(t.works + (state.pricing.travelFee||0))}`,
    `Sleva: - ${fmtCzk(t.discount)}`,
  ];
  for (const l of lines2){ doc.text(l, margin, y); y+=14; }

  y += 8;
  doc.setFont("helvetica","bold");
  doc.setFontSize(14);
  doc.text(`CELKEM: ${fmtCzk(t.total)}`, margin, y);

  y += 20;
  doc.setFontSize(9);
  doc.setFont("helvetica","normal");
  doc.text("Pozn.: Ceny jsou modelové. Katalog je ukázkový (inspirovaný veřejnými informacemi o materiálech/produktech VEKRA a PKS okna).", margin, y);

  doc.save(`nabidka_${state.project.id}.pdf`);
}

/* ---------------------------
   Import / Export
----------------------------*/
function exportJson(){
  const blob = new Blob([JSON.stringify(state, null, 2)], { type:"application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `projekt_${state.project.id}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

async function importJsonFile(file){
  const text = await file.text();
  const parsed = JSON.parse(text);
  if (!parsed?.project?.id || !Array.isArray(parsed?.openings)) throw new Error("Neplatný JSON.");
  state = parsed;
  editId = null;
  setEditMode(false);
  setUIFromState();
  recalcAndRender();
  rebuild3D();
  toast("Import OK.");
}

/* ---------------------------
   New / Save
----------------------------*/
function newProject(){
  state = {
    project: {
      id: uid("PRJ"),
      client: { name:"", email:"", phone:"" },
      site: { address:"" },
      meta: { currency:"CZK", vatMode:"with_vat", validDays: 14 },
    },
    openings: [],
    pricing: { marginPct: 18, discountPct: 0, travelFee: 0 }
  };
  editId = null;
  setEditMode(false);
  setUIFromState();
  resetForm();
  recalcAndRender();
  rebuild3D();
  toast("Nový projekt připraven.");
}

function saveProject(){
  saveLocalDraft();
  toast("Uloženo v prohlížeči (localStorage).");
}

/* ---------------------------
   3D Engine (realistic-ish materials)
----------------------------*/
const canvas = $("c3d");
const renderer = new THREE.WebGLRenderer({ canvas, antialias:true, alpha:true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));

const scene = new THREE.Scene();
scene.background = null;

const camera = new THREE.PerspectiveCamera(55, 1, 0.05, 200);
camera.position.set(4.8, 2.0, 5.2);

const orbit = new OrbitControls(camera, renderer.domElement);
orbit.target.set(0, 1.4, 0);
orbit.enableDamping = true;

const plc = new PointerLockControls(camera, renderer.domElement);
let fpEnabled = false;
let fpVelocity = new THREE.Vector3();
let fpDir = new THREE.Vector3();
let fpCanJump = false;

const overlayFp = $("overlayFp");
$("btnFP").addEventListener("click", ()=> overlayFp.classList.add("show"));
$("btnEnterFp").addEventListener("click", ()=>{
  overlayFp.classList.remove("show");
  fpEnabled = true;
  plc.lock();
});
$("btnOrbit").addEventListener("click", ()=>{
  fpEnabled = false;
  if (plc.isLocked) plc.unlock();
});
document.addEventListener("pointerlockchange", ()=>{
  if (!document.pointerLockElement){
    fpEnabled = false;
  }
});

$("btnResetCam").addEventListener("click", ()=>{
  fpEnabled = false;
  if (plc.isLocked) plc.unlock();
  camera.position.set(4.8, 2.0, 5.2);
  orbit.target.set(0, 1.4, 0);
  orbit.update();
});
let showWall = true;
$("btnToggleWall").addEventListener("click", ()=>{
  showWall = !showWall;
  wallGroup.visible = showWall;
  toast(showWall ? "Stěna zapnuta." : "Stěna vypnuta.");
});

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;

// Lights
const hemi = new THREE.HemisphereLight(0xffffff, 0x223344, 0.55);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xffffff, 1.05);
sun.position.set(6, 8, 3);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 30;
sun.shadow.camera.left = -10;
sun.shadow.camera.right = 10;
sun.shadow.camera.top = 10;
sun.shadow.camera.bottom = -10;
scene.add(sun);

// Floor + wall
const floorMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.9, metalness: 0.0 });
const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), floorMat);
floor.rotation.x = -Math.PI/2;
floor.receiveShadow = true;
scene.add(floor);

const wallGroup = new THREE.Group();
scene.add(wallGroup);

const wallMat = new THREE.MeshStandardMaterial({ color: 0x9aa4b2, roughness: 0.85, metalness: 0.0 });
const wall = new THREE.Mesh(new THREE.PlaneGeometry(12, 6), wallMat);
wall.position.set(0, 2.5, 0);
wall.receiveShadow = true;
wallGroup.add(wall);

// Frame, glass, handle materials (procedural textures for realism)
function makeWoodTexture(){
  const c = document.createElement("canvas");
  c.width = 256; c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = "#8a5a3c";
  g.fillRect(0,0,c.width,c.height);
  for (let y=0; y<256; y+=4){
    const t = 80 + Math.random()*70;
    g.fillStyle = `rgba(40,20,10,${t/255})`;
    g.fillRect(0,y,256,2);
  }
  for (let i=0;i<40;i++){
    g.strokeStyle = `rgba(20,10,5,${0.25+Math.random()*0.35})`;
    g.lineWidth = 1+Math.random()*2;
    g.beginPath();
    const x = Math.random()*256;
    g.moveTo(x,0);
    g.bezierCurveTo(x+Math.random()*30, 80, x+Math.random()*30, 160, x+Math.random()*10, 256);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.2,1.2);
  tex.anisotropy = 8;
  return tex;
}
const woodTex = makeWoodTexture();

function frameMaterial(kind, colorKey){
  const colorMap = {
    white: 0xf3f4f6,
    anthracite: 0x2b2f36,
    oak: 0x9c6b35,
    natural: 0xc8a47b
  };
  const baseColor = colorMap[colorKey] ?? 0xf3f4f6;

  if (kind === "pvc"){
    return new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.45, metalness: 0.05 });
  }
  if (kind === "alu"){
    return new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.28, metalness: 0.85 });
  }
  if (kind === "wood"){
    return new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.65, metalness: 0.02, map: woodTex });
  }
  if (kind === "woodalu"){
    // composite look: wood-ish base color with slightly metallic sheen
    return new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.40, metalness: 0.35, map: woodTex });
  }
  return new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.5, metalness: 0.1 });
}

const glassMat = new THREE.MeshPhysicalMaterial({
  color: 0xffffff,
  roughness: 0.08,
  metalness: 0.0,
  transmission: 0.92,
  thickness: 0.012,
  ior: 1.45,
  transparent: true,
  opacity: 1.0,
  envMapIntensity: 1.0
});

const gasketMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85, metalness: 0.0 });
const handleMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.85 });

// Openings group
const openingsGroup = new THREE.Group();
wallGroup.add(openingsGroup);

// Highlight ring
const highlightMat = new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent:true, opacity:0.35, side:THREE.DoubleSide });
let highlightMesh = null;

function clearOpenings3D(){
  while(openingsGroup.children.length) openingsGroup.remove(openingsGroup.children[0]);
  if (highlightMesh){
    wallGroup.remove(highlightMesh);
    highlightMesh = null;
  }
}

function buildFrame(op, posX, posY){
  // Dimensions in meters
  const w = op.w_mm / 1000;
  const h = op.h_mm / 1000;

  // Frame profile size
  const prof = clamp(Math.min(w,h) * 0.06, 0.06, 0.11); // 6–11 cm
  const depth = 0.10; // wall thickness-ish
  const inset = 0.02;

  const mat = frameMaterial(op.material, op.color);

  const g = new THREE.Group();
  g.name = op.id;
  g.userData.opId = op.id;

  // Frame parts (4 boxes)
  const sideGeom = new THREE.BoxGeometry(prof, h, depth);
  const topGeom  = new THREE.BoxGeometry(w, prof, depth);
  const sillGeom = new THREE.BoxGeometry(w, prof, depth);

  const left = new THREE.Mesh(sideGeom, mat);
  left.position.set(-w/2 + prof/2, 0, inset);
  left.castShadow = true; left.receiveShadow = true;

  const right = left.clone();
  right.position.set(w/2 - prof/2, 0, inset);

  const top = new THREE.Mesh(topGeom, mat);
  top.position.set(0, h/2 - prof/2, inset);
  top.castShadow = true; top.receiveShadow = true;

  const bottom = new THREE.Mesh(sillGeom, mat);
  bottom.position.set(0, -h/2 + prof/2, inset);
  bottom.castShadow = true; bottom.receiveShadow = true;

  g.add(left, right, top, bottom);

  // Gasket inside
  const gasket = new THREE.Mesh(new THREE.BoxGeometry(w-prof*2, h-prof*2, 0.01), gasketMat);
  gasket.position.set(0, 0, inset + depth/2 - 0.01);
  gasket.castShadow = false;
  g.add(gasket);

  // Glass (thickness depends on glazing)
  const glassThickness = op.glazing === "triple" ? 0.022 : 0.016;
  const glass = new THREE.Mesh(new THREE.BoxGeometry(w-prof*2-0.01, h-prof*2-0.01, glassThickness), glassMat);
  glass.position.set(0, 0, inset + depth/2 - glassThickness/2 - 0.02);
  glass.castShadow = false;
  g.add(glass);

  // Mullion for doors/large
  if (op.type !== "window" && w > 1.0){
    const mull = new THREE.Mesh(new THREE.BoxGeometry(prof*0.7, h-prof*2, depth*0.96), mat);
    mull.position.set(0, 0, inset);
    mull.castShadow = true; mull.receiveShadow = true;
    g.add(mull);
  }

  // Handle (right side)
  const handle = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.06, 24), handleMat);
  base.rotation.z = Math.PI/2;
  base.position.set(w/2 - prof*0.55, 0, inset + depth/2 - 0.02);
  base.castShadow = true;

  const lever = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.016, 0.02), handleMat);
  lever.position.set(w/2 - prof*0.55 + 0.05, 0.015, inset + depth/2 - 0.02);
  lever.castShadow = true;

  handle.add(base, lever);
  if (op.type !== "window") g.add(handle);

  // Shapes: arch/triangle – simplified: decorative top geometry
  if (op.shape === "arch"){
    const archGeom = new THREE.TorusGeometry(w*0.35, prof*0.40, 10, 48, Math.PI);
    const arch = new THREE.Mesh(archGeom, mat);
    arch.rotation.x = Math.PI/2;
    arch.position.set(0, h/2 - prof*0.55, inset + depth*0.40);
    arch.castShadow = true;
    g.add(arch);
  }
  if (op.shape === "triangle"){
    const triGeom = new THREE.ConeGeometry(w*0.25, prof*1.2, 3);
    const tri = new THREE.Mesh(triGeom, mat);
    tri.rotation.z = Math.PI;
    tri.position.set(0, h/2 - prof*0.2, inset + depth*0.35);
    tri.castShadow = true;
    g.add(tri);
  }

  g.position.set(posX, posY, 0.01);
  return g;
}

function layoutPositions(openings){
  // Pack openings on wall: row-based bin packing
  const wallW = 10.5;
  const wallH = 5.0;
  const margin = 0.25;

  const items = [];
  for (const op of openings){
    // each unit (qty) placed as separate instance for 3D
    for (let i=0;i<op.qty;i++){
      items.push({ id: op.id, op, w: op.w_mm/1000, h: op.h_mm/1000 });
    }
  }

  // sort by height desc
  items.sort((a,b)=> b.h - a.h);

  let x = -wallW/2 + margin;
  let y = wallH/2 - margin;
  let rowH = 0;

  const placed = [];
  for (const it of items){
    if (x + it.w > wallW/2 - margin){
      x = -wallW/2 + margin;
      y -= (rowH + margin);
      rowH = 0;
    }
    if (y - it.h < -wallH/2 + margin){
      // overflow -> place anyway with scaling hint
      // compress slightly
    }
    const cx = x + it.w/2;
    const cy = y - it.h/2;
    placed.push({ ...it, cx, cy });
    x += it.w + margin;
    rowH = Math.max(rowH, it.h);
  }
  return placed;
}

function rebuild3D(){
  clearOpenings3D();

  const placed = layoutPositions(state.openings);

  // Build meshes
  for (const p of placed){
    const g = buildFrame(p.op, p.cx, p.cy);
    openingsGroup.add(g);
  }

  // Create highlight plane
  highlightMesh = new THREE.Mesh(new THREE.PlaneGeometry(1,1), highlightMat);
  highlightMesh.visible = false;
  highlightMesh.position.set(0, 0, 0.02);
  wallGroup.add(highlightMesh);

  // update selection KPI
  $("kpiSel").textContent = "—";
}

function focus3D(opId){
  const obj = openingsGroup.children.find(c => c.userData?.opId === opId);
  if (!obj || !highlightMesh) return;

  // compute bounds
  const box = new THREE.Box3().setFromObject(obj);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  highlightMesh.scale.set(size.x*1.1, size.y*1.1, 1);
  highlightMesh.position.set(center.x, center.y, 0.02);
  highlightMesh.visible = true;

  // orbit target to opening
  orbit.target.copy(center);
  orbit.update();
}

function onResize(){
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}
window.addEventListener("resize", onResize);

/* FPS monitor */
let lastTime = performance.now();
let frames = 0;
let fps = 0;
function tickFps(now){
  frames++;
  const dt = now - lastTime;
  if (dt >= 900){
    fps = Math.round((frames * 1000) / dt);
    frames = 0; lastTime = now;
    $("kpiFps").textContent = String(fps);
    $("kpiQuality").textContent = fps < 35 ? "Auto (nižší)" : "Auto (vyšší)";
    // adaptive quality: adjust pixel ratio modestly
    const target = fps < 35 ? 1.0 : Math.min(2, window.devicePixelRatio || 1);
    const current = renderer.getPixelRatio();
    const next = current + (target-current)*0.25;
    renderer.setPixelRatio(next);
  }
}

const keys = new Set();
document.addEventListener("keydown", (e)=> keys.add(e.code));
document.addEventListener("keyup", (e)=> keys.delete(e.code));

function fpMove(delta){
  const speed = 6.0;
  fpVelocity.x -= fpVelocity.x * 12.0 * delta;
  fpVelocity.z -= fpVelocity.z * 12.0 * delta;
  fpVelocity.y -= 9.8 * 2.2 * delta;

  fpDir.z = Number(keys.has("KeyW")) - Number(keys.has("KeyS"));
  fpDir.x = Number(keys.has("KeyD")) - Number(keys.has("KeyA"));
  fpDir.normalize();

  if (keys.has("KeyW") || keys.has("KeyS")) fpVelocity.z -= fpDir.z * speed * delta;
  if (keys.has("KeyA") || keys.has("KeyD")) fpVelocity.x -= fpDir.x * speed * delta;

  if (fpCanJump && keys.has("Space")){
    fpVelocity.y += 6.5;
    fpCanJump = false;
  }

  plc.moveRight(-fpVelocity.x * delta);
  plc.moveForward(-fpVelocity.z * delta);
  camera.position.y += fpVelocity.y * delta;

  // ground
  if (camera.position.y < 1.6){
    fpVelocity.y = 0;
    camera.position.y = 1.6;
    fpCanJump = true;
  }
}

function animate(now){
  requestAnimationFrame(animate);
  tickFps(now);

  const delta = Math.min(0.05, (now - (animate._prev||now)) / 1000);
  animate._prev = now;

  if (fpEnabled && plc.isLocked){
    fpMove(delta);
  }else{
    orbit.update();
  }

  renderer.render(scene, camera);
}
onResize();
animate(performance.now());

/* ---------------------------
   Actions
----------------------------*/
$("btnAdd").addEventListener("click", ()=>{
  const op = readForm();
  state.openings.push(op);
  editId = null;
  setEditMode(false);
  resetForm();
  recalcAndRender();
  rebuild3D();
  toast("Přidáno.");
});

$("btnUpdate").addEventListener("click", ()=>{
  const op = readForm();
  const idx = state.openings.findIndex(o=>o.id===editId);
  if (idx >= 0) state.openings[idx] = op;
  editId = null;
  setEditMode(false);
  resetForm();
  recalcAndRender();
  rebuild3D();
  toast("Upraveno.");
});

$("btnCancelEdit").addEventListener("click", ()=>{
  editId = null;
  setEditMode(false);
  resetForm();
  $("kpiSel").textContent = "—";
  toast("Edit zrušen.");
});

$("btnNewProject").addEventListener("click", newProject);
$("btnSaveProject").addEventListener("click", saveProject);
$("btnExport").addEventListener("click", exportJson);
$("btnPdf").addEventListener("click", generatePdf);

$("fileImport").addEventListener("change", async (e)=>{
  const f = e.target.files?.[0];
  if (!f) return;
  try{
    await importJsonFile(f);
  }catch(err){
    toast("Import selhal: " + (err?.message || "chyba"));
  }finally{
    e.target.value = "";
  }
});

/* ---------------------------
   Boot
----------------------------*/
fillSeriesOptions();
bindProjectInputs();

const loaded = loadLocalDraft();
setUIFromState();
resetForm();
recalcAndRender();
rebuild3D();

if (!loaded){
  // Seed with a small realistic demo set
  state.openings = [
    {
      id: uid("OP"),
      type:"window", shape:"rect", w_mm:1200, h_mm:1500, qty:2, tag:"Obývák • Fasáda J",
      material:"pvc", glazing:"triple", seriesId:"vekra_komfort_evo", color:"white",
      works:{ removeOld:true, dispose:true, install:"i3", plaster:"standard", sillInner:true, sillOuter:true, insect:true, shades:false }
    },
    {
      id: uid("OP"),
      type:"door", shape:"rect", w_mm:900, h_mm:2100, qty:1, tag:"Vstup • Fasáda S",
      material:"alu", glazing:"double", seriesId:"pks_alu_modern", color:"anthracite",
      works:{ removeOld:true, dispose:true, install:"premium", plaster:"plus", sillInner:false, sillOuter:true, insect:false, shades:false }
    },
    {
      id: uid("OP"),
      type:"hs", shape:"rect", w_mm:3000, h_mm:2400, qty:1, tag:"Terasa • Fasáda Z",
      material:"woodalu", glazing:"triple", seriesId:"pks_woodalu_quadrat", color:"natural",
      works:{ removeOld:true, dispose:true, install:"premium", plaster:"standard", sillInner:true, sillOuter:true, insect:false, shades:true }
    }
  ];
  recalcAndRender();
  rebuild3D();
  saveLocalDraft();
  toast("Nahrán demo projekt.");
}
