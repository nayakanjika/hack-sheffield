# Cubicle

**Unscramble your post.**

Photograph a confusing letter and Cubicle explains it in plain words, reads it aloud and files it. Every letter is stored on your own device as encrypted Rubik's cubes, backed up to Solana where no one can read them without your key.

Built at **HackSheffield 11** (theme: *Off the Grid*) in 24 hours.

- **Live app:** [104-238-184-100.sslip.io](https://104-238-184-100.sslip.io/)
- **Our Solana program on devnet:** [`box_log` on Solana Explorer](https://explorer.solana.com/address/2fcTBQbRMurzeYLBgB7yLk4YFLLzNSLUsabrpWGoyuzo?cluster=devnet)

---

## The problem

The letters that matter most are often the hardest to read. A parking fine says "contravention" and "representations" instead of "you can challenge this". A council tax reminder hides the one date that matters. For people with dyslexia, low literacy, sight loss or English as a second language, that small print can mean a fine doubling, a missed appointment or a lost right. Many rely on someone else to read their post, and the letters pile up with no order.

## What Cubicle does

1. **Scan** a letter with your camera, or upload a PDF (typed or scanned, several pages). With no signal, the photo waits in a queue until you're back online.
2. **Understand** it: a short summary in everyday words, plus to-dos with due dates, forms to fill in, and red flags for anything that gets worse if you miss a date.
3. **Check** it: every to-do and red flag quotes the letter word for word, and a second AI pass removes anything the letter doesn't support.
4. **Approve** it: you confirm the drawer and deadline before anything is filed.
5. **Listen and search:** any letter can be read aloud, and you can ask out loud, "where's my parking fine?"
6. **Act:** tick off to-dos, move letters between drawers, and see urgent deadlines in red.

Also:

- **Read it your way:** text size, high contrast, a dyslexia-friendly font, colour-blind-friendly colours, reduced motion, your own language, and a simple or standard reading level.
- **Back up with two scrambles:** your backup key is two Rubik's cube scrambles you can write down. Use them to restore your letters on a new phone.
- **Carers:** a carer logs in with Auth0 and opens your letters read-only from your two scrambles. Nothing is saved on their device.
- **The warehouse:** a 3D view of your letters as Rubik's cubes on warehouse shelves, with User, Backend and Outsider views. You can fly through it and aim at any cube to see its history.

## How it works

### The path of one letter

1. The photo or PDF goes to `/api/scan`, where a [Mastra](https://mastra.ai) workflow runs three Gemini agents: a **reader** (extracts facts with exact quotes), an **explainer** (plain language) and a **checker** (removes unsupported claims).
2. The person approves the result.
3. The letter is compressed, encrypted and written into cubes in the browser's own database (IndexedDB).
4. The new moves sync through `/api/sync` to our Solana program.
5. The home screen, the warehouse and voice search read the letters back from the cubes.

### The cube database (`lib/cube`)

- **Each cube stores 8 bytes.** A Rubik's cube has about 43 quintillion arrangements (roughly 2^65), and we read each arrangement as one 64-bit number.
- **Writing is twisting.** Edits never overwrite: they add the moves from the old arrangement to the new one, so ticking a to-do twists a single status cube.
- **Layout:** a folder or letter is a run of cubes: a header (kind, parent folder, size), a status cube (read, archived and up to 56 to-do ticks), the data cubes, and a checksum cube. A box holds up to 65,535 cubes.
- **Encryption:** one 16-byte key, kept only on the device, derives everything with HMAC-SHA256: the AES-GCM key for letter contents, a different mask for every cube position, a check value for spotting a wrong key, and the box's ID on Solana.
- **Backup key:** the 16-byte key written as two cube scrambles of at most 22 moves each.
- A typical letter takes about 35 to 80 cubes. The photo itself is never stored.

### Solana (`anchor/programs/box_log`)

Our own Anchor program on devnet (`2fcTBQbRMurzeYLBgB7yLk4YFLLzNSLUsabrpWGoyuzo`) keeps an append-only log per box. Each entry is just a cube position and its moves, like `R U2 F'`: no names, no words, no key. With the two scrambles, anyone you trust can download a box and rebuild every letter.

### The 3D warehouse (`components/wall`, `components/flight`)

Built with React Three Fiber. Every cube is a real 3×3 cube drawn from its actual moves, using instanced meshes. Drawers become colour-coded sections packed like a treemap, on modular shelving that grows as letters arrive. A 10-second load-in shows the cubes dropping in solved, then scrambling: the encryption, made visible.

## Tech stack

| Layer | Technology | Role |
|---|---|---|
| App | **Next.js 16**, React 19, TypeScript | Web app (installable, works offline) |
| Document AI | **Gemini API** | Reads photos and PDFs, explains and fact-checks letters |
| Agents | **Mastra** | Reader, explainer and checker workflow, plus voice search |
| Speech | **ElevenLabs** | Read-aloud (text-to-speech) and voice search (speech-to-text) |
| Carer login | **Auth0** | Secure login for the carer view |
| Hosting | **Vultr** | Live deployment; the Solana wallet stays on the server |
| Backup | **Solana**, Anchor, Rust | Append-only log of cube moves |
| Collaboration | **Entire** | Checkpoints of AI-assisted coding sessions in git |
| Storage | IndexedDB (Dexie), Web Crypto, fflate | Encrypted cube database on the device |
| 3D | three.js, React Three Fiber, d3-hierarchy | The warehouse |
| Offline | Serwist | Service worker and offline queue |
| Tests | Vitest | Unit tests |

## Running it locally

You need Node.js and pnpm.

```bash
pnpm install
cp .env.example .env.local   # then fill in your own keys (never commit them)
pnpm dev
```

Open [localhost:3000](http://localhost:3000).

### Environment variables

All of these go in `.env.local`, which is never committed. See `.env.example` for the full list with comments.

| Variable | What it's for |
|---|---|
| `GOOGLE_GENERATIVE_AI_API_KEY` | Gemini, for scanning letters |
| `GEMINI_MODEL` | Optional model override (default `google/gemini-3.5-flash-lite`) |
| `OPENROUTER_API_KEY` | Optional backup model when Gemini is busy |
| `MASTRA_DB_URL` | Where Mastra keeps paused workflows (default `file:./mastra.db`) |
| `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID` | Read-aloud and voice search |
| `SOLANA_RPC_URL`, `SOLANA_PAYER_SECRET`, `PROGRAM_ID` | Solana sync (server only; the payer key is secret) |
| `NEXT_PUBLIC_SOLANA_CLUSTER` | Explorer links for sync transactions |
| `NEXT_PUBLIC_DEMO_LETTERS` | New boxes start with this many example letters |
| `AUTH0_DOMAIN`, `AUTH0_CLIENT_ID`, `AUTH0_CLIENT_SECRET`, `AUTH0_SECRET`, `APP_BASE_URL` | Carer login |

The app still runs without the optional keys: speech and the carer page say they aren't set up.

### Useful commands

| Command | What it does |
|---|---|
| `pnpm dev` | Run the app locally |
| `pnpm build` then `pnpm start` | Build and run the production version |
| `pnpm test` | Run the tests |
| `pnpm lint` | Check the code style |

### Demo tips

- Add `?demo=3` to any address (for example `localhost:3000/warehouse?demo=3`) to start fresh as a new user with 3 example letters. `?demo=0` starts with empty drawers.
- The warehouse's **Demo controls** let you add, tick, move and delete letters and sync to Solana.
- If you see "Unreadable cube", your browser has data from an older key: use a private window or clear the site's data.

## Pages

| Page | What it is |
|---|---|
| `/login` | Log in, including demo logins |
| `/home` | Your letters, by drawer |
| `/scan` | Photograph or upload a letter |
| `/approve` | Check and file a scanned letter |
| `/backup` | Your two backup scrambles, and restoring on a new phone |
| `/settings` | Language, reading level and accessibility |
| `/warehouse` | The 3D cube warehouse |
| `/carer` | Carer login (Auth0) and read-only view |
| `/demo` | The original all-in-one screen |

## Project structure

```
app/                  Pages and API routes (scan, sync, speak, transcribe, ask, restore)
components/home/      Home screen, letters and accessibility panel
components/wall/      The 3D warehouse
components/flight/    Flight mode and the cube crosshair
lib/cube/             The cube database: codec, keys, format, sync, restore
lib/solana/           Talking to the box_log program
mastra/               AI agents and the letter workflow
anchor/programs/      The Solana program (Rust, Anchor)
test/                 Tests and demo seeds
```

## Privacy and safety

- Letters stay on the device. Solana only ever sees cube positions and moves.
- The key never leaves the device unless you write down your scrambles.
- The AI treats letters as untrusted, quotes them word for word, never gives legal advice, and a person approves every result.
- All example letters, names, addresses and reference numbers in this repo are fictional.

## Team

Freya, Anjika, Chris and Rumen.
