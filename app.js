
import {initializeApp} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {getAuth,createUserWithEmailAndPassword,signInWithEmailAndPassword,onAuthStateChanged,updateProfile,signOut} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {getFirestore,doc,setDoc,getDoc,collection,addDoc,getDocs,query,where,serverTimestamp,runTransaction,updateDoc,orderBy} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// Configuration officielle communiquée depuis Firebase Console le 01/01/2027.
const firebaseConfig={apiKey:"AIzaSyCL4kU_O03lT94msaFOwl31fpxDqk9ADrE",authDomain:"ceremonies-nuptiales-elisha.firebaseapp.com",projectId:"ceremonies-nuptiales-elisha",storageBucket:"ceremonies-nuptiales-elisha.firebasestorage.app",messagingSenderId:"239431871919",appId:"1:239431871919:web:40b118b8535cdf15e0135a",measurementId:"G-K5J051ENM4"};
const ADMIN_UID="EHKVJWMu8xWHS272Kgcor5oHMFu1"; // UID personnel confirmé du seul administrateur général.
const CLOUDINARY_CLOUD_NAME="y1muxa6v", CLOUDINARY_UPLOAD_PRESET="cne_unsigned";
const app=initializeApp(firebaseConfig),auth=getAuth(app),db=getFirestore(app);
const $=id=>document.getElementById(id);
let user=null,role="guest",events=[],eventId="",eventData=null,guests=[],scanner=null,photos=[],agentAssignments=[];
let signup=false;
let currentView="public";
let workspaceLoadingUid="";

function showView(view){
 currentView=view;
 const admin=view==="admin";
 $("publicHeader").classList.toggle("hidden",admin);
 $("publicView").classList.toggle("hidden",admin);
 $("publicFooter").classList.toggle("hidden",admin);
 $("adminView").classList.toggle("hidden",!admin);
 ["homePage","connectionPage","aboutPage"].forEach(id=>$(id).classList.add("hidden"));
 if(!admin){
  const page=view==="about"?"aboutPage":view==="connection"?"connectionPage":"homePage";
  $(page).classList.remove("hidden");
  ["navHome","navConnection","navAbout"].forEach(id=>$(id).classList.remove("active"));
  const active=view==="about"?"navAbout":view==="connection"?"navConnection":"navHome";
  $(active).classList.add("active");
 }
 if(admin){
  $("signedOut").classList.toggle("hidden",!!user);
  $("signedIn").classList.toggle("hidden",!user);
  $("adminLogout").classList.toggle("hidden",!user);
 }
 history.replaceState(null,"",admin?"#administration":view==="about"?"#apropos":view==="connection"?"#connexion":"#accueil");
}

const say=m=>{
 if($("toast")){
  $("toast").textContent=m;
  $("toast").classList.add("show");
  setTimeout(()=>$("toast").classList.remove("show"),3200);
 }
};

const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

const safePhoto=u=>{
 try{
  const x=new URL(u);
  return x.protocol==="https:" && (x.hostname==="res.cloudinary.com" || x.hostname.endsWith(".cloudinary.com")) ? x.href : "";
 }catch{return ""}
};

const err=e=>({
 "auth/api-key-not-valid":"Clé API Firebase invalide. Vérifiez la configuration Firebase.",
 "auth/invalid-credential":"E-mail ou mot de passe incorrect.",
 "auth/email-already-in-use":"Cette adresse possède déjà un compte.",
 "permission-denied":"Permission refusée par les règles Firestore.",
 "auth/too-many-requests":"Trop de tentatives. Réessayez plus tard."
}[e?.code]||e?.message||"Erreur inconnue.");

async function loadWorkspace(u){
 if(!u||currentView!=="admin")return;
 if(workspaceLoadingUid===u.uid)return;
 workspaceLoadingUid=u.uid;
 $("signedOut").classList.add("hidden");
 $("signedIn").classList.remove("hidden");
 $("adminLogout").classList.remove("hidden");
 $("welcomeName").textContent=`Bonjour ${u.displayName||""}`;
 $("accountEmail").textContent=u.email||"";
 try{
  const us=await getDoc(doc(db,"users",u.uid));
  role=us.exists()?us.data().role:"owner";
  if(u.uid===ADMIN_UID)role="platformAdmin";
  await loadEvents();
  if(role==="platformAdmin"){
   $("adminPanel").classList.remove("hidden");
   await loadAdminDashboard();
  }else{
   $("adminPanel").classList.add("hidden");
  }
 }catch(e){
  say(err(e));
  $("signedIn").classList.add("hidden");
  $("signedOut").classList.remove("hidden");
 }finally{
  workspaceLoadingUid="";
 }
}

