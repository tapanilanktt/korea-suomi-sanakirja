const SOURCES = {
    dict: {
        title: '📖 Sanakirja',
        file: 'sanakirja.csv',
        placeholder: 'Hae koreaksi (한국어) tai suomeksi...'
    },
    food: {
        title: '🍜 Ruokalajit',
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
const helpBtn = document.getElementById('helpBtn');
const helpModal = document.getElementById('helpModal');
const helpModalTitle = document.getElementById('helpModalTitle');
const dictHelpContent = document.getElementById('dictHelpContent');
const foodHelpContent = document.getElementById('foodHelpContent');

// Asetetaan aloitustila selaimen historiaan
history.replaceState({ view: 'home' }, '');

// Kuunnellaan puhelimen / selaimen Back-nappia
window.addEventListener('popstate', (event) => {
    const state = event.state;
    if (state && state.view === 'search' && state.mode) {
        openMode(state.mode, false);
    } else {
        goHome(false);
    }
});

function goHome(fromButton = true) {
    if (fromButton && history.state && history.state.view === 'search') {
        history.back();
        return;
    }

    currentMode = null;
    closeHelpModal();
    closeFeedbackModal();
    if (helpBtn) helpBtn.style.display = 'none';
    searchScreen.style.display = 'none';
    homeScreen.style.display = 'flex';
    searchInput.value = '';
    resultsEl.innerHTML = '';
    paginationTopEl.innerHTML = '';
    paginationBottomEl.innerHTML = '';
    currentMatches = [];
    currentPage = 1;
}

function openHelpModal() {
    if (!helpModal || !currentMode) return;

    if (currentMode === 'dict') {
        if (helpModalTitle) helpModalTitle.textContent = 'Sanakirjan ohje';
        if (dictHelpContent) dictHelpContent.style.display = 'block';
        if (foodHelpContent) foodHelpContent.style.display = 'none';
    } else {
        if (helpModalTitle) helpModalTitle.textContent = 'Merkintöjen selitykset';
        if (dictHelpContent) dictHelpContent.style.display = 'none';
        if (foodHelpContent) foodHelpContent.style.display = 'block';
    }

    helpModal.classList.add('open');
}

function closeHelpModal() {
    if (helpModal) {
        helpModal.classList.remove('open');
    }
}

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        closeHelpModal();
        closeFeedbackModal();
    }
});

async function loadSource(mode) {
    if (cache[mode]) return cache[mode];
    const response = await fetch(SOURCES[mode].file);
    if (!response.ok) throw new Error(`Tiedostoa ${SOURCES[mode].file} ei löytynyt.`);
    const text = await response.text();
    const parsed = parseCSV(text, mode);
    cache[mode] = parsed;
    return parsed;
}

