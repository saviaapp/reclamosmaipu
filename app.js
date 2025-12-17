// app.js (ES Modules) — Firestore + PDF — SIN Firebase Storage
// IMPORTANTE: jsPDF se carga por <script> UMD en index.html (no por import).

// ======= PWA install prompt =======
let deferredPrompt = null;
const btnInstall = document.getElementById("btnInstall");

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e;
  btnInstall.hidden = false;
});

btnInstall?.addEventListener("click", async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  btnInstall.hidden = true;
});

// Service worker
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./service-worker.js"));
}

// ======= UI refs =======
const screenLogin = document.getElementById("screenLogin");
const screenApp = document.getElementById("screenApp");
const btnLogin = document.getElementById("btnLogin");
const btnLogout = document.getElementById("btnLogout");

const whoami = document.getElementById("whoami");
const netState = document.getElementById("netState");

const distrito = document.getElementById("distrito");
const zona = document.getElementById("zona");
const barrio = document.getElementById("barrio");
const calle = document.getElementById("calle");
const altura = document.getElementById("altura");
const entre = document.getElementById("entre");

const tipo = document.getElementById("tipo");
const prioridad = document.getElementById("prioridad");
const origen = document.getElementById("origen");
const estado = document.getElementById("estado");
const descripcion = document.getElementById("descripcion");

// Foto local SOLO para PDF (no se guarda en Firebase)
const fotoLocal = document.getElementById("fotoLocal");

const btnGPS = document.getElementById("btnGPS");
const latEl = document.getElementById("lat");
const lonEl = document.getElementById("lon");
const gpsHint = document.getElementById("gpsHint");

const btnSend = document.getElementById("btnSend");
const btnClear = document.getElementById("btnClear");
const msg = document.getElementById("msg");

const fEstado = document.getElementById("fEstado");
const btnRefresh = document.getElementById("btnRefresh");
const list = document.getElementById("list");

// modal
const modal = document.getElementById("modal");
const mClose = document.getElementById("mClose");
const mSave = document.getElementById("mSave");
const mPdf = document.getElementById("mPdf");
const mEstado = document.getElementById("mEstado");
const mCom = document.getElementById("mCom");
const mTipo = document.getElementById("mTipo");
const mPri = document.getElementById("mPri");
const mDis = document.getElementById("mDis");
const mSub = document.getElementById("mSub");
const mMaps = document.getElementById("mMaps");
const mMsg = document.getElementById("mMsg");

let currentLat = null;
let currentLon = null;
let currentUser = null;

let selectedDocId = null;
let selectedDocData = null;

// ======= SOLO PERMITIDOS (para probar) =======
const ALLOWED_EMAIL = "natalia89751315@gmail.com";
const normalizeEmail = (e) => (e || "").toLowerCase().replace(/\s+/g, "");

// ======= Online/Offline indicator =======
function refreshNet() {
  const online = navigator.onLine;
  netState.textContent = online ? "Online" : "Offline";
  netState.className = online ? "net ok" : "net bad";
}
window.addEventListener("online", refreshNet);
window.addEventListener("offline", refreshNet);
refreshNet();

// ======= Firebase imports (v12.x) =======
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.7.0/firebase-app.js";
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/12.7.0/firebase-auth.js";
import {
  getFirestore, collection, addDoc, serverTimestamp, query, orderBy, limit, getDocs, doc, updateDoc
} from "https://www.gstatic.com/firebasejs/12.7.0/firebase-firestore.js";

// ======= jsPDF (UMD via <script>) =======
function getJsPDF() {
  if (window.jspdf && window.jspdf.jsPDF) return window.jspdf.jsPDF;
  return null;
}

// ======= TU CONFIG =======
const firebaseConfig = {
  apiKey: "AIzaSyB_YdnYKKNNmyJw0AnoWHb68CaVkZBtFnU",
  authDomain: "inscripcion-610c5.firebaseapp.com",
  projectId: "inscripcion-610c5",
  storageBucket: "inscripcion-610c5.firebasestorage.app",
  messagingSenderId: "713268562659",
  appId: "1:713268562659:web:be032121afc0e6de0a13d6"
};

// ======= Init =======
const fbApp = initializeApp(firebaseConfig);
const auth = getAuth(fbApp);
const db = getFirestore(fbApp);
const provider = new GoogleAuthProvider();

// ======= Helpers =======
function show(el){ el.hidden = false; }
function hide(el){ el.hidden = true; }

