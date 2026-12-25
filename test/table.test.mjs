import test from "node:test";
import assert from "node:assert/strict";
import { balance, missed, Table, TalkOver, trimRepeat } from "../lib/table.js";

test("a turn goes hold, signing, speak, reply, listen", () => {
  const t = new Table("Maya");
  for (const s of ["hold", "signing", "speak", "reply", "listen"]) t.go(s);
  assert.equal(t.state, "listen");
  assert.throws(() => t.go("speak"));
  t.go("hold").go("listen");
});

test("overlapping recordings do not repeat words", () => {
  assert.equal(trimRepeat("so we drove all the way to", "the way to Buffalo and back"), "Buffalo and back");
  assert.equal(trimRepeat("hello", "goodbye now"), "goodbye now");
  assert.equal(trimRepeat("we went home.", "We went home"), "");
  const t = new Table();
  t.hear("we went home.");
  assert.equal(t.hear("We went home"), null);
  assert.equal(t.lines.length, 1);
});

test("missed keeps what was said to the signer, then open questions, in order", () => {
  let now = 0;
  const t = new Table("Maya", () => ++now);
  t.hear("Grandpa bought another boat. It leaks.");
  t.hear("Maya, are you coming on Sunday?");
  t.hear("Pass the rice. Who is driving? I can take three people.");
  const m = missed(t.lines, "Maya");
  assert.deepEqual(m.map((x) => x.text), ["Maya, are you coming on Sunday?", "Who is driving?", "I can take three people."]);
  assert.equal(m[0].toYou, true);
  assert.deepEqual(missed(t.lines, "Maya", { since: 99 }), []);
  assert.deepEqual(missed([], "Maya"), []);
});

test("every missed line is a sentence that was really said", () => {
  const t = new Table("Al");
  t.hear("Also the car broke. Ask Al! He knows.");
  const said = t.lines.map((l) => l.text).join(" ");
  const m = missed(t.lines, "Al");
  assert.ok(m.every((x) => said.includes(x.text)));
  assert.equal(m.filter((x) => x.toYou).length, 1);
});

test("talking over a signer trips only when it goes on", () => {
  const t = new TalkOver();
  assert.equal(t.sample(0.2, 0), false);
  assert.equal(t.sample(0.01, 300), false);
  assert.equal(t.sample(0.2, 500), false);
  assert.equal(t.sample(0.2, 1600), true);
  assert.equal(t.sample(0.2, 2000), false);
  const u = new TalkOver();
  u.sample(0.2, 0); u.sample(0.01, 600);
  assert.equal(u.sample(0.2, 1700), false);
});

test("turns are counted by change of speaker", () => {
  const t = new Table("Maya");
  t.hear("One two."); t.hear("Three four."); t.sign("Me too."); t.hear("Great stuff.");
  assert.deepEqual(t.turns, { table: 2, signer: 1 });
  assert.equal(balance(t.turns), "1 signed turn, 2 spoken.");
  assert.match(balance({ table: 6, signer: 0 }), /not left room/);
});
