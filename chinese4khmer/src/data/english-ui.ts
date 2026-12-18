// English for chapter titles, grammar lessons, conversations and the interface.
// Lesson data is listed in the same order as the Khmer it translates.
import { UNITS } from './course';
import { DIALOGUES } from './dialogues';
import { GRAMMAR } from './grammar';

const TITLES: Record<string, string> = {
  greet: 'Greetings', numbers: 'Numbers 1 to 10', people: 'People and family', food: 'Food and drinks', town: 'Shopping and places',
  time: 'Time', colors: 'Colors', actions: 'Daily activities', weather: 'Weather', health: 'Body and health', travel: 'Travel',
  animals: 'Animals', clothes: 'Clothes', home: 'At home', school: 'At school', feelings: 'Feelings', work: 'Work',
  restaurant: 'At the restaurant', taste: 'Tastes', fruit: 'Fruit and vegetables', city: 'In the city', directions: 'Directions',
  hobbies: 'Hobbies and sport', nature: 'Nature', countries: 'Countries and languages', bignumbers: 'Big numbers and money',
  questions: 'Question words', adjectives: 'Adjectives', festivals: 'Festivals and ceremonies', emergency: 'Emergencies',
  phone: 'Phone and internet', hotel: 'Staying at a hotel', business: 'Business and trade', interview: 'Job interview',
  cooking: 'Cooking', personality: 'Personality', phrases: 'Everyday phrases', dates: 'Days and dates', farm: 'Farming', airport: 'At the airport',
};

/** id -> [title, explanation, example meanings, quiz meanings] */
const GRAMMAR_EN: Record<string, [string, string, string, string]> = {
  shi: ['是 (to be)', 'Use 是 to say that A is B. The negative is 不是.', 'I am a student.|He is a teacher.|I am not a doctor.', 'I am Cambodian.|She is not a teacher.'],
  hen: ['很 + adjective', 'In Chinese an adjective does not need 是. Put 很 in front of it.', 'I am very happy.|The weather is very hot.|Chinese is not hard.', 'This dish is tasty.|It is not cold today.'],
  ma: ['Questions with 吗', 'Add 吗 to the end of a sentence to make a yes/no question.', 'How are you?|Are you a student?|Do you like tea?', 'Are you tired?|Is he a doctor?'],
  bumei: ['不 and 没', '不 negates habits or the future. 没 negates something that did not happen. “Not have” is always 没有.', 'I don’t drink coffee.|I didn’t eat breakfast.|I have no money.', 'I have no time.|I am not going tomorrow.'],
  de: ['的 (possession)', '的 shows who owns something. The owner comes first, the reverse of Khmer order.', 'my book|his phone|the teacher’s desk', 'This is my bag.|Your name sounds lovely.'],
  you: ['有 (to have)', '有 means “to have” or “there is”. The negative is 没有.', 'I have one older brother.|There is a bank here.|Do you have a question?', 'I have two cats.|There is no fridge at home.'],
  zai: ['在 (at)', '在 tells where something is. With an action, the place goes before the verb.', 'Mom is at home.|The bank is ahead.|I study at school.', 'Where is the toilet?|He works at a company.'],
  xiangyao: ['想 and 要', '想 is a gentle “would like to”. 要 is “need” or “will”, and is firmer.', 'I would like to drink water.|I’ll take this one.|Where do you want to go?', 'I want to travel to China.|Waiter, I’d like a cup of tea.'],
  hui: ['会, 能 and 可以', '会 means knowing how (learned). 能 means being able. 可以 means being allowed.', 'I can speak Chinese.|Can you help me?|May I take photos here?', 'He can swim.|May I come in?'],
  le: ['了 (completed)', '了 shows that an action has happened or a situation has changed.', 'I have eaten.|It has started raining.|I bought two books.', 'He has left.|The weather has turned cold.'],
  guo: ['过 (ever)', '过 shows past experience, “have ever”. The negative is 没 + verb + 过.', 'I have been to Beijing.|Have you ever eaten durian?|I have never seen snow.', 'I have studied English before.|He has never been to my house.'],
  zhengzai: ['正在 (-ing)', 'Put 正在 or 在 before a verb to say the action is happening now.', 'I am studying.|He is sleeping.|Mom is cooking.', 'Dad is watching television.|They are playing ball.'],
  bi: ['比 (than)', 'Use 比 to compare. Do not put 很 before the adjective.', 'He is taller than me.|Today is hotter than yesterday.|Mangoes are sweeter than apples.', 'A plane is faster than a train.|My brother is taller than me.'],
  yedou: ['也 and 都', '也 means “also”. 都 means “all”. Both go after the subject and before the verb.', 'I like tea too.|We are all students.|They are all coming too.', 'If you go, I’ll go too.|They are all busy.'],
  measure: ['Measure words', 'A measure word goes between a number and a noun: 个 (general), 本 (books), 杯 (cups), 只 (animals).', 'three people|one book|two glasses of water', 'I’d like a cup of coffee.|He has one dog.'],
  tai: ['太…了 (too)', '太…了 means “too …” or “so …”.', 'That’s too expensive!|That’s great!|It is too hot today.', 'This piece of clothing is too big.|So tired!'],
  qing: ['请 (please)', 'Put 请 before a verb to ask politely.', 'Please sit down.|Please have some tea.|Please speak a little slower.', 'Please open the door.|Please wait a moment.'],
  he: ['和 (and)', '和 joins nouns or pronouns. It is not used to join two sentences.', 'Dad and Mom.|I like fish and chicken.|He and I are friends.', 'I’d like rice and soup.|My brother and I both like football.'],
  yinwei: ['因为…所以 (because…so)', 'Used as a pair: 因为 (because) and 所以 (so).', 'It is raining, so I am not going.|He was tired, so he went to sleep.|I like it, so I study it.', 'It is too expensive, so I won’t buy it.|He was ill, so he did not come.'],
  jiduoshao: ['几 and 多少', '几 asks about small numbers (under ten) and needs a measure word. 多少 asks about any amount.', 'How old are you?|What time is it now?|How much is this?', 'How many people are in your family?|How much is the phone?'],
};

