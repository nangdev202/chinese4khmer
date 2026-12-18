# រៀនចិន · RienChen

A Telegram Mini App that teaches Chinese to Khmer speakers: a lesson path, hearts,
XP, streaks, gems, badges, sound effects, stroke-order writing, a speed game and several exercise types.

## Run locally

    npm install
    npm run dev      # open the printed address in a browser
    npm test
    npm run build    # output in dist/

## Launch in Telegram

1. In Telegram, open **@BotFather**, send `/newbot` and copy the token.
2. Host the app on any HTTPS static host. For Vercel: `npx vercel --prod`
   (framework: Vite, output folder `dist`).
3. `cp .env.example .env` and fill in all three values.
4. Add the same three values to the Vercel project as environment variables, then
   deploy again.
5. `npm run bot:setup`, then send `/start` to your bot.

The bot runs on Vercel ([api/telegram.mjs](api/telegram.mjs)), so no computer
needs to stay on.

## Add lessons

Edit [src/data/course.ts](src/data/course.ts). Each chapter gets lessons of about four
new words, plus skill lessons built from the same words (see `lessonsOf` in
[src/lib/lesson.ts](src/lib/lesson.ts)).

## Limits of this version

- Audio is recorded with the Kokoro-82M v1.1-zh voice model (Apache 2.0). After
  adding or changing Chinese text, run `scripts/make_audio.py` (see its header).
  A test fails if any text has no recording.
- Progress is stored in Telegram CloudStorage and on the device. A user can edit
  it, so a leaderboard or payments need a server that validates `initData`.
- Have a native Khmer speaker and a Chinese teacher proofread the course text.
