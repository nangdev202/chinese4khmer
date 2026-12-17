import { unit, type Unit } from './unit';

// words: en:pic:km   sentences: en:km
// fill: sentence with ___ | right | wrong | wrong | km
// story: title, then lines (en:km), then questions (question | right | wrong | wrong)

export const OLDER: Unit[] = [
  // ---------- ages 7–9 ----------
  unit('jobs', 'Jobs', 'មុខរបរ', '👨‍⚕️', '#6fa8dc',
    'doctor:👨‍⚕️:គ្រូពេទ្យ, nurse:👩‍⚕️:គិលានុបដ្ឋាយិកា, farmer:👨‍🌾:កសិករ, cook:👨‍🍳:ចុងភៅ, police officer:👮:ប៉ូលីស, firefighter:👨‍🚒:អ្នកពន្លត់អគ្គីភ័យ, pilot:👨‍✈️:អ្នកបើកយន្តហោះ, singer:👩‍🎤:អ្នកចម្រៀង',
    'My father is a farmer.:ប៉ារបស់ខ្ញុំជាកសិករ; The doctor helps people.:គ្រូពេទ្យជួយមនុស្ស; I want to be a pilot.:ខ្ញុំចង់ធ្វើអ្នកបើកយន្តហោះ; She is a good cook.:គាត់ជាចុងភៅដ៏ពូកែ', {
      level: 2,
      fill: ['A nurse works in a ___.|hospital|farm|plane|គិលានុបដ្ឋាយិកាធ្វើការនៅមន្ទីរពេទ្យ', 'A farmer ___ rice.|grows|sings|flies|កសិករដាំស្រូវ'],
      story: ['My Family at Work', ['My mother is a nurse.:ម៉ាក់ខ្ញុំជាគិលានុបដ្ឋាយិកា', 'My father is a cook.:ប៉ាខ្ញុំជាចុងភៅ', 'He makes good soup.:គាត់ធ្វើស៊ុបឆ្ងាញ់'], ['Who is a nurse?|Mother|Father|Sister', 'What does father make?|Soup|Cake|Bread']],
    }),
  unit('places', 'Places', 'ទីកន្លែង', '🏥', '#e8a86b',
    'market:🏪:ផ្សារ, hospital:🏥:មន្ទីរពេទ្យ, park:🌳:សួនច្បារ, temple:🛕:វត្ត, bank:🏦:ធនាគារ, library:📚:បណ្ណាល័យ, restaurant:🍴:ភោជនីយដ្ឋាន, beach:🏖️:ឆ្នេរខ្សាច់',
    'We go to the market.:ពួកយើងទៅផ្សារ; The library is quiet.:បណ្ណាល័យស្ងាត់; I play in the park.:ខ្ញុំលេងនៅសួនច្បារ; Where is the bank?:ធនាគារនៅឯណា', {
      level: 2,
      fill: ['We read books in the ___.|library|beach|bank|ពួកយើងអានសៀវភៅនៅបណ្ណាល័យ', 'We buy fish at the ___.|market|temple|hospital|ពួកយើងទិញត្រីនៅផ្សារ'],
      story: ['Sunday', ['Today is Sunday.:ថ្ងៃនេះជាថ្ងៃអាទិត្យ', 'Dara goes to the park.:ដារ៉ាទៅសួនច្បារ', 'He plays with his dog.:គាត់លេងជាមួយឆ្កែរបស់គាត់'], ['Where does Dara go?|To the park|To the bank|To school', 'What does he play with?|His dog|His cat|His ball']],
    }),
  unit('transport', 'Transport', 'យានជំនិះ', '🚗', '#7fa7c9',
    'car:🚗:ឡាន, bus:🚌:ឡានក្រុង, bicycle:🚲:កង់, motorbike:🏍️:ម៉ូតូ, boat:⛵:ទូក, train:🚆:រថភ្លើង, airplane:✈️:យន្តហោះ, truck:🚚:ឡានដឹកទំនិញ',
    'I ride my bicycle.:ខ្ញុំជិះកង់របស់ខ្ញុំ; The bus is big.:ឡានក្រុងធំ; We go by boat.:ពួកយើងទៅដោយទូក; The airplane is fast.:យន្តហោះលឿន', {
      level: 2,
      fill: ['An airplane flies in the ___.|sky|sea|road|យន្តហោះហោះនៅលើមេឃ', 'A boat goes on the ___.|water|road|sky|ទូកទៅលើទឹក'],
      story: ['Going to School', ['Sophea goes to school by bicycle.:សុភាជិះកង់ទៅសាលា', 'Her bicycle is red.:កង់របស់នាងពណ៌ក្រហម', 'Her brother takes the bus.:បងប្រុសរបស់នាងជិះឡានក្រុង'], ['What color is the bicycle?|Red|Blue|Green', 'Who takes the bus?|Her brother|Sophea|Her mother']],
    }),
  unit('routine', 'My day', 'ថ្ងៃរបស់ខ្ញុំ', '⏰', '#d9975b',
    'wake up:⏰:ភ្ញាក់ពីគេង, brush teeth:🪥:ដុសធ្មេញ, take a shower:🚿:ងូតទឹក, get dressed:👚:ស្លៀកពាក់, have breakfast:🥣:ញ៉ាំអាហារពេលព្រឹក, do homework:📝:ធ្វើកិច្ចការផ្ទះ, play:🪁:លេង, go to bed:🛌:ចូលគេង',
    'I wake up at six.:ខ្ញុំភ្ញាក់ម៉ោងប្រាំមួយ; I brush my teeth.:ខ្ញុំដុសធ្មេញ; I do my homework.:ខ្ញុំធ្វើកិច្ចការផ្ទះ; I go to bed early.:ខ្ញុំចូលគេងពីព្រលឹម', {
      level: 2,
      fill: ['I ___ my teeth every morning.|brush|read|drink|ខ្ញុំដុសធ្មេញរាល់ព្រឹក', 'At night I go to ___.|bed|school|market|ពេលយប់ខ្ញុំចូលគេង'],
      story: ['A Busy Morning', ['Vuthy wakes up at six.:វុទ្ធីភ្ញាក់ម៉ោងប្រាំមួយ', 'He takes a shower.:គាត់ងូតទឹក', 'Then he has rice for breakfast.:បន្ទាប់មកគាត់ញ៉ាំបាយពេលព្រឹក'], ['When does Vuthy wake up?|At six|At eight|At ten', 'What does he eat?|Rice|Bread|Cake']],
    }),
  unit('feelings', 'Feelings', 'អារម្មណ៍', '😀', '#e97b8a',
    'happy:😀:សប្បាយចិត្ត, sad:😢:ពិបាកចិត្ត, angry:😠:ខឹង, scared:😨:ភ័យខ្លាច, tired:😫:ហត់, hungry:😋:ឃ្លាន, thirsty:🥤:ស្រេកទឹក, surprised:😲:ភ្ញាក់ផ្អើល',
    'I am very happy.:ខ្ញុំសប្បាយចិត្តណាស់; Are you hungry?:តើអ្នកឃ្លានទេ; The baby is tired.:ទារកហត់ហើយ; Do not be sad.:កុំពិបាកចិត្ត', {
      level: 2,
      fill: ['I am ___. I want water.|thirsty|happy|angry|ខ្ញុំស្រេកទឹក ខ្ញុំចង់បានទឹក', 'I am ___. I want to sleep.|tired|hungry|surprised|ខ្ញុំហត់ ខ្ញុំចង់គេង'],
      story: ['The Lost Cat', ['Lina is sad.:លីណាពិបាកចិត្ត', 'She cannot find her cat.:នាងរកឆ្មារបស់នាងមិនឃើញ', 'The cat is under the bed. Now she is happy.:ឆ្មានៅក្រោមគ្រែ ឥឡូវនាងសប្បាយចិត្ត'], ['Where is the cat?|Under the bed|In the car|At school', 'How does Lina feel at the end?|Happy|Angry|Scared']],
    }),
  unit('opposites', 'Opposites', 'ពាក្យផ្ទុយ', '🔥', '#a68ad8',
    'big:🐘:ធំ, small:🐭:តូច, hot:🔥:ក្ដៅ, cold:🧊:ត្រជាក់, fast:🐇:លឿន, slow:🐢:យឺត, tall:🦒:ខ្ពស់, heavy:🏋️:ធ្ងន់',
    'An elephant is big.:ដំរីធំ; The ice is cold.:ទឹកកកត្រជាក់; A turtle is slow.:អណ្ដើកយឺត; The bag is heavy.:កាបូបធ្ងន់', {
      level: 2,
      fill: ['A mouse is ___.|small|tall|heavy|កណ្ដុរតូច', 'Fire is ___.|hot|cold|slow|ភ្លើងក្ដៅ'],
      story: ['Two Friends', ['Rabbit is fast.:ទន្សាយលឿន', 'Turtle is slow.:អណ្ដើកយឺត', 'But turtle does not stop, so turtle wins.:ប៉ុន្តែអណ្ដើកមិនឈប់ ដូច្នេះអណ្ដើកឈ្នះ'], ['Who is fast?|Rabbit|Turtle|Elephant', 'Who wins?|Turtle|Rabbit|Mouse']],
    }),
  unit('wild', 'Wild animals', 'សត្វព្រៃ', '🐯', '#8fbf6a',
    'tiger:🐯:ខ្លា, lion:🦁:តោ, monkey:🐵:ស្វា, snake:🐍:ពស់, crocodile:🐊:ក្រពើ, frog:🐸:កង្កែប, turtle:🐢:អណ្ដើក, butterfly:🦋:មេអំបៅ',
    'The monkey can climb.:ស្វាចេះឡើងដើមឈើ; A snake has no legs.:ពស់គ្មានជើង; The frog can jump.:កង្កែបចេះលោត; The butterfly is beautiful.:មេអំបៅស្អាត', {
      level: 2,
      fill: ['A monkey likes to eat ___.|bananas|stones|books|ស្វាចូលចិត្តញ៉ាំចេក', 'A frog can ___.|jump|fly|read|កង្កែបចេះលោត'],
      story: ['At the Zoo', ['We are at the zoo.:ពួកយើងនៅសួនសត្វ', 'The lion is sleeping.:តោកំពុងគេង', 'The monkeys are playing.:ពួកស្វាកំពុងលេង'], ['What is the lion doing?|Sleeping|Eating|Running', 'Which animals are playing?|The monkeys|The snakes|The frogs']],
    }),
  unit('vegetables', 'Vegetables', 'បន្លែ', '🥕', '#5fb8a0',
    'carrot:🥕:ការ៉ុត, tomato:🍅:ប៉េងប៉ោះ, potato:🥔:ដំឡូងបារាំង, corn:🌽:ពោត, cucumber:🥒:ត្រសក់, onion:🧅:ខ្ទឹមបារាំង, pumpkin:🎃:ល្ពៅ, chili:🌶️:ម្ទេស',
    'Carrots are good for you.:ការ៉ុតល្អសម្រាប់អ្នក; The chili is very hot.:ម្ទេសហឹរណាស់; I do not like onions.:ខ្ញុំមិនចូលចិត្តខ្ទឹមបារាំង; We grow corn.:ពួកយើងដាំពោត', {
      level: 2,
      fill: ['A tomato is ___.|red|blue|black|ប៉េងប៉ោះពណ៌ក្រហម', 'Rabbits like to eat ___.|carrots|chili|shoes|ទន្សាយចូលចិត្តញ៉ាំការ៉ុត'],
      story: ['Grandma’s Garden', ['Grandma has a small garden.:យាយមានសួនតូចមួយ', 'She grows tomatoes and cucumbers.:គាត់ដាំប៉េងប៉ោះ និងត្រសក់', 'I help her water them.:ខ្ញុំជួយគាត់ស្រោចទឹក'], ['Who has a garden?|Grandma|Grandpa|Mother', 'What does she grow?|Tomatoes and cucumbers|Apples and mangoes|Rice and corn']],
    }),
  unit('sports', 'Sports', 'កីឡា', '⚽', '#69b3b0',
    'football:⚽:បាល់ទាត់, basketball:🏀:បាល់បោះ, volleyball:🏐:បាល់ទះ, badminton:🏸:វាយសី, tennis:🎾:តេន្នីស, swimming:🏊:ការហែលទឹក, running:🏃:ការរត់ប្រណាំង, boxing:🥊:ប្រដាល់',
    'I play football.:ខ្ញុំលេងបាល់ទាត់; Swimming is fun.:ការហែលទឹកសប្បាយ; Do you like tennis?:តើអ្នកចូលចិត្តតេន្នីសទេ; We won the game.:ពួកយើងឈ្នះការប្រកួត', {
      level: 2,
      fill: ['We kick the ball in ___.|football|swimming|boxing|ពួកយើងទាត់បាល់ក្នុងកីឡាបាល់ទាត់', 'She can ___ very fast.|run|book|ball|នាងរត់បានលឿនណាស់'],
      story: ['After School', ['After school, Piseth plays football.:ក្រោយចេញពីសាលា ពិសិដ្ឋលេងបាល់ទាត់', 'His team has five players.:ក្រុមរបស់គាត់មានកីឡាករប្រាំនាក់', 'Today they win.:ថ្ងៃនេះពួកគេឈ្នះ'], ['What does Piseth play?|Football|Tennis|Volleyball', 'How many players are in the team?|Five|Two|Ten']],
    }),
  unit('nature', 'Nature', 'ធម្មជាតិ', '⛰️', '#8fbf6a',
    'tree:🌲:ដើមឈើ, flower:🌸:ផ្កា, river:🏞️:ទន្លេ, mountain:⛰️:ភ្នំ, sea:🌊:សមុទ្រ, forest:🌳:ព្រៃឈើ, rock:🪨:ថ្ម, leaf:🍃:ស្លឹកឈើ',
    'The tree is tall.:ដើមឈើខ្ពស់; I pick a flower.:ខ្ញុំបេះផ្កាមួយ; Fish live in the river.:ត្រីរស់នៅក្នុងទន្លេ; We climb the mountain.:ពួកយើងឡើងភ្នំ', {
      level: 2,
      fill: ['Birds sleep in the ___.|tree|sea|rock|បក្សីគេងនៅលើដើមឈើ', 'The sea has a lot of ___.|water|leaves|fire|សមុទ្រមានទឹកច្រើន'],
      story: ['The Big Tree', ['There is a big tree near my house.:មានដើមឈើធំមួយនៅជិតផ្ទះខ្ញុំ', 'Many birds live in it.:បក្សីជាច្រើនរស់នៅលើវា', 'I sit under it and read.:ខ្ញុំអង្គុយក្រោមវា ហើយអានសៀវភៅ'], ['Where is the tree?|Near my house|At the market|In the sea', 'What lives in the tree?|Birds|Fish|Cows']],
    }),
  unit('bignumbers', 'Big numbers', 'លេខធំ', '💯', '#f29e6d',
    'ten:10:ដប់, eleven:11:ដប់មួយ, twelve:12:ដប់ពីរ, twenty:20:ម្ភៃ, thirty:30:សាមសិប, fifty:50:ហាសិប, one hundred:100:មួយរយ, one thousand:1000:មួយពាន់',
    'I am ten years old.:ខ្ញុំអាយុដប់ឆ្នាំ; There are twelve months.:មានដប់ពីរខែ; It costs fifty riels.:វាថ្លៃហាសិបរៀល; I can count to one hundred.:ខ្ញុំចេះរាប់ដល់មួយរយ', {
      level: 2,
      fill: ['Ten and ten is ___.|twenty|thirty|twelve|ដប់ បូក ដប់ ស្មើ ម្ភៃ', 'Ten and one is ___.|eleven|fifty|one hundred|ដប់ បូក មួយ ស្មើ ដប់មួយ'],
      story: ['My Class', ['My class has thirty students.:ថ្នាក់ខ្ញុំមានសិស្សសាមសិបនាក់', 'Twenty are girls.:ម្ភៃនាក់ជាសិស្សស្រី', 'Ten are boys.:ដប់នាក់ជាសិស្សប្រុស'], ['How many students are there?|Thirty|Twenty|Fifty', 'How many boys are there?|Ten|Twelve|Eleven']],
    }),
  unit('hobbies', 'Hobbies', 'ចំណូលចិត្ត', '🎸', '#c98ca7',
    'guitar:🎸:ហ្គីតា, drum:🥁:ស្គរ, piano:🎹:ព្យាណូ, violin:🎻:វីយូឡុង, painting:🖌️:ការគូរគំនូរ, camera:📷:ម៉ាស៊ីនថត, chess:♟️:អុក, fishing:🎣:ការស្ទូចត្រី',
    'I can play the guitar.:ខ្ញុំចេះលេងហ្គីតា; My hobby is painting.:ចំណូលចិត្តរបស់ខ្ញុំគឺគូរគំនូរ; He likes to play chess.:គាត់ចូលចិត្តលេងអុក; She has a new camera.:នាងមានម៉ាស៊ីនថតថ្មី', {
      level: 2,
      fill: ['We take photos with a ___.|camera|drum|chair|ពួកយើងថតរូបដោយម៉ាស៊ីនថត', 'He ___ the piano.|plays|eats|wears|គាត់លេងព្យាណូ'],
      story: ['The School Show', ['Our school has a show.:សាលាយើងមានការសម្ដែង', 'Chanthy plays the violin.:ច័ន្ទធីលេងវីយូឡុង', 'Sok plays the drum.:សុខវាយស្គរ'], ['Who plays the violin?|Chanthy|Sok|Dara', 'What does Sok play?|The drum|The piano|The guitar']],
    }),

  // ---------- ages 10–12 ----------
  unit('technology', 'Technology', 'បច្ចេកវិទ្យា', '💻', '#6fa8dc',
    'computer:💻:កុំព្យូទ័រ, phone:📱:ទូរស័ព្ទ, keyboard:⌨️:ក្ដារចុច, mouse:🖱️:ម៉ៅស៍, internet:🌐:អ៊ីនធឺណិត, battery:🔋:ថ្មពិល, headphones:🎧:កាសស្ដាប់, robot:🤖:មនុស្សយន្ត',
    'I use a computer to study.:ខ្ញុំប្រើកុំព្យូទ័រដើម្បីរៀន; The phone battery is low.:ថ្មទូរស័ព្ទជិតអស់ហើយ; Never share your password.:កុំប្រាប់លេខសម្ងាត់របស់អ្នកដល់គេ; A robot can help people.:មនុស្សយន្តអាចជួយមនុស្ស', {
      level: 3,
      fill: ['She ___ her homework on the computer yesterday.|did|do|doing|កាលពីម្សិលមិញ នាងធ្វើកិច្ចការផ្ទះលើកុំព្យូទ័រ', 'You should not use your phone ___ class.|during|because|between|អ្នកមិនគួរប្រើទូរស័ព្ទក្នុងម៉ោងរៀនទេ'],
      story: ['Learning Online', ['Ratha studies English on the internet.:រដ្ឋារៀនភាសាអង់គ្លេសតាមអ៊ីនធឺណិត', 'She studies for thirty minutes every day.:នាងរៀនសាមសិបនាទីរាល់ថ្ងៃ', 'After that, she closes the computer and plays outside.:បន្ទាប់មក នាងបិទកុំព្យូទ័រ ហើយលេងនៅខាងក្រៅ'], ['How long does Ratha study each day?|Thirty minutes|Two hours|Ten minutes', 'What does she do after studying?|Plays outside|Watches videos|Goes to bed']],
    }),
  unit('health', 'Health', 'សុខភាព', '💊', '#e97b8a',
    'headache:🤕:ឈឺក្បាល, fever:🤒:គ្រុនក្ដៅ, cough:😷:ក្អក, medicine:💊:ថ្នាំពេទ្យ, exercise:🤸:ការហាត់ប្រាណ, heart:❤️:បេះដូង, brain:🧠:ខួរក្បាល, bone:🦴:ឆ្អឹង',
    'I have a headache.:ខ្ញុំឈឺក្បាល; You should drink more water.:អ្នកគួរផឹកទឹកច្រើនជាងនេះ; Exercise keeps us healthy.:ការហាត់ប្រាណធ្វើឱ្យយើងមានសុខភាពល្អ; Take this medicine after food.:លេបថ្នាំនេះក្រោយញ៉ាំបាយ', {
      level: 3,
      fill: ['If you have a fever, you should ___ a doctor.|see|sees|seeing|បើអ្នកគ្រុនក្ដៅ អ្នកគួរជួបគ្រូពេទ្យ', 'We must wash our hands ___ we eat.|before|under|than|យើងត្រូវលាងដៃមុនពេលញ៉ាំ'],
      story: ['A Day at Home', ['Kosal did not go to school today.:ថ្ងៃនេះកុសលមិនបានទៅសាលាទេ', 'He had a fever and a cough.:គាត់គ្រុនក្ដៅ និងក្អក', 'His mother gave him medicine and warm soup.:ម៉ាក់ឱ្យថ្នាំ និងស៊ុបក្ដៅដល់គាត់'], ['Why did Kosal stay at home?|He was sick|It was Sunday|He was late', 'What did his mother give him?|Medicine and soup|A new book|Ice cream']],
    }),
  unit('world', 'Our world', 'ពិភពលោក', '🌍', '#5fb8a0',
    'world:🌍:ពិភពលោក, map:🗺️:ផែនទី, island:🏝️:កោះ, desert:🏜️:វាលខ្សាច់, volcano:🌋:ភ្នំភ្លើង, city:🏙️:ទីក្រុង, village:🏘️:ភូមិ, bridge:🌉:ស្ពាន',
    'Cambodia is a beautiful country.:កម្ពុជាជាប្រទេសដ៏ស្រស់ស្អាត; Phnom Penh is a big city.:ភ្នំពេញជាទីក្រុងធំ; I live in a small village.:ខ្ញុំរស់នៅភូមិតូចមួយ; Can you find it on the map?:តើអ្នករកវាលើផែនទីឃើញទេ', {
      level: 3,
      fill: ['A desert is very ___.|dry|wet|tall|វាលខ្សាច់ស្ងួតណាស់', 'An island has water ___ it.|around|inside|above|កោះមានទឹកព័ទ្ធជុំវិញ'],
      story: ['A Trip to Siem Reap', ['Last month, we visited Siem Reap.:ខែមុន ពួកយើងបានទៅលេងសៀមរាប', 'We saw Angkor Wat early in the morning.:ពួកយើងបានឃើញអង្គរវត្តពីព្រលឹម', 'It was the most beautiful place I have ever seen.:វាជាកន្លែងស្អាតបំផុតដែលខ្ញុំធ្លាប់ឃើញ'], ['When did they visit?|Last month|Last year|Yesterday', 'What did they see?|Angkor Wat|A volcano|A desert']],
    }),
  unit('space', 'Space', 'អវកាស', '🚀', '#a68ad8',
    'earth:🌎:ផែនដី, planet:🪐:ភពផ្កាយ, rocket:🚀:រ៉ុក្កែត, astronaut:👨‍🚀:អវកាសយានិក, telescope:🔭:កែវយឹត, satellite:🛰️:ផ្កាយរណប, comet:☄️:ផ្កាយដុះកន្ទុយ, galaxy:🌌:កាឡាក់ស៊ី',
    'The Earth goes around the Sun.:ផែនដីវិលជុំវិញព្រះអាទិត្យ; There are eight planets.:មានភពចំនួនប្រាំបី; The Moon is smaller than the Earth.:ព្រះច័ន្ទតូចជាងផែនដី; I want to fly in a rocket.:ខ្ញុំចង់ហោះក្នុងរ៉ុក្កែត', {
      level: 3,
      fill: ['The Sun is ___ than the Earth.|bigger|big|biggest|ព្រះអាទិត្យធំជាងផែនដី', 'We use a telescope to ___ the stars.|see|hear|eat|យើងប្រើកែវយឹតដើម្បីមើលផ្កាយ'],
      story: ['The Young Astronaut', ['Mony wants to be an astronaut.:មុន្នីចង់ធ្វើអវកាសយានិក', 'Every night, she looks at the sky.:រាល់យប់ នាងមើលទៅលើមេឃ', 'She knows that she must study science and math.:នាងដឹងថានាងត្រូវរៀនវិទ្យាសាស្ត្រ និងគណិតវិទ្យា'], ['What does Mony want to be?|An astronaut|A doctor|A singer', 'What must she study?|Science and math|Art and music|History only']],
    }),
  unit('science', 'Science', 'វិទ្យាសាស្ត្រ', '🧪', '#69b3b0',
    'magnet:🧲:មេដែក, microscope:🔬:មីក្រូទស្សន៍, experiment:🧪:ការពិសោធន៍, fire:🔥:ភ្លើង, ice:🧊:ទឹកកក, plant:🌱:រុក្ខជាតិ, seed:🌰:គ្រាប់ពូជ, electricity:⚡:អគ្គិសនី',
    'Plants need sun and water.:រុក្ខជាតិត្រូវការពន្លឺថ្ងៃ និងទឹក; Ice melts when it is warm.:ទឹកកករលាយពេលក្ដៅ; Water boils at one hundred degrees.:ទឹកពុះនៅមួយរយអង្សា; We did an experiment today.:ថ្ងៃនេះពួកយើងបានធ្វើពិសោធន៍', {
      level: 3,
      fill: ['A seed ___ into a plant.|grows|grow|growing|គ្រាប់ពូជលូតលាស់ទៅជារុក្ខជាតិ', 'A magnet can pull ___.|iron|paper|wood|មេដែកអាចទាញដែក'],
      story: ['The Bean Seed', ['Our teacher gave us a bean seed.:គ្រូបានឱ្យគ្រាប់សណ្ដែកដល់ពួកយើង', 'We put it in soil and gave it water.:ពួកយើងដាំវាក្នុងដី ហើយស្រោចទឹក', 'After five days, a small green leaf came out.:ប្រាំថ្ងៃក្រោយមក ស្លឹកបៃតងតូចមួយបានដុះចេញ'], ['What did the teacher give them?|A bean seed|A flower|A magnet', 'When did the leaf come out?|After five days|After one hour|After a year']],
    }),
  unit('environment', 'Environment', 'បរិស្ថាន', '♻️', '#8fbf6a',
    'rubbish:🗑️:សំរាម, recycle:♻️:កែច្នៃឡើងវិញ, pollution:🏭:ការបំពុល, plastic:🥤:ផ្លាស្ទិក, tap:🚰:រ៉ូប៊ីណេ, drought:🥀:គ្រោះរាំងស្ងួត, flood:🌊:ទឹកជំនន់, wildlife:🦌:សត្វក្នុងធម្មជាតិ',
    'Please do not throw rubbish here.:សូមកុំចោលសំរាមនៅទីនេះ; Turn off the tap.:បិទរ៉ូប៊ីណេ; We should use less plastic.:យើងគួរប្រើផ្លាស្ទិកឱ្យតិច; Trees help to clean the air.:ដើមឈើជួយសម្អាតខ្យល់', {
      level: 3,
      fill: ['We ___ protect our forests.|must|are|has|យើងត្រូវតែការពារព្រៃឈើ', 'If we recycle, there will be ___ rubbish.|less|few|many|បើយើងកែច្នៃឡើងវិញ សំរាមនឹងតិចជាងមុន'],
      story: ['Clean Up Day', ['On Saturday, our village had a clean up day.:ថ្ងៃសៅរ៍ ភូមិយើងមានថ្ងៃសម្អាត', 'We picked up plastic bags near the river.:ពួកយើងរើសថង់ផ្លាស្ទិកក្បែរទន្លេ', 'Now the water looks much cleaner.:ឥឡូវទឹកមើលទៅស្អាតជាងមុនច្រើន'], ['Where did they pick up the plastic?|Near the river|In the school|At the market', 'How is the water now?|Cleaner|Dirtier|Hotter']],
    }),
  unit('money', 'Shopping', 'ការទិញទំនិញ', '🛒', '#e8a86b',
    'money:💵:លុយ, coin:🪙:កាក់, price:🏷️:តម្លៃ, receipt:🧾:វិក្កយបត្រ, cart:🛒:រទេះទិញឥវ៉ាន់, gift:🎁:កាដូ, wallet:👛:កាបូបលុយ, credit card:💳:កាតធនាគារ',
    'How much is this?:នេះថ្លៃប៉ុន្មាន; It is too expensive.:វាថ្លៃពេក; I would like to buy a gift.:ខ្ញុំចង់ទិញកាដូមួយ; You should save your money.:អ្នកគួរសន្សំលុយរបស់អ្នក', {
      level: 3,
      fill: ['How ___ does this bag cost?|much|many|long|កាបូបនេះថ្លៃប៉ុន្មាន', 'This book is ___ than that one.|cheaper|cheap|cheapest|សៀវភៅនេះថោកជាងសៀវភៅនោះ'],
      story: ['Saving Money', ['Bopha wants a new bicycle.:បុប្ផាចង់បានកង់ថ្មី', 'She saves a little money every week.:នាងសន្សំលុយបន្តិចរាល់សប្ដាហ៍', 'After one year, she can buy it herself.:មួយឆ្នាំក្រោយ នាងអាចទិញវាដោយខ្លួនឯង'], ['What does Bopha want?|A bicycle|A phone|A camera', 'How often does she save money?|Every week|Every year|Only once']],
    }),
  unit('time', 'Time', 'ពេលវេលា', '📅', '#7fa7c9',
    'morning:🌅:ពេលព្រឹក, noon:☀️:ថ្ងៃត្រង់, evening:🌇:ពេលល្ងាច, night:🌃:ពេលយប់, calendar:📅:ប្រតិទិន, birthday:🎂:ថ្ងៃកំណើត, holiday:🎉:ថ្ងៃបុណ្យ, hour:⏳:ម៉ោង',
    'What time is it?:ឥឡូវម៉ោងប៉ុន្មាន; My birthday is in May.:ថ្ងៃកំណើតខ្ញុំនៅខែឧសភា; I will see you tomorrow.:ថ្ងៃស្អែកជួបគ្នា; School starts at seven.:សាលាចូលរៀនម៉ោងប្រាំពីរ', {
      level: 3,
      fill: ['Yesterday I ___ to my grandma’s house.|went|go|will go|ម្សិលមិញខ្ញុំបានទៅផ្ទះយាយ', 'Tomorrow we ___ visit the temple.|will|did|was|ថ្ងៃស្អែកពួកយើងនឹងទៅវត្ត'],
      story: ['Khmer New Year', ['Khmer New Year is in April.:ចូលឆ្នាំខ្មែរនៅខែមេសា', 'Families go to the temple together.:គ្រួសារនានាទៅវត្តជាមួយគ្នា', 'Children play traditional games in the evening.:ក្មេងៗលេងល្បែងប្រជាប្រិយនៅពេលល្ងាច'], ['When is Khmer New Year?|In April|In December|In August', 'When do children play games?|In the evening|At night only|At noon']],
    }),
  unit('travel', 'Travel', 'ការធ្វើដំណើរ', '🧳', '#d9975b',
    'passport:🛂:លិខិតឆ្លងដែន, ticket:🎫:សំបុត្រ, airport:🛫:អាកាសយានដ្ឋាន, hotel:🏨:សណ្ឋាគារ, suitcase:🧳:វ៉ាលី, tourist:📸:ភ្ញៀវទេសចរ, museum:🏛️:សារមន្ទីរ, station:🚉:ស្ថានីយ',
    'May I see your ticket?:សូមមើលសំបុត្ររបស់អ្នក; The hotel is near the station.:សណ្ឋាគារនៅជិតស្ថានីយ; Have you ever been to Japan?:តើអ្នកធ្លាប់ទៅប្រទេសជប៉ុនទេ; Go straight and turn left.:ទៅត្រង់ រួចបត់ឆ្វេង', {
      level: 3,
      fill: ['We are going ___ airplane.|by|in|at|ពួកយើងទៅដោយយន្តហោះ', 'Can you tell me the way ___ the museum?|to|of|in|តើអ្នកអាចប្រាប់ផ្លូវទៅសារមន្ទីរបានទេ'],
      story: ['Helping a Tourist', ['A tourist asked me for help.:ភ្ញៀវទេសចរម្នាក់សុំឱ្យខ្ញុំជួយ', 'She was looking for the museum.:គាត់កំពុងរកសារមន្ទីរ', 'I showed her the way, and she thanked me.:ខ្ញុំបង្ហាញផ្លូវ ហើយគាត់បានអរគុណខ្ញុំ'], ['What was the tourist looking for?|The museum|The airport|The hotel', 'What did she do at the end?|Thanked me|Bought a ticket|Took a train']],
    }),
  unit('kitchen', 'Kitchen', 'ផ្ទះបាយ', '🍳', '#c98ca7',
    'spoon:🥄:ស្លាបព្រា, fork:🍴:សម, knife:🔪:កាំបិត, bowl:🥣:ចានគោម, plate:🍽️:ចានទាប, cup:☕:ពែង, pot:🍲:ឆ្នាំង, frying pan:🍳:ខ្ទះ',
    'Please pass me the spoon.:សូមហុចស្លាបព្រាឱ្យខ្ញុំ; Be careful with the knife.:ប្រយ័ត្នកាំបិត; I can cook an egg.:ខ្ញុំចេះចៀនពង; We wash the dishes together.:ពួកយើងលាងចានជាមួយគ្នា', {
      level: 3,
      fill: ['We eat soup with a ___.|spoon|knife|plate|យើងញ៉ាំស៊ុបដោយស្លាបព្រា', 'There ___ two cups on the table.|are|is|am|មានពែងពីរនៅលើតុ'],
      story: ['Cooking with Dad', ['On Sunday, I cook with my dad.:ថ្ងៃអាទិត្យ ខ្ញុំចម្អិនអាហារជាមួយប៉ា', 'He cuts the vegetables with a knife.:គាត់ហាន់បន្លែដោយកាំបិត', 'I wash the rice and set the plates.:ខ្ញុំលាងអង្ករ ហើយរៀបចាន'], ['Who cuts the vegetables?|Dad|Me|Mum', 'What do I wash?|The rice|The car|The vegetables']],
    }),
  unit('subjects', 'School subjects', 'មុខវិជ្ជា', '➗', '#7cb8e0',
    'math:➗:គណិតវិទ្យា, biology:🧬:ជីវវិទ្យា, history:📜:ប្រវត្តិវិទ្យា, geography:🧭:ភូមិវិទ្យា, art:🎨:សិល្បៈ, music:🎵:តន្ត្រី, English:🔤:ភាសាអង់គ្លេស, physics:⚛️:រូបវិទ្យា',
    'My favorite subject is math.:មុខវិជ្ជាដែលខ្ញុំចូលចិត្តគឺគណិតវិទ្យា; We have English on Monday.:ថ្ងៃច័ន្ទយើងរៀនភាសាអង់គ្លេស; History is very interesting.:ប្រវត្តិវិទ្យាគួរឱ្យចាប់អារម្មណ៍ណាស់; Can you help me with this?:តើអ្នកអាចជួយខ្ញុំរឿងនេះបានទេ', {
      level: 3,
      fill: ['She is good ___ math.|at|on|to|នាងពូកែគណិតវិទ្យា', 'I have studied English ___ two years.|for|since|at|ខ្ញុំរៀនភាសាអង់គ្លេសបានពីរឆ្នាំហើយ'],
      story: ['My Favorite Teacher', ['Mr. Vanna teaches us history.:លោកគ្រូវណ្ណាបង្រៀនប្រវត្តិវិទ្យា', 'He tells stories about old kings.:គាត់និទានរឿងអំពីស្ដេចសម័យបុរាណ', 'Because of him, I love history now.:ដោយសារគាត់ ឥឡូវខ្ញុំចូលចិត្តប្រវត្តិវិទ្យា'], ['What does Mr. Vanna teach?|History|Math|Music', 'What are his stories about?|Old kings|Animals|Space']],
    }),
  unit('character', 'Character', 'ចរិតលក្ខណៈ', '🤝', '#f29e6d',
    'kind:🤗:ចិត្តល្អ, brave:🦸:ក្លាហាន, smart:🤓:ឆ្លាត, honest:🤝:ស្មោះត្រង់, funny:😂:កំប្លែង, quiet:🤫:ស្ងៀមស្ងាត់, polite:🙇:គួរសម, hardworking:🐝:ឧស្សាហ៍',
    'My friend is very kind.:មិត្តខ្ញុំចិត្តល្អណាស់; You should always be honest.:អ្នកគួរស្មោះត្រង់ជានិច្ច; He is the funniest boy in class.:គាត់ជាក្មេងប្រុសកំប្លែងបំផុតក្នុងថ្នាក់; Thank you for helping me.:អរគុណដែលបានជួយខ្ញុំ', {
      level: 3,
      fill: ['A ___ person always tells the truth.|honest|quiet|funny|មនុស្សស្មោះត្រង់តែងតែនិយាយការពិត', 'She studies hard ___ she wants to pass.|because|but|or|នាងខំរៀន ព្រោះនាងចង់ប្រឡងជាប់'],
      story: ['The Lost Wallet', ['Sreyneang found a wallet on the road.:ស្រីនាងរើសបានកាបូបលុយនៅតាមផ្លូវ', 'There was a lot of money inside.:ខាងក្នុងមានលុយច្រើន', 'She gave it to her teacher to find the owner.:នាងប្រគល់ឱ្យគ្រូ ដើម្បីរកម្ចាស់'], ['What did she find?|A wallet|A phone|A book', 'What kind of girl is she?|Honest|Angry|Lazy']],
    }),
];