function openAuth(s){
 showView("admin");
 if(user&&!s){
  loadWorkspace(user);
  return;
 }
 signup=s;
 $("authTitle").textContent=s?"Créer mon compte":"Connexion";
 $("authSubmit").textContent=s?"Créer mon compte":"Se connecter";
 $("nameLabel").classList.toggle("hidden",!s);
 $("authStatus").textContent="";
 $("authDialog").showModal();
}

["loginOpen","loginOpen2"].forEach(id=>{
 if($(id))$(id).onclick=()=>openAuth(false);
});
$("adminLogin").onclick=()=>openAuth(false);
$("organizerLogin").onclick=()=>openAuth(false);

function openInvitationAccess(kind){
 $("accessTitle").textContent=kind==="couple"?"Espace couple / client":"Espace invité";
 $("accessDescription").textContent=kind==="couple"?"Collez le lien personnel de votre invitation communiqué par votre organisateur pour retrouver les informations de votre cérémonie.":"Collez le lien reçu ou le lien ouvert depuis votre QR Code pour consulter votre invitation.";
 $("accessStatus").textContent="";
 $("accessDialog").showModal();
}

$("coupleAccess").onclick=()=>openInvitationAccess("couple");
$("closeAccess").onclick=()=>$("accessDialog").close();

$("accessForm").onsubmit=e=>{
 e.preventDefault();
 try{
  const target=new URL(e.currentTarget.elements.inviteUrl.value.trim());
  const event=target.searchParams.get("event"),guest=target.searchParams.get("guest");
  if(!event||!guest)throw Error("Ce lien ne contient pas les informations d’une invitation individuelle.");
  if(target.origin!==location.origin)throw Error("Utilisez le lien officiel de votre invitation ELYOUNG NUPTIA.");
  location.href=target.href;
 }catch(x){
  $("accessStatus").textContent=x.message||"Lien invalide.";
 }
};

["signupOpen","signupOpen2","heroSignup"].forEach(id=>{
 if($(id))$(id).onclick=()=>openAuth(true);
});
$("closeDialog").onclick=()=>$("authDialog").close();
$("switchAuth").onclick=()=>openAuth(!signup);
$("closeQr").onclick=()=>$("qrDialog").close();

$("authForm").onsubmit=async e=>{
 e.preventDefault();
 const f=e.currentTarget;
 $("authSubmit").disabled=true;
 try{
  if(signup){
   const c=await createUserWithEmailAndPassword(auth,f.elements.email.value.trim(),f.elements.password.value);
   if(f.elements.name.value.trim())await updateProfile(c.user,{displayName:f.elements.name.value.trim()});
   await setDoc(doc(db,"users",c.user.uid),{
    uid:c.user.uid,
    name:f.elements.name.value.trim(),
    email:c.user.email,
    role:"owner",
    createdAt:serverTimestamp()
   });
  }else{
   await signInWithEmailAndPassword(auth,f.elements.email.value.trim(),f.elements.password.value);
  }
  $("authDialog").close();
  f.reset();
  showView("admin");
  if(auth.currentUser)await loadWorkspace(auth.currentUser);
 }catch(x){
  $("authStatus").textContent=err(x);
 }finally{
  $("authSubmit").disabled=false;
 }
};

$("logoutBtn").onclick=()=>signOut(auth);
$("adminLogout").onclick=()=>signOut(auth);
$("backPublic").onclick=()=>showView("public");
$("adminBrand").onclick=e=>{e.preventDefault();showView("admin")};
$("brandHome").onclick=e=>{e.preventDefault();showView("public")};
$("navHome").onclick=e=>{e.preventDefault();showView("home")};
$("navConnection").onclick=e=>{e.preventDefault();showView("connection")};
$("navAbout").onclick=e=>{e.preventDefault();showView("about")};
$("discoverSpaces").onclick=()=>showView("connection");

// L'authentification seule ne déclenche plus les lectures privées.
// Les données sont chargées uniquement lorsque l'espace de gestion est ouvert.
onAuthStateChanged(auth,u=>{
 user=u;
 if(!u){
  role="guest";
  events=[];
  eventId="";
  agentAssignments=[];
  workspaceLoadingUid="";
  $("signedOut").classList.remove("hidden");
  $("signedIn").classList.add("hidden");
  $("adminLogout").classList.add("hidden");
  $("adminPanel").classList.add("hidden");
  return;
 }
 if(currentView==="admin"){
  loadWorkspace(u);
 }else{
  $("signedIn").classList.add("hidden");
  $("signedOut").classList.add("hidden");
  $("adminLogout").classList.add("hidden");
 }
});

