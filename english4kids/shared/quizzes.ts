// Math, Khmer consonant and logic lessons. Built the same way every time.
import type { QuizLesson, QuizQuestion } from './model';

type Row = [prompt: string, right: string, wrong1: string, wrong2: string, explanation: string];
const AGES = ['4-6', '7-9', '10-12'];

/** Puts the right answer in a place that varies from question to question. */
const questions = (rows: Row[], salt: number): QuizQuestion[] =>
  rows.map(([prompt, right, a, b, explanation], i) => {
    const correctIndex = (i * 2 + salt) % 3;
    const options = [a, b];
    options.splice(correctIndex, 0, right);
    return { id: `q${i + 1}`, prompt, options, correctIndex, explanation };
  });

function lesson(subject: QuizLesson['subject'], level: 1 | 2 | 3, order: number, title: string, icon: string, rows: Row[]): QuizLesson {
  return {
    id: `${subject}-${level}-${order}`, subject, level, order, title, icon, ageGroup: AGES[level - 1],
    xpReward: 40 + level * 20, coinReward: 10 + level * 5, questions: questions(rows, level + order),
  };
}

const sum = (a: number, op: '+' | '−' | '×' | '÷', b: number): Row => {
  const r = op === '+' ? a + b : op === '−' ? a - b : op === '×' ? a * b : a / b;
  const near = r > 1 ? r - 1 : r + 2;
  return [`${a} ${op} ${b} = ?`, `${r}`, `${r + 1}`, `${near}`, `${a} ${op} ${b} = ${r}`];
};
const count = (icon: string, n: number): Row =>
  [`មានប៉ុន្មាន?  ${icon.repeat(n)}`, `${n}`, `${n + 1}`, `${n - 1}`, `រាប់មួយៗ៖ មាន ${n}។`];

