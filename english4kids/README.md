# English4Kids

A Telegram Mini App that teaches English to Khmer-speaking children: picture
lessons for ages 4–6, 7–9 and 10–12, with recorded audio, stars, stickers and an ABC page. No timers, shop or ads.

## Run

    npm install
    npm run dev
    npm test

Add words in [src/data/course.ts](src/data/course.ts), then record them with
[scripts/make_audio.py](scripts/make_audio.py).

## Before real use

Have a Khmer speaker proofread the translations.

## Telegram

Put a bot token from @BotFather in `.env` (see `.env.example`), add the same three
values to the Vercel project, deploy, then run `npm run bot:setup`.
