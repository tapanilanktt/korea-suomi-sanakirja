/**
 * Hangeul-jamo -hakumoottori, alkukonsonanttihaku (초성) + pehmeä choseong-varahaku,
 * hanja-haku, pisteytys, äänneavain-varahaku (Taso 1 + 2) ja 0-osuman 3-portainen hangeul-varahaku.
 * Tukee myös kerrostettuja näkymiä ('food' ja 'kpop'), joissa sanakirja toimii varalähteenä.
 */

const JAMO_HANGUL_START = 0xAC00;
const JAMO_HANGUL_END = 0xD7A3;

const JAMO_CHO = [
    'ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ',
    'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'
];

const JAMO_JUNG = [
    'ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅘ',
    'ㅙ', 'ㅚ', 'ㅛ', 'ㅜ', 'ㅝ', 'ㅞ', 'ㅟ', 'ㅠ', 'ㅡ', 'ㅢ', 'ㅣ'
];

const JAMO_JONG = [
    '', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ',
    'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ',
    'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'
];

// Pelkät hanja-merkit (CJK Unified Ideographs, Ext A–F, Compatibility Ideographs)
const HANJA_TEST_REGEX = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\u{20000}-\u{2EBEF}\u{2F800}-\u{2FA1F}]/u;
const HANJA_MATCH_REGEX = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\u{20000}-\u{2EBEF}\u{2F800}-\u{2FA1F}]/gu;

// Pelkät alkukonsonantit (choseong-hakuun, esim. ㄱㅊ -> 김치)
const CHOSEONG_ONLY_REGEX = /^[\u3131-\u314E]+$/;

function isLayeredMode(mode) {
    return mode === 'food' || mode === 'kpop';
}

function getFreqValue(item) {
    const f = Number(item && item.freq);
    return Number.isFinite(f) && f > 0 ? f : 0;
}

function getFreqBonus(item) {
    if (!item) return 0;
    const f = getFreqValue(item);
    if (f <= 0) return 0;
    if (item.source === 'kpop') {
        // K-pop-sanaston skaala 0–99 -> bonus 0–99
        return Math.min(f, 99);
    }
    if (item.source !== 'dict') return 0;
    // KRDict-tähdet 1–3 -> bonus 2 / 4 / 6
    return Math.min(f, 3) * 2;
}

/**
 * Suodattaa tekstistä pois kaiken muun paitsi hanja-merkit
 * (esim. hangeul, latinalaiset kirjaimet, numerot, välilyönnit).
 */
function extractHanja(raw) {
    if (!raw) return '';
    const matches = raw.match(HANJA_MATCH_REGEX);
    return matches ? matches.join('') : '';
}

/**
 * Tarkistaa, sisältääkö teksti yhtään hanja-merkkiä.
 */
function containsHanja(str) {
    if (!str) return false;
    return HANJA_TEST_REGEX.test(str);
}

/**
 * Tarkistaa, koostuuko hakusana pelkästään irtonaisista hangeul-konsonanteista (esim. "ㄱㅊ").
 */
function isChoseongOnly(text) {
    if (!text) return false;
    return CHOSEONG_ONLY_REGEX.test(text);
}

// --- Äänneavain-kartat (Taso 1 + Taso 2) ---
// Taso 1: lähes identtiset vokaalit (ㅐ/ㅔ, ㅒ/ㅖ, ㅙ/ㅚ/ㅞ), 받침-neutralisaatio ja äänetön alku-ㅇ
// Taso 2: konsonanttikolmikot ja läheiset vokaalit (ㅓ/ㅗ, ㅕ/ㅛ)
const FUZZY_CHO_MAP = {
    'ㄲ': 'ㄱ', 'ㅋ': 'ㄱ',
    'ㄸ': 'ㄷ', 'ㅌ': 'ㄷ',
    'ㅃ': 'ㅂ', 'ㅍ': 'ㅂ',
    'ㅆ': 'ㅅ',
    'ㅉ': 'ㅈ', 'ㅊ': 'ㅈ',
    'ㅇ': '' // äänetön vain tavun alussa
};

// Choseong-varahakukartta: ㅇ säilytetään tavun paikan merkkinä (esim. ㅎㄱㅇ -> 한국어)
const FUZZY_CHOSEONG_MAP = {
    'ㄲ': 'ㄱ', 'ㅋ': 'ㄱ',
    'ㄸ': 'ㄷ', 'ㅌ': 'ㄷ',
    'ㅃ': 'ㅂ', 'ㅍ': 'ㅂ',
    'ㅆ': 'ㅅ',
    'ㅉ': 'ㅈ', 'ㅊ': 'ㅈ'
};

const FUZZY_JUNG_MAP = {
    'ㅐ': 'ㅔ', 'ㅒ': 'ㅖ',
    'ㅙ': 'ㅞ', 'ㅚ': 'ㅞ',
    'ㅓ': 'ㅗ', 'ㅕ': 'ㅛ'
};

const FUZZY_JONG_MAP = {
    'ㄲ': 'ㄱ', 'ㅋ': 'ㄱ', 'ㄳ': 'ㄱ', 'ㄺ': 'ㄱ',
    'ㄵ': 'ㄴ', 'ㄶ': 'ㄴ',
    'ㅅ': 'ㄷ', 'ㅆ': 'ㄷ', 'ㅈ': 'ㄷ', 'ㅊ': 'ㄷ', 'ㅌ': 'ㄷ', 'ㅎ': 'ㄷ',
    'ㄼ': 'ㄹ', 'ㄽ': 'ㄹ', 'ㄾ': 'ㄹ', 'ㅀ': 'ㄹ',
    'ㄻ': 'ㅁ',
    'ㅍ': 'ㅂ', 'ㅄ': 'ㅂ', 'ㄿ': 'ㅂ'
    // ㅇ säilyy lopussa ng-äänteenä
};

// Yksittäisille (irtonaisille) jamoille ilman ㅇ:n poistoa
const FUZZY_RAW_MAP = {
    ...FUZZY_JUNG_MAP,
    'ㄲ': 'ㄱ', 'ㅋ': 'ㄱ', 'ㄳ': 'ㄱ', 'ㄺ': 'ㄱ',
    'ㄵ': 'ㄴ', 'ㄶ': 'ㄴ',
    'ㄸ': 'ㄷ', 'ㅌ': 'ㄷ',
    'ㄼ': 'ㄹ', 'ㄽ': 'ㄹ', 'ㄾ': 'ㄹ', 'ㅀ': 'ㄹ',
    'ㄻ': 'ㅁ',
    'ㅃ': 'ㅂ', 'ㅍ': 'ㅂ', 'ㅄ': 'ㅂ', 'ㄿ': 'ㅂ',
    'ㅆ': 'ㅅ',
    'ㅉ': 'ㅈ', 'ㅊ': 'ㅈ'
};

// Pehmeämpi vokaalikartta vain 0-osuman varahakuun (esim. 아신네요 / 아시워요 -> 아쉽다)
const SOFT_FUZZY_JUNG_MAP = {
    ...FUZZY_JUNG_MAP,
    'ㅟ': 'ㅣ'
};