const MATH: QuizLesson[] = [
  lesson('math', 1, 1, 'រាប់លេខ', '🔢', [count('🍎', 3), count('🐟', 5), count('⭐', 2), count('🐥', 6), count('🎈', 4)]),
  lesson('math', 1, 2, 'បូកលេខ', '➕', [sum(1, '+', 1), sum(2, '+', 1), sum(2, '+', 3), sum(4, '+', 2), sum(3, '+', 3)]),
  lesson('math', 2, 1, 'បូក និង ដក', '➖', [sum(8, '+', 7), sum(15, '−', 6), sum(24, '+', 18), sum(50, '−', 17), sum(36, '+', 45)]),
  lesson('math', 2, 2, 'គុណ', '✖️', [sum(2, '×', 4), sum(3, '×', 5), sum(6, '×', 4), sum(7, '×', 3), sum(9, '×', 5)]),
  lesson('math', 3, 1, 'គុណ និង ចែក', '➗', [sum(12, '×', 8), sum(96, '÷', 8), sum(15, '×', 14), sum(144, '÷', 12), sum(25, '×', 16)]),
  lesson('math', 3, 2, 'ប្រភាគ និង ភាគរយ', '🍕', [
    ['1/2 នៃ 20 = ?', '10', '5', '12', '20 ÷ 2 = 10'],
    ['1/4 + 1/4 = ?', '1/2', '1/8', '2/8', '1/4 + 1/4 = 2/4 = 1/2'],
    ['50% នៃ 80 = ?', '40', '30', '50', '50% គឺពាក់កណ្ដាល'],
    ['10% នៃ 250 = ?', '25', '10', '50', '250 ÷ 10 = 25'],
    ['3/5 ធំជាង ឬតូចជាង 1/2 ?', 'ធំជាង', 'តូចជាង', 'ស្មើគ្នា', '3/5 = 0.6 ហើយ 1/2 = 0.5'],
  ]),
  lesson('math', 1, 3, 'ច្រើន ឬ តិច', '⚖️', [
    ['មួយណាច្រើនជាងគេ?', '🍎🍎🍎🍎', '🍎🍎', '🍎', '៤ ច្រើនជាងគេ'],
    ['មួយណាតិចជាងគេ?', '🐟', '🐟🐟🐟', '🐟🐟', '១ តិចជាងគេ'],
    ['លេខមួយណាធំជាងគេ?', '9', '4', '7', '9 ធំជាង 7 និង 4'],
    ['បន្ទាប់ពី 5 គឺលេខអ្វី?', '6', '4', '7', '5, 6'],
    ['មុន 3 គឺលេខអ្វី?', '2', '4', '1', '2, 3'],
  ]),
  lesson('math', 1, 4, 'រូបរាង', '🔺', [
    ['មួយណាជារង្វង់?', '🔵', '🟦', '🔺', 'រង្វង់មូល គ្មានជ្រុង'],
    ['មួយណាជាការ៉េ?', '🟦', '🔴', '🔺', 'ការ៉េមានជ្រុង ៤'],
    ['🔺 មានជ្រុងប៉ុន្មាន?', '3', '4', '2', 'ត្រីកោណមានជ្រុង ៣'],
    ['🟦 មានជ្រុងប៉ុន្មាន?', '4', '3', '5', 'ការ៉េមានជ្រុង ៤'],
    ['⚽ មានរាងដូចអ្វី?', 'មូល', 'ការ៉េ', 'ត្រីកោណ', 'បាល់មានរាងមូល'],
  ]),
  lesson('math', 2, 3, 'ចែក', '🍰', [sum(8, '÷', 2), sum(15, '÷', 3), sum(24, '÷', 4), sum(35, '÷', 5), sum(42, '÷', 6)]),
  lesson('math', 2, 4, 'លុយ និង ម៉ោង', '💰', [
    ['500៛ + 500៛ = ?', '1000៛', '500៛', '1500៛', '500 + 500 = 1000'],
    ['មាន 2000៛ ចាយ 500៛ នៅសល់?', '1500៛', '2500៛', '1000៛', '2000 − 500 = 1500'],
    ['១ ម៉ោង មានប៉ុន្មាននាទី?', '60', '30', '100', '១ ម៉ោង = ៦០ នាទី'],
    ['១ សប្ដាហ៍ មានប៉ុន្មានថ្ងៃ?', '7', '5', '10', '១ សប្ដាហ៍ = ៧ ថ្ងៃ'],
    ['១ ឆ្នាំ មានប៉ុន្មានខែ?', '12', '10', '7', '១ ឆ្នាំ = ១២ ខែ'],
  ]),
  lesson('math', 3, 3, 'ធរណីមាត្រ', '📐', [
    ['ការ៉េជ្រុង 5cm មានបរិមាត្រ?', '20cm', '25cm', '10cm', '5 × 4 = 20'],
    ['ការ៉េជ្រុង 6cm មានក្រឡាផ្ទៃ?', '36cm²', '24cm²', '12cm²', '6 × 6 = 36'],
    ['ចតុកោណកែង 8cm × 3cm មានក្រឡាផ្ទៃ?', '24cm²', '22cm²', '11cm²', '8 × 3 = 24'],
    ['មុំកែងមានប៉ុន្មានដឺក្រេ?', '90°', '180°', '45°', 'មុំកែង = 90°'],
    ['ផលបូកមុំក្នុងត្រីកោណ?', '180°', '90°', '360°', 'ស្មើ 180° ជានិច្ច'],
  ]),
  lesson('math', 3, 4, 'ខ្នាត', '📏', [
    ['1 m = ? cm', '100', '10', '1000', '1 ម៉ែត្រ = 100 សង់ទីម៉ែត្រ'],
    ['1 kg = ? g', '1000', '100', '10', '1 គីឡូក្រាម = 1000 ក្រាម'],
    ['1 km = ? m', '1000', '100', '10000', '1 គីឡូម៉ែត្រ = 1000 ម៉ែត្រ'],
    ['2 ម៉ោង 30 នាទី = ? នាទី', '150', '130', '230', '120 + 30 = 150'],
    ['3 L = ? mL', '3000', '300', '30', '1 លីត្រ = 1000 មីលីលីត្រ'],
  ]),
];

export const CONSONANTS = [...'កខគឃងចឆជឈញដឋឌឍណតថទធនបផពភមយរលវសហឡអ'];
/** The a-series; the rest belong to the o-series. */
export const A_SERIES = new Set([...'កខចឆដឋណតថបផសហឡអ']);
export const EXAMPLES: [letter: string, word: string, pic: string][] = [
  ['ក', 'កង់', '🚲'], ['ខ', 'ខ្លា', '🐯'], ['គ', 'គោ', '🐮'], ['ច', 'ចេក', '🍌'], ['ឆ', 'ឆ្មា', '🐱'],
  ['ជ', 'ជ្រូក', '🐷'], ['ដ', 'ដំរី', '🐘'], ['ត', 'ត្រី', '🐟'], ['ទ', 'ទា', '🦆'], ['ន', 'នំ', '🍰'],
  ['ផ', 'ផ្កា', '🌸'], ['ព', 'ពង', '🥚'], ['ម', 'មាន់', '🐔'], ['ស', 'សេះ', '🐴'], ['អ', 'អាវ', '👕'],
];

