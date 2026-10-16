# OR.sim — Anesthesia OR Simulator (multi-user)

A real-time operating-room simulator. Vital signs, drug pharmacology, airway
interventions, scenarios. Now with **multi-user sessions over Socket.IO** so
you can share a link and run a sim with other clinicians live.

---

## Run locally

```bash
npm ci
cp .env.example .env     # then fill in the values (see below)
npm run server           # Express + Socket.IO + Vite dev middleware
```

Open http://localhost:3000 — that's room `main`. Open another browser tab to
the same URL and you'll see them sharing the same patient state in real time.

`.env` needs the `VITE_FIREBASE_*` values for your Firebase project, and
`ANTHROPIC_API_KEY` if you want AI scenario generation (used by the server
only — never put it in a `VITE_` variable, those are bundled into the browser).
**Never commit `.env`.**

Other commands: `npm test` (unit tests), `npm run build` (type-check + production
build), `npm start` (serve the built app in production mode).

To use a different room, add `?room=anything` to the URL:

```
http://localhost:3000/?room=trauma-bay-1
http://localhost:3000/?room=trauma-bay-1&name=Dr.Smith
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
npm start                                  # runs on :3000
# in another terminal:
npx localtunnel --port 3000
# or:  ngrok http 3000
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

## reCAPTCHA and App Check

The site uses a score-based (invisible) reCAPTCHA Enterprise key,
`6Lc7Y98tAAAAAFNEj1NizuEczVh2K4197Lt0awcm`, in two ways:

1. **Protected actions.** Sign-in (`LOGIN`), creating a group (`CREATE_GROUP`),
   joining one (`JOIN_GROUP`) and looking up an invite code (`INVITE_LOOKUP`)
   each fetch a fresh token in the browser (`src/lib/recaptcha.ts`). The token
   goes to `POST /api/recaptcha/assess` (`server/recaptcha.ts`). The server asks
   Google whether it is valid, whether it was issued for that action, and
   whether its score is at least `RECAPTCHA_MIN_SCORE`. A request that fails
   is stopped with a "couldn't confirm this came from a person" message.
2. **Firebase App Check.** The same key backs App Check (`src/lib/firebase.ts`).
   Once enforcement is on, Firestore and Auth refuse requests that don't come
   from this site. The rules control who may read what; App Check controls
   which clients may ask at all.

### Setup

1. **Key domains.** In Google Cloud console → Security → reCAPTCHA → the key,
   list the domains the app is served from (`or-sim.onrender.com`). Don't add
   `localhost`: anyone could then run a copy of the site locally and get
   tokens App Check accepts. For local development, see below.
2. **API key for the server.** In Google Cloud console → APIs & Services →
   Credentials, create an API key. Use the project that owns the reCAPTCHA
   key. Restrict the API key to the **reCAPTCHA Enterprise API**.
3. **Render environment.** Set these variables on the service:

   | Variable | Value |
   | --- | --- |
   | `RECAPTCHA_PROJECT_ID` | the Google Cloud project ID that owns the key |
   | `RECAPTCHA_API_KEY` | the API key from step 2 |
   | `RECAPTCHA_MIN_SCORE` | optional, `0`–`1`, default `0.5` |
   | `RECAPTCHA_DAILY_BUDGET` | optional, most assessments per UTC day, default `250` (see below) |
   | `RECAPTCHA_FAIL_CLOSED` | optional, `true` to refuse protected actions when no assessment can be made |
   | `TRUST_PROXY_HOPS` | optional, proxies in front of the server; default `3` on Render, `0` elsewhere |

   Until the first two are set, the server skips assessments, logs that once,
   and lets everything through.
4. **App Check.** In Firebase console → App Check → Apps → the web app, register
   **reCAPTCHA Enterprise** with the same site key. Leave enforcement off for a
   few days and watch the request metrics. When nearly all traffic shows as
   verified, enforce it for **Cloud Firestore** and **Authentication**.

### Failure behaviour

Google's verdict refuses an action: a token it judges invalid, made for
another action, or low-scoring. So does retrying: an address Google refused in
the last minute stays refused while it's over the rate limit. Anything else
lets the action through rather than lock people out:

- the script is blocked, or the part it loads from gstatic.com fails (actions
  carry on at once once the browser reports the failure; a load that just
  hangs costs 8 seconds the first time and about none after that);
- the server is unreachable (`npm run dev` without `server.ts`), slow (10
  seconds), or not configured;
- Google doesn't answer;
- an address has used its 10 assessments a minute or 30 a day (a class on one
  hospital Wi-Fi shares an address);
- the server's daily budget is used up.

With `RECAPTCHA_FAIL_CLOSED=true` the first four refuse the action instead.
The message says it isn't a verdict on the person. The budget never refuses
everyone, since any client could use it up.

### Cost and quota

Anyone can send tokens to the endpoint, and every assessment counts. Google
gives 10,000 free assessments a month. App Check also creates assessments,
each time a visitor's App Check token is refreshed (about hourly).

`RECAPTCHA_DAILY_BUDGET` is only a soft cap. It is counted in the server's
memory, so it starts again when the server restarts. On Render's free plan
that happens after every idle spin-down and every deploy. The real limits
belong in Google Cloud:

- Set a billing budget alert on the project.
- If you want a hard ceiling, lower the reCAPTCHA Enterprise API's request
  quota in Google Cloud console → IAM & Admin → Quotas.
- Enable billing before turning on App Check enforcement. Without it, running
  out of free assessments shuts out every visitor until the month ends.

If App Check is on but reCAPTCHA never finishes loading, App Check gives up
after 8 seconds and requests go without a token. That changes nothing until
enforcement is on. After that, those visitors can't use groups.

### Local development

- Leave `RECAPTCHA_PROJECT_ID` / `RECAPTCHA_API_KEY` unset locally. Tokens from
  a domain that isn't on the key don't pass, and an unconfigured server allows
  everything.
- `VITE_APPCHECK=off` in `.env.local` turns App Check off in the browser. That
  works until enforcement is on. After that, Firestore refuses local requests
  unless they carry a debug token.
- To use a debug token, set `VITE_APPCHECK_DEBUG_TOKEN=true` once and copy the
  token the browser console prints. Register it in Firebase console → App Check
  → Manage debug tokens, then put that token in `VITE_APPCHECK_DEBUG_TOKEN`.
  Never use a debug token in production builds.

Google's floating badge is hidden (`src/index.css`). The "Protected by
reCAPTCHA" notice on the sign-in and group dialogs gives the attribution Google
requires instead.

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
