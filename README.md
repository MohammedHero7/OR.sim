# OR.sim — Anesthesia OR Simulator (multi-user)

A real-time operating-room simulator. Vital signs, drug pharmacology, airway
interventions, scenarios. Now with **multi-user sessions over Socket.IO** so
you can share a link and run a sim with other clinicians live.

---

## Run locally

```bash
npm ci

# Two terminals (or one with the combined script):
npm run build


Open http://localhost:5173 — that's room `main`. Open another browser tab to
the same URL and you'll see them sharing the same patient state in real time.

To use a different room, add `?room=anything` to the URL:

```
http://localhost:5173/?room=trauma-bay-1
http://localhost:5173/?room=trauma-bay-1&name=Dr.Smith
```

Everyone with the same `room=` value sees and controls the same patient.
The first browser to open a room becomes the **host** (runs the physiology
engine). Other browsers are **viewers** — their actions (give meds,
intubate, etc.) get forwarded to the host, who applies them; the resulting
state ticks back to everyone.

---

## Sharing the link with anyone (deploy online)

You need to host the Node server somewhere that supports websockets. The app
is self-contained: in production the same Node process serves both the
built React app *and* the Socket.IO endpoint, so deploy is one service.

### Option A — Render.com (free tier works)

1. Push this folder to a GitHub repo.
2. https://render.com → **New → Web Service** → connect the repo.
3. Settings:
   - **Build command:** `npm install && npm run build`
   - **Start command:** `npm start`
   - **Environment:** add `NODE_ENV = production`
4. Deploy. You'll get a URL like `https://or-sim.onrender.com`.
5. Send `https://or-sim.onrender.com/?room=ward1` to whoever you want.

### Option B — Railway / Fly.io / Heroku

Same recipe — build with `npm run build`, start with `npm start`, set
`NODE_ENV=production`. Anything that runs Node + websockets works.

### Option C — quick public tunnel (no deploy, for testing)

```bash
npm run build
NODE_ENV=production node server/index.js   # runs on :3001
# in another terminal:
npx localtunnel --port 3001
# or:  ngrok http 3001
```

You'll get a public URL — share `<url>/?room=foo`. Closes when you stop the
tunnel; not for permanent use.

---

## Groups, invites and Firestore rules

Groups, invite links, cases, custom scenarios and case attempts live in
Firestore, and **who can see what is decided by [`firestore.rules`](firestore.rules)**.
Changing that file does nothing until it is deployed:

```bash
npm i -g firebase-tools
firebase login
firebase deploy --only firestore        # rules + indexes, for the database in firebase.json
```

Or paste `firestore.rules` into Firebase console → Firestore → (database
`ai-studio-…`) → Rules → Publish.

How sharing works:

- Creating a group also writes `invites/{CODE}`. Anyone holding the code can
  read that one document (it only holds the group and owner names), which is
  how the link / "Join with a code" finds the group. Invites can't be listed.
- Joining writes your member record (the rules check the invite code) and an
  entry in `users/{you}/groups`, so the group shows up on every device you sign
  in on.
- Only members and the owner can read a group and its cases, roster and custom
  scenarios. Members record their own case attempts; the owner sees everyone's.
- Groups created before invite documents existed (8-character codes) get one
  automatically the next time their owner opens the Groups page. New groups get
  9-character codes, so nobody can create a group that claims an older group's
  code in the meantime.
- **Reset invite link** (owner, in the invite dialog) replaces the code; the old
  link stops working at once and existing members stay in. Retired codes are
  kept as "revoked", never freed, so nobody can re-use one to catch old links.
- Scenarios that only reached the owner's browser (a save that couldn't be
  shared) are listed on the group page with **Share with the group** /
  **Discard** — never uploaded silently.
- Deleting a group leaves a tombstone, so its id can never be re-created by
  someone else to take over the roster and attempts it leaves behind.

If people see *"Invite codes can't be checked yet: the app's database security
rules are out of date"*, the rules above haven't been deployed to the database
the app uses yet.

## Editing the patient avatar

The avatar is hand-drawn SVG in
[`src/components/patient/PatientAvatar.tsx`](src/components/patient/PatientAvatar.tsx).
There's an EDIT GUIDE comment block at the top of that file explaining how
SVG coordinates work. Each anatomical region is tagged in the JSX with a
comment like `{/* [BODY-PART: HEAD] ... */}` — search the file for
`[BODY-PART:` to jump between sections (HEAD, EYES, NOSE, MOUTH, HAIR,
NECK, TORSO, CHEST, ARMS, PILLOW, BED).

Quick recipe:

| Want to                | Edit                                                   |
| ---------------------- | ------------------------------------------------------ |
| Make head bigger       | `[BODY-PART: HEAD]` — increase `rx` (width) and `ry` (height) |
| Move eyes apart        | `[BODY-PART: EYES]` — change `cx` of both eye groups   |
| Change skin tone       | `skinGrad` `<radialGradient>` (`baseR/G/B` in JS)      |
| Different hairstyle    | `[BODY-PART: HAIR]` — replace the `<ellipse>` + `<path>` |
| Replace the whole body | Paste your own SVG inside `<svg viewBox="0 0 180 300">` keeping the viewBox the same |

The colours (skin, lips) are computed from `cyanosis`, `pallor`, `flushing`
in `patientState` — don't hard-code them or you'll lose the live colour
response when the patient desaturates / shocks / flushes.

---

## Vital-sign rounding fix

Display vitals (HR, BP, SpO₂, RR, BIS) are integer-rounded in
[`src/engine/physiologyEngine.ts`](src/engine/physiologyEngine.ts) at the
end of every tick, so you no longer see `100.35535` on the monitor.

---

## Architecture

```
┌─────────────────┐  socket.io   ┌──────────────────┐
│  Browser (host) │◄────────────►│                  │
│  - runs engine  │              │  Node server     │
│  - emits state  │              │  - rooms         │
└─────────────────┘              │  - relays state  │
                                 │  - relays actions│
┌─────────────────┐  socket.io   │  - serves /dist  │
│ Browser (viewer)│◄────────────►│    in production │
│  - receives     │              │                  │
│    state        │              └──────────────────┘
│  - emits action │                         ▲
└─────────────────┘                         │
                                            │  HTTP (same origin in prod)
                                            ▼
                                      Static React app
```

- One Socket.IO **room** = one shared OR.
- One client per room is the **host** (drives the 1 Hz physiology tick).
- Viewers' UI actions emit `action` events; the host receives them and
  applies them locally; the resulting state broadcasts back to all peers.
- Late joiners get the current snapshot via the `snapshot` event.

---

## Optional Supabase backend

The original Supabase logging code is left intact in
[`src/lib/supabase.ts`](src/lib/supabase.ts). Set `VITE_SUPABASE_URL` and
`VITE_SUPABASE_ANON_KEY` in a `.env` file if you want session/action logs
persisted server-side. The app works fine without it — Socket.IO handles
the real-time multi-user side independently.