const near = (i: number, step: number) => CONSONANTS[(i + step + CONSONANTS.length) % CONSONANTS.length];
const nextLetter = (i: number): Row =>
  [`បន្ទាប់ពី «${CONSONANTS[i]}» គឺអក្សរអ្វី?`, near(i, 1), near(i, 2), near(i, -1), `លំដាប់៖ ${CONSONANTS[i]} → ${near(i, 1)}`];
const firstLetter = (k: number): Row => {
  const [letter, word, pic] = EXAMPLES[k];
  return [`${pic} ${word} ផ្ដើមដោយអក្សរអ្វី?`, letter, EXAMPLES[(k + 4) % EXAMPLES.length][0], EXAMPLES[(k + 9) % EXAMPLES.length][0], `${word} ផ្ដើមដោយ «${letter}»`];
};
const previousLetter = (i: number): Row =>
  [`មុន «${CONSONANTS[i]}» គឺអក្សរអ្វី?`, near(i, -1), near(i, -2), near(i, 1), `លំដាប់៖ ${near(i, -1)} → ${CONSONANTS[i]}`];
const findPicture = (k: number): Row => {
  const [letter, word, pic] = EXAMPLES[k];
  const other = (step: number) => { const [, w, p] = EXAMPLES[(k + step) % EXAMPLES.length]; return `${p} ${w}`; };
  return [`មួយណាផ្ដើមដោយ «${letter}»?`, `${pic} ${word}`, other(5), other(8), `${word} ផ្ដើមដោយ «${letter}»`];
};
const series = (letter: string): Row => {
  const a = A_SERIES.has(letter);
  return [`«${letter}» ជាព្យញ្ជនៈពួកអ្វី?`, a ? 'អ (អឃោសៈ)' : 'អ៊ (ឃោសៈ)', a ? 'អ៊ (ឃោសៈ)' : 'អ (អឃោសៈ)', 'ស្រៈ', `«${letter}» ជាពួក${a ? ' អ' : ' អ៊'}`];
};

const KHMER: QuizLesson[] = [
  lesson('khmer', 1, 1, 'ពាក្យ និង អក្សរ', '🐯', [0, 1, 2, 3, 4].map(firstLetter)),
  lesson('khmer', 1, 2, 'រូប និង អក្សរ', '🐘', [5, 6, 7, 8, 12].map(firstLetter)),
  lesson('khmer', 2, 1, 'លំដាប់ ក ដល់ ញ', '🔤', [0, 2, 4, 6, 8].map(nextLetter)),
  lesson('khmer', 2, 2, 'លំដាប់ ដ ដល់ ន', '✏️', [10, 12, 14, 16, 18].map(nextLetter)),
  lesson('khmer', 3, 1, 'ពួកអ ពួកអ៊', '📚', ['ក', 'គ', 'ច', 'ម', 'ស'].map(series)),
  lesson('khmer', 3, 2, 'លំដាប់ ប ដល់ អ', '🏁', [20, 23, 26, 29, 31].map(nextLetter)),
  lesson('khmer', 1, 3, 'សត្វ និង អក្សរ', '🐔', [9, 10, 11, 13, 14].map(firstLetter)),
  lesson('khmer', 1, 4, 'រករូបភាព', '🔍', [0, 2, 3, 7, 12].map(findPicture)),
  lesson('khmer', 2, 3, 'អក្សរមុន', '⬅️', [1, 5, 9, 13, 17].map(previousLetter)),
  lesson('khmer', 2, 4, 'លំដាប់ ប ដល់ ល', '🚂', [20, 22, 24, 26, 28].map(nextLetter)),
  lesson('khmer', 3, 3, 'ពួកអ ពួកអ៊ ២', '🧩', ['ខ', 'ឃ', 'ត', 'ព', 'ហ'].map(series)),
  lesson('khmer', 3, 4, 'ពួកអ ពួកអ៊ ៣', '🏆', ['ឆ', 'ង', 'ប', 'រ', 'អ'].map(series)),
];

