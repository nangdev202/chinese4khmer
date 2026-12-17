import { useState } from 'react';
import type { Submission } from '../../../shared/grade';
import type { Reward } from '../../../shared/game';
import { Stats } from '../../components/ui/Stats';
import { countDay, finish, remember } from '../../lib/progress';
import { Play } from '../../screens/Play';
import { useLessonStore, type Active } from '../../store/lessonStore';
import { useUserStore } from '../../store/userStore';
import { QuizPlay } from '../quizzes/QuizPlay';

export function LessonScreen({ active }: { active: Active }) {
  const [reward, setReward] = useState<Reward | null>(null);
  const exit = () => useLessonStore.setState({ active: null });

  const submit = (submission: Submission) => setReward(useUserStore.getState().submitLesson(submission));
  const footer = reward && <Stats items={[
    { label: 'XP', icon: '✨', value: reward.xp, color: '#ffb020' },
    { label: 'កាក់', icon: '🪙', value: reward.coins, color: '#38b6e8' },
  ]} />;

  const { learn, setLearn } = useUserStore.getState();
  if (active.kind === 'quiz') {
    const { lesson } = active;
    return (
      <QuizPlay
        key={lesson.id} lesson={lesson} onExit={exit} footer={footer}
        onFinish={(mistakes, answers) => {
          setLearn(countDay(finish(learn, lesson.id, mistakes)));
          submit({ lessonId: lesson.id, answers });
        }}
      />
    );
  }

  const { lesson } = active;
  return (
    <Play
      key={lesson.id} lesson={lesson} onExit={exit} footer={footer}
      onFinish={(mistakes, seen, missed) => {
        // a practice round counts for the day but earns no stars or coins of its own
        const review = lesson.kind === 'review';
        setLearn(countDay(remember(review ? learn : finish(learn, lesson.id, mistakes), seen, missed)));
        if (!review) submit({ lessonId: lesson.id, mistakes });
      }}
    />
  );
}
