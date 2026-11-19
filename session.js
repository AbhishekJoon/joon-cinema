const profileKey = "netflix-clone.demo-profile.v1";
const draftKey = "netflix-clone.email-draft";
export const validEmail = (email) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
export function readProfile() {
  try {
    const profile = JSON.parse(sessionStorage.getItem(profileKey));
    return profile &&
      typeof profile.email === "string" &&
      validEmail(profile.email)
      ? profile
      : null;
  } catch {
    return null;
  }
}
export function beginSession(email) {
  email = email.trim();
  if (!validEmail(email))
    return { ok: false, error: "Enter a valid email address to continue." };
  try {
    sessionStorage.setItem(profileKey, JSON.stringify({ email }));
    sessionStorage.removeItem(draftKey);
    return { ok: true };
  } catch {
    return {
      ok: false,
      error:
        "Your browser is blocking session storage. Allow storage for this site to continue.",
    };
  }
}
export function saveDraftEmail(email) {
  try {
    sessionStorage.setItem(draftKey, email.trim());
  } catch {
    /* The sign-in form still works. */
  }
}
export function readDraftEmail() {
  try {
    return sessionStorage.getItem(draftKey) || "";
  } catch {
    return "";
  }
}
export function requireProfile() {
  const profile = readProfile();
  if (!profile) {
    document.documentElement.dataset.session = "pending";
    location.replace(
      catalogDestination().replace("watch-free.html", "infopage.html"),
    );
  } else document.documentElement.dataset.session = "ready";
  return profile;
}
export function signOut() {
  try {
    sessionStorage.removeItem(profileKey);
    sessionStorage.removeItem("watch-free.tmdb-token");
    sessionStorage.removeItem(draftKey);
  } catch {
    /* No stored profile can be read when storage is blocked. */
  }
  location.replace("index.html");
}

export function catalogDestination(
  movie = new URLSearchParams(location.search).get("movie") || "",
) {
  const title = String(movie).trim().slice(0, 200);
  return (
    "watch-free.html" + (title ? "?movie=" + encodeURIComponent(title) : "")
  );
}