const LOGIC: QuizLesson[] = [
  lesson('logic', 1, 1, 'លំនាំរូប', '🔴', [
    ['🔴 🔵 🔴 🔵 ?', '🔴', '🔵', '🟢', 'ពណ៌ឆ្លាស់គ្នា'],
    ['⭐ ⭐ 🌙 ⭐ ⭐ ?', '🌙', '⭐', '☀️', 'ផ្កាយពីរ រួចព្រះច័ន្ទ'],
    ['🐶 🐱 🐶 🐱 ?', '🐶', '🐱', '🐭', 'ឆ្កែ ឆ្មា ឆ្លាស់គ្នា'],
    ['មួយណាមិនដូចគេ?', '🚗', '🍎', '🍌', 'ឡានមិនមែនផ្លែឈើ'],
    ['មួយណាធំជាងគេ?', '🐘', '🐜', '🐱', 'ដំរីធំជាងគេ'],
  ]),
  lesson('logic', 1, 2, 'ផ្គូផ្គង', '🧩', [
    ['🐝 ចូលចិត្តអ្វី?', '🌸', '🚗', '🪑', 'ឃ្មុំចូលចិត្តផ្កា'],
    ['ពេលភ្លៀង យើងប្រើអ្វី?', '☂️', '🕶️', '🧸', 'ឆ័ត្រការពារពីភ្លៀង'],
    ['🐟 រស់នៅឯណា?', '🌊', '🌵', '☁️', 'ត្រីរស់ក្នុងទឹក'],
    ['ពេលយប់ យើងឃើញអ្វី?', '🌙', '🌈', '☀️', 'ព្រះច័ន្ទរះពេលយប់'],
    ['🔑 ប្រើជាមួយអ្វី?', '🔒', '🍎', '🎈', 'កូនសោបើកមេសោ'],
  ]),
  lesson('logic', 2, 1, 'លំនាំលេខ', '🧠', [
    ['2, 4, 6, 8, ?', '10', '9', '12', 'បូក ២ រាល់ដង'],
    ['5, 10, 15, ?', '20', '25', '16', 'បូក ៥ រាល់ដង'],
    ['20, 17, 14, ?', '11', '12', '10', 'ដក ៣ រាល់ដង'],
    ['1, 2, 4, 8, ?', '16', '10', '12', 'គុណ ២ រាល់ដង'],
    ['1, 4, 7, 10, ?', '13', '12', '14', 'បូក ៣ រាល់ដង'],
  ]),
  lesson('logic', 2, 2, 'គិតរកហេតុផល', '🔍', [
    ['ដារ៉ាខ្ពស់ជាងសុខ។ សុខខ្ពស់ជាងលី។ អ្នកណាខ្ពស់ជាងគេ?', 'ដារ៉ា', 'សុខ', 'លី', 'ដារ៉ា > សុខ > លី'],
    ['ថ្ងៃនេះថ្ងៃចន្ទ។ ស្អែកថ្ងៃអ្វី?', 'អង្គារ', 'អាទិត្យ', 'ពុធ', 'បន្ទាប់ពីចន្ទគឺអង្គារ'],
    ['ឆ្មា ២ ក្បាល មានជើងប៉ុន្មាន?', '8', '4', '6', '2 × 4 = 8'],
    ['មួយណាមិនដូចគេ? ត្រីកោណ ការ៉េ រង្វង់', 'រង្វង់', 'ត្រីកោណ', 'ការ៉េ', 'រង្វង់គ្មានជ្រុង'],
    ['ខ្ញុំមានស្ករ ៥ ឲ្យមិត្ត ២។ នៅសល់ប៉ុន្មាន?', '3', '7', '2', '5 − 2 = 3'],
  ]),
  lesson('logic', 3, 1, 'លំនាំពិបាក', '🚀', [
    ['1, 4, 9, 16, ?', '25', '20', '32', '1², 2², 3², 4², 5²'],
    ['1, 1, 2, 3, 5, ?', '8', '7', '10', 'បូកលេខពីរខាងមុខ'],
    ['100, 50, 25, ? (ពាក់កណ្ដាល)', '12.5', '10', '15', '25 ÷ 2 = 12.5'],
    ['2, 6, 12, 20, ?', '30', '28', '24', 'បូក 4, 6, 8, 10'],
    ['3, 6, 11, 18, ?', '27', '25', '29', 'បូក 3, 5, 7, 9'],
  ]),
  lesson('logic', 3, 2, 'ល្បងប្រាជ្ញា', '💡', [
    ['នាឡិកាម៉ោង 3:00។ ក្រោយ 90 នាទី ម៉ោងប៉ុន្មាន?', '4:30', '4:00', '5:30', '90 នាទី = 1 ម៉ោង 30 នាទី'],
    ['ខ្មៅដៃ 3 ថ្លៃ 1500៛។ 5 ថ្លៃប៉ុន្មាន?', '2500៛', '2000៛', '3000៛', '1 ថ្លៃ 500៛'],
    ['ម៉ាក់មានកូន 3 នាក់ ក្នុងនោះ សុខា ជាកូនទី១ សុភា ជាកូនទី២។ នៅសល់ប៉ុន្មាននាក់ទៀត?', '1', '2', '3', '3 − 2 = 1'],
    ['គូបមួយមានមុខប៉ុន្មាន?', '6', '4', '8', 'លើ ក្រោម និងចំហៀង 4'],
    ['ថ្ងៃនេះថ្ងៃសុក្រ។ 10 ថ្ងៃទៀតជាថ្ងៃអ្វី?', 'ចន្ទ', 'អាទិត្យ', 'អង្គារ', '7 ថ្ងៃ = សុក្រ, +3 = ចន្ទ'],
  ]),
  lesson('logic', 1, 3, 'មួយណាខុសគេ', '🤔', [
    ['មួយណាមិនមែនសត្វ?', '🚗', '🐶', '🐱', 'ឡានជាយានជំនិះ'],
    ['មួយណាមិនអាចញ៉ាំបាន?', '🔑', '🍌', '🍞', 'កូនសោមិនមែនម្ហូប'],
    ['មួយណាហោះបាន?', '🐦', '🐘', '🐢', 'បក្សីមានស្លាប'],
    ['មួយណាប្រើសម្រាប់សរសេរ?', '✏️', '🥄', '🧦', 'ខ្មៅដៃប្រើសរសេរ'],
    ['មួយណាក្ដៅ?', '🔥', '🧊', '❄️', 'ភ្លើងក្ដៅ'],
  ]),
  lesson('logic', 1, 4, 'មុន និង ក្រោយ', '🌱', [
    ['🥚 ញាស់ចេញជាអ្វី?', '🐥', '🐶', '🐟', 'ពងមាន់ញាស់ជាកូនមាន់'],
    ['គ្រាប់ពូជដុះជាអ្វី?', '🌳', '🪨', '🚲', 'គ្រាប់ពូជដុះជាដើមឈើ'],
    ['ក្រោយភ្លៀង អាចឃើញអ្វី?', '🌈', '❄️', '🌋', 'ឥន្ធនូលេចក្រោយភ្លៀង'],
    ['មុនញ៉ាំបាយ យើងធ្វើអ្វី?', '🧼 លាងដៃ', '🛌 គេង', '⚽ លេងបាល់', 'លាងដៃមុនញ៉ាំ'],
    ['ពេលព្រឹក អ្វីរះឡើង?', '☀️', '🌙', '⭐', 'ព្រះអាទិត្យរះពេលព្រឹក'],
  ]),
  lesson('logic', 2, 3, 'ទំនាក់ទំនង', '🔗', [
    ['ជើង → ស្បែកជើង។ ដៃ → ?', '🧤 ស្រោមដៃ', '🧢 មួក', '👓 វ៉ែនតា', 'ស្រោមដៃពាក់នឹងដៃ'],
    ['បក្សី → សំបុក។ ឃ្មុំ → ?', '🍯 សំបុកឃ្មុំ', '🌊 ទឹក', '🏠 ផ្ទះ', 'ឃ្មុំរស់ក្នុងសំបុកឃ្មុំ'],
    ['គ្រូ → សាលា។ គ្រូពេទ្យ → ?', '🏥 មន្ទីរពេទ្យ', '🏪 ផ្សារ', '🏦 ធនាគារ', 'គ្រូពេទ្យធ្វើការនៅមន្ទីរពេទ្យ'],
    ['ត្រី → ហែល។ បក្សី → ?', 'ហោះ', 'វារ', 'ជីក', 'បក្សីហោះ'],
    ['ថ្ងៃ → ព្រះអាទិត្យ។ យប់ → ?', '🌙', '🌈', '🔥', 'ព្រះច័ន្ទភ្លឺពេលយប់'],
  ]),
  lesson('logic', 2, 4, 'លំនាំលេខ ២', '🎯', [
    ['3, 6, 9, 12, ?', '15', '14', '18', 'បូក ៣ រាល់ដង'],
    ['10, 20, 30, ?', '40', '35', '50', 'បូក ១០ រាល់ដង'],
    ['30, 25, 20, ?', '15', '10', '18', 'ដក ៥ រាល់ដង'],
    ['1, 3, 5, 7, ?', '9', '8', '10', 'លេខសេស'],
    ['32, 16, 8, ?', '4', '2', '6', 'ចែកនឹង ២ រាល់ដង'],
  ]),
  lesson('logic', 3, 3, 'កូដសម្ងាត់', '🕵️', [
    ['A=1, B=2, C=3។ CAB = ?', '312', '123', '321', 'C=3, A=1, B=2'],
    ['🍎=2, 🍌=3។ 🍎 + 🍌 + 🍎 = ?', '7', '8', '5', '2 + 3 + 2 = 7'],
    ['⭐ × ⭐ = 25។ ⭐ = ?', '5', '10', '25', '5 × 5 = 25'],
    ['🔺 + 4 = 11។ 🔺 = ?', '7', '15', '6', '11 − 4 = 7'],
    ['🐱 + 🐱 = 18។ 🐱 = ?', '9', '8', '36', '18 ÷ 2 = 9'],
  ]),
  lesson('logic', 3, 4, 'ហេតុ និង ផល', '🌍', [
    ['បើទឹកត្រជាក់ដល់ 0°C វានឹង?', 'កក', 'ពុះ', 'ហួត', 'ទឹកកកនៅ 0°C'],
    ['បើរុក្ខជាតិគ្មានទឹក វានឹង?', 'ស្វិត', 'ធំលឿន', 'ចេញផ្កា', 'រុក្ខជាតិត្រូវការទឹក'],
    ['សត្វទាំងអស់ដកដង្ហើម។ ឆ្មាជាសត្វ។ ដូច្នេះ ឆ្មា?', 'ដកដង្ហើម', 'ហោះបាន', 'គ្មានជើង', 'ការសន្និដ្ឋានតាមហេតុផល'],
    ['ណារីចាស់ជាងសុខ ២ ឆ្នាំ។ សុខអាយុ ៨។ ណារីអាយុ?', '10', '6', '12', '8 + 2 = 10'],
    ['ក្នុងកន្ត្រកមានបាល់ក្រហមតែប៉ុណ្ណោះ។ យក ១ ចេញ វាពណ៌?', 'ក្រហម', 'ខៀវ', 'មិនដឹង', 'មានតែពណ៌ក្រហម'],
  ]),
];

