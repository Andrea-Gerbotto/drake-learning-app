// Dati e funzioni comuni a dashboard.html, vocab.html e index.html

// Ogni parola: [inglese, giapponese, frase di esempio, pronuncia (maiuscole = accento), katakana]
const TOPICS = {
  "Saluti": [
    ["Hello", "こんにちは", "Hello, nice to meet you.", "heh-LOH", "ハロー"],
    ["Thank you", "ありがとう", "Thank you for your help.", "THANGK yoo", "サンキュー"],
    ["Goodbye", "さようなら", "Goodbye, see you tomorrow.", "good-BY", "グッバイ"],
    ["Excuse me", "すみません", "Excuse me, where is the station?", "ik-SKYOOZ mee", "イクスキューズ ミー"],
    ["Please", "お願いします", "A glass of water, please.", "PLEEZ", "プリーズ"],
    ["Good morning", "おはようございます", "Good morning! Did you sleep well?", "good MOR-ning", "グッド モーニング"]
  ],
  "Cibo": [
    ["Water", "水", "Can I have some water?", "WAW-ter", "ウォーター"],
    ["Rice", "ご飯", "I eat rice every day.", "RYS", "ライス"],
    ["Vegetable", "野菜", "Carrot is my favorite vegetable.", "VEJ-tuh-buhl", "ベジタブル"],
    ["Menu", "メニュー", "Can I see the menu, please?", "MEN-yoo", "メニュー"],
    ["Delicious", "おいしい", "This soup is delicious.", "dih-LISH-uhs", "デリシャス"],
    ["Bill", "お会計", "Can we have the bill, please?", "BIL", "ビル"]
  ],
  "Viaggi": [
    ["Airport", "空港", "The airport is far from here.", "AIR-port", "エアポート"],
    ["Ticket", "切符", "I need a ticket to London.", "TIK-it", "ティケット"],
    ["Passport", "パスポート", "Please show me your passport.", "PAS-port", "パスポート"],
    ["Reservation", "予約", "I have a reservation for two nights.", "rez-er-VAY-shuhn", "レザベーション"],
    ["Luggage", "荷物", "My luggage is very heavy.", "LUG-ij", "ラゲッジ"],
    ["Map", "地図", "Do you have a map of the city?", "MAP", "マップ"]
  ],
  "Affari": [
    ["Meeting", "会議", "The meeting starts at ten.", "MEE-ting", "ミーティング"],
    ["Schedule", "予定", "My schedule is full today.", "SKEJ-ool", "スケジュール"],
    ["Colleague", "同僚", "My colleague helps me a lot.", "KOL-eeg", "コリーグ"],
    ["Contract", "契約", "Please read the contract carefully.", "KON-trakt", "コントラクト"],
    ["Deadline", "締め切り", "The deadline is next Friday.", "DED-lyn", "デッドライン"],
    ["Business card", "名刺", "Here is my business card.", "BIZ-nis kard", "ビジネス カード"]
  ]
};

const STORAGE_KEY = "sensei.vocab"; // { "Saluti:Hello": "known" | "learning" }

function loadResults() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return data && typeof data === "object" ? data : {};
  } catch {
    return {};
  }
}

// Parole di un argomento segnate come "Lo so"
function knownCount(topic, results = loadResults()) {
  return TOPICS[topic].filter(w => results[topic + ":" + w[0]] === "known").length;
}

function readJSON(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
function writeJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}

// Conversazioni: una per ogni chat che ha ricevuto almeno una risposta
const SESSIONS_KEY = "sensei.sessions"; // elenco di date ISO
function getSessions() {
  const list = readJSON(SESSIONS_KEY);
  return Array.isArray(list) ? list : [];
}
function countSession() {
  writeJSON(SESSIONS_KEY, [...getSessions(), new Date().toISOString()]);
}

// Giorni consecutivi: contano flashcard valutate e messaggi inviati
const STREAK_KEY = "sensei.streak"; // { last: "AAAA-MM-GG", count: n }
function dayNumber(date) { // giorno di calendario locale, immune all'ora legale
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
}
function recordActivity(now = new Date()) {
  const today = dayNumber(now);
  const streak = readJSON(STREAK_KEY);
  if (streak?.day === today) return;
  writeJSON(STREAK_KEY, { day: today, count: streak?.day === today - 1 ? streak.count + 1 : 1 });
}
function getStreak(now = new Date()) {
  const streak = readJSON(STREAK_KEY);
  // la serie resta valida fino alla fine del giorno successivo all'ultima attività
  return streak && dayNumber(now) - streak.day <= 1 ? streak.count : 0;
}

// Ultimo argomento studiato con le flashcard, usato per gli spunti della chat
const LAST_TOPIC_KEY = "sensei.lastTopic";
function setLastTopic(topic) {
  writeJSON(LAST_TOPIC_KEY, topic);
}
function getLastTopic() {
  const topic = readJSON(LAST_TOPIC_KEY);
  return Object.hasOwn(TOPICS, topic) ? topic : null;
}

// Barra di navigazione in basso
const NAV = [
  ["Dashboard", "dashboard.html", "M4 11l8-7 8 7v9h-5v-6H9v6H4z"],
  ["Vocab", "vocab.html", "M3 8h13v12H3zM8 8V4h13v12h-5"],
  ["Esercitazioni", "index.html", "M4 5h16v11H9l-5 4z"],
  ["Progressi", "dashboard.html#progressi", "M5 20v-8M12 20V4M19 20v-11"]
];
function renderNav(active) {
  const nav = document.querySelector(".tabbar");
  nav.innerHTML = NAV.map(([label, href, path]) =>
    `<a href="${href}"${label === active ? ' aria-current="page"' : ""}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${path}"/></svg>
      ${label}</a>`).join("");
}

// ---- Modalità scura ----
const THEME_KEY = "sensei.theme"; // "dark" | "light"

// Aggiunge il pulsante sole/luna nell'angolo in alto a destra dell'intestazione
function initThemeToggle() {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "theme-toggle";

  const apply = dark => {
    document.documentElement.classList.toggle("dark", dark);
    button.textContent = dark ? "☀️" : "🌙"; // mostra la modalità a cui si passa
    button.title = dark ? "Passa alla modalità chiara" : "Passa alla modalità scura";
    button.setAttribute("aria-label", button.title);
  };
  const saved = () => {
    try { return localStorage.getItem(THEME_KEY) === "dark"; } catch { return false; }
  };

  button.addEventListener("click", () => {
    const dark = !document.documentElement.classList.contains("dark");
    apply(dark);
    try { localStorage.setItem(THEME_KEY, dark ? "dark" : "light"); } catch {}
  });
  window.addEventListener("pageshow", () => apply(saved()));
  window.addEventListener("storage", () => apply(saved()));
  apply(saved());
  document.querySelector("header").append(button);
}

initThemeToggle();

// ---- App installabile e uso offline ----
// I service worker funzionano solo via HTTPS (o su localhost), non aprendo il file dal disco
if ("serviceWorker" in navigator && window.isSecureContext && location.protocol !== "file:") {
  navigator.serviceWorker.register("sw.js").catch(err => console.warn("Service worker non registrato:", err));
}
