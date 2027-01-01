document.addEventListener("DOMContentLoaded", () => {
  const $ = (id) => document.getElementById(id);
  const STORAGE_KEY = "cne_v2_demo_guests";
  let guests = loadGuests();
  let stream = null;
  let scanTimer = null;

  function loadGuests(){ try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"); } catch { return []; } }
  function save(){ localStorage.setItem(STORAGE_KEY, JSON.stringify(guests)); render(); }
  function escapeHtml(s){ return String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
  function totalAllowed(g){ return 1 + Number(g.companions || 0); }
  function render(){
    $("total-guests").textContent = guests.length;
    $("total-allowed").textContent = guests.reduce((n,g)=>n+totalAllowed(g),0);
    $("total-arrived").textContent = guests.reduce((n,g)=>n+(g.checkedIn ? totalAllowed(g) : 0),0);
    const body = $("guest-list");
    if(!guests.length){ body.innerHTML = '<tr><td colspan="5">Aucune invitation créée pour le moment.</td></tr>'; return; }
    body.innerHTML = guests.map(g => `<tr><td>${escapeHtml(g.name)}</td><td>${escapeHtml(g.category)}</td><td>${g.companions}</td><td>${escapeHtml(g.code)}</td><td class="${g.checkedIn?'status-in':'status-out'}">${g.checkedIn?'Arrivée enregistrée':'En attente'}</td></tr>`).join("");
  }
  function makeCode(){ return "CNE-" + Math.random().toString(36).slice(2,8).toUpperCase(); }
  function createQR(g){
    const box = $("qr-code"); box.innerHTML = "";
    if(typeof QRCode === "undefined"){ box.textContent = "QR indisponible : vérifiez la connexion Internet puis rechargez la page."; return; }
    const payload = JSON.stringify({v:1,code:g.code});
    new QRCode(box,{text:payload,width:170,height:170,colorDark:"#075b3b",colorLight:"#fffdf8",correctLevel:QRCode.CorrectLevel.M});
  }
  $("guest-form").addEventListener("submit", e => {
    e.preventDefault();
    const g = {id:Date.now().toString(36),code:makeCode(),name:$("guest-name").value.trim(),phone:$("guest-phone").value.trim(),category:$("guest-category").value,companions:Number($("guest-companions").value),checkedIn:false,createdAt:new Date().toISOString()};
    if(!g.name || !Number.isInteger(g.companions) || g.companions<0 || g.companions>10) return;
    guests.push(g); save(); $("new-invitation").hidden=false; createQR(g);
    $("qr-summary").textContent = `${g.name} · ${g.category} · ${g.companions} accompagnateur(s) autorisé(s) · Référence ${g.code}`;
    $("guest-form").reset(); $("guest-companions").value="0";
  });
  $("print-invite").addEventListener("click",()=>window.print());
  function checkIn(raw){
    const result=$("checkin-result"); let code=raw.trim();
    try { const parsed=JSON.parse(code); if(parsed && parsed.code) code=parsed.code; } catch {}
    const guest=guests.find(g=>g.code.toUpperCase()===code.toUpperCase());
    if(!guest){result.className="checkin-result bad";result.textContent="Invitation introuvable. Vérifiez le QR Code ou la référence.";return;}
    if(guest.checkedIn){result.className="checkin-result bad";result.textContent=`ACCÈS DÉJÀ UTILISÉ — ${guest.name}. Cette invitation a déjà été enregistrée.`;return;}
    guest.checkedIn=true;guest.checkedAt=new Date().toISOString();save();
    result.className="checkin-result ok";result.textContent=`ACCÈS AUTORISÉ — ${guest.name}. ${totalAllowed(guest)} personne(s) autorisée(s), accompagnateurs compris. Arrivée enregistrée.`;
  }
  $("verify-code").addEventListener("click",()=>checkIn($("manual-code").value));
  $("start-scan").addEventListener("click",async()=>{
    const video=$("camera");
    if(!("BarcodeDetector" in window)){ $("checkin-result").className="checkin-result bad";$("checkin-result").textContent="Ce navigateur ne prend pas en charge le scan QR par caméra. Utilisez la référence manuelle.";return; }
    try{
      const detector=new BarcodeDetector({formats:["qr_code"]});
      stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:"environment"},audio:false});
      video.srcObject=stream;video.hidden=false;await video.play();
      const scan=async()=>{ if(!stream)return; try{const codes=await detector.detect(video);if(codes.length){checkIn(codes[0].rawValue);stopCamera();return;}}catch{} scanTimer=setTimeout(scan,450); };
      scan();
    }catch(err){$("checkin-result").className="checkin-result bad";$("checkin-result").textContent="Caméra inaccessible. Autorisez la caméra ou utilisez la référence manuelle.";}
  });
  function stopCamera(){if(scanTimer)clearTimeout(scanTimer);if(stream){stream.getTracks().forEach(t=>t.stop());stream=null;} $("camera").hidden=true;}
  $("stop-scan").addEventListener("click",stopCamera);
  $("clear-demo").addEventListener("click",()=>{if(confirm("Effacer toutes les invitations de démonstration enregistrées sur cet appareil ?")){guests=[];save();$("new-invitation").hidden=true;$("checkin-result").textContent="";}});
  document.querySelectorAll("[data-type]").forEach(card=>card.addEventListener("click",()=>document.getElementById("gestion").scrollIntoView({behavior:"smooth"})));
  $("year").textContent=new Date().getFullYear();render();
});