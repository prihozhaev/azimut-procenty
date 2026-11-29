export const MAX_COUNT = 999999999;
const numberFormat = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });
const empty = () => ({ value: '—', detail: '', tone: 'neutral' });
const invalidCount = () => ({ value: '—', detail: 'Укажи целые числа от 0 до 999 999 999.', tone: 'error' });
const validCount = value => /^\d{1,9}$/.test(String(value));

function percentage(numerator, denominator, showSign) {
  const absolute = BigInt(Math.abs(numerator));
  const base = BigInt(denominator);
  const tenths = (absolute * 1000n + base / 2n) / base;
  if (tenths === 0n && absolute !== 0n) return '< 0,1%';
  const sign = numerator < 0 ? '−' : showSign && numerator > 0 ? '+' : '';
  return sign + numberFormat.format(Number(tenths) / 10) + '%';
}

export function intensity(yesterday, today) {
  if (yesterday === '' || today === '') return empty();
  if (!validCount(yesterday) || !validCount(today)) return invalidCount();
  const before = Number(yesterday);
  const after = Number(today);
  if (before === 0) {
    return {
      value: after === 0 ? 'Без изменений' : 'Рост на ' + numberFormat.format(after),
      detail: 'Процент от нуля не рассчитывается',
      tone: after === 0 ? 'neutral' : 'increase',
    };
  }
  const difference = after - before;
  return {
    value: percentage(difference, before, true),
    detail: difference > 0 ? 'Рост' : difference < 0 ? 'Снижение' : 'Без изменений',
    tone: difference > 0 ? 'increase' : difference < 0 ? 'decrease' : 'neutral',
  };
}

export function efficiency(successful, total) {
  if (successful === '' || total === '') return empty();
  if (!validCount(successful) || !validCount(total)) return invalidCount();
  const success = Number(successful);
  const count = Number(total);
  if (success > count) {
    return { value: '—', detail: 'Результативных больше, чем всего. Проверь числа.', tone: 'error' };
  }
  if (count === 0) {
    return { value: '—', detail: 'Процент от нуля не рассчитывается', tone: 'neutral' };
  }
  return { value: percentage(success, count, false), detail: '', tone: 'efficiency' };
}

function fraction(numerator, denominator = 1n) {
  if (denominator === 0n) throw new Error('На ноль делить нельзя');
  if (denominator < 0n) {
    numerator = -numerator;
    denominator = -denominator;
  }
  let a = numerator < 0n ? -numerator : numerator;
  let b = denominator;
  while (b !== 0n) [a, b] = [b, a % b];
  return { n: numerator / a, d: denominator / a };
}

function decimal(text) {
  const negative = text.startsWith('-');
  const [whole, part = ''] = text.replace(/^-/, '').split('.');
  const numerator = BigInt((whole || '0') + part);
  return fraction(negative ? -numerator : numerator, 10n ** BigInt(part.length));
}

function add(first, second) {
  return fraction(first.n * second.d + second.n * first.d, first.d * second.d);
}

function evaluate(expression) {
  const number = /-?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)/y;
  let total = fraction(0n);
  let term = fraction(0n);
  let operation = '+';
  let position = 0;
  while (position < expression.length) {
    number.lastIndex = position;
    const match = number.exec(expression);
    if (!match) throw new Error('Закончи выражение');
    const operand = decimal(match[0]);
    switch (operation) {
      case '+':
        total = add(total, term);
        term = operand;
        break;
      case '-':
        total = add(total, term);
        term = fraction(-operand.n, operand.d);
        break;
      case '*':
        term = fraction(term.n * operand.n, term.d * operand.d);
        break;
      case '/':
        term = fraction(term.n * operand.d, term.d * operand.n);
        break;
      default:
        throw new Error('Закончи выражение');
    }
    position = number.lastIndex;
    if (position === expression.length) return add(total, term);
    operation = expression[position++];
  }
  throw new Error('Закончи выражение');
}

function decimalResult(value) {
  if (value.n === 0n) return '0';
  const negative = value.n < 0n;
  const numerator = negative ? -value.n : value.n;
  const integer = numerator / value.d;
  let exponent;
  if (integer !== 0n) {
    exponent = integer.toString().length - 1;
  } else {
    exponent = -1;
    let shifted = numerator * 10n;
    while (shifted < value.d) {
      shifted *= 10n;
      exponent--;
    }
  }
  const scale = 15 - exponent;
  let result;
  if (scale < 0) {
    const multiple = 10n ** BigInt(-scale);
    const divisor = value.d * multiple;
    result = (((numerator + divisor / 2n) / divisor) * multiple).toString();
  } else {
    const multiplier = 10n ** BigInt(scale);
    const rounded = (numerator * multiplier + value.d / 2n) / value.d;
    result = rounded.toString().padStart(scale + 1, '0');
    if (scale > 0) {
      result = result.slice(0, -scale) + '.' + result.slice(-scale);
      result = result.replace(/0+$/, '').replace(/\.$/, '');
    }
  }
  result = (negative ? '-' : '') + result;
  if (result.length > 160) throw new Error('Слишком большое число');
  return result;
}