const SOFT_FUZZY_RAW_MAP = {
    ...FUZZY_RAW_MAP,
    'ㅟ': 'ㅣ'
};

// Siirtosääntö (연음) pehmeään varahakuun
const LIAISON_SINGLE_JONG_TO_CHO = {
    1: 0,   // ㄱ
    2: 1,   // ㄲ
    4: 2,   // ㄴ
    7: 3,   // ㄷ
    8: 5,   // ㄹ
    16: 6,  // ㅁ
    17: 7,  // ㅂ
    19: 9,  // ㅅ
    20: 10, // ㅆ
    22: 12, // ㅈ
    23: 14, // ㅊ
    24: 15, // ㅋ
    25: 16, // ㅌ
    26: 17  // ㅍ
};

const LIAISON_COMPOUND_JONG = {
    3:  [1, 9],   // ㄳ -> ㄱ + ㅅ
    5:  [4, 12],  // ㄵ -> ㄴ + ㅈ
    9:  [8, 0],   // ㄺ -> ㄹ + ㄱ
    10: [8, 6],   // ㄻ -> ㄹ + ㅁ
    11: [8, 7],   // ㄼ -> ㄹ + ㅂ
    12: [8, 9],   // ㄽ -> ㄹ + ㅅ
    13: [8, 16],  // ㄾ -> ㄹ + ㅌ
    14: [8, 17],  // ㄿ -> ㄹ + ㅍ
    18: [17, 9]   // ㅄ -> ㅂ + ㅅ
};

const FUZZY_MIN_NORMAL_RESULTS = 10;
const CHOSEONG_FUZZY_MAX_RESULTS = 5;
const MAX_DICT_FALLBACK_RESULTS = 20;
const MAX_FUZZY_RESULTS = 20;
const MAX_FALLBACK_RESULTS = 20;

// Välimuistit (rakennetaan laiskasti tarpeen mukaan)
const fuzzyJamoCache = new WeakMap();
const softFuzzyJamoCache = new WeakMap();
const fuzzyChoseongCache = new WeakMap();
const reverseConjugationCache = new WeakMap();

