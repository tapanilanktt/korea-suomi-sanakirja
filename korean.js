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
 * Generoi korean sanalle suomenkielisen ääntämisohjeen ilman tavuvälejä.
 * Sisältää keskeiset A1–A2-äänimuunnokset.
 */
function applyKoreanPronunciationRules(term) {
    const clean = (term || '').trim();
    if (!clean) return null;

    const HANGUL_START = 0xAC00;
    const HANGUL_END = 0xD7A3;

    let hasHangul = false;
    const syllables = [];

    for (let i = 0; i < clean.length; i++) {
        const ch = clean[i];
        const code = ch.charCodeAt(0);
        if (code < HANGUL_START || code > HANGUL_END) {
            syllables.push({ raw: ch });
            continue;
        }
        hasHangul = true;
        const offset = code - HANGUL_START;
        syllables.push({
            orig: ch,
            cho: Math.floor(offset / (28 * 21)),
            jung: Math.floor((offset / 28) % 21),
            jong: offset % 28,
            triggerTense: false,
            forceNeutral: false
        });
    }

    if (!hasHangul) return null;

    // 0. Yleiset A1-poikkeukset: 맛없/멋없 -> neutralisoidaan ennen siirtosääntöä (마덥/머덥)
    for (let i = 0; i < syllables.length - 1; i++) {
        const curr = syllables[i];
        const next = syllables[i + 1];
        if (curr.raw || next.raw) continue;
        if ((curr.orig === '맛' || curr.orig === '멋') && next.orig === '없') {
            curr.forceNeutral = true;
        }
    }

    // 1. Palatalisaatio (구개음화): ㄷ/ㅌ/ㄾ + 이/히/여/혀 -> ㅈ/ㅊ
    for (let i = 0; i < syllables.length - 1; i++) {
        const curr = syllables[i];
        const next = syllables[i + 1];
        if (curr.raw || next.raw) continue;
        if (
            (curr.jong === 7 || curr.jong === 25 || curr.jong === 13) &&
            (next.cho === 11 || next.cho === 18) &&
            (next.jung === 20 || next.jung === 6)
        ) {
            if (curr.jong === 13) {
                curr.jong = 8; // ㄾ -> ㄹ + ㅊ
                next.cho = 14;
            } else if (curr.jong === 7 && next.cho === 11) {
                curr.jong = 0;
                next.cho = 12; // ㄷ + 이/여 -> 지/져
            } else {
                curr.jong = 0;
                next.cho = 14; // ㄷ+히/혀, ㅌ+이/히/여/혀 -> 치/쳐
            }
        }
    }

    // 2. ㅎ-kato ennen vokaalia (ㅎ 탈락): ㅎ/ㄶ/ㅀ + ㅇ
    for (let i = 0; i < syllables.length - 1; i++) {
        const curr = syllables[i];
        const next = syllables[i + 1];
        if (curr.raw || next.raw) continue;
        if (next.cho === 11) {
            if (curr.jong === 27) curr.jong = 0;      // 좋아 -> 조아
            else if (curr.jong === 6) curr.jong = 4;  // 많아 -> 마나
            else if (curr.jong === 15) curr.jong = 8; // 싫어 -> 시러
        }
    }

    // 3. Aspiraatio (거센소리되기) + ㅎ+ㅅ -> ㅆ
    for (let i = 0; i < syllables.length - 1; i++) {
        const curr = syllables[i];
        const next = syllables[i + 1];
        if (curr.raw || next.raw) continue;

        // ㅎ/ㄶ/ㅀ + ㄱ/ㄷ/ㅈ/ㅅ
        if (curr.jong === 27 || curr.jong === 6 || curr.jong === 15) {
            const aspMap = { 0: 15, 3: 16, 12: 14, 9: 10 }; // ㄱ->ㅋ, ㄷ->ㅌ, ㅈ->ㅊ, ㅅ->ㅆ
            if (aspMap[next.cho] !== undefined) {
                next.cho = aspMap[next.cho];
                if (curr.jong === 27) curr.jong = 0;
                else if (curr.jong === 6) curr.jong = 4;
                else if (curr.jong === 15) curr.jong = 8;
                continue;
            }
        }

        // Loppukonsonantti + ㅎ (esim. 축하, 입학, 따뜻하다, 복잡하다, 넓히다, 밝히다)
        if (next.cho === 18) {
            if (curr.jong === 1 || curr.jong === 2 || curr.jong === 24 || curr.jong === 3) {
                curr.jong = 0;
                next.cho = 15; // ㅋ
            } else if (curr.jong === 9) {
                curr.jong = 8;
                next.cho = 15; // ㄺ + ㅎ -> ㄹ + ㅋ
            } else if (curr.jong === 7 || curr.jong === 19 || curr.jong === 20 || curr.jong === 25) {
                curr.jong = 0;
                next.cho = 16; // ㅌ
            } else if (curr.jong === 13) {
                curr.jong = 8;
                next.cho = 16; // ㄾ + ㅎ -> ㄹ + ㅌ
            } else if (curr.jong === 22 || curr.jong === 23) {
                curr.jong = 0;
                next.cho = 14; // ㅊ
            } else if (curr.jong === 5) {
                curr.jong = 4;
                next.cho = 14; // ㄵ + ㅎ -> ㄴ + ㅊ
            } else if (curr.jong === 17 || curr.jong === 26 || curr.jong === 18) {
                curr.jong = 0;
                next.cho = 17; // ㅍ
            } else if (curr.jong === 11 || curr.jong === 14) {
                curr.jong = 8;
                next.cho = 17; // ㄼ/ㄿ + ㅎ -> ㄹ + ㅍ
            } else if (curr.jong === 27) {
                curr.jong = 0;
            }
        }
    }

    // 4. Siirtosääntö (연음법칙): yksinkertaiset ja kaksoiskonsonantti-batchimit
    const SINGLE_LIAISON = {
        1: 0, 2: 1, 4: 2, 7: 3, 8: 5, 16: 6, 17: 7,
        19: 9, 20: 10, 22: 12, 23: 14, 24: 15, 25: 16, 26: 17
    };
    const COMPOUND_LIAISON = {
        3: [1, 10],  // ㄳ -> ㄱ + ㅆ
        5: [4, 12],  // ㄵ -> ㄴ + ㅈ
        9: [8, 0],   // ㄺ -> ㄹ + ㄱ
        10: [8, 6],  // ㄻ -> ㄹ + ㅁ
        11: [8, 7],  // ㄼ -> ㄹ + ㅂ
        12: [8, 10], // ㄽ -> ㄹ + ㅆ
        13: [8, 16], // ㄾ -> ㄹ + ㅌ
        14: [8, 17], // ㄿ -> ㄹ + ㅍ
        18: [17, 10] // ㅄ -> ㅂ + ㅆ
    };
    const NEUTRAL_JONG = {
        1: 1, 2: 1, 24: 1,
        4: 4,
        7: 7, 19: 7, 20: 7, 22: 7, 23: 7, 25: 7, 27: 7,
        8: 8,
        16: 16,
        17: 17, 26: 17,
        21: 21
    };

    for (let i = 0; i < syllables.length - 1; i++) {
        const curr = syllables[i];
        const next = syllables[i + 1];
        if (curr.raw || next.raw) continue;
        if (next.cho === 11 && curr.jong > 0 && curr.jong !== 21) {
            if (curr.forceNeutral && NEUTRAL_JONG[curr.jong] !== undefined) {
                const neut = NEUTRAL_JONG[curr.jong];
                next.cho = SINGLE_LIAISON[neut];
                curr.jong = 0;
            } else if (COMPOUND_LIAISON[curr.jong]) {
                const [stay, move] = COMPOUND_LIAISON[curr.jong];
                curr.jong = stay;
                next.cho = move;
            } else if (SINGLE_LIAISON[curr.jong] !== undefined) {
                next.cho = SINGLE_LIAISON[curr.jong];
                curr.jong = 0;
            }
        }
    }

    // 5. Kaksois-batchimien yksinkertaistus (자음군 단순화) ennen konsonanttia / lopussa
    for (let i = 0; i < syllables.length; i++) {
        const curr = syllables[i];
        if (curr.raw) continue;
        const next = (i + 1 < syllables.length && !syllables[i + 1].raw) ? syllables[i + 1] : null;

        switch (curr.jong) {
            case 3: // ㄳ -> ㄱ
                curr.jong = 1;
                break;
            case 5: // ㄵ -> ㄴ (앉다 -> 안따)
                curr.jong = 4;
                curr.triggerTense = true;
                break;
            case 6: // ㄶ -> ㄴ
                curr.jong = 4;
                break;
            case 9: // ㄺ -> ㄹ ennen ㄱ:tä (읽고 -> 일꼬), muuten ㄱ (읽다 -> 익따)
                if (next && next.cho === 0) {
                    curr.jong = 8;
                    curr.triggerTense = true;
                } else {
                    curr.jong = 1;
                }
                break;
            case 10: // ㄻ -> ㅁ (젊다 -> 점따)
                curr.jong = 16;
                curr.triggerTense = true;
                break;
            case 11: // ㄼ -> poikkeuksena ㅂ (밟-, 넓적/넓죽/넓둥), muuten ㄹ
                if (
                    curr.orig === '밟' ||
                    (curr.orig === '넓' && next && (next.orig === '적' || next.orig === '죽' || next.orig === '둥'))
                ) {
                    curr.jong = 17;
                } else {
                    curr.jong = 8;
                    curr.triggerTense = true;
                }
                break;
            case 12: // ㄽ -> ㄹ
            case 13: // ㄾ -> ㄹ
                curr.jong = 8;
                curr.triggerTense = true;
                break;
            case 14: // ㄿ -> ㅂ
            case 18: // ㅄ -> ㅂ (없다 -> 업따)
                curr.jong = 17;
                break;
            case 15: // ㅀ -> ㄹ
                curr.jong = 8;
                break;
        }
    }

    // 6. Loppukonsonanttien neutralisaatio (음절의 끝소리 규칙): 7 perusloppuäännettä
    for (let i = 0; i < syllables.length; i++) {
        const curr = syllables[i];
        if (!curr.raw && curr.jong > 0 && NEUTRAL_JONG[curr.jong] !== undefined) {
            curr.jong = NEUTRAL_JONG[curr.jong];
        }
    }

    // 7. Koveneminen (된소리되기)
    const TENSE_OBSTRUENT_MAP = { 0: 1, 3: 4, 7: 8, 9: 10, 12: 13 };
    const TENSE_VERB_MAP = { 0: 1, 3: 4, 9: 10, 12: 13 };
    for (let i = 0; i < syllables.length - 1; i++) {
        const curr = syllables[i];
        const next = syllables[i + 1];
        if (curr.raw || next.raw) continue;

        if (curr.jong === 1 || curr.jong === 7 || curr.jong === 17) {
            if (TENSE_OBSTRUENT_MAP[next.cho] !== undefined) {
                next.cho = TENSE_OBSTRUENT_MAP[next.cho];
            }
        } else if (curr.triggerTense && TENSE_VERB_MAP[next.cho] !== undefined) {
            next.cho = TENSE_VERB_MAP[next.cho];
        }
    }

    // 8. Nasaalistuminen (비음화)
    // 8A: ㄱ/ㄷ/ㅁ/ㅂ/ㅇ + ㄹ -> ㄴ (esim. 독립 -> 독닙 -> 동닙, 음료수 -> 음뇨수)
    for (let i = 0; i < syllables.length - 1; i++) {
        const curr = syllables[i];
        const next = syllables[i + 1];
        if (curr.raw || next.raw) continue;
        if (
            (curr.jong === 1 || curr.jong === 7 || curr.jong === 16 || curr.jong === 17 || curr.jong === 21) &&
            next.cho === 5
        ) {
            next.cho = 2;
        }
    }
    // 8B: ㄱ/ㄷ/ㅂ + ㄴ/ㅁ -> ㅇ/ㄴ/ㅁ (esim. 감사합니다 -> 감사함니다, 먹는 -> 멍는)
    for (let i = 0; i < syllables.length - 1; i++) {
        const curr = syllables[i];
        const next = syllables[i + 1];
        if (curr.raw || next.raw) continue;
        if (next.cho === 2 || next.cho === 6) {
            if (curr.jong === 1) curr.jong = 21;
            else if (curr.jong === 7) curr.jong = 4;
            else if (curr.jong === 17) curr.jong = 16;
        }
    }

    // 9. Likvidaalistuminen (유음화): ㄴ+ㄹ ja ㄹ+ㄴ -> ㄹ+ㄹ
    for (let i = 0; i < syllables.length - 1; i++) {
        const curr = syllables[i];
        const next = syllables[i + 1];
        if (curr.raw || next.raw) continue;
        if (curr.jong === 4 && next.cho === 5) {
            curr.jong = 8;
        } else if (curr.jong === 8 && next.cho === 2) {
            next.cho = 5;
        }
    }

return syllables;
}

