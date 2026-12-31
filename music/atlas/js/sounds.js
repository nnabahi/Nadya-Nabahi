/** Names typed in Arabic or Persian letters, found by ear among names written in Latin ones: طارق الجندي finds Tareq Jundi.
 *  Every letter stands for the ways it gets spelled in Latin (English, French, Turkish and Persian habits). Short vowels aren't written in Arabic, so one or two may stand between any two letters. */
const LETTER = {
  ا: '(?:[aeo]{1,2}|ai|au)', ء: '', ع: '[aeiou]{0,3}h?', و: '(?:[aeou]{0,2}[wv][aeiou]{0,2}|[aeou]{1,3})', ی: '(?:[aeiou]{0,2}[iyj]{1,2}[aeou]{0,2}|e{1,2}|a(?=[b-df-hj-np-tvxz]e))',
  ب: '[bp]+', پ: 'p+', ت: 't+', ث: '(?:th|t|s)+', ج: '(?:dj|dg|zh|ch|g|j|c)+', چ: '(?:tch|ch|c|j)', ح: 'h+', خ: '(?:kh|ch|k|h|x)', د: 'd+', ذ: '(?:dh|th|d|z)+',
  ر: 'r+', ز: '[zs]+', ژ: '(?:zh|j|g|z)', س: '[scz]+', ش: '(?:sh|sch|ch|s)+', ص: '[sc]+', ض: '(?:dh|d|z)+', ط: 't+', ظ: '(?:dh|th|z|d)+', غ: '(?:gh|g|r|q)+',
  ف: '(?:ph|f|v)+', ڤ: '[vf]+', ق: '(?:gh|ck|q|k|g|c)+', ک: '(?:ch|ck|k|c|q|g)+', گ: '(?:gu|g|k)', ڭ: '(?:gu|g|k)', ڨ: '(?:gu|g|k)', ل: 'l+', م: 'm+', ن: 'n+', ه: 'h+',
  خوا: '(?:kh|k|h|x)(?:[wou]?|[aeiou]?[wv])[aeo]{1,2}', تش: "(?:tch|ch|c|t+['-]?[aeiouy]{0,2}['-]?(?:sh|sch|s)+)", ای: "(?:[aeo]{1,2}[ '-]?(?:[aeiou]{0,2}[iyj]{1,2}[aeou]{0,2}|e{1,2})|igh|[iy])",
};
const USUAL = { ...LETTER, ا: 'a{1,2}', ای: "a{1,2}[ '-]?(?:[aeiou]{0,2}[iyj]{1,2}[aeou]{0,2}|e{1,2})", ی: '(?:[aeiou]{0,2}[iyj]{1,2}[aeou]{0,2}|e{1,2})', ب: 'b+', ث: '(?:th|t)+', ج: '(?:dj|j|g)+', خ: 'kh', ذ: '(?:dh|z)+', ز: 'z+', س: 's+', ش: '(?:sh|ch)+', ص: 's+', غ: 'gh', ف: 'f+', ق: '[qkg]+', ک: '[kc]+', گ: 'g+' };      // the spellings met most often
const OPENS = { ا: '[aeiou]{0,2}', ای: '[aeiouy]{1,3}', او: '(?:[aeou]{0,2}[wv][aeiou]{0,2}|[aeiou]{1,3})' };      // at the start of a word any vowel, and it may be left out: Driss, Brahim
const CLOSES = { ا: '[aeo]{1,2}h?', د: '[dt]+', ه: '(?:h+a|[aeio]{0,2}h?t?)', ی: '(?:[aeiou]{0,2}[iyj]{1,2}[aeou]{0,2}|[aei]{1,2})h?' };      // at its end ة and ى are heard as “a”, and Turkish has a “t” for د
const WORD = { الله: '[aeiou]{0,2}l+[aeo]{1,2}h?', و: '(?:&|and|et|[wv]a?|o)' };
const JOIN = "['-]?", APART = "[ '-]?", LENGTHY = 6, GAP = "[ '.-]*", BETWEEN = `${GAP}(?:[^ |\\n]+[ -]+){0,2}`, ARTICLE = `(?:(?:[aeiou]{1,2}(?:sh|ch|th|dh|[lrsdtnz])|l)${GAP})?`, MUTE = '(?:es?)?';
const LONG = /^(?:[اعوی]|خوا)/, WEAK = /[اءعویه]/g, NOT_A_LETTER = /[^\u0621-\u06d3\s]/g;
const EXTRA = /^(?:ال)?(?:فرقه|گروه|مجموعه|اورکسترا|ارکستر|ثنایی|ثلاثی|رباعی|اخوان|اخوین|اخوه|شیخ|حاج|استاد|استاذ|فنان|فنانه|مطرب|مطربه|موسیقار|دکتور)$/;      // what may stand before a name and be left out: orchestra, trio, brothers, sheikh, master

