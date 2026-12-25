import { KEY, BASE } from "./config.js";
import { SignSpeak } from "./lib/signspeak.js";
import { Gate, readLink } from "./lib/gate.js";
import { $, el, explain, playBlob, say, showClip } from "./lib/ui.js";
import { openCamera, closeCamera, record } from "./lib/camera.js";
import { Listener } from "./lib/listen.js";
import { balance, missed, Table, TalkOver } from "./lib/table.js";

const REPLY_MS = 8000;
const DINNER = [
  ["default-female", "Grandpa bought another boat, and it already leaks."],
  ["default-male", "Maya, are you coming with us on Sunday?"],
  ["default-female", "Can you pass the rice, please? Who can drive us on Sunday?"],
];
const SAMPLE_TURN = "Yes! I will come Sunday, and I can drive. But I refuse to get in that boat.";

let editing = false, api, table, listener, over, stopRec = null, demo = false, lastSeen = 0, words = "", replyTimer, sampleClip = null;

// ---- the gate: a publishable key and the person's consent come before any call ----
const gate = new Gate(sessionStorage, KEY);
const KEY_HELP = {
  secret: "That is a secret key. Hold the Table refuses secret keys. Please use a publishable key (it starts with s8k_pk_).",
  unknown: "That does not look like a Sign-Speak publishable key. It should start with s8k_pk_.",
};
// A judging link carries a key after "#k=". Keep it for this tab and take it out of the address bar at once.
const link = readLink(location.hash);
let keyProblem = "";
if (link.key) {
  history.replaceState(null, "", location.pathname + location.search + link.rest);
  keyProblem = KEY_HELP[gate.offer(link.key)] ?? "";
}
function show(id) {
  for (const s of ["nokey", "consent", "setup"]) $(s).hidden = s !== id;
  $("withdraw").hidden = id !== "setup";
  scrollTo(0, 0);
  $(id).querySelector("h2").focus({ preventScroll: true });
}
function route() {
  api = null;
  if (!gate.key) { $("keyerror").textContent = keyProblem; return show("nokey"); }
  if (!gate.agreed) return show("consent");
  api = new SignSpeak({ key: gate.key, base: BASE, fetch: gate.guard((...a) => fetch(...a)) });
  show("setup");
}
$("keyform").onsubmit = (e) => { e.preventDefault(); keyProblem = KEY_HELP[gate.offer($("key").value)] ?? ""; $("key").value = ""; route(); };
$("consentform").onsubmit = (e) => { e.preventDefault(); if (!$("consentagree").checked) return; gate.agree(); route(); };
$("withdraw").onclick = () => { if (table) leave(); gate.withdraw(); $("consentagree").checked = false; route(); };

$("start").onsubmit = async (e) => {
  e.preventDefault();
  open($("name").value.trim(), false);
  try {
    listener = new Listener({ onClip: hear, onLevel: level });
    await listener.start();
  } catch (err) { leave(); say(explain(err), true); }
};
$("sample").onclick = async () => {
  open("Maya", true);
  const mine = table;
  makeSample();
  try {
    for (const [voice, text] of DINNER) {
      const sound = await api.speak(text, { voice });
      if (mine !== table || table.state !== "listen") return;
      await Promise.all([playBlob(sound), hear(sound)]);
    }
    if (mine === table && table.state === "listen") say("Now press “What did I miss?” or “My turn”.");
  } catch (err) { say(explain(err), true); }
};
// The sample answer is signed by an avatar. It is made while the dinner plays, and read as soon as it is there.
function makeSample() {
  sampleClip = api.sign(SAMPLE_TURN, { avatar: "default-female" }).then((made) => ({ url: made.output.url, reading: null }));
  sampleClip.catch(() => {});
}
function open(name, isDemo) {
  table = new Table(name); demo = isDemo; lastSeen = 0; over = new TalkOver();
  editing = false; $("setup").hidden = true; $("withdraw").hidden = true; $("table").hidden = false; draw(); scrollTo(0, 0);
}
function leave() {
  stopRec?.(); listener?.stop(); listener = null; clearInterval(replyTimer); closeCamera($("cam")); table = null;
  $("clip").pause(); $("table").hidden = true; say(""); show("setup");
}
$("leave").onclick = leave;

async function hear(blob) {
  const mine = table;
  try {
    const { text } = await api.hear(blob, { hint: `Family dinner conversation. ${table.signer} is at the table.` });
    if (mine === table && text?.trim() && table.hear(text)) draw();
  } catch (err) { say(explain(err), true); }
}
function level(rms, t) {
  if (table?.state !== "signing" || !over.sample(rms, t)) return;
  $("ring").classList.add("over"); $("banner").textContent = `Still ${table.signer}’s turn`;
  setTimeout(() => { $("ring").classList.remove("over"); if (table?.state === "signing") draw(); }, 1600);
}

function draw() {
  const s = table.state, n = table.signer;
  $("table").dataset.state = s;
  $("banner").textContent = { listen: table.lines.length ? "" : "Listening to the table", hold: `Hold on. ${n} has something to say`, signing: `${n} is signing`, speak: words ? "" : `Reading ${n}’s signing`, reply: `Answer ${n}` }[s];
  $("lines").hidden = s !== "listen";
  $("lines").replaceChildren(...table.lines.slice(-3).map((l) => el("li", { className: l.who, textContent: l.who === "signer" ? `${n}: ${l.text}` : l.text })));
  $("mine").hidden = !["speak", "reply"].includes(s) || !words || editing; $("mine").textContent = words;
  $("fixform").hidden = !editing;
  $("timer").hidden = s !== "reply";
  $("turn").hidden = !["listen", "reply"].includes(s); $("miss").hidden = s !== "listen";
  $("done").hidden = s !== "signing"; $("sayit").hidden = $("fix").hidden = $("retry").hidden = s !== "speak" || !words || editing;
  $("cancel").hidden = !["hold", "signing", "speak"].includes(s);
  $("cam").hidden = s !== "signing" || demo; $("clip").hidden = !demo || !(s === "signing" || (s === "speak" && !words));
  $("balance").textContent = balance(table.turns);
}

