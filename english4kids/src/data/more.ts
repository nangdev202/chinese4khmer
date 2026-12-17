import { unit, type Unit } from './unit';

// Same format as older.ts.
export const MORE: Unit[] = [
  // ---------- ages 4–6 ----------
  unit('bugs', 'Little creatures', 'សត្វតូចៗ', '🐞', '#8fbf6a',
    'snail:🐌:ខ្យង, spider:🕷️:ពីងពាង, ladybug:🐞:អណ្ដើកមាស, worm:🪱:ជន្លេន, mosquito:🦟:មូស, fly:🪰:រុយ, cricket:🦗:ចង្រិត, lizard:🦎:ជីងចក',
    'The snail is slow.:ខ្យងយឺត; I see a spider.:ខ្ញុំឃើញពីងពាង'),
  unit('zoo', 'Zoo', 'សួនសត្វ', '🐼', '#f29e6d',
    'bear:🐻:ខ្លាឃ្មុំ, panda:🐼:ខ្លាឃ្មុំផេនដា, zebra:🦓:សេះបង្កង់, giraffe:🦒:សត្វកវែង, deer:🦌:ក្ដាន់, penguin:🐧:ភេនឃ្វីន, kangaroo:🦘:កង់ហ្គូរូ, camel:🐫:អូដ',
    'The panda eats.:ខ្លាឃ្មុំផេនដាកំពុងស៊ី; The giraffe is tall.:សត្វកវែងខ្ពស់'),
  unit('party', 'Party', 'ពិធីជប់លៀង', '🎉', '#f08bb4',
    'candle:🕯️:ទៀន, mask:🎭:របាំងមុខ, bell:🔔:កណ្ដឹង, crown:👑:មកុដ, flag:🚩:ទង់, lantern:🏮:គោម, fireworks:🎆:កាំជ្រួច, confetti:🎊:ក្រដាសពណ៌',
    'I wear a crown.:ខ្ញុំពាក់មកុដ; Ring the bell.:អង្រួនកណ្ដឹង'),

  // ---------- ages 7–9 ----------
  unit('berries', 'More fruit', 'ផ្លែឈើផ្សេងទៀត', '🍓', '#e97b8a',
    'lemon:🍋:ក្រូចឆ្មា, strawberry:🍓:ស្ត្របឺរី, peach:🍑:ផ្លែប៉ែស, pear:🍐:ផ្លែសារី, cherry:🍒:ផ្លែឆឺរី, kiwi:🥝:គីវី, melon:🍈:ត្រសក់ស្រូវ, avocado:🥑:ផ្លែបឺរ',
    'A lemon is sour.:ក្រូចឆ្មាជូរ; I like strawberries.:ខ្ញុំចូលចិត្តស្ត្របឺរី; Wash the pear.:លាងផ្លែសារី; Do you want a peach?:តើអ្នកចង់បានផ្លែប៉ែសទេ', {
      level: 2,
      fill: ['A lemon is ___.|yellow|blue|black|ក្រូចឆ្មាមានពណ៌លឿង', 'I ___ a sweet melon.|eat|read|drive|ខ្ញុំញ៉ាំត្រសក់ស្រូវផ្អែម'],
      story: ['The Fruit Basket', ['Mom buys fruit at the market.:ម៉ាក់ទិញផ្លែឈើនៅផ្សារ', 'She buys five pears.:គាត់ទិញផ្លែសារីប្រាំ', 'Nary likes the cherries best.:ណារីចូលចិត្តផ្លែឆឺរីជាងគេ'], ['Where does Mom buy fruit?|At the market|At school|At the bank', 'What does Nary like best?|Cherries|Pears|Lemons']],
    }),
  unit('tools', 'Tools', 'ឧបករណ៍', '🔨', '#7fa7c9',
    'hammer:🔨:ញញួរ, saw:🪚:រណារ, axe:🪓:ពូថៅ, screwdriver:🪛:ទួណឺវីស, broom:🧹:អំបោស, ladder:🪜:ជណ្ដើរ, rope:🪢:ខ្សែពួរ, basket:🧺:កន្ត្រក',
    'This is a hammer.:នេះជាញញួរ; I sweep with a broom.:ខ្ញុំបោសដោយអំបោស; The ladder is long.:ជណ្ដើរវែង; Put it in the basket.:ដាក់វាក្នុងកន្ត្រក', {
      level: 2,
      fill: ['We cut wood with a ___.|saw|broom|basket|ពួកយើងអារឈើដោយរណារ', 'I climb up the ___.|ladder|hammer|rope|ខ្ញុំឡើងជណ្ដើរ'],
      story: ['Fixing a Chair', ['The chair is broken.:កៅអីបាក់ហើយ', 'Grandpa takes his hammer.:តាយកញញួររបស់គាត់', 'Now the chair is good again.:ឥឡូវកៅអីល្អវិញហើយ'], ['What is broken?|The chair|The door|The table', 'Who fixes it?|Grandpa|Grandma|Father']],
    }),
  unit('wear', 'Things we wear', 'គ្រឿងតុបតែង', '🧣', '#a68ad8',
    'gloves:🧤:ស្រោមដៃ, scarf:🧣:កន្សែងរុំក, boots:🥾:ស្បែកជើងកវែង, ring:💍:ចិញ្ចៀន, watch:⌚:នាឡិកាដៃ, umbrella:☂️:ឆ័ត្រ, sandals:🩴:ស្បែកជើងផ្ទាត់, necktie:👔:ក្រវ៉ាត់ក',
    'Take your umbrella.:យកឆ័ត្ររបស់អ្នក; My boots are big.:ស្បែកជើងកវែងរបស់ខ្ញុំធំ; She has a new watch.:គាត់មាននាឡិកាដៃថ្មី; I wear sandals at home.:ខ្ញុំពាក់ស្បែកជើងផ្ទាត់នៅផ្ទះ', {
      level: 2,
      fill: ['It is raining. I need an ___.|umbrella|apple|egg|ភ្លៀងហើយ ខ្ញុំត្រូវការឆ័ត្រ', 'My hands are cold. I wear ___.|gloves|boots|rings|ដៃខ្ញុំត្រជាក់ ខ្ញុំពាក់ស្រោមដៃ'],
      story: ['A Rainy Day', ['It is a rainy day.:ថ្ងៃនេះភ្លៀង', 'Sok puts on his boots.:សុខពាក់ស្បែកជើងកវែង', 'He takes a blue umbrella.:គាត់យកឆ័ត្រពណ៌ខៀវ'], ['What is the weather?|Rainy|Sunny|Snowy', 'What color is the umbrella?|Blue|Red|Green']],
    }),

  // ---------- ages 10–12 ----------
  unit('buildings', 'Buildings', 'អគារ', '🏰', '#e8a86b',
    'factory:🏭:រោងចក្រ, stadium:🏟️:ពហុកីឡដ្ឋាន, castle:🏰:ប្រាសាទរាជវាំង, tent:⛺:តង់, fountain:⛲:អាងបាញ់ទឹក, post office:🏤:ប្រៃសណីយ៍, statue:🗽:រូបសំណាក, tower:🗼:ប៉ម',
    'My uncle works in a factory.:ពូរបស់ខ្ញុំធ្វើការនៅរោងចក្រ; We watched football at the stadium.:ពួកយើងបានមើលបាល់ទាត់នៅពហុកីឡដ្ឋាន; The tower is taller than the tree.:ប៉មខ្ពស់ជាងដើមឈើ; I sent a letter at the post office.:ខ្ញុំបានផ្ញើសំបុត្រនៅប្រៃសណីយ៍', {
      level: 3,
      fill: ['We sleep in a ___ when we go camping.|tent|factory|tower|ពួកយើងគេងក្នុងតង់ពេលបោះជំរំ', 'Cars are made in a ___.|factory|fountain|statue|ឡានត្រូវបានផលិតនៅរោងចក្រ'],
      story: ['A Day in the City', ['Last Saturday Rith visited the city.:កាលពីថ្ងៃសៅរ៍មុន រិទ្ធបានទៅលេងទីក្រុង', 'First he saw a tall tower.:ដំបូងគាត់បានឃើញប៉មខ្ពស់មួយ', 'Then he rested beside a fountain.:បន្ទាប់មកគាត់បានសម្រាកក្បែរអាងបាញ់ទឹក', 'In the evening he went to the stadium.:ពេលល្ងាចគាត់បានទៅពហុកីឡដ្ឋាន'], ['What did Rith see first?|A tower|A castle|A factory', 'Where did he rest?|Beside a fountain|In a tent|At the post office', 'When did he go to the stadium?|In the evening|In the morning|At noon']],
    }),
  unit('stationery', 'Study things', 'សម្ភារៈសិក្សា', '📎', '#69b3b0',
    'calculator:🧮:ក្ដារគិតលេខ, folder:📁:ថតឯកសារ, notebook:📓:សៀវភៅសរសេរ, paperclip:📎:ដង្កៀបក្រដាស, crayon:🖍️:ខ្មៅដៃពណ៌, envelope:✉️:ស្រោមសំបុត្រ, clipboard:📋:ក្ដារកៀប, pin:📌:ម្ជុល',
    'Write it in your notebook.:សរសេរវាក្នុងសៀវភៅរបស់អ្នក; Keep your papers in a folder.:ទុកក្រដាសរបស់អ្នកក្នុងថតឯកសារ; May I borrow your crayon?:តើខ្ញុំខ្ចីខ្មៅដៃពណ៌របស់អ្នកបានទេ; The letter is in the envelope.:សំបុត្រនៅក្នុងស្រោមសំបុត្រ', {
      level: 3,
      fill: ['I used a ___ to count quickly.|calculator|crayon|folder|ខ្ញុំបានប្រើក្ដារគិតលេខដើម្បីរាប់ឲ្យលឿន', 'A ___ holds two papers together.|paperclip|notebook|envelope|ដង្កៀបក្រដាសកៀបក្រដាសពីរសន្លឹកជាប់គ្នា'],
      story: ['The School Project', ['Our class has a new project.:ថ្នាក់របស់យើងមានគម្រោងថ្មី', 'Chenda draws a map with crayons.:ចិន្ដាគូរផែនទីដោយខ្មៅដៃពណ៌', 'Visal writes notes in his notebook.:វិសាលកត់ត្រាក្នុងសៀវភៅរបស់គាត់', 'They put everything in a green folder.:ពួកគេដាក់អ្វីៗទាំងអស់ក្នុងថតឯកសារពណ៌បៃតង'], ['What does Chenda draw?|A map|A house|A flower', 'Where does Visal write?|In his notebook|On the wall|On an envelope', 'What color is the folder?|Green|Red|Blue']],
    }),
];
