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

// Asetusten tallennusavain
const SETTING_SHOW_HANJA_KEY = 'settingShowHanja';

function loadShowHanjaSetting() {
    try {
        return localStorage.getItem(SETTING_SHOW_HANJA_KEY) === 'true';
    } catch (err) {
        return false;
    }
}

let showHanja = loadShowHanjaSetting();

let currentMode = null;
let cache = { dict: null, food: null };
let activeList = [];
let currentMatches = [];
let currentPage = 1;

const homeScreen = document.getElementById('homeScreen');
const searchScreen = document.getElementById('searchScreen');
const settingsScreen = document.getElementById('settingsScreen');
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
const showHanjaCheckbox = document.getElementById('showHanjaCheckbox');

// Alustetaan asetusten valintaruutu
if (showHanjaCheckbox) {
    showHanjaCheckbox.checked = showHanja;
    showHanjaCheckbox.addEventListener('change', (e) => {
        showHanja = e.target.checked;
        try {
            localStorage.setItem(SETTING_SHOW_HANJA_KEY, String(showHanja));
        } catch (err) {
            console.error('Asetuksen tallennus epäonnistui:', err);
        }
    });
}

// Asetetaan aloitustila selaimen historiaan
history.replaceState({ view: 'home' }, '');

// Kuunnellaan puhelimen / selaimen Back-nappia
window.addEventListener('popstate', (event) => {
    const state = event.state;
    if (state && state.view === 'search' && state.mode) {
        openMode(state.mode, false);
    } else if (state && state.view === 'settings') {
        openSettings(false);
    } else {
        goHome(false);
    }
});

function goHome(fromButton = true) {
    if (fromButton && history.state && (history.state.view === 'search' || history.state.view === 'settings')) {
        history.back();
        return;
    }

    currentMode = null;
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
    currentPage = 1;
}

function openSettings(pushToHistory = true) {
    if (pushToHistory) {
        history.pushState({ view: 'settings' }, '');
    }

    currentMode = null;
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
    settingsScreen.style.display = 'none';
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
            const jamo = decomposeToJamo(term, 8);

            if (source === 'food') {
                list.push({
                    source: 'food',
                    term,
                    jamo,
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
                // sanakirja.csv: hangeul;hanja;sanaluokka;suomennos;kuvaus;lisäkuvaus;...
                const hanja = extractHanja(cols[1] || '');
                list.push({
                    source: 'dict',
                    term,
                    jamo,
                    hanja,
                    hanjaLen: Array.from(hanja).length,
                    rawPos: cols[2] || '',
                    pos: translatePos(cols[2] || ''),
                    shortTrans: cols[3] || '',
                    desc: cols[4] || '',
                    descExtra: cols[5] || '',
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

        let hanjaButtonsHtml = '';
        if (currentMode === 'dict' && showHanja && item.hanja) {
            const chars = Array.from(item.hanja);
            const btns = chars.map((ch) =>
                `<button type="button" class="hanja-btn" data-hanja="${escapeHtml(ch)}" title="Hae hanjalla ${escapeHtml(ch)}">${escapeHtml(ch)}</button>`
            ).join('');
            hanjaButtonsHtml = `<div class="hanja-row">${btns}</div>`;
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

        card.querySelectorAll('.hanja-btn').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const ch = btn.dataset.hanja || '';
                if (!ch) return;
                searchInput.value = ch;
                searchInput.dispatchEvent(new Event('input', { bubbles: true }));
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