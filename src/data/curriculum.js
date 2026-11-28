export const PACKS = [
  {
    id: 'nature',
    name: 'Nature',
    emoji: '🌿',
    badgeBg: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    activeTab: 'bg-emerald-500 text-white shadow-md shadow-emerald-200 border-emerald-600',
  },
  {
    id: 'people',
    name: 'People & Body',
    emoji: '🧑',
    badgeBg: 'bg-sky-100 text-sky-800 border-sky-300',
    activeTab: 'bg-sky-500 text-white shadow-md shadow-sky-200 border-sky-600',
  },
  {
    id: 'numbers',
    name: 'Numbers',
    emoji: '🔢',
    badgeBg: 'bg-amber-100 text-amber-800 border-amber-300',
    activeTab: 'bg-amber-500 text-white shadow-md shadow-amber-200 border-amber-600',
  },
  {
    id: 'animals',
    name: 'Animals',
    emoji: '🐾',
    badgeBg: 'bg-rose-100 text-rose-800 border-rose-300',
    activeTab: 'bg-rose-500 text-white shadow-md shadow-rose-200 border-rose-600',
  },
];

export const CHARACTERS = [
  // Nature
  {
    char: '山',
    pinyin: 'shān',
    meaning: 'Mountain',
    emoji: '⛰️',
    pack: 'nature',
    hint: 'Three tall mountain peaks rising to the sky!',
  },
  {
    char: '日',
    pinyin: 'rì',
    meaning: 'Sun',
    emoji: '☀️',
    pack: 'nature',
    hint: 'A bright window framing the warm glowing sun!',
  },
  {
    char: '月',
    pinyin: 'yuè',
    meaning: 'Moon',
    emoji: '🌙',
    pack: 'nature',
    hint: 'A curved crescent moon with two gentle clouds!',
  },
  {
    char: '水',
    pinyin: 'shuǐ',
    meaning: 'Water',
    emoji: '💧',
    pack: 'nature',
    hint: 'A flowing stream with splashing drops on each side!',
  },
  {
    char: '火',
    pinyin: 'huǒ',
    meaning: 'Fire',
    emoji: '🔥',
    pack: 'nature',
    hint: 'Dancing flames with little sparks popping out!',
  },
  {
    char: '木',
    pinyin: 'mù',
    meaning: 'Tree',
    emoji: '🌳',
    pack: 'nature',
    hint: 'A sturdy trunk, wide branches, and spreading roots!',
  },

  // People & Body
  {
    char: '人',
    pinyin: 'rén',
    meaning: 'Person',
    emoji: '🚶',
    pack: 'people',
    hint: 'Two legs standing tall and walking forward!',
  },
  {
    char: '口',
    pinyin: 'kǒu',
    meaning: 'Mouth',
    emoji: '👄',
    pack: 'people',
    hint: 'A wide-open square mouth ready to say hello!',
  },
  {
    char: '大',
    pinyin: 'dà',
    meaning: 'Big',
    emoji: '🙌',
    pack: 'people',
    hint: 'A person stretching both arms wide to show something BIG!',
  },
  {
    char: '小',
    pinyin: 'xiǎo',
    meaning: 'Small',
    emoji: '🤏',
    pack: 'people',
    hint: 'A tiny drop squeezed gently between two little dots!',
  },
  {
    char: '手',
    pinyin: 'shǒu',
    meaning: 'Hand',
    emoji: '✋',
    pack: 'people',
    hint: 'Fingers waving hello from a strong wrist!',
  },

  // Numbers
  {
    char: '一',
    pinyin: 'yī',
    meaning: 'One',
    emoji: '1️⃣',
    pack: 'numbers',
    hint: 'One straight bamboo stick lying flat!',
  },
  {
    char: '二',
    pinyin: 'èr',
    meaning: 'Two',
    emoji: '2️⃣',
    pack: 'numbers',
    hint: 'Two flat lines: a shorter top bar and a longer bottom bar!',
  },
  {
    char: '三',
    pinyin: 'sān',
    meaning: 'Three',
    emoji: '3️⃣',
    pack: 'numbers',
    hint: 'Three stacked bars: medium, short in the middle, and long!',
  },
  {
    char: '十',
    pinyin: 'shí',
    meaning: 'Ten',
    emoji: '🔟',
    pack: 'numbers',
    hint: 'A crisp crisscross plus sign, like counting ten!',
  },

  // Animals
  {
    char: '马',
    pinyin: 'mǎ',
    meaning: 'Horse',
    emoji: '🐴',
    pack: 'animals',
    hint: 'A galloping pony with a proud mane and swift legs!',
  },
  {
    char: '鱼',
    pinyin: 'yú',
    meaning: 'Fish',
    emoji: '🐟',
    pack: 'animals',
    hint: 'A little fish swimming with a pointed head and tail!',
  },
  {
    char: '鸟',
    pinyin: 'niǎo',
    meaning: 'Bird',
    emoji: '🐦',
    pack: 'animals',
    hint: 'A feathered bird perched happily with a beak and tail!',
  },
  {
    char: '羊',
    pinyin: 'yáng',
    meaning: 'Sheep',
    emoji: '🐑',
    pack: 'animals',
    hint: 'Cute curved horns on top of a fluffy woolly coat!',
  },
  {
    char: '牛',
    pinyin: 'niú',
    meaning: 'Cow',
    emoji: '🐄',
    pack: 'animals',
    hint: 'Friendly farm cow with strong horns and sturdy legs!',
  },
];

export function getCharactersByPack(packId) {
  return CHARACTERS.filter((item) => item.pack === packId);
}