async function openMode(mode, pushToHistory = true) {
    if (pushToHistory) {
        history.pushState({ view: 'search', mode }, '');
    }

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

    if (helpBtn) {
        helpBtn.style.display = 'flex';
        helpBtn.className = (mode === 'dict') ? 'help-btn help-btn-dict' : 'help-btn help-btn-food';
    }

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
            const term = cols[0] || '';
            // Esipuretaan enintään 8 ensimmäistä tavua jamoiksi omaan metakenttään (search.js)
            const jamo = decomposeToJamo(term, 8);

            if (source === 'food') {
                list.push({
                    source: 'food',
                    term,
                    jamo,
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
                    term,
                    jamo,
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

function runSearch(query) {
    const q = (query || '').trim();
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

    currentMatches = runSearchQuery(activeList, q, currentMode);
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

        let headerBadges = '';
        if (isFallbackDict) {
            headerBadges += `<span class="badge source-dict">📖 Sanakirja</span>`;
        }
        // Näytetään sanaluokka (esim. Substantiivi) vain sanakirjaosumissa, ei Ruokalajit-kortissa
        if (item.pos && item.source !== 'food') {
            headerBadges += `<span class="badge pos">${escapeHtml(item.pos)}</span>`;
        }

        let foodMetaBadges = '';
        if (item.spice) {
            foodMetaBadges += `<span class="badge spice">🌶️ ${escapeHtml(item.spice)}</span>`;
        }
        if (item.exotic) {
            foodMetaBadges += `<span class="badge exotic">✨ ${escapeHtml(item.exotic)}</span>`;
        }

        const foodMetaRowHtml = foodMetaBadges
            ? `<div class="badge-row">${foodMetaBadges}</div>`
            : '';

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

        let extraHtml = '';
        if (item.descExtra) {
            extraHtml = `
                <div class="details-label">Lisähuomio</div>
                <div class="desc-extra" style="margin-top:0; padding-top:0; border-top:none; margin-bottom:8px;">${escapeHtml(item.descExtra)}</div>
            `;
        }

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
                    <div class="card-title-row">
                        <span class="term">${escapeHtml(item.term)}</span>
                        ${headerBadges}
                    </div>
                    ${foodMetaRowHtml}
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

        const header = card.querySelector('.card-header');
        header.addEventListener('click', () => {
            card.classList.toggle('expanded');
        });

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

// ===== GOOGLE FORMS: PALAUTE & KÄYNNISTYSLASKURI =====
const GOOGLE_FORM_URL = 'https://docs.google.com/forms/d/e/1FAIpQLScAMc2PVMjvhCeDEjtziQ1t0hzpomOMFXa4NPEGTbGkZ2Vfrw/formResponse';
const FORM_ENTRY_TYPE = 'entry.1428365429';     // Tyyppi: "kaynnistys" tai "palaute"
const FORM_ENTRY_MESSAGE = 'entry.1385635291';  // Palauteteksti
const FORM_ENTRY_COUNT = 'entry.486697188';     // Käynnistysten määrä (int)

const PENDING_LAUNCHES_KEY = 'pendingLaunchCount';

async function sendToGoogleForm(type, message = '', count = 1) {
    if (!navigator.onLine) return false;

    const data = new URLSearchParams();
    data.append(FORM_ENTRY_TYPE, type);
    data.append(FORM_ENTRY_MESSAGE, message);
    data.append(FORM_ENTRY_COUNT, String(count));

    try {
        await fetch(GOOGLE_FORM_URL, {
            method: 'POST',
            mode: 'no-cors',
            body: data
        });
        return true;
    } catch (err) {
        return false;
    }
}

async function flushLaunchCounter() {
    const pending = parseInt(localStorage.getItem(PENDING_LAUNCHES_KEY) || '0', 10);
    if (pending <= 0 || !navigator.onLine) return;

    const ok = await sendToGoogleForm('kaynnistys', '', pending);
    if (ok) {
        localStorage.setItem(PENDING_LAUNCHES_KEY, '0');
    }
}

// Kasvatetaan laskuria joka käynnistyksellä ja yritetään lähettää heti
(function trackAppLaunch() {
    const current = parseInt(localStorage.getItem(PENDING_LAUNCHES_KEY) || '0', 10);
    localStorage.setItem(PENDING_LAUNCHES_KEY, String(current + 1));
    flushLaunchCounter();
})();

// Jos puhelin saa nettiyhteyden kesken käytön, lähetetään kertyneet käynnistykset
window.addEventListener('online', flushLaunchCounter);

// Palauteikkunan ohjaus
function openFeedbackModal() {
    const modal = document.getElementById('feedbackModal');
    const status = document.getElementById('feedbackStatus');
    const text = document.getElementById('feedbackText');
    if (status) {
        status.textContent = '';
        status.classList.remove('success');
    }
    if (text) text.value = '';
    if (modal) modal.classList.add('open');
}

function closeFeedbackModal() {
    const modal = document.getElementById('feedbackModal');
    if (modal) modal.classList.remove('open');
}

async function submitFeedback() {
    const textEl = document.getElementById('feedbackText');
    const statusEl = document.getElementById('feedbackStatus');
    const btn = document.getElementById('feedbackSubmitBtn');
    const message = (textEl.value || '').trim();

    if (!message) {
        statusEl.textContent = 'Kirjoita ensin palaute.';
        return;
    }

    if (!navigator.onLine) {
        statusEl.textContent = 'Ei nettiyhteyttä. Yritä uudelleen, kun olet verkossa.';
        return;
    }

    btn.disabled = true;
    statusEl.textContent = 'Lähetetään...';

    const ok = await sendToGoogleForm('palaute', message, 1);
    btn.disabled = false;

    if (ok) {
        textEl.value = '';
        statusEl.textContent = 'Kiitos palautteesta!';
        statusEl.classList.add('success');
        setTimeout(closeFeedbackModal, 1200);
    } else {
        statusEl.textContent = 'Lähetys epäonnistui. Yritä myöhemmin uudelleen.';
    }
}