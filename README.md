# Hold the Table

Captions help you follow dinner. This helps you break in.

Hold the Table is a phone screen for the middle of the table, for a Deaf signer and the hearing people around them. It was built for the IRIS 5 Hackathon. It runs in the browser, with no build step and no server of its own. Every language step is done by the Sign-Speak API.

## Try it

**Judges:** open the prototype link in the submission form. It ends in `#k=...`. That is a publishable key with a credit cap, made only for judging. The page keeps the key for that tab and takes it out of the address bar.

1. Read the first screen and agree. Nothing is sent to Sign-Speak before that.
2. Press **Try a sample dinner** with the sound on. Three lines are spoken and captioned.
3. Press **What did I miss?** It shows the question that was put to Maya first, and an avatar signs what she missed.
4. Press **My turn**. The phone asks the table to hold on, and an avatar signs Maya's answer. IRIS 5 reads it. That can take half a minute.
5. Check the words. Press **Say it** and the phone speaks them, or use **Fix the words** first. Then the table has a few seconds to answer.

With a camera and a microphone, type a name and press **Put it on the table** instead.

Opened without a key, the page only says what it is and offers a field for your own publishable key. The deployed page carries no key, so it is not a public service.

## Run it yourself

You need Node 20 or newer and a Sign-Speak **publishable** key (`s8k_pk_...`).

```
npm test        # 12 unit tests, no network
npm start       # serves this folder at http://localhost:8080
```

Then open `http://localhost:8080/#k=YOUR_PUBLISHABLE_KEY`, or open the page and paste the key into the field. There is no build step and the app has no dependencies. `npm start` uses `npx http-server` to serve the files. Any static host will do.

`config.js` ships with an empty key on purpose. Secret keys (`s8k_sk_`) are refused by the code, because they do not belong in a browser.

## How it works

| Step | Code | Sign-Speak API |
|---|---|---|
| Consent comes first. A wrapper around `fetch` rejects every call until the person has agreed, and again after they withdraw. | `lib/gate.js` | none |
| The table talks. Short overlapping recordings become captions. Silent ones are thrown away on the phone. | `lib/listen.js` | `POST /audio/transcriptions` with `asr.1` |
| "What did I miss?" picks up to three sentences that were really said, with anything said to the signer first, and signs them. | `missed` in `lib/table.js` | `POST /sign/generations` with `slg.3.md` |
| "My turn" asks the table to hold on, out loud and in color. | `app.js` | `POST /audio/speech` with `tts.1` |
| The person signs. The phone measures how loud the room is and flashes if people keep talking. That sound is measured, not sent. | `TalkOver` in `lib/table.js` | none |
| The recording is uploaded, read and deleted. | `lib/signspeak.js` | `POST /files`, `POST /sign/translations` with `iris.5.glance`, `DELETE /files/{id}` |
| The signer checks the words, and can fix them or sign again. Only then does the phone say them. | `app.js` | `POST /audio/speech` |
| The table gets a few seconds to answer, and a line at the bottom counts signed and spoken turns. | `lib/table.js` | none |

The sample needs no camera and no microphone. The spoken lines come from `/audio/speech`, and `/sign/generations` makes a clip of an avatar signing Maya's answer. That clip is read through its link, the same way a recording is read through its file id.

The two "in ASL" clips on the page (`signs/`) were also made with `/sign/generations`. `signs/readback.json` holds the text that was signed and what two IRIS 5 models read back from each clip. The written text on the page is the full version.

## What has been checked

- `npm test` covers the consent gate, the key rules, the order of a turn, the sentence picker, the talk-over alert and the turn count.
- The whole flow was run against the live API in Chrome on a desktop, by script: the sample, and the camera and microphone path with a video file and a sound file fed in. That video showed avatar signing, not a person.

Not checked yet: phones, Safari and Firefox, screen readers, a real dinner table, and use by Deaf signers. The last two matter most.

## Privacy

- During dinner, the voices around the phone go to Sign-Speak to be captioned, with the name you typed as a spelling hint.
- While someone signs, the room's sound is only measured on the phone.
- The video of a turn goes to Sign-Speak to be read. The app asks Sign-Speak to delete it as soon as it has been read.
- Hold the Table has no server and keeps nothing. Your agreement and the key last for one browser tab.
- Sign-Speak's terms let it use what it receives to run and improve its services, including to train its AI. The first screen says so before anything is sent.

## Limits

- Reading a turn takes time, often 20 to 40 seconds. The table has to wait, and that is part of the idea.
- The software can read a sentence wrong. In our tests a sentence signed without a time word came back in the past tense. That is why the signer sees the words first.
- Captions do not say who is speaking.
- The talk-over alert measures loudness, so a dropped pan can trip it.
- Everyone at the table should know the phone is listening. The app asks for that before it starts.
- Hold the Table is for family talk. It is not an interpreter, and it is not for medical, legal, financial or emergency matters.

The signing avatars, the voices and the models are Sign-Speak's.
