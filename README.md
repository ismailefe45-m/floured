# Floured

A kitchen assistant you sign to when your hands are covered in flour.

Voice assistants expect speech and apps expect a clean finger. Floured understands ASL through the camera: set, extend and cancel timers, move through a recipe, ask for amounts, swaps and oven heat. It answers in ASL with an avatar and in text. Paste your own recipe and it finds the ingredients, steps and timers.

**Try it: https://floured.floured.workers.dev**. No camera or ASL? Choose "Try it with a sample signer".

## Why

In a Gallaudet University study, 31 deaf and hard of hearing people used a simulated ASL assistant with messy hands. 84% favored ASL over touch apps ([DeVries, Tran et al., 2024](https://arxiv.org/abs/2404.14610)). In that study a hidden interpreter did the recognition. Here Sign-Speak does it.

## How it uses Sign-Speak

- The server mints one-use client secrets (`POST /v1/realtime/client_secrets`). The API key never reaches the browser.
- The browser opens a WebRTC call to `/v1/realtime/calls`. Iris 5 turns signing into English.
- Sign Activity Detection tells the page when signing starts and stops. The page starts recognition with 30 frames of preroll so the first signs are not lost.
- `slg.render` signs the reply.
- What the request means is decided by plain rules in `public/parse.js`, so a timer is never invented by a language model.

## Run

Node 22 or newer, no dependencies.

```sh
cp .env.example .env   # add your Sign-Speak secret key
npm start              # http://localhost:8090
npm test
```

Without a key you can still type requests. Behind a proxy set `TRUST_PROXY=1`. `worker.mjs` and `wrangler.jsonc` run the same app on Cloudflare Workers.

## Limits

- Not yet tested with a Deaf signer. Live tests used signing videos generated with the Sign-Speak avatar.
- Some sentences are misread. The page shows what it understood, so you can correct it.
- ASL and English only.
- It is a kitchen helper, not an interpreter.