/** The letters of a word one after the other. A long word may be two in Latin letters: محمدرضا is Mohammad Reza. */
function letters(w, table) {
  const l = w.replace(/([یو])\1+/g, '$1').match(/^ای|^او|خوا|تش|ای|./g) ?? [], last = l.length - 1, join = w.length < LENGTHY ? JOIN : APART, short = `${join}[aeiouy]{0,2}${join}`;
  return l.map((c, i) => (!i && OPENS[c] || i === last && CLOSES[c] || table[c] || '') + (i === last ? MUTE : LONG.test(c) || LONG.test(l[i + 1]) ? join : short)).join('');
}
/** One word: with its article, without it, or in two where a second word stands behind an article (عبدالوهاب). */
function word(w, table) {
  if (WORD[w]) return WORD[w];
  const [, first, second] = w.match(/^(..+?)(ال..+)$/) ?? [], rest = w.replace(/^ال(?=..)/, '');
  return `(?:${[ARTICLE + letters(rest, table), rest !== w && letters(w, table), second && letters(first, table) + GAP + (WORD[second] ?? ARTICLE + letters(second.slice(2), table))].filter(Boolean).join('|')})`;
}
export const inArabic = q => /[\u0621-\u06d3]/.test(q);
const firm = words => words.map(w => w.replace(/^ال(?=..)/, '').replace(WEAK, '')).join('').length;      // letters that can't be taken for a vowel
const SURE = 4, TELLING = 3, FEWEST = 2;      // firm letters: enough beside names that are written as typed, enough for a word inside a name, enough for a whole name
/** What a name must look like in Latin letters to sound like the one typed (folded), to be tried one after the other: as typed, then without what may stand before a name, then half typed, each in the usual spelling first. If somebody is written as typed (not `alone`), only a whole name that sounds like it counts. The first group is what stands before the match. */
export function byEar(typed, { alone = true, half = alone } = {}) {
  const all = typed.replace(NOT_A_LETTER, '').split(/\s+/).filter(w => w && !/^ال?$/.test(w)), names = all.filter(w => !EXTRA.test(w)), core = names.length ? names : all;
  const like = (words, before, after) => [USUAL, LETTER].map(t => new RegExp(`(${before})${words.map(w => word(w, t)).join(BETWEEN)}${after}`, 'g')), INSIDE = '^|[ |\\n(-]';
  const heard = words => firm(words) < (alone ? FEWEST : SURE) ? [] : alone && firm(words) >= TELLING ? like(words, INSIDE, "(?![a-z'])") : like(words, '^|[|\\n]', '(?![^|\\n])');
  return [...heard(all), ...(alone && core.length < all.length ? heard(core) : []), ...(half && firm(core) >= TELLING ? like(core, INSIDE, '') : [])];
}
const EDGE = c => c === undefined || c === '|' || c === '\n';
/** Every place in a text of names (“|” or a new line between them) that sounds like what was typed: [where, 0 for a whole name, 1 for the start of one, 2 for a word inside]. */
export function* heardIn(like, text) {
  like.lastIndex = 0;
  for (let m; (m = like.exec(text));) { const at = m.index + m[1].length, opens = EDGE(text[at - 1]); yield [at, opens ? EDGE(text[like.lastIndex]) ? 0 : 1 : 2]; }
}
const plain = folded => folded.replace(/(^|[ |-])ال(?=[^ |]{2})/g, '$1').replace(/([^ |]{2})ال(?=[^ |]{2})/g, '$1');      // without the article
/** Tells whether a name has the letters that were typed, however the words are divided and with or without the article: عبدالوهاب and عبد الوهاب, جندي and الجندي. */
export function sameLetters(typed) {
  const l = plain(typed).match(/[\u0621-\u06d3]/g) ?? [], like = new RegExp(`(?:^|[ |])${l.join(' ?')}`);
  return name => l.length >= TELLING && inArabic(name) && like.test(plain(name));
}
