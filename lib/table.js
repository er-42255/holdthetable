// The rules of the table. No screen code here.

export const ROLES = { LISTEN: "listen", HOLD: "hold", SIGNING: "signing", SPEAK: "speak", REPLY: "reply" };
const NEXT = { listen: ["hold"], hold: ["signing", "listen"], signing: ["speak", "listen"], speak: ["reply", "listen"], reply: ["listen", "hold"] };

export class Table {
  constructor(signer = "", now = () => Date.now()) {
    this.signer = signer; this.now = now; this.state = ROLES.LISTEN; this.lines = []; this.interruptions = 0; this.id = 0;
  }
  go(state) {
    if (!NEXT[this.state].includes(state)) throw new Error(`Cannot go from ${this.state} to ${state}.`);
    this.state = state;
    return this;
  }
  hear(text) {
    const kept = trimRepeat(this.lines.filter((l) => l.who === "table").at(-1)?.text ?? "", text);
    if (!kept) return null;
    const line = { id: ++this.id, who: "table", text: kept, at: this.now() };
    this.lines.push(line);
    return line;
  }
  sign(text) {
    const line = { id: ++this.id, who: "signer", text: text.trim(), at: this.now() };
    this.lines.push(line);
    return line;
  }
  get turns() {
    const t = { table: 0, signer: 0 };
    let last = null;
    for (const l of this.lines) { if (l.who !== last) t[l.who]++; last = l.who; }
    return t;
  }
}

// Recordings overlap by a second or so. Drop the words that were already heard.
export function trimRepeat(before, text) {
  const clean = (w) => w.toLowerCase().replace(/[^a-z0-9']/g, "");
  const a = before.split(/\s+/).filter(Boolean);
  const b = text.trim().split(/\s+/).filter(Boolean);
  for (let n = Math.min(a.length, b.length, 12); n >= 2; n--) {
    if (a.slice(-n).every((w, i) => clean(w) === clean(b[i]))) return b.slice(n).join(" ");
  }
  return b.join(" ");
}

const sentences = (lines) =>
  lines.flatMap((l) => (l.text.match(/[^.!?]+[.!?]*/g) ?? []).map((s) => ({ text: s.trim(), at: l.at, id: l.id }))).filter((s) => s.text);

// "What did I miss?" picks real sentences. It never rewrites or invents one.
// Order of interest: said to the signer, a question still open, then the newest talk.
export function missed(lines, signer, { since = 0, max = 3 } = {}) {
  const all = sentences(lines.filter((l) => l.who === "table" && l.at >= since));
  const name = signer.trim() && new RegExp(`\\b${signer.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
  const scored = all.map((s, i) => ({
    ...s, i,
    toYou: Boolean(name && name.test(s.text)),
    question: s.text.endsWith("?"),
    short: s.text.split(/\s+/).length < 3,
  }));
  const rank = (s) => (s.toYou ? 100 : 0) + (s.question ? 20 : 0) - (s.short ? 30 : 0) + (10 * (s.i + 1)) / (all.length || 1);
  return scored.sort((a, b) => rank(b) - rank(a)).slice(0, max).sort((a, b) => a.i - b.i)
    .map(({ text, toYou, question }) => ({ text, toYou, question }));
}

// Loudness is measured on the device while someone signs. Talking over them for a moment is normal; carrying on is not.
export class TalkOver {
  constructor({ level = 0.06, holdMs = 1500, restMs = 4000 } = {}) { Object.assign(this, { level, holdMs, restMs, since: null, quietAt: 0, last: -Infinity }); }
  sample(rms, t) {
    if (rms < this.level) {
      // Speech has gaps. Only a real pause clears the clock.
      if (this.since !== null && t - this.quietAt > 400) this.since = null;
      return false;
    }
    this.quietAt = t;
    this.since ??= t;
    if (t - this.since >= this.holdMs && t - this.last >= this.restMs) { this.last = t; return true; }
    return false;
  }
}

export function balance({ table, signer }) {
  if (!table && !signer) return "No turns yet.";
  const t = `${signer} signed ${signer === 1 ? "turn" : "turns"}, ${table} spoken`;
  return table >= 6 && signer === 0 ? `${t}. The table has not left room yet.` : `${t}.`;
}