if(location.hash==="#administration"){
 showView("admin");
 if(!user)openAuth(false);
}else if(location.hash==="#apropos"){
 showView("about");
}else if(location.hash==="#connexion"){
 showView("connection");
}else{
 showView("home");
}

async function loadEvents(){
 if(role==="platformAdmin"){
  const s=await getDocs(collection(db,"events"));
  events=s.docs.map(d=>({id:d.id,...d.data()}));
 }else{
  const own=await getDocs(query(collection(db,"events"),where("ownerId","==",user.uid)));
  const owned=own.docs.map(d=>({id:d.id,...d.data()}));
  const as=await getDocs(query(collection(db,"eventAgents"),where("agentUid","==",user.uid),where("active","==",true)));
  agentAssignments=as.docs.map(d=>({id:d.id,...d.data()}));
  const assigned=[];
  for(const a of agentAssignments){
   const ev=await getDoc(doc(db,"events",a.eventId));
   if(ev.exists())assigned.push({id:ev.id,...ev.data(),_agent:true});
  }
  const byId=new Map([...owned,...assigned].map(x=>[x.id,x]));
  events=[...byId.values()];
  if(!owned.length&&assigned.length)role="agent";
 }
 $("eventCount").textContent=events.length;
 $("eventSelect").innerHTML='<option value="">'+(role==="agent"?'Choisir une cérémonie affectée':'Nouvelle cérémonie')+'</option>'+events.map(x=>`<option value="${x.id}">${esc(x.couple||"Cérémonie")} — ${esc(x.date||"")}${x._agent?' (Agent)':''}</option>`).join("");
 const agentOnly=role==="agent";
 const readOnlyAdmin=role==="platformAdmin";
 ["ceremonies","guests","agents","scanner","reports"].forEach(id=>{
  const el=$(id);
  if(el)el.classList.toggle("hidden",readOnlyAdmin);
 });
 ["eventForm","publishBtn","guestForm","agentForm"].forEach(id=>{
  const el=$(id);
  if(el)el.closest(".panel")?.classList.toggle("hidden",agentOnly||readOnlyAdmin);
 });
 if(eventId&&events.some(x=>x.id===eventId)){
  await selectEvent(eventId);
 }else if(events.length){
  await selectEvent(events[0].id);
 }else{
  eventId="";
  eventData=null;
  guests=[];
  renderGuests();
 }
}

$("eventSelect").onchange=async e=>{
 if(e.target.value)await selectEvent(e.target.value);
 else{
  eventId="";
  eventData=null;
  $("eventForm").reset();
  renderGuests();
 }
};

async function selectEvent(id){
 const x=events.find(e=>e.id===id);
 if(!x)return;
 eventId=id;
 eventData=x;
 $("eventSelect").value=id;
 const f=$("eventForm");
 ["couple","type","date","time","venue","message"].forEach(k=>f.elements[k].value=x[k]||"");
 $("designColor").value=x.theme||"emerald";
 $("coverText").value=x.coverText||"Vous êtes cordialement invités";
 photos=x.galleryImages||[];
 renderPhotos();
 renderPreview();
 if(!x._agent && role!=="agent")await loadGuests();
 else{
  guests=[];
  renderGuests();
 }
 if(role==="platformAdmin"){
  $("agentRows").textContent="Consultation globale : la gestion des agents reste réservée à chaque organisateur.";
 }else if(role!=="agent"){
  await loadAgents();
 }else{
  $("agentRows").textContent="Mode agent : accès limité au contrôle des invitations.";
 }
}

$("eventForm").onsubmit=async e=>{
 e.preventDefault();
 if(!user)return;
 const f=e.currentTarget;
 const p={
  ...Object.fromEntries(new FormData(f)),
  ownerId:user.uid,
  theme:$("designColor").value,
  coverText:$("coverText").value,
  galleryImages:photos,
  updatedAt:serverTimestamp()
 };
 try{
  if(eventId){
   await updateDoc(doc(db,"events",eventId),p);
  }else{
   const r=await addDoc(collection(db,"events"),{...p,createdAt:serverTimestamp(),published:false});
   eventId=r.id;
  }
  await loadEvents();
  await selectEvent(eventId);
  say("Cérémonie enregistrée.");
 }catch(x){
  say(err(x));
 }
};

