const HANJA_CHARS_FILE = 'hanja_merkit.csv';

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
    },
    hanja: {
        title: '🀄 Hanjat',
        file: HANJA_CHARS_FILE,
        placeholder: 'Hae hanjaa, lukutapaa (학), merkitystä tai sukunimeä...'
    },
    kpop: {
        title: '🎤 Kpop',
        file: 'kpop_sanasto.csv',
        placeholder: 'Hae K-pop-termiä, ryhmää, jäsentä tai yhtiötä...'
    }
};

// Sivutuksen koko: montako osumaa näytetään per sivu
const PAGE_SIZE = 20;

// Hanja-selailupolun enimmäispituus (lukitun aloitussanan lisäksi)
const MAX_HANJA_DEPTH = 5;

// Asetusten tallennusavaimet
const SETTING_SHOW_HANJA_KEY = 'settingShowHanja';
const SETTING_SHOW_KPOP_KEY = 'settingShowKpop';

function loadShowHanjaSetting() {
    try {
        return localStorage.getItem(SETTING_SHOW_HANJA_KEY) === 'true';
    } catch (err) {
        return false;
    }
}

function loadShowKpopSetting() {
    try {
        return localStorage.getItem(SETTING_SHOW_KPOP_KEY) === 'true';
    } catch (err) {
        return false;
    }
}

let showHanja = loadShowHanjaSetting();
let showKpop = loadShowKpopSetting();

let currentMode = null;
let cache = { dict: null, food: null, hanja: null, kpop: null };
let activeList = [];
let currentMatches = [];
let currentFallbackQuery = null;
let currentPage = 1;

// Hanja-polun tila: indeksi 0 on aina lukittu aloitussana
let hanjaStack = [];
let hanjaTrimmed = false;
let currentHistoryDepth = 0;

// Paluutilannekuva Hanjat-näkymästä sanakirjan ristilinkin jälkeen
let hanjaReturnSnapshot = null;

const homeScreen = document.getElementById('homeScreen');
const searchScreen = document.getElementById('searchScreen');
const settingsScreen = document.getElementById('settingsScreen');
const modeTitle = document.getElementById('modeTitle');
const searchInput = document.getElementById('searchInput');
const statusEl = document.getElementById('status');
const hanjaBreadcrumbEl = document.getElementById('hanjaBreadcrumb');
const resultsEl = document.getElementById('results');
const resultsScroll = document.getElementById('resultsScroll');
const paginationTopEl = document.getElementById('paginationTop');
const paginationBottomEl = document.getElementById('paginationBottom');
const helpBtn = document.getElementById('helpBtn');
const helpModal = document.getElementById('helpModal');
const helpModalTitle = document.getElementById('helpModalTitle');
const dictHelpContent = document.getElementById('dictHelpContent');
const foodHelpContent = document.getElementById('foodHelpContent');
const hanjaHelpContent = document.getElementById('hanjaHelpContent');
const kpopHelpContent = document.getElementById('kpopHelpContent');
const showHanjaCheckbox = document.getElementById('showHanjaCheckbox');
const hanjaMenuBtn = document.getElementById('hanjaMenuBtn');
const showKpopCheckbox = document.getElementById('showKpopCheckbox');
const kpopMenuBtn = document.getElementById('kpopMenuBtn');

function syncHanjaMenuVisibility() {
    if (hanjaMenuBtn) {
        hanjaMenuBtn.style.display = showHanja ? 'flex' : 'none';
    }
}

function syncKpopMenuVisibility() {
    if (kpopMenuBtn) {
        kpopMenuBtn.style.display = showKpop ? 'flex' : 'none';
    }
}

syncHanjaMenuVisibility();
syncKpopMenuVisibility();

if (showHanjaCheckbox) {
    showHanjaCheckbox.checked = showHanja;
    showHanjaCheckbox.addEventListener('change', (e) => {
        showHanja = e.target.checked;
        syncHanjaMenuVisibility();
        try {
            localStorage.setItem(SETTING_SHOW_HANJA_KEY, String(showHanja));
        } catch (err) {
            console.error('Asetuksen tallennus epäonnistui:', err);
        }
    });
}

