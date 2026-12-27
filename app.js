const SOURCES = {
    dict: {
        title: '📖 Sanakirja',
        file: 'sanakirja.csv',
        placeholder: 'Hae koreaksi (한국어) tai suomeksi...'
    },
    food: {
        title: '🍜 Ravintolasanasto',
        file: 'korean_ruokalajit.csv',
        placeholder: 'Hae ruokalajia tai sanaa (esim. bibimbap, 김치)...'
    }
};

// Sivutuksen koko: montako osumaa näytetään per sivu
const PAGE_SIZE = 20;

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
 *
 * @param {string} term - Korean sana hangeulilla
 * @returns {string|null} - Ääntämisohje tai null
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

    // Yksinkertainen liaison-sääntö (loppukonsonantti siirtyy seuraavan ㅇ-tavun alkuun)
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
 * Taivuttaa korealaisen verbin tai adjektiivin kohteliaaseen arkikieleen (해요체):
 * - preesens (nykyhetki)
 * - imperfekti (mennyt aika)
 *
 * @param {string} term   - Sanan perusmuoto hangeulilla, esim. "가다", "먹다", "예쁘다"
 * @param {string} rawPos - Sarakkeen 2 englanninkielinen sanaluokka, esim. "Verb", "Adjective"
 * @returns {object|null} - { present: "...", past: "..." } tai null jos ei taivutettava
 */
function conjugateKorean(term, rawPos) {
    const pos = (rawPos || '').trim().toLowerCase();
    const isConjugatable = (
        pos === 'verb' ||
        pos === 'adjective' ||
        pos === 'auxiliary verb' ||
        pos === 'auxiliary adjective'
    );

    if (!isConjugatable) {
        return null;
    }

    const clean = (term || '').trim();
    if (!clean.endsWith('다') || clean.length < 2) {
        return null;
    }

    const stem = clean.slice(0, -1);

    // USE CASE 1: Yleisimmät epäsäännölliset / erikoistapaukset (suora switch)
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

    // USE CASE 2: 하다-verbit ja -adjektiivit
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

    if (code < HANGUL_START || code > HANGUL_END) {
        return null;
    }

    const offset = code - HANGUL_START;
    const jong = offset % 28;
    const jung = Math.floor((offset / 28) % 21);
    const cho  = Math.floor(offset / (28 * 21));
    const prefix = stem.slice(0, -1);

    const isBrightVowel = (jung === 0 || jung === 8);

    // USE CASE 3: ㅂ-epäsäännöllinen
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

    // USE CASE 4: 르-epäsäännöllinen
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

    // USE CASE 5: ㅡ-vokaaliin päättyvät ilman batchimia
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

    // USE CASE 6: Vokaaliin päättyvät (ei batchimia)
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

    // USE CASE 7: Säännöllinen perustaivutus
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

let currentMode = null;
let cache = { dict: null, food: null };
let activeList = [];
let currentMatches = [];
let currentPage = 1;

const homeScreen = document.getElementById('homeScreen');
const searchScreen = document.getElementById('searchScreen');
const modeTitle = document.getElementById('modeTitle');
const searchInput = document.getElementById('searchInput');
const statusEl = document.getElementById('status');
const resultsEl = document.getElementById('results');
const resultsScroll = document.getElementById('resultsScroll');
const paginationTopEl = document.getElementById('paginationTop');
const paginationBottomEl = document.getElementById('paginationBottom');

function goHome() {
    searchScreen.style.display = 'none';
    homeScreen.style.display = 'flex';
    searchInput.value = '';
    resultsEl.innerHTML = '';
    paginationTopEl.innerHTML = '';
    paginationBottomEl.innerHTML = '';
    currentMatches = [];
    currentPage = 1;
}

async function loadSource(mode) {
    if (cache[mode]) return cache[mode];
    const response = await fetch(SOURCES[mode].file);
    if (!response.ok) throw new Error(`Tiedostoa ${SOURCES[mode].file} ei löytynyt.`);
    const text = await response.text();
    const parsed = parseCSV(text, mode);
    cache[mode] = parsed;
    return parsed;
}

async function openMode(mode) {
    currentMode = mode;
    const cfg = SOURCES[mode];
    modeTitle.textContent = cfg.title;
    searchInput.placeholder = cfg.placeholder;
    searchInput.value = '';
    resultsEl.innerHTML = '';
    paginationTopEl.innerHTML = '';
    paginationBottomEl.innerHTML = '';
    currentMatches = [];
    currentPage = 1;

    homeScreen.style.display = 'none';
    searchScreen.style.display = 'flex';

    statusEl.textContent = 'Ladataan...';

    try {
        if (mode === 'dict') {
            const dictData = await loadSource('dict');
            activeList = dictData;
            statusEl.textContent = `Ladattu ${dictData.length} sanaa. Kirjoita hakusana.`;
        } else {
            const [foodData, dictData] = await Promise.all([
                loadSource('food'),
                loadSource('dict')
            ]);
            activeList = [...foodData, ...dictData];
            statusEl.textContent = `Ladattu ${foodData.length} ruokalajia (+ ${dictData.length} sanakirjasanaa varalla).`;
        }
        searchInput.focus();
    } catch (err) {
        statusEl.textContent = 'Virhe: ' + err.message;
        console.error(err);
    }
}

function parseCSV(text, source) {
    const lines = text.split(/\r?\n/);
    const list = [];

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;

        const cols = line.split(';').map(c => c.trim().replace(/^"|"$/g, ''));

        if (cols.length >= 1 && cols[0] !== '') {
            if (source === 'food') {
                list.push({
                    source: 'food',
                    term: cols[0] || '',
                    rawPos: cols[1] || '',
                    pos: translatePos(cols[1] || ''),
                    shortTrans: cols[2] || '',
                    desc: cols[3] || '',
                    spice: cols[4] || '',
                    exotic: cols[5] || '',
                    descExtra: ''
                });
            } else {
                list.push({
                    source: 'dict',
                    term: cols[0] || '',
                    rawPos: cols[1] || '',
                    pos: translatePos(cols[1] || ''),
                    shortTrans: cols[2] || '',
                    desc: cols[3] || '',
                    descExtra: cols[4] || '',
                    spice: '',
                    exotic: ''
                });
            }
        }
    }
    return list;
}