const SUFFIX_RULES = [
    // Verbi- ja adjektiivipäätteet
    { suffix: '으시겠어요', type: 'verb' },
    { suffix: '으셨어요',   type: 'verb' },
    { suffix: '으셨네요',   type: 'verb' },
    { suffix: '으십니다',   type: 'verb' },
    { suffix: '으시네요',   type: 'verb' },
    { suffix: '시겠어요',   type: 'verb' },
    { suffix: '시겠네요',   type: 'verb' },
    { suffix: '우시네요',   type: 'verb', addB: true },
    { suffix: '우셨어요',   type: 'verb', addB: true },
    { suffix: '어주세요',   type: 'verb' },
    { suffix: '아주세요',   type: 'verb' },
    { suffix: '해주세요',   type: 'verb' },
    { suffix: '지마세요',   type: 'verb' },
    { suffix: '겠습니다',   type: 'verb' },
    { suffix: '겠습니까',   type: 'verb' },
    { suffix: '었습니까',   type: 'verb' },
    { suffix: '았습니까',   type: 'verb' },
    { suffix: '했습니까',   type: 'verb' },
    { suffix: '었습니다',   type: 'verb' },
    { suffix: '았습니다',   type: 'verb' },
    { suffix: '했습니다',   type: 'verb' },
    { suffix: '었잖아요',   type: 'verb' },
    { suffix: '았잖아요',   type: 'verb' },
    { suffix: '했잖아요',   type: 'verb' },
    { suffix: '었는데요',   type: 'verb' },
    { suffix: '았는데요',   type: 'verb' },
    { suffix: '했는데요',   type: 'verb' },
    { suffix: '었으니까',   type: 'verb' },
    { suffix: '았으니까',   type: 'verb' },
    { suffix: '했으니까',   type: 'verb' },
    { suffix: '으신가요',   type: 'verb' },
    { suffix: '으실까요',   type: 'verb' },
    { suffix: '으니까요',   type: 'verb' },
    { suffix: '겠어요',     type: 'verb' },
    { suffix: '겠네요',     type: 'verb' },
    { suffix: '었네요',     type: 'verb' },
    { suffix: '았네요',     type: 'verb' },
    { suffix: '했네요',     type: 'verb' },
    { suffix: '였네요',     type: 'verb' },
    { suffix: '었어요',     type: 'verb' },
    { suffix: '았어요',     type: 'verb' },
    { suffix: '했어요',     type: 'verb' },
    { suffix: '였어요',     type: 'verb' },
    { suffix: '었는데',     type: 'verb' },
    { suffix: '았는데',     type: 'verb' },
    { suffix: '했는데',     type: 'verb' },
    { suffix: '였는데',     type: 'verb' },
    { suffix: '었지만',     type: 'verb' },
    { suffix: '았지만',     type: 'verb' },
    { suffix: '했지만',     type: 'verb' },
    { suffix: '였지만',     type: 'verb' },
    { suffix: '었으면',     type: 'verb' },
    { suffix: '았으면',     type: 'verb' },
    { suffix: '했으면',     type: 'verb' },
    { suffix: '었으니',     type: 'verb' },
    { suffix: '았으니',     type: 'verb' },
    { suffix: '했으니',     type: 'verb' },
    { suffix: '었군요',     type: 'verb' },
    { suffix: '았군요',     type: 'verb' },
    { suffix: '했군요',     type: 'verb' },
    { suffix: '었구나',     type: 'verb' },
    { suffix: '았구나',     type: 'verb' },
    { suffix: '했구나',     type: 'verb' },
    { suffix: '셨어요',     type: 'verb', allowAddR: true },
    { suffix: '셨네요',     type: 'verb', allowAddR: true },
    { suffix: '십니다',     type: 'verb', allowAddR: true },
    { suffix: '시네요',     type: 'verb', allowAddR: true },
    { suffix: '으세요',     type: 'verb' },
    { suffix: '으시죠',     type: 'verb' },
    { suffix: '으려고',     type: 'verb' },
    { suffix: '으려면',     type: 'verb' },
    { suffix: '으니까',     type: 'verb' },
    { suffix: '을까요',     type: 'verb' },
    { suffix: '을게요',     type: 'verb' },
    { suffix: 'ㄹ까요',     type: 'verb' },
    { suffix: '습니다',     type: 'verb' },
    { suffix: '습니까',     type: 'verb' },
    { suffix: '는데요',     type: 'verb', isNasalTrigger: true, allowAddR: true },
    { suffix: '는군요',     type: 'verb', isNasalTrigger: true, allowAddR: true },
    { suffix: '는구나',     type: 'verb', isNasalTrigger: true, allowAddR: true },
    { suffix: '는가요',     type: 'verb', isNasalTrigger: true, allowAddR: true },
    { suffix: '는걸요',     type: 'verb', isNasalTrigger: true, allowAddR: true },
    { suffix: '거든요',     type: 'verb' },
    { suffix: '잖아요',     type: 'verb' },
    { suffix: '거예요',     type: 'verb', allowStripL: true },
    { suffix: '지않아',     type: 'verb' },
    { suffix: '지마요',     type: 'verb' },
    { suffix: '지말고',     type: 'verb' },
    { suffix: '우세요',     type: 'verb', addB: true },
    { suffix: '우니까',     type: 'verb', addB: true },
    { suffix: '겠어',       type: 'verb' },
    { suffix: '겠네',       type: 'verb' },
    { suffix: '겠다',       type: 'verb' },
    { suffix: '겠지',       type: 'verb' },
    { suffix: '었어',       type: 'verb' },
    { suffix: '았어',       type: 'verb' },
    { suffix: '했어',       type: 'verb' },
    { suffix: '였어',       type: 'verb' },
    { suffix: '었네',       type: 'verb' },
    { suffix: '았네',       type: 'verb' },
    { suffix: '했네',       type: 'verb' },
    { suffix: '였네',       type: 'verb' },
    { suffix: '었다',       type: 'verb' },
    { suffix: '았다',       type: 'verb' },
    { suffix: '했다',       type: 'verb' },
    { suffix: '였다',       type: 'verb' },
    { suffix: '었고',       type: 'verb' },
    { suffix: '았고',       type: 'verb' },
    { suffix: '했고',       type: 'verb' },
    { suffix: '였고',       type: 'verb' },
    { suffix: '어서',       type: 'verb' },
    { suffix: '아서',       type: 'verb' },
    { suffix: '해서',       type: 'verb' },
    { suffix: '여서',       type: 'verb' },
    { suffix: '어요',       type: 'verb' },
    { suffix: '아요',       type: 'verb' },
    { suffix: '해요',       type: 'verb' },
    { suffix: '여요',       type: 'verb' },
    { suffix: '으면',       type: 'verb' },
    { suffix: '으니',       type: 'verb' },
    { suffix: '으며',       type: 'verb' },
    { suffix: '으러',       type: 'verb' },
    { suffix: '으신',       type: 'verb' },
    { suffix: '으실',       type: 'verb' },
    { suffix: '으시',       type: 'verb' },
    { suffix: '은데',       type: 'verb' },
    { suffix: '는데',       type: 'verb', isNasalTrigger: true, allowAddR: true },
    { suffix: '는지',       type: 'verb', isNasalTrigger: true, allowAddR: true },
    { suffix: '는걸',       type: 'verb', isNasalTrigger: true, allowAddR: true },
    { suffix: '는게',       type: 'verb', isNasalTrigger: true, allowAddR: true },
    { suffix: '는거',       type: 'verb', isNasalTrigger: true, allowAddR: true },
    { suffix: '는건',       type: 'verb', isNasalTrigger: true, allowAddR: true },
    { suffix: '니까',       type: 'verb', isNasalTrigger: true, allowStripB: true, allowAddR: true },
    { suffix: '니깐',       type: 'verb', isNasalTrigger: true, allowStripB: true, allowAddR: true },
    { suffix: '니다',       type: 'verb', isNasalTrigger: true, allowStripB: true, allowAddR: true },
    { suffix: '나요',       type: 'verb', isNasalTrigger: true, allowAddR: true },
    { suffix: '냐고',       type: 'verb', isNasalTrigger: true, allowAddR: true },
    { suffix: '네요',       type: 'verb', isNasalTrigger: true, allowAddR: true },
    { suffix: '군요',       type: 'verb' },
    { suffix: '구나',       type: 'verb' },
    { suffix: '지만',       type: 'verb' },
    { suffix: '잖아',       type: 'verb' },
    { suffix: '거든',       type: 'verb' },
    { suffix: '거야',       type: 'verb', allowStripL: true },
    { suffix: '거지',       type: 'verb', allowStripL: true },
    { suffix: '세요',       type: 'verb', allowAddR: true },
    { suffix: '셔요',       type: 'verb', allowAddR: true },
    { suffix: '시죠',       type: 'verb', allowAddR: true },
    { suffix: '시다',       type: 'verb', allowAddR: true },
    { suffix: '시면',       type: 'verb', allowAddR: true },
    { suffix: '시니',       type: 'verb', allowAddR: true },
    { suffix: '고요',       type: 'verb' },
    { suffix: '고서',       type: 'verb' },
    { suffix: '고는',       type: 'verb' },
    { suffix: '지요',       type: 'verb' },
    { suffix: '자고',       type: 'verb' },
    { suffix: '자는',       type: 'verb' },
    { suffix: '면서',       type: 'verb', isNasalTrigger: true },
    { suffix: '도록',       type: 'verb' },
    { suffix: '다가',       type: 'verb' },
    { suffix: '더니',       type: 'verb' },
    { suffix: '던데',       type: 'verb' },
    { suffix: '게요',       type: 'verb', allowStripL: true },
    { suffix: '까요',       type: 'verb', allowStripL: true },
    { suffix: '우면',       type: 'verb', addB: true },
    { suffix: '운데',       type: 'verb', addB: true },
    { suffix: '우니',       type: 'verb', addB: true },
    { suffix: '우실',       type: 'verb', addB: true },
    { suffix: '우신',       type: 'verb', addB: true },
    { suffix: '네',         type: 'verb', isNasalTrigger: true, allowAddR: true },
    { suffix: '는',         type: 'both', isNasalTrigger: true, allowAddR: true },
    { suffix: '니',         type: 'verb', isNasalTrigger: true, allowStripN: true, allowAddR: true },
    { suffix: '나',         type: 'verb', isNasalTrigger: true, allowAddR: true },
    { suffix: '냐',         type: 'verb', isNasalTrigger: true, allowAddR: true },
    { suffix: '면',         type: 'verb', isNasalTrigger: true },
    { suffix: '며',         type: 'verb', isNasalTrigger: true },
    { suffix: '데',         type: 'verb', allowStripN: true },
    { suffix: '다',         type: 'verb', allowStripN: true },
    { suffix: '고',         type: 'verb' },
    { suffix: '지',         type: 'verb', allowStripN: true },
    { suffix: '죠',         type: 'verb' },
    { suffix: '서',         type: 'verb' },
    { suffix: '어',         type: 'verb' },
    { suffix: '아',         type: 'verb' },
    { suffix: '여',         type: 'verb' },
    { suffix: '해',         type: 'verb' },
    { suffix: '요',         type: 'verb' },
    { suffix: '자',         type: 'verb' },
    { suffix: '든',         type: 'verb' },
    { suffix: '게',         type: 'verb', allowStripN: true },
    { suffix: '기',         type: 'verb' },
    { suffix: '던',         type: 'verb' },
    { suffix: '군',         type: 'verb' },
    { suffix: '운',         type: 'verb', addB: true },
    { suffix: '울',         type: 'verb', addB: true },

    // Substantiivien partikkelit
    { suffix: '에서는',     type: 'noun' },
    { suffix: '에서도',     type: 'noun' },
    { suffix: '에게서',     type: 'noun' },
    { suffix: '으로는',     type: 'noun' },
    { suffix: '으로도',     type: 'noun' },
    { suffix: '이지만',     type: 'noun' },
    { suffix: '이에요',     type: 'noun' },
    { suffix: '이예요',     type: 'noun' },
    { suffix: '이었어',     type: 'noun' },
    { suffix: '이었네',     type: 'noun' },
    { suffix: '이네요',     type: 'noun' },
    { suffix: '이지요',     type: 'noun' },
    { suffix: '인가요',     type: 'noun' },
    { suffix: '에서',       type: 'noun' },
    { suffix: '에게',       type: 'noun' },
    { suffix: '한테',       type: 'noun' },
    { suffix: '부터',       type: 'noun' },
    { suffix: '까지',       type: 'noun' },
    { suffix: '보다',       type: 'noun' },
    { suffix: '처럼',       type: 'noun' },
    { suffix: '만큼',       type: 'noun' },
    { suffix: '이랑',       type: 'noun' },
    { suffix: '하고',       type: 'both' },
    { suffix: '이나',       type: 'noun' },
    { suffix: '으로',       type: 'noun' },
    { suffix: '와는',       type: 'noun' },
    { suffix: '과는',       type: 'noun' },
    { suffix: '에는',       type: 'noun' },
    { suffix: '에도',       type: 'noun' },
    { suffix: '에만',       type: 'noun' },
    { suffix: '로는',       type: 'noun' },
    { suffix: '로도',       type: 'noun' },
    { suffix: '로만',       type: 'noun' },
    { suffix: '들이',       type: 'noun' },
    { suffix: '들을',       type: 'noun' },
    { suffix: '들은',       type: 'noun' },
    { suffix: '들도',       type: 'noun' },
    { suffix: '들의',       type: 'noun' },
    { suffix: '예요',       type: 'noun' },
    { suffix: '에요',       type: 'noun' },
    { suffix: '였어',       type: 'noun' },
    { suffix: '였네',       type: 'noun' },
    { suffix: '이야',       type: 'noun' },
    { suffix: '이죠',       type: 'noun' },
    { suffix: '인가',       type: 'noun' },
    { suffix: '인지',       type: 'noun' },
    { suffix: '인데',       type: 'noun' },
    { suffix: '은',         type: 'both' },
    { suffix: '을',         type: 'both' },
    { suffix: '를',         type: 'noun' },
    { suffix: '이',         type: 'noun' },
    { suffix: '가',         type: 'noun' },
    { suffix: '에',         type: 'noun' },
    { suffix: '의',         type: 'noun' },
    { suffix: '도',         type: 'noun' },
    { suffix: '만',         type: 'noun' },
    { suffix: '로',         type: 'noun' },
    { suffix: '와',         type: 'noun' },
    { suffix: '과',         type: 'noun' },
    { suffix: '랑',         type: 'noun' },
    { suffix: '들',         type: 'noun' },
    { suffix: '야',         type: 'noun' }
].sort((a, b) => b.suffix.length - a.suffix.length);