if (showKpopCheckbox) {
    showKpopCheckbox.checked = showKpop;
    showKpopCheckbox.addEventListener('change', (e) => {
        showKpop = e.target.checked;
        syncKpopMenuVisibility();
        try {
            localStorage.setItem(SETTING_SHOW_KPOP_KEY, String(showKpop));
        } catch (err) {
            console.error('Asetuksen tallennus epäonnistui:', err);
        }
    });
}

// Asetetaan aloitustila selaimen historiaan
history.replaceState({ view: 'home' }, '');

function resetHanjaPath() {
    if (hanjaStack.length === 0 && !hanjaTrimmed) return;
    hanjaStack = [];
    hanjaTrimmed = false;
    renderHanjaBreadcrumb();
}

function renderHanjaBreadcrumb() {
    if (!hanjaBreadcrumbEl) return;
    hanjaBreadcrumbEl.innerHTML = '';

    if (currentMode !== 'dict' || hanjaStack.length === 0) {
        hanjaBreadcrumbEl.classList.remove('visible');
        return;
    }

    hanjaStack.forEach((entry, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = idx === 0 ? 'breadcrumb-btn breadcrumb-root' : 'breadcrumb-btn';
        btn.textContent = entry.query;
        btn.title = idx === 0
            ? `Palaa aloitussanaan "${entry.query}"`
            : `Palaa kohtaan "${entry.query}"`;
        btn.addEventListener('click', () => {
            const stepsBack = hanjaStack.length - idx;
            if (stepsBack > 0) {
                history.go(-stepsBack);
            }
        });
        hanjaBreadcrumbEl.appendChild(btn);

        const sep = document.createElement('span');
        sep.className = 'breadcrumb-sep';
        sep.textContent = '›';
        hanjaBreadcrumbEl.appendChild(sep);

        if (idx === 0 && hanjaTrimmed) {
            const dots = document.createElement('span');
            dots.className = 'breadcrumb-ellipsis';
            dots.textContent = '…';
            dots.title = `Vanhemmat välivaiheet ohitettu (maks. ${MAX_HANJA_DEPTH} tasoa)`;
            hanjaBreadcrumbEl.appendChild(dots);

            const sep2 = document.createElement('span');
            sep2.className = 'breadcrumb-sep';
            sep2.textContent = '›';
            hanjaBreadcrumbEl.appendChild(sep2);
        }
    });

    const currentQuery = (searchInput.value || '').trim();
    if (currentQuery) {
        const currentEl = document.createElement('span');
        currentEl.className = 'breadcrumb-current';
        currentEl.textContent = currentQuery;
        hanjaBreadcrumbEl.appendChild(currentEl);
    }

    hanjaBreadcrumbEl.classList.add('visible');
    hanjaBreadcrumbEl.scrollLeft = hanjaBreadcrumbEl.scrollWidth;
}

function navigateByHanja(ch) {
    if (!ch || currentMode !== 'dict') return;

    const currentQuery = (searchInput.value || '').trim();
    if (!currentQuery || currentQuery === ch) return;

    const snapshot = {
        query: currentQuery,
        page: currentPage,
        scrollTop: resultsScroll ? resultsScroll.scrollTop : 0
    };

    if (hanjaStack.length >= MAX_HANJA_DEPTH) {
        // Pidetään aloitussana (indeksi 0) lukittuna ja pudotetaan vanhin hanja-askel
        hanjaStack.splice(1, 1);
        hanjaTrimmed = true;
        hanjaStack.push(snapshot);
        history.replaceState({ view: 'search', mode: currentMode, historyDepth: currentHistoryDepth }, '');
    } else {
        hanjaStack.push(snapshot);
        currentHistoryDepth++;
        history.pushState({ view: 'search', mode: currentMode, historyDepth: currentHistoryDepth }, '');
    }

    searchInput.value = ch;
    runSearch(ch, 1, 0);
}

function restoreHanjaSnapshot(snapshot) {
    if (!snapshot) return;
    searchInput.value = snapshot.query;
    runSearch(snapshot.query, snapshot.page || 1, snapshot.scrollTop || 0);
}

async function openHanjaInDict(hanjaChar) {
    if (!hanjaChar) return;

    // Tallennetaan paluutilannekuva Hanjat-näkymästä
    hanjaReturnSnapshot = {
        query: (searchInput.value || '').trim(),
        page: currentPage,
        scrollTop: resultsScroll ? resultsScroll.scrollTop : 0
    };

    currentHistoryDepth = 0;
    history.pushState({ view: 'search', mode: 'dict', historyDepth: 0, fromHanja: true }, '');

    await openMode('dict', false);
    searchInput.value = hanjaChar;
    runSearch(hanjaChar, 1, 0);
}

