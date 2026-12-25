export const $ = (id) => document.getElementById(id);
export const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids);
  return n;
};
export function say(text, bad = false) {
  $("status").textContent = text;
  $("status").classList.toggle("bad", bad);
}
export function explain(err) {
  if (err.name === "NotAllowedError") return "The camera or microphone is blocked. Allow it in your browser, or try the sample.";
  if (err.name === "NotFoundError") return "No camera or microphone was found. Try the sample.";
  if (err.code === "invalid_api_key") return "Sign-Speak did not accept this key.";
  if (err.code === "quota_exceeded" || err.code === "insufficient_credits") return "This demo has used up its Sign-Speak credit.";
  return err.message || "Something went wrong. Please try again.";
}
// Generated clips arrive without a video content type, so the page names the type itself.
export function showClip(video, url) {
  video.replaceChildren(el("source", { src: url, type: "video/mp4" }));
  video.load();
}
export async function playBlob(blob) {
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  try {
    await audio.play();
    await new Promise((r) => { audio.onended = audio.onerror = r; });
  } catch { /* Sound blocked. Everything is also on the screen. */ } finally { URL.revokeObjectURL(url); }
}
