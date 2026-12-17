#!/usr/bin/env bash
set -euo pipefail

APP_NAME="telegram-learning-tma"
echo "🚀 Scaffolding $APP_NAME..."

mkdir -p "$APP_NAME" && cd "$APP_NAME"

# 1. Create Directory Structure
mkdir -p public/assets \
  src/app \
  src/components/ui \
  src/features/{auth,lessons,quizzes,pet,tutor,quests,leaderboard} \
  src/hooks \
  src/services \
  src/store \
  src/styles \
  src/types \
  functions/src

# 2. Root package.json
cat << 'EOF' > package.json
{
  "name": "telegram-learning-tma",
  "private": true,
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "@telegram-apps/sdk-react": "^2.0.0",
    "clsx": "^2.0.0",
    "firebase": "^11.0.0",
    "framer-motion": "^11.11.0",
    "lucide-react": "^0.454.0",
    "react": "^18.3.1",
    "react-dom": "^18.3.1",
    "react-router-dom": "^6.28.0",
    "tailwind-merge": "^2.5.4",
    "zustand": "^5.0.0"
  },
  "devDependencies": {
    "@types/react": "^18.3.12",
    "@types/react-dom": "^18.3.1",
    "@vitejs/plugin-react": "^4.3.3",
    "autoprefixer": "^10.4.20",
    "postcss": "^8.4.49",
    "tailwindcss": "^3.4.15",
    "typescript": "^5.6.3",
    "vite": "^5.4.11"
  }
}
EOF

# 3. index.html (Telegram WebApp SDK)
cat << 'EOF' > index.html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
    <title>Kids Learn & Pet TMA</title>
    <script src="https://telegram.org/js/telegram-web-app.js"></script>
  </head>
  <body class="bg-slate-50 text-slate-900 antialiased select-none">
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
EOF

# 4. Shared TypeScript Schema (src/types/schema.ts)
cat << 'EOF' > src/types/schema.ts
export type PetStage = 'EGG' | 'BABY' | 'TEEN' | 'MASTER';

export interface UserProfile {
  telegramId: string;
  username?: string;
  name: string;
  age: number;
  avatarUrl?: string;
  language: 'en' | 'km';
  createdAt: string;
}

export interface UserProgress {
  score: number;
  weeklyScore: number;
  coins: number;
  level: number;
  currentStreak: number;
  highestStreak: number;
  lastActiveDate: string; // YYYY-MM-DD
}

export interface VirtualPet {
  petId: string;
  name: string;
  species: string;
  stage: PetStage;
  level: number;
  xp: number;
  xpToNextLevel: number;
  hunger: number;     // 0 - 100
  happiness: number;  // 0 - 100
  energy: number;     // 0 - 100
  lastFedAt: string;
  equippedItems: string[];
}

export type QuestType = 'LESSON_COMPLETE' | 'PET_FEED' | 'TUTOR_ASK' | 'STREAK_CHECKIN';

export interface DailyQuestItem {
  id: string;
  title: string;
  type: QuestType;
  target: number;
  progress: number;
  rewardCoins: number;
  rewardXp: number;
  claimed: boolean;
}

export interface DailyQuestsState {
  date: string; // YYYY-MM-DD
  quests: DailyQuestItem[];
}

export interface UserDocument {
  profile: UserProfile;
  progress: UserProgress;
  pet: VirtualPet;
  dailyQuests: DailyQuestsState;
}

export interface QuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface Lesson {
  id: string;
  subject: 'math' | 'khmer' | 'english' | 'logic';
  order: number;
  title: string;
  ageGroup: string;
  xpReward: number;
  coinReward: number;
  questions: QuizQuestion[];
}
EOF

# 5. Firebase Client Service (src/services/firebase.ts)
cat << 'EOF' > src/services/firebase.ts
import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getFunctions } from 'firebase/functions';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const functions = getFunctions(app);
EOF

