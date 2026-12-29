/**
 * Korean sanaluokkakäännökset, suomenkielinen ääntämisohje ja 해요체-taivutus.
 */

// Sanaluokkien käännöstaulukko (englanti -> suomi)
const POS_MAP = {
    'adjective': 'Adjektiivi',
    'affix': 'Liite',
    'noun': 'Substantiivi',
    'verb': 'Verbi',
    'adverb': 'Adverbi',
    'numeral': 'Numeraali',
    'determiner': 'Määrite',
    'bound noun': 'Epäitsenäinen substantiivi',
    'postpositional particle': 'Partikkeli',
    'interjection': 'Huudahdussana',
    'auxiliary verb': 'Apuverbi',
    'auxiliary adjective': 'Apuadjektiivi',
    'pronoun': 'Pronomini',
    'ending of a word': 'Sanapääte',
    'none': ''
};

function translatePos(rawPos) {
    if (!rawPos) return '';
    const key = rawPos.trim().toLowerCase();
    if (Object.prototype.hasOwnProperty.call(POS_MAP, key)) {
        return POS_MAP[key];
    }
    return rawPos.trim();
}

/**
 * Generoi korean sanalle karkean suomenkielisen ääntämisohjeen (KISS-versio).
 * Esim. "한국어" -> "han-gu-go", "김치" -> "kim-tši"
 */
function toFinnishPronunciation(term) {
    const clean = (term || '').trim();
    if (!clean) return null;

    const HANGUL_START = 0xAC00;
    const HANGUL_END = 0xD7A3;

    const CHO_MAP = [
        'k', 'kk', 'n', 't', 'tt', 'r', 'm', 'p', 'pp', 's',
        'ss', '', 'tš', 'ttš', 'tšh', 'kh', 'th', 'ph', 'h'
    ];
    const CHO_VOICED_MAP = [
        'g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's',
        'ss', '', 'dž', 'ttš', 'tšh', 'kh', 'th', 'ph', 'h'
    ];
    const JUNG_MAP = [
        'a', 'e', 'ja', 'je', 'o', 'e', 'jo', 'je', 'o', 'wa',
        'we', 'we', 'jo', 'u', 'wo', 'we', 'wi', 'ju', 'y', 'yi', 'i'
    ];
    const JONG_MAP = [
        '', 'k', 'k', 'k', 'n', 'n', 'n', 't', 'l', 'k',
        'm', 'p', 'l', 'l', 'p', 'l', 'm', 'p', 'p', 't',
        't', 'ng', 't', 't', 'k', 't', 'p', 't'
    ];

    let hasHangul = false;
    const syllables = [];

    for (let i = 0; i < clean.length; i++) {
        const code = clean.charCodeAt(i);
        if (code < HANGUL_START || code > HANGUL_END) {
            syllables.push({ raw: clean[i] });
            continue;
        }
        hasHangul = true;
        const offset = code - HANGUL_START;
        syllables.push({
            cho: Math.floor(offset / (28 * 21)),
            jung: Math.floor((offset / 28) % 21),
            jong: offset % 28
        });
    }

    if (!hasHangul) return null;

    for (let i = 0; i < syllables.length - 1; i++) {
        const curr = syllables[i];
        const next = syllables[i + 1];
        if (!curr.raw && !next.raw && curr.jong > 0 && curr.jong !== 21 && next.cho === 11) {
            const jongToCho = {
                1: 0, 4: 2, 7: 3, 8: 5, 16: 6, 17: 7,
                19: 9, 22: 12, 23: 14, 24: 15, 25: 16, 26: 17
            };
            if (jongToCho[curr.jong] !== undefined) {
                next.cho = jongToCho[curr.jong];
                curr.jong = 0;
            }
        }
    }

    const parts = [];
    for (let i = 0; i < syllables.length; i++) {
        const s = syllables[i];
        if (s.raw) {
            parts.push(s.raw);
            continue;
        }

        const isBetweenVowels = (i > 0 && !syllables[i - 1].raw && syllables[i - 1].jong === 0);
        const choStr = isBetweenVowels ? CHO_VOICED_MAP[s.cho] : CHO_MAP[s.cho];
        const jungStr = JUNG_MAP[s.jung];
        const jongStr = JONG_MAP[s.jong];

        parts.push(choStr + jungStr + jongStr);
    }

    return parts.join('-').replace(/\s*-\s*/g, ' ');
}

/**
 * Taivuttaa korealaisen verbin tai adjektiivin kohteliaaseen arkikieleen (해요체).
 */