/**
 * Palauttaa korean ääntämisohjeen hangeulilla hakasuluissa.
 * Esim. "음료수" -> "[음뇨수]", "한국어" -> "[한구거]", "맛없어요" -> "[마덥써요]"
 */
function toHangulPronunciation(term) {
    const syllables = applyKoreanPronunciationRules(term);
    if (!syllables) return null;

    const HANGUL_START = 0xAC00;
    let out = '';

    for (let i = 0; i < syllables.length; i++) {
        const s = syllables[i];
        if (s.raw) {
            out += s.raw;
            continue;
        }
        out += String.fromCharCode(HANGUL_START + (s.cho * 21 + s.jung) * 28 + s.jong);
    }

    return `[${out}]`;
}

/**
 * Generoi korean sanalle suomenkielisen ääntämisohjeen ilman tavuvälejä.
 */
function toFinnishPronunciation(term) {
    const syllables = applyKoreanPronunciationRules(term);
    if (!syllables) return null;

    const CHO_MAP = [
        'k', 'kk', 'n', 't', 'tt', 'r', 'm', 'p', 'pp', 's',
        'ss', '', 'tš', 'ttš', 'tšh', 'kh', 'th', 'ph', 'h'
    ];
    const CHO_VOICED_MAP = [
        'g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's',
        'ss', '', 'dž', 'ttš', 'tšh', 'kh', 'th', 'ph', 'h'
    ];
    const JUNG_MAP = [
        'a', 'e', 'ja', 'je', 'o', 'e', 'jo', 'je', 'û', 'wa',
        'we', 'we', 'jû', 'u', 'wo', 'we', 'wi', 'ju', 'y', 'yi', 'i'
    ];
    const JONG_MAP = [
        '', 'k', 'k', 'k', 'n', 'n', 'n', 't', 'l', 'k',
        'm', 'l', 'l', 'l', 'p', 'l', 'm', 'p', 'p', 't',
        't', 'ng', 't', 't', 'k', 't', 'p', 't'
    ];

    const PALATAL_VOWELS = new Set([2, 3, 6, 7, 12, 16, 17, 20]); // ㅑ, ㅒ, ㅕ, ㅖ, ㅛ, ㅟ, ㅠ, ㅣ
    const NO_J_VOWEL_MAP = { 2: 'a', 3: 'e', 6: 'o', 7: 'e', 12: 'û', 17: 'u' };

    const parts = [];
    for (let i = 0; i < syllables.length; i++) {
        const s = syllables[i];
        if (s.raw) {
            parts.push(s.raw);
            continue;
        }

        const prev = (i > 0 && !syllables[i - 1].raw) ? syllables[i - 1] : null;
        const isAfterVoiced = Boolean(
            prev && (prev.jong === 0 || prev.jong === 4 || prev.jong === 8 || prev.jong === 16 || prev.jong === 21)
        );

        let choStr = isAfterVoiced ? CHO_VOICED_MAP[s.cho] : CHO_MAP[s.cho];
        if (s.cho === 5 && prev && prev.jong === 8) {
            choStr = 'l'; // ㄹ + ㄹ -> ll
        } else if (s.cho === 9 && PALATAL_VOWELS.has(s.jung)) {
            choStr = 'š';
        } else if (s.cho === 10 && PALATAL_VOWELS.has(s.jung)) {
            choStr = 'šš';
        }

        let jungStr = JUNG_MAP[s.jung];
        // ㅢ -> i konsonantin jälkeen ja sanan sisällä (희망 -> himang, 편의점 -> phjonidžom)
        if (s.jung === 19 && (s.cho !== 11 || prev)) {
            jungStr = 'i';
        // ㅖ -> e konsonantin jälkeen (paitsi 례) (시계 -> šige, 계세요 -> kesejû)
        } else if (s.jung === 7 && s.cho !== 11 && s.cho !== 5) {
            jungStr = 'e';
        // ㅅ/ㅆ/ㅈ/ㅉ/ㅊ + y-diftongi ilman turhaa j:tä
        } else if (
            (s.cho === 9 || s.cho === 10 || s.cho === 12 || s.cho === 13 || s.cho === 14) &&
            NO_J_VOWEL_MAP[s.jung]
        ) {
            jungStr = NO_J_VOWEL_MAP[s.jung];
        }

        const jongStr = JONG_MAP[s.jong];
        parts.push(choStr + jungStr + jongStr);
    }

    return parts.join('').replace(/([ktpslnm])\1{2,}/g, '$1$1');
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