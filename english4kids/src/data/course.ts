import { MORE } from './more';
import { OLDER } from './older';
import { unit, type Unit, type Word, type Level } from './unit';

export * from './unit';

export const LEVELS: { id: Level; ages: string; name: string }[] = [
  { id: 1, ages: '4–6', name: '🐣' },
  { id: 2, ages: '7–9', name: '🐥' },
  { id: 3, ages: '10–12', name: '🦅' },
];

const LITTLE: Unit[] = [
  unit('animals', 'Animals', 'សត្វ', '🐶', '#f29e6d',
    'dog:🐶:ឆ្កែ, cat:🐱:ឆ្មា, bird:🐦:បក្សី, fish:🐟:ត្រី, cow:🐮:គោ, pig:🐷:ជ្រូក, duck:🦆:ទា, elephant:🐘:ដំរី',
    'I see a dog.:ខ្ញុំឃើញឆ្កែ; The cat is small.:ឆ្មាតូច'),
  unit('fruit', 'Fruit', 'ផ្លែឈើ', '🍎', '#e97b8a',
    'apple:🍎:ផ្លែប៉ោម, banana:🍌:ចេក, orange:🍊:ក្រូច, mango:🥭:ស្វាយ, grapes:🍇:ទំពាំងបាយជូរ, watermelon:🍉:ឪឡឹក, pineapple:🍍:ម្នាស់, coconut:🥥:ដូង',
    'I like mangoes.:ខ្ញុំចូលចិត្តស្វាយ; It is a banana.:វាជាផ្លែចេក'),
  unit('colors', 'Colors', 'ពណ៌', '🎨', '#a68ad8',
    'red:#e5534b:ក្រហម, blue:#4a90d9:ខៀវ, green:#4caf72:បៃតង, yellow:#f5cf3d:លឿង, pink:#f08bb4:ផ្កាឈូក, black:#3b3b3b:ខ្មៅ, white:#ffffff:ស, purple:#9366c4:ពណ៌ស្វាយ',
    'The apple is red.:ផ្លែប៉ោមពណ៌ក្រហម; I like blue.:ខ្ញុំចូលចិត្តពណ៌ខៀវ'),
  unit('numbers', 'Numbers', 'លេខ', '🔢', '#5fb8a0',
    'one:1️⃣:មួយ, two:2️⃣:ពីរ, three:3️⃣:បី, four:4️⃣:បួន, five:5️⃣:ប្រាំ, six:6️⃣:ប្រាំមួយ, seven:7️⃣:ប្រាំពីរ, eight:8️⃣:ប្រាំបី',
    'I have two hands.:ខ្ញុំមានដៃពីរ; I am six.:ខ្ញុំអាយុប្រាំមួយឆ្នាំ'),
  unit('family', 'Family', 'គ្រួសារ', '👨‍👩‍👧', '#6fa8dc',
    'mother:👩:ម៉ាក់, father:👨:ប៉ា, sister:👧:បងប្អូនស្រី, brother:👦:បងប្អូនប្រុស, baby:👶:ទារក, grandma:👵:យាយ, grandpa:👴:តា, family:👨‍👩‍👧‍👦:គ្រួសារ',
    'This is my mother.:នេះជាម៉ាក់របស់ខ្ញុំ; I love my family.:ខ្ញុំស្រលាញ់គ្រួសាររបស់ខ្ញុំ'),
  unit('body', 'My body', 'រាងកាយ', '🖐️', '#e8a86b',
    'eye:👁️:ភ្នែក, ear:👂:ត្រចៀក, nose:👃:ច្រមុះ, mouth:👄:មាត់, hand:✋:ដៃ, foot:🦶:ប្រអប់ជើង, tooth:🦷:ធ្មេញ, leg:🦵:ជើង',
    'This is my nose.:នេះជាច្រមុះរបស់ខ្ញុំ; Wash your hands.:លាងដៃរបស់អ្នក'),
  unit('school', 'School', 'សាលារៀន', '🏫', '#7fa7c9',
    'book:📖:សៀវភៅ, pencil:✏️:ខ្មៅដៃ, pen:🖊️:ប៊ិច, bag:🎒:កាបូប, ruler:📏:បន្ទាត់, school:🏫:សាលារៀន, teacher:🧑‍🏫:គ្រូ, scissors:✂️:កន្ត្រៃ',
    'Open your book.:បើកសៀវភៅរបស់អ្នក; I go to school.:ខ្ញុំទៅសាលារៀន'),
  unit('food', 'Food', 'ម្ហូប', '🍚', '#d9975b',
    'rice:🍚:បាយ, bread:🍞:នំប៉័ង, egg:🥚:ពង, milk:🥛:ទឹកដោះគោ, water:💧:ទឹក, soup:🍲:ស៊ុប, cake:🍰:នំខេក, chicken:🍗:សាច់មាន់',
    'I eat rice.:ខ្ញុំញ៉ាំបាយ; I drink water.:ខ្ញុំផឹកទឹក'),
  unit('clothes', 'Clothes', 'សម្លៀកបំពាក់', '👕', '#69b3b0',
    'shirt:👕:អាវ, pants:👖:ខោ, dress:👗:រ៉ូប, shoes:👟:ស្បែកជើង, hat:🧢:មួក, socks:🧦:ស្រោមជើង, glasses:👓:វ៉ែនតា, coat:🧥:អាវក្រៅ',
    'I wear a hat.:ខ្ញុំពាក់មួក; My shoes are new.:ស្បែកជើងរបស់ខ្ញុំថ្មី'),
  unit('home', 'My home', 'ផ្ទះ', '🏠', '#c98ca7',
    'house:🏠:ផ្ទះ, bed:🛏️:គ្រែ, chair:🪑:កៅអី, door:🚪:ទ្វារ, window:🪟:បង្អួច, lamp:💡:ចង្កៀង, clock:🕒:នាឡិកា, key:🔑:កូនសោ',
    'Close the door.:បិទទ្វារ; I am in bed.:ខ្ញុំនៅលើគ្រែ'),
  unit('weather', 'Weather', 'អាកាសធាតុ', '🌤️', '#7cb8e0',
    'sun:☀️:ព្រះអាទិត្យ, rain:🌧️:ភ្លៀង, cloud:☁️:ពពក, wind:🌬️:ខ្យល់, moon:🌙:ព្រះច័ន្ទ, star:⭐:ផ្កាយ, rainbow:🌈:ឥន្ធនូ, snow:❄️:ព្រិល',
    'The sun is hot.:ព្រះអាទិត្យក្ដៅ; I see a rainbow.:ខ្ញុំឃើញឥន្ធនូ'),
  unit('actions', 'Actions', 'សកម្មភាព', '🏃', '#8fbf6a',
    'run:🏃:រត់, walk:🚶:ដើរ, sleep:😴:គេង, eat:🍽️:ញ៉ាំ, read:📚:អាន, swim:🏊:ហែលទឹក, dance:💃:រាំ, sing:🎤:ច្រៀង',
    'I can swim.:ខ្ញុំចេះហែលទឹក; We read books.:ពួកយើងអានសៀវភៅ'),
  unit('toys', 'Toys', 'ប្រដាប់ក្មេងលេង', '🧸', '#e97b8a',
    'ball:⚽:បាល់, doll:🪆:តុក្កតា, kite:🪁:ខ្លែង, balloon:🎈:ប៉េងប៉ោង, teddy bear:🧸:ខ្លាឃ្មុំតុក្កតា, blocks:🧱:ដុំឥដ្ឋ, yo-yo:🪀:យ៉ូយ៉ូ, puzzle:🧩:ល្បែងផ្គុំរូប',
    'I have a ball.:ខ្ញុំមានបាល់; The balloon is red.:ប៉េងប៉ោងពណ៌ក្រហម'),
  unit('hello', 'Hello', 'ការស្វាគមន៍', '👋', '#6fa8dc',
    'hello:👋:សួស្ដី, goodbye:🚶:លាហើយ, thank you:🙏:អរគុណ, sorry:😔:សុំទោស, please:🥺:សូម, yes:✅:បាទ ចាស, no:❌:ទេ, good night:😴:រាត្រីសួស្ដី',
    'How are you?:អ្នកសុខសប្បាយទេ; My name is Bobo.:ខ្ញុំឈ្មោះ Bobo'),
  unit('bathroom', 'Bathroom', 'បន្ទប់ទឹក', '🛁', '#69b3b0',
    'soap:🧼:សាប៊ូ, toothbrush:🪥:ច្រាសដុសធ្មេញ, toilet:🚽:បង្គន់, bathtub:🛁:អាងងូតទឹក, mirror:🪞:កញ្ចក់ឆ្លុះ, sponge:🧽:អេប៉ុង, shower:🚿:ផ្កាឈូកទឹក, bucket:🪣:ធុងទឹក',
    'I use soap.:ខ្ញុំប្រើសាប៊ូ; Brush your teeth.:ដុសធ្មេញរបស់អ្នក'),
  unit('farm', 'Farm', 'កសិដ្ឋាន', '🐴', '#8fbf6a',
    'horse:🐴:សេះ, goat:🐐:ពពែ, sheep:🐑:ចៀម, buffalo:🐃:ក្របី, rabbit:🐰:ទន្សាយ, bee:🐝:ឃ្មុំ, ant:🐜:ស្រមោច, hen:🐔:មេមាន់',
    'The horse can run.:សេះចេះរត់; I see a rabbit.:ខ្ញុំឃើញទន្សាយ'),
  unit('treats', 'Treats', 'បង្អែម', '🍦', '#f08bb4',
    'ice cream:🍦:ការ៉េម, candy:🍬:ស្ករគ្រាប់, cookie:🍪:នំខូឃី, chocolate:🍫:សូកូឡា, juice:🧃:ទឹកផ្លែឈើ, donut:🍩:នំដូណាត់, popcorn:🍿:ពោតលីង, honey:🍯:ទឹកឃ្មុំ',
    'I like ice cream.:ខ្ញុំចូលចិត្តការ៉េម; The honey is sweet.:ទឹកឃ្មុំផ្អែម'),
];

export const UNITS: Unit[] = [...LITTLE, ...OLDER, ...MORE];

/** Letters with a word that starts with each, for the ABC page. */
export const ABC: Word[] = 'A:🍎:apple,B:🍌:banana,C:🐱:cat,D:🐶:dog,E:🥚:egg,F:🐟:fish,G:🍇:grapes,H:🎩:hat,I:🍦:ice cream,J:🧃:juice,K:🔑:key,L:🦁:lion,M:🌙:moon,N:👃:nose,O:🍊:orange,P:🐷:pig,Q:👸:queen,R:🌈:rainbow,S:☀️:sun,T:🐯:tiger,U:☂️:umbrella,V:🎻:violin,W:💧:water,X:🩻:x-ray,Y:🪀:yo-yo,Z:🦓:zebra'
  .split(',').map((row) => {
    const [letter, pic, en] = row.split(':');
    return { en, pic, km: letter };
  });

/** Asked, and read aloud, before the first lesson. */
export const AGE_QUESTION = 'How old are you?';