/** How many lessons every subject has for each age. */
export const PER_LEVEL = 16;

/** The same numbers every time for the same seed, so that a lesson never changes under a child. */
function seeded(seed: number) {
  let n = seed;
  return (from: number, to: number) => {
    n = (n * 48271) % 2147483647;
    return from + (n % (to - from + 1));
  };
}
type Rand = ReturnType<typeof seeded>;
type Maker = (r: Rand) => Row;
const pickFrom = <T,>(r: Rand, list: readonly T[]) => list[r(0, list.length - 1)];
const some = <T,>(r: Rand, list: readonly T[], n: number) => {
  const rest = [...list];
  return Array.from({ length: n }, () => rest.splice(r(0, rest.length - 1), 1)[0]);
};
const numbers = (right: number, prompt: string, why: string, step = 1): Row =>
  [prompt, `${right}`, `${right + step}`, `${right > step ? right - step : right + 2 * step}`, why];

const THINGS = ['🍎', '🐟', '⭐', '🐥', '🎈', '🍌', '🐝', '⚽'];
const BIG_SMALL = ['🐜', '🐭', '🐱', '🐶', '🐮', '🐘'];
const GROUPS = [['🐶', '🐱', '🐮', '🐷'], ['🍎', '🍌', '🍇', '🍉'], ['🚗', '🚌', '🚲', '✈️'], ['✏️', '📖', '🎒', '📏'], ['👕', '👖', '🧦', '👗']];
const COLOURS = ['🔴', '🔵', '🟢', '🟡', '🟣'];