function toast(text, ok=true){
  msg.textContent = text;
  msg.style.background = ok ? "rgba(14,165,164,.10)" : "rgba(239,68,68,.12)";
  msg.style.color = ok ? "#0b4f7f" : "#991b1b";
  show(msg);
  setTimeout(()=>hide(msg), 3800);
}

function toastModal(text, ok=true){
  mMsg.textContent = text;
  mMsg.style.background = ok ? "rgba(14,165,164,.10)" : "rgba(239,68,68,.12)";
  mMsg.style.color = ok ? "#0b4f7f" : "#991b1b";
  show(mMsg);
  setTimeout(()=>hide(mMsg), 3800);
}

function fmtDate(d){
  try{
    return new Intl.DateTimeFormat("es-AR",{dateStyle:"short", timeStyle:"short"}).format(d);
  }catch{ return d.toLocaleString(); }
}

function mapsLink(lat, lon){
  return `https://www.google.com/maps?q=${lat},${lon}`;
}

function clearForm(){
  distrito.value = "";
  zona.value = "";
  barrio.value = "";
  calle.value = "";
  altura.value = "";
  entre.value = "";
  tipo.value = "";
  prioridad.value = "Media";
  origen.value = "Detectado por recorrido";
  estado.value = "NUEVO";
  descripcion.value = "";
  fotoLocal.value = "";
  currentLat = null; currentLon = null;
  latEl.textContent = "—";
  lonEl.textContent = "—";
}

// ======= GPS =======
btnGPS.addEventListener("click", () => {
  gpsHint.textContent = "Buscando ubicación…";
  if (!("geolocation" in navigator)) {
    gpsHint.textContent = "Tu dispositivo no soporta geolocalización.";
    return;
  }
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      currentLat = +pos.coords.latitude.toFixed(6);
      currentLon = +pos.coords.longitude.toFixed(6);
      latEl.textContent = currentLat;
      lonEl.textContent = currentLon;
      gpsHint.textContent = "Ubicación tomada ✅";
    },
    () => {
      gpsHint.textContent = "No se pudo obtener GPS. Permití ubicación y probá de nuevo.";
    },
    { enableHighAccuracy:true, timeout:12000, maximumAge:0 }
  );
});

// ======= Auth UI =======
btnLogin.addEventListener("click", async () => {
  try{
    await signInWithPopup(auth, provider);
  }catch(e){
    console.error(e);
    toast("No se pudo iniciar sesión (revisá dominios autorizados / popups).", false);
  }
});

btnLogout.addEventListener("click", async () => {
  await signOut(auth);
});

// ======= Screen switching + bloqueo por mail =======
onAuthStateChanged(auth, async (user) => {
  currentUser = user || null;

  if (!user){
    hide(btnLogout);
    show(screenLogin);
    hide(screenApp);
    return;
  }

  if (normalizeEmail(user.email) !== normalizeEmail(ALLOWED_EMAIL)) {
    alert("No autorizado para usar esta app.");
    await signOut(auth);
    return;
  }

  show(btnLogout);
  hide(screenLogin);
  show(screenApp);

  whoami.textContent = `Conectado: ${user.displayName || "Usuario"} · ${user.email || ""}`;
  await loadList();
});

// ======= SEND (Firestore) =======
btnSend.addEventListener("click", async () => {
  if (!currentUser) return;

  if (!tipo.value){
    toast("Elegí el tipo de problema.", false);
    return;
  }
  if (currentLat === null || currentLon === null){
    toast("Tomá la ubicación (GPS) antes de enviar.", false);
    return;
  }

  btnSend.disabled = true;
  btnSend.textContent = "Enviando…";

  try{
    const payload = {
      timestamp: serverTimestamp(),
      usuario: normalizeEmail(currentUser.email),
      uid: currentUser.uid,

      distrito: distrito.value || "",
      zona_sector: zona.value || "",
      barrio_zona: barrio.value || "",
      calle: calle.value || "",
      altura_referencia: altura.value || "",
      entre_calles: entre.value || "",

      latitud: currentLat,
      longitud: currentLon,

      tipo_problema: tipo.value,
      descripcion: descripcion.value || "",
      prioridad: prioridad.value || "Media",
      origen: origen.value || "Detectado por recorrido",

      estado: estado.value || "NUEVO",

      // Gestión (lista para escalar después)
      area_responsable: "",
      fecha_derivacion: null,
      fecha_resolucion: null,
      comentarios_gestion: ""
    };

    await addDoc(collection(db, "novedades"), payload);

    toast("Reporte guardado ✅ (sin Storage, con PDF disponible desde la lista)");
    clearForm();
    await loadList();
  }catch(e){
    console.error(e);
    toast("Error al guardar (revisá reglas Firestore).", false);
  }finally{
    btnSend.disabled = false;
    btnSend.textContent = "Enviar reporte";
  }
});