const HANJA_CHOSEONG = [
    'ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ',
    'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'
];
const HANJA_JUNGSEONG = [
    'ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅘ', 'ㅙ',
    'ㅚ', 'ㅛ', 'ㅜ', 'ㅝ', 'ㅞ', 'ㅟ', 'ㅠ', 'ㅡ', 'ㅢ', 'ㅣ'
];
const HANJA_JONGSEONG = [
    '', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ',
    'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ',
    'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'
];
const HANJA_COMPOUND_JAMO = {
    'ㅘ': 'ㅗㅏ', 'ㅙ': 'ㅗㅐ', 'ㅚ': 'ㅗㅣ',
    'ㅝ': 'ㅜㅓ', 'ㅞ': 'ㅜㅔ', 'ㅟ': 'ㅜㅣ',
    'ㅢ': 'ㅡㅣ',
    'ㄳ': 'ㄱㅅ', 'ㄵ': 'ㄴㅈ', 'ㄶ': 'ㄴㅎ',
    'ㄺ': 'ㄹㄱ', 'ㄻ': 'ㄹㅁ', 'ㄼ': 'ㄹㅂ',
    'ㄽ': 'ㄹㅅ', 'ㄾ': 'ㄹㅌ', 'ㄿ': 'ㄹㅍ',
    'ㅀ': 'ㄹㅎ', 'ㅄ': 'ㅂㅅ'
};

function decomposeHanjaJamo(str) {
    let out = '';
    for (const ch of (str || '')) {
        const code = ch.charCodeAt(0);
        if (code >= 0xAC00 && code <= 0xD7A3) {
            const offset = code - 0xAC00;
            const cho = HANJA_CHOSEONG[Math.floor(offset / 588)];
            const jung = HANJA_JUNGSEONG[Math.floor((offset % 588) / 28)];
            const jong = HANJA_JONGSEONG[offset % 28];
            out += cho + (HANJA_COMPOUND_JAMO[jung] || jung) + (HANJA_COMPOUND_JAMO[jong] || jong);
        } else if (HANJA_COMPOUND_JAMO[ch]) {
            out += HANJA_COMPOUND_JAMO[ch];
        } else {
            out += ch;
        }
    }
    return out;
}

function extractHanjaChoseong(str) {
    let out = '';
    for (const ch of (str || '')) {
        const code = ch.charCodeAt(0);
        if (code >= 0xAC00 && code <= 0xD7A3) {
            const offset = code - 0xAC00;
            out += HANJA_CHOSEONG[Math.floor(offset / 588)];
        } else if (HANJA_CHOSEONG.includes(ch)) {
            out += ch;
        }
    }
    return out;
}