const addTo = (top: number): Maker => (r) => { const a = r(1, top - 1); const b = r(1, top - a); return sum(a, '+', b); };
const takeFrom = (top: number): Maker => (r) => { const a = r(3, top); return sum(a, '−', r(1, a - 1)); };
const times = (top: number): Maker => (r) => sum(r(2, top), '×', r(2, 9));
const share = (top: number): Maker => (r) => { const b = r(2, 9); return sum(b * r(2, top), '÷', b); };
const countThings: Maker = (r) => count(pickFrom(r, THINGS), r(2, 9));
const sequence = (stepTop: number, down = false): Maker => (r) => {
  const step = r(2, stepTop);
  const from = down ? step * r(5, 9) : r(1, 10);
  const terms = [0, 1, 2, 3].map((i) => from + (down ? -i : i) * step);
  return numbers(from + (down ? -4 : 4) * step, `${terms.join(', ')}, ?`, `${down ? 'ដក' : 'បូក'} ${step} រាល់ដង`, 1);
};
const doubling: Maker = (r) => { const a = r(1, 6); return numbers(a * 16, `${a}, ${a * 2}, ${a * 4}, ${a * 8}, ?`, 'គុណ ២ រាល់ដង', a); };
const growing: Maker = (r) => {
  const a = r(1, 9), s = r(1, 4);
  const terms = [a, a + s, a + s * 3, a + s * 6];
  return numbers(a + s * 10, `${terms.join(', ')}, ?`, `បូក ${s}, ${s * 2}, ${s * 3}, ${s * 4}`, s);
};
const percent: Maker = (r) => { const p = pickFrom(r, [10, 20, 25, 50]); const whole = r(2, 12) * 20; return numbers((whole * p) / 100, `${p}% នៃ ${whole} = ?`, `${whole} × ${p} ÷ 100`, 5); };
const bigger: Maker = (r) => { const [a, b, c] = some(r, [12, 25, 38, 41, 57, 63, 74, 89, 96], 3).sort((x, y) => y - x); return ['លេខមួយណាធំជាងគេ?', `${a}`, `${b}`, `${c}`, `${a} ធំជាងគេ`]; };
const missingAdd: Maker = (r) => { const a = r(2, 40), b = r(2, 40); return numbers(b, `${a} + ? = ${a + b}`, `${a + b} − ${a} = ${b}`); };
const equation: Maker = (r) => { const x = r(2, 12), m = r(2, 6), c = r(1, 20); return numbers(x, `${m} × ? + ${c} = ${m * x + c}`, `(${m * x + c} − ${c}) ÷ ${m} = ${x}`); };