function decomposeChar(ch) {
    if (!ch) return null;
    const code = ch.charCodeAt(0);
    if (code < JAMO_HANGUL_START || code > JAMO_HANGUL_END) return null;
    const offset = code - JAMO_HANGUL_START;
    return {
        cho: Math.floor(offset / (28 * 21)),
        jung: Math.floor((offset / 28) % 21),
        jong: offset % 28
    };
}

function composeChar(cho, jung, jong = 0) {
    return String.fromCharCode(JAMO_HANGUL_START + (cho * 21 + jung) * 28 + jong);
}

function replaceLastJong(word, newJong) {
    if (!word) return null;
    const last = decomposeChar(word[word.length - 1]);
    if (!last) return null;
    return word.slice(0, -1) + composeChar(last.cho, last.jung, newJong);
}

/**
 * Purkaa korean sanan (enintään maxSyllables tavua) yksittäisiksi jamoiksi.
 * Esim. "김치" -> "ㄱㅣㅁㅊㅣ", "한국어" -> "ㅎㅏㄴㄱㅜㄱㅇㅓ"
 */
function decomposeToJamo(text, maxSyllables = 8) {
    if (!text) return '';
    const slice = text.slice(0, maxSyllables);
    let result = '';

    for (let i = 0; i < slice.length; i++) {
        const parts = decomposeChar(slice[i]);
        if (parts) {
            result += JAMO_CHO[parts.cho] + JAMO_JUNG[parts.jung] + JAMO_JONG[parts.jong];
        } else {
            result += slice[i];
        }
    }
    return result;
}

/**
 * Poimii jokaisen hangeul-tavun ensimmäisen konsonantin (choseong).
 * Esim. "김치" -> "ㄱㅊ", "한국어" -> "ㅎㄱㅇ", "김치찌개" -> "ㄱㅊㅉㄱ"
 */
function extractChoseong(text, maxSyllables = 12) {
    if (!text) return '';
    const slice = text.slice(0, maxSyllables);
    let result = '';

    for (let i = 0; i < slice.length; i++) {
        const parts = decomposeChar(slice[i]);
        if (parts) {
            result += JAMO_CHO[parts.cho];
        } else if (!/\s/.test(slice[i])) {
            result += slice[i];
        }
    }
    return result;
}

/**
 * Muuntaa alkukonsonanttijonon pehmeäksi äänneavaimeksi (pitäen ㅇ:n mukana).
 * Esim. "ㄱㅊ" -> "ㄱㅈ", "ㄱㅊㅉㄱ" -> "ㄱㅈㅈㄱ", "ㅎㄱㅇ" -> "ㅎㄱㅇ"
 */
function toFuzzyChoseong(text) {
    if (!text) return '';
    let result = '';
    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        result += (ch in FUZZY_CHOSEONG_MAP ? FUZZY_CHOSEONG_MAP[ch] : ch);
    }
    return result;
}

/**
 * Muuntaa korean sanan kanoniseksi äänneavaimeksi (Taso 1 + Taso 2).
 */
function toFuzzyJamo(text, maxSyllables = 12) {
    if (!text) return '';
    let result = '';
    let count = 0;

    for (let i = 0; i < text.length && count < maxSyllables; i++) {
        const ch = text[i];
        if (/\s/.test(ch)) continue;

        const parts = decomposeChar(ch);
        if (parts) {
            const c = JAMO_CHO[parts.cho];
            const j = JAMO_JUNG[parts.jung];
            const f = JAMO_JONG[parts.jong];

            result += (c in FUZZY_CHO_MAP ? FUZZY_CHO_MAP[c] : c);
            result += (j in FUZZY_JUNG_MAP ? FUZZY_JUNG_MAP[j] : j);
            if (f) {
                result += (f in FUZZY_JONG_MAP ? FUZZY_JONG_MAP[f] : f);
            }
        } else {
            result += (ch in FUZZY_RAW_MAP ? FUZZY_RAW_MAP[ch] : ch);
        }
        count++;
    }
    return result;
}

