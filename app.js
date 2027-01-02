import {initializeApp} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {getAuth,createUserWithEmailAndPassword,signInWithEmailAndPassword,onAuthStateChanged,updateProfile,signOut} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {getFirestore,doc,setDoc,getDoc,collection,addDoc,getDocs,query,where,serverTimestamp,runTransaction,updateDoc,orderBy} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// Configuration officielle communiquée depuis Firebase Console le 01/01/2027.
const firebaseConfig={apiKey:"AIzaSyCL4kU_O03lT94msaFOwl31fpxDqk9ADrE",authDomain:"ceremonies-nuptiales-elisha.firebaseapp.com",projectId:"ceremonies-nuptiales-elisha",storageBucket:"ceremonies-nuptiales-elisha.firebasestorage.app",messagingSenderId:"239431871919",appId:"1:239431871919:web:40b118b8535cdf15e0135a",measurementId:"G-K5J051ENM4"};
const ADMIN_UID="EHKVJWMu8xWHS272Kgcor5oHMFu1"; // UID personnel confirmé du seul administrateur général.
const CLOUDINARY_CLOUD_NAME="y1muxa6v", CLOUDINARY_UPLOAD_PRESET="cne_unsigned";
const app=initializeApp(firebaseConfig),auth=getAuth(app),db=getFirestore(app);
const $=id=>document.getElementById(id);
let user=null,role="guest",events=[],eventId="",eventData=null,guests=[],rsvps=[],scanner=null,photos=[],agentAssignments=[];
let signup=false;
let currentView="public";

// Galerie V9 : 20 identités visuelles distinctes, données de cérémonie conservées.
const INVITATION_TEMPLATES=[
  ["emerald","Émeraude Royal","Vert profond · or · botanique"],
  ["ivory","Ivoire Prestige","Ivoire · champagne · relief"],
  ["burgundy","Bordeaux Impérial","Bordeaux · or · romantique"],
  ["navy","Bleu Palais","Bleu nuit · or · majestueux"],
  ["blackgold","Noir Diamant","Noir · or · art déco"],
  ["garden","Jardin d’Amour","Vert tendre · fleurs · lumière"],
  ["sunset","Romance au coucher du soleil","Ambre · cuivre · horizon"],
  ["ocean","Horizon d’Amour","Bleu lagon · sable · océan"],
  ["africa","Afrique Majestueuse","Terre · bronze · motifs africains"],
  ["royal","Palais Royal","Crème · or · architecture"],
  ["blush","Rose Poudré","Rose doux · champagne"],
  ["marble","Marbre & Or","Pierre claire · veinures dorées"],
  ["lavender","Lavande Élégance","Lavande · argent · douceur"],
  ["boho","Bohème Chic","Sable · terracotta · végétal"],
  ["whitegold","Perle & Or","Blanc nacré · or lumineux"],
  ["forest","Forêt Enchantée","Vert forêt · brume · lumière"],
  ["terracotta","Terre d’Afrique","Ocre · argile · soleil"],
  ["midnight","Nuit Étoilée","Bleu profond · étoiles · or"],
  ["floral","Floral Prestige","Fleurs · ivoire · dorure"],
  ["classic","Classique Intemporel","Crème · typographie classique"]
].map(([id,name,detail])=>({id,name,detail}));
const templateName=id=>INVITATION_TEMPLATES.find(t=>t.id===id)?.name||"Émeraude Royal";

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

function openAuth(s){
  showView("admin");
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
  $("accessDescription").textContent=kind==="couple"
    ?"Collez le lien personnel de votre invitation communiqué par votre organisateur pour retrouver les informations de votre cérémonie."
    :"Collez le lien reçu ou le lien ouvert depuis votre QR Code pour consulter votre invitation.";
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
      const pendingAgent=await getDocs(query(collection(db,"pendingAgentInvites"),where("email","==",c.user.email.toLowerCase()),where("status","==","pending")));
      await setDoc(doc(db,"users",c.user.uid),{
        uid:c.user.uid,
        name:f.elements.name.value.trim(),
        email:c.user.email,
        role:"owner",
        approvalStatus:"pending",
        createdAt:serverTimestamp()
      });
      await claimPendingAgentInvitations(c.user);
      if(pendingAgent.size){role="agent";await loadEvents();}
    }else{
      await signInWithEmailAndPassword(auth,f.elements.email.value.trim(),f.elements.password.value);
    }
    $("authDialog").close();
    f.reset();
    showView("admin");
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

onAuthStateChanged(auth,async u=>{
  user=u;
  $("signedOut").classList.toggle("hidden",!!u);
  $("signedIn").classList.toggle("hidden",!u);
  $("adminLogout").classList.toggle("hidden",!u);

  if(!u){
    role="guest";
    events=[];
    eventId="";
    return;
  }

  $("welcomeName").textContent=`Bonjour ${u.displayName||""}`;
  $("accountEmail").textContent=u.email||"";

  try{
    const us=await getDoc(doc(db,"users",u.uid));
    role=us.exists()?us.data().role:"owner";
    if(u.uid===ADMIN_UID)role="platformAdmin";
    if(role!=="platformAdmin" && us.exists()){
      await claimPendingAgentInvitations(u);
      const assignedNow=await getDocs(query(collection(db,"eventAgents"),where("agentUid","==",u.uid),where("active","==",true)));
      if(assignedNow.size)role="agent";
    }

    if(role==="platformAdmin"){
      $("adminPanel").classList.remove("hidden");
      $("organizerPending").classList.add("hidden");
      ["ceremonies","guests","agents","scanner","reports"].forEach(id=>$(id)?.classList.add("hidden"));
      $("adminPanel").scrollIntoView({behavior:"smooth",block:"start"});
      await loadAdminDashboard();
    }else if(role==="owner" && us.exists() && us.data().approvalStatus==="pending"){
      $("organizerPending").classList.remove("hidden");
      ["ceremonies","guests","agents","scanner","reports"].forEach(id=>$(id)?.classList.add("hidden"));
    }else if(role==="owner" && us.exists() && ["rejected","suspended"].includes(us.data().approvalStatus)){
      $("organizerPending").classList.remove("hidden");
      $("organizerPending").querySelector("h2").textContent=us.data().approvalStatus==="suspended"?"Votre compte est suspendu":"Votre demande d'accès a été refusée";
      $("organizerPending").querySelector("p").textContent=us.data().adminNote||"Veuillez contacter l'administration centrale.";
      ["ceremonies","guests","agents","scanner","reports"].forEach(id=>$(id)?.classList.add("hidden"));
    }else{
      $("organizerPending").classList.add("hidden");
      await loadEvents();
    }

    if(currentView!=="admin"){
      $("signedIn").classList.add("hidden");
      $("signedOut").classList.add("hidden");
    }
  }catch(e){
    say(err(e));
    $("signedIn").classList.add("hidden");
    $("signedOut").classList.remove("hidden");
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

async function claimPendingAgentInvitations(authUser){
  if(!authUser?.email)return;
  const pending=await getDocs(query(collection(db,"pendingAgentInvites"),where("email","==",authUser.email.toLowerCase()),where("status","==","pending")));
  const ownedEvents=await getDocs(query(collection(db,"events"),where("ownerId","==",authUser.uid)));
  for(const item of pending.docs){
    const v=item.data();
    if(!v.eventId||!v.ownerId)continue;
    const assignmentId=`${v.eventId}_${authUser.uid}`;
    await runTransaction(db,async tx=>{
      const inviteRef=doc(db,"pendingAgentInvites",item.id);
      const fresh=await tx.get(inviteRef);
      if(!fresh.exists()||fresh.data().status!=="pending"||fresh.data().email!==authUser.email.toLowerCase())return;
      tx.set(doc(db,"eventAgents",assignmentId),{
        eventId:v.eventId,ownerId:v.ownerId,agentUid:authUser.uid,
        agentName:v.agentName||authUser.displayName||authUser.email,
        agentEmail:authUser.email.toLowerCase(),pendingInviteId:item.id,active:true,createdAt:serverTimestamp()
      });
      if(!ownedEvents.size){
        tx.set(doc(db,"agentProfiles",authUser.uid),{uid:authUser.uid,role:"agent",pendingInviteId:item.id,updatedAt:serverTimestamp()});
        tx.update(doc(db,"users",authUser.uid),{role:"agent"});
      }
      tx.update(inviteRef,{status:"claimed",agentUid:authUser.uid,claimedAt:serverTimestamp()});
    });
  }
}

async function loadEvents(){
  if(role==="platformAdmin"){
    const s=await getDocs(collection(db,"events"));
    events=s.docs.map(d=>({id:d.id,...d.data()}));
  }else{
    let owned=[];
    if(role!=="agent"){
      const own=await getDocs(query(collection(db,"events"),where("ownerId","==",user.uid)));
      owned=own.docs.map(d=>({id:d.id,...d.data()}));
    }

    const as=await getDocs(query(
      collection(db,"eventAgents"),
      where("agentUid","==",user.uid),
      where("active","==",true)
    ));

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

  $("eventSelect").innerHTML='<option value="">'+
    (role==="agent"?'Choisir une cérémonie affectée':'Nouvelle cérémonie')+
    '</option>'+
    events.map(x=>`<option value="${x.id}">${esc(x.couple||"Cérémonie")} — ${esc(x.date||"")}${x._agent?' (Agent)':''}</option>`).join("");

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
  ["ceremonies","guests","agents","reports"].forEach(id=>$(id)?.classList.toggle("hidden",agentOnly||readOnlyAdmin));
  $("scanner")?.classList.toggle("hidden",readOnlyAdmin);
  $("eventSelect").disabled=agentOnly;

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
  if(e.target.value){
    await selectEvent(e.target.value);
  }else{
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
  ["couple","type","date","time","venue","message"].forEach(k=>{
    f.elements[k].value=x[k]||"";
  });

  $("designColor").value=x.theme||"emerald";
  $("coverText").value=x.coverText||"Vous êtes cordialement invités";
  renderTemplateGallery();

  photos=x.galleryImages||[];
  renderPhotos();
  renderPreview();

  if(!x._agent && role!=="agent"){
    await loadGuests();
  }else{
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
}// ======================================================
// ENREGISTREMENT DES CÉRÉMONIES — CORRECTION DU DIAGNOSTIC
// ======================================================

$("eventForm").onsubmit=async e=>{
  e.preventDefault();

  if(!user){
    say("Connectez-vous avant d’enregistrer la cérémonie.");
    return;
  }

  if(role==="agent"||role==="platformAdmin"){
    say("Votre profil ne permet pas de créer ou modifier une cérémonie.");
    return;
  }

  const f=e.currentTarget;
  const isNew=!eventId;
  const selectedId=eventId;

  const p={
    ...Object.fromEntries(new FormData(f)),
    ownerId:user.uid,
    theme:$("designColor").value,
    coverText:$("coverText").value,
    galleryImages:photos,
    updatedAt:serverTimestamp()
  };

  // Première étape : écriture réelle dans Firestore.
  try{
    if(isNew){
      const created=await addDoc(collection(db,"events"),{
        ...p,
        createdAt:serverTimestamp(),
        published:false
      });

      eventId=created.id;
      eventData={id:created.id,...p,published:false};
    }else{
      await updateDoc(doc(db,"events",selectedId),p);
      eventData={...(eventData||{}),...p,id:selectedId};
    }
  }catch(x){
    console.error("ELYOUNG NUPTIA — écriture Firestore events échouée",{
      stage:isNew?"create":"update",
      uid:user.uid,
      eventId:selectedId,
      code:x?.code,
      error:x
    });

    say("Échec de l’enregistrement ("+(x?.code||"erreur")+") : "+err(x));
    return;
  }

  // Deuxième étape : actualisation de l'interface après l'écriture.
  try{
    await loadEvents();

    if(eventId && events.some(item=>item.id===eventId)){
      $("eventSelect").value=eventId;
    }

    say(isNew
      ?"Nouvelle cérémonie enregistrée avec succès."
      :"Cérémonie mise à jour avec succès.");

  }catch(x){
    console.error("ELYOUNG NUPTIA — actualisation après enregistrement échouée",{
      stage:"reload",
      uid:user.uid,
      eventId,
      code:x?.code,
      error:x
    });

    say("La cérémonie est enregistrée, mais son actualisation a échoué ("+(x?.code||"erreur")+"). Rechargez la page.");
  }
};

// ======================================================
// APERÇU DE L'INVITATION
// ======================================================

function invitationMarkup(data,{publicMode=false,guest=null}={}){
  const theme=INVITATION_TEMPLATES.some(t=>t.id===data.theme)?data.theme:"emerald";
  const images=(data.galleryImages||[]).map(p=>({ ...p,url:safePhoto(p.url)})).filter(p=>p.url);
  const hero=images[0];
  const gallery=images.slice(1);
  const couple=esc(data.couple||"Vos prénoms");
  const date=esc(data.date||"Date à préciser");
  const time=esc(data.time||"");
  const venue=esc(data.venue||"Lieu à préciser");
  const message=esc(data.message||"Nous serions heureux de partager ce moment avec vous.");
  const cover=esc(data.coverText||"Vous êtes cordialement invités");
  return `<article class="premium-invitation invitation-${theme}">
    <div class="premium-frame">
      <div class="premium-topline">${publicMode?'<span>ELYOUNG NUPTIA</span>':`<span>APERÇU · ${esc(templateName(theme))}</span>`}</div>
      <div class="premium-hero ${hero?'has-photo':'no-photo'}">
        ${hero?`<img class="premium-hero-photo" src="${esc(hero.url)}" alt="Photographie des mariés" style="${photoStyle(hero,true)}">`:''}
        <div class="premium-hero-shade"></div>
        <div class="premium-hero-copy"><span class="premium-kicker">${cover}</span><div class="premium-monogram">✦</div><h1>${couple}</h1><p class="premium-subtitle">${esc(data.type||"Célébration d’union")}</p></div>
      </div>
      <div class="premium-details">
        <p class="premium-invite-line">Avec joie et gratitude, nous vous invitons à célébrer notre union.</p>
        <div class="premium-detail-grid"><div><small>DATE</small><strong>${date}</strong></div><div><small>HEURE</small><strong>${time||'À préciser'}</strong></div></div>
        <div class="premium-venue"><span>✧</span><strong>${venue}</strong></div>
        <p class="premium-message">${message}</p>
        ${guest?`<div class="premium-guest ${guest.category==='VIP'?'vip':'standard'}">Invitation ${esc(guest.category||"STANDARD")} · ${esc(guest.name)} · ${1+(Number(guest.companions)||0)} place(s)</div>`:''}
      </div>
      ${gallery.length?`<div class="premium-gallery">${gallery.slice(0,5).map((p,i)=>`<img src="${esc(p.url)}" alt="Photo de la cérémonie ${i+2}" loading="lazy" style="${photoStyle(p,true)}">`).join('')}</div>`:''}
      <div class="premium-bottom">Nous serons honorés de votre présence <span>✦</span></div>
    </div>
  </article>`;
}

function renderTemplateGallery(){
  const host=$("templateGallery");
  if(!host)return;
  const selected=$("designColor").value||"emerald";
  host.innerHTML=INVITATION_TEMPLATES.map(t=>`<button type="button" class="template-choice ${t.id===selected?'selected':''}" data-template="${t.id}" aria-pressed="${t.id===selected}"><span class="template-swatch swatch-${t.id}"><i>✦</i><b>Prénoms</b><small>NOTRE CÉLÉBRATION</small></span><strong>${t.name}</strong><small>${t.detail}</small><em>${t.id===selected?'Modèle choisi':'Choisir ce modèle'}</em></button>`).join("");
  host.querySelectorAll("[data-template]").forEach(btn=>btn.onclick=()=>{ $("designColor").value=btn.dataset.template; renderTemplateGallery(); renderPreview(); });
}

function renderPreview(){
  const f=$("eventForm");
  const data={couple:f.elements.couple.value,type:f.elements.type.value,date:f.elements.date.value,time:f.elements.time.value,venue:f.elements.venue.value,message:f.elements.message.value,theme:$("designColor").value,coverText:$("coverText").value,galleryImages:photos};
  $("invitationPreview").className="invite premium-preview";
  $("invitationPreview").innerHTML=invitationMarkup(data);
  renderTemplateGallery();
}

$("designColor").onchange=()=>{renderTemplateGallery();renderPreview();};
$("coverText").oninput=renderPreview;
$("eventForm").addEventListener("input",renderPreview);
renderTemplateGallery();

// ======================================================
// IMPORTATION DES PHOTOS VERS CLOUDINARY
// ======================================================

$("photoFiles").onchange=async e=>{
  const fs=[...e.target.files]
    .filter(f=>f.type.startsWith("image/")&&f.size<=8*1024*1024)
    .slice(0,12);

  if(fs.length!==e.target.files.length){
    say("Photos limitées à 12 fichiers de 8 Mo maximum.");
  }

  for(const file of fs){
    const fd=new FormData();
    fd.append("file",file);
    fd.append("upload_preset",CLOUDINARY_UPLOAD_PRESET);
    fd.append("folder","cne-ceremonies");

    try{
      const r=await fetch(
        `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`,
        {method:"POST",body:fd}
      );

      const d=await r.json();
      if(!r.ok)throw Error(d.error?.message);

      photos.push({
        url:d.secure_url,
        publicId:d.public_id,
        displayMode:"contain",
        orientation:"portrait",
        position:"center"
      });

    }catch(x){
      say("Envoi photo : "+x.message);
    }
  }

  renderPhotos();
  renderPreview();
};

// ======================================================
// AFFICHAGE ET FORMAT DES PHOTOS
// ======================================================

function photoStyle(p,publicMode=false){
  const ratio=p.orientation==="landscape"?"16 / 9":
    p.orientation==="square"?"1 / 1":"3 / 4";

  const height=p.orientation==="landscape"?"210px":
    p.orientation==="square"?"270px":"360px";

  return `aspect-ratio:${ratio};height:${height};object-fit:${p.displayMode==="cover"?"cover":"contain"};object-position:${p.position||"center"};width:100%;background:#092f24;`;
}

function renderPhotos(){
  $("photoPreview").innerHTML=photos.map((p,i)=>{
    const u=safePhoto(p.url);

    return u?`
      <figure class="photo-editor">
        <img src="${esc(u)}" alt="Photo ${i+1}" loading="lazy" style="${photoStyle(p)}">

        <label>Affichage
          <select data-photo-field="displayMode" data-photo-index="${i}">
            <option value="contain" ${p.displayMode!=="cover"?"selected":""}>Photo entière</option>
            <option value="cover" ${p.displayMode==="cover"?"selected":""}>Rogner / remplir le cadre</option>
          </select>
        </label>

        <label>Orientation
          <select data-photo-field="orientation" data-photo-index="${i}">
            <option value="portrait" ${(!p.orientation||p.orientation==="portrait")?"selected":""}>Portrait</option>
            <option value="landscape" ${p.orientation==="landscape"?"selected":""}>Paysage</option>
            <option value="square" ${p.orientation==="square"?"selected":""}>Carré</option>
          </select>
        </label>

        <label>Position
          <select data-photo-field="position" data-photo-index="${i}">
            <option value="center" ${(p.position||"center")==="center"?"selected":""}>Centre</option>
            <option value="top" ${p.position==="top"?"selected":""}>Haut</option>
            <option value="bottom" ${p.position==="bottom"?"selected":""}>Bas</option>
            <option value="left" ${p.position==="left"?"selected":""}>Gauche</option>
            <option value="right" ${p.position==="right"?"selected":""}>Droite</option>
          </select>
        </label>

        <button type="button" data-photo-remove="${i}">Retirer</button>
      </figure>
    `:"";
  }).join("");

  $("photoPreview").querySelectorAll("[data-photo-remove]").forEach(b=>{
    b.onclick=()=>{
      photos.splice(Number(b.dataset.photoRemove),1);
      renderPhotos();
      renderPreview();
    };
  });

  $("photoPreview").querySelectorAll("[data-photo-field]").forEach(el=>{
    el.onchange=()=>{
      const p=photos[Number(el.dataset.photoIndex)];
      p[el.dataset.photoField]=el.value;
      renderPhotos();
      renderPreview();
    };
  });
}

// ======================================================
// PUBLICATION DE L'INVITATION
// ======================================================

$("publishBtn").onclick=async()=>{
  if(!eventId){
    say("Enregistrez d'abord la cérémonie.");
    return;
  }

  try{
    const f=$("eventForm");

    const d={
      eventId,
      ownerId:user.uid,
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

    await updateDoc(doc(db,"events",eventId),{
      published:true,
      theme:d.theme,
      coverText:d.coverText,
      galleryImages:photos,
      coverImageUrl:d.coverImageUrl
    });

    $("publishStatus").textContent="Invitation publiée.";
    say("Publication réussie.");

  }catch(x){
    $("publishStatus").textContent=err(x);
  }
};

// ======================================================
// CRÉATION DES INVITATIONS INDIVIDUELLES
// ======================================================

$("guestForm").onsubmit=async e=>{
  e.preventDefault();

  if(!eventId){
    say("Sélectionnez une cérémonie.");
    return;
  }

  const f=e.currentTarget;
  const ref=doc(collection(db,"invitations"));

  const data={
    ownerId:user.uid,
    eventId,
    name:f.elements.name.value.trim(),
    phone:f.elements.phone.value.trim(),
    companions:Number(f.elements.companions.value)||0,
    category:f.elements.category.value||"STANDARD",
    reference:"CNE-"+crypto.randomUUID().slice(0,8).toUpperCase(),
    status:"pending",
    createdAt:serverTimestamp()
  };

  try{
    await setDoc(ref,{
      ownerId:data.ownerId,
      eventId:data.eventId,
      name:data.name,
      companions:data.companions,
      category:data.category,
      reference:data.reference,
      status:data.status,
      createdAt:data.createdAt
    });

    await setDoc(doc(db,"invitationPrivate",ref.id),{
      ownerId:data.ownerId,
      eventId:data.eventId,
      phone:data.phone
    });

    await setDoc(doc(db,"publicInvitations",ref.id),{
      eventId,
      name:data.name,
      companions:data.companions,
      category:data.category,
      reference:data.reference,
      published:true
    });

    f.reset();
    await loadGuests();

    const url=guestLink(ref.id);
    const msg=`Bonjour ${data.name}, voici votre invitation ${data.category} : ${url}`;

    if(data.phone&&confirm("Ouvrir WhatsApp ?")){
      window.open(
        `https://wa.me/${data.phone.replace(/\D/g,"")}?text=${encodeURIComponent(msg)}`,
        "_blank",
        "noopener"
      );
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

// ======================================================
// CHARGEMENT DES INVITÉS
// ======================================================

async function loadGuests(){
  if(!eventId||role==="agent")return;

  const base=query(
    collection(db,"invitations"),
    where("eventId","==",eventId)
  );

  const q=role==="platformAdmin"
    ?base
    :query(
      collection(db,"invitations"),
      where("eventId","==",eventId),
      where("ownerId","==",user.uid)
    );

  const [s,rs]=await Promise.all([
    getDocs(q),
    getDocs(query(collection(db,"rsvps"),where("eventId","==",eventId)))
  ]);
  rsvps=rs.docs.map(d=>({id:d.id,...d.data()}));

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
}// ======================================================
// TABLEAU DES INVITÉS
// ======================================================

function renderGuests(){
  $("guestCount").textContent=guests.length;
  $("checkedCount").textContent=guests.filter(g=>g.status==="checked_in").length;

  $("guestRows").innerHTML=guests.map(g=>`
    <tr>
      <td>${esc(g.name)}</td>
      <td>${esc(g.reference)}</td>
      <td><span class="category-pill ${g.category==='VIP'?'vip':'standard'}">${esc(g.category||'STANDARD')}</span></td>
      <td>${1+(g.companions||0)}</td>
      <td>${g.status}</td>
      <td>
        <button data-copy="${g.id}">Lien</button>
        <button data-qr="${g.id}">QR</button>
        <button data-validate="${g.id}">Valider</button>
        <button data-deny="${g.id}">Refuser</button>
      </td>
    </tr>
  `).join("")||'<tr><td colspan="6">Aucun invité.</td></tr>';

  $("guestRows").querySelectorAll("[data-copy]").forEach(b=>{
    b.onclick=()=>navigator.clipboard.writeText(guestLink(b.dataset.copy));
  });

  $("guestRows").querySelectorAll("[data-qr]").forEach(b=>{
    b.onclick=()=>{
      const url=guestLink(b.dataset.qr);
      $("qrDisplay").innerHTML="";
      $("qrLinkText").textContent=url;

      new QRCode($("qrDisplay"),{
        text:url,
        width:240,
        height:240,
        correctLevel:QRCode.CorrectLevel.M
      });

      $("qrDialog").showModal();

      $("copyQrLink").onclick=()=>navigator.clipboard.writeText(url)
        .then(()=>say("Lien QR copié."));
    };
  });

  $("guestRows").querySelectorAll("[data-validate]").forEach(b=>{
    b.onclick=()=>processInvite(
      b.dataset.validate,
      "checked_in",
      "Validation organisateur"
    );
  });

  $("guestRows").querySelectorAll("[data-deny]").forEach(b=>{
    b.onclick=()=>{
      const reason=prompt("Motif du refus :");
      if(reason)processInvite(b.dataset.deny,"denied",reason);
    };
  });
  const cats=["STANDARD","VIP"];
  $("invitationStats").innerHTML=cats.map(cat=>{
    const rows=guests.filter(g=>(g.category||"STANDARD")===cat);
    const checked=rows.filter(g=>g.status==="checked_in").length;
    const denied=rows.filter(g=>g.status==="denied").length;
    const pending=rows.filter(g=>!g.status||g.status==="pending").length;
    const ids=new Set(rows.map(g=>g.id));
    const yes=rsvps.filter(r=>ids.has(r.invitationId)&&r.attendance==="yes").length;
    const no=rsvps.filter(r=>ids.has(r.invitationId)&&r.attendance==="no").length;
    return `<div><b>${rows.length}</b><small>${cat} · invitations</small><small>Présence : ${yes} · Absence : ${no}</small><small>Entrées : ${checked} · En attente : ${pending} · Refusées : ${denied}</small></div>`;
  }).join("");
}

// ======================================================
// TRAITEMENT DES INVITATIONS
// ======================================================

async function processInvite(id,status,reason){
  try{
    await runTransaction(db,async tx=>{
      const ref=doc(db,"invitations",id);
      const s=await tx.get(ref);

      if(!s.exists()||s.data().status!=="pending"){
        throw Error("Invitation déjà traitée ou introuvable.");
      }

      tx.update(ref,{
        status,
        processedAt:serverTimestamp(),
        processedBy:user.uid,
        denialReason:status==="denied"?reason:""
      });

      const log=doc(collection(db,"checkInLogs"));

      tx.set(log,{
        eventId,
        invitationId:id,
        agentUid:user.uid,
        agentName:user.displayName||user.email,
        category:s.data().category||"STANDARD",
        action:status,
        reason,
        createdAt:serverTimestamp()
      });
    });

    say(status==="checked_in"?"Entrée validée":"Accès refusé");
    await loadGuests();

  }catch(x){
    say(err(x));
  }
}

// ======================================================
// GESTION DES AGENTS
// ======================================================

$("agentForm").onsubmit=async e=>{
  e.preventDefault();
  if(!eventId||role!=="owner"){say("Seul l’organisateur peut affecter un agent.");return;}
  const f=e.currentTarget,email=f.elements.email.value.trim().toLowerCase(),name=f.elements.name.value.trim(),phone=f.elements.phone.value.trim();
  if(email===user.email?.toLowerCase()){say("Vous ne pouvez pas vous affecter comme agent.");return;}
  try{
    const existing=await getDocs(query(collection(db,"pendingAgentInvites"),where("eventId","==",eventId),where("email","==",email),where("status","==","pending")));
    if(existing.size){say("Une invitation est déjà en attente pour cet agent.");return;}
    await addDoc(collection(db,"pendingAgentInvites"),{eventId,ownerId:user.uid,email,agentName:name,phone,status:"pending",createdAt:serverTimestamp()});
    f.reset();await loadAgents();say("Agent invité. Il doit créer son compte avec cette adresse e-mail pour activer automatiquement son accès.");
  }catch(x){say(err(x));}
};

async function loadAgents(){
  if(!eventId||role==="agent")return;
  try{
    const [assigned,pending,logs]=await Promise.all([
      getDocs(query(collection(db,"eventAgents"),where("eventId","==",eventId),where("ownerId","==",user.uid))),
      getDocs(query(collection(db,"pendingAgentInvites"),where("eventId","==",eventId),where("ownerId","==",user.uid),where("status","==","pending"))),
      getDocs(query(collection(db,"checkInLogs"),where("eventId","==",eventId)))
    ]);
    const activeRows=assigned.docs.map(d=>({id:d.id,...d.data(),pending:false}));
    const pendingRows=pending.docs.map(d=>({id:d.id,...d.data(),pending:true}));
    const logRows=logs.docs.map(d=>d.data());
    $("agentRows").innerHTML=[...activeRows,...pendingRows].map(a=>{
      const count=logRows.filter(l=>l.agentUid===a.agentUid&&l.action==="checked_in").length;
      return `<p><strong>${esc(a.agentName||a.email)}</strong> — ${esc(a.agentEmail||a.email||"")} <span class="agent-state">${a.pending?"Invitation en attente":(a.active?"Actif":"Retiré")}</span> ${a.pending?"":`<span class="agent-state">${count} entrée(s) validée(s)</span>`} <button data-remove="${a.id}" data-pending="${a.pending?'1':'0'}">${a.pending?"Annuler":"Retirer"}</button></p>`;
    }).join("")||"Aucun agent affecté.";
    $("agentRows").querySelectorAll("[data-remove]").forEach(b=>b.onclick=async()=>{
      try{
        if(b.dataset.pending==="1")await updateDoc(doc(db,"pendingAgentInvites",b.dataset.remove),{status:"cancelled",cancelledAt:serverTimestamp()});
        else await updateDoc(doc(db,"eventAgents",b.dataset.remove),{active:false,revokedAt:serverTimestamp()});
        await loadAgents();say("Accès agent mis à jour.");
      }catch(x){say(err(x));}
    });
  }catch(x){$("agentRows").textContent=err(x);}
}

// ======================================================
// SCANNER ET VALIDATION DES QR CODES
// ======================================================

async function resolveScan(raw){
  let id=raw.trim();

  try{
    const u=new URL(id);
    id=new URLSearchParams(u.search).get("guest")||id;
  }catch{}

  if(id.includes("CNE-")){
    const g=guests.find(x=>x.reference===id);
    if(g)id=g.id;
  }

  try{
    const s=await getDoc(doc(db,"invitations",id));

    if(!s.exists()){
      say("Invitation introuvable.");
      return;
    }

    const d=s.data();

    if(d.ownerId!==user.uid){
      const a=await getDoc(doc(db,"eventAgents",`${d.eventId}_${user.uid}`));

      if(!a.exists()||!a.data().active){
        throw Error("Agent non autorisé pour cet événement.");
      }
    }

    if(d.status!=="pending"){
      $("scanStatus").textContent=`${d.name} · ${d.category||"STANDARD"} · ${d.status==="checked_in"?"DÉJÀ VALIDÉE":"REFUSÉE"}`;
      return;
    }

    const reason="Contrôle QR";

    await runTransaction(db,async tx=>{
      const ref=doc(db,"invitations",id);
      const fresh=await tx.get(ref);
      if(!fresh.exists()||fresh.data().status!=="pending")throw Error("Invitation déjà traitée.");
      const invitation=fresh.data();
      if(invitation.ownerId!==user.uid){
        const assignment=await tx.get(doc(db,"eventAgents",`${invitation.eventId}_${user.uid}`));
        if(!assignment.exists()||assignment.data().active!==true)throw Error("Accès agent retiré ou non autorisé.");
      }

      tx.update(ref,{
        status:"checked_in",
        processedAt:serverTimestamp(),
        processedBy:user.uid
      });

      tx.set(doc(collection(db,"checkInLogs")),{
        eventId:d.eventId,
        invitationId:id,
        agentUid:user.uid,
        agentName:user.displayName||user.email,
        category:d.category||"STANDARD",
        guestName:d.name,
        reference:d.reference,
        action:"checked_in",
        reason,
        createdAt:serverTimestamp()
      });
    });

    $("scanStatus").textContent=`ENTRÉE VALIDÉE · ${d.name} · ${d.category||"STANDARD"} · Réf. ${d.reference}`;

    if(d.eventId===eventId){
      await loadGuests();
    }

  }catch(x){
    $("scanStatus").textContent=err(x);
  }
}

$("manualCheck").onclick=()=>resolveScan($("manualScan").value);

$("startScan").onclick=async()=>{
  try{
    if(!window.Html5Qrcode){
      throw Error("Scanner non chargé. Essayez HTTPS et rechargez.");
    }

    scanner=new Html5Qrcode("qr-reader");

    await scanner.start(
      {facingMode:"environment"},
      {fps:10,qrbox:{width:230,height:230}},
      txt=>{
        scanner.stop();
        resolveScan(txt);
      },
      ()=>{}
    );

  }catch(x){
    $("scanStatus").textContent=x.message;
  }
};

$("stopScan").onclick=async()=>{
  if(scanner){
    try{
      await scanner.stop();
    }catch{}
    scanner=null;
  }
};

// ======================================================
// EXPORTATION DU RAPPORT PDF
// ======================================================

$("exportPdf").onclick=async()=>{
  if(!eventId||!window.jspdf){
    say("Rapport indisponible.");
    return;
  }

  const pdf=new window.jspdf.jsPDF({unit:"mm",format:"a4"});
  const green=[7,59,44],gold=[196,160,72];

  pdf.setFillColor(...green);
  pdf.rect(0,0,210,42,"F");

  try{
    const img=new Image();
    img.src="elyoung-nuptia-logo.jpg";

    await new Promise((ok,ko)=>{
      img.onload=ok;
      img.onerror=ko;
    });

    const c=document.createElement("canvas");
    c.width=img.naturalWidth;
    c.height=img.naturalHeight;
    c.getContext("2d").drawImage(img,0,0);

    pdf.addImage(c.toDataURL("image/jpeg"),"JPEG",14,5,52,32);
  }catch{}

  pdf.setTextColor(255,255,255);
  pdf.setFont("helvetica","bold");
  pdf.setFontSize(20);
  pdf.text("ELYOUNG NUPTIA",75,17);

  pdf.setFontSize(11);
  pdf.text("RAPPORT DÉTAILLÉ DE CÉRÉMONIE",75,26);

  pdf.setTextColor(30,55,43);
  pdf.setFontSize(11);
  pdf.setFont("helvetica","normal");

  const details=[
    ["Cérémonie",eventData?.couple||"—"],
    ["Type",eventData?.type||"—"],
    ["Date",eventData?.date||"—"],
    ["Heure",eventData?.time||"—"],
    ["Lieu",eventData?.venue||"—"]
  ];

  let y=52;

  details.forEach(([k,v])=>{
    pdf.setFont("helvetica","bold");
    pdf.text(k+" :",15,y);
    pdf.setFont("helvetica","normal");
    pdf.text(String(v),55,y);
    y+=7;
  });

  const checked=guests.filter(x=>x.status==="checked_in").length;
  const denied=guests.filter(x=>x.status==="denied").length;
  const pending=guests.filter(x=>!x.status||x.status==="pending").length;

  y+=3;

  pdf.setFillColor(239,235,222);
  pdf.rect(14,y-5,182,25,"F");

  pdf.setFont("helvetica","bold");
  pdf.text(`Invitations : ${guests.length}`,18,y+2);
  pdf.text(`Entrées validées : ${checked}`,75,y+2);
  pdf.text(`Accès refusés : ${denied}`,145,y+2);

  pdf.setFont("helvetica","normal");
  pdf.text(`En attente : ${pending}`,18,y+12);

  y+=31;

  const cols=[15,23,75,126,150,174];
  const heads=["N°","Invité","Référence","Cat.","Places","Statut"];

  const drawHeader=()=>{
    pdf.setFillColor(...green);
    pdf.setTextColor(255,255,255);
    pdf.rect(14,y-5,182,9,"F");

    pdf.setFont("helvetica","bold");
    pdf.setFontSize(8);

    heads.forEach((h,i)=>pdf.text(h,cols[i],y));

    y+=9;
    pdf.setTextColor(30,55,43);
    pdf.setFont("helvetica","normal");
  };

  drawHeader();

  guests.forEach((g,i)=>{
    if(y>275){
      pdf.addPage();
      y=20;
      drawHeader();
    }

    pdf.setDrawColor(220,216,204);
    pdf.line(14,y+2,196,y+2);

    pdf.text(String(i+1),cols[0],y);
    pdf.text(pdf.splitTextToSize(String(g.name||"—"),75)[0],cols[1],y);
    pdf.text(String(g.reference||"—").slice(0,18),cols[2],y);
    pdf.text(String(g.category||"STANDARD").slice(0,8),cols[3],y);
    pdf.text(String(1+(g.companions||0)),cols[4],y);
    pdf.text(String(g.status||"pending"),cols[5],y);

    y+=8;
  });

  pdf.setFontSize(8);
  pdf.setTextColor(100);

  pdf.text(
    "ELYOUNG NUPTIA — Rapport généré le "+new Date().toLocaleString("fr-FR"),
    15,
    288
  );

  pdf.save(`ELYOUNG-NUPTIA-rapport-${eventId}.pdf`);
};

// ======================================================
// TABLEAU DE BORD DE L'ADMINISTRATION GÉNÉRALE
// ======================================================

let centralCache={users:[],events:[],invitations:[],rsvps:[],agents:[],logs:[],audit:[],privateInvites:[]};
let centralCurrent="overview";
async function centralFetch(name,coll){
  try{const snap=await getDocs(collection(db,coll));centralCache[name]=snap.docs.map(d=>({id:d.id,...d.data()}));return centralCache[name];}
  catch(e){say("Rubrique non chargée : "+err(e));throw e;}
}
function centralButton(label,action,uid,status){
  return `<button type="button" class="central-action" data-action="${action}" data-uid="${esc(uid)}" data-status="${esc(status||"")}">${label}</button>`;
}
function centralStats(){
  const u=centralCache.users,e=centralCache.events,i=centralCache.invitations,l=centralCache.logs;
  const owners=u.filter(x=>x.role==="owner"),pending=owners.filter(x=>(x.approvalStatus||"approved")==="pending");
  const published=e.filter(x=>x.published===true).length;
  return `<div class="central-stats"><article><b>${u.length}</b><span>Comptes</span></article><article><b>${owners.length}</b><span>Organisateurs</span></article><article><b>${pending.length}</b><span>À valider</span></article><article><b>${e.length}</b><span>Cérémonies</span></article><article><b>${published}</b><span>Publiées</span></article><article><b>${i.length}</b><span>Invitations</span></article><article><b>${l.length}</b><span>Contrôles QR</span></article></div>`;
}
function centralOrganizerRows(){
 const rows=centralCache.users.filter(x=>x.role==="owner");
 return `<div class="scroll"><table><thead><tr><th>Organisateur</th><th>E-mail</th><th>Statut</th><th>Cérémonies</th><th>Invitations</th><th>Actions</th></tr></thead><tbody>${rows.map(x=>{const ev=centralCache.events.filter(y=>y.ownerId===x.uid).length,inv=centralCache.invitations.filter(y=>y.ownerId===x.uid).length,st=x.approvalStatus||"approved";return `<tr><td>${esc(x.name||"Sans nom")}</td><td>${esc(x.email||"—")}</td><td>${esc(st)}</td><td>${ev}</td><td>${inv}</td><td>${centralButton("Ouvrir le dossier","view",x.uid)} ${st==="approved"?centralButton("Suspendre","suspend",x.uid):centralButton("Approuver","approve",x.uid)} ${st==="rejected"||st==="suspended"?centralButton("Réactiver","approve",x.uid):""} ${centralButton("Refuser","reject",x.uid)}</td></tr>`}).join("")||'<tr><td colspan="6">Aucun organisateur.</td></tr>'}</tbody></table></div>`;
}
function centralDossier(uid){
 const o=centralCache.users.find(x=>x.uid===uid);if(!o)return "<p>Organisateur introuvable.</p>";
 const ev=centralCache.events.filter(x=>x.ownerId===uid),inv=centralCache.invitations.filter(x=>x.ownerId===uid),agents=centralCache.agents.filter(x=>x.ownerId===uid),logs=centralCache.logs.filter(x=>ev.some(y=>y.id===x.eventId)),privateInv=centralCache.privateInvites.filter(x=>x.ownerId===uid);
 return `<button type="button" id="backOrganizers">← Retour aux organisateurs</button><h3>Dossier de ${esc(o.name||o.email||uid)}</h3><p><b>E-mail :</b> ${esc(o.email||"—")} · <b>UID :</b> ${esc(uid)}</p><p><b>Statut :</b> ${esc(o.approvalStatus||"approved")} · <b>Téléphone :</b> ${esc(o.phone||"Non renseigné")}</p><div class="central-stats"><article><b>${ev.length}</b><span>Cérémonies</span></article><article><b>${inv.length}</b><span>Invitations</span></article><article><b>${agents.length}</b><span>Agents</span></article><article><b>${logs.length}</b><span>Contrôles QR</span></article></div><h4>Cérémonies</h4><div class="scroll"><table><thead><tr><th>Couple</th><th>Date</th><th>Lieu</th><th>Publication</th></tr></thead><tbody>${ev.map(x=>`<tr><td>${esc(x.couple||"—")}</td><td>${esc(x.date||"—")}</td><td>${esc(x.venue||"—")}</td><td>${x.published?"Publiée":"Brouillon"}</td></tr>`).join("")||'<tr><td colspan="4">Aucune cérémonie</td></tr>'}</tbody></table></div><h4>Invitations STANDARD et VIP</h4><div class="scroll"><table><thead><tr><th>Invité</th><th>Catégorie</th><th>Référence</th><th>Statut</th></tr></thead><tbody>${inv.map(x=>`<tr><td>${esc(x.name||"—")}</td><td>${esc(x.category||"STANDARD")}</td><td>${esc(x.reference||"—")}</td><td>${esc(x.status||"pending")}</td></tr>`).join("")||'<tr><td colspan="4">Aucune invitation</td></tr>'}</tbody></table></div><h4>Coordonnées privées des invités (accès administratif)</h4><div class="scroll"><table><thead><tr><th>Invitation</th><th>Téléphone</th><th>E-mail</th></tr></thead><tbody>${privateInv.map(x=>`<tr><td>${esc(x.invitationId||x.id||"—")}</td><td>${esc(x.phone||"—")}</td><td>${esc(x.email||"—")}</td></tr>`).join("")||'<tr><td colspan="3">Aucune coordonnée privée disponible</td></tr>'}</tbody></table></div><h4>Agents affectés</h4><div class="scroll"><table><thead><tr><th>Nom</th><th>E-mail</th><th>Événement</th><th>État</th></tr></thead><tbody>${agents.map(x=>`<tr><td>${esc(x.agentName||"—")}</td><td>${esc(x.agentEmail||"—")}</td><td>${esc(x.eventId||"—")}</td><td>${x.active?"Actif":"Révoqué"}</td></tr>`).join("")||'<tr><td colspan="4">Aucun agent</td></tr>'}</tbody></table></div>`;
}
function centralRender(module){
 centralCurrent=module;document.querySelectorAll("[data-central]").forEach(b=>b.classList.toggle("active",b.dataset.central===module));
 const root=$("adminStats");
 if(module==="overview")root.innerHTML=centralStats()+`<h3>Activité récente</h3><p>Organisateurs : ${centralCache.users.filter(x=>x.role==="owner").length} · Cérémonies : ${centralCache.events.length} · Invitations : ${centralCache.invitations.length}</p><p>Choisissez une rubrique pour consulter ses informations détaillées.</p>`;
 else if(module==="organizers")root.innerHTML='<h3>Gestion et validation des organisateurs</h3>'+centralOrganizerRows();
 else if(module==="events")root.innerHTML='<h3>Toutes les cérémonies</h3><div class="scroll"><table><thead><tr><th>Cérémonie</th><th>Organisateur UID</th><th>Date</th><th>Lieu</th><th>Publication</th></tr></thead><tbody>'+centralCache.events.map(x=>`<tr><td>${esc(x.couple||"—")}</td><td>${esc(x.ownerId||"—")}</td><td>${esc(x.date||"—")}</td><td>${esc(x.venue||"—")}</td><td>${x.published?"Publiée":"Brouillon"}</td></tr>`).join("")+'</tbody></table></div>';
 else if(module==="invitations")root.innerHTML='<h3>Invitations et réponses RSVP</h3><div class="scroll"><table><thead><tr><th>Invité</th><th>Référence</th><th>Catégorie</th><th>Événement</th><th>Statut invitation</th></tr></thead><tbody>'+centralCache.invitations.map(x=>`<tr><td>${esc(x.name||"—")}</td><td>${esc(x.reference||"—")}</td><td>${esc(x.category||"STANDARD")}</td><td>${esc(x.eventId||"—")}</td><td>${esc(x.status||"pending")}</td></tr>`).join("")+'</tbody></table></div><h3>Réponses RSVP</h3><div class="scroll"><table><thead><tr><th>Invité</th><th>Réponse</th><th>Événement</th></tr></thead><tbody>'+centralCache.rsvps.map(x=>`<tr><td>${esc(x.guestName||"—")}</td><td>${x.attendance==="yes"?"Présent annoncé":"Absent annoncé"}</td><td>${esc(x.eventId||"—")}</td></tr>`).join("")+'</tbody></table></div>';
 else if(module==="agents")root.innerHTML='<h3>Agents et affectations</h3><div class="scroll"><table><thead><tr><th>Nom</th><th>E-mail</th><th>Cérémonie</th><th>Organisateur</th><th>Statut</th></tr></thead><tbody>'+centralCache.agents.map(x=>`<tr><td>${esc(x.agentName||"—")}</td><td>${esc(x.agentEmail||"—")}</td><td>${esc(x.eventId||"—")}</td><td>${esc(x.ownerId||"—")}</td><td>${x.active?"Actif":"Révoqué"}</td></tr>`).join("")+'</tbody></table></div>';
 else if(module==="logs")root.innerHTML='<h3>Historique des contrôles QR</h3><div class="scroll"><table><thead><tr><th>Invité</th><th>Référence</th><th>Agent</th><th>Événement</th><th>Action</th><th>Date</th></tr></thead><tbody>'+centralCache.logs.map(x=>`<tr><td>${esc(x.guestName||"—")}</td><td>${esc(x.reference||"—")}</td><td>${esc(x.agentName||x.agentUid||"—")}</td><td>${esc(x.eventId||"—")}</td><td>${esc(x.action||"—")}</td><td>${x.createdAt?.toDate?x.createdAt.toDate().toLocaleString("fr-FR"):"—"}</td></tr>`).join("")+'</tbody></table></div>';
 else if(module==="audit")root.innerHTML='<h3>Journal des interventions administratives</h3><div class="scroll"><table><thead><tr><th>Action</th><th>Compte concerné</th><th>Motif</th><th>Date</th></tr></thead><tbody>'+centralCache.audit.map(x=>`<tr><td>${esc(x.action||"—")}</td><td>${esc(x.targetUid||"—")}</td><td>${esc(x.reason||"—")}</td><td>${x.createdAt?.toDate?x.createdAt.toDate().toLocaleString("fr-FR"):"—"}</td></tr>`).join("")+'</tbody></table></div>';
}
async function loadAdminDashboard(){
 if(role!=="platformAdmin"||user?.uid!==ADMIN_UID)throw Error("Accès administration non autorisé.");
 const jobs=[ ["users","users"],["events","events"],["invitations","invitations"],["rsvps","rsvps"],["agents","eventAgents"],["logs","checkInLogs"],["audit","adminAuditLogs"],["privateInvites","invitationPrivate"] ];
 const results=await Promise.allSettled(jobs.map(([key,coll])=>centralFetch(key,coll)));
 centralRender("overview");
}
async function centralChange(uid,status){
 if(role!=="platformAdmin"||user?.uid!==ADMIN_UID)throw Error("Action réservée à l'administration centrale.");
 const reason=prompt("Motif de cette décision administrative :");
 if(reason===null)return;
 const target=centralCache.users.find(x=>x.uid===uid);if(!target)throw Error("Compte introuvable.");
 await updateDoc(doc(db,"users",uid),{approvalStatus:status,adminNote:reason,reviewedBy:user.uid,reviewedAt:serverTimestamp()});
 await addDoc(collection(db,"adminAuditLogs"),{action:status,targetUid:uid,targetEmail:target.email||"",reason,adminUid:user.uid,createdAt:serverTimestamp()});
 await centralFetch("users","users");await centralFetch("audit","adminAuditLogs");centralRender("organizers");say("Décision administrative enregistrée.");
}
document.querySelectorAll("[data-central]").forEach(b=>b.addEventListener("click",async()=>{
 const module=b.dataset.central;try{centralRender(module);const mapping={overview:[],organizers:[["users","users"],["events","events"],["invitations","invitations"],["privateInvites","invitationPrivate"]],events:[["events","events"]],invitations:[["invitations","invitations"],["rsvps","rsvps"]],agents:[["agents","eventAgents"]],logs:[["logs","checkInLogs"]],audit:[["audit","adminAuditLogs"]]};await Promise.all((mapping[module]||[]).map(([k,c])=>centralFetch(k,c)));centralRender(module);}catch(e){$("adminStats").innerHTML=`<p class="error">Impossible de charger cette rubrique : ${esc(err(e))}</p><button type="button" id="retryCentral">Réessayer cette rubrique</button>`;$ ("retryCentral").onclick=()=>centralRender(module);}
}));
$("adminStats").addEventListener("click",async e=>{const back=e.target.closest("#backOrganizers");if(back){centralRender("organizers");return;}const b=e.target.closest("[data-action]");if(!b)return;try{if(b.dataset.action==="view"){$("adminStats").innerHTML=centralDossier(b.dataset.uid);return;}await centralChange(b.dataset.uid,b.dataset.action==="approve"?"approved":b.dataset.action==="suspend"?"suspended":"rejected");}catch(x){say(err(x));}});

// ======================================================
// AFFICHAGE PUBLIC DE L'INVITATION
// ======================================================

async function publicInvite(){
  const p=new URLSearchParams(location.search);
  const eid=p.get("event"),gid=p.get("guest");

  if(!eid)return;

  $("publicHeader").classList.add("hidden");
  $("publicView").classList.add("hidden");
  $("adminView").classList.add("hidden");
  $("publicFooter").classList.add("hidden");
  $("public-invite").classList.remove("hidden");

  try{
    const s=await getDoc(doc(db,"publicEvents",eid));

    if(!s.exists()||!s.data().published){
      throw Error("Invitation indisponible.");
    }

    const d=s.data();
    let g=null;

    if(gid){
      const gs=await getDoc(doc(db,"publicInvitations",gid));

      if(!gs.exists()||gs.data().eventId!==eid){
        throw Error("Invitation individuelle introuvable.");
      }

      g=gs.data();
    }

    $("publicCard").className="invite premium-public";
    $("publicCard").innerHTML=invitationMarkup(d,{publicMode:true,guest:g});

    if(g){
      $("rsvpForm").elements.guestName.value=g.name;
      $("rsvpForm").elements.guestName.readOnly=true;
    }else{
      $("rsvpForm").querySelector("button").disabled=true;
      $("rsvpStatus").textContent="La confirmation de présence nécessite votre invitation personnelle.";
    }

    $("rsvpForm").onsubmit=async e=>{
      e.preventDefault();

      const f=e.currentTarget;

      try{
        await addDoc(collection(db,"rsvps"),{
          eventId:eid,
          invitationId:gid||"",
          guestName:f.elements.guestName.value.trim(),
          attendance:f.elements.attendance.value,
          createdAt:serverTimestamp()
        });

        $("rsvpStatus").textContent="Merci, réponse enregistrée.";

      }catch(x){
        $("rsvpStatus").textContent=err(x);
      }
    };

  }catch(x){
    $("publicCard").textContent=x.message;
  }
}

publicInvite();