const colourPattern: Maker = (r) => {
  const [a, b, c] = some(r, COLOURS, 3);
  const shape = pickFrom(r, [[a, b], [a, a, b], [a, b, b]]);
  const row = [...shape, ...shape, ...shape].slice(0, shape.length * 2);
  return [`${row.join(' ')} ?`, shape[0], shape[0] === a ? b : a, c, 'លំនាំដដែលៗ'];
};
const stranger: Maker = (r) => {
  const [mine, other] = some(r, GROUPS, 2);
  const two = some(r, mine, 2);
  return ['មួយណាខុសពីគេ?', pickFrom(r, other), two[0], two[1], 'ពីរទៀតនៅក្រុមតែមួយ'];
};
const biggest: Maker = (r) => {
  const chosen = some(r, BIG_SMALL, 3).sort((x, y) => BIG_SMALL.indexOf(y) - BIG_SMALL.indexOf(x));
  const large = r(0, 1) === 1;
  return [large ? 'មួយណាធំជាងគេ?' : 'មួយណាតូចជាងគេ?', chosen[large ? 0 : 2], chosen[1], chosen[large ? 2 : 0], 'ប្រៀបធៀបទំហំ'];
};
const sameAs: Maker = (r) => {
  const [a, b, c] = some(r, [...THINGS, ...BIG_SMALL], 3);
  return [`រកអ្វីដែលដូច  ${a}`, a, b, c, 'ដូចគ្នាបេះបិទ'];
};
const whoIsTaller: Maker = (r) => {
  const [a, b, c] = some(r, ['ដារ៉ា', 'សុខ', 'លី', 'ណារី', 'វុទ្ធី', 'ចិន្ដា'], 3);
  const [word, last] = pickFrom(r, [['ខ្ពស់ជាង', 'ខ្ពស់ជាងគេ'], ['ចាស់ជាង', 'ចាស់ជាងគេ'], ['រត់លឿនជាង', 'រត់លឿនជាងគេ']]);
  return [`${a}${word}${b}។ ${b}${word}${c}។ អ្នកណា${last}?`, a, b, c, `${a} > ${b} > ${c}`];
};
const symbols: Maker = (r) => {
  const [p, q] = some(r, THINGS, 2);
  const x = r(2, 9), y = r(2, 9);
  return numbers(x + y * 2, `${p}=${x}, ${q}=${y}។ ${p} + ${q} + ${q} = ?`, `${x} + ${y} + ${y}`);
};

const letterAt = (r: Rand) => r(0, CONSONANTS.length - 1);
const exampleAt = (r: Rand) => r(0, EXAMPLES.length - 1);
const after: Maker = (r) => nextLetter(letterAt(r));
const earlier: Maker = (r) => previousLetter(letterAt(r));
const starts: Maker = (r) => firstLetter(exampleAt(r));
const picture: Maker = (r) => findPicture(exampleAt(r));
const which: Maker = (r) => series(CONSONANTS[letterAt(r)]);
const between: Maker = (r) => {
  const i = r(1, CONSONANTS.length - 2);
  return [`«${CONSONANTS[i - 1]}» ▢ «${CONSONANTS[i + 1]}»  បាត់អក្សរអ្វី?`, CONSONANTS[i], near(i, 2), near(i, -2), `${CONSONANTS[i - 1]} ${CONSONANTS[i]} ${CONSONANTS[i + 1]}`];
};
const sameSeries: Maker = (r) => {
  const a = r(0, 1) === 1;
  const inside = CONSONANTS.filter((c) => A_SERIES.has(c) === a);
  const outside = CONSONANTS.filter((c) => A_SERIES.has(c) !== a);
  const [x, y] = some(r, outside, 2);
  return [`មួយណាជាពួក${a ? ' អ' : ' អ៊'}?`, pickFrom(r, inside), x, y, a ? 'ពួកអ (អឃោសៈ)' : 'ពួកអ៊ (ឃោសៈ)'];
};