/** id -> [title, lines, questions]; each question is "question|right answer|wrong|wrong", as in dialogues.ts */
const DIALOGUE_EN: Record<string, [string, string[], string[]]> = {
  hello: ['Meeting for the first time', ['Hello! What is your name?', 'My name is Xiaoming. And you?', 'My name is Dara. Nice to meet you.', 'Nice to meet you too.'],
    ['What is the second speaker’s name?|Xiaoming|Dara|Lina', 'What are they doing?|Getting to know each other|Shopping|Eating']],
  market: ['Buying fruit', ['How much are the mangoes?', 'Five yuan per jin.', 'Too expensive, make it a bit cheaper.', 'All right, four yuan.'],
    ['What is the final price?|Four yuan|Five yuan|Ten yuan', 'What are they buying?|Mangoes|Bananas|Watermelon']],
  restaurant: ['At the restaurant', ['What would you like to eat?', 'I would like noodles.', 'And to drink?', 'A cup of tea, thank you.'],
    ['What do they want to eat?|Noodles|Rice|Bread', 'What do they drink?|Tea|Coffee|Juice']],
  taxi: ['Taking a taxi', ['Hello, where are you going?', 'I am going to the airport.', 'Is it far?', 'Not far, twenty minutes.'],
    ['Where are they going?|The airport|The market|The school', 'How long does it take?|Twenty minutes|Ten minutes|One hour']],
  doctor: ['Seeing the doctor', ['What is wrong?', 'I have a headache and a fever.', 'Take this medicine and drink plenty of water.', 'All right, thank you, doctor.'],
    ['What hurts?|Head|Stomach|Teeth', 'What does the doctor say to do?|Drink lots of water|Exercise|Go to work']],
  time: ['Asking the time', ['What time is it now?', 'Half past eight.', 'Oh, I have to go to class!', 'Hurry up and go!'],
    ['What time is it?|Half past eight|Eight o’clock|Half past nine', 'Where does the person asking need to go?|To class|To the market|Home']],
  weather: ['The weather', ['What is the weather like today?', 'Very hot, and it will rain this afternoon.', 'Then I will take an umbrella.', 'Yes, don’t forget.'],
    ['What will the afternoon be like?|Rainy|Cold|Very windy', 'What are they taking?|An umbrella|A hat|A jacket']],
  family: ['Talking about family', ['How many people are in your family?', 'Four: Dad, Mom, my younger sister and me.', 'How old is your sister?', 'She is ten.'],
    ['How many people are in the family?|Four|Three|Five', 'How old is the younger sister?|Ten|Seven|Twelve']],
  hotel: ['Checking in', ['Hello, I have booked a room.', 'May I see your passport, please?', 'Here you are. Is there breakfast?', 'Yes, from seven to ten.'],
    ['What does the staff member ask to see?|A passport|Money|A plane ticket', 'When does breakfast end?|Ten o’clock|Nine o’clock|Seven o’clock']],
  phone: ['Phoning a friend', ['Hello, where are you?', 'I am at the school gate.', 'Wait for me for five minutes.', 'Okay, no rush.'],
    ['Where is the friend?|At the school gate|Inside the house|At the market', 'How many minutes must they wait?|Five minutes|Ten minutes|One minute']],
  job: ['Job interview', ['Please introduce yourself.', 'My name is Sophie, and I am twenty-five.', 'Can you speak Chinese?', 'A little. I study every day.'],
    ['How old are they?|25|20|30', 'How well do they speak Chinese?|A little|Very fluently|Not at all']],
  newyear: ['Chinese New Year', ['Happy Spring Festival!', 'Wishing you wealth!', 'This red envelope is for you.', 'Thank you so much!'],
    ['What festival is this?|Chinese New Year|A birthday|A wedding', 'What do they receive?|A red envelope|A cake|Flowers']],
};

