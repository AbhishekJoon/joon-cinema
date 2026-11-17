export const defaultRegions = [
  "IN",
  "US",
  "GB",
  "CA",
  "AU",
  "FR",
  "DE",
  "IT",
  "ES",
  "JP",
  "KR",
  "NL",
];
const regionNames = new Intl.DisplayNames(["en"], { type: "region" });
const languageNames = new Intl.DisplayNames(["en"], { type: "language" });
export const countryLabel = (code) =>
  code === "SU" ? "Soviet Union (historic)" : regionNames.of(code) || code;
export const languageLabel = (code) =>
  !code
    ? "Not confirmed"
    : code === "zxx"
      ? "No dialogue"
      : languageNames.of(code) || code;