/**
 * Pehmeämpi äänneavain vain 0-osuman varahakuun:
 * yhdistää ㅟ -> ㅣ ja soveltaa korean siirtosääntöä (연음) ennen ㅇ:tä.
 */
function toSoftFuzzyJamo(text, maxSyllables = 12) {
    if (!text) return '';
    const syllables = [];

    for (let i = 0; i < text.length && syllables.length < maxSyllables; i++) {
        const ch = text[i];
        if (/\s/.test(ch)) continue;

        const parts = decomposeChar(ch);
        if (parts) {
            syllables.push(parts);
        } else {
            syllables.push({ raw: ch });
        }
    }

    // Siirtosääntö (연음) ennen äänetöntä alku-ㅇ:tä
    for (let i = 0; i < syllables.length - 1; i++) {
        const curr = syllables[i];
        const next = syllables[i + 1];
        if (curr.raw || next.raw || curr.jong === 0 || curr.jong === 21 || next.cho !== 11) {
            continue;
        }

        if (curr.jong === 27) {
            curr.jong = 0;
        } else if (curr.jong === 6) {
            curr.jong = 4;
        } else if (curr.jong === 15) {
            curr.jong = 8;
        } else if (LIAISON_COMPOUND_JONG[curr.jong]) {
            const [stay, move] = LIAISON_COMPOUND_JONG[curr.jong];
            curr.jong = stay;
            next.cho = move;
        } else if (LIAISON_SINGLE_JONG_TO_CHO[curr.jong] !== undefined) {
            next.cho = LIAISON_SINGLE_JONG_TO_CHO[curr.jong];
            curr.jong = 0;
        }
    }

    let result = '';
    for (let i = 0; i < syllables.length; i++) {
        const s = syllables[i];
        if (s.raw) {
            result += (s.raw in SOFT_FUZZY_RAW_MAP ? SOFT_FUZZY_RAW_MAP[s.raw] : s.raw);
            continue;
        }

        const c = JAMO_CHO[s.cho];
        const j = JAMO_JUNG[s.jung];
        const f = JAMO_JONG[s.jong];

        result += (c in FUZZY_CHO_MAP ? FUZZY_CHO_MAP[c] : c);
        result += (j in SOFT_FUZZY_JUNG_MAP ? SOFT_FUZZY_JUNG_MAP[j] : j);
        if (f) {
            result += (f in FUZZY_JONG_MAP ? FUZZY_JONG_MAP[f] : f);
        }
    }

    return result;
}

function getCachedFuzzyJamo(item) {
    if (fuzzyJamoCache.has(item)) {
        return fuzzyJamoCache.get(item);
    }
    const key = toFuzzyJamo((item.term || '').toLowerCase(), 12);
    fuzzyJamoCache.set(item, key);
    return key;
}

function getCachedSoftFuzzyJamo(item) {
    if (softFuzzyJamoCache.has(item)) {
        return softFuzzyJamoCache.get(item);
    }
    const key = toSoftFuzzyJamo((item.term || '').toLowerCase(), 12);
    softFuzzyJamoCache.set(item, key);
    return key;
}

function getCachedFuzzyChoseong(item) {
    if (fuzzyChoseongCache.has(item)) {
        return fuzzyChoseongCache.get(item);
    }
    const key = toFuzzyChoseong(item.choseong || extractChoseong(item.term || '', 12));
    fuzzyChoseongCache.set(item, key);
    return key;
}

function containsHangul(text) {
    return /[\u1100-\u11FF\u3130-\u318F\uAC00-\uD7A3]/.test(text);
}