function renderPreview(){
 const f=$("eventForm");
 $("invitationPreview").className=`invite theme-${$("designColor").value}`;
 $("invitationPreview").innerHTML=`<p>${esc($("coverText").value)}</p><h2>${esc(f.elements.couple.value||"Vos prénoms")}</h2><p>${esc(f.elements.type.value)} · ${esc(f.elements.date.value)} · ${esc(f.elements.time.value)}</p><p>${esc(f.elements.venue.value)}</p><p>${esc(f.elements.message.value)}</p>${photos.map(p=>{const u=safePhoto(p.url);return u?`<img src="${esc(u)}" alt="Photo de cérémonie" loading="lazy" style="${photoStyle(p)}">`:""}).join("")}`;
}

$("designColor").onchange=renderPreview;
$("coverText").oninput=renderPreview;
$("eventForm").addEventListener("input",renderPreview);

$("photoFiles").onchange=async e=>{
 const fs=[...e.target.files].filter(f=>f.type.startsWith("image/")&&f.size<=8*1024*1024).slice(0,12);
 if(fs.length!==e.target.files.length)say("Photos limitées à 12 fichiers de 8 Mo maximum.");
 for(const file of fs){
  const fd=new FormData();
  fd.append("file",file);
  fd.append("upload_preset",CLOUDINARY_UPLOAD_PRESET);
  fd.append("folder","cne-ceremonies");
  try{
   const r=await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`,{method:"POST",body:fd});
   const d=await r.json();
   if(!r.ok)throw Error(d.error?.message);
   photos.push({url:d.secure_url,publicId:d.public_id,displayMode:"contain",orientation:"portrait",position:"center"});
  }catch(x){
   say("Envoi photo : "+x.message);
  }
 }
 renderPhotos();
 renderPreview();
};

function photoStyle(p,publicMode=false){
 const ratio=p.orientation==="landscape"?"16 / 9":p.orientation==="square"?"1 / 1":"3 / 4";
 const height=p.orientation==="landscape"?"210px":p.orientation==="square"?"270px":"360px";
 return `aspect-ratio:${ratio};height:${height};object-fit:${p.displayMode==="cover"?"cover":"contain"};object-position:${p.position||"center"};width:100%;background:#092f24;`;
}

function renderPhotos(){
 $("photoPreview").innerHTML=photos.map((p,i)=>{
  const u=safePhoto(p.url);
  return u?`<figure class="photo-editor"><img src="${esc(u)}" alt="Photo ${i+1}" loading="lazy" style="${photoStyle(p)}"><label>Affichage<select data-photo-field="displayMode" data-photo-index="${i}"><option value="contain" ${p.displayMode!=="cover"?"selected":""}>Photo entière</option><option value="cover" ${p.displayMode==="cover"?"selected":""}>Rogner / remplir le cadre</option></select></label><label>Orientation<select data-photo-field="orientation" data-photo-index="${i}"><option value="portrait" ${(!p.orientation||p.orientation==="portrait")?"selected":""}>Portrait</option><option value="landscape" ${p.orientation==="landscape"?"selected":""}>Paysage</option><option value="square" ${p.orientation==="square"?"selected":""}>Carré</option></select></label><label>Position<select data-photo-field="position" data-photo-index="${i}"><option value="center" ${(p.position||"center")==="center"?"selected":""}>Centre</option><option value="top" ${p.position==="top"?"selected":""}>Haut</option><option value="bottom" ${p.position==="bottom"?"selected":""}>Bas</option><option value="left" ${p.position==="left"?"selected":""}>Gauche</option><option value="right" ${p.position==="right"?"selected":""}>Droite</option></select></label><button type="button" data-photo-remove="${i}">Retirer</button></figure>`:"";
 }).join("");
 $("photoPreview").querySelectorAll("[data-photo-remove]").forEach(b=>b.onclick=()=>{
  photos.splice(Number(b.dataset.photoRemove),1);
  renderPhotos();
  renderPreview();
 });
 $("photoPreview").querySelectorAll("[data-photo-field]").forEach(el=>el.onchange=()=>{
  const p=photos[Number(el.dataset.photoIndex)];
  p[el.dataset.photoField]=el.value;
  renderPhotos();
  renderPreview();
 });
}

$("publishBtn").onclick=async()=>{
 if(!eventId){say("Enregistrez d'abord la cérémonie.");return;}
 try{
  const f=$("eventForm");
  const d={
   eventId,ownerId:user.uid,
   couple:f.elements.couple.value,
   type:f.elements.type.value,
   date:f.elements.date.value,
   time:f.elements.time.value,
   venue:f.elements.venue.value,
   message:f.elements.message.value,
   theme:$("designColor").value,
   coverText:$("coverText").value,
   galleryImages:photos,
   coverImageUrl:photos[0]?.url||"",
   published:true,
   updatedAt:serverTimestamp()
  };
  await setDoc(doc(db,"publicEvents",eventId),d);
  await updateDoc(doc(db,"events",eventId),{published:true,theme:d.theme,coverText:d.coverText,galleryImages:photos,coverImageUrl:d.coverImageUrl});
  $("publishStatus").textContent="Invitation publiée.";
  say("Publication réussie.");
 }catch(x){
  $("publishStatus").textContent=err(x);
 }
};

$("guestForm").onsubmit=async e=>{
 e.preventDefault();
 if(!eventId){say("Sélectionnez une cérémonie.");return;}
 const f=e.currentTarget;
 const ref=doc(collection(db,"invitations"));
 const data={
  ownerId:user.uid,
  eventId,
  name:f.elements.name.value.trim(),
  phone:f.elements.phone.value.trim(),
  companions:Number(f.elements.companions.value)||0,
  reference:"CNE-"+crypto.randomUUID().slice(0,8).toUpperCase(),
  status:"pending",
  createdAt:serverTimestamp()
 };
 try{
  await setDoc(ref,{ownerId:data.ownerId,eventId:data.eventId,name:data.name,companions:data.companions,reference:data.reference,status:data.status,createdAt:data.createdAt});
  await setDoc(doc(db,"invitationPrivate",ref.id),{ownerId:data.ownerId,eventId:data.eventId,phone:data.phone});
  await setDoc(doc(db,"publicInvitations",ref.id),{eventId,name:data.name,companions:data.companions,reference:data.reference,published:true});
  f.reset();
  await loadGuests();
  const url=guestLink(ref.id);
  const msg=`Bonjour ${data.name}, voici votre invitation : ${url}`;
  if(data.phone&&confirm("Ouvrir WhatsApp ?")){
   window.open(`https://wa.me/${data.phone.replace(/\D/g,"")}?text=${encodeURIComponent(msg)}`,"_blank","noopener");
  }else{
   await navigator.clipboard?.writeText(url);
  }
  say("Invitation créée.");
 }catch(x){
  say(err(x));
 }
};

function guestLink(id){
 return `${location.origin}${location.pathname}?event=${encodeURIComponent(eventId)}&guest=${encodeURIComponent(id)}`;
}

async function loadGuests(){
 if(!eventId||role==="agent")return;
 const base=query(collection(db,"invitations"),where("eventId","==",eventId));
 const q=role==="platformAdmin"?base:query(collection(db,"invitations"),where("eventId","==",eventId),where("ownerId","==",user.uid));
 const s=await getDocs(q);
 guests=await Promise.all(s.docs.map(async d=>{
  const v=d.data();
  let phone="";
  try{
   const pr=await getDoc(doc(db,"invitationPrivate",d.id));
   if(pr.exists())phone=pr.data().phone||"";
  }catch{}
  return {id:d.id,...v,phone};
 }));
 renderGuests();
}

function renderGuests(){
 $("guestCount").textContent=guests.length;
 $("checkedCount").textContent=guests.filter(g=>g.status==="checked_in").length;
 $("guestRows").innerHTML=guests.map(g=>`<tr><td>${esc(g.name)}</td><td>${esc(g.reference)}</td><td>${1+(g.companions||0)}</td><td>${g.status}</td><td><button data-copy="${g.id}">Lien</button> <button data-qr="${g.id}">QR</button> <button data-validate="${g.id}">Valider</button> <button data-deny="${g.id}">Refuser</button></td></tr>`).join("")||'<tr><td colspan="5">Aucun invité.</td></tr>';
 $("guestRows").querySelectorAll("[data-copy]").forEach(b=>b.onclick=()=>navigator.clipboard.writeText(guestLink(b.dataset.copy)));
 $("guestRows").querySelectorAll("[data-qr]").forEach(b=>b.onclick=()=>{
  const url=guestLink(b.dataset.qr);
  $("qrDisplay").innerHTML="";
  $("qrLinkText").textContent=url;
  new QRCode($("qrDisplay"),{text:url,width:240,height:240,correctLevel:QRCode.CorrectLevel.M});
  $("qrDialog").showModal();
  $("copyQrLink").onclick=()=>navigator.clipboard.writeText(url).then(()=>say("Lien QR copié."));
 });
 $("guestRows").querySelectorAll("[data-validate]").forEach(b=>b.onclick=()=>processInvite(b.dataset.validate,"checked_in","Validation organisateur"));
 $("guestRows").querySelectorAll("[data-deny]").forEach(b=>b.onclick=()=>{
  const reason=prompt("Motif du refus :");
  if(reason)processInvite(b.dataset.deny,"denied",reason);
 });
}

async function processInvite(id,status,reason){
 try{
  await runTransac
