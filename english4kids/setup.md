# Role &amp; Objective
You are a Senior Full-Stack &amp; Telegram Mini App (TMA) Architect. Build a complete, production-ready, gamified Child Learning Telegram Mini App using **React 18, TypeScript, Vite, Tailwind CSS, Zustand, Firebase (Auth + Cloud Firestore + Cloud Functions), and Gemini AI**.

The app teaches children foundational subjects (Math, Khmer Language / Consonants, Vocabulary, and Logic) through interactive lessons, quizzes, a Virtual Pet companion, an AI Tutor, Daily Quests, and a Global/Friends Leaderboard.

---

# 1. Tech Stack &amp; Architecture
- **Frontend**: React 18 + TypeScript + Vite + Tailwind CSS + Lucide Icons + Framer Motion.
- **Telegram Integration**: `@telegram-apps/sdk-react` (WebApp `initData`, `themeParams`, `BackButton`, `MainButton`, `HapticFeedback`, `Viewport`).
- **State Management**: Zustand (`userStore`, `lessonStore`, `petStore`, `questStore`).
- **Backend &amp; Database**:
  - **Firebase Authentication**: Custom token authentication verified via Telegram `initData` HMAC-SHA256 signature on Firebase Cloud Functions.
  - **Cloud Firestore**: Real-time NoSQL database for user profiles, progress, streaks, virtual pet state, daily quests, and leaderboard rankings.
  - **Firebase Cloud Functions (Node.js / TypeScript)**:
    1. `authTelegram`: Validates `window.Telegram.WebApp.initData` using Bot Token and mints a Firebase Custom Auth Token.
    2. `askAiTutor`: Proxies child-safe educational prompts to Gemini API (`gemini-2.5-flash`) with strict age-appropriate system guardrails.
    3. `submitLessonResult`: Server-authoritative XP/coin award, streak calculation, pet XP/hunger/happiness updates, and daily quest progression.
    4. `resetDailyQuests`: Scheduled CRON job (00:00 UTC+7) or lazy client-triggered server check to refresh daily quests.

---

# 2. Folder &amp; File Structure
Organize the codebase cleanly into feature modules: