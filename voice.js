import { MAX_COUNT } from './engine.js';

const small = new Map();
function addWords(plain, declined, multiplier, offset = 0) {
  plain.split(' ').forEach((word, index) => {
    small.set(word, (index + offset) * multiplier);
    small.set(declined.split(' ')[index], (index + offset) * multiplier);
  });
}
addWords('ноль один два три четыре пять шесть семь восемь девять десять одиннадцать двенадцать тринадцать четырнадцать пятнадцать шестнадцать семнадцать восемнадцать девятнадцать',
  'нуля одного двух трех четырех пяти шести семи восьми девяти десяти одиннадцати двенадцати тринадцати четырнадцати пятнадцати шестнадцати семнадцати восемнадцати девятнадцати', 1);
addWords('двадцать тридцать сорок пятьдесят шестьдесят семьдесят восемьдесят девяносто',
  'двадцати тридцати сорока пятидесяти шестидесяти семидесяти восьмидесяти девяноста', 10, 2);
addWords('сто двести триста четыреста пятьсот шестьсот семьсот восемьсот девятьсот',
  'ста двухсот трехсот четырехсот пятисот шестисот семисот восьмисот девятисот', 100, 1);
for (const [value, words] of [[0, 'нуль ноля'], [1, 'одна одно одной'], [2, 'две']]) {
  words.split(' ').forEach(word => small.set(word, value));
}
const scales = new Map();
for (const [value, words] of [[1000, 'тысяча тысячи тысяч'], [1000000, 'миллион миллиона миллионов'], [1000000000, 'миллиард миллиарда миллиардов']]) {
  words.split(' ').forEach(word => scales.set(word, value));
}
const place = number => number >= 100 ? 3 : number >= 10 ? 2 : 1;

function findCounts(phrase) {
  const pattern = /[-−]?[0-9]+(?:[ \u00a0\u202f][0-9]{3}(?![0-9]))*(?:[,.][0-9]+)?|[а-я]+/g;
  const tokens = [...phrase.matchAll(pattern)].map(match => ({ text: match[0], start: match.index, end: match.index + match[0].length }));
  const separated = (first, second) => first.end < second.start && /^\s+$/.test(phrase.slice(first.end, second.start));
  const counts = [];
  const push = (start, end, value) => counts.push({ start, end, value: Number.isInteger(value) && value >= 0 && value <= MAX_COUNT ? value : -1 });
  let index = 0;
  while (index < tokens.length) {
    const first = tokens[index];
    const negative = first.text === 'минус' && index + 1 < tokens.length && separated(first, tokens[index + 1]);
    const start = negative ? index + 1 : index;
    const number = tokens[start];
    if (/^[-−0-9]/.test(number.text)) {
      const digits = number.text.replace(/[ \u00a0\u202f]/g, '');
      push(first.start, number.end, negative || !/^\d+$/.test(digits) ? -1 : Number(digits));
      index = start + 1;
      continue;
    }
    if (/^(полтора|полторы|полутора)$/.test(number.text)) {
      const next = tokens[start + 1];
      const scale = next && separated(number, next) ? scales.get(next.text) : null;
      push(first.start, scale ? next.end : number.end, scale && !negative ? 1.5 * scale : -1);
      index = start + (scale ? 2 : 1);
      continue;
    }
    let next = start;
    let total = 0;
    let group = 0;
    let nextPlace = 4;
    let previousScale = Infinity;
    while (next < tokens.length && (next === start || separated(tokens[next - 1], tokens[next]))) {
      const word = tokens[next].text;
      const scale = scales.get(word);
      if (scale && scale < previousScale && (group > 0 || next === start)) {
        total += Math.max(1, group) * scale;
        group = 0;
        previousScale = scale;
        nextPlace = 4;
        next++;
        continue;
      }
      const value = small.get(word);
      if (value === undefined || place(value) >= nextPlace || (value === 0 && next !== start)) break;
      group += value;
      nextPlace = value >= 10 && value < 20 ? 1 : place(value);
      next++;
    }
    if (next === start) {
      index++;
    } else {
      push(first.start, tokens[next - 1].end, negative ? -1 : total + group);
      index = next;
    }
  }
  return counts;
}

export function parsePhrase(transcript) {
  if (typeof transcript !== 'string' || transcript.length > 600) throw new Error('Сократи фразу до двух или четырёх чисел.');
  const phrase = transcript.toLowerCase().replaceAll('ё', 'е').replace(/([0-9])\s*[-–—]\s*(?=[0-9])/g, '$1 до ');
  const counts = findCounts(phrase);
  if (counts.length !== 2 && counts.length !== 4) throw new Error('Скажи «с 15 до 34» или «34 из 456».');
  if (counts.some(count => count.value < 0)) throw new Error('Укажи целые числа от 0 до 999 999 999.');
  const result = {};
  let previousEnd = 0;
  for (let index = 0; index < counts.length; index += 2) {
    const first = counts[index];
    const second = counts[index + 1];
    let prefix = phrase.slice(previousEnd, first.start);
    if (index !== 0) prefix = prefix.replace(/^[\s,.!?;:]+(?:и\s+)?/, '');
    const between = phrase.slice(first.end, second.start);
    if (!result.intensity && /^\s*[,.:]?\s*(до|по)\s*[,.:]?\s*$/.test(between)
        && /^\s*(?:интенсивность[\s,:]+)?(?:(?:с|со|от)\s*)?$/.test(prefix)) {
      result.intensity = [first.value, second.value];
    } else if (!result.efficiency && /^\s*[,.:]?\s*(из|\/)\s*[,.:]?\s*$/.test(between)
        && /^\s*(?:эффективность[\s,:]+)?$/.test(prefix)) {
      result.efficiency = [first.value, second.value];
    } else if (!result.intensity && /^\s*вчера[\s,:]*$/.test(prefix) && /^[\s,:]*сегодня[\s,:]*$/.test(between)) {
      result.intensity = [first.value, second.value];
    } else if (!result.efficiency && /^\s*всего[\s,:]*$/.test(prefix) && /^[\s,:]*результативных[\s,:]*$/.test(between)) {
      result.efficiency = [second.value, first.value];
    } else {
      throw new Error('Скажи «с 15 до 34» или «34 из 456».');
    }
    previousEnd = second.end;
  }
  if (!/^[\s,.!?;:]*$/.test(phrase.slice(previousEnd))) throw new Error('Скажи «с 15 до 34» или «34 из 456».');
  return result;
}
