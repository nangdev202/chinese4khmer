import { useRef, useState, type ReactNode } from 'react';
import type { QuizLesson } from '../../../shared/model';
import { CONSONANTS, starsFor } from '../../../shared/quizzes';
import { Done } from '../../components/ui/Done';
import { Emoji, RichText } from '../../components/ui/Emoji';
import { Combo } from '../../components/ui/Feedback';
import { Ask, CheckBar, LessonTop, Option, type Result } from '../../components/ui/Lesson';
import { chime, say } from '../../lib/sound';
import { haptic } from '../../lib/telegram';

interface Props { lesson: QuizLesson; onFinish: (mistakes: number, answers: number[]) => void; onExit: () => void; footer?: ReactNode }

export function QuizPlay({ lesson, onFinish, onExit, footer }: Props) {
  /** question numbers still to ask; a missed one is added again at the end */
  const [queue, setQueue] = useState(() => lesson.questions.map((_, i) => i));
  const [index, setIndex] = useState(0);
  /** the first answer to each question, which is what gets graded (-1 is a skip) */
  const [answers, setAnswers] = useState<number[]>([]);
  const [picked, setPicked] = useState<number | null>(null);
  const [result, setResult] = useState<Result>(null);
  const [combo, setCombo] = useState(0);
  const [done, setDone] = useState<{ seconds: number; accuracy: number } | null>(null);
  const began = useRef(Date.now());
  const number = queue[index];
  const question = lesson.questions[number];
  const total = lesson.questions.length;
  const mistakes = () => lesson.questions.filter((q, i) => answers[i] !== q.correctIndex).length;

  if (done) return <Done stars={starsFor(mistakes())} onExit={onExit} {...done}>{footer}</Done>;

  const judge = (choice: number) => {
    if (answers[number] === undefined) {
      const first = [...answers];
      first[number] = choice;
      setAnswers(first);
    }
    const right = choice === question.correctIndex;
    setResult(right ? 'good' : 'bad');
    setCombo(right ? combo + 1 : 0);
    chime(right ? 'right' : 'wrong');
    haptic(right ? 'success' : 'error');
  };
  const next = () => {
    // two more goes at most, so that nobody gets stuck on one question
    const again = result === 'bad' && queue.filter((n) => n === number).length < 3;
    if (again) setQueue([...queue, number]);
    if (again || index + 1 < queue.length) {
      setIndex(index + 1);
      setPicked(null);
      setResult(null);
      return;
    }
    chime('win');
    onFinish(mistakes(), answers);
    setDone({ seconds: Math.round((Date.now() - began.current) / 1000), accuracy: Math.round((1 - mistakes() / total) * 100) });
  };

  return (
    <div className="play">
      <LessonTop done={index - (queue.length - total) + (result === 'good' ? 1 : 0)} total={total} onExit={onExit} />
      {result === 'good' && <Combo key={`combo-${index}`} count={combo} />}
      <main key={index}>
        <Ask title="ជ្រើសចម្លើយត្រឹមត្រូវ" mood={result === 'good' ? 'cheer' : result === 'bad' ? 'sad' : 'idle'}>
          <Emoji e={lesson.icon} className="quiz-icon" />
          <span className="line"><RichText text={question.prompt} /></span>
        </Ask>
        <div className="options rows">
          {question.options.map((o, i) => (
            <Option
              key={`${index}-${i}`} n={i + 1} disabled={!!result} onClick={() => { if (CONSONANTS.includes(o)) say(`km:${o}`); else chime('tap'); setPicked(i); }}
              state={result && i === question.correctIndex ? 'good' : i === picked ? (result === 'bad' ? 'bad' : 'picked') : 'idle'}
            >
              <span className="word small"><RichText text={o} /></span>
            </Option>
          ))}
        </div>
      </main>
      <footer key={`bar-${index}`}>
        <CheckBar
          ready={picked !== null} result={result} answer={<RichText text={question.options[question.correctIndex]} />}
          note={<RichText text={question.explanation} />} onCheck={() => judge(picked!)} onSkip={() => judge(-1)} onContinue={next}
        />
      </footer>
    </div>
  );
}
