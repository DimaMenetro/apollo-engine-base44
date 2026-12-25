// ─── DETERMINISTIC NUMEROLOGY (Phase 9 / P7) ─────────────────────────────────
// Pythagorean system, master numbers 11/22/33 preserved. Computed once per
// execution and shared by all four generation calls (Caden, F9: Expression
// stated as 4 in one call and 1 in another; the correct value is 4).

const VALUES = { A: 1, J: 1, S: 1, B: 2, K: 2, T: 2, C: 3, L: 3, U: 3, D: 4, M: 4, V: 4, E: 5, N: 5, W: 5, F: 6, O: 6, X: 6, G: 7, P: 7, Y: 7, H: 8, Q: 8, Z: 8, I: 9, R: 9 };
const VOWELS = new Set(['A', 'E', 'I', 'O', 'U']); // Y counted as a consonant

const digitSum = (n) => String(n).split('').reduce((a, d) => a + Number(d), 0);

export function reduce(n) {
  const steps = [n];
  while (n > 9 && n !== 11 && n !== 22 && n !== 33) {
    n = digitSum(n);
    steps.push(n);
  }
  return { value: n, chain: steps.join(' → ') };
}

const letters = (name) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z]/g, '').split('');

export function numerology(fullBirthName, birth, currentYear) {
  const all = letters(fullBirthName || '');
  const out = { worksheet: [] };
  if (all.length) {
    const expression = reduce(all.reduce((a, ch) => a + VALUES[ch], 0));
    const vowels = all.filter((ch) => VOWELS.has(ch));
    const soul = reduce(vowels.reduce((a, ch) => a + VALUES[ch], 0));
    out.expression = expression.value;
    out.soul_urge = soul.value;
    out.worksheet.push(`Expression: all letters of the birth name = ${expression.chain}`);
    out.worksheet.push(`Soul Urge: vowels ${vowels.join(' ')} = ${soul.chain}`);
  }
  if (birth) {
    const m = reduce(birth.month);
    const d = reduce(birth.day);
    const y = reduce(birth.year);
    const life = reduce(m.value + d.value + y.value);
    const yearDigits = digitSum(currentYear);
    const personal = reduce(birth.day + birth.month + yearDigits);
    out.life_path = life.value;
    out.personal_year = personal.value;
    out.personal_year_for = currentYear;
    out.worksheet.push(`Life Path: month ${m.chain}, day ${d.chain}, year ${y.chain}; ${m.value} + ${d.value} + ${y.value} = ${life.chain}`);
    out.worksheet.push(`Personal Year ${currentYear}: birth day ${birth.day} + birth month ${birth.month} + ${currentYear} digit sum ${yearDigits} = ${personal.chain}`);
  }
  out.worksheet = out.worksheet.join(' | ');
  return out;
}