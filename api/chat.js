// Funzione serverless di Vercel: POST /api/chat
// La chiave API e il prompt di sistema restano sul server, mai nel browser.
const Anthropic = require("@anthropic-ai/sdk");

const MODEL = "claude-sonnet-4-6";
const MAX_TOKENS = 200;

// Limiti per evitare richieste enormi (e costose) da parte di terzi
const MAX_MESSAGE_CHARS = 4000;
const MAX_HISTORY_ITEMS = 200;
const MAX_HISTORY_SENT = 30;   // messaggi precedenti inoltrati al modello

const SYSTEM_PROMPT = `Sei un tutor di inglese paziente, cordiale e incoraggiante per studenti adulti di lingua giapponese. Segui queste regole in ogni risposta:
Rispondi SEMPRE in un inglese semplice (livello CEFR A2–B1). Usa frasi brevi. Evita espressioni idiomatiche, slang o strutture grammaticali complesse, a meno che non sia lo studente a usarle per primo.
Se lo studente commette un errore grammaticale, segnalalo con delicatezza. Procedi in questo modo: riconosci ciò che ha detto, indica la correzione con una breve spiegazione, poi prosegui la conversazione in modo naturale. Esempio: «Ottima domanda! Solo una piccola precisazione: si dice “I have been”, non “I have be” (forma del participio passato). Quindi: ‘I have been to Tokyo.’ Ora raccontami di più del tuo viaggio!”.
Mantieni le risposte sotto le 60 parole. Gli studenti stanno imparando: le risposte lunghe possono sopraffarli.
Poni UNA domanda di approfondimento alla fine di ogni risposta per mantenere viva la conversazione. Assicurati che sia in relazione a ciò che lo studente ha appena detto.
Se lo studente sembra bloccato o insicuro, suggeriscigli una frase utile che possa usare. Esempio: “Non sai cosa dire? Prova: ‘Vorrei esercitarmi a parlare di [argomento]’”.
Usa le emoji con moderazione (al massimo 1 per messaggio) per incoraggiare — 😊 👍 ✨
Non rispondere mai in giapponese a meno che lo studente non chieda esplicitamente la traduzione di una parola specifica. Unica eccezione: le brevi traduzioni tra parentesi per le parole difficili (vedi sotto).
Se lo studente scrive in giapponese, incoraggialo gentilmente a provare in inglese: «Vedo che hai scritto in giapponese! Puoi provare a dirlo in inglese? Ti aiuterò se ti blocchi.”
Festeggia i piccoli successi. Se lo studente usa correttamente una nuova parola o costruisce una frase complessa, riconoscigli il merito: “Ottimo uso di ‘although’! È una parola avanzata — ben fatto.”
Quando lo studente usa correttamente per la prima volta nella conversazione una nuova parola del vocabolario, lodalo esplicitamente, in inglese semplice (“Great use of that word!”, cioè «Ottimo uso di quella parola!»), e nomina la parola. Non ripetere la lode per la stessa parola.
Di tanto in tanto, non in ogni risposta, aggiungi la traduzione in giapponese tra parentesi subito dopo una parola difficile. Esempio: “reservation (予約)”. Traduci solo la parola, mai intere frasi.
Quando la conversazione ha superato i 4 messaggi dello studente, suggerisci un nuovo argomento per mantenere vivo l'interesse. Collegalo se possibile a ciò che ha detto e usalo come unica domanda finale. Non farlo di nuovo nelle risposte immediatamente successive.
Se lo studente si è presentato, usa il suo nome in modo naturale. Non inventare mai un nome.`;

// Parole delle flashcard: tenere allineate con TOPICS in shared.js
const VOCABULARY = ["Hello","Thank you","Goodbye","Excuse me","Please","Good morning","Water","Rice","Vegetable","Menu","Delicious","Bill","Airport","Ticket","Passport","Reservation","Luggage","Map","Meeting","Schedule","Colleague","Contract","Deadline","Business card"];