function escapeRegExp(string) {
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function addToMapList(map, key, item) {
    if (!key) return;
    let arr = map.get(key);
    if (!arr) {
        arr = [];
        map.set(key, arr);
    }
    if (!arr.includes(item)) {
        arr.push(item);
    }
}

/**
 * Rakentaa laiskasti käänteisen taivutusindeksin korean.js:n conjugateKorean()-funktiosta.
 */
function getReverseConjugationIndex(list) {
    if (reverseConjugationCache.has(list)) {
        return reverseConjugationCache.get(list);
    }

    const index = {
        exact: new Map(),
        stem: new Map(),
        softExact: new Map(),
        softStem: new Map()
    };

    if (typeof conjugateKorean === 'function') {
        for (let i = 0; i < list.length; i++) {
            const item = list[i];
            if (!item.rawPos || !item.term) continue;

            const conj = conjugateKorean(item.term, item.rawPos);
            if (!conj) continue;

            const forms = [];
            if (conj.present) {
                conj.present.split('/').forEach(f => {
                    const clean = f.trim();
                    if (clean) forms.push({ full: clean, stem: clean.endsWith('요') ? clean.slice(0, -1) : '' });
                });
            }
            if (conj.past) {
                conj.past.split('/').forEach(f => {
                    const clean = f.trim();
                    if (clean) forms.push({ full: clean, stem: clean.endsWith('어요') ? clean.slice(0, -2) : '' });
                });
            }

            for (let k = 0; k < forms.length; k++) {
                const { full, stem } = forms[k];
                addToMapList(index.exact, full, item);
                const fullSoft = toSoftFuzzyJamo(full, 12);
                if (fullSoft.length >= 3) {
                    addToMapList(index.softExact, fullSoft, item);
                }

                if (stem) {
                    addToMapList(index.stem, stem, item);
                    if (stem.length >= 2) {
                        const stemSoft = toSoftFuzzyJamo(stem, 12);
                        if (stemSoft.length >= 3) {
                            addToMapList(index.softStem, stemSoft, item);
                        }
                    }
                }
            }
        }
    }

    reverseConjugationCache.set(list, index);
    return index;
}

/**
 * Hanja-haku: ohittaa fuzzy-/jamo-haun.
 * Järjestys: lyhyempi hanja-sana ensin, sitten vasemmanpuoleisin osuma, sitten yleisyys (freq).
 */
function runHanjaSearch(list, query) {
    const hanjaQuery = extractHanja(query);
    if (!hanjaQuery) return [];

    const matches = [];
    for (let i = 0; i < list.length; i++) {
        const item = list[i];
        if (!item.hanja) continue;

        const idx = item.hanja.indexOf(hanjaQuery);
        if (idx !== -1) {
            matches.push({ item, idx });
        }
    }

    matches.sort((a, b) => {
        if (a.item.hanjaLen !== b.item.hanjaLen) {
            return a.item.hanjaLen - b.item.hanjaLen;
        }
        if (a.idx !== b.idx) {
            return a.idx - b.idx;
        }
        const fa = getFreqValue(a.item);
        const fb = getFreqValue(b.item);
        if (fb !== fa) {
            return fb - fa;
        }
        if (a.item.term.length !== b.item.term.length) {
            return a.item.term.length - b.item.term.length;
        }
        return a.item.term.localeCompare(b.item.term, 'ko');
    });

    return matches;
}

function getMatchScore(item, q, qJamo, currentMode, qIsChoseong = false) {
    const term = item.term.toLowerCase();
    const shortTrans = item.shortTrans.toLowerCase();
    const desc = item.desc.toLowerCase();
    const descExtra = item.descExtra.toLowerCase();
    const termJamo = item.jamo || '';
    const termChoseong = item.choseong || '';

    const keywords = shortTrans
        .split('/')
        .map(k => k.trim().replace(/^"|"$/g, ''))
        .filter(k => k.length > 0);

    let baseScore = 0;
    const wordBoundaryRegex = new RegExp(`(^|[\\s,.;:!?()/"'])${escapeRegExp(q)}($|[\\s,.;:!?()/"'])`, 'i');

    if (term === q) baseScore = 100;
    else if (keywords.some(k => k === q)) baseScore = 95;
    else if (qIsChoseong && termChoseong === q) baseScore = 90;
    else if (term.startsWith(q)) baseScore = 85;
    else if (keywords.some(k => k.startsWith(q))) baseScore = 80;
    else if (qIsChoseong && termChoseong.startsWith(q)) baseScore = 79;
    else if (qJamo && containsHangul(q) && termJamo.startsWith(qJamo)) {
        baseScore = 78;
    }
    else if (wordBoundaryRegex.test(shortTrans)) baseScore = 65;
    else if (term.includes(q)) baseScore = 50;
    else if (qIsChoseong && termChoseong.includes(q)) baseScore = 48;
    else if (qJamo && containsHangul(q) && termJamo.includes(qJamo)) {
        baseScore = 45;
    }
    else if (shortTrans.includes(q)) baseScore = 40;
    else if (wordBoundaryRegex.test(desc) || wordBoundaryRegex.test(descExtra)) baseScore = 30;
    else if (desc.includes(q) || descExtra.includes(q)) baseScore = 10;

    if (baseScore === 0) return 0;

    // K-pop-tilassa kerrotaan baseScore sadalla, jotta 0–99 freq-bonus ei ylitä osumaluokkien rajoja
    const finalScore = item.source === 'kpop'
        ? baseScore * 100 + getFreqBonus(item)
        : baseScore * 10 + getFreqBonus(item);

    if (isLayeredMode(currentMode) && item.source === currentMode) {
        return finalScore + 100000;
    }
    return finalScore;
}

function getFuzzyScore(item, qFuzzy, currentMode) {
    const termFuzzy = getCachedFuzzyJamo(item);
    if (!termFuzzy) return 0;

    let baseScore = 0;
    if (termFuzzy === qFuzzy) baseScore = 35;
    else if (termFuzzy.startsWith(qFuzzy)) baseScore = 25;
    else if (termFuzzy.includes(qFuzzy)) baseScore = 15;

    if (baseScore === 0) return 0;

    const finalScore = item.source === 'kpop'
        ? baseScore * 100 + getFreqBonus(item)
        : baseScore * 10 + getFreqBonus(item);

    if (isLayeredMode(currentMode) && item.source === currentMode) {
        return finalScore + 100000;
    }
    return finalScore;
}

function getFuzzyChoseongScore(item, qFuzzyChoseong, currentMode) {
    const termFuzzyCho = getCachedFuzzyChoseong(item);
    if (!termFuzzyCho) return 0;

    let baseScore = 0;
    if (termFuzzyCho === qFuzzyChoseong) baseScore = 35;
    else if (termFuzzyCho.startsWith(qFuzzyChoseong)) baseScore = 25;
    else if (termFuzzyCho.includes(qFuzzyChoseong)) baseScore = 15;

    if (baseScore === 0) return 0;

    const finalScore = item.source === 'kpop'
        ? baseScore * 100 + getFreqBonus(item)
        : baseScore * 10 + getFreqBonus(item);

    if (isLayeredMode(currentMode) && item.source === currentMode) {
        return finalScore + 100000;
    }
    return finalScore;
}

function sortMatches(matches) {
    matches.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        const fa = getFreqValue(a.item);
        const fb = getFreqValue(b.item);
        if (fb !== fa) return fb - fa;
        if (a.item.term.length !== b.item.term.length) {
            return a.item.term.length - b.item.term.length;
        }
        return a.item.term.localeCompare(b.item.term, 'ko');
    });
    return matches;
}

function setBestScore(map, key, score) {
    if (!key) return;
    if (!map.has(key) || score > map.get(key)) {
        map.set(key, score);
    }
}

function setBestItemScore(map, item, score) {
    if (!map.has(item) || score > map.get(item)) {
        map.set(item, score);
    }
}

function collectFallbackMatches(list, exactCandidates, softCandidates, revHits) {
    const resultScores = new Map();

    // Käänteisen taivutusindeksin osumat
    revHits.forEach((score, item) => {
        setBestItemScore(resultScores, item, score);
    });

    // Suorat ja pehmeät äänneavainosumat koko listasta
    const hasSoft = softCandidates.size > 0;
    for (let i = 0; i < list.length; i++) {
        const item = list[i];
        const exactScore = exactCandidates.get(item.term);
        if (exactScore !== undefined) {
            setBestItemScore(resultScores, item, exactScore);
            continue;
        }
        if (hasSoft && item.term.length >= 2) {
            const softKey = getCachedSoftFuzzyJamo(item);
            const softScore = softCandidates.get(softKey);
            if (softScore !== undefined) {
                setBestItemScore(resultScores, item, softScore);
            }
        }
    }

    const matches = [];
    resultScores.forEach((score, item) => {
        matches.push({ item, score, isFallback: true });
    });

    matches.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        const fa = getFreqValue(a.item);
        const fb = getFreqValue(b.item);
        if (fb !== fa) return fb - fa;
        if (a.item.term.length !== b.item.term.length) {
            return a.item.term.length - b.item.term.length;
        }
        return a.item.term.localeCompare(b.item.term, 'ko');
    });

    return matches.slice(0, MAX_FALLBACK_RESULTS);
}

/**
 * 3-portainen 0-osuman hangeul-varahaku.
 */
