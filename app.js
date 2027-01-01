document.addEventListener("DOMContentLoaded", () => {
  const type = document.getElementById("type");
  const form = document.getElementById("event-form");
  const result = document.getElementById("result");
  document.getElementById("year").textContent = new Date().getFullYear();

  document.querySelectorAll("[data-type]").forEach((card) => {
    card.addEventListener("click", () => {
      type.value = card.dataset.type;
      document.getElementById("creer").scrollIntoView({ behavior: "smooth" });
    });
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const names = document.getElementById("names").value.trim();
    if (!type.value || !names) {
      result.textContent = "Veuillez choisir le type de cérémonie et indiquer le ou les noms.";
      return;
    }
    const date = document.getElementById("date").value || "À confirmer";
    const time = document.getElementById("time").value || "À confirmer";
    const hall = document.getElementById("hall").value.trim() || "À confirmer";
    const address = document.getElementById("address").value.trim() || "À confirmer";
    result.textContent = `Aperçu préparé : ${type.value} — ${names}. Date : ${date}. Heure : ${time}. Salle : ${hall}. Adresse : ${address}. Cette V1 est une première maquette : les données ne sont pas encore enregistrées ni envoyées.`;
  });
});