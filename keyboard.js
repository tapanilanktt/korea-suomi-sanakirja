/**
 * Kevyt Dubeolsik (두벌식) -hangeul-virtuaalinäppäimistö.
 * Yhdistää jamot tavuiksi ja lähettää #searchInput-kenttään 'input'-tapahtuman.
 */
(function () {
    const HANGUL_START = 0xAC00;
    const HANGUL_END = 0xD7A3;

    const CHO = [
        'ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ',
        'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'
    ];
    const JUNG = [
        'ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅘ',
        'ㅙ', 'ㅚ', 'ㅛ', 'ㅜ', 'ㅝ', 'ㅞ', 'ㅟ', 'ㅠ', 'ㅡ', 'ㅢ', 'ㅣ'
    ];
    const JONG = [
        '', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ',
        'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ',
        'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'
    ];

    const COMBINE_JUNG = {
        'ㅗㅏ': 'ㅘ', 'ㅗㅐ': 'ㅙ', 'ㅗㅣ': 'ㅚ',
        'ㅜㅓ': 'ㅝ', 'ㅜㅔ': 'ㅞ', 'ㅜㅣ': 'ㅟ',
        'ㅡㅣ': 'ㅢ'
    };

    const SPLIT_JUNG = {
        'ㅘ': ['ㅗ', 'ㅏ'], 'ㅙ': ['ㅗ', 'ㅐ'], 'ㅚ': ['ㅗ', 'ㅣ'],
        'ㅝ': ['ㅜ', 'ㅓ'], 'ㅞ': ['ㅜ', 'ㅔ'], 'ㅟ': ['ㅜ', 'ㅣ'],
        'ㅢ': ['ㅡ', 'ㅣ']
    };

    const COMBINE_JONG = {
        'ㄱㅅ': 'ㄳ', 'ㄴㅈ': 'ㄵ', 'ㄴㅎ': 'ㄶ',
        'ㄹㄱ': 'ㄺ', 'ㄹㅁ': 'ㄻ', 'ㄹㅂ': 'ㄼ',
        'ㄹㅅ': 'ㄽ', 'ㄹㅌ': 'ㄾ', 'ㄹㅍ': 'ㄿ', 'ㄹㅎ': 'ㅀ',
        'ㅂㅅ': 'ㅄ'
    };

    const SPLIT_JONG = {
        'ㄳ': ['ㄱ', 'ㅅ'], 'ㄵ': ['ㄴ', 'ㅈ'], 'ㄶ': ['ㄴ', 'ㅎ'],
        'ㄺ': ['ㄹ', 'ㄱ'], 'ㄻ': ['ㄹ', 'ㅁ'], 'ㄼ': ['ㄹ', 'ㅂ'],
        'ㄽ': ['ㄹ', 'ㅅ'], 'ㄾ': ['ㄹ', 'ㅌ'], 'ㄿ': ['ㄹ', 'ㅍ'], 'ㅀ': ['ㄹ', 'ㅎ'],
        'ㅄ': ['ㅂ', 'ㅅ']
    };

    const ROWS_NORMAL = [
        ['ㅂ', 'ㅈ', 'ㄷ', 'ㄱ', 'ㅅ', 'ㅛ', 'ㅕ', 'ㅑ', 'ㅐ', 'ㅔ'],
        ['ㅁ', 'ㄴ', 'ㅇ', 'ㄹ', 'ㅎ', 'ㅗ', 'ㅓ', 'ㅏ', 'ㅣ'],
        ['SHIFT', 'ㅋ', 'ㅌ', 'ㅊ', 'ㅍ', 'ㅠ', 'ㅜ', 'ㅡ', 'BACK']
    ];

    const ROWS_SHIFT = [
        ['ㅃ', 'ㅉ', 'ㄸ', 'ㄲ', 'ㅆ', 'ㅛ', 'ㅕ', 'ㅑ', 'ㅒ', 'ㅖ'],
        ['ㅁ', 'ㄴ', 'ㅇ', 'ㄹ', 'ㅎ', 'ㅗ', 'ㅓ', 'ㅏ', 'ㅣ'],
        ['SHIFT', 'ㅋ', 'ㅌ', 'ㅊ', 'ㅍ', 'ㅠ', 'ㅜ', 'ㅡ', 'BACK']
    ];

    let isShift = false;
    let isOpen = false;

    function isConsonant(ch) {
        return CHO.includes(ch);
    }

    function isVowel(ch) {
        return JUNG.includes(ch);
    }

    function makeSyllable(choIdx, jungIdx, jongIdx = 0) {
        return String.fromCharCode(HANGUL_START + (choIdx * 21 + jungIdx) * 28 + jongIdx);
    }

    function decomposeLast(ch) {
        const code = ch.charCodeAt(0);
        if (code < HANGUL_START || code > HANGUL_END) return null;
        const offset = code - HANGUL_START;
        return {
            cho: Math.floor(offset / (28 * 21)),
            jung: Math.floor((offset / 28) % 21),
            jong: offset % 28
        };
    }

    function appendJamo(text, jamo) {
        if (!text) return jamo;
        const head = text.slice(0, -1);
        const last = text[text.length - 1];
        const parts = decomposeLast(last);

        // 1. Jos edellinen merkki on valmis hangeul-tavu
        if (parts) {
            const { cho, jung, jong } = parts;

            if (isVowel(jamo)) {
                if (jong === 0) {
                    const combined = COMBINE_JUNG[JUNG[jung] + jamo];
                    if (combined) {
                        return head + makeSyllable(cho, JUNG.indexOf(combined), 0);
                    }
                    return text + jamo;
                } else {
                    // Siirtosääntö (연음): loppukonsonantti siirtyy seuraavan tavun alkuun
                    const jongChar = JONG[jong];
                    if (SPLIT_JONG[jongChar]) {
                        const [stay, move] = SPLIT_JONG[jongChar];
                        return head
                            + makeSyllable(cho, jung, JONG.indexOf(stay))
                            + makeSyllable(CHO.indexOf(move), JUNG.indexOf(jamo), 0);
                    }
                    const moveIdx = CHO.indexOf(jongChar);
                    if (moveIdx !== -1) {
                        return head
                            + makeSyllable(cho, jung, 0)
                            + makeSyllable(moveIdx, JUNG.indexOf(jamo), 0);
                    }
                    return text + jamo;
                }
            }

            if (isConsonant(jamo)) {
                if (jong === 0) {
                    const jIdx = JONG.indexOf(jamo);
                    if (jIdx > 0) {
                        return head + makeSyllable(cho, jung, jIdx);
                    }
                    return text + jamo;
                } else {
                    const combined = COMBINE_JONG[JONG[jong] + jamo];
                    if (combined) {
                        return head + makeSyllable(cho, jung, JONG.indexOf(combined));
                    }
                    return text + jamo;
                }
            }
        }

        // 2. Jos edellinen merkki on yksittäinen konsonantti ja uusi on vokaali
        if (isConsonant(last) && isVowel(jamo)) {
            return head + makeSyllable(CHO.indexOf(last), JUNG.indexOf(jamo), 0);
        }

        // 3. Jos edellinen merkki on yksittäinen vokaali ja uusi vokaali muodostaa yhdistelmän
        if (isVowel(last) && isVowel(jamo)) {
            const combined = COMBINE_JUNG[last + jamo];
            if (combined) return head + combined;
        }

        return text + jamo;
    }

    function backspaceJamo(text) {
        if (!text) return '';
        const head = text.slice(0, -1);
        const last = text[text.length - 1];
        const parts = decomposeLast(last);

        if (!parts) return head;

        const { cho, jung, jong } = parts;
        if (jong > 0) {
            const jongChar = JONG[jong];
            if (SPLIT_JONG[jongChar]) {
                return head + makeSyllable(cho, jung, JONG.indexOf(SPLIT_JONG[jongChar][0]));
            }
            return head + makeSyllable(cho, jung, 0);
        }

        const jungChar = JUNG[jung];
        if (SPLIT_JUNG[jungChar]) {
            return head + makeSyllable(cho, JUNG.indexOf(SPLIT_JUNG[jungChar][0]), 0);
        }

        return head + CHO[cho];
    }

    function dispatchInput(input) {
        input.dispatchEvent(new Event('input', { bubbles: true }));
    }

    function renderKeys(container, input) {
        container.innerHTML = '';
        const rows = isShift ? ROWS_SHIFT : ROWS_NORMAL;

        rows.forEach((row) => {
            const rowEl = document.createElement('div');
            rowEl.className = 'kb-row';

            row.forEach((key) => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'kb-key';

                if (key === 'SHIFT') {
                    btn.textContent = '⇧';
                    btn.classList.add('kb-key-wide');
                    if (isShift) btn.classList.add('active');
                    btn.addEventListener('click', () => {
                        isShift = !isShift;
                        renderKeys(container, input);
                    });
                } else if (key === 'BACK') {
                    btn.textContent = '⌫';
                    btn.classList.add('kb-key-wide');
                    btn.addEventListener('click', () => {
                        input.value = backspaceJamo(input.value);
                        dispatchInput(input);
                    });
                } else {
                    btn.textContent = key;
                    btn.addEventListener('click', () => {
                        input.value = appendJamo(input.value, key);
                        if (isShift) {
                            isShift = false;
                            renderKeys(container, input);
                        }
                        dispatchInput(input);
                    });
                }

                rowEl.appendChild(btn);
            });

            container.appendChild(rowEl);
        });

        // Alarivi: tyhjennä, välilyönti, sulje
        const bottomRow = document.createElement('div');
        bottomRow.className = 'kb-row kb-row-bottom';

        const clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.className = 'kb-key kb-key-action';
        clearBtn.textContent = 'Tyhjennä';
        clearBtn.addEventListener('click', () => {
            input.value = '';
            dispatchInput(input);
        });

        const spaceBtn = document.createElement('button');
        spaceBtn.type = 'button';
        spaceBtn.className = 'kb-key kb-key-space';
        spaceBtn.textContent = 'Välilyönti';
        spaceBtn.addEventListener('click', () => {
            input.value += ' ';
            dispatchInput(input);
        });

        const doneBtn = document.createElement('button');
        doneBtn.type = 'button';
        doneBtn.className = 'kb-key kb-key-action kb-key-done';
        doneBtn.textContent = 'Sulje';
        doneBtn.addEventListener('click', () => {
            toggleHangulKeyboard(false);
        });

        bottomRow.appendChild(clearBtn);
        bottomRow.appendChild(spaceBtn);
        bottomRow.appendChild(doneBtn);
        container.appendChild(bottomRow);
    }

    function toggleHangulKeyboard(forceState) {
        const kb = document.getElementById('hangulKeyboard');
        const toggleBtn = document.getElementById('kbToggleBtn');
        const input = document.getElementById('searchInput');
        if (!kb || !input) return;

        isOpen = (typeof forceState === 'boolean') ? forceState : !isOpen;
        kb.classList.toggle('open', isOpen);
        if (toggleBtn) toggleBtn.classList.toggle('active', isOpen);

        if (isOpen) {
            input.setAttribute('inputmode', 'none');
            input.blur(); // piilottaa puhelimen oman näppäimistön
            renderKeys(kb, input);
        } else {
            input.removeAttribute('inputmode');
        }
    }

    window.toggleHangulKeyboard = toggleHangulKeyboard;

    document.addEventListener('DOMContentLoaded', () => {
        const input = document.getElementById('searchInput');
        const kb = document.getElementById('hangulKeyboard');
        if (input && kb) {
            renderKeys(kb, input);
        }
    });
})();