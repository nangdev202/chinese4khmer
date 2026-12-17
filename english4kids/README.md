# English4Kids

A Telegram Mini App for Khmer-speaking children aged 4–12: English picture lessons with recorded audio,
math, Khmer consonants and logic quizzes, a balloon word game, letter tracing, a pet dragon, a daily gift and daily quests.

## Run

    npm install
    npm run dev
    npm test

There is no database: progress is kept on the device and in Telegram cloud storage.

## Layout

| Folder | What is in it |
| --- | --- |
| `src/app`, `src/features`, `src/store`, `src/services` | screens, state and saving |
| `shared/` | rules for rewards, pet, quests and streaks, and the quiz questions |

Add English words in `src/data/course.ts`, then record them with `scripts/make_audio.py`.
Add quizzes in `shared/quizzes.ts`.

Photographs come from Wikimedia Commons with [scripts/fetch_photos.mjs](scripts/fetch_photos.mjs); look at
new ones before shipping them. Credits are in `public/credits.html`.

Khmer letter sounds are recorded with [scripts/make_khmer_audio.py](scripts/make_khmer_audio.py).

Pictures are [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) (MIT, Microsoft). After using a new emoji,
run `npm run images`.

## Telegram

Put a bot token from @BotFather in `.env` (see `.env.example`), add `BOT_TOKEN`, `WEBHOOK_SECRET` and
`WEBAPP_URL` to the Vercel project, deploy, then run `npm run bot:setup`.

## Before real use

- Have a Khmer speaker proofread the translations and the quiz questions.
- Scores are worked out on the device, so a determined cheater could change them.
