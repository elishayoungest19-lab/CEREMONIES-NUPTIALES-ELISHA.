
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  updateProfile,
  signOut
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  collection,
  addDoc,
  getDocs,
  query,
  where,
  serverTimestamp,
  runTransaction,
  updateDoc
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// CONFIGURATION FIREBASE
const firebaseConfig = {
  apiKey: "AIzaSyCL4kU_O03lT94msaFOwl31fpxDqk9ADrE",
  authDomain: "ceremonies-nuptiales-elisha.firebaseapp.com",
  projectId: "ceremonies-nuptiales-elisha",
  storageBucket: "ceremonies-nuptiales-elisha.firebasestorage.app",
  messagingSenderId: "239431871919",
  appId: "1:239431871919:web:40b118b8535cdf15e0135a",
  measurementId: "G-K5J051ENM4"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const $ = id => document.getElementById(id);

let currentUser = null;
let currentEvent = null;
let currentEventId = null;
let theme = "emerald";
let isSignup = true;
let localPhotos = [];

const toast = msg => {
  $("toast").textContent = msg;
  $("toast").classList.add("show");
  setTimeout(() => $("toast").classList.remove("show"), 3000);
};

const esc = s =>
  String(s ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));

const authDialog = $("authDialog");

function openAuth(signup) {
  isSignup = signup;
  $("authTitle").textContent = signup ? "Créer mon compte" : "Connexion";
  $("authSubmit").textContent = signup ? "Créer mon compte" : "Se connecter";
  $("switchAuth").textContent = signup
    ? "Déjà inscrit ? Se connecter"
    : "Nouveau ici ? Créer un compte";

  $("authForm").elements.name.closest("label").classList.toggle("hidden", !signup);
  $("authForm").elements.password.autocomplete =
    signup ? "new-password" : "current-password";

  $("authStatus").textContent = "";
  authDialog.showModal();
}

["loginOpen", "loginOpen2"].forEach(id =>
  $(id).onclick = () => openAuth(false)
);

["signupOpen", "signupOpen2", "heroSignup"].forEach(id =>
  $(id).onclick = () => openAuth(true)
);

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

      if (name) {
        await updateProfile(cred.user, { displayName: name });
      }

      await setDoc(doc(db, "users", cred.user.uid), {
        uid: cred.user.uid,
        name,
        email,
        role: "owner",
        createdAt: serverTimestamp()
      });
    } else {
      await signInWithEmailAndPassword(auth, email, password);
    }

    authDialog.close();
    f.reset();
    toast("Connexion réussie.");

  } catch (err) {
    $("authStatus").textContent = humanError(err);
  }

  $("authSubmit").disabled = false;
};

function humanError(e) {
  const m = e?.code || "";

  return ({
    "auth/email-already-in-use": "Cette adresse e-mail possède déjà un compte.",
    "auth/invalid-email": "Adresse e-mail invalide.",
    "auth/weak-password": "Choisissez un mot de passe d'au moins 8 caractères.",
    "auth/invalid-credential": "Adresse e-mail ou mot de passe incorrect.",
    "auth/too-many-requests": "Trop de tentatives. Réessayez plus tard.",
    "permission-denied": "Accès refusé par les règles Firestore."
  })[m] || e.message || "Une erreur est survenue.";
}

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
    const q = query(
      collection(db, "events"),
      where("ownerId", "==", currentUser.uid)
    );

    const snap = await getDocs(q);
    $("eventCount").textContent = snap.size;

    if (snap.size) {
      const ev = snap.docs.sort(
        (a, b) =>
          (b.data().createdAt?.seconds || 0) -
          (a.data().createdAt?.seconds || 0)
      )[0];

      currentEvent = ev.data();
      currentEventId = ev.id;

      fillEvent(currentEvent);
      await loadGuests();

    } else {
      currentEvent = null;
      currentEventId = null;

      $("guestRows").innerHTML =
        '<tr><td colspan="5">Créez votre première cérémonie.</td></tr>';

      $("guestCount").textContent = "0";
      $("checkedCount").textContent = "0";
    }

  } catch (e) {
    toast(humanError(e));
  }
}

function fillEvent(e) {
  const f = $("eventForm");

  ["couple", "type", "date", "time", "venue", "message"].forEach(k => {
    if (f.elements[k]) f.elements[k].value = e[k] || "";
  });

  refreshPreview();
}

$("eventForm").onsubmit = async e => {
  e.preventDefault();

  if (!currentUser) return;

  const f = e.currentTarget;
  const data = Object.fromEntries(new FormData(f));

  const payload = {
    ...data,
    ownerId: currentUser.uid,
    updatedAt: serverTimestamp()
  };

  try {
    if (currentEventId) {
      await updateDoc(doc(db, "events", currentEventId), payload);
    } else {
      const ref = await addDoc(collection(db, "events"), {
        ...payload,
        createdAt: serverTimestamp(),
        published: false
      });

      currentEventId = ref.id;
    }

    currentEvent = { ...currentEvent, ...payload };
    $("eventCount").textContent = "1";

    refreshPreview();
    toast("Cérémonie enregistrée.");

  } catch (err) {
    toast(humanError(err));
  }
};

function refreshPreview() {
  const f = $("eventForm");

  $("previewCouple").textContent =
    f.elements.couple.value || "Vos prénoms ici";

  $("previewType").textContent =
    f.elements.type.value || "Votre célébration";

  $("previewDate").textContent =
    `${f.elements.date.value || "Date à définir"} · ${f.elements.time.value || "Heure à définir"}`;

  $("previewVenue").textContent =
    f.elements.venue.value || "Lieu à préciser";

  $("previewMessage").textContent = f.elements.message.value;

  $("previewCover").textContent =
    $("coverText").value || "Vous êtes cordialement invités";

  $("invitationPreview").className = `invitation-card theme-${theme}`;
}

$("refreshPreview").onclick = refreshPreview;

document.querySelectorAll(".template").forEach(b => {
  b.onclick = () => {
    document.querySelectorAll(".template").forEach(x =>
      x.classList.remove("selected")
    );

    b.classList.add("selected");
    theme = b.dataset.theme;
    $("designColor").value = theme;

    refreshPreview();
  };
});

document.querySelectorAll(".tab").forEach(b => {
  b.onclick = () => {
    document.querySelectorAll(".tab").forEach(x =>
      x.classList.remove("active")
    );

    document.querySelectorAll(".tab-pane").forEach(x =>
      x.classList.add("hidden")
    );

    b.classList.add("active");
    $(b.dataset.tab).classList.remove("hidden");
  };
});

$("designColor").onchange = e => {
  theme = e.target.value;
  refreshPreview();
};

$("coverText").oninput = refreshPreview;

$("applyAssist").onclick = () => {
  const m = $("mood").value;

  theme = m.includes("Romance")
    ? "burgundy"
    : m.includes("royal")
      ? "navy"
      : "emerald";

  $("designColor").value = theme;

  document.querySelectorAll(".template").forEach(x =>
    x.classList.toggle("selected", x.dataset.theme === theme)
  );

  refreshPreview();
  toast("Composition appliquée. Vous pouvez la modifier.");
};

$("photoFiles").onchange = e => {
  localPhotos = [];

  [...e.target.files].slice(0, 12).forEach(file => {
    if (!file.type.startsWith("image/")) return;
    localPhotos.push(URL.createObjectURL(file));
  });

  $("photoPreview").innerHTML = localPhotos
    .map(src => `<img src="${src}" alt="Photo sélectionnée">`)
    .join("");

  if (localPhotos.length) {
    toast(`${localPhotos.length} photo(s) ajoutée(s) à l'aperçu local.`);
  }
};