/** Interface text. {n} stands for any number. */
const UI: Record<string, string> = {
  'រៀន': 'Learn', 'សំឡេង': 'Sounds', 'ហាត់': 'Practice', 'តារាង': 'Ranking', 'បេសកកម្ម': 'Quests', 'ហាង': 'Shop', 'ពាក្យ': 'Words', 'ខ្ញុំ': 'Me',
  'រៀនចិន': 'Learn Chinese', 'កំពុងផ្ទុក…': 'Loading…', 'មិត្ត': 'friend', 'បន្ត': 'Continue', 'ចាកចេញ': 'Leave', 'ពិនិត្យ': 'Check',
  'ទទួលបានបេះដូង': 'Earn a heart', 'កាតពាក្យ': 'Flashcards', 'ត្រឡប់ រួចចងចាំ': 'Flip and remember', 'ប្រកួតល្បឿន': 'Speed round',
  'កំណត់ត្រា {n}': 'Best {n}', 'រំលឹកពាក្យខុស': 'Review mistakes', '{n} ពាក្យ': '{n} words',
  'វេយ្យាករណ៍ ({n}/{n})': 'Grammar ({n}/{n})', 'ការសន្ទនា ({n}/{n})': 'Conversations ({n}/{n})',
  '🎯 គោលដៅថ្ងៃនេះ': '🎯 Today’s goal', '🏆 សប្ដាហ៍នេះ': '🏆 This week', '{n} XP · {n} មេរៀន': '{n} XP · {n} lessons', 'មើលតារាង': 'View ranking',
  'គោលដៅថ្ងៃនេះ {n}/{n} XP': 'Today’s goal {n}/{n} XP', 'ជំពូក {n} · {n}/{n}': 'Chapter {n} · {n}/{n}', '⏩ ប្រឡងរំលង': '⏩ Test out',
  'លទ្ធផលស្វែងរក ({n})': 'Search results ({n})', 'ពាក្យដែលបានរៀន ({n})': 'Words learned ({n})', 'បញ្ចប់មេរៀនដំបូង ដើម្បីឃើញពាក្យនៅទីនេះ។': 'Finish your first lesson to see words here.',
  'ជំហានដំបូង': 'First step', 'រៀន ៧ ថ្ងៃជាប់': '7 days in a row', '១០០ XP': '100 XP', 'ចប់ ៥ ជំពូក': 'Finish 5 chapters', 'ចប់ ១៥ ជំពូក': 'Finish 15 chapters', 'ចប់គ្រប់មេរៀន': 'Finish every lesson',
  'ថ្ងៃជាប់': 'Day streak', 'មេរៀន': 'Lessons', 'ទំហំអក្សរ': 'Text size', 'តូច': 'Small', 'មធ្យម': 'Medium', 'ធំ': 'Large', 'មេដាយ': 'Medals',
  'ពាក្យថ្មី {n}': 'New words {n}', 'ផ្គូផ្គង': 'Matching', 'ស្ដាប់': 'Listening', 'អានអក្សរ': 'Reading', 'ចងចាំ': 'Recall', 'វាយ Pinyin': 'Type pinyin', 'ប្រយោគ': 'Sentences', 'រំលឹក': 'Review',
  'ល្អណាស់!': 'Great job!', 'ត្បូង': 'Gems', 'កំហុស': 'Mistakes', 'អ្នកទទួលបានបេះដូង ១': 'You earned 1 heart',
  'មិនទាន់ជាប់ទេ': 'Not passed yet', 'អាចខុសបានត្រឹម {n} ដង។ រៀនមេរៀនបន្តិចទៀត រួចសាកម្ដងទៀត។': 'Only {n} mistakes are allowed. Study a few more lessons, then try again.',
  'អស់បេះដូងហើយ': 'Out of hearts', 'រង់ចាំ ៣០ នាទី សម្រាប់បេះដូង ១ ឬបំពេញវាឥឡូវនេះ។ ការហាត់ក៏ផ្ដល់បេះដូងដែរ។': 'Wait 30 minutes for 1 heart, or refill now. Practice also gives hearts.',
  'បំពេញបេះដូង 💎 {n}': 'Refill hearts 💎 {n}',
  'ពាក្យថ្មី': 'New word', 'តើពាក្យនេះមានន័យដូចម្ដេច?': 'What does this word mean?', 'ជ្រើសរើសពាក្យចិន': 'Choose the Chinese word', 'ស្ដាប់ រួចជ្រើសរើស': 'Listen and choose',
  'ជ្រើសរើស Pinyin ត្រឹមត្រូវ': 'Choose the correct pinyin', 'អានអក្សរចិននេះ': 'Read these characters', 'ជ្រើសរើសសំឡេងត្រឹមត្រូវ': 'Choose the correct tones',
  'វាយ Pinyin (មិនបាច់ដាក់សំឡេង)': 'Type the pinyin (no tone marks needed)', 'ប្រយោគនេះមានន័យដូចម្ដេច?': 'What does this sentence mean?',
  'តម្រៀបជាភាសាចិន': 'Put it in Chinese order', 'ត្រឹមត្រូវ!': 'Correct!', 'មិនទាន់ត្រូវទេ': 'Not quite', 'ត្រូវ {n} ដងជាប់គ្នា!': '{n} in a row!', 'ចម្លើយ': 'Answer',
  'ផ្គូផ្គងពាក្យ': 'Match the words', 'មិនត្រូវគ្នាទេ សាកម្ដងទៀត': 'Not a match, try again',
  'ចប់ហើយ!': 'Done!', 'ចាំបាន {n}/{n} ពាក្យ': 'Remembered {n}/{n} words', 'ពាក្យដែលមិនទាន់ចាំ ស្ថិតនៅក្នុងការរំលឹកពាក្យខុស។': 'Words you missed are in Review mistakes.',
  'ចុចដើម្បីត្រឡប់': 'Tap to flip', '🤔 មិនទាន់ចាំ': '🤔 Not yet', '✅ ចាំហើយ': '✅ Got it',
  'អស់ពេល!': 'Time’s up!', 'ត្រូវ {n} ពាក្យ · +{n} XP': '{n} words right · +{n} XP', '🎉 កំណត់ត្រាថ្មី!': '🎉 New record!', 'កំណត់ត្រា៖ {n}': 'Best: {n}', 'ពិន្ទុ៖ {n}': 'Score: {n}',
  'យល់ហើយ!': 'Got it!', 'អ្នកបានរំលឹកមេរៀននេះ': 'You reviewed this lesson', 'ឧទាហរណ៍': 'Examples', 'បំពេញចន្លោះ': 'Fill the blank', 'ហាត់សំណួរ': 'Practice questions',
  'អានចប់ហើយ!': 'Finished reading!', 'អ្នកបានរំលឹកការសន្ទនានេះ': 'You reviewed this conversation', '⏹ បញ្ឈប់': '⏹ Stop', '▶️ ស្ដាប់ទាំងអស់': '▶️ Play all', 'ខ្មែរ': 'Meaning',
  'ចុចលើប្រយោគ ដើម្បីស្ដាប់': 'Tap a sentence to hear it', 'ឆ្លើយសំណួរ': 'Answer questions',
  'ពាក្យទាំងអស់ ({n})': 'All words ({n})', '💪 ហាត់ជំពូកនេះ': '💪 Practice this chapter',
  'មិនអាចទាញយកអក្សរបានទេ។ សូមពិនិត្យអ៊ីនធឺណិត។': 'Could not load the character. Check your internet connection.',
  'មើលលំដាប់គូស': 'Watch stroke order', 'គូសតាមលំដាប់ លើប្រអប់': 'Draw each stroke in order in the box', 'ចប់ហើយ! កំហុស {n} ដង': 'Done! {n} mistakes', 'ហាត់សរសេរ': 'Practice writing',
  'ចូលរៀនរាល់ថ្ងៃ': 'Daily check-in', 'ថ្ងៃ {n}': 'Day {n}', 'បានទទួលថ្ងៃនេះហើយ': 'Already collected today', 'ទទួល 💎 {n}': 'Collect 💎 {n}', 'បេសកកម្មថ្ងៃនេះ': 'Today’s quests',
  '⏳ នៅសល់ {n} ថ្ងៃ {n} ម៉ោង': '⏳ {n} days {n} hours left', '⏳ នៅសល់ {n} ម៉ោង {n} នាទី': '⏳ {n} h {n} min left',
  '📭 បានបើកប្រអប់ហើយ': '📭 Chest opened', '🎁 បើកប្រអប់ 💎 {n}': '🎁 Open the chest 💎 {n}', '🔒 ទទួលរង្វាន់ទាំង ៣ ដើម្បីបើកប្រអប់': '🔒 Collect all 3 rewards to open the chest',
  'បេសកកម្មប្រចាំសប្ដាហ៍': 'Weekly quests', 'គោលដៅរយៈពេលវែង': 'Long-term goals', 'ទទួល': 'Collect', 'ទៅ': 'Go',
  'រកបាន {n} XP': 'Earn {n} XP', 'បញ្ចប់ {n} មេរៀន': 'Finish {n} lessons', 'មេរៀន {n} គ្មានកំហុស': '{n} lesson with no mistakes', 'ឆ្លើយត្រូវ {n} ដង': 'Answer correctly {n} times',
  'ហាត់ {n} ដង': 'Practice {n} time', 'បាន {n} ពិន្ទុ ក្នុងប្រកួតល្បឿន': 'Score {n} in the speed round', 'រៀន {n} ថ្ងៃ': 'Study on {n} days',
  'រៀន {n} ថ្ងៃជាប់គ្នា': '{n} days in a row', '{n} ពិន្ទុ ក្នុងប្រកួតល្បឿន': '{n} points in the speed round',
  'សំឡេងភាសាចិន': 'Chinese sounds', 'ចុចលើកាត ដើម្បីស្ដាប់ និងនិយាយតាម។': 'Tap a card to listen, then repeat.',
  'សំឡេងទី ១ · ខ្ពស់ស្មើ': 'Tone 1 · high and level', 'សំឡេងទី ២ · ឡើង': 'Tone 2 · rising', 'សំឡេងទី ៣ · ចុះរួចឡើង': 'Tone 3 · dipping', 'សំឡេងទី ៤ · ចុះខ្លាំង': 'Tone 4 · falling',
  'តារាងប្រចាំសប្ដាហ៍': 'Weekly ranking', 'ប្រកួតជាមួយគូប្រជែងកុំព្យូទ័រ (មិនមែនមនុស្សពិតទេ)។ ចាប់ផ្ដើមថ្មីរាល់ថ្ងៃច័ន្ទ។': 'You compete with computer rivals, not real people. It restarts every Monday.',
  'មាន់ឧស្សាហ៍': 'Busy Rooster', 'ដំរីចងចាំ': 'Memory Elephant', 'ស្វាឆ្លាត': 'Clever Monkey', 'ទន្សាយលឿន': 'Quick Rabbit', 'អណ្ដើកព្យាយាម': 'Steady Turtle',
  'អ្នកមាន 💎 {n}': 'You have 💎 {n}', 'បំពេញបេះដូង': 'Refill hearts', 'ការពារថ្ងៃជាប់': 'Streak freeze',
};