$("turn").onclick = async () => {
  clearInterval(replyTimer); listener?.pause(); words = ""; say("");
  const mine = table;
  table.go("hold"); draw(); navigator.vibrate?.(200);
  // The table hears it and sees it.
  const call = api.speak(`Hold on. ${table.signer} has something to say.`).then(playBlob).catch(() => {});
  await Promise.race([call, new Promise((r) => setTimeout(r, 4000))]);
  if (mine === table && table.state === "hold") signNow();
};
$("retry").onclick = () => { words = ""; table.state = "hold"; if (demo) makeSample(); signNow(); };
// The software can read a phrase wrong. The signer can put it right before anyone hears it.
$("fix").onclick = () => { editing = true; $("fixed").value = words; draw(); $("fixed").focus(); };
$("fixform").onsubmit = (e) => { e.preventDefault(); words = $("fixed").value.trim() || words; editing = false; draw(); $("sayit").focus(); };

async function signNow() {
  const mine = table;
  let file;
  try {
    table.go("signing"); draw();
    let reading;
    if (demo) {
      say("An avatar is signing this sample. It can take half a minute to make.");
      const made = await sampleClip;
      if (mine !== table || table.state !== "signing") return;
      say(""); $("clip").loop = false; showClip($("clip"), made.url);
      made.reading ??= api.readSigning(made.url, { model: "iris.5.glance" });
      made.reading.catch(() => {});
      await new Promise((r) => { stopRec = r; $("clip").onended = r; });
      reading = made.reading;
    } else {
      const stream = await openCamera($("cam"));
      if (mine !== table || table.state !== "signing") return closeCamera($("cam"));
      const rec = record(stream, { maxMs: 45000 });
      stopRec = rec.stop;
      const blob = await rec.done;
      closeCamera($("cam"));
      if (mine !== table || table.state !== "signing") return;
      table.go("speak"); draw();
      file = await api.upload(blob); reading = api.readSigning(file.id, { model: "iris.5.glance" });
    }
    stopRec = null;
    if (mine !== table || !["signing", "speak"].includes(table.state)) return;
    if (table.state === "signing") { table.go("speak"); draw(); }
    if (demo) { $("clip").loop = true; $("clip").play().catch(() => {}); }
    say("The words can take half a minute. They come to you first.");
    const { text } = await reading;
    if (mine !== table || table.state !== "speak") return;
    if (!text?.trim()) throw new Error("No signing was found. Press “My turn” to try again.");
    // Nothing is said out loud until the signer agrees with the words.
    words = text.trim(); $("clip").pause(); say("Only you decide. Nothing is said out loud until you press “Say it”."); draw(); $("sayit").focus();
  } catch (err) {
    if (mine === table) { back(); if (demo) makeSample(); say(explain(err), true); }
  } finally {
    stopRec = null;
    if (file) api.deleteFile(file.id).catch(() => {});
  }
}
$("done").onclick = () => stopRec?.();
function back() { closeCamera($("cam")); $("clip").pause(); editing = false; words = ""; if (table.state !== "listen") table.go("listen"); listener?.resume(); draw(); }
$("cancel").onclick = () => { const stop = stopRec; stopRec = null; back(); say(""); stop?.(); };

$("sayit").onclick = async () => {
  const mine = table;
  say(""); $("sayit").disabled = $("fix").disabled = $("retry").disabled = true;
  try { await playBlob(await api.speak(words)); } catch (err) { say(explain(err), true); }
  $("sayit").disabled = $("fix").disabled = $("retry").disabled = false;
  if (mine !== table || table.state !== "speak") return;
  table.sign(words); table.go("reply"); draw(); listener?.resume();
  const until = Date.now() + REPLY_MS;
  replyTimer = setInterval(() => {
    const left = until - Date.now();
    $("timer").firstElementChild.style.width = `${Math.max(0, (left / REPLY_MS) * 100)}%`;
    if (left <= 0) { clearInterval(replyTimer); if (mine === table && table.state === "reply") { words = ""; table.go("listen"); draw(); } }
  }, 100);
};

$("miss").onclick = async () => {
  const picked = missed(table.lines, table.signer, { since: lastSeen });
  lastSeen = Date.now();
  $("recap").hidden = true;
  $("recaplines").replaceChildren(...(picked.length ? picked : [{ text: "Nothing new since you last looked." }]).map((p) =>
    el("li", {}, ...(p.toYou ? [el("b", { textContent: "To you: " })] : []), p.text)));
  $("missed").showModal();
  if (!picked.length) return;
  say("Making the signed version. This can take half a minute.");
  try {
    const url = (await api.sign(picked.map((p) => p.text).join(" "))).output.url;
    showClip($("recap"), url); $("recap").hidden = false; say("");
  } catch (err) { say(explain(err), true); }
};
$("closemiss").onclick = () => $("missed").close();

route();