function conjugateKorean(term, rawPos) {
    const pos = (rawPos || '').trim().toLowerCase();
    const isConjugatable = (
        pos === 'verb' ||
        pos === 'adjective' ||
        pos === 'auxiliary verb' ||
        pos === 'auxiliary adjective'
    );

    if (!isConjugatable) return null;

    const clean = (term || '').trim();
    if (!clean.endsWith('다') || clean.length < 2) return null;

    const stem = clean.slice(0, -1);

    switch (clean) {
        case '이다':   return { present: '이에요 / 예요', past: '이었어요 / 였어요' };
        case '아니다': return { present: '아니에요',       past: '아니었어요' };
        case '듣다':   return { present: '들어요',         past: '들었어요' };
        case '걷다':   return { present: '걸어요',         past: '걸었어요' };
        case '묻다':   return { present: '물어요',         past: '물었어요' };
        case '돕다':   return { present: '도와요',         past: '도왔어요' };
        case '곱다':   return { present: '고와요',         past: '고왔어요' };
        case '그렇다': return { present: '그래요',         past: '그랬어요' };
        case '어떻다': return { present: '어때요',         past: '어땠어요' };
        case '이렇다': return { present: '이래요',         past: '이랬어요' };
        case '저렇다': return { present: '저래요',         past: '저랬어요' };
    }

    if (stem.endsWith('하')) {
        const prefix = stem.slice(0, -1);
        return {
            present: prefix + '해요',
            past: prefix + '했어요'
        };
    }

    const lastChar = stem[stem.length - 1];
    const code = lastChar.charCodeAt(0);
    const HANGUL_START = 0xAC00;
    const HANGUL_END = 0xD7A3;

    if (code < HANGUL_START || code > HANGUL_END) return null;

    const offset = code - HANGUL_START;
    const jong = offset % 28;
    const jung = Math.floor((offset / 28) % 21);
    const cho  = Math.floor(offset / (28 * 21));
    const prefix = stem.slice(0, -1);
    const isBrightVowel = (jung === 0 || jung === 8);

    if (jong === 17) {
        const regularB = ['입다', '잡다', '좁다', '씹다', '접다'];
        if (!regularB.includes(clean)) {
            const withoutBatchim = String.fromCharCode(HANGUL_START + (cho * 21 + jung) * 28);
            return {
                present: prefix + withoutBatchim + '워요',
                past: prefix + withoutBatchim + '웠어요'
            };
        }
    }

    if (lastChar === '르' && prefix.length > 0) {
        const prevChar = prefix[prefix.length - 1];
        const prevCode = prevChar.charCodeAt(0);
        if (prevCode >= HANGUL_START && prevCode <= HANGUL_END) {
            const prevOffset = prevCode - HANGUL_START;
            const prevJong = prevOffset % 28;
            const prevJung = Math.floor((prevOffset / 28) % 21);

            if (prevJong === 0) {
                const prevWithR = String.fromCharCode(prevCode + 8);
                const beforePrev = prefix.slice(0, -1);
                const prevIsBright = (prevJung === 0 || prevJung === 8);

                if (prevIsBright) {
                    return {
                        present: beforePrev + prevWithR + '라요',
                        past: beforePrev + prevWithR + '랐어요'
                    };
                } else {
                    return {
                        present: beforePrev + prevWithR + '러요',
                        past: beforePrev + prevWithR + '렀어요'
                    };
                }
            }
        }
    }

    if (jung === 18 && jong === 0) {
        let useBright = false;

        if (prefix.length > 0) {
            const prevCode = prefix[prefix.length - 1].charCodeAt(0);
            if (prevCode >= HANGUL_START && prevCode <= HANGUL_END) {
                const prevJung = Math.floor(((prevCode - HANGUL_START) / 28) % 21);
                if (prevJung === 0 || prevJung === 8) {
                    useBright = true;
                }
            }
        }

        const newJung = useBright ? 0 : 4;
        const merged = String.fromCharCode(HANGUL_START + (cho * 21 + newJung) * 28);
        const pastChar = String.fromCharCode(HANGUL_START + (cho * 21 + newJung) * 28 + 20);

        return {
            present: prefix + merged + '요',
            past: prefix + pastChar + '어요'
        };
    }

    if (jong === 0) {
        if (jung === 0 || jung === 4 || jung === 1 || jung === 5) {
            const pastChar = String.fromCharCode(code + 20);
            return { present: stem + '요', past: prefix + pastChar + '어요' };
        }
        if (jung === 8) {
            const merged = String.fromCharCode(HANGUL_START + (cho * 21 + 9) * 28);
            const pastChar = String.fromCharCode(HANGUL_START + (cho * 21 + 9) * 28 + 20);
            return { present: prefix + merged + '요', past: prefix + pastChar + '어요' };
        }
        if (jung === 13) {
            const merged = String.fromCharCode(HANGUL_START + (cho * 21 + 14) * 28);
            const pastChar = String.fromCharCode(HANGUL_START + (cho * 21 + 14) * 28 + 20);
            return { present: prefix + merged + '요', past: prefix + pastChar + '어요' };
        }
        if (jung === 20) {
            const merged = String.fromCharCode(HANGUL_START + (cho * 21 + 6) * 28);
            const pastChar = String.fromCharCode(HANGUL_START + (cho * 21 + 6) * 28 + 20);
            return { present: prefix + merged + '요', past: prefix + pastChar + '어요' };
        }
    }

    if (isBrightVowel) {
        return {
            present: stem + '아요',
            past: stem + '았어요'
        };
    } else {
        return {
            present: stem + '어요',
            past: stem + '었어요'
        };
    }
}