/**
 * Hangeul-jamo -hakumoottori ja pisteytys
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
 * Ravintola-moodissa ('food') sanakirjahaku aktivoidaan vain jos ruokalajiosumia
 * on alle 10, ja silloinkin sanakirjasta otetaan enintään 20 parasta tulosta.
 *
 * @param {Array}  list        - Hakulista
 * @param {string} rawQuery    - Käyttäjän syöttämä hakusana
 * @param {string} currentMode - 'dict' tai 'food'
 * @returns {Array}            - [{ item, score }, ...] järjestettynä
 */
function runSearchQuery(list, rawQuery, currentMode) {
    const q = (rawQuery || '').trim().toLowerCase();
    if (!q) return [];

    const qJamo = decomposeToJamo(q, 8);

    // Normaali sanakirjamoodi: haetaan koko listasta
    if (currentMode !== 'food') {
        const matches = [];
        for (let i = 0; i < list.length; i++) {
            const item = list[i];
            const score = getMatchScore(item, q, qJamo, currentMode);
            if (score > 0) {
                matches.push({ item, score });
            }
        }
        return sortMatches(matches);
    }

    // Ravintolamoodi ('food'): haetaan ensin vain ravintolasanastosta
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

    // Jos ravintolaosumia on 10 tai enemmän, ei haeta sanakirjasta lainkaan
    if (foodMatches.length >= 10) {
        return foodMatches;
    }

    // Jos alle 10, haetaan sanakirjasta ja otetaan vain top 20 tulosta
    const dictMatches = [];
    for (let i = 0; i < list.length; i++) {
        const item = list[i];
        if (item.source === 'dict') {
            const score = getMatchScore(item, q, qJamo, currentMode);
            if (score > 0) {
                dictMatches.push({ item, score });
            }
        }
    }

    sortMatches(dictMatches);
    const topDictMatches = dictMatches.slice(0, 20);

    return [...foodMatches, ...topDictMatches];
}