btnClear.addEventListener("click", clearForm);

// ======= LIST =======
btnRefresh.addEventListener("click", loadList);
fEstado.addEventListener("change", loadList);

async function loadList(){
  if (!currentUser) return;
  list.innerHTML = "";

  const qy = query(
    collection(db, "novedades"),
    orderBy("timestamp","desc"),
    limit(50)
  );

  const wanted = fEstado.value;
  const snap = await getDocs(qy);

  const items = [];
  snap.forEach(d => {
    const data = d.data();
    if (data.uid !== currentUser.uid) return;
    if (wanted && data.estado !== wanted) return;
    items.push({ id:d.id, ...data });
  });

  if (!items.length){
    list.innerHTML = `<div class="tiny muted" style="padding:14px 16px;">No hay reportes para mostrar.</div>`;
    return;
  }

  for (const it of items){
    const ts = it.timestamp?.toDate ? it.timestamp.toDate() : null;
    const when = ts ? fmtDate(ts) : "—";

    const direccion = [
      it.calle ? `${it.calle}` : "",
      it.altura_referencia ? `${it.altura_referencia}` : ""
    ].filter(Boolean).join(" ");

    const sub = [
      it.distrito || "—",
      it.zona_sector || "",
      it.barrio_zona || "",
      direccion || ""
    ].filter(Boolean).join(" · ");

    const el = document.createElement("div");
    el.className = "item";
    el.innerHTML = `
      <span class="badge2">${it.estado || "NUEVO"}</span>
      <div class="item-main">
        <div class="item-title">${it.tipo_problema || "—"} · <span class="muted">${it.prioridad || "Media"}</span></div>
        <div class="item-sub">${sub || "—"}</div>
        <div class="item-meta">
          <span class="badge2">${when}</span>
          <span class="badge2">📍 ${it.latitud ?? "—"}, ${it.longitud ?? "—"}</span>
        </div>
      </div>
    `;
    el.addEventListener("click", () => openModal(it.id, it));
    list.appendChild(el);
  }
}

// ======= MODAL =======
function openModal(id, data){
  selectedDocId = id;
  selectedDocData = data;

  mTipo.textContent = data.tipo_problema || "—";
  mPri.textContent = data.prioridad || "—";
  mDis.textContent = data.distrito || "—";

  const ts = data.timestamp?.toDate ? data.timestamp.toDate() : null;
  mSub.textContent = ts ? `Creado: ${fmtDate(ts)}` : "—";

  mEstado.value = data.estado || "NUEVO";
  mCom.value = data.comentarios_gestion || "";

  const lat = data.latitud, lon = data.longitud;
  mMaps.href = (lat != null && lon != null) ? mapsLink(lat, lon) : "#";

  show(modal);
}

mClose.addEventListener("click", () => hide(modal));
modal.addEventListener("click", (e) => { if (e.target === modal) hide(modal); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") hide(modal); });

mSave.addEventListener("click", async () => {
  if (!currentUser || !selectedDocId) return;

  try{
    const ref = doc(db, "novedades", selectedDocId);
    await updateDoc(ref, {
      estado: mEstado.value,
      comentarios_gestion: mCom.value || ""
    });
    toastModal("Guardado ✅");
    await loadList();
    hide(modal);
  }catch(e){
    console.error(e);
    toastModal("No se pudo guardar. Revisá permisos.", false);
  }
});

// ======= PDF =======
let cachedLogoDataUrl = null;

async function fetchAsDataURL(url){
  const res = await fetch(url);
  const blob = await res.blob();
  return await new Promise((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.readAsDataURL(blob);
  });
}

async function getLogoDataUrl(){
  if (cachedLogoDataUrl) return cachedLogoDataUrl;
  try{
    cachedLogoDataUrl = await fetchAsDataURL("./logo.png");
    return cachedLogoDataUrl;
  }catch{
    return null;
  }
}

function addLine(doc, label, value, x, y){
  doc.setFont("helvetica", "bold");
  doc.text(label, x, y);
  doc.setFont("helvetica", "normal");
  doc.text(value || "—", x + 38, y);
}

mPdf.addEventListener("click", async () => {
  if (!selectedDocData) return;

  const jsPDF = getJsPDF();
  if (!jsPDF) {
    toastModal("No cargó jsPDF. Revisá index.html y recargá (Ctrl+Shift+R).", false);
    return;
  }

  const d = selectedDocData;
  const pdf = new jsPDF({ unit:"pt", format:"a4" });

  const pageW = pdf.internal.pageSize.getWidth();
  let y = 48;

  // Logo + encabezado
  const logo = await getLogoDataUrl();
  if (logo){
    // Si tu logo no es PNG, igual funciona, pero mantenemos PNG.
    pdf.addImage(logo, "PNG", 40, 28, 42, 42);
  }

  pdf.setFont("helvetica","bold");
  pdf.setFontSize(16);
  pdf.text("RELEVAMIENTO MUNICIPAL", 92, 50);

  pdf.setFont("helvetica","normal");
  pdf.setFontSize(10);
  pdf.text("Documento generado desde la app (sin Storage).", 92, 66);

  // Línea
  pdf.setDrawColor(220);
  pdf.line(40, 82, pageW - 40, 82);
  y = 110;

  const ts = d.timestamp?.toDate ? d.timestamp.toDate() : null;
  addLine(pdf, "Fecha:", ts ? fmtDate(ts) : "—", 40, y); y += 18;
  addLine(pdf, "Usuario:", d.usuario || "—", 40, y); y += 18;

  pdf.setDrawColor(235);
  pdf.line(40, y, pageW - 40, y); y += 22;

  addLine(pdf, "Distrito:", d.distrito || "—", 40, y); y += 18;
  addLine(pdf, "Zona:", d.zona_sector || "—", 40, y); y += 18;
  addLine(pdf, "Barrio:", d.barrio_zona || "—", 40, y); y += 18;

  const direccion = [d.calle || "", d.altura_referencia || ""].filter(Boolean).join(" ");
  addLine(pdf, "Dirección:", direccion || "—", 40, y); y += 18;
  addLine(pdf, "Entre:", d.entre_calles || "—", 40, y); y += 18;

  pdf.setDrawColor(235);
  pdf.line(40, y, pageW - 40, y); y += 22;

  addLine(pdf, "Tipo:", d.tipo_problema || "—", 40, y); y += 18;
  addLine(pdf, "Prioridad:", d.prioridad || "—", 40, y); y += 18;
  addLine(pdf, "Origen:", d.origen || "—", 40, y); y += 18;
  addLine(pdf, "Estado:", d.estado || "—", 40, y); y += 18;

  pdf.setDrawColor(235);
  pdf.line(40, y, pageW - 40, y); y += 22;

  pdf.setFont("helvetica", "bold");
  pdf.text("Descripción:", 40, y); y += 14;

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(11);
  const desc = d.descripcion || "—";
  const wrapped = pdf.splitTextToSize(desc, pageW - 80);
  pdf.text(wrapped, 40, y);
  y += wrapped.length * 14 + 10;

  pdf.setFontSize(10);
  const maps = (d.latitud != null && d.longitud != null) ? mapsLink(d.latitud, d.longitud) : "—";
  pdf.setFont("helvetica","bold");
  pdf.text("Maps:", 40, y);
  pdf.setFont("helvetica","normal");
  pdf.text(maps, 78, y); y += 18;

  // Foto local (opcional) solo si el usuario la eligió en el formulario ahora
  const file = fotoLocal?.files?.[0];
  if (file){
    try{
      const dataUrl = await new Promise((resolve) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result);
        r.readAsDataURL(file);
      });

      if (y > 640){
        pdf.addPage();
        y = 60;
      }

      pdf.setFont("helvetica","bold");
      pdf.text("Foto (local):", 40, y); y += 10;

      const imgType = (typeof dataUrl === "string" && dataUrl.startsWith("data:image/png")) ? "PNG" : "JPEG";
      pdf.addImage(dataUrl, imgType, 40, y + 6, pageW - 80, 220);
      y += 240;
    }catch{}
  }

  const safeTipo = (d.tipo_problema || "reporte").replace(/[^\w\-]+/g,"_");
  const filename = `relevamiento_${safeTipo}_${Date.now()}.pdf`;
  pdf.save(filename);
});