const DATA = new Map<string, string>();
const add = (km: string, en?: string) => { if (en) DATA.set(km, en); };

for (const u of UNITS) add(u.title, TITLES[u.id]);
for (const g of GRAMMAR) {
  const [title, explain, examples, quiz] = GRAMMAR_EN[g.id.slice(2)] ?? [];
  add(g.title, title);
  add(g.explain, explain);
  g.examples.forEach((e, i) => add(e.km, examples?.split('|')[i]));
  g.quiz.forEach((q, i) => add(q.km, quiz?.split('|')[i]));
}
for (const d of DIALOGUES) {
  const [title, lines, questions] = DIALOGUE_EN[d.id] ?? [];
  add(d.title, title);
  d.lines.forEach((line, i) => add(line.km, lines?.[i]));
  d.questions.forEach((q, i) => {
    const [question, ...options] = questions?.[i].split('|') ?? [];
    add(q.q, question);
    q.options.forEach((o, j) => add(o, options[j]));
  });
}

const toLatin = (n: string) => n.replace(/[០-៩]/g, (d) => String('០១២៣៤៥៦៧៨៩'.indexOf(d)));

/** English for a piece of Khmer text, or "" when there is none. */
export function tr(km: string): string {
  const exact = DATA.get(km) ?? UI[km];
  if (exact) return exact;
  const numbers: string[] = [];
  const pattern = km.replace(/[0-9០-៩]+/g, (n) => { numbers.push(toLatin(n)); return '{n}'; });
  let i = 0;
  return UI[pattern]?.replace(/\{n\}/g, () => numbers[i++]) ?? '';
}
