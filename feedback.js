/**
 * Google Forms -yhteys: palautelomake ja offline-tuettu käynnistyslaskuri.
 */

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