function runHanjaListSearch(list, rawQuery) {
    const q = (rawQuery || '').trim().toLowerCase();
    if (!q) return [];

    const isHangulQuery = /^[ㄱ-ㅎㅏ-ㅣ가-힣]+$/.test(q);
    const isChoseongQuery = isHangulQuery && Array.from(q).every((ch) => HANJA_CHOSEONG.includes(ch));
    const qJamo = isHangulQuery ? decomposeHanjaJamo(q) : '';

    const matches = [];
    for (let i = 0; i < list.length; i++) {
        const item = list[i];
        const term = (item.term || '').toLowerCase();
        const shortTrans = (item.shortTrans || '').toLowerCase();
        const desc = (item.desc || '').toLowerCase();
        const descExtra = (item.descExtra || '').toLowerCase();

        let score = 0;
        if (term === q) {
            score = 100;
        } else {
            // Lukutavat tarkistetaan yksitellen, jotta esim. "낙 / 락" toimii myös haulla "ㄹ" tai "락"
            const readings = shortTrans ? shortTrans.split('/').map((r) => r.trim()).filter(Boolean) : [];
            for (const r of readings) {
                if (r === q) {
                    score = Math.max(score, 95);
                } else if (r.startsWith(q)) {
                    score = Math.max(score, 80);
                } else if (isChoseongQuery) {
                    const rCho = extractHanjaChoseong(r);
                    if (rCho === q) score = Math.max(score, 72);
                    else if (rCho.startsWith(q)) score = Math.max(score, 70);
                } else if (isHangulQuery) {
                    const rJamo = decomposeHanjaJamo(r);
                    if (rJamo === qJamo) score = Math.max(score, 75);
                    else if (rJamo.startsWith(qJamo)) score = Math.max(score, 65);
                }
            }

            if (score === 0) {
                if (shortTrans.includes(q)) score = 60;
                else if (desc.startsWith(q)) score = 50;
                else if (desc.includes(q)) score = 35;
                else if (descExtra.includes(q)) score = 25;
                else if (isHangulQuery && descExtra) {
                    const surnameParts = descExtra.split('/').map((s) => s.trim()).filter(Boolean);
                    for (const s of surnameParts) {
                        if (isChoseongQuery) {
                            if (extractHanjaChoseong(s).startsWith(q)) {
                                score = 22;
                                break;
                            }
                        } else if (decomposeHanjaJamo(s).startsWith(qJamo)) {
                            score = 20;
                            break;
                        }
                    }
                }
            }
        }

        if (score > 0) {
            matches.push({ item, score });
        }
    }

    matches.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        const ra = a.item.shortTrans || '';
        const rb = b.item.shortTrans || '';
        const cmp = ra.localeCompare(rb, 'ko');
        return cmp !== 0 ? cmp : a.item.term.localeCompare(b.item.term, 'ko');
    });

    return matches;
}

// Kuunnellaan puhelimen / selaimen Back-nappia
window.addEventListener('popstate', (event) => {
    const state = event.state;
    if (state && state.view === 'search' && state.mode) {
        const targetDepth = typeof state.historyDepth === 'number' ? state.historyDepth : 0;

        // Paluu ristilinkistä takaisin Hanjat-näkymään
        if (state.mode === 'hanja' && currentMode === 'dict' && hanjaReturnSnapshot) {
            const snap = hanjaReturnSnapshot;
            hanjaReturnSnapshot = null;
            currentHistoryDepth = targetDepth;
            openMode('hanja', false).then(() => {
                searchInput.value = snap.query;
                runSearch(snap.query, snap.page || 1, snap.scrollTop || 0);
            });
            return;
        }

        // Sama hakunäkymä ja hanja-polku on aktiivinen -> palataan polkua taaksepäin
        if (currentMode === state.mode && hanjaStack.length > 0) {
            const diff = currentHistoryDepth - targetDepth;
            currentHistoryDepth = targetDepth;

            if (diff > 0) {
                const targetIdx = Math.max(0, hanjaStack.length - diff);
                const target = hanjaStack[targetIdx];
                hanjaStack = hanjaStack.slice(0, targetIdx);
                if (hanjaStack.length === 0) {
                    hanjaTrimmed = false;
                }
                restoreHanjaSnapshot(target);
            }
            return;
        }

        // Polku resetoitiin tavallisella sanalla -> ohitetaan vanhat hanja-historia-askeleet suoraan valikkoon
        if (currentMode === state.mode && hanjaStack.length === 0) {
            currentHistoryDepth = targetDepth;
            history.go(-(targetDepth + 1));
            return;
        }

        currentHistoryDepth = targetDepth;
        openMode(state.mode, false);
    } else if (state && state.view === 'settings') {
        currentHistoryDepth = 0;
        openSettings(false);
    } else {
        currentHistoryDepth = 0;
        hanjaReturnSnapshot = null;
        goHome(false);
    }
});

function goHome(fromButton = true) {
    if (fromButton && history.state && (history.state.view === 'search' || history.state.view === 'settings')) {
        const depth = (history.state.view === 'search' && typeof history.state.historyDepth === 'number')
            ? history.state.historyDepth
            : 0;
        history.go(-(depth + 1));
        return;
    }

    currentMode = null;
    hanjaStack = [];
    hanjaTrimmed = false;
    currentHistoryDepth = 0;
    renderHanjaBreadcrumb();
    closeHelpModal();
    closeFeedbackModal();
    if (typeof toggleHangulKeyboard === 'function') {
        toggleHangulKeyboard(false);
    }
    if (helpBtn) helpBtn.style.display = 'none';
    searchScreen.style.display = 'none';
    settingsScreen.style.display = 'none';
    homeScreen.style.display = 'flex';
    searchInput.value = '';
    resultsEl.innerHTML = '';
    paginationTopEl.innerHTML = '';
    paginationBottomEl.innerHTML = '';
    currentMatches = [];
    currentFallbackQuery = null;
    currentPage = 1;
}

