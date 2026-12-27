/**
 * Hangeul-jamo -hakumoottori, pisteytys ja äänneavain-varahaku (Taso 1 + 2)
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

const FUZZY_MIN_NORMAL_RESULTS = 10;
const MAX_DICT_FALLBACK_RESULTS = 20;
const MAX_FUZZY_RESULTS = 20;

// Tallentaa lasketut äänneavaimet kertaalleen muistiin (ei vaadi muutoksia app.js:ään)
const fuzzyJamoCache = new WeakMap();

/**
 * Purkaa korean sanan (enintään maxSyllables tavua) yksittäisiksi jamoiksi.
 * Esim. "김치" -> "ㄱㅣㅁㅊㅣ", "한국어" -> "ㅎㅏㄴㄱㅜㄱㅇㅓ"
 *
 * @param {string} text         - Purettava teksti
 * @param {number} maxSyllables - Montako merkkiä/tavua puretaan (oletus 8)
 * @returns {string}            - Purettu jamo-merkkijono
 */
function decomposeToJamo(text, maxSyllables = 8) {
    if (!text) return '';
    const slice = text.slice(0, maxSyllables);
    let result = '';

    for (let i = 0; i < slice.length; i++) {
        const code = slice.charCodeAt(i);
        if (code >= JAMO_HANGUL_START && code <= JAMO_HANGUL_END) {
            const offset = code - JAMO_HANGUL_START;
            const jong = offset % 28;
            const jung = Math.floor((offset / 28) % 21);
            const cho  = Math.floor(offset / (28 * 21));

            result += JAMO_CHO[cho] + JAMO_JUNG[jung] + JAMO_JONG[jong];
        } else {
            // Säilytetään sellaisenaan myös yksittäiset jamot (esim. ㄱ, ㅏ) ja muut merkit
            result += slice[i];
        }
    }
    return result;
}

/**
 * Muuntaa korean sanan kanoniseksi äänneavaimeksi (Taso 1 + Taso 2).
 * Esim. "떡볶이", "떡뽀끼" ja "떡뽀기" -> "ㄷㅗㄱㅂㅗㄱㅣ"
 *
 * @param {string} text         - Muunnettava teksti
 * @param {number} maxSyllables - Enimmäismäärä merkkejä ilman välilyöntejä (oletus 12)
 * @returns {string}            - Normalisoitu äänneavain
 */
