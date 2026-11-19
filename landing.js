import { readProfile, saveDraftEmail, catalogDestination } from "./session.js";
const signIn = document.querySelector("#navbuttonbr");
if (readProfile()) {
  signIn.href = "watch-free.html";
  signIn.textContent = "Browse movies";
}
for (const form of document.querySelectorAll("[data-email-entry]")) {
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    saveDraftEmail(form.querySelector("input").value);
    location.assign("infopage.html");
  });
}

for (const link of document.querySelectorAll("[data-catalog-link]")) {
  const destination = catalogDestination(link.dataset.film || "");
  link.href = readProfile()
    ? destination
    : destination.replace("watch-free.html", "infopage.html");
}
