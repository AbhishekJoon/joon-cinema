import { readProfile, readDraftEmail, beginSession } from "./session.js";
if (readProfile()) location.replace("watch-free.html");
const email = document.querySelector("#email");
const error = document.querySelector("#sign-in-error");
email.value = readDraftEmail();
document.querySelector("#email-sign-in").addEventListener("submit", (event) => {
  event.preventDefault();
  const result = beginSession(email.value);
  if (!result.ok) {
    error.textContent = result.error;
    error.hidden = false;
    email.setAttribute("aria-invalid", "true");
    email.focus();
    return;
  }
  email.removeAttribute("aria-invalid");
  location.assign("watch-free.html");
});
email.addEventListener("input", () => {
  error.hidden = true;
  email.removeAttribute("aria-invalid");
});