function toFuzzyJamo(text, maxSyllables = 12) {
    if (!text) return '';
    let result = '';
    let count = 0;

    for (let i = 0; i < text.length && count < maxSyllables; i++) {
        const ch = text[i];
        if (/\s/.test(ch)) continue;

        const code = ch.charCodeAt(0);
        if (code >= JAMO_HANGUL_START && code <= JAMO_HANGUL_END) {
            const offset = code - JAMO_HANGUL_START;
            const jong = offset % 28;
            const jung = Math.floor((offset / 28) % 21);
            const cho  = Math.floor(offset / (28 * 21));

            const c = JAMO_CHO[cho];
            const j = JAMO_JUNG[jung];
            const f = JAMO_JONG[jong];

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
 * Palauttaa sanan välimuistitetun äänneavaimen.
 */
function getCachedFuzzyJamo(item) {
    if (fuzzyJamoCache.has(item)) {
        return fuzzyJamoCache.get(item);
    }
    const key = toFuzzyJamo((item.term || '').toLowerCase(), 12);
    fuzzyJamoCache.set(item, key);
    return key;
}

/**
 * Tarkistaa, sisältääkö teksti yhtään hangeul-tavua tai -jamoa.
 */
function containsHangul(text) {
    return /[\u1100-\u11FF\u3130-\u318F\uAC00-\uD7A3]/.test(text);
}

/**
 * Escapoi erikoismerkit RegExp:iä varten.
 */
function escapeRegExp(string) {
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Laskee osumapisteet yhdelle sanalle.
 * Yhdistää tarkan tekstihaun ja älykkään jamo-haun.
 *
 * @param {object} item        - Sanakirjan/ravintolasanaston alkio (sisältää .jamo -kentän)
 * @param {string} q           - Pieniksi kirjaimiksi muutettu hakusana
 * @param {string} qJamo       - Jamoiksi purettu hakusana
 * @param {string} currentMode - 'dict' tai 'food'
 * @returns {number}           - Pisteet (0 = ei osumaa)
 */
function getMatchScore(item, q, qJamo, currentMode) {
    const term = item.term.toLowerCase();
    const shortTrans = item.shortTrans.toLowerCase();
    const desc = item.desc.toLowerCase();
    const descExtra = item.descExtra.toLowerCase();
    const termJamo = item.jamo || '';

    const keywords = shortTrans
        .split('/')
        .map(k => k.trim().replace(/^"|"$/g, ''))
        .filter(k => k.length > 0);

    let baseScore = 0;
    const wordBoundaryRegex = new RegExp(`(^|[\\s,.;:!?()/"'])${escapeRegExp(q)}($|[\\s,.;:!?()/"'])`, 'i');

    // 1. Suorat osumat termistä ja käännöksestä
    if (term === q) baseScore = 100;
    else if (keywords.some(k => k === q)) baseScore = 95;
    else if (term.startsWith(q)) baseScore = 85;
    else if (keywords.some(k => k.startsWith(q))) baseScore = 80;
    else if (qJamo && containsHangul(q) && termJamo.startsWith(qJamo)) {
        // Älykäs alkuosuma jamoilla (esim. "김ㅊ" tai "한ㄱ" löytää "김치", "한국어")
        baseScore = 78;
    }
    else if (wordBoundaryRegex.test(shortTrans)) baseScore = 65;
    else if (term.includes(q)) baseScore = 50;
    else if (qJamo && containsHangul(q) && termJamo.includes(qJamo)) {
        // Älykäs osuma keskeltä sanaa jamoilla
        baseScore = 45;
    }
    else if (shortTrans.includes(q)) baseScore = 40;
    else if (wordBoundaryRegex.test(desc) || wordBoundaryRegex.test(descExtra)) baseScore = 30;
    else if (desc.includes(q) || descExtra.includes(q)) baseScore = 10;

    if (baseScore === 0) return 0;

    if (currentMode === 'food' && item.source === 'food') {
        return baseScore + 1000;
    }
    return baseScore;
}

/**
 * Laskee äänneavain-varahaun osumapisteet yhdelle sanalle.
 */
function getFuzzyScore(item, qFuzzy, currentMode) {
    const termFuzzy = getCachedFuzzyJamo(item);
    if (!termFuzzy) return 0;

    let baseScore = 0;
    if (termFuzzy === qFuzzy) baseScore = 35;
    else if (termFuzzy.startsWith(qFuzzy)) baseScore = 25;
    else if (termFuzzy.includes(qFuzzy)) baseScore = 15;

    if (baseScore === 0) return 0;

    if (currentMode === 'food' && item.source === 'food') {
        return baseScore + 1000;
    }
    return baseScore;
}

/**
 * Järjestää osumat ensin relevanssin, sitten korean aakkosjärjestyksen mukaan.
 */
function sortMatches(matches) {
    matches.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return a.item.term.localeCompare(b.item.term, 'ko');
    });
    return matches;
}

/**
 * Suorittaa haun annetusta listasta ja palauttaa järjestetyn tuloslistan.
 * - Ravintola-moodissa ('food'):
 *   1) Normaali ravintolahaku
 *   2) Jos alle 10 osumaa, äänneavain-varahaku ravintolasta (ennen sanakirjaa)
 *   3) Jos edelleen alle 10, normaali sanakirjahaku (top 20)
 *   4) Jos edelleen alle 10, äänneavain-varahaku sanakirjasta (top 20)
 * - Sanakirja-moodissa ('dict'):
 *   Normaali haku; jos alle 10 osumaa, äänneavain-varahaku (top 20).
 *
 * @param {Array}  list        - Hakulista
 * @param {string} rawQuery    - Käyttäjän syöttämä hakusana
 * @param {string} currentMode - 'dict' tai 'food'
 * @returns {Array}            - [{ item, score, isFuzzy? }, ...] järjestettynä
 */
function runSearchQuery(list, rawQuery, currentMode) {
    const q = (rawQuery || '').trim().toLowerCase();
    if (!q) return [];

    const qJamo = decomposeToJamo(q, 8);
    const qFuzzy = toFuzzyJamo(q, 12);
    const canUseFuzzy = containsHangul(q) && q.length >= 2 && qFuzzy.length >= 3;

    // Normaali sanakirjamoodi: haetaan ensin koko listasta
    if (currentMode !== 'food') {
        const matches = [];
        for (let i = 0; i < list.length; i++) {
            const item = list[i];
            const score = getMatchScore(item, q, qJamo, currentMode);
            if (score > 0) {
                matches.push({ item, score });
            }
        }
        sortMatches(matches);

        if (matches.length >= FUZZY_MIN_NORMAL_RESULTS || !canUseFuzzy) {
            return matches;
        }

        const seen = new Set(matches.map(m => m.item));
        const fuzzyMatches = [];
        for (let i = 0; i < list.length; i++) {
            const item = list[i];
            if (seen.has(item)) continue;

            const score = getFuzzyScore(item, qFuzzy, currentMode);
            if (score > 0) {
                fuzzyMatches.push({ item, score, isFuzzy: true });
            }
        }
        sortMatches(fuzzyMatches);

        return [...matches, ...fuzzyMatches.slice(0, MAX_FUZZY_RESULTS)];
    }

    // 1. Ravintolamoodi ('food'): normaali haku ravintolasanastosta
    const foodMatches = [];
    for (let i = 0; i < list.length; i++) {
        const item = list[i];
        if (item.source === 'food') {
            const score = getMatchScore(item, q, qJamo, currentMode);
            if (score > 0) {
                foodMatches.push({ item, score });
            }
        }
    }

    sortMatches(foodMatches);

    if (foodMatches.length >= FUZZY_MIN_NORMAL_RESULTS) {
        return foodMatches;
    }

    // 2. Jos alle 10 osumaa, äänneavain-varahaku ENSIN ravintolasanastosta
    //    (jottei sanakirjan 10+ osumaa estä esim. "지개" -> "찌개")
    const seen = new Set(foodMatches.map(m => m.item));
    let topFuzzyFood = [];

    if (canUseFuzzy) {
        const fuzzyFoodMatches = [];
        for (let i = 0; i < list.length; i++) {
            const item = list[i];
            if (item.source !== 'food' || seen.has(item)) continue;

            const score = getFuzzyScore(item, qFuzzy, currentMode);
            if (score > 0) {
                fuzzyFoodMatches.push({ item, score, isFuzzy: true });
                seen.add(item);
            }
        }
        sortMatches(fuzzyFoodMatches);
        topFuzzyFood = fuzzyFoodMatches.slice(0, MAX_FUZZY_RESULTS);
    }

    if (foodMatches.length + topFuzzyFood.length >= FUZZY_MIN_NORMAL_RESULTS) {
        return [...foodMatches, ...topFuzzyFood];
    }

    // 3. Jos ravintolasta (normaali + äänneavain) edelleen alle 10, haetaan sanakirjasta (top 20)
    const dictMatches = [];
    for (let i = 0; i < list.length; i++) {
        const item = list[i];
        if (item.source === 'dict') {
            const score = getMatchScore(item, q, qJamo, currentMode);
            if (score > 0) {
                dictMatches.push({ item, score });
                seen.add(item);
            }
        }
    }

    sortMatches(dictMatches);
    const topDictMatches = dictMatches.slice(0, MAX_DICT_FALLBACK_RESULTS);

    if (foodMatches.length + topFuzzyFood.length + topDictMatches.length >= FUZZY_MIN_NORMAL_RESULTS) {
        return [...foodMatches, ...topFuzzyFood, ...topDictMatches];
    }

    // 4. Viimeisenä varahakuna sanakirjan äänneavainosumat (top 20)
    let topFuzzyDict = [];
    if (canUseFuzzy) {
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

    return [...foodMatches, ...topFuzzyFood, ...topDictMatches, ...topFuzzyDict];
}