function getMatchScore(item, q) {
    const term = item.term.toLowerCase();
    const shortTrans = item.shortTrans.toLowerCase();
    const desc = item.desc.toLowerCase();
    const descExtra = item.descExtra.toLowerCase();

    const keywords = shortTrans
        .split('/')
        .map(k => k.trim().replace(/^"|"$/g, ''))
        .filter(k => k.length > 0);

    let baseScore = 0;
    const wordBoundaryRegex = new RegExp(`(^|[\\s,.;:!?()/"'])${escapeRegExp(q)}($|[\\s,.;:!?()/"'])`, 'i');

    if (term === q) baseScore = 100;
    else if (keywords.some(k => k === q)) baseScore = 95;
    else if (term.startsWith(q)) baseScore = 85;
    else if (keywords.some(k => k.startsWith(q))) baseScore = 80;
    else if (wordBoundaryRegex.test(shortTrans)) baseScore = 65;
    else if (term.includes(q)) baseScore = 50;
    else if (shortTrans.includes(q)) baseScore = 40;
    else if (wordBoundaryRegex.test(desc) || wordBoundaryRegex.test(descExtra)) baseScore = 30;
    else if (desc.includes(q) || descExtra.includes(q)) baseScore = 10;

    if (baseScore === 0) return 0;

    if (currentMode === 'food' && item.source === 'food') {
        return baseScore + 1000;
    }
    return baseScore;
}

function escapeRegExp(string) {
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function runSearch(query) {
    const q = query.trim().toLowerCase();
    currentPage = 1;

    if (!q) {
        currentMatches = [];
        resultsEl.innerHTML = '';
        paginationTopEl.innerHTML = '';
        paginationBottomEl.innerHTML = '';
        if (currentMode === 'food' && cache.food && cache.dict) {
            statusEl.textContent = `Ladattu ${cache.food.length} ruokalajia (+ ${cache.dict.length} sanakirjasanaa varalla).`;
        } else {
            statusEl.textContent = `Ladattu ${activeList.length} sanaa. Kirjoita hakusana.`;
        }
        return;
    }

    const matches = [];
    for (let i = 0; i < activeList.length; i++) {
        const item = activeList[i];
        const score = getMatchScore(item, q);
        if (score > 0) {
            matches.push({ item, score });
        }
    }

    matches.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return a.item.term.localeCompare(b.item.term, 'ko');
    });

    currentMatches = matches;
    renderCurrentPage();
}

function createPaginationNav(totalPages) {
    const nav = document.createElement('div');
    nav.className = 'pagination';

    const prevBtn = document.createElement('button');
    prevBtn.className = 'page-btn';
    prevBtn.textContent = '← Edellinen';
    prevBtn.disabled = (currentPage === 1);
    prevBtn.addEventListener('click', () => {
        if (currentPage > 1) {
            currentPage--;
            renderCurrentPage();
        }
    });

    const info = document.createElement('span');
    info.className = 'page-info';
    info.textContent = `Sivu ${currentPage} / ${totalPages}`;

    const nextBtn = document.createElement('button');
    nextBtn.className = 'page-btn';
    nextBtn.textContent = 'Seuraava →';
    nextBtn.disabled = (currentPage === totalPages);
    nextBtn.addEventListener('click', () => {
        if (currentPage < totalPages) {
            currentPage++;
            renderCurrentPage();
        }
    });

    nav.appendChild(prevBtn);
    nav.appendChild(info);
    nav.appendChild(nextBtn);
    return nav;
}