$("publishBtn").onclick = async () => {
  if (!currentUser || !currentEventId) {
    $("publishStatus").textContent =
      "Connectez-vous et enregistrez d'abord votre cérémonie.";
    return;
  }

  try {
    const f = $("eventForm");

    const publicData = {
      eventId: currentEventId,
      ownerId: currentUser.uid,
      couple: f.elements.couple.value,
      type: f.elements.type.value,
      date: f.elements.date.value,
      time: f.elements.time.value,
      venue: f.elements.venue.value,
      message: f.elements.message.value,
      theme,
      coverText: $("coverText").value || "",
      published: true,
      updatedAt: serverTimestamp()
    };

    await setDoc(doc(db, "publicEvents", currentEventId), publicData);

    await updateDoc(doc(db, "events", currentEventId), {
      published: true,
      theme,
      coverText: publicData.coverText,
      publishedAt: serverTimestamp()
    });

    currentEvent = { ...currentEvent, ...publicData };

    $("publishStatus").textContent =
      "Cérémonie publiée. Ajoutez vos invités pour créer leurs invitations individuelles.";

    toast("Invitation publiée.");

  } catch (e) {
    $("publishStatus").textContent = humanError(e);
  }
};

$("guestForm").onsubmit = async e => {
  e.preventDefault();

  if (!currentUser || !currentEventId) {
    toast("Enregistrez d'abord votre cérémonie.");
    return;
  }

  const f = e.currentTarget;
  const name = f.elements.name.value.trim();
  const phone = f.elements.phone.value.trim();

  const companions = Math.max(
    0,
    Math.min(10, Number(f.elements.companions.value) || 0)
  );

  const ref =
    "CNE-" +
    crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();

  try {
    const docRef = await addDoc(collection(db, "invitations"), {
      ownerId: currentUser.uid,
      eventId: currentEventId,
      name,
      phone,
      companions,
      reference: ref,
      status: "pending",
      createdAt: serverTimestamp()
    });

    f.reset();
    await loadGuests();

    const link =
      `${location.origin}${location.pathname}?event=${encodeURIComponent(currentEventId)}&guest=${encodeURIComponent(docRef.id)}`;

    toast("Invitation individuelle créée.");

    if (navigator.share) {
      try {
        await navigator.share({
          title: "Invitation",
          text: `Invitation de ${currentEvent.couple || "la cérémonie"}`,
          url: link
        });
      } catch {}
    }

  } catch (err) {
    toast(humanError(err));
  }
};

async function loadGuests() {
  if (!currentEventId) return;

  const snap = await getDocs(
    query(
      collection(db, "invitations"),
      where("eventId", "==", currentEventId),
      where("ownerId", "==", currentUser.uid)
    )
  );

  $("guestCount").textContent = snap.size;

  $("checkedCount").textContent =
    snap.docs.filter(d => d.data().status === "checked_in").length;

  $("guestRows").innerHTML = snap.docs.map(d => {
    const x = d.data();

    return `
      <tr>
        <td>${esc(x.name)}</td>
        <td>${esc(x.reference)}</td>
        <td>${1 + (x.companions || 0)}</td>
        <td>${x.status === "checked_in" ? "Arrivée enregistrée" : "En attente"}</td>
        <td>
          <button class="link-button" data-copy="${d.id}">Copier le lien</button>
          <button class="link-button" data-qr="${d.id}">Afficher QR</button>
          <button class="link-button" data-check="${d.id}">Valider entrée</button>
        </td>
      </tr>
    `;
  }).join("") || '<tr><td colspan="5">Aucun invité pour le moment.</td></tr>';

  document.querySelectorAll("[data-copy]").forEach(b => {
    b.onclick = () => {
      const link =
        `${location.origin}${location.pathname}?event=${encodeURIComponent(currentEventId)}&guest=${encodeURIComponent(b.dataset.copy)}`;

      navigator.clipboard?.writeText(link);
      toast("Lien individuel copié.");
    };
  });

  document.querySelectorAll("[data-qr]").forEach(b => {
    b.onclick = () => {
      const link =
        `${location.origin}${location.pathname}?event=${encodeURIComponent(currentEventId)}&guest=${encodeURIComponent(b.dataset.qr)}`;

      const box = document.createElement("div");
      box.className = "qr-modal";

      box.innerHTML = `
        <div class="qr-modal-card">
          <button class="qr-close">Fermer</button>
          <h3>QR Code individuel</h3>
          <div class="qr-image"></div>
          <p>Présentez ce code à la réception.</p>
        </div>
      `;

      $("toast").after(box);

      if (window.QRCode) {
        new QRCode(box.querySelector(".qr-image"), {
          text: link,
          width: 190,
          height: 190
        });
      }

      box.querySelector(".qr-close").onclick = () => box.remove();
    };
  });

  document.querySelectorAll("[data-check]").forEach(b => {
    b.onclick = () => checkIn(b.dataset.check);
  });
}