function openSettings(pushToHistory = true) {
    if (pushToHistory) {
        history.pushState({ view: 'settings' }, '');
    }

    currentMode = null;
    hanjaStack = [];
    hanjaTrimmed = false;
    currentHistoryDepth = 0;
    renderHanjaBreadcrumb();
    closeHelpModal();
    closeFeedbackModal();
    if (typeof toggleHangulKeyboard === 'function') {
        toggleHangulKeyboard(false);
    }
    if (helpBtn) helpBtn.style.display = 'none';

    homeScreen.style.display = 'none';
    searchScreen.style.display = 'none';
    settingsScreen.style.display = 'flex';
}

function openHelpModal() {
    if (!helpModal || !currentMode) return;

    if (dictHelpContent) dictHelpContent.style.display = 'none';
    if (foodHelpContent) foodHelpContent.style.display = 'none';
    if (hanjaHelpContent) hanjaHelpContent.style.display = 'none';
    if (kpopHelpContent) kpopHelpContent.style.display = 'none';

    if (currentMode === 'dict') {
        if (helpModalTitle) helpModalTitle.textContent = 'Sanakirjan ohje';
        if (dictHelpContent) dictHelpContent.style.display = 'block';
    } else if (currentMode === 'hanja') {
        if (helpModalTitle) helpModalTitle.textContent = 'Hanjojen ohje';
        if (hanjaHelpContent) hanjaHelpContent.style.display = 'block';
    } else if (currentMode === 'kpop') {
        if (helpModalTitle) helpModalTitle.textContent = 'K-pop-sanaston ohje';
        if (kpopHelpContent) kpopHelpContent.style.display = 'block';
    } else {
        if (helpModalTitle) helpModalTitle.textContent = 'Merkintöjen selitykset';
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

async function loadHanjaChars() {
    if (cache.hanja) return cache.hanja;
    try {
        const response = await fetch(HANJA_CHARS_FILE);
        if (!response.ok) {
            console.warn(`Tiedostoa ${HANJA_CHARS_FILE} ei löytynyt.`);
            return new Map();
        }
        const text = await response.text();
        const parsed = parseHanjaCharsCSV(text);
        cache.hanja = parsed;
        return parsed;
    } catch (err) {
        console.warn('Hanja-merkkitiedoston lataus epäonnistui:', err);
        return new Map();
    }
}

function parseHanjaCharsCSV(text) {
    const map = new Map();
    const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;

        const cols = line.split(';').map(c => c.trim().replace(/^"|"$/g, ''));
        const hanja = extractHanja(cols[0] || '');
        if (!hanja) continue;

        // hanja;hangeul;suomennos/merkitys;sukunimi hangeul;sukunimi romanisaatio
        const entry = {
            reading: cols[1] || '',
            meaning: cols[2] || '',
            surnameHangul: cols[3] || '',
            surnameRom: cols[4] || ''
        };

        if (!map.has(hanja)) {
            map.set(hanja, [entry]);
        } else {
            map.get(hanja).push(entry);
        }
    }
    return map;
}

function buildHanjaInfoItem(hanjaChar) {
    if (!cache.hanja || !cache.hanja.has(hanjaChar)) return null;
    const entries = cache.hanja.get(hanjaChar);
    if (!entries || entries.length === 0) return null;

    const readings = [];
    const surnames = [];

    entries.forEach((e) => {
        if (e.reading && !readings.includes(e.reading)) {
            readings.push(e.reading);
        }

        if (e.surnameHangul || e.surnameRom) {
            const label = (e.surnameHangul && e.surnameRom)
                ? `${e.surnameHangul} (${e.surnameRom})`
                : (e.surnameHangul || e.surnameRom);
            if (!surnames.includes(label)) {
                surnames.push(label);
            }
        }
    });

    const shortTrans = readings.join(' / ');
    const desc = entries.length === 1
        ? entries[0].meaning
        : entries
            .map((e) => (e.reading && e.meaning ? `${e.reading}: ${e.meaning}` : (e.meaning || e.reading)))
            .filter(Boolean)
            .join(' · ');

    return {
        source: 'hanja',
        term: hanjaChar,
        jamo: '',
        choseong: '',
        hanja: '',
        hanjaLen: 0,
        rawPos: '',
        pos: 'Hanja',
        shortTrans,
        desc,
        descExtra: surnames.join(' / '),
        spice: '',
        exotic: ''
    };
}

async function openMode(mode, pushToHistory = true) {
    if (pushToHistory) {
        currentHistoryDepth = 0;
        history.pushState({ view: 'search', mode, historyDepth: 0 }, '');
    }

    currentMode = mode;
    hanjaStack = [];
    hanjaTrimmed = false;
    renderHanjaBreadcrumb();

    const cfg = SOURCES[mode];
    modeTitle.textContent = cfg.title;
    searchInput.placeholder = cfg.placeholder;
    searchInput.value = '';
    resultsEl.innerHTML = '';
    paginationTopEl.innerHTML = '';
    paginationBottomEl.innerHTML = '';
    currentMatches = [];
    currentFallbackQuery = null;
    currentPage = 1;

    if (helpBtn) {
        helpBtn.style.display = 'flex';
        if (mode === 'dict') helpBtn.className = 'help-btn help-btn-dict';
        else if (mode === 'hanja') helpBtn.className = 'help-btn help-btn-hanja';
        else if (mode === 'kpop') helpBtn.className = 'help-btn help-btn-kpop';
        else helpBtn.className = 'help-btn help-btn-food';
    }

    homeScreen.style.display = 'none';
    settingsScreen.style.display = 'none';
    searchScreen.style.display = 'flex';

    statusEl.textContent = 'Ladataan...';

    try {
        if (mode === 'dict') {
            const [dictData] = await Promise.all([
                loadSource('dict'),
                loadHanjaChars()
            ]);
            activeList = dictData;
            statusEl.textContent = `Ladattu ${dictData.length} sanaa. Kirjoita hakusana.`;
        } else if (mode === 'hanja') {
            const hanjaMap = await loadHanjaChars();
            const hanjaItems = [];
            hanjaMap.forEach((_, ch) => {
                const item = buildHanjaInfoItem(ch);
                if (item) hanjaItems.push(item);
            });
            hanjaItems.sort((a, b) => {
                const ra = a.shortTrans || '';
                const rb = b.shortTrans || '';
                if (!ra && rb) return 1;
                if (ra && !rb) return -1;
                const cmp = ra.localeCompare(rb, 'ko');
                return cmp !== 0 ? cmp : a.term.localeCompare(b.term, 'ko');
            });
            activeList = hanjaItems;
            runSearch('', 1, 0);
        } else if (mode === 'kpop') {
            const [kpopData, dictData] = await Promise.all([
                loadSource('kpop'),
                loadSource('dict')
            ]);
            activeList = [...kpopData, ...dictData];
            statusEl.textContent = `Ladattu ${kpopData.length} K-pop-termiä (+ ${dictData.length} sanakirjasanaa varalla).`;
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
    const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
    const list = [];

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;

        const cols = line.split(';').map(c => c.trim().replace(/^"|"$/g, ''));

        if (cols.length >= 1 && cols[0] !== '') {
            const term = cols[0] || '';
            const jamo = decomposeToJamo(term, 8);
            const choseong = extractChoseong(term, 12);

            if (source === 'food') {
                list.push({
                    source: 'food',
                    term,
                    jamo,
                    choseong,
                    hanja: '',
                    hanjaLen: 0,
                    rawPos: cols[1] || '',
                    pos: translatePos(cols[1] || ''),
                    shortTrans: cols[2] || '',
                    desc: cols[3] || '',
                    spice: cols[4] || '',
                    exotic: cols[5] || '',
                    descExtra: ''
                });
            } else {
                // sanakirja.csv & kpop_sanasto.csv:
                // hangeul;hanja;sanaluokka;tähdet/freq;lainasanalähde;suomennos;kuvaus;lisäkuvaus
                const hanja = extractHanja(cols[1] || '');
                const parsedFreq = parseInt(cols[3], 10);
                list.push({
                    source: source, // 'dict' tai 'kpop'
                    term,
                    jamo,
                    choseong,
                    hanja,
                    hanjaLen: Array.from(hanja).length,
                    rawPos: cols[2] || '',
                    pos: translatePos(cols[2] || ''),
                    freq: Number.isNaN(parsedFreq) ? 0 : parsedFreq,
                    loanSource: cols[4] || '',
                    shortTrans: cols[5] || '',
                    desc: cols[6] || '',
                    descExtra: cols[7] || '',
                    spice: '',
                    exotic: ''
                });
            }
        }
    }
    return list;
}

function runSearch(query, restorePage = 1, restoreScrollTop = 0) {
    const q = (query || '').trim();
    currentPage = restorePage;

    if (!q) {
        if (currentMode === 'hanja') {
            currentMatches = activeList.map(item => ({ item, score: 0 }));
            currentFallbackQuery = null;
            renderHanjaBreadcrumb();
            renderCurrentPage(restoreScrollTop);
            return;
        }

        currentMatches = [];
        currentFallbackQuery = null;
        resultsEl.innerHTML = '';
        paginationTopEl.innerHTML = '';
        paginationBottomEl.innerHTML = '';
        renderHanjaBreadcrumb();
        if (currentMode === 'food' && cache.food && cache.dict) {
            statusEl.textContent = `Ladattu ${cache.food.length} ruokalajia (+ ${cache.dict.length} sanakirjasanaa varalla).`;
        } else if (currentMode === 'kpop' && cache.kpop && cache.dict) {
            statusEl.textContent = `Ladattu ${cache.kpop.length} K-pop-termiä (+ ${cache.dict.length} sanakirjasanaa varalla).`;
        } else {
            statusEl.textContent = `Ladattu ${activeList.length} sanaa. Kirjoita hakusana.`;
        }
        return;
    }

    if (currentMode === 'hanja') {
        currentMatches = runHanjaListSearch(activeList, q);
        currentFallbackQuery = null;
        renderHanjaBreadcrumb();
        renderCurrentPage(restoreScrollTop);
        return;
    }

    const { matches, fallbackQuery } = runSearchQueryWithMeta(activeList, q, currentMode);
    currentMatches = matches;
    currentFallbackQuery = fallbackQuery;

    if (currentMode === 'dict' && containsHanja(q)) {
        const hanjaChars = Array.from(extractHanja(q));
        if (hanjaChars.length === 1) {
            const hanjaItem = buildHanjaInfoItem(hanjaChars[0]);
            if (hanjaItem) {
                currentMatches = [
                    { item: hanjaItem, score: Infinity, isHanjaInfo: true },
                    ...currentMatches
                ];
            }
        }
    }

    renderHanjaBreadcrumb();
    renderCurrentPage(restoreScrollTop);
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

function renderCurrentPage(restoreScrollTop = 0) {
    resultsEl.innerHTML = '';
    paginationTopEl.innerHTML = '';
    paginationBottomEl.innerHTML = '';

    const total = currentMatches.length;

    if (total === 0) {
        statusEl.textContent = 'Ei osumia.';
        resultsScroll.scrollTop = 0;
        return;
    }

    const totalPages = Math.ceil(total / PAGE_SIZE);
    if (currentPage > totalPages) currentPage = totalPages;
    if (currentPage < 1) currentPage = 1;

    const startIdx = (currentPage - 1) * PAGE_SIZE;
    const endIdx = Math.min(startIdx + PAGE_SIZE, total);
    const toShow = currentMatches.slice(startIdx, endIdx);

    const hasHanjaInfo = Boolean(currentMatches[0].isHanjaInfo);
    const dictTotal = hasHanjaInfo ? total - 1 : total;

    if (hasHanjaInfo) {
        if (dictTotal === 0) {
            statusEl.textContent = 'Näytetään hanjan tiedot (ei sanakirjaosumia).';
        } else {
            statusEl.textContent = totalPages > 1
                ? `Hanja + ${dictTotal} osumaa (näytetään ${startIdx + 1}–${endIdx}).`
                : `Hanja + ${dictTotal} osumaa.`;
        }
    } else {
        const countText = totalPages > 1
            ? `Löytyi ${total} osumaa (näytetään ${startIdx + 1}–${endIdx}).`
            : `Löytyi ${total} osumaa.`;

        if (currentFallbackQuery) {
            const orig = (searchInput.value || '').trim();
            statusEl.textContent = `Ei suoria osumia haulla "${orig}" – näytetään osumia karsitulla muodolla "${currentFallbackQuery}". ${countText}`;
        } else {
            statusEl.textContent = countText;
        }
    }

    toShow.forEach(({ item }) => {
        const card = document.createElement('div');
        const isFallbackDict = ((currentMode === 'food' || currentMode === 'kpop') && item.source === 'dict');
        card.className = isFallbackDict ? 'card from-dict' : 'card';

        let headerBadges = '';
        if (isFallbackDict) {
            headerBadges += `<span class="badge source-dict">📖 Sanakirja</span>`;
        }
        // Näytetään sanaluokka (esim. Substantiivi tai Hanja) vain ei-ruokalajiosumissa
        if (item.pos && item.source !== 'food') {
            headerBadges += `<span class="badge pos">${escapeHtml(item.pos)}</span>`;
        }
        if (item.loanSource) {
            headerBadges += `<span class="loan-indicator" title="Lainasana" aria-label="Lainasana">🌐</span>`;
        }

        let hanjaButtonsHtml = '';
        if (currentMode === 'dict' && showHanja && item.hanja) {
            const chars = Array.from(item.hanja);
            const btns = chars.map((ch) =>
                `<button type="button" class="hanja-btn" data-hanja="${escapeHtml(ch)}" title="Hae hanjalla ${escapeHtml(ch)}">${escapeHtml(ch)}</button>`
            ).join('');
            hanjaButtonsHtml = `<div class="hanja-row">${btns}</div>`;
        } else if (
            currentMode === 'kpop' &&
            item.source === 'kpop' &&
            item.hanja &&
            /(Oikea nimi:|japanilainen|kiinalainen|taiwanilainen)/i.test(item.desc || '')
        ) {
            hanjaButtonsHtml = `<div class="native-name-row"><span class="native-name">${escapeHtml(item.hanja)}</span></div>`;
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

        const hangulPron = (item.source === 'hanja' || typeof toHangulPronunciation !== 'function')
            ? ''
            : toHangulPronunciation(item.term);
        const pron = item.source === 'hanja' ? '' : toFinnishPronunciation(item.term);
        let pronHtml = '';
        if (hangulPron || pron) {
            const hangulPronLine = hangulPron ? `<div><strong>${escapeHtml(hangulPron)}</strong></div>` : '';
            const finnishPronLine = pron ? `<div>${escapeHtml(pron)}</div>` : '';
            pronHtml = `
                <div class="details-label">Ääntäminen</div>
                <div class="conjugation-box" style="margin-bottom: 8px;">
                    ${hangulPronLine}
                    ${finnishPronLine}
                </div>
            `;
        }

        let loanHtml = '';
        if (item.loanSource) {
            loanHtml = `
                <div class="details-label">Lainasana</div>
                <div class="conjugation-box" style="margin-bottom: 8px;">
                    <div>${escapeHtml(item.loanSource)}</div>
                </div>
            `;
        }

        let extraHtml = '';
        if (item.descExtra) {
            const extraLabel = item.source === 'hanja' ? 'Sukunimi' : 'Lisähuomio';
            extraHtml = `
                <div class="details-label">${extraLabel}</div>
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

        const hasDetails = Boolean(pronHtml || loanHtml || extraHtml || conjHtml);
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
                    ${hanjaButtonsHtml}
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
        if (currentMode === 'hanja') {
            html += `<button type="button" class="hanja-dict-link-btn" data-dict-hanja="${escapeHtml(item.term)}">Sanat sanakirjassa →</button>`;
        }

        html += `
            <div class="card-details">
                ${pronHtml}
                ${loanHtml}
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

        card.querySelectorAll('.hanja-btn').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const ch = btn.dataset.hanja || '';
                navigateByHanja(ch);
            });
        });

        card.querySelectorAll('.hanja-dict-link-btn').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const ch = btn.dataset.dictHanja || '';
                openHanjaInDict(ch);
            });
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

    resultsScroll.scrollTop = restoreScrollTop;
}

function escapeHtml(str) {
    return str.replace(/&/g, '&amp;')
              .replace(/</g, '&lt;')
              .replace(/>/g, '&gt;')
              .replace(/"/g, '&quot;');
}

searchInput.addEventListener('input', (e) => {
    resetHanjaPath();
    runSearch(e.target.value);
});