type Kind = [title: string, icon: string, make: Maker];
const PLANS: Record<QuizLesson['subject'], Record<1 | 2 | 3, Kind[]>> = {
  math: {
    1: [['រាប់រូប', '🍎', countThings], ['បូកដល់ ៥', '➕', addTo(5)], ['បូកដល់ ១០', '🔟', addTo(10)], ['ដកលេខតូច', '➖', takeFrom(10)]],
    2: [['បូកដល់ ១០០', '➕', addTo(99)], ['ដកដល់ ១០០', '➖', takeFrom(99)], ['មេគុណ', '✖️', times(9)], ['ចែកស្មើ', '🍰', share(9)], ['លេខបាត់', '🕳️', missingAdd], ['ធំ ឬ តូច', '⚖️', bigger]],
    3: [['គុណលេខធំ', '✖️', times(25)], ['ចែកលេខធំ', '➗', share(20)], ['ភាគរយ', '💯', percent], ['រកលេខ', '🔍', equation], ['ស៊េរីលេខ', '📈', growing], ['បូកលេខធំ', '🚀', addTo(999)]],
  },
  khmer: {
    1: [['ស្គាល់អក្សរ', '🔤', starts], ['រករូប', '🖼️', picture], ['អក្សរបន្ទាប់', '➡️', after]],
    2: [['អក្សរបន្ទាប់', '➡️', after], ['អក្សរមុន', '⬅️', earlier], ['អក្សរបាត់', '🕳️', between], ['រូប និង អក្សរ', '🖼️', starts]],
    3: [['ពួកអ ពួកអ៊', '📚', which], ['រកក្រុម', '🧩', sameSeries], ['អក្សរបាត់', '🕳️', between], ['អក្សរមុន', '⬅️', earlier]],
  },
  logic: {
    1: [['លំនាំពណ៌', '🔴', colourPattern], ['រកអ្វីដូចគ្នា', '👯', sameAs], ['ធំ និង តូច', '🐘', biggest], ['មួយណាខុសគេ', '🤔', stranger]],
    2: [['លំនាំលេខ', '🔢', sequence(9)], ['រាប់ថយក្រោយ', '⏬', sequence(6, true)], ['អ្នកណាខ្លាំង', '🏃', whoIsTaller], ['ក្រុមខុសគ្នា', '🤔', stranger]],
    3: [['គុណជាលំនាំ', '🧮', doubling], ['លំនាំកើនឡើង', '📈', growing], ['រូបជាលេខ', '🔐', symbols], ['ប្រៀបធៀប', '⚖️', whoIsTaller], ['ស៊េរីថយ', '⏬', sequence(12, true)]],
  },
};

/** Fills each subject and age up to PER_LEVEL lessons, after the hand-written ones. */
function generated(written: QuizLesson[]): QuizLesson[] {
  return (['math', 'khmer', 'logic'] as const).flatMap((subject, s) => ([1, 2, 3] as const).flatMap((level) => {
    const have = written.filter((l) => l.subject === subject && l.level === level).length;
    const plan = PLANS[subject][level];
    return Array.from({ length: PER_LEVEL - have }, (_, i) => {
      const order = have + i + 1;
      const [title, icon, make] = plan[i % plan.length];
      const r = seeded(s * 100003 + level * 7919 + order * 131 + 1);
      const rows: Row[] = [];
      // no question twice in a lesson, and three different answers to each
      for (let tries = 0; rows.length < 5 && tries < 200; tries++) {
        const row = make(r);
        if (new Set(row.slice(1, 4)).size === 3 && !rows.some((x) => x[0] === row[0] && x[1] === row[1])) rows.push(row);
      }
      return lesson(subject, level, order, `${title} ${Math.floor(i / plan.length) + 1}`, icon, rows);
    });
  }));
}

const WRITTEN = [...MATH, ...KHMER, ...LOGIC];
export const QUIZZES: QuizLesson[] = [...WRITTEN, ...generated(WRITTEN)];
export const starsFor = (mistakes: number) => (mistakes === 0 ? 3 : mistakes <= 2 ? 2 : 1);