async function checkIn(id) {
  try {
    await runTransaction(db, async tx => {
      const r = doc(db, "invitations", id);
      const s = await tx.get(r);

      if (!s.exists()) throw Error("Invitation introuvable.");

      if (s.data().ownerId !== currentUser.uid) {
        throw Error("Cette invitation ne vous appartient pas.");
      }

      if (s.data().status === "checked_in") {
        throw Error("Cette invitation a déjà été utilisée.");
      }

      tx.update(r, {
        status: "checked_in",
        checkedInAt: serverTimestamp()
      });
    });

    toast("Entrée validée.");
    await loadGuests();

  } catch (e) {
    toast(e.message || humanError(e));
  }
}

async function loadPublicInvite() {
  const params = new URLSearchParams(location.search);
  const eventId = params.get("event");
  const guestId = params.get("guest");

  if (!eventId) return;

  try {
    const snap = await getDoc(doc(db, "publicEvents", eventId));

    if (!snap.exists() || !snap.data().published) {
      throw Error("Cette invitation n'est pas disponible.");
    }

    const d = snap.data();

    $("public-invite").classList.remove("hidden");

    $("publicCard").innerHTML = `
      <div class="inv-top">✧ CÉRÉMONIE ✧</div>
      <p>${esc(d.coverText || "Vous êtes cordialement invités")}</p>
      <h2>${esc(d.couple)}</h2>
      <div class="preview-rule">✦ ✧ ✦</div>
      <p>${esc(d.type)}</p>
      <p>${esc(d.date)} · ${esc(d.time)}</p>
      <p>${esc(d.venue)}</p>
      <p>${esc(d.message || "Nous serions honorés de votre présence.")}</p>
      <div id="guestQr" class="qr-placeholder"></div>
      <p>${guestId ? "Invitation individuelle" : "Invitation numérique"}</p>
      <small>Invitation numérique CNE</small>
    `;

    $("publicCard").className =
      `invitation-card theme-${d.theme || "emerald"}`;

    if (guestId && window.QRCode) {
      new QRCode($("guestQr"), {
        text: location.href,
        width: 110,
        height: 110
      });
    }

    $("rsvpForm").onsubmit = async e => {
      e.preventDefault();

      const f = e.currentTarget;

      try {
        await addDoc(collection(db, "rsvps"), {
          invitationId: guestId || "",
          eventId,
          guestName: f.elements.guestName.value.trim(),
          attendance: f.elements.attendance.value,
          createdAt: serverTimestamp()
        });

        $("rsvpStatus").textContent =
          "Merci, votre réponse a été enregistrée.";

      } catch (err) {
        $("rsvpStatus").textContent = humanError(err);
      }
    };

  } catch (e) {
    $("public-invite").classList.remove("hidden");
    $("publicCard").textContent = e.message;
  }
}

loadPublicInvite();