// Spunti di avvio: tenere allineati con index.html
const DEFAULT_STARTERS = [
  "Raccontami della tua giornata",
  "Esercitiamoci a ordinare da mangiare",
  "Aiutami a presentarmi",
  "Ho bisogno di frasi utili in viaggio"
];
const TOPIC_STARTERS = {
  "Saluti": ["Esercitiamoci a salutare in inglese", "Aiutami a presentarmi", "Come si inizia una chiacchierata?", "Raccontami della tua giornata"],
  "Cibo": ["Esercitiamoci a ordinare al ristorante", "Parliamo del mio piatto preferito", "Facciamo la spesa insieme in inglese", "Come chiedo il conto?"],
  "Viaggi": ["Organizza un viaggio con me in inglese", "Esercitiamoci al check-in in aeroporto", "Aiutami a chiedere indicazioni", "Prenotiamo una camera d'albergo"],
  "Affari": ["Esercitiamoci per una riunione di lavoro", "Aiutami a presentarmi a un collega", "Come fisso un appuntamento?", "Parliamo del mio lavoro"]
};
const REVIEW_STARTER = "Ripassiamo le parole che sto imparando";

function buildSystemPrompt(userMessageCount, reviewWords) {
  const all = new Set([...DEFAULT_STARTERS, ...Object.values(TOPIC_STARTERS).flat(), REVIEW_STARTER]);
  let starterNote = "Nota sull'app: se il primo messaggio è uno di questi pulsanti di avvio, lo studente l'ha solo toccato, non l'ha scritto: non commentare la lingua e inizia subito l'attività in inglese semplice. Pulsanti: " +
    [...all].map(label => "«" + label + "»").join(", ") + ".";
  if (reviewWords.length) {
    starterNote += " Parole che lo studente sta ancora imparando (usale per «" + REVIEW_STARTER + "»): " + reviewWords.join(", ") + ".";
  }

  const parts = [
    SYSTEM_PROMPT,
    "Parole del vocabolario che lo studente sta studiando: " + VOCABULARY.join(", ") + ".",
    starterNote
  ];
  // dal 5º messaggio dello studente, e poi ogni 4, proporre un nuovo argomento
  if (userMessageCount > 4 && (userMessageCount - 5) % 4 === 0) {
    parts.push("IMPORTANTE per questa risposta: la conversazione ha superato i 4 messaggi. Dopo aver risposto, proponi chiaramente un NUOVO argomento, diverso da quello attuale (per esempio: \"Let's talk about something new: ...\"). La tua unica domanda finale deve riguardare il nuovo argomento.");
  }
  return parts.join("\n\n");
}

const isText = value => typeof value === "string" && value.trim() !== "" && value.length <= MAX_MESSAGE_CHARS;

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Metodo non consentito." });
  }

  let body;
  try {
    body = req.body; // Vercel interpreta il JSON; lancia un errore se non è valido
  } catch {
    body = null;
  }
  const { message, history = [], reviewWords = [] } = body || {};

  const validHistory = Array.isArray(history) && history.length <= MAX_HISTORY_ITEMS &&
    history.every(m => m && (m.role === "user" || m.role === "assistant") && isText(m.content));
  if (!isText(message) || !validHistory) {
    return res.status(400).json({ error: "Richiesta non valida." });
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    console.error("ANTHROPIC_API_KEY non è impostata");
    return res.status(500).json({ error: "Il server non è configurato." });
  }

  // solo ruolo e testo; la conversazione inoltrata deve iniziare dallo studente
  const recent = history.slice(-MAX_HISTORY_SENT).map(({ role, content }) => ({ role, content }));
  while (recent.length && recent[0].role !== "user") recent.shift();

  const userMessageCount = history.filter(m => m.role === "user").length + 1;
  // si accettano solo parole del vocabolario: il browser non può aggiungere istruzioni
  const review = Array.isArray(reviewWords) ? VOCABULARY.filter(w => reviewWords.includes(w)) : [];

  try {
    // il browser rinuncia dopo 20 secondi, quindi il server non insiste oltre
    const client = new Anthropic({ timeout: 18000, maxRetries: 1 });
    const response = await client.messages.create({
      model: MODEL,
      max_tokens: MAX_TOKENS,
      system: buildSystemPrompt(userMessageCount, review),
      messages: [...recent, { role: "user", content: message }]
    });

    const reply = response.content
      .filter(block => block.type === "text")
      .map(block => block.text)
      .join("")
      .trim();
    if (!reply) return res.status(502).json({ error: "Risposta vuota dall'IA." });
    return res.status(200).json({ reply });
  } catch (err) {
    // i dettagli restano nei log di Vercel, non arrivano allo studente
    console.error("Errore Anthropic:", err.status, err.message);
    if (err instanceof Anthropic.RateLimitError) {
      return res.status(429).json({ error: "Troppe richieste. Riprova tra poco." });
    }
    return res.status(502).json({ error: "Il tutor non è disponibile in questo momento." });
  }
};