# 6. Zustand Store (src/store/userStore.ts)
cat << 'EOF' > src/store/userStore.ts
import { create } from 'zustand';
import { UserDocument } from '../types/schema';

interface UserState {
  user: UserDocument | null;
  loading: boolean;
  setUser: (user: UserDocument | null) => void;
  setLoading: (loading: boolean) => void;
}

export const useUserStore = create<UserState>((set) => ({
  user: null,
  loading: true,
  setUser: (user) => set({ user }),
  setLoading: (loading) => set({ loading }),
}));
EOF

# 7. Telegram Hook (src/hooks/useTelegram.ts)
cat << 'EOF' > src/hooks/useTelegram.ts
import { useEffect, useMemo } from 'react';

export function useTelegram() {
  const tg = useMemo(() => (window as any).Telegram?.WebApp, []);

  useEffect(() => {
    if (!tg) return;
    tg.ready();
    tg.expand();
  }, [tg]);

  const hapticSuccess = () => tg?.HapticFeedback?.notificationOccurred('success');
  const hapticImpact = (style: 'light' | 'medium' | 'heavy' = 'medium') =>
    tg?.HapticFeedback?.impactOccurred(style);

  return {
    tg,
    initData: tg?.initData || '',
    tgUser: tg?.initDataUnsafe?.user,
    themeParams: tg?.themeParams || {},
    hapticSuccess,
    hapticImpact,
  };
}
EOF

# 8. Firestore Security Rules (firestore.rules)
cat << 'EOF' > firestore.rules
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId} {
      allow read: if request.auth != null;
      allow write: if false;

      match /completedLessons/{lessonId} {
        allow read: if request.auth != null && request.auth.uid == userId;
        allow write: if false;
      }
    }

    match /lessons/{lessonId} {
      allow read: if request.auth != null;
      allow write: if false;
    }
  }
}
EOF

# 9. Firebase Cloud Functions Package & Source
cat << 'EOF' > functions/package.json
{
  "name": "functions",
  "scripts": {
    "build": "tsc",
    "serve": "npm run build && firebase emulators:start --only functions"
  },
  "engines": {
    "node": "20"
  },
  "main": "lib/index.js",
  "dependencies": {
    "@google/genai": "^0.3.0",
    "firebase-admin": "^12.6.0",
    "firebase-functions": "^6.0.1"
  },
  "devDependencies": {
    "typescript": "^5.6.3"
  }
}
EOF

cat << 'EOF' > functions/src/telegramAuth.ts
import * as crypto from 'crypto';

export function verifyTelegramInitData(initData: string, botToken: string): Record<string, string> | null {
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) return null;

  params.delete('hash');
  const dataCheckArr: string[] = [];
  Array.from(params.keys())
    .sort()
    .forEach((key) => {
      dataCheckArr.push(`${key}=${params.get(key)}`);
    });

  const dataCheckString = dataCheckArr.join('\n');
  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const computedHash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

  if (computedHash !== hash) return null;

  const result: Record<string, string> = {};
  params.forEach((val, key) => {
    result[key] = val;
  });
  return result;
}
EOF

cat << 'EOF' > functions/src/index.ts
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import * as admin from 'firebase-admin';
import { GoogleGenAI } from '@google/genai';
import { verifyTelegramInitData } from './telegramAuth';

admin.initializeApp();
const db = admin.firestore();

