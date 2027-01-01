import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, onAuthStateChanged, updateProfile, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore, doc, setDoc, getDoc, collection, addDoc, getDocs, query, where, serverTimestamp, runTransaction, updateDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// CNE V5 — Firebase + Cloudinary
const firebaseConfig = {
  apiKey: "AIzaSyCL4kU03lT94msaFOwl31fpxDqk9ADrE",
  authDomain: "ceremonies-nuptiales-elisha.firebaseapp.com",
  projectId: "ceremonies-nuptiales-elisha",
  storageBucket: "ceremonies-nuptiales-elisha.firebasestorage.app",
  messagingSenderId: "239431871919",
  appId: "1:239431871919:web:40b118b8535cdf15e0135a",
  measurementId: "G-K5J051ENM4"
};
const CLOUDINARY_CLOUD_NAME = "y1muxa6v";
const CLOUDINARY_UPLOAD_PRESET = "cne_unsigned";
const CLOUDINARY_UPLOAD_URL = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`;

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const $ = id => document.getElementById(id);
let currentUser = null;
let currentEvent = null;
let currentEventId = null;
let theme = "emerald";
let isSignup = true;
let selectedFiles = [];
let uploadedPhotos = [];

const toast = msg => {
  const el = $("toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 3000);
};
const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safeImage = value => {
  try { const u = new URL(value); return u.protocol === "https:" && u.hostname.endsWith("cloudinary.com") ? u.href : ""; }
  catch { return ""; }
};
function humanError(e) {
  const code = e?.code || "";
  return ({
    "auth/email-already-in-use":"Cette adresse e-mail possède déjà un compte.",
    "auth/invalid-email":"Adresse e-mail invalide.",
    "auth/weak-password":"Choisissez un mot de passe d'au moins 8 caractères.",
    "auth/invalid-credential":"Adresse e-mail ou mot de passe incorrect.",
    "auth/too-many-requests":"Trop de tentatives. Réessayez plus tard.",
    "permission-denied":"Accès refusé par les règles Firestore. Vérifiez les règles V5.",
    "storage/unauthorized":"Le stockage des photos a refusé l'envoi. Vérifiez le preset Cloudinary."
  })[code] || e?.message || "Une erreur est survenue.";
}

const authDialog = $("authDialog");
function openAuth(signup) {
  isSignup = signup;
  $("authTitle").textContent = signup ? "Créer mon compte" : "Connexion";
  $("authSubmit").textContent = signup ? "Créer mon compte" : "Se connecter";
  $("switchAuth").textContent = signup ? "Déjà inscrit ? Se connecter" : "Nouveau ici ? Créer un compte";
  $("authForm").elements.name.closest("label").classList.toggle("hidden", !signup);
  $("authForm").elements.password.autocomplete = signup ? "new-password" : "current-password";
  $("authStatus").textContent = "";
  authDialog.showModal();
}
["loginOpen","loginOpen2"].forEach(id => { if ($(id)) $(id).onclick = () => openAuth(false); });
["signupOpen","signupOpen2","heroSignup"].forEach(id => { if ($(id)) $(id).onclick = () => openAuth(true); });
$("switchAuth").onclick = () => openAuth(!isSignup);
$("authForm").onsubmit = async e => {
  e.preventDefault();
  const f = e.currentTarget;
  const name = f.elements.name.value.trim();
  const email = f.elements.email.value.trim();
  const password = f.elements.password.value;
  $("authSubmit").disabled = true;
  $("authStatus").textContent = "Connexion en cours…";
  try {
    if (isSignup) {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      if (name) await updateProfile(cred.user, { displayName: name });
      await setDoc(doc(db, "users", cred.user.uid), { uid:cred.user.uid, name, email, role:"owner", createdAt:serverTimestamp() });
    } else await signInWithEmailAndPassword(auth, email, password);
    authDialog.close(); f.reset(); toast("Connexion réussie.");
  } catch (err) { $("authStatus").textContent = humanError(err); }
  finally { $("authSubmit").disabled = false; }
};
$("logoutBtn").onclick = () => signOut(auth);

onAuthStateChanged(auth, async user => {
  currentUser = user;
  $("signedOut").classList.toggle("hidden", !!user);
  $("signedIn").classList.toggle("hidden", !user);
  if (user) {
    $("welcomeName").textContent = `Bonjour ${user.displayName || ""}`;
    $("accountEmail").textContent = user.email || "";
    await loadDashboard();
  }
});

async function loadDashboard() {
  if (!currentUser) return;
  try {
    const snap = await getDocs(query(collection(db,"events"),where("ownerId","==",currentUser.uid)));
    $("eventCount").textContent = snap.size;
    if (!snap.empty) {
      const ev = snap.docs.sort((a,b)=>(b.data().createdAt?.seconds||0)-(a.data().createdAt?.seconds||0))[0];
      currentEvent = ev.data(); currentEventId = ev.id; theme = currentEvent.theme || "emerald";
      fillEvent(currentEvent); await loadGuests();
    } else {
      currentEvent = null; currentEventId = null;
      $("guestRows").innerHTML = '<tr><td colspan="5">Créez votre première cérémonie.</td></tr>';
      $("guestCount").textContent = "0"; $("checkedCount").textContent = "0";
    }
  } catch (e) { toast(humanError(e)); }
}
function fillEvent(e) {
  const f = $("eventForm");
  ["couple","type","date","time","venue","message"].forEach(k => { if (f.elements[k]) f.elements[k].value = e[k] || ""; });
  if (e.theme) { theme = e.theme; $("designColor").value = theme; }
  if (e.coverText) $("coverText").value = e.coverText;
  uploadedPhotos = Array.isArray(e.galleryImages) ? e.galleryImages : [];
  renderPhotoPreview(); refreshPreview();
}
$("eventForm").onsubmit = async e => {
  e.preventDefault(); if (!currentUser) return;
  const f = e.currentTarget;
  const payload = { ...Object.fromEntries(new FormData(f)), ownerId:currentUser.uid, updatedAt:serverTimestamp() };
  try {
    if (currentEventId) await updateDoc(doc(db,"events",currentEventId),payload);
    else { const ref = await addDoc(collection(db,"events"),{...payload,createdAt:serverTimestamp(),published:false}); currentEventId = ref.id; }
    currentEvent = {...currentEvent,...payload}; $("eventCount").textContent = "1";
    refreshPreview(); toast("Cérémonie enregistrée.");
  } catch (err) { toast(humanError(err)); }
};
function refreshPreview() {
  const f = $("eventForm");
  $("previewCouple").textContent = f.elements.couple.value || "Vos prénoms ici";
  $("previewType").textContent = f.elements.type.value || "Votre célébration";
  $("previewDate").textContent = `${f.elements.date.value || "Date à définir"} · ${f.elements.time.value || "Heure à définir"}`;
  $("previewVenue").textContent = f.elements.venue.value || "Lieu à préciser";
  $("previewMessage").textContent = f.elements.message.value;
  $("previewCover").textContent = $("coverText").value || "Vous êtes cordialement invités";
  $("invitationPreview").className = `invitation-card theme-${theme}`;
  let img = $("previewMainPhoto");
  if (!img) { img = document.createElement("img"); img.id = "previewMainPhoto"; img.className = "cne-cover-photo"; $("invitationPreview").insertBefore(img,$("previewCouple")); }
  const first = selectedFiles[0] ? URL.createObjectURL(selectedFiles[0]) : (uploadedPhotos[0]?.url || "");
  if (first) { img.src = first; img.classList.remove("hidden"); } else img.classList.add("hidden");
}
$("refreshPreview").onclick = refreshPreview;
document.querySelectorAll(".template").forEach(b => b.onclick = () => {
  document.querySelectorAll(".template").forEach(x=>x.classList.remove("selected")); b.classList.add("selected"); theme=b.dataset.theme; $("designColor").value=theme; refreshPreview();
});
document.querySelectorAll(".tab").forEach(b => b.onclick = () => {
  document.querySelectorAll(".tab").forEach(x=>x.classList.remove("active"));
  document.querySelectorAll(".tab-pane").forEach(x=>x.classList.add("hidden"));
  b.classList.add("active"); $(b.dataset.tab).classList.remove("hidden");
});
$("designColor").onchange = e => { theme=e.target.value; refreshPreview(); };
$("coverText").oninput = refreshPreview;
$("applyAssist").onclick = () => {
  const m=$("mood").value; theme=m.includes("Romance")?"burgundy":m.includes("royal")?"navy":"emerald";
  $("designColor").value=theme; document.querySelectorAll(".template").forEach(x=>x.classList.toggle("selected",x.dataset.theme===theme)); refreshPreview(); toast("Composition appliquée. Vous pouvez la modifier.");
};

$("photoFiles").onchange = e => {
  selectedFiles = [...e.target.files].filter(f=>f.type.startsWith("image/")).slice(0,12);
  for (const f of selectedFiles) if (f.size > 8*1024*1024) { toast("Chaque photo doit faire 8 Mo maximum."); selectedFiles=selectedFiles.filter(x=>x!==f); }
  renderPhotoPreview(); refreshPreview();
  if (selectedFiles.length) toast(`${selectedFiles.length} photo(s) prête(s) à être téléversée(s) lors de la publication.`);
};
function renderPhotoPreview() {
  const urls = [...uploadedPhotos.map(x=>x.url), ...selectedFiles.map(x=>URL.createObjectURL(x))];
  $("photoPreview").innerHTML = urls.map(src=>`<img src="${esc(src)}" alt="Photo de cérémonie">`).join("");
}
async function uploadToCloudinary(file) {
  const form = new FormData(); form.append("file",file); form.append("upload_preset",CLOUDINARY_UPLOAD_PRESET); form.append("folder","cne-ceremonies");
  const response = await fetch(CLOUDINARY_UPLOAD_URL,{method:"POST",body:form});
  const data = await response.json();
  if (!response.ok || !data.secure_url) throw new Error(data.error?.message || "Échec du téléversement Cloudinary.");
  return {url:data.secure_url,publicId:data.public_id,width:data.width,height:data.height,format:data.format};
}
async function uploadSelectedPhotos() {
  if (!selectedFiles.length) return uploadedPhotos;
  const results = [...uploadedPhotos];
  for (let i=0;i<selectedFiles.length;i++) {
    $("publishStatus").textContent = `Téléversement des photos : ${i+1}/${selectedFiles.length}…`;
    results.push(await uploadToCloudinary(selectedFiles[i]));
  }
  uploadedPhotos = results; selectedFiles=[]; $("photoFiles").value=""; renderPhotoPreview();
  return results;
}

$("publishBtn").onclick = async () => {
  if (!currentUser || !currentEventId) { $("publishStatus").textContent="Connectez-vous et enregistrez d'abord votre cérémonie."; return; }
  const button=$("publishBtn"); button.disabled=true;
  try {
    const photos = await uploadSelectedPhotos();
    const f=$("eventForm");
    const publicData = {
      eventId:currentEventId, ownerId:currentUser.uid,
      couple:f.elements.couple.value, type:f.elements.type.value,
      date:f.elements.date.value, time:f.elements.time.value,
      venue:f.elements.venue.value, message:f.elements.message.value,
      theme, coverText:$("coverText").value||"", coverImageUrl:photos[0]?.url||"",
      galleryImages:photos.map(p=>({url:p.url,publicId:p.publicId})),
      published:true, updatedAt:serverTimestamp()
    };
    await setDoc(doc(db,"publicEvents",currentEventId),publicData);
    await updateDoc(doc(db,"events",currentEventId),{published:true,theme,coverText:publicData.coverText,coverImageUrl:publicData.coverImageUrl,galleryImages:publicData.galleryImages,publishedAt:serverTimestamp()});
    currentEvent={...currentEvent,...publicData};
    $("publishStatus").textContent="Cérémonie publiée. Vous pouvez maintenant créer les invitations individuelles.";
    toast("Invitation publiée avec ses photos.");
  } catch(e) { $("publishStatus").textContent=humanError(e); }
  finally { button.disabled=false; }
};

$("guestForm").onsubmit = async e => {
  e.preventDefault(); if (!currentUser||!currentEventId) { toast("Enregistrez d'abord votre cérémonie."); return; }
  const f=e.currentTarget; const name=f.elements.name.value.trim(); const phone=f.elements.phone.value.trim();
  const companions=Math.max(0,Math.min(10,Number(f.elements.companions.value)||0));
  const reference="CNE-"+crypto.randomUUID().replace(/-/g,"").slice(0,8).toUpperCase();
  try {
    const ref=doc(collection(db,"invitations"));
    const privateData={ownerId:currentUser.uid,eventId:currentEventId,name,phone,companions,reference,status:"pending",createdAt:serverTimestamp()};
    await setDoc(ref,privateData);
    // Public document contains no phone number or owner account identifier.
    await setDoc(doc(db,"publicInvitations",ref.id),{eventId:currentEventId,name,companions,reference,published:true});
    f.reset(); await loadGuests();
    const link=makeGuestLink(currentEventId,ref.id);
    toast("Invitation individuelle créée.");
    const wa=phone ? `https://wa.me/${phone.replace(/\D/g,"")}?text=${encodeURIComponent(`Bonjour ${name}, voici votre invitation à ${currentEvent?.couple||"notre cérémonie"} : ${link}`)}` : "";
    if (wa) { if (confirm("Ouvrir WhatsApp pour envoyer l'invitation à cet invité ?")) window.open(wa,"_blank","noopener"); }
    else if (navigator.share) { try { await navigator.share({title:"Invitation CNE",text:`Invitation de ${currentEvent?.couple||"la cérémonie"}`,url:link}); } catch {} }
  } catch(err) { toast(humanError(err)); }
};
function makeGuestLink(eventId,guestId) { return `${location.origin}${location.pathname}?event=${encodeURIComponent(eventId)}&guest=${encodeURIComponent(guestId)}`; }
async function copyText(value) { try { await navigator.clipboard.writeText(value); toast("Lien individuel copié."); } catch { prompt("Copiez ce lien :",value); } }
async function loadGuests() {
  if (!currentEventId||!currentUser) return;
  const snap=await getDocs(query(collection(db,"invitations"),where("eventId","==",currentEventId),where("ownerId","==",currentUser.uid)));
  $("guestCount").textContent=snap.size;
  $("checkedCount").textContent=snap.docs.filter(d=>d.data().status==="checked_in").length;
  $("guestRows").innerHTML=snap.docs.map(d=>{
    const x=d.data(); const status=x.status==="checked_in"?"Entrée validée":x.status==="denied"?"Accès refusé":"En attente";
    return `<tr><td>${esc(x.name)}</td><td>${esc(x.reference)}</td><td>${1+(x.companions||0)}</td><td>${status}</td><td><button class="link-button" data-copy="${d.id}">Copier le lien</button><button class="link-button" data-qr="${d.id}">Afficher QR</button><button class="link-button" data-check="${d.id}" ${x.status!=="pending"?"disabled":""}>Valider entrée</button><button class="link-button" data-deny="${d.id}" ${x.status!=="pending"?"disabled":""}>Refuser accès</button></td></tr>`;
  }).join("")||'<tr><td colspan="5">Aucun invité pour le moment.</td></tr>';
  document.querySelectorAll("[data-copy]").forEach(b=>b.onclick=()=>copyText(makeGuestLink(currentEventId,b.dataset.copy)));
  document.querySelectorAll("[data-qr]").forEach(b=>b.onclick=()=>{
    const link=makeGuestLink(currentEventId,b.dataset.qr); const box=document.createElement("div"); box.className="qr-modal";
    box.innerHTML='<div class="qr-modal-card"><button class="qr-close">Fermer</button><h3>QR Code individuel</h3><div class="qr-image"></div><p>Présentez ce code à la réception.</p></div>';
    $("toast").after(box); if(window.QRCode) new QRCode(box.querySelector(".qr-image"),{text:link,width:190,height:190});
    box.querySelector(".qr-close").onclick=()=>box.remove();
  });
  document.querySelectorAll("[data-check]").forEach(b=>b.onclick=()=>checkIn(b.dataset.check));
  document.querySelectorAll("[data-deny]").forEach(b=>b.onclick=()=>denyEntry(b.dataset.deny));
}
async function updateGuestStatus(id,status) {
  await runTransaction(db,async tx=>{
    const ref=doc(db,"invitations",id); const snap=await tx.get(ref);
    if(!snap.exists()) throw Error("Invitation introuvable.");
    const data=snap.data();
    if(data.ownerId!==currentUser.uid) throw Error("Cette invitation ne vous appartient pas.");
    if(data.status!=="pending") throw Error("Cette invitation a déjà été traitée.");
    tx.update(ref,status==="checked_in"?{status,checkedInAt:serverTimestamp()}:{status,deniedAt:serverTimestamp()});
  });
}
async function checkIn(id) { try { await updateGuestStatus(id,"checked_in"); toast("Entrée validée."); await loadGuests(); } catch(e) { toast(e.message||humanError(e)); } }
async function denyEntry(id) { if(!confirm("Confirmer le refus d'accès pour cette invitation ?")) return; try { await updateGuestStatus(id,"denied"); toast("Accès refusé et enregistré."); await loadGuests(); } catch(e) { toast(e.message||humanError(e)); } }

async function loadPublicInvite() {
  const params=new URLSearchParams(location.search); const eventId=params.get("event"); const guestId=params.get("guest");
  if(!eventId) return;
  document.body.classList.add("cne-public-mode");
  $("public-invite").classList.remove("hidden");
  $("public-invite").scrollIntoView({behavior:"instant",block:"start"});
  try {
    const eventSnap=await getDoc(doc(db,"publicEvents",eventId));
    if(!eventSnap.exists()||!eventSnap.data().published) throw Error("Cette invitation n'est pas disponible.");
    const d=eventSnap.data(); let guest=null;
    if(guestId) {
      const guestSnap=await getDoc(doc(db,"publicInvitations",guestId));
      if(!guestSnap.exists()||!guestSnap.data().published||guestSnap.data().eventId!==eventId) throw Error("Invitation individuelle introuvable ou invalide.");
      guest=guestSnap.data();
    }
    const cover=safeImage(d.coverImageUrl);
    const gallery=Array.isArray(d.galleryImages)?d.galleryImages.map(x=>safeImage(x.url)).filter(Boolean):[];
    $("publicCard").innerHTML=`<div class="inv-top">✧ CÉRÉMONIE ✧</div><p>${esc(d.coverText||"Vous êtes cordialement invités")}</p>${cover?`<img class="cne-public-cover" src="${esc(cover)}" alt="Photo des mariés">`:""}<h2>${esc(d.couple)}</h2><div class="preview-rule">✦ ✧ ✦</div><p>${esc(d.type)}</p><p>${esc(d.date)} · ${esc(d.time)}</p><p>${esc(d.venue)}</p><p>${esc(d.message||"Nous serions honorés de votre présence.")}</p>${gallery.length>1?`<div class="cne-public-gallery">${gallery.slice(1,8).map(src=>`<img src="${esc(src)}" alt="Photo de cérémonie">`).join("")}</div>`:""}${guest?`<div class="guest-personal"><strong>Invitation personnelle de</strong><h3>${esc(guest.name)}</h3><p>Places autorisées : ${1+(Number(guest.companions)||0)}</p><p>Référence : ${esc(guest.reference)}</p></div>`:""}<div id="guestQr" class="qr-placeholder"></div><small>Invitation numérique CNE</small>`;
    $("publicCard").className=`invitation-card theme-${d.theme||"emerald"}`;
    if(guestId&&window.QRCode) new QRCode($("guestQr"),{text:location.href,width:110,height:110});
    if(guest) { $("rsvpForm").elements.guestName.value=guest.name; $("rsvpForm").elements.guestName.readOnly=true; }
    $("rsvpForm").onsubmit=async e=>{
      e.preventDefault(); const f=e.currentTarget;
      try {
        await addDoc(collection(db,"rsvps"),{invitationId:guestId||"",eventId,guestName:f.elements.guestName.value.trim(),attendance:f.elements.attendance.value,createdAt:serverTimestamp()});
        $("rsvpStatus").textContent="Merci, votre réponse a été enregistrée."; f.querySelector("button[type=submit],button").disabled=true;
      } catch(err) { $("rsvpStatus").textContent=humanError(err); }
    };
  } catch(e) { $("publicCard").textContent=e.message||humanError(e); }
}
loadPublicInvite();
