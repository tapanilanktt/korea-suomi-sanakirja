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
 * Taivuttaa korealaisen verbin tai adjektiivin kohteliaaseen arkikieleen (해요체):
 * - preesens (nykyhetki)
 * - imperfekti (mennyt aika)
 *
 * @param {string} term   - Sanan perusmuoto hangeulilla, esim. "가다", "먹다", "예쁘다"
 * @param {string} rawPos - Sarakkeen 2 englanninkielinen sanaluokka, esim. "Verb", "Adjective"
 * @returns {object|null} - { present: "...", past: "..." } tai null jos ei taivutettava
 */
function conjugateKorean(term, rawPos) {
    // 1. Tarkistetaan sarakkeen 2 (englanninkielinen metatieto) perusteella, taivutetaanko sana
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

    // 2. Perusmuodon pitää loppua "다"-tavuun ja olla vähintään 2 merkkiä pitkä
    const clean = (term || '').trim();
    if (!clean.endsWith('다') || clean.length < 2) {
        return null;
    }

    // Irrotetaan vartalo (poistetaan lopusta "다")
    const stem = clean.slice(0, -1);

    // =========================================================================
    // USE CASE 1: Yleisimmät epäsäännölliset / erikoistapaukset (suora switch)
    // =========================================================================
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

    // =========================================================================
    // USE CASE 2: 하다-verbit ja -adjektiivit (esim. 공부하다, 좋아하다)
    // =========================================================================
    if (stem.endsWith('하')) {
        const prefix = stem.slice(0, -1);
        return {
            present: prefix + '해요',
            past: prefix + '했어요'
        };
    }

    // =========================================================================
    // Puretaan vartalon viimeinen tavu (Hangeul Unicode -kaava)
    // =========================================================================
    const lastChar = stem[stem.length - 1];
    const code = lastChar.charCodeAt(0);
    const HANGUL_START = 0xAC00;
    const HANGUL_END = 0xD7A3;

    // Jos viimeinen merkki ei ole hangeul-tavu, ei yritetä taivuttaa
    if (code < HANGUL_START || code > HANGUL_END) {
        return null;
    }

    const offset = code - HANGUL_START;
    const jong = offset % 28;                         // loppukonsonantti (batchim), 0 = ei ole
    const jung = Math.floor((offset / 28) % 21);      // vokaali (0=ㅏ, 4=ㅓ, 8=ㅗ, 13=ㅜ, 18=ㅡ, 20=ㅣ, ...)
    const cho  = Math.floor(offset / (28 * 21));      // alkukonsonantti
    const prefix = stem.slice(0, -1);

    // Apumuuttuja: onko vokaali "valoisa" (ㅏ = 0, ㅗ = 8)
    const isBrightVowel = (jung === 0 || jung === 8);

    // =========================================================================
    // USE CASE 3: ㅂ-epäsäännöllinen (esim. 춥다 -> 추워요, 쉽다 -> 쉬워요)
    // jong === 17 tarkoittaa ㅂ-loppukonsonanttia
    // =========================================================================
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

    // =========================================================================
    // USE CASE 4: 르-epäsäännöllinen (esim. 모르다 -> 몰라요, 부르다 -> 불러요)
    // =========================================================================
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

    // =========================================================================
    // USE CASE 5: ㅡ-vokaaliin päättyvät ilman batchimia (esim. 쓰다 -> 써요, 예쁘다 -> 예뻐요)
    // =========================================================================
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

        const newJung = useBright ? 0 : 4; // 0 = ㅏ, 4 = ㅓ
        const merged = String.fromCharCode(HANGUL_START + (cho * 21 + newJung) * 28);
        const pastChar = String.fromCharCode(HANGUL_START + (cho * 21 + newJung) * 28 + 20); // 20 = ㅆ

        return {
            present: prefix + merged + '요',
            past: prefix + pastChar + '어요'
        };
    }

    // =========================================================================
    // USE CASE 6: Vokaaliin päättyvät (ei batchimia, jong === 0)
    // =========================================================================
    if (jong === 0) {
        if (jung === 0 || jung === 4 || jung === 1 || jung === 5) {
            const pastChar = String.fromCharCode(code + 20); // + ㅆ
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

    // =========================================================================
    // USE CASE 7: Säännöllinen perustaivutus (on batchim tai muut vokaalit)
    // esim. 먹다 -> 먹어요 / 먹었어요, 좋다 -> 좋아요 / 좋았어요
    // =========================================================================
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

    // Järjestys: ensin relevanssipisteet, tasapisteissä korean aakkosjärjestys (가, 나, 다...)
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

        // Lasketaan taivutus sarakkeen 2 (rawPos) perusteella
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

        let extraHtml = '';
        if (item.descExtra) {
            extraHtml = `
                <div class="details-label">Lisähuomio</div>
                <div class="desc-extra" style="margin-top:0; padding-top:0; border-top:none; margin-bottom:8px;">${escapeHtml(item.descExtra)}</div>
            `;
        }

        const hasDetails = Boolean(extraHtml || conjHtml);
        const placeholderHtml = hasDetails
            ? ''
            : `<div class="details-placeholder">Ei lisätietoja sanasta <strong>${escapeHtml(item.term)}</strong>.</div>`;

        let html = `
            <div class="card-header">
                <div class="card-header-left">
                    <span class="term">${escapeHtml(item.term)}</span>
                    ${badges}
                </div>
                <span class="expand-icon">▾</span>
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
                ${extraHtml}
                ${conjHtml}
                ${placeholderHtml}
            </div>
        `;

        card.innerHTML = html;

        card.addEventListener('click', () => {
            card.classList.toggle('expanded');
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