function renderCurrentPage() {
    resultsEl.innerHTML = '';
    paginationTopEl.innerHTML = '';
    paginationBottomEl.innerHTML = '';
    resultsScroll.scrollTop = 0;

    const total = currentMatches.length;

    if (total === 0) {
        statusEl.textContent = 'Ei osumia.';
        return;
    }

    const totalPages = Math.ceil(total / PAGE_SIZE);
    if (currentPage > totalPages) currentPage = totalPages;
    if (currentPage < 1) currentPage = 1;

    const startIdx = (currentPage - 1) * PAGE_SIZE;
    const endIdx = Math.min(startIdx + PAGE_SIZE, total);
    const toShow = currentMatches.slice(startIdx, endIdx);

    statusEl.textContent = totalPages > 1
        ? `Löytyi ${total} osumaa (näytetään ${startIdx + 1}–${endIdx}).`
        : `Löytyi ${total} osumaa.`;

    toShow.forEach(({ item }) => {
        const card = document.createElement('div');
        const isFallbackDict = (currentMode === 'food' && item.source === 'dict');
        card.className = isFallbackDict ? 'card from-dict' : 'card';

        let badges = '';
        if (isFallbackDict) {
            badges += `<span class="badge source-dict">📖 Sanakirja</span>`;
        }
        if (item.pos) {
            badges += `<span class="badge pos">${escapeHtml(item.pos)}</span>`;
        }
        if (item.spice) {
            badges += `<span class="badge spice">🌶️ ${escapeHtml(item.spice)}</span>`;
        }
        if (item.exotic) {
            badges += `<span class="badge exotic">✨ ${escapeHtml(item.exotic)}</span>`;
        }

        // 1. Ääntämisohje suomeksi
        const pron = toFinnishPronunciation(item.term);
        let pronHtml = '';
        if (pron) {
            pronHtml = `
                <div class="details-label">Ääntäminen (suomeksi)</div>
                <div class="conjugation-box" style="margin-bottom: 8px;">
                    <div><strong>${escapeHtml(pron)}</strong></div>
                </div>
            `;
        }

        // 2. Lisähuomio CSV:stä
        let extraHtml = '';
        if (item.descExtra) {
            extraHtml = `
                <div class="details-label">Lisähuomio</div>
                <div class="desc-extra" style="margin-top:0; padding-top:0; border-top:none; margin-bottom:8px;">${escapeHtml(item.descExtra)}</div>
            `;
        }

        // 3. Taivutus sarakkeen 2 (rawPos) perusteella
        const conj = conjugateKorean(item.term, item.rawPos);
        let conjHtml = '';
        if (conj) {
            conjHtml = `
                <div class="details-label" style="margin-top: 8px;">Taivutus (해요체)</div>
                <div class="conjugation-box">
                    <div><strong>Preesens:</strong> ${escapeHtml(conj.present)}</div>
                    <div><strong>Imperfekti:</strong> ${escapeHtml(conj.past)}</div>
                </div>
            `;
        }

        const hasDetails = Boolean(pronHtml || extraHtml || conjHtml);
        const placeholderHtml = hasDetails
            ? ''
            : `<div class="details-placeholder">Ei lisätietoja sanasta <strong>${escapeHtml(item.term)}</strong>.</div>`;

        let html = `
            <div class="card-header">
                <div class="card-header-left">
                    <span class="term">${escapeHtml(item.term)}</span>
                    ${badges}
                </div>
                <div class="card-header-actions">
                    <button type="button" class="copy-btn" title="Kopioi sana">📋</button>
                    <span class="expand-icon">▾</span>
                </div>
            </div>
        `;

        if (item.shortTrans) {
            html += `<div class="short-trans">${escapeHtml(item.shortTrans)}</div>`;
        }
        if (item.desc) {
            html += `<div class="desc">${escapeHtml(item.desc)}</div>`;
        }

        html += `
            <div class="card-details">
                ${pronHtml}
                ${extraHtml}
                ${conjHtml}
                ${placeholderHtml}
            </div>
        `;

        card.innerHTML = html;

        // Lisätiedot avautuvat ja sulkeutuvat vain yläriviä (card-header) napauttamalla
        const header = card.querySelector('.card-header');
        header.addEventListener('click', () => {
            card.classList.toggle('expanded');
        });

        // Kopiointinappi kopioi vain sanan eikä avaa/sulje korttia
        const copyBtn = card.querySelector('.copy-btn');
        copyBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            try {
                await navigator.clipboard.writeText(item.term);
                copyBtn.textContent = '✓';
                copyBtn.classList.add('copied');
                setTimeout(() => {
                    copyBtn.textContent = '📋';
                    copyBtn.classList.remove('copied');
                }, 1200);
            } catch (err) {
                console.error('Kopiointi epäonnistui:', err);
            }
        });

        resultsEl.appendChild(card);
    });

    if (totalPages > 1) {
        paginationTopEl.appendChild(createPaginationNav(totalPages));
        paginationBottomEl.appendChild(createPaginationNav(totalPages));
    }
}

function escapeHtml(str) {
    return str.replace(/&/g, '&amp;')
              .replace(/</g, '&lt;')
              .replace(/>/g, '&gt;')
              .replace(/"/g, '&quot;');
}

searchInput.addEventListener('input', (e) => {
    runSearch(e.target.value);
});