export const authTelegram = onCall(async (request) => {
  const initData = request.data?.initData as string;
  const botToken = process.env.TELEGRAM_BOT_TOKEN || '';

  const verified = verifyTelegramInitData(initData, botToken);
  if (!verified || !verified.user) {
    throw new HttpsError('unauthenticated', 'Invalid Telegram initData signature.');
  }

  const tgUser = JSON.parse(verified.user);
  const uid = String(tgUser.id);
  const userRef = db.collection('users').doc(uid);
  const snap = await userRef.get();
  const today = new Date().toISOString().slice(0, 10);

  if (!snap.exists) {
    await userRef.set({
      profile: {
        telegramId: uid,
        username: tgUser.username || '',
        name: [tgUser.first_name, tgUser.last_name].filter(Boolean).join(' ') || 'Explorer',
        age: 8,
        language: tgUser.language_code === 'km' ? 'km' : 'en',
        createdAt: new Date().toISOString(),
      },
      progress: {
        score: 0,
        weeklyScore: 0,
        coins: 100,
        level: 1,
        currentStreak: 1,
        highestStreak: 1,
        lastActiveDate: today,
      },
      pet: {
        petId: 'baby_dragon_01',
        name: 'Koko',
        species: 'Khmer Dragon',
        stage: 'BABY',
        level: 1,
        xp: 0,
        xpToNextLevel: 100,
        hunger: 80,
        happiness: 85,
        energy: 100,
        lastFedAt: new Date().toISOString(),
        equippedItems: [],
      },
      dailyQuests: {
        date: today,
        quests: [
          { id: 'q_lesson', title: 'Complete 2 Lessons', type: 'LESSON_COMPLETE', target: 2, progress: 0, rewardCoins: 50, rewardXp: 100, claimed: false },
          { id: 'q_pet', title: 'Feed Your Pet', type: 'PET_FEED', target: 1, progress: 0, rewardCoins: 30, rewardXp: 50, claimed: false },
          { id: 'q_tutor', title: 'Ask AI Tutor a Question', type: 'TUTOR_ASK', target: 1, progress: 0, rewardCoins: 40, rewardXp: 80, claimed: false },
        ],
      },
    });
  }

  const customToken = await admin.auth().createCustomToken(uid);
  return { customToken, uid };
});

export const askAiTutor = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Login required.');
  }
  const question = String(request.data?.question || '').trim().slice(0, 500);
  if (!question) {
    throw new HttpsError('invalid-argument', 'Question is required.');
  }

  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: question,
    config: {
      systemInstruction:
        'You are Koko, a warm, encouraging AI Tutor for children aged 6 to 12. ' +
        'Explain concepts simply using fun analogies and emojis. Never give away direct test answers—guide the child step by step. ' +
        'Keep responses under 120 words and strictly safe for children.',
    },
  });

  const userRef = db.collection('users').doc(request.auth.uid);
  await db.runTransaction(async (tx) => {
    const doc = await tx.get(userRef);
    if (!doc.exists) return;
    const data = doc.data()!;
    const quests = (data.dailyQuests?.quests || []).map((q: any) =>
      q.type === 'TUTOR_ASK' ? { ...q, progress: Math.min(q.target, q.progress + 1) } : q
    );
    tx.update(userRef, { 'dailyQuests.quests': quests });
  });

  return { reply: response.text };
});

export const feedPet = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Login required.');
  const foodCost = 20;
  const userRef = db.collection('users').doc(request.auth.uid);

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(userRef);
    if (!snap.exists) throw new HttpsError('not-found', 'User not found.');
    const data = snap.data()!;
    if ((data.progress?.coins || 0) < foodCost) {
      throw new HttpsError('failed-precondition', 'Not enough coins!');
    }

    const newHunger = Math.min(100, (data.pet?.hunger || 50) + 25);
    const newHappiness = Math.min(100, (data.pet?.happiness || 50) + 15);
    const newXp = (data.pet?.xp || 0) + 20;
    const quests = (data.dailyQuests?.quests || []).map((q: any) =>
      q.type === 'PET_FEED' ? { ...q, progress: Math.min(q.target, q.progress + 1) } : q
    );

    tx.update(userRef, {
      'progress.coins': data.progress.coins - foodCost,
      'pet.hunger': newHunger,
      'pet.happiness': newHappiness,
      'pet.xp': newXp,
      'pet.lastFedAt': new Date().toISOString(),
      'dailyQuests.quests': quests,
    });

    return { hunger: newHunger, happiness: newHappiness, coinsLeft: data.progress.coins - foodCost };
  });
});
EOF

echo "✅ Scaffold complete!"