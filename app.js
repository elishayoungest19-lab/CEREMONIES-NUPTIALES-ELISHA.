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

    await loadEvents();

    if(role==="platformAdmin"){
      $("adminPanel").classList.remove("hidden");
      await loadAdminDashboard();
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

async function loadEvents(){
  if(role==="platformAdmin"){
    const s=await getDocs(collection(db,"events"));
    events=s.docs.map(d=>({id:d.id,...d.data()}));
  }else{
    const own=await getDocs(query(collection(db,"events"),where("ownerId","==",user.uid)));
    const owned=own.docs.map(d=>({id:d.id,...d.data()}));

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
        ${guest?`<div class="premium-guest">Invitation personnelle · ${esc(guest.name)} · ${1+(Number(guest.companions)||0)} place(s)</div>`:''}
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
      reference:data.reference,
      published:true
    });

    f.reset();
    await loadGuests();

    const url=guestLink(ref.id);
    const msg=`Bonjour ${data.name}, voici votre invitation : ${url}`;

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
      <td>${1+(g.companions||0)}</td>
      <td>${g.status}</td>
      <td>
        <button data-copy="${g.id}">Lien</button>
        <button data-qr="${g.id}">QR</button>
        <button data-validate="${g.id}">Valider</button>
        <button data-deny="${g.id}">Refuser</button>
      </td>
    </tr>
  `).join("")||'<tr><td colspan="5">Aucun invité.</td></tr>';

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

  if(!eventId)return;

  const f=e.currentTarget;
  const uid=f.elements.uid.value.trim();

  try{
    if(uid===user.uid){
      throw Error("Vous ne pouvez pas vous affecter comme agent.");
    }

    await setDoc(doc(db,"eventAgents",`${eventId}_${uid}`),{
      eventId,
      ownerId:user.uid,
      agentUid:uid,
      agentName:f.elements.name.value.trim(),
      active:true,
      createdAt:serverTimestamp()
    });

    f.reset();
    await loadAgents();
    say("Agent affecté.");

  }catch(x){
    say(err(x));
  }
};

async function loadAgents(){
  if(!eventId||role==="agent")return;

  try{
    const s=await getDocs(query(
      collection(db,"eventAgents"),
      where("eventId","==",eventId),
      where("ownerId","==",user.uid)
    ));

    $("agentRows").innerHTML=s.docs.map(d=>`
      <p>
        ${esc(d.data().agentName)} — ${esc(d.data().agentUid)}
        <button data-remove="${d.id}">Retirer</button>
      </p>
    `).join("")||"Aucun agent affecté.";

    $("agentRows").querySelectorAll("[data-remove]").forEach(b=>{
      b.onclick=async()=>{
        await updateDoc(doc(db,"eventAgents",b.dataset.remove),{
          active:false
        });
        await loadAgents();
      };
    });

  }catch(x){
    $("agentRows").textContent=err(x);
  }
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
      throw Error("Invitation déjà utilisée ou refusée.");
    }

    const reason="Contrôle QR";

    await runTransaction(db,async tx=>{
      const ref=doc(db,"invitations",id);
      const fresh=await tx.get(ref);

      if(!fresh.exists()||fresh.data().status!=="pending"){
        throw Error("Invitation déjà traitée.");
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
        action:"checked_in",
        reason,
        createdAt:serverTimestamp()
      });
    });

    $("scanStatus").textContent=`Entrée validée : ${d.name}`;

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

  const cols=[15,25,105,130,155,180];
  const heads=["N°","Invité","Référence","Places","Statut"];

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
    pdf.text(String(g.reference||"—").slice(0,22),cols[2],y);
    pdf.text(String(1+(g.companions||0)),cols[3],y);
    pdf.text(String(g.status||"pending"),cols[4],y);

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

async function loadAdminDashboard(){
  try{
    const [us,ev,logs]=await Promise.all([
      getDocs(collection(db,"users")),
      getDocs(collection(db,"events")),
      getDocs(collection(db,"checkInLogs"))
    ]);

    const owners=us.docs.filter(d=>d.data().role==="owner");
    const published=ev.docs.filter(d=>d.data().published===true);

    const invitations=await getDocs(collection(db,"invitations"));

    const counts={};

    ev.docs.forEach(d=>{
      const oid=d.data().ownerId;
      counts[oid]=(counts[oid]||0)+1;
    });

    const guestCounts={};

    invitations.docs.forEach(d=>{
      const oid=d.data().ownerId;
      guestCounts[oid]=(guestCounts[oid]||0)+1;
    });

    const ownerRows=owners.map(d=>{
      const x=d.data(),uid=d.id;

      return `
        <tr>
          <td>${esc(x.name||x.displayName||"Nom non renseigné")}</td>
          <td>${esc(x.email||"E-mail non renseigné")}</td>
          <td>${counts[uid]||0}</td>
          <td>${guestCounts[uid]||0}</td>
          <td><span class="status-pill">Organisateur</span></td>
        </tr>
      `;
    }).join("");

    const eventRows=ev.docs.map(d=>{
      const x=d.data();
      const owner=owners.find(o=>o.id===x.ownerId)?.data()||{};

      return `
        <tr>
          <td>${esc(x.couple||"—")}</td>
          <td>${esc(owner.name||owner.email||x.ownerId||"—")}</td>
          <td>${esc(x.date||"—")}</td>
          <td>${x.published?"Publiée":"Brouillon"}</td>
        </tr>
      `;
    }).join("");

    $("adminStats").innerHTML=`
      <div class="stats">
        <div><b>${us.size}</b><small>Comptes enregistrés</small></div>
        <div><b>${owners.length}</b><small>Organisateurs</small></div>
        <div><b>${ev.size}</b><small>Cérémonies</small></div>
        <div><b>${published.length}</b><small>Cérémonies publiées</small></div>
        <div><b>${logs.size}</b><small>Contrôles journalisés</small></div>
      </div>

      <h3>Gestion des organisateurs</h3>

      <div class="scroll">
        <table>
          <thead>
            <tr>
              <th>Nom</th>
              <th>E-mail</th>
              <th>Cérémonies</th>
              <th>Invitations</th>
              <th>Rôle</th>
            </tr>
          </thead>

          <tbody>
            ${ownerRows||'<tr><td colspan="5">Aucun organisateur enregistré.</td></tr>'}
          </tbody>
        </table>
      </div>

      <h3>Toutes les cérémonies</h3>

      <div class="scroll">
        <table>
          <thead>
            <tr>
              <th>Cérémonie</th>
              <th>Organisateur</th>
              <th>Date</th>
              <th>Publication</th>
            </tr>
          </thead>

          <tbody>
            ${eventRows||'<tr><td colspan="4">Aucune cérémonie.</td></tr>'}
          </tbody>
        </table>
      </div>
    `;

  }catch(e){
    $("adminStats").textContent=err(e);
  }
}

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
