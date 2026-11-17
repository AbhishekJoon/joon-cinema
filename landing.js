import { readProfile, saveDraftEmail } from "./session.js";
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
