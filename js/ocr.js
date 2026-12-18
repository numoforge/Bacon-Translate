// Image translation (OCR) — added feature.
// The photo is read entirely on the user's device with Tesseract.js,
// lazy-loaded from CDN only when this feature is first used, so the
// initial page stays light. The photo is never uploaded to our server
// (there is none). Only the extracted text is translated, through the
// same translation flow as typed text.
const $ = (id) => document.getElementById(id);
const btn = $("imageBtn"), file = $("imageFile"), preview = $("imagePreview"),
  img = $("imageThumb"), status = $("imageStatus"), input = $("input");

// Map the app's source-language codes to Tesseract language data.
const TESS = {
  en: "eng", id: "ind", ms: "msa", es: "spa", fr: "fra", de: "deu", it: "ita",
  pt: "por", nl: "nld", ru: "rus", uk: "ukr", pl: "pol", tr: "tur", ar: "ara",
  fa: "fas", ur: "urd", hi: "hin", bn: "ben", ta: "tam", te: "tel", th: "tha",
  vi: "vie", ja: "jpn", ko: "kor", "zh-CN": "chi_sim", "zh-TW": "chi_tra",
};
function ocrLang() {
  let src = "auto";
  try { src = JSON.parse(localStorage.getItem("bacon.prefs.v1") || "{}").src || "auto"; } catch {}
  const base = String(src).split("-")[0];
  return TESS[src] || TESS[base] || "eng+ind"; // fallback: English + Indonesian
}

let loading = null;
function loadTesseract() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
    s.onload = () => resolve(window.Tesseract);
    s.onerror = () => { loading = null; reject(new Error("load")); };
    document.head.append(s);
  });
  return loading;
}

function setStatus(msg, busy) {
  status.textContent = msg;
  status.classList.toggle("busy", !!busy);
}

btn.addEventListener("click", () => file.click());
file.addEventListener("change", async () => {
  const f = file.files?.[0];
  file.value = "";
  if (!f) return;
  if (!f.type.startsWith("image/")) return setStatus("That file is not an image. Please choose a photo.");
  const url = URL.createObjectURL(f);
  img.src = url; img.hidden = false; preview.classList.add("show");
  btn.disabled = true;
  setStatus("Reading text from your photo…", true);
  try {
    const Tesseract = await loadTesseract();
    const { data } = await Tesseract.recognize(f, ocrLang(), {
      logger: (m) => { if (m.status === "recognizing text") setStatus(`Reading text… ${Math.round(m.progress * 100)}%`, true); },
    });
    const text = (data.text || "").trim();
    if (!text) { setStatus("No readable text found in that photo. Try a clearer, closer image."); return; }
    setStatus("Text found — translating…");
    input.value = text;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    const instant = $("instant");
    if (!instant.checked) $("translateBtn").click();
    setTimeout(() => setStatus(""), 2500);
  } catch {
    setStatus("Couldn't read that photo. Check your connection (the OCR engine loads once) and try again.");
  } finally {
    btn.disabled = false;
    URL.revokeObjectURL(url);
  }
});