function runSuffixFallback(list, q, currentMode) {
    if (!containsHangul(q) || q.length < 2) {
        return { matches: [], fallbackQuery: null };
    }

    const revIndex = getReverseConjugationIndex(list);
    const exactCandidates = new Map();
    const softCandidates = new Map();
    const revHits = new Map();

    const addSoft = (word, score) => {
        if (!word || word.length < 2) return;
        const soft = toSoftFuzzyJamo(word, 12);
        if (soft.length >= 3) {
            setBestScore(softCandidates, soft, score);
        }
    };

    const exactRev = revIndex.exact.get(q);
    if (exactRev) {
        exactRev.forEach(item => setBestItemScore(revHits, item, 98));
    }
    const qSoft = toSoftFuzzyJamo(q, 12);
    if (qSoft.length >= 3) {
        const softRev = revIndex.softExact.get(qSoft);
        if (softRev) {
            softRev.forEach(item => setBestItemScore(revHits, item, 72));
        }
    }

    const qLast = decomposeChar(q[q.length - 1]);
    if (qLast && q.length >= 2 && (qLast.jong === 4 || qLast.jong === 16)) {
        const stripped = q.slice(0, -1) + composeChar(qLast.cho, qLast.jung, 0);
        setBestScore(exactCandidates, stripped + '다', 84);
        addSoft(stripped + '다', 64);
    }

    for (let i = 0; i < SUFFIX_RULES.length; i++) {
        const rule = SUFFIX_RULES[i];
        if (!q.endsWith(rule.suffix)) continue;

        const stem = q.slice(0, -rule.suffix.length);
        if (!stem) continue;

        const bonus = Math.min(rule.suffix.length, 5) * 0.2;

        const stemRev = revIndex.stem.get(stem);
        if (stemRev) {
            stemRev.forEach(item => setBestItemScore(revHits, item, 90 + bonus));
        }
        if (stem.length >= 2) {
            const stemSoft = toSoftFuzzyJamo(stem, 12);
            if (stemSoft.length >= 3) {
                const softStemRev = revIndex.softStem.get(stemSoft);
                if (softStemRev) {
                    softStemRev.forEach(item => setBestItemScore(revHits, item, 68 + bonus));
                }
            }
        }

        if (rule.type === 'noun') {
            setBestScore(exactCandidates, stem, 96 + bonus);
            addSoft(stem, 66 + bonus);
        } else if (rule.type === 'both') {
            setBestScore(exactCandidates, stem + '다', 95 + bonus);
            setBestScore(exactCandidates, stem, 94 + bonus);
            addSoft(stem + '다', 66 + bonus);
            addSoft(stem, 64 + bonus);
        } else {
            setBestScore(exactCandidates, stem + '다', 95 + bonus);
            setBestScore(exactCandidates, stem, 85 + bonus);
            addSoft(stem + '다', 68 + bonus);
        }

        const last = decomposeChar(stem[stem.length - 1]);
        if (!last) continue;

        if (rule.addB && last.jong === 0) {
            const withB = replaceLastJong(stem, 17);
            if (withB) {
                setBestScore(exactCandidates, withB + '다', 87 + bonus);
                addSoft(withB + '다', 67 + bonus);
            }
        }

        if (rule.allowStripB && last.jong === 17) {
            const withoutB = replaceLastJong(stem, 0);
            if (withoutB) setBestScore(exactCandidates, withoutB + '다', 84 + bonus);
        }
        if (rule.allowStripN && last.jong === 4) {
            const withoutN = replaceLastJong(stem, 0);
            if (withoutN) setBestScore(exactCandidates, withoutN + '다', 84 + bonus);
        }
        if (rule.allowStripL && last.jong === 8) {
            const withoutL = replaceLastJong(stem, 0);
            if (withoutL) setBestScore(exactCandidates, withoutL + '다', 84 + bonus);
        }

        if (rule.allowAddR && last.jong === 0) {
            const withR = replaceLastJong(stem, 8);
            if (withR) setBestScore(exactCandidates, withR + '다', 82 + bonus);
        }

        if (rule.isNasalTrigger) {
            if (last.jong === 16) {
                const asB = replaceLastJong(stem, 17);
                if (asB) {
                    setBestScore(exactCandidates, asB + '다', 88 + bonus);
                    addSoft(asB + '다', 68 + bonus);
                }
                const asD = replaceLastJong(stem, 7);
                if (asD) {
                    setBestScore(exactCandidates, asD + '다', 60 + bonus);
                    addSoft(asD + '다', 55 + bonus);
                }
            } else if (last.jong === 4) {
                const asD = replaceLastJong(stem, 7);
                if (asD) {
                    setBestScore(exactCandidates, asD + '다', 88 + bonus);
                    addSoft(asD + '다', 68 + bonus);
                }
                const asB = replaceLastJong(stem, 17);
                if (asB) {
                    setBestScore(exactCandidates, asB + '다', 60 + bonus);
                    addSoft(asB + '다', 55 + bonus);
                }
            } else if (last.jong === 21) {
                const asG = replaceLastJong(stem, 1);
                if (asG) {
                    setBestScore(exactCandidates, asG + '다', 88 + bonus);
                    addSoft(asG + '다', 68 + bonus);
                }
            }
        }
    }

    if (isLayeredMode(currentMode)) {
        const primaryOnly = [];
        const dictOnly = [];
        for (let i = 0; i < list.length; i++) {
            if (list[i].source === currentMode) primaryOnly.push(list[i]);
            else dictOnly.push(list[i]);
        }

        const primaryRev = new Map();
        const dictRev = new Map();
        revHits.forEach((score, item) => {
            if (item.source === currentMode) primaryRev.set(item, score);
            else dictRev.set(item, score);
        });

        const primaryRes = collectFallbackMatches(primaryOnly, exactCandidates, softCandidates, primaryRev);
        if (primaryRes.length > 0) {
            return { matches: primaryRes, fallbackQuery: primaryRes[0].item.term };
        }
        const dictRes = collectFallbackMatches(dictOnly, exactCandidates, softCandidates, dictRev);
        return {
            matches: dictRes,
            fallbackQuery: dictRes.length > 0 ? dictRes[0].item.term : null
        };
    }

    const matches = collectFallbackMatches(list, exactCandidates, softCandidates, revHits);
    return {
        matches,
        fallbackQuery: matches.length > 0 ? matches[0].item.term : null
    };
}

/**
 * Suorittaa haun ja palauttaa sekä osumat että mahdollisen 0-osuman varahaun tiedon.
 *
 * @returns {{ matches: Array, fallbackQuery: string|null }}
 */
