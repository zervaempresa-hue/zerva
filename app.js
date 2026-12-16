import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";
import { getFirestore, collection, doc, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, query, orderBy, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";
import { getStorage, ref, uploadBytes, getDownloadURL, listAll, deleteObject } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-storage.js";
import { firebaseConfig } from "./firebase-config.js";

const configReady = Object.values(firebaseConfig).every(v => v && !String(v).startsWith("PEGA_AQUI"));
const $ = id => document.getElementById(id);
const app = configReady ? initializeApp(firebaseConfig) : null;
const auth = app ? getAuth(app) : null;
const db = app ? getFirestore(app) : null;
const storage = app ? getStorage(app) : null;
let currentUser = null;
let editingId = null;
let currentPages = [];
let currentSettings = {};

function toast(message){ const el=$("toast"); el.textContent=message; el.classList.add("show"); setTimeout(()=>el.classList.remove("show"),2800); }
function showView(name){
  document.querySelectorAll(".view").forEach(v=>v.classList.add("hidden"));
  const target=$(name+"View"); if(target) target.classList.remove("hidden");
  $("drawer").classList.remove("open"); $("scrim").classList.remove("show");
  $("drawer").setAttribute("aria-hidden","true");
  if(name==="settings"||name==="manual"||name==="storage"){
    if(!currentUser) { toast("Esta sección es para el creador. Inicia sesión primero."); openLogin(); showView("home"); return; }
    if(name==="settings") loadAdminPages();
    if(name==="storage") loadStorage();
  }
}
function openLogin(){ $("loginModal").classList.remove("hidden"); }
function closeLogin(){ $("loginModal").classList.add("hidden"); }
function setOwnerUI(isOwner){
  $("loginOpen").classList.toggle("hidden",isOwner);
  $("logoutButton").classList.toggle("hidden",!isOwner);
  document.querySelectorAll(".owner-only").forEach(el=>el.classList.toggle("hidden",!isOwner));
}
function requireConfig(){ if(!configReady){toast("Falta conectar Firebase. Sigue el archivo LEEME.");return false;} return true; }

$("menuButton").addEventListener("click",()=>{$("drawer").classList.add("open");$("scrim").classList.add("show");$("drawer").setAttribute("aria-hidden","false");});
$("closeMenu").addEventListener("click",()=>{$("drawer").classList.remove("open");$("scrim").classList.remove("show");});
$("scrim").addEventListener("click",()=>{$("drawer").classList.remove("open");$("scrim").classList.remove("show");});
document.querySelectorAll("[data-view]").forEach(b=>b.addEventListener("click",()=>showView(b.dataset.view)));
$("homeLink").addEventListener("click",e=>{e.preventDefault();showView("home");window.scrollTo({top:0,behavior:"smooth"});});
$("loginOpen").addEventListener("click",openLogin);
$("loginClose").addEventListener("click",closeLogin);
$("loginModal").addEventListener("click",e=>{if(e.target===$("loginModal"))closeLogin();});
$("loginForm").addEventListener("submit",async e=>{
  e.preventDefault(); if(!requireConfig())return;
  $("loginError").textContent="";
  try{await signInWithEmailAndPassword(auth,$("loginEmail").value.trim(),$("loginPassword").value);closeLogin();toast("Sesión iniciada.");}
  catch(err){$("loginError").textContent="No se pudo iniciar sesión. Revisa el correo y la contraseña.";}
});
$("logoutButton").addEventListener("click",async()=>{if(auth)await signOut(auth);toast("Sesión cerrada.");showView("home");});
$("saveSettings").addEventListener("click",saveSettings);
$("publishPage").addEventListener("click",publishPage);
$("cancelEdit").addEventListener("click",resetPageForm);
$("saveManual").addEventListener("click",saveManual);
$("visitorMessage").addEventListener("input",updateWordCount);
$("visitorMessageForm").addEventListener("submit",e=>{
  e.preventDefault(); const words=$("visitorMessage").value.trim().split(/\s+/).filter(Boolean);
  if(!words.length){toast("Escribe un mensaje primero.");return;}
  if(words.length>30){toast("El mensaje debe tener máximo 30 palabras.");return;}
  const email=currentSettings.email||"";
  if(!email){toast("El correo de contacto todavía no está configurado.");return;}
  const subject=encodeURIComponent("Mensaje desde el sitio ZERVA");
  const body=encodeURIComponent($("visitorMessage").value.trim());
  window.location.href=`mailto:${email}?subject=${subject}&body=${body}`;
});
$("year").textContent=new Date().getFullYear();
function updateWordCount(){const n=$("visitorMessage").value.trim().split(/\s+/).filter(Boolean).length;$("wordCount").textContent=`${n} / 30 palabras`;}
function safeText(v){return String(v??"");}

async function uploadImage(file,folder){
  if(!file)return "";
  if(!file.type.startsWith("image/"))throw new Error("Selecciona un archivo de imagen.");
  if(file.size>8*1024*1024)throw new Error("La imagen supera 8 MB. Usa una imagen más ligera.");
  const clean=file.name.replace(/[^a-zA-Z0-9._-]/g,"_");
  const path=`${folder}/${Date.now()}_${clean}`;
  const fileRef=ref(storage,path);
  await uploadBytes(fileRef,file);
  return await getDownloadURL(fileRef);
}
async function loadSettings(){
  if(!db){renderSettings({});return;}
  try{const snap=await getDoc(doc(db,"site","settings"));currentSettings=snap.exists()?snap.data():{};renderSettings(currentSettings);}
  catch(e){console.error(e);renderSettings({});}
}
function renderSettings(s){
  $("welcomeTitle").textContent=s.title||"Calidad que conecta mercados";
  $("welcomeText").textContent=s.welcome||"Conoce nuestra empresa y nuestra actividad comercial.";
  $("heroText").textContent=s.hero||"Comercialización y exportación de aguacate.";
  $("footerEmail").textContent=s.email||"Agrega tu correo desde Configuración";
  $("footerContactTo").textContent=s.contactTo||"Agrega el contacto desde Configuración";
  $("footerContacts").textContent=s.contacts||"Agrega tus datos de contacto desde Configuración";
  if(s.background)$("hero").style.backgroundImage=`url("${s.background}")`;
  $("settingTitle").value=s.title||"";
  $("settingWelcome").value=s.welcome||"";
  $("settingHero").value=s.hero||"";
  $("settingEmail").value=s.email||"";
  $("settingContactTo").value=s.contactTo||"";
  $("settingContacts").value=s.contacts||"";
  $("manualPublicText").textContent=s.manual||"El manual estará disponible aquí cuando el creador agregue su contenido.";
  $("manualEditor").value=s.manual||"";
}
async function saveSettings(){
  if(!currentUser||!db)return toast("Inicia sesión como creador.");
  try{
    let background=currentSettings.background||"";
    if($("backgroundFile").files[0])background=await uploadImage($("backgroundFile").files[0],"backgrounds");
    currentSettings={...currentSettings,title:$("settingTitle").value.trim(),welcome:$("settingWelcome").value.trim(),hero:$("settingHero").value.trim(),email:$("settingEmail").value.trim(),contactTo:$("settingContactTo").value.trim(),contacts:$("settingContacts").value.trim(),background,updatedAt:serverTimestamp()};
    await setDoc(doc(db,"site","settings"),currentSettings,{merge:true});
    renderSettings(currentSettings);$("backgroundFile").value="";toast("Configuración guardada.");
  }catch(e){console.error(e);toast(e.message||"No se pudo guardar.");}
}
async function publishPage(){
  if(!currentUser||!db)return toast("Inicia sesión como creador.");
  const title=$("pageTitle").value.trim(),body=$("pageBody").value.trim();
  if(!title||!body)return toast("Escribe el nombre y el contenido de la página.");
  try{
    let imageUrl=editingId?(currentPages.find(p=>p.id===editingId)?.image||""):"";
    if($("pageImage").files[0])imageUrl=await uploadImage($("pageImage").files[0],"page-images");
    const payload={title,body,image:imageUrl,updatedAt:serverTimestamp()};
    if(editingId)await updateDoc(doc(db,"pages",editingId),payload);
    else await addDoc(collection(db,"pages"),{...payload,createdAt:serverTimestamp()});
    resetPageForm();await loadPages();await loadAdminPages();toast("Página publicada.");
  }catch(e){console.error(e);toast(e.message||"No se pudo publicar.");}
}
function resetPageForm(){editingId=null;$("pageTitle").value="";$("pageBody").value="";$("pageImage").value="";$("publishPage").textContent="Publicar página";$("cancelEdit").classList.add("hidden");}
async function loadPages(){
  if(!db)return;
  try{const snap=await getDocs(query(collection(db,"pages"),orderBy("createdAt","desc")));currentPages=snap.docs.map(d=>({id:d.id,...d.data()}));renderPublicPages();}
  catch(e){console.error(e);$("publicPages").innerHTML="";}
}
function renderPublicPages(){
  const container=$("publicPages");container.innerHTML="";
  currentPages.forEach(p=>{
    const card=document.createElement("article");card.className="public-card";
    if(p.image){const img=document.createElement("img");img.src=p.image;img.alt=p.title||"Imagen";card.appendChild(img);}
    const body=document.createElement("div");body.className="public-card-body";
    const h=document.createElement("h3");h.textContent=p.title||"";
    const para=document.createElement("p");para.textContent=p.body||"";
    body.append(h,para);card.appendChild(body);container.appendChild(card);
  });
}
async function loadAdminPages(){
  if(!currentUser||!db)return;
  const container=$("adminPages");container.innerHTML="";
  currentPages.forEach(p=>{
    const item=document.createElement("div");item.className="admin-item";
    const title=document.createElement("strong");title.textContent=p.title;
    const edit=document.createElement("button");edit.textContent="Editar";edit.onclick=()=>{editingId=p.id;$("pageTitle").value=p.title;$("pageBody").value=p.body;$("publishPage").textContent="Guardar cambios";$("cancelEdit").classList.remove("hidden");window.scrollTo({top:document.body.scrollHeight,behavior:"smooth"});};
    const del=document.createElement("button");del.textContent="Eliminar";del.onclick=async()=>{if(confirm(`¿Eliminar la página “${p.title}”?`)){await deleteDoc(doc(db,"pages",p.id));await loadPages();await loadAdminPages();toast("Página eliminada.");}};
    item.append(title,edit,del);container.appendChild(item);
  });
}
async function saveManual(){
  if(!currentUser||!db)return;
  try{currentSettings.manual=$("manualEditor").value;await setDoc(doc(db,"site","settings"),{manual:currentSettings.manual},{merge:true});$("manualPublicText").textContent=currentSettings.manual||"El manual estará disponible aquí cuando el creador agregue su contenido.";toast("Manual guardado.");}
  catch(e){toast("No se pudo guardar el manual.");}
}
async function loadStorage(){
  if(!currentUser||!storage)return;
  $("storageMessage").textContent="Archivos de imágenes guardados en tu almacenamiento.";
  const gallery=$("mediaGallery");gallery.innerHTML="";
  try{
    for(const folder of ["backgrounds","page-images"]){
      const result=await listAll(ref(storage,folder));
      for(const item of result.items){
        const url=await getDownloadURL(item);const wrap=document.createElement("div");
        const img=document.createElement("img");img.src=url;img.alt=item.name;
        const btn=document.createElement("button");btn.className="secondary-button";btn.textContent="Eliminar archivo";
        btn.onclick=async()=>{if(confirm("¿Eliminar esta imagen?")){await deleteObject(item);wrap.remove();toast("Archivo eliminado.");}};
        wrap.append(img,btn);gallery.appendChild(wrap);
      }
    }
    if(!gallery.children.length)$("storageMessage").textContent="Todavía no hay imágenes guardadas.";
  }catch(e){console.error(e);$("storageMessage").textContent="No se pudo consultar el almacenamiento. Revisa la configuración de Firebase.";}
}

if(!configReady){$("storageMessage").textContent="Conecta Firebase para activar el almacenamiento.";}
if(auth){
  onAuthStateChanged(auth,async user=>{
    currentUser=user;
    setOwnerUI(!!user);
    if(user){await loadSettings();await loadPages();await loadAdminPages();}
    else{await loadSettings();await loadPages();}
  });
}else{
  setOwnerUI(false);
  $("loginOpen").addEventListener("click",()=>toast("Primero conecta Firebase siguiendo LEEME."));
  renderSettings({});
}
