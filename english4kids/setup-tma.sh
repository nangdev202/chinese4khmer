# Role & Objective
You are a Senior Full-Stack & Telegram Mini App (TMA) Architect. Build a complete, production-ready, gamified Child Learning Telegram Mini App using **React 18, TypeScript, Vite, Tailwind CSS, Zustand, Firebase (Auth + Cloud Firestore + Cloud Functions), and Gemini AI**.

The app teaches children foundational subjects (English, Math, Khmer Language / Consonants, and Logic) through interactive lessons, quizzes, a Virtual Pet companion, an AI Tutor, Daily Quests, and a Leaderboard.

# 1. Tech Stack & Architecture
- **Frontend**: React 18 + TypeScript + Vite + Tailwind CSS + Lucide Icons + Framer Motion.
- **Telegram Integration**: `@telegram-apps/sdk-react` (WebApp `initData`, `themeParams`, `BackButton`, `MainButton`, `HapticFeedback`, `Viewport`).
- **State Management**: Zustand (`userStore`, `lessonStore`, `petStore`, `questStore`).
- **Backend & Database**:
  - **Firebase Authentication**: Custom token authentication verified via Telegram `initData` HMAC-SHA256 signature on Firebase Cloud Functions.
  - **Cloud Firestore**: Real-time NoSQL database for user profiles, progress, streaks, virtual pet state, daily quests, and leaderboard rankings.
  - **Firebase Cloud Functions (Node.js / TypeScript)**:
    1. `authTelegram`: Validates `window.Telegram.WebApp.initData` using Bot Token and mints a Firebase Custom Auth Token.
    2. `askAiTutor`: Proxies child-safe educational prompts to Gemini API (`gemini-2.5-flash`) with strict age-appropriate system guardrails.
    3. `feedPet`: Atomic Firestore transaction spending coins to feed the virtual pet, increasing hunger/happiness/XP, and updating daily quest progress.
    4. `submitLessonResult`: Server-authoritative XP/coin award, streak calculation, pet XP updates, and daily quest progression.

# 2. Folder & File Structure
telegram-learning-tma/
├── public/
│   └── assets/
├── functions/
│   ├── src/
│   │   ├── index.ts
│   │   └── telegramAuth.ts
│   ├── package.json
│   └── tsconfig.json
├── src/
│   ├── app/
│   │   ├── App.tsx
│   │   ├── Router.tsx
│   │   └── Providers.tsx
│   ├── components/
│   │   └── ui/
│   ├── features/
│   │   ├── auth/
│   │   ├── lessons/
│   │   ├── quizzes/
│   │   ├── pet/
│   │   ├── tutor/
│   │   ├── quests/
│   │   └── leaderboard/
│   ├── hooks/
│   ├── services/
│   ├── store/
│   ├── styles/
│   └── types/
├── firestore.rules
├── index.html
├── package.json
├── tailwind.config.js
└── vite.config.ts

# 3. Cloud Firestore Database Schema

### Collection: `users/{telegramUserId}`
{
  "profile": {
    "telegramId": "123456789",
    "username": "nangsam_jr",
    "name": "Nang Sam Junior",
    "age": 8,
    "avatarUrl": "https://...",
    "language": "km",
    "createdAt": "2026-12-17T15:00:00Z"
  },
  "progress": {
    "score": 1250,
    "weeklyScore": 450,
    "coins": 320,
    "level": 5,
    "currentStreak": 5,
    "highestStreak": 12,
    "lastActiveDate": "2026-12-17"
  },
  "pet": {
    "petId": "baby_dragon_01",
    "name": "Koko",
    "species": "Khmer Dragon",
    "stage": "BABY",
    "level": 3,
    "xp": 180,
    "xpToNextLevel": 300,
    "hunger": 85,
    "happiness": 90,
    "energy": 100,
    "lastFedAt": "2026-12-17T14:00:00Z",
    "equippedItems": ["hat_crown_gold"]
  },
  "dailyQuests": {
    "date": "2026-12-17",
    "quests": [
      {
        "id": "q_complete_2_lessons",
        "title": "Complete 2 Lessons",
        "type": "LESSON_COMPLETE",
        "target": 2,
        "progress": 1,
        "rewardCoins": 50,
        "rewardXp": 100,
        "claimed": false
      },
      {
        "id": "q_feed_pet",
        "title": "Feed Your Virtual Pet",
        "type": "PET_FEED",
        "target": 1,
        "progress": 1,
        "rewardCoins": 30,
        "rewardXp": 50,
        "claimed": true
      },
      {
        "id": "q_ask_tutor",
        "title": "Ask AI Tutor 1 Question",
        "type": "TUTOR_ASK",
        "target": 1,
        "progress": 0,
        "rewardCoins": 40,
        "rewardXp": 80,
        "claimed": false
      }
    ]
  }
}

### Subcollection: `users/{telegramUserId}/completedLessons/{lessonId}`
{
  "lessonId": "lesson_en_01",
  "subject": "english",
  "title": "Animals & Greetings",
  "completedAt": "2026-12-17T10:30:00Z",
  "scoreEarned": 100,
  "stars": 3,
  "attempts": 1
}

### Collection: `lessons/{lessonId}`
{
  "id": "lesson_en_01",
  "subject": "english",
  "order": 1,
  "title": "Animals & Greetings",
  "ageGroup": "6-10",
  "xpReward": 150,
  "coinReward": 25,
  "questions": [
    {
      "id": "q1",
      "prompt": "How do you say 'Good morning' in English?",
      "options": ["Good morning", "Good night", "Thank you", "Goodbye"],
      "correctIndex": 0,
      "explanation": "'Good morning' is used in the morning when you wake up or meet someone early."
    }
  ]
}

# 4. Core Features & Rules
1. **Virtual Pet**: Hunger, Happiness, Level, XP, Evolution Stages (`EGG`, `BABY`, `TEEN`, `MASTER`), coin spending to feed/care, and Telegram HapticFeedback.
2. **Child-Safe AI Tutor**: Encouraging tone for ages 6-12, simple vocabulary, gentle grammar modeling, and step-by-step hints without giving direct answers.
3. **Daily Quests & Streaks**: 3 daily quests per day, atomic reward claims, and `lastActiveDate` streak tracking.
4. **Leaderboard**: Ordered by `progress.weeklyScore` descending, highlighting the active user.
5. **Security**: Validate Telegram `initData` via HMAC-SHA256 on the backend and disallow direct client writes to `progress`, `coins`, `pet`, and `dailyQuests` in `firestore.rules`.

# 5. Execution Instructions
Generate the complete project files including `package.json`, `firestore.rules`, Cloud Functions (`telegramAuth.ts`, `index.ts`), Zustand stores, and all React feature components in clean TypeScript with zero placeholder TODOs.