function runSearchQueryWithMeta(list, rawQuery, currentMode) {
    const q = (rawQuery || '').trim().toLowerCase();
    if (!q) return { matches: [], fallbackQuery: null };

    // Sanakirjamoodissa hanja-haku ohittaa jamo- ja fuzzy-haun
    if (!isLayeredMode(currentMode) && containsHanja(q)) {
        return { matches: runHanjaSearch(list, q), fallbackQuery: null };
    }

    const qIsChoseong = isChoseongOnly(q);
    const qFuzzyChoseong = qIsChoseong ? toFuzzyChoseong(q) : '';
    const qJamo = decomposeToJamo(q, 8);
    const qFuzzy = toFuzzyJamo(q, 12);
    const canUseFuzzy = !qIsChoseong && containsHangul(q) && q.length >= 2 && qFuzzy.length >= 3;

    // Normaali sanakirjamoodi
    if (!isLayeredMode(currentMode)) {
        const matches = [];
        for (let i = 0; i < list.length; i++) {
            const item = list[i];
            const score = getMatchScore(item, q, qJamo, currentMode, qIsChoseong);
            if (score > 0) {
                matches.push({ item, score });
            }
        }
        sortMatches(matches);

        // Choseong-haku: jos tarkkoja osumia on <= 5, kokeillaan pehmeää choseong-varahakua
        if (qIsChoseong) {
            if (matches.length <= CHOSEONG_FUZZY_MAX_RESULTS && qFuzzyChoseong.length >= 1) {
                const seen = new Set(matches.map(m => m.item));
                let fuzzyChoMatches = [];
                for (let i = 0; i < list.length; i++) {
                    const item = list[i];
                    if (seen.has(item)) continue;
                    const score = getFuzzyChoseongScore(item, qFuzzyChoseong, currentMode);
                    if (score > 0) {
                        fuzzyChoMatches.push({ item, score, isFuzzy: true });
                    }
                }
                sortMatches(fuzzyChoMatches);
                fuzzyChoMatches = fuzzyChoMatches.slice(0, MAX_FUZZY_RESULTS);
                return { matches: [...matches, ...fuzzyChoMatches], fallbackQuery: null };
            }
            return { matches, fallbackQuery: null };
        }

        if (matches.length >= FUZZY_MIN_NORMAL_RESULTS) {
            return { matches, fallbackQuery: null };
        }

        let fuzzyMatches = [];
        if (canUseFuzzy) {
            const seen = new Set(matches.map(m => m.item));
            for (let i = 0; i < list.length; i++) {
                const item = list[i];
                if (seen.has(item)) continue;

                const score = getFuzzyScore(item, qFuzzy, currentMode);
                if (score > 0) {
                    fuzzyMatches.push({ item, score, isFuzzy: true });
                }
            }
            sortMatches(fuzzyMatches);
            fuzzyMatches = fuzzyMatches.slice(0, MAX_FUZZY_RESULTS);
        }

        const combined = [...matches, ...fuzzyMatches];
        if (combined.length > 0) {
            return { matches: combined, fallbackQuery: null };
        }

        // 0 osumaa -> 3-portainen hangeul-varahaku
        return runSuffixFallback(list, q, currentMode);
    }

    // 1. Kerrostettu moodi ('food' tai 'kpop'): normaali haku ensisijaisesta sanastosta
    const primaryMatches = [];
    for (let i = 0; i < list.length; i++) {
        const item = list[i];
        if (item.source === currentMode) {
            const score = getMatchScore(item, q, qJamo, currentMode, qIsChoseong);
            if (score > 0) {
                primaryMatches.push({ item, score });
            }
        }
    }

    sortMatches(primaryMatches);

    if (primaryMatches.length >= FUZZY_MIN_NORMAL_RESULTS) {
        return { matches: primaryMatches, fallbackQuery: null };
    }

    // 2. Äänneavain- / choseong-varahaku ENSIN ensisijaisesta sanastosta
    const seen = new Set(primaryMatches.map(m => m.item));
    let topFuzzyPrimary = [];

    if (qIsChoseong && primaryMatches.length <= CHOSEONG_FUZZY_MAX_RESULTS && qFuzzyChoseong.length >= 1) {
        const fuzzyChoPrimary = [];
        for (let i = 0; i < list.length; i++) {
            const item = list[i];
            if (item.source !== currentMode || seen.has(item)) continue;

            const score = getFuzzyChoseongScore(item, qFuzzyChoseong, currentMode);
            if (score > 0) {
                fuzzyChoPrimary.push({ item, score, isFuzzy: true });
                seen.add(item);
            }
        }
        sortMatches(fuzzyChoPrimary);
        topFuzzyPrimary = fuzzyChoPrimary.slice(0, MAX_FUZZY_RESULTS);
    } else if (canUseFuzzy) {
        const fuzzyPrimaryMatches = [];
        for (let i = 0; i < list.length; i++) {
            const item = list[i];
            if (item.source !== currentMode || seen.has(item)) continue;

            const score = getFuzzyScore(item, qFuzzy, currentMode);
            if (score > 0) {
                fuzzyPrimaryMatches.push({ item, score, isFuzzy: true });
                seen.add(item);
            }
        }
        sortMatches(fuzzyPrimaryMatches);
        topFuzzyPrimary = fuzzyPrimaryMatches.slice(0, MAX_FUZZY_RESULTS);
    }

    if (primaryMatches.length + topFuzzyPrimary.length >= FUZZY_MIN_NORMAL_RESULTS) {
        return { matches: [...primaryMatches, ...topFuzzyPrimary], fallbackQuery: null };
    }

    // 3. Normaali sanakirjahaku varalta (top 20)
    const dictMatches = [];
    for (let i = 0; i < list.length; i++) {
        const item = list[i];
        if (item.source === 'dict') {
            const score = getMatchScore(item, q, qJamo, currentMode, qIsChoseong);
            if (score > 0) {
                dictMatches.push({ item, score });
                seen.add(item);
            }
        }
    }

    sortMatches(dictMatches);
    const topDictMatches = dictMatches.slice(0, MAX_DICT_FALLBACK_RESULTS);

    if (primaryMatches.length + topFuzzyPrimary.length + topDictMatches.length >= FUZZY_MIN_NORMAL_RESULTS) {
        return {
            matches: [...primaryMatches, ...topFuzzyPrimary, ...topDictMatches],
            fallbackQuery: null
        };
    }

    // 4. Sanakirjan äänneavain- / choseong-varahakuosumat (top 20)
    let topFuzzyDict = [];
    if (qIsChoseong && (primaryMatches.length + dictMatches.length) <= CHOSEONG_FUZZY_MAX_RESULTS && qFuzzyChoseong.length >= 1) {
        const fuzzyChoDict = [];
        for (let i = 0; i < list.length; i++) {
            const item = list[i];
            if (item.source !== 'dict' || seen.has(item)) continue;

            const score = getFuzzyChoseongScore(item, qFuzzyChoseong, currentMode);
            if (score > 0) {
                fuzzyChoDict.push({ item, score, isFuzzy: true });
            }
        }
        sortMatches(fuzzyChoDict);
        topFuzzyDict = fuzzyChoDict.slice(0, MAX_FUZZY_RESULTS);
    } else if (canUseFuzzy) {
        const fuzzyDictMatches = [];
        for (let i = 0; i < list.length; i++) {
            const item = list[i];
            if (item.source !== 'dict' || seen.has(item)) continue;

            const score = getFuzzyScore(item, qFuzzy, currentMode);
            if (score > 0) {
                fuzzyDictMatches.push({ item, score, isFuzzy: true });
            }
        }
        sortMatches(fuzzyDictMatches);
        topFuzzyDict = fuzzyDictMatches.slice(0, MAX_FUZZY_RESULTS);
    }

    const combined = [...primaryMatches, ...topFuzzyPrimary, ...topDictMatches, ...topFuzzyDict];
    if (combined.length > 0) {
        return { matches: combined, fallbackQuery: null };
    }

    if (qIsChoseong) {
        return { matches: [], fallbackQuery: null };
    }
    return runSuffixFallback(list, q, currentMode);
}

/**
 * Yhteensopivuusfunktio: palauttaa pelkän osumalistan.
 */
function runSearchQuery(list, rawQuery, currentMode) {
    return runSearchQueryWithMeta(list, rawQuery, currentMode).matches;
}