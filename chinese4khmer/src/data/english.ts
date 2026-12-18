// English meanings, in the same order as the words and sentences of each chapter in course.ts.
import { UNITS } from './course';

/** chapter id -> [word meanings, sentence meanings], separated by "|". */
const EN: Record<string, [string, string]> = {
  greet: ['hello|thank you|goodbye|sorry|it’s okay|please|good morning|good night|hello (polite)|good evening|welcome|long time no see|you’re welcome|yes|no|to know (someone)', 'Good morning, teacher|Thank you'],
  numbers: ['one|two|three|four|five|six|seven|eight|nine|ten|two (of something)|eleven|twelve|fifteen|twenty|thirty|fifty|general counting word', 'eleven|twenty'],
  people: ['I, me|you|he|dad|mom|older brother|older sister|friend|teacher|student|grandpa|grandma|younger brother|younger sister|son|daughter|husband|wife', 'I am a student|He is my friend|I love my mom'],
  food: ['water|tea|coffee|cooked rice|noodles|fish|egg|fruit|to eat|to drink|bread|milk|beef|pork|chicken (meat)|soup|beer|juice', 'I drink tea|He eats rice|I want to drink water'],
  town: ['money|expensive|cheap|how much|market|school|hospital|toilet|home|where|shop|price|to sell|to give|to want|discount|cash|bag', 'How much is this?|Where is the toilet?|Too expensive'],
  time: ['today|tomorrow|yesterday|now|morning|noon|evening|week|month|year|hour|minute|afternoon|Monday|Sunday|weekend|before|after', 'Today is very good|See you tomorrow|What time is it now?'],
  colors: ['red|blue|green|yellow|white|black|color|to like|purple|pink|grey|orange|brown|gold|dark, deep|light, shallow', 'I like red|What color is this?'],
  actions: ['to look|to listen|to speak|to read|to write|to walk|to sleep|to work|to study|to buy|to get up|to shower|to brush teeth|to cook|to clean|to open, turn on|to close, turn off|to wait', 'I study Chinese|He is sleeping|I want to buy this'],
  weather: ['weather|hot|cold|rain|sun|wind|cloud|snow|sunny day|cloudy day|warm|cool|umbrella|season|summer|winter', 'It is hot today|It will rain tomorrow'],
  health: ['head|eye|ear|mouth|hand|foot|belly|to hurt|doctor|medicine|nose|tooth|hair|heart|a cold|fever|cough|to rest', 'I have a headache|I need to see a doctor'],
  travel: ['car|airplane|train|airport|hotel|left|right|to go|to come|passport|bus|taxi|motorbike|bicycle|boat|ticket|station|luggage', 'I am going to the airport|Where is the hotel?'],
  animals: ['dog|cat|bird|cow|pig|chicken|duck|elephant|tiger|monkey|horse|sheep|rabbit|snake|frog|butterfly|mosquito|crocodile', 'I have a dog|The elephant is big'],
  clothes: ['clothes|shirt|trousers|skirt|shoes|hat|socks|to wear|jacket|shorts|slippers|glasses|wristwatch|bag|to put on (hat, glasses)|to take off', 'This piece of clothing is pretty|I want to buy shoes'],
  home: ['room|door|window|table|chair|bed|television|fridge|kitchen|lamp|living room|bedroom|bathroom|sofa|fan|air conditioner|mirror|key', 'Please open the door|Mom is in the kitchen'],
  school: ['book|pen|paper|school bag|classroom|exam|question|to answer|Chinese language|Chinese character|pencil|notebook|blackboard|university|homework|classmate|dictionary|to understand', 'This is my book|I have a question'],
  feelings: ['happy|sad|tired|hungry|thirsty|busy|afraid|angry|cheerful|worried|nervous|comfortable|bored|to love|to miss|to laugh', 'I am very happy|Are you tired?|I am hungry'],
  work: ['company|manager|colleague|computer|mobile phone|to make a call|meeting|salary|to start work|to finish work|boss|office|worker|farmer|driver|nurse|to ask for leave|to work overtime', 'I work at a company|The manager is in a meeting'],
  restaurant: ['restaurant|menu|waiter|chopsticks|spoon|bowl|cup|to pay the bill|to order food|plate|fork|napkin|ice cube|takeaway|breakfast|dinner', 'Please give me the menu|Waiter, the bill please'],
  taste: ['sweet|sour|bitter|spicy|salty|tasty|sugar|salt|oil|soy sauce|vinegar|black pepper|garlic|chili|fresh|fragrant', 'This is very tasty|I don’t eat spicy food'],
  fruit: ['apple|banana|watermelon|mango|orange|grape|vegetables|tomato|pineapple|coconut|papaya|durian|lemon|cucumber|potato|onion', 'I like eating mangoes|The watermelon is sweet'],
  city: ['bank|post office|supermarket|park|temple|library|road|bridge|city|village|street|pharmacy|gas station|museum|cinema|traffic light', 'Where is the bank?|I am going to the supermarket'],
  directions: ['front|back|inside|outside|above|below|far|near|east|west|south|north|beside|middle|go straight|to turn', 'The supermarket is ahead|The school is near'],
  hobbies: ['to sing|to dance|to swim|to run|football|music|movie|to travel|basketball|volleyball|to fish|to draw|to take photos|to read books|game|to climb mountains', 'I like singing|He can swim'],
  nature: ['mountain|river|sea|tree|flower|grass|moon|star|sky|forest|lake|stone|sand|leaf|rice field|air', 'The flowers are pretty|I want to see the sea'],
  countries: ['country|Cambodia|China|Thailand|Vietnam|United States|Khmer language|English language|Japan|South Korea|Laos|France|Phnom Penh|Beijing|Angkor Wat|foreigner', 'I am Cambodian|Can you speak English?'],
  bignumbers: ['zero|hundred|thousand|ten thousand|yuan, unit of money|US dollar|half|first|hundred million|second|many|a little|altogether|to give change|to exchange money|credit card', 'one hundred yuan|Can it be a bit cheaper?'],
  questions: ['what|who|why|how|how many|when|which|may, can|yes/no question word|and …? (question word)|how long|how big, how old|how about it|is it or not|is there or not|to be able', 'What is your name?|Who is he?'],
  adjectives: ['big|small|long|short (length)|new|old (thing)|fast|slow|pretty|difficult|short (height)|tall|fat|thin|heavy|light (weight)|clean|dirty', 'Chinese is not hard|Please speak a bit slower'],
  festivals: ['Spring Festival|birthday|gift|red envelope|cake|happy|to wish|to marry|festival|Mid-Autumn Festival|mooncake|firecrackers|lantern|wedding|guest|wishing you wealth', 'Happy birthday to you|Happy New Year'],
  emergency: ['help|police|danger|fire|thief|to lose|save me|be careful|ambulance|fire engine|accident|injured|blood|to be lost|to call the police|to stop', 'Please help me|My phone is lost'],
  phone: ['internet, network|password|to charge|battery|text message|photo|video|to download|to send|number|hello (on the phone)|WeChat|screen|earphones|signal|to power off', 'What is the password?|I need to charge'],
  hotel: ['to book|to check in|to check out|room card|single room|double room|lift|floor, building|towel|hot water|blanket|pillow|quiet|noisy|deposit|front desk', 'I want to check out|There is no hot water in the room'],
  business: ['business|client|contract|product|quality|quantity|order|to ship|to pay|invoice|factory|warehouse|sample|to cooperate|to earn money|to invest', 'The product quality is very good|When will you ship?'],
  interview: ['job interview|résumé|experience|name|age|address|major|ability|job position|to recruit|to graduate|keep it up|opportunity|success|to work hard|to introduce', 'Let me introduce myself|Do you have work experience?'],
  cooking: ['cooking pot|knife|to cut|to stir-fry|to boil|to grill|to deep-fry|to steam|to wash|flavor|ingredients|uncooked rice|flour|shrimp|crab|cooked, ripe', 'I can cook|Wash the vegetables first'],
  personality: ['kind|smart|hard-working|lazy|honest|warm-hearted|shy|brave|patient|serious, careful|humorous|cute|handsome|beautiful|young|old (age)', 'She is very kind|You are very smart'],
  phrases: ['no problem|of course|to know|don’t know|to understand|wait a moment|great|really|maybe|certainly|right away|together|as you like|forget it|thanks for your hard work|take care', 'Please wait a moment|Let’s go together'],
  dates: ['Tuesday|Wednesday|Thursday|Friday|Saturday|January|February|March|April|May|June|day of the month|the day after tomorrow|the day before yesterday|last year|next year', 'What is today’s date?|No work on Saturday'],
  farm: ['field|to plant|to harvest|paddy rice|corn|sugarcane|rubber|cassava|fertilizer|tractor|rainy season|dry season|soil|seed|water buffalo|good harvest', 'Farmers grow rice|It often rains in the rainy season'],
  airport: ['visa|boarding pass|boarding gate|customs|to check in luggage|to take off|to land|flight|delayed|seat|security check|to depart|to arrive|passenger|to enter a country|to leave a country', 'This is my passport|The flight is delayed'],
};

export const EN_PARTS = Object.fromEntries(Object.entries(EN).map(([id, [w, s]]) => [id, { words: w.split('|'), sentences: s.split('|') }]));

const WORDS = new Map<string, string>();
const SENTENCES = new Map<string, string>();
for (const u of UNITS) {
  u.words.forEach((w, i) => WORDS.set(w.zh, EN_PARTS[u.id]?.words[i] ?? ''));
  u.sentences.forEach((s, i) => SENTENCES.set(s.tiles.join(''), EN_PARTS[u.id]?.sentences[i] ?? ''));
}

export const wordEn = (zh: string) => WORDS.get(zh) ?? '';
export const sentenceEn = (tiles: string[]) => SENTENCES.get(tiles.join('')) ?? '';
