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
3. `cp .env.example .env`, then fill in `BOT_TOKEN` and `WEBAPP_URL`.
4. `npm run bot`, then send `/start` to your bot.

The bot process must keep running to answer `/start`. The menu button it sets
keeps working after you stop it.

## Add lessons

Edit [src/data/course.ts](src/data/course.ts). Each chapter gets lessons of about four
new words, plus skill lessons built from the same words (see `lessonsOf` in
[src/lib/lesson.ts](src/lib/lesson.ts)).

## Limits of this version

- Audio uses the device's built-in Chinese voice. Some phones have none, so test
  on real devices; recorded audio files would be more reliable.
- Progress is stored in Telegram CloudStorage and on the device. A user can edit
  it, so a leaderboard or payments need a server that validates `initData`.
- Have a native Khmer speaker and a Chinese teacher proofread the course text.