export const readable = value => value.replaceAll('.', ',').replaceAll('*', '×').replaceAll('/', '÷').replaceAll('-', '−');
const isOperator = value => value !== undefined && '+-*/'.includes(value);

export class Calculator {
  constructor(saved) {
    this.clear();
    if (saved && typeof saved.input === 'string' && typeof saved.previous === 'string'
        && saved.input.length <= 160 && saved.previous.length <= 160
        && /^[0-9+*/.\-]*$/.test(saved.input) && /^[0-9+*/.\-]*$/.test(saved.previous)) {
      this.input = saved.input;
      this.previous = saved.previous;
      this.resultShown = saved.resultShown === true;
      this.error = typeof saved.error === 'string' ? saved.error.slice(0, 160) : '';
    }
  }

  clear() {
    this.input = '';
    this.previous = '';
    this.resultShown = false;
    this.error = '';
  }

  press(key) {
    this.error = '';
    switch (key) {
      case 'C':
        this.clear();
        break;
      case '⌫':
        this.previous = '';
        this.resultShown = false;
        this.input = this.input.slice(0, -1);
        break;
      case '±': {
        this.previous = '';
        this.resultShown = false;
        const start = this.numberStart();
        if (this.input[start] === '-') {
          this.input = this.input.slice(0, start) + this.input.slice(start + 1);
        } else {
          this.appendAt(start, '-');
        }
        break;
      }
      case '=':
        this.calculate();
        break;
      case '+':
      case '−':
      case '×':
      case '÷':
        this.appendOperator(key.replace('−', '-').replace('×', '*').replace('÷', '/'));
        break;
      case ',': {
        this.prepareNumber();
        const current = this.input.slice(this.numberStart());
        if (!current.includes('.')) this.appendAt(this.input.length, current === '' || current === '-' ? '0.' : '.');
        break;
      }
      default:
        if (/^[0-9]$/.test(key)) this.appendDigit(key);
    }
  }

  prepareNumber() {
    if (this.resultShown) this.input = '';
    this.previous = '';
    this.resultShown = false;
  }

  appendDigit(digit) {
    this.prepareNumber();
    const current = this.input.slice(this.numberStart());
    if (current === '0' || current === '-0') {
      this.input = this.input.slice(0, -1) + digit;
    } else if (current.replace(/[-.]/g, '').length >= 24) {
      this.error = 'Слишком длинное число';
    } else {
      this.appendAt(this.input.length, digit);
    }
  }

  appendOperator(operation) {
    this.previous = '';
    this.resultShown = false;
    if (this.input === '' || this.input === '-') {
      if (operation === '-') this.input = '-';
      return;
    }
    let last = this.input.length - 1;
    if (isOperator(this.input[last])) {
      const unaryMinus = this.input[last] === '-' && last > 0 && isOperator(this.input[last - 1]);
      if (operation === '-' && !unaryMinus) {
        this.appendAt(this.input.length, '-');
      } else {
        while (last >= 0 && isOperator(this.input[last])) last--;
        this.input = this.input.slice(0, last + 1) + operation;
      }
    } else {
      this.appendAt(this.input.length, operation);
    }
  }

  appendAt(position, value) {
    if (this.input.length + value.length > 160) {
      this.error = 'Слишком длинное выражение';
      return;
    }
    this.input = this.input.slice(0, position) + value + this.input.slice(position);
  }

  numberStart() {
    let position = this.input.length - 1;
    while (position >= 0 && !isOperator(this.input[position])) position--;
    if (this.input[position] === '-' && (position === 0 || isOperator(this.input[position - 1]))) return position;
    return position + 1;
  }

  calculate() {
    if (this.resultShown || !this.input) return;
    try {
      const result = decimalResult(evaluate(this.input));
      this.previous = this.input;
      this.input = result;
      this.resultShown = true;
    } catch (error) {
      this.error = error.message;
    }
  }

  serialize() {
    return { input: this.input, previous: this.previous, resultShown: this.resultShown, error: this.error };
  }
}
