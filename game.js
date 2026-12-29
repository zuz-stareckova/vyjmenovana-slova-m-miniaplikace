/* === NASTAVENÍ PRODEJNÍ APLIKACE (PO M) === */
const SHEETS_API_URL =
  "https://script.google.com/macros/s/AKfycbzoZSU8q84qkse70-9vzcPVWQnCVnGuJPtTL7Jls0nsx5fhD5Fvx42KOL_i5gYiViGO/exec";
const STORAGE_PREFIX = "mytina_m_pro_"; // odděleno od L, B i školní verze

/* === STAV APLIKACE === */
const state = {
  accessCode: "",
  playerName: "Strážce mýtiny",
  currentStation: 0,
  currentSet: 1, // 1..10 nebo 11 (u Truhliček 1..5 nebo 6)
  soundOn: false,
  currentHint:
    "Vyber si libovolné stanoviště na mapě mýtiny. U většiny tě čeká 10 sad, u Truhliček 5 unikátních sad + vždy náhodný mix!",
  completedSets: { 1: [], 2: [], 3: [], 4: [], 5: [] },
  mistakesList: {},
};

function loadProgress() {
  try {
    const savedSets = localStorage.getItem(STORAGE_PREFIX + "completed");
    if (savedSets) state.completedSets = JSON.parse(savedSets);
    const savedMistakes = localStorage.getItem(STORAGE_PREFIX + "mistakes");
    if (savedMistakes) state.mistakesList = JSON.parse(savedMistakes);
  } catch (e) {}
}

function saveProgress() {
  try {
    localStorage.setItem(
      STORAGE_PREFIX + "completed",
      JSON.stringify(state.completedSets),
    );
    localStorage.setItem(
      STORAGE_PREFIX + "mistakes",
      JSON.stringify(state.mistakesList),
    );
  } catch (e) {}
}

function resetProgress() {
  if (
    !confirm(
      "Opravdu chcete smazat všechny splněné sady a přehled chyb na tomto zařízení?",
    )
  )
    return;
  state.completedSets = { 1: [], 2: [], 3: [], 4: [], 5: [] };
  state.mistakesList = {};
  saveProgress();
  backToTrainerMap();
}

function recordMistake(label) {
  state.mistakesList[label] = (state.mistakesList[label] || 0) + 1;
  saveProgress();
}

function totalCompletedCount() {
  return [1, 2, 3, 4, 5].reduce(
    (sum, id) =>
      sum + (state.completedSets[id] ? state.completedSets[id].length : 0),
    0,
  );
}

function shuffle(arr) {
  return [...arr].sort(() => Math.random() - 0.5);
}

function getMaxSets(stationId) {
  return stationId === 2 ? 5 : 10;
}

/* === UNIKÁTNÍ ID ZAŘÍZENÍ + PŘIHLÁŠENÍ NA MAX. 3 ZAŘÍZENÍ === */
function getDeviceId() {
  let id = localStorage.getItem(STORAGE_PREFIX + "device_id");
  if (!id) {
    id = "DEV-" + Math.random().toString(36).substring(2, 11).toUpperCase();
    localStorage.setItem(STORAGE_PREFIX + "device_id", id);
  }
  return id;
}

async function verifyAndStartGame() {
  const codeInput = document.getElementById("access-code");
  const nameInput = document.getElementById("player-name");
  const errBox = document.getElementById("login-error");
  const code = (codeInput?.value || "").trim().toUpperCase();

  const savedCode = localStorage.getItem(STORAGE_PREFIX + "activated_code");
  if (savedCode && (code === "" || code === savedCode)) {
    state.accessCode = savedCode;
    state.playerName =
      (nameInput?.value || "").trim() ||
      localStorage.getItem(STORAGE_PREFIX + "player_name") ||
      "Strážce mýtiny";
    localStorage.setItem(STORAGE_PREFIX + "player_name", state.playerName);
    startApp();
    return;
  }

  if (!code) {
    errBox.textContent = "Zadej prosím zakoupený přístupový kód.";
    errBox.classList.remove("hidden");
    return;
  }

  errBox.classList.add("hidden");
  const btn = document.getElementById("btn-start");
  const origText = btn.textContent;
  btn.disabled = true;
  btn.textContent = "⏳ Ověřuji kód...";

  try {
    const deviceId = getDeviceId();
    const res = await fetch(
      `${SHEETS_API_URL}?action=check&code=${encodeURIComponent(code)}&device=${encodeURIComponent(deviceId)}`,
    );
    const data = await res.json();

    if (data.valid) {
      localStorage.setItem(STORAGE_PREFIX + "activated_code", code);
      state.accessCode = code;
      state.playerName =
        (nameInput?.value || "").trim() || data.name || "Strážce mýtiny";
      localStorage.setItem(STORAGE_PREFIX + "player_name", state.playerName);
      startApp();
    } else {
      errBox.textContent =
        data.message || "Neplatný kód nebo byl dosažen limit 3 zařízení.";
      errBox.classList.remove("hidden");
    }
  } catch (e) {
    errBox.textContent =
      "Pro první aktivaci kódu je potřeba připojení k internetu.";
    errBox.classList.remove("hidden");
  } finally {
    btn.disabled = false;
    btn.textContent = origText;
  }
}

function startApp() {
  loadProgress();
  document.getElementById("screen-login").classList.add("hidden");
  document.getElementById("top-bar").classList.remove("hidden");
  document.getElementById("guide-widget").classList.remove("hidden");
  playSuccess();
  showMap();
}

document.addEventListener("DOMContentLoaded", () => {
  const savedCode = localStorage.getItem(STORAGE_PREFIX + "activated_code");
  const savedName = localStorage.getItem(STORAGE_PREFIX + "player_name");
  if (savedName && document.getElementById("player-name")) {
    document.getElementById("player-name").value = savedName;
  }
  if (savedCode && document.getElementById("access-code")) {
    document.getElementById("access-code").value = savedCode;
    startApp();
  }
});

/* === ZVUKOVÉ EFEKTY === */
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

function playTone(freq, type = "sine", duration = 0.18) {
  if (!state.soundOn) return;
  if (audioCtx.state === "suspended") audioCtx.resume();
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(
    0.001,
    audioCtx.currentTime + duration,
  );
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + duration);
}

function playSuccess() {
  playTone(523.25, "triangle", 0.14);
  setTimeout(() => playTone(659.25, "triangle", 0.14), 120);
  setTimeout(() => playTone(783.99, "triangle", 0.25), 240);
}

function playError() {
  playTone(210, "sawtooth", 0.25);
}

function toggleSound() {
  state.soundOn = !state.soundOn;
  const btn = document.getElementById("btn-sound");
  if (btn) btn.textContent = state.soundOn ? "🔊 Zvuk" : "🔇 Ztlumeno";
}

/* === NAVIGACE A MAPA === */
function updateTopStars() {
  const el = document.getElementById("stars-count");
  if (el) el.textContent = `${totalCompletedCount()} / 45`;
}

function showMap() {
  state.currentStation = 0;
  state.currentHint =
    "Vyber si libovolné stanoviště na mapě mýtiny. U většiny tě čeká 10 sad, u Truhliček 5 unikátních sad + vždy náhodný mix!";
  document.getElementById("screen-station").classList.add("hidden");
  document.getElementById("screen-victory").classList.add("hidden");
  document.getElementById("screen-map").classList.remove("hidden");
  document.getElementById("top-bar").classList.remove("hidden");

  const backBtn = document.getElementById("btn-back-map");
  if (backBtn) backBtn.classList.add("invisible-slot");
  const bubble = document.getElementById("guide-bubble");
  if (bubble) bubble.classList.add("hidden");

  updateTopStars();

  const names = {
    1: "1. Mýtná brána",
    2: "2. Truhličky",
    3: "3. Stezka",
    4: "4. Zápisník",
    5: "5. Váha u pařezu",
  };

  for (let i = 1; i <= 5; i++) {
    const lbl = document.getElementById(`label-${i}`);
    const pin = document.getElementById(`pin-${i}`);
    const doneCount = (state.completedSets[i] || []).length;
    const max = getMaxSets(i);
    if (lbl) lbl.textContent = `${names[i]} (${doneCount}/${max})`;
    if (pin) pin.classList.toggle("done", doneCount === max);
  }
}

function renderSetSelector(stationId) {
  const bar = document.getElementById("set-selector");
  if (!bar) return;
  const max = getMaxSets(stationId);
  const randNum = max + 1;
  const doneList = state.completedSets[stationId] || [];
  let html = "";
  for (let s = 1; s <= max; s++) {
    const isActive = state.currentSet === s;
    const isDone = doneList.includes(s);
    html += `<button class="set-btn ${isActive ? "active" : ""} ${isDone ? "completed" : ""}" onclick="openStation(${stationId}, ${s})">Sada ${s}</button>`;
  }
  const isRand = state.currentSet === randNum;
  html += `<button class="set-btn set-btn-random ${isRand ? "active" : ""}" onclick="openStation(${stationId}, ${randNum})">🎲 Náhodný mix</button>`;
  bar.innerHTML = html;
}

function completeSet(stationId, setNum) {
  const max = getMaxSets(stationId);
  const randNum = max + 1;

  if (setNum >= 1 && setNum <= max) {
    if (!state.completedSets[stationId].includes(setNum)) {
      state.completedSets[stationId].push(setNum);
      saveProgress();
    }
  }
  updateTopStars();
  renderSetSelector(stationId);
  playSuccess();

  const nextSet = setNum < max ? setNum + 1 : randNum;
  const nextLabel =
    nextSet === randNum ? "🎲 Náhodný mix" : `Sada ${nextSet} ➔`;

  const box = document.getElementById("station-feedback");
  if (box) {
    box.innerHTML = `
      <div>⭐ Výborně! ${setNum === randNum ? "Náhodný mix splněn!" : `Sada ${setNum} splněna!`} (Celkem: <strong>${totalCompletedCount()} / 45</strong>)</div>
      <div style="margin-top: 12px; display: flex; gap: 10px; justify-content: center; flex-wrap: wrap;">
        <button class="btn-wood" onclick="showMap()">🗺️ Mapa mýtiny</button>
        <button class="btn-primary" onclick="openStation(${stationId}, ${nextSet})">${nextLabel}</button>
      </div>
    `;
    box.className = "feedback-box ok";
    box.classList.remove("hidden");
  }
}

function showFeedback(text, isOk) {
  const box = document.getElementById("station-feedback");
  if (!box) return;
  box.textContent = text;
  box.className = "feedback-box " + (isOk ? "ok" : "err");
  box.classList.remove("hidden");
}

function toggleGuideHint() {
  const bubble = document.getElementById("guide-bubble");
  const hintEl = document.getElementById("guide-hint");
  if (!bubble) return;
  if (hintEl && state.currentHint) hintEl.textContent = state.currentHint;
  bubble.classList.toggle("hidden");
}

/* === KONFIGURACE STANOVIŠŤ === */
const stationConfigs = {
  1: {
    title: "1. Mýtná brána u potoka",
    desc: "Klikni na dřevěnou branku se správně napsaným slovem do věty.",
    bg: "images/stanoviste-1.jpg",
  },
  2: {
    title: "2. Mývalova komůrka",
    desc: "Roztřiď kartičky se slovy do 3 správných truhliček a chytáky dej do koše!",
    bg: "images/stanoviste-2.jpg",
  },
  3: {
    title: "3. Stezka přes lesní mýtinu",
    desc: "Vyber pravopisně správnou větu a doveď mývala k pokladu!",
    bg: "images/stanoviste-3.jpg",
  },
  4: {
    title: "4. Zápisník lesního strážce",
    desc: "V zápise jsou přesně 3 pravopisné chyby. Klikni na ně a zkontroluj je!",
    bg: "images/stanoviste-4.jpg",
  },
  5: {
    title: "5. Lesní váha u pařezu",
    desc: "Vyvaž misku správným pytlíkem podle hádanky.",
    bg: "images/stanoviste-5.jpg",
  },
};

function openStation(id, setNum = 1) {
  state.currentStation = id;
  state.currentSet = setNum;
  const backBtn = document.getElementById("btn-back-map");
  if (backBtn) backBtn.classList.remove("invisible-slot");
  const bubble = document.getElementById("guide-bubble");
  if (bubble) bubble.classList.add("hidden");

  const cfg = stationConfigs[id];
  if (!cfg) return;

  document.getElementById("screen-map").classList.add("hidden");
  document.getElementById("screen-station").classList.remove("hidden");
  document.getElementById("station-feedback").classList.add("hidden");
  document.getElementById("station-title").textContent = cfg.title;
  document.getElementById("station-desc").textContent = cfg.desc;
  document.getElementById("station-bg").style.backgroundImage =
    `url('${cfg.bg}')`;

  renderSetSelector(id);
  const body = document.getElementById("station-body");
  body.innerHTML = "";

  if (id === 1) renderGates(body, setNum);
  if (id === 2) renderChests(body, setNum);
  if (id === 3) renderMaze(body, setNum);
  if (id === 4) renderBook(body, setNum);
  if (id === 5) renderScale(body, setNum);
}

/* === 1. MÝTNÁ BRÁNA U POTOKA – 10 SAD × 8 VĚT === */
const r1Sets = [
  // Sada 1: mýt/mít, mýval/míval, my/mi, myš/míš
  [
    {
      sentence: "Před jídlem si musíme pořádně ___ ruce mýdlem.",
      options: ["mýt", "mít"],
      correct: "mýt",
      hint: "Čistit vodou = mýt (tvrdé Ý).",
    },
    {
      sentence: "Chtěl bych ___ doma malého křečka.",
      options: ["mýt", "mít"],
      correct: "mít",
      hint: "Vlastnit = mít (měkké Í).",
    },
    {
      sentence: "U potoka si oplachoval tlapky pruhovaný ___.",
      options: ["mýval", "míval"],
      correct: "mýval",
      hint: "Zvíře mýval → tvrdé Ý.",
    },
    {
      sentence: "Dědeček ___ na zahradě velký dřevěný stůl.",
      options: ["mýval", "míval"],
      correct: "míval",
      hint: "Dříve měl = míval (měkké Í).",
    },
    {
      sentence: "___ všichni půjdeme v sobotu na výlet do lesa.",
      options: ["My", "Mi"],
      correct: "My",
      hint: "Všichni dohromady = my (tvrdé Y).",
    },
    {
      sentence: "Podej ___ prosím ten proutěný košík na houby.",
      options: ["my", "mi"],
      correct: "mi",
      hint: "Mně = mi (měkké I).",
    },
    {
      sentence: "Malá šedá ___ rychle proběhla podél pařezu.",
      options: ["myš", "miš"],
      correct: "myš",
      hint: "Vyjmenované slovo myš → tvrdé Y.",
    },
    {
      sentence: "Náš nový spolužák je moc hodný a ___ kluk.",
      options: ["mýlí", "milý"],
      correct: "milý",
      hint: "Hodný = milý (měkké I).",
    },
  ],
  // Sada 2: mýlit/milý, smyk/smích, mísa/mýsa, mýtina/mít
  [
    {
      sentence: "Každý člověk se občas v něčem ___.",
      options: ["mýlí", "milý"],
      correct: "mýlí",
      hint: "Dělat chybu = mýlit se (tvrdé Ý).",
    },
    {
      sentence: "V kuchyni stojí hluboká porcelánová ___.",
      options: ["mýsa", "mísa"],
      correct: "mísa",
      hint: "Nádoba mísa → měkké Í.",
    },
    {
      sentence: "Na zledovatělé cestě dostal vůz nebezpečný ___.",
      options: ["smyk", "smích"],
      correct: "smyk",
      hint: "Uklouznutí = smyk (tvrdé Y).",
    },
    {
      sentence: "Z chaloupky se ozýval veselý dětský ___.",
      options: ["smyk", "smích"],
      correct: "smích",
      hint: "Od smát se = smích (měkké Í).",
    },
    {
      sentence: "Uprostřed lesa se rozprostírá slunná ___.",
      options: ["mýtina", "mítina"],
      correct: "mýtina",
      hint: "Od mýtit → tvrdé Ý.",
    },
    {
      sentence: "Na keři dozrály sladké červené ___.",
      options: ["maliny", "malyny"],
      correct: "maliny",
      hint: "Maliny nejsou vyjmenované slovo → měkké I.",
    },
    {
      sentence: "Po umytí rukou zůstaly v umyvadle bílé ___.",
      options: ["mydlinky", "midlinky"],
      correct: "mydlinky",
      hint: "Od mýdlo → tvrdé Y.",
    },
    {
      sentence: "Našli jsme tajné ___ pod starým dubem.",
      options: ["místo", "mýsto"],
      correct: "místo",
      hint: "Místo má měkké Í.",
    },
  ],
  // Sada 3: hmyz, chmýří, zamykat, míza, komín, mýto
  [
    {
      sentence: "Kolem lesní studánky bzučel drobný ___.",
      options: ["hmyz", "hmiz"],
      correct: "hmyz",
      hint: "Vyjmenované slovo hmyz → tvrdé Y.",
    },
    {
      sentence: "Vítr rozfoukal po louce bílé ___ pampelišek.",
      options: ["chmýří", "chmíří"],
      correct: "chmýří",
      hint: "Vyjmenované slovo chmýří → tvrdé Ý.",
    },
    {
      sentence: "Nezapomeň večer pečlivě ___ zahradní branku.",
      options: ["zamykat", "zamikat"],
      correct: "zamykat",
      hint: "Vyjmenované slovo zamykat → tvrdé Y.",
    },
    {
      sentence: "Z kůry smrku vytékala lepkavá ___.",
      options: ["míza", "mýza"],
      correct: "míza",
      hint: "Stromová míza → měkké Í.",
    },
    {
      sentence: "Ze střechy hájenky stoupá kouř z ___.",
      options: ["komína", "komýna"],
      correct: "komína",
      hint: "Komín → měkké Í.",
    },
    {
      sentence: "Na mostě se dříve platilo ___.",
      options: ["mýto", "míto"],
      correct: "mýto",
      hint: "Poplatek mýto → tvrdé Ý.",
    },
    {
      sentence: "Dřevorubci museli ___ staré nemocné stromy.",
      options: ["vymýtit", "vymítit"],
      correct: "vymýtit",
      hint: "Vykácet les = vymýtit (tvrdé Ý).",
    },
    {
      sentence: "Pověz ___ to, co máš na srdci!",
      options: ["my", "mi"],
      correct: "mi",
      hint: "Pověz mně = mi (měkké I).",
    },
  ],
  // Sada 4
  [
    {
      sentence: "K našemu táboráku se náhodou ___ ježek.",
      options: ["nachomýtl", "nachomítl"],
      correct: "nachomýtl",
      hint: "Vyjmenované slovo nachomýtnout se → tvrdé Ý.",
    },
    {
      sentence: "Včera vál přes mýtinu jen ___ vánek.",
      options: ["mírný", "mýrný"],
      correct: "mírný",
      hint: "Od mír → měkké Í.",
    },
    {
      sentence: "Starý ___ se v lese nikdy nezmýlí.",
      options: ["myslivec", "mislivec"],
      correct: "myslivec",
      hint: "Od myslit → tvrdé Y.",
    },
    {
      sentence: "Museli jsme dlouho ___ nad těžkou hádankou.",
      options: ["přemýšlet", "přemíšlet"],
      correct: "přemýšlet",
      hint: "Od myslit → tvrdé Ý.",
    },
    {
      sentence: "Horský ___ byl po nočním dešti rozblácený.",
      options: ["průsmyk", "průsmik"],
      correct: "průsmyk",
      hint: "Od smyk → tvrdé Y.",
    },
    {
      sentence: "Mám pro tebe malou ___ na kaši.",
      options: ["misku", "mysku"],
      correct: "misku",
      hint: "Nádoba miska → měkké I.",
    },
    {
      sentence: "Babička šla v kuchyni ___ těsto na koláč.",
      options: ["míchat", "mýchat"],
      correct: "míchat",
      hint: "Míchat → měkké Í.",
    },
    {
      sentence: "V zámku se nám zlomil starý klíč, nešlo ___.",
      options: ["odemykat", "odemikat"],
      correct: "odemykat",
      hint: "Od zamykat → tvrdé Y.",
    },
  ],
  // Sada 5
  [
    {
      sentence: "V lese jsme potkali šedého ___.",
      options: ["myšáka", "mišáka"],
      correct: "myšáka",
      hint: "Od myš → tvrdé Y.",
    },
    {
      sentence: "Tati, podej ___ prosím kladívko.",
      options: ["mi", "my"],
      correct: "mi",
      hint: "Mně = mi (měkké I).",
    },
    {
      sentence: "Zítra ___ pojedeme k babičce na chalupu.",
      options: ["my", "mi"],
      correct: "my",
      hint: "Všichni dohromady = my (tvrdé Y).",
    },
    {
      sentence: "Udělal jsem v příkladu drobný ___.",
      options: ["omyl", "omil"],
      correct: "omyl",
      hint: "Od mýlit se → tvrdé Y.",
    },
    {
      sentence: "Nikdo na světě není úplně ___.",
      options: ["neomylný", "neomilný"],
      correct: "neomylný",
      hint: "Od mýlit se → tvrdé Y.",
    },
    {
      sentence: "Na louce jsme viděli ___ domeček.",
      options: ["hmyzí", "hmizí"],
      correct: "hmyzí",
      hint: "Od hmyz → tvrdé Y.",
    },
    {
      sentence: "U chalupy vyrostla nová ___ na ovoce.",
      options: ["místnost", "mýstnost"],
      correct: "místnost",
      hint: "Od místo → měkké Í.",
    },
    {
      sentence: "Děti se šly před obědem ___ do koupelny.",
      options: ["umýt", "umít"],
      correct: "umýt",
      hint: "Čistit vodou = umýt (tvrdé Ý).",
    },
  ],
  // Sada 6
  [
    {
      sentence: "Ptáčata v hnízdě mají ještě jemné ___.",
      options: ["chmýří", "chmíří"],
      correct: "chmýří",
      hint: "Vyjmenované slovo chmýří → tvrdé Ý.",
    },
    {
      sentence: "Můj dědeček ___ na dvorku dřevěnou kůlnu.",
      options: ["míval", "mýval"],
      correct: "míval",
      hint: "Dříve měl = míval (měkké Í).",
    },
    {
      sentence: "U rybníka žije šikovný ___.",
      options: ["mýval", "míval"],
      correct: "mýval",
      hint: "Zvíře mýval → tvrdé Ý.",
    },
    {
      sentence: "V polévce se mi rozlila celá ___.",
      options: ["mísa", "mýsa"],
      correct: "mísa",
      hint: "Nádoba mísa → měkké Í.",
    },
    {
      sentence: "Všechny naše ___ skončily velkým smíchem.",
      options: ["smyčky", "smičky"],
      correct: "smyčky",
      hint: "Od smyk → tvrdé Y.",
    },
    {
      sentence: "Děti na sebe ___ vesele mrkaly.",
      options: ["mile", "myle"],
      correct: "mile",
      hint: "Od milý → měkké I.",
    },
    {
      sentence: "Včela je užitečný ___.",
      options: ["opylovač", "opilovač"],
      correct: "opylovač",
      hint: "Pozor, pyl je po P, tvrdé Y.",
    },
    {
      sentence: "V lese jsme šli kolem staré ___ brány.",
      options: ["mýtné", "mítné"],
      correct: "mýtné",
      hint: "Od mýto → tvrdé Ý.",
    },
  ],
  // Sada 7
  [
    {
      sentence: "Šli jsme na procházku na slunnou ___.",
      options: ["mýtinu", "mítinu"],
      correct: "mýtinu",
      hint: "Od mýtit → tvrdé Ý.",
    },
    {
      sentence: "Který film chceš dnes večer ___?",
      options: ["mít", "mýt"],
      correct: "mít",
      hint: "Mít = vlastnit (měkké Í).",
    },
    {
      sentence: "V potoce se muselo ___ prádlo.",
      options: ["mýt", "mít"],
      correct: "mýt",
      hint: "Mýt vodou = tvrdé Ý.",
    },
    {
      sentence: "Na stole se válí voňavé ___.",
      options: ["mýdlo", "mídlo"],
      correct: "mýdlo",
      hint: "Vyjmenované slovo mýdlo → tvrdé Ý.",
    },
    {
      sentence: "Ježek je známý jako užitečný ___ tvor.",
      options: ["hmyzožravý", "hmizožravý"],
      correct: "hmyzožravý",
      hint: "Od hmyz → tvrdé Y.",
    },
    {
      sentence: "Vždy si po sobě pečlivě ___ dveře.",
      options: ["zamykám", "zamikám"],
      correct: "zamykám",
      hint: "Od zamykat → tvrdé Y.",
    },
    {
      sentence: "Na jaře sbíráme z břízy sladkou ___.",
      options: ["mízu", "mýzu"],
      correct: "mízu",
      hint: "Míza → měkké Í.",
    },
    {
      sentence: "Tady na lavičce je moje oblíbené ___.",
      options: ["místo", "mýsto"],
      correct: "místo",
      hint: "Místo → měkké Í.",
    },
  ],
  // Sada 8
  [
    {
      sentence: "K naší chatě se ___ zatoulaný pes.",
      options: ["přichomýtl", "přichomítl"],
      correct: "přichomýtl",
      hint: "Od nachomýtnout se → tvrdé Ý.",
    },
    {
      sentence: "V zimě jsme si povídali o ___.",
      options: ["myslivosti", "mislivosti"],
      correct: "myslivosti",
      hint: "Od myslit → tvrdé Y.",
    },
    {
      sentence: "To byl od tebe moc ___ dárek.",
      options: ["milý", "mylý"],
      correct: "milý",
      hint: "Hodný = milý (měkké I).",
    },
    {
      sentence: "V obchodě jsme si koupili nové ___.",
      options: ["misky", "mysky"],
      correct: "misky",
      hint: "Miska → měkké I.",
    },
    {
      sentence: "Celou cestu jsme ___ o prázdninách.",
      options: ["přemýšleli", "přemíšleli"],
      correct: "přemýšleli",
      hint: "Od myslit → tvrdé Ý.",
    },
    {
      sentence: "Auto na náledí dostalo ___.",
      options: ["smyk", "smik"],
      correct: "smyk",
      hint: "Smyk → tvrdé Y.",
    },
    {
      sentence: "Všechno nakonec dobře dopadlo bez ___.",
      options: ["omylu", "omilu"],
      correct: "omylu",
      hint: "Od mýlit se → tvrdé Y.",
    },
    {
      sentence: "Na půdě jsme slyšeli šustit ___.",
      options: ["myši", "miši"],
      correct: "myši",
      hint: "Od myš → tvrdé Y.",
    },
  ],
  // Sada 9
  [
    {
      sentence: "V koutě se schovala malá ___.",
      options: ["myška", "miška"],
      correct: "myška",
      hint: "Od myš → tvrdé Y.",
    },
    {
      sentence: "Teto, namaluj ___ prosím kočičku.",
      options: ["mi", "my"],
      correct: "mi",
      hint: "Mně = mi (měkké I).",
    },
    {
      sentence: "Spolu s bratrem ___ rádi hrajeme šachy.",
      options: ["my", "mi"],
      correct: "my",
      hint: "Všichni dohromady = my (tvrdé Y).",
    },
    {
      sentence: "Z pampelišky odlétlo lehké ___.",
      options: ["chmýříčko", "chmíříčko"],
      correct: "chmýříčko",
      hint: "Od chmýří → tvrdé Ý.",
    },
    {
      sentence: "Na zdi visel nový ___ na dveře.",
      options: ["zámek", "zámik"],
      correct: "zámek",
      hint: "Zámek od zamykat.",
    },
    {
      sentence: "Kuchařka začala ___ omáčku v hrnci.",
      options: ["míchat", "mýchat"],
      correct: "míchat",
      hint: "Míchat → měkké Í.",
    },
    {
      sentence: "Při běhu si musíme ___ nohy.",
      options: ["namydlit", "namidlit"],
      correct: "namydlit",
      hint: "Od mýdlo → tvrdé Y.",
    },
    {
      sentence: "V dálce se ozval hlasitý ___.",
      options: ["smích", "smyk"],
      correct: "smích",
      hint: "Smích → měkké Í.",
    },
  ],
  // Sada 10
  [
    {
      sentence: "Ve vesnici se nachází stará ___.",
      options: ["mýtnice", "mítnice"],
      correct: "mýtnice",
      hint: "Od mýto → tvrdé Ý.",
    },
    {
      sentence: "V lese jsme našli vysoký ___.",
      options: ["komín", "komýn"],
      correct: "komín",
      hint: "Komín → měkké Í.",
    },
    {
      sentence: "Na louce se pásly dvě srnky a hlídal je ___.",
      options: ["myslivec", "mislivec"],
      correct: "myslivec",
      hint: "Od myslit → tvrdé Y.",
    },
    {
      sentence: "Děti se učí, jak se v lese nemá ___.",
      options: ["mýtit", "mítit"],
      correct: "mýtit",
      hint: "Kácet stromy = mýtit (tvrdé Ý).",
    },
    {
      sentence: "Koupili jsme si sladké lesní ___.",
      options: ["maliny", "malyny"],
      correct: "maliny",
      hint: "Maliny → měkké I.",
    },
    {
      sentence: "Na hladině plavaly barevné ___.",
      options: ["mydlinky", "midlinky"],
      correct: "mydlinky",
      hint: "Od mýdlo → tvrdé Y.",
    },
    {
      sentence: "Po celém těle jsem byl ___.",
      options: ["ochmýřený", "ochmířený"],
      correct: "ochmýřený",
      hint: "Od chmýří → tvrdé Ý.",
    },
    {
      sentence: "Při testu jsem se tentokrát vůbec ___.",
      options: ["nezmýlil", "nezmílil"],
      correct: "nezmýlil",
      hint: "Od mýlit se → tvrdé Ý.",
    },
  ],
];

function renderGates(container, setNum) {
  let questions =
    setNum === 11
      ? shuffle(r1Sets.flat()).slice(0, 8)
      : shuffle(r1Sets[setNum - 1] || r1Sets[0]);
  let idx = 0;

  function draw() {
    const q = questions[idx];
    state.currentHint = q.hint;
    const opts = shuffle(q.options);
    container.innerHTML = `
      <div class="mirror-sentence-box">
        <div class="step-counter">${setNum === 11 ? "🎲 Náhodný mix" : `Sada ${setNum}`} • Věta ${idx + 1} z ${questions.length}</div>
        <div>${q.sentence}</div>
      </div>
      <div class="gates-row">
        ${opts
          .map(
            (opt) => `
          <button class="toll-gate-btn" data-val="${opt}">
            <span class="gate-bar">🚧</span>
            <span class="gate-word">${opt}</span>
            <span class="gate-sub">Zvednout závoru</span>
          </button>`,
          )
          .join("")}
      </div>
    `;
    container.querySelectorAll(".toll-gate-btn").forEach((btn) => {
      btn.onclick = () => {
        if (btn.dataset.val === q.correct) {
          playSuccess();
          idx++;
          if (idx < questions.length) {
            document.getElementById("station-feedback").classList.add("hidden");
            draw();
          } else {
            completeSet(1, setNum);
          }
        } else {
          recordMistake(`${q.correct} (zvolil „${btn.dataset.val}“)`);
          playError();
          showFeedback(`Pozor! ${q.hint}`, false);
        }
      };
    });
  }
  draw();
}

/* === 2. TRUHLIČKY – 5 UNIKÁTNÍCH SAD (3 TRUHLIČKY + KOŠ) + 6. NÁHODNÝ MIX === */
const r2SetsM = [
  // Sada 1: MYŠ / MÝDLO / ZAMYKAT
  {
    title: "1. část: Myš, mýdlo a zamykat",
    chests: [
      { id: "mys", title: "1. MYŠ" },
      { id: "mydlo", title: "2. MÝDLO" },
      { id: "zamykat", title: "3. ZAMYKAT" },
    ],
    cards: [
      { w: "myška", target: "mys" },
      { w: "myšák", target: "mys" },
      { w: "myší", target: "mys" },
      { w: "mydlinky", target: "mydlo" },
      { w: "namydlit", target: "mydlo" },
      { w: "mýdlový", target: "mydlo" },
      { w: "odemykat", target: "zamykat" },
      { w: "zámek", target: "zamykat" },
      { w: "uzamknout", target: "zamykat" },
      { w: "miska", target: "trap" },
      { w: "míchat", target: "trap" },
      { w: "milý", target: "trap" },
    ],
  },
  // Sada 2: HMYZ / SMYK / CHMÝŘÍ
  {
    title: "2. část: Hmyz, smyk a chmýří",
    chests: [
      { id: "hmyz", title: "1. HMYZ" },
      { id: "smyk", title: "2. SMYK" },
      { id: "chmyri", title: "3. CHMÝŘÍ" },
    ],
    cards: [
      { w: "hmyzí", target: "hmyz" },
      { w: "hmyzožravý", target: "hmyz" },
      { w: "hmýřit se", target: "hmyz" },
      { w: "smyčka", target: "smyk" },
      { w: "průsmyk", target: "smyk" },
      { w: "smýkat", target: "smyk" },
      { w: "chmýříčko", target: "chmyri" },
      { w: "ochmýřený", target: "chmyri" },
      { w: "bílé chmýří", target: "chmyri" },
      { w: "smích", target: "trap" },
      { w: "míza", target: "trap" },
      { w: "komín", target: "trap" },
    ],
  },
  // Sada 3: MÝTO / MÝTIT / MÝLIT SE
  {
    title: "3. část: Mýto, mýtit a mýlit se",
    chests: [
      { id: "myto", title: "1. MÝTO" },
      { id: "mytit", title: "2. MÝTIT" },
      { id: "mylit", title: "3. MÝLIT SE" },
    ],
    cards: [
      { w: "mýtné", target: "myto" },
      { w: "mýtná brána", target: "myto" },
      { w: "mýtnice", target: "myto" },
      { w: "mýtina", target: "mytit" },
      { w: "vymýtit", target: "mytit" },
      { w: "vymýcený", target: "mytit" },
      { w: "omyl", target: "mylit" },
      { w: "neomylný", target: "mylit" },
      { w: "zmýlit se", target: "mylit" },
      { w: "místo", target: "trap" },
      { w: "malina", target: "trap" },
      { w: "mírný", target: "trap" },
    ],
  },
  // Sada 4: MÝVAL / MYSLIT / NACHOMÝTNOUT SE
  {
    title: "4. část: Mýval, myslit a nachomýtnout se",
    chests: [
      { id: "myval", title: "1. MÝVAL" },
      { id: "myslit", title: "2. MYSLIT" },
      { id: "nachomytnout", title: "3. NACHOMÝTNOUT SE" },
    ],
    cards: [
      { w: "mývalí", target: "myval" },
      { w: "zvíře mýval", target: "myval" },
      { w: "mýval Míša", target: "myval" },
      { w: "myslivec", target: "myslit" },
      { w: "přemýšlet", target: "myslit" },
      { w: "myšlenka", target: "myslit" },
      { w: "nachomýtl se", target: "nachomytnout" },
      { w: "přichomýtnout se", target: "nachomytnout" },
      { w: "ochomýtat se", target: "nachomytnout" },
      { w: "míval (dříve měl)", target: "trap" },
      { w: "mít (vlastnit)", target: "trap" },
      { w: "mi (mně)", target: "trap" },
    ],
  },
  // Sada 5: MÝT / MYŠ / SMYK
  {
    title: "5. část: Mýt, myš a smyk",
    chests: [
      { id: "myt", title: "1. MÝT" },
      { id: "mys", title: "2. MYŠ" },
      { id: "smyk", title: "3. SMYK" },
    ],
    cards: [
      { w: "umýt", target: "myt" },
      { w: "umyvadlo", target: "myt" },
      { w: "mýt ruce", target: "myt" },
      { w: "myška", target: "mys" },
      { w: "myší", target: "mys" },
      { w: "myšák", target: "mys" },
      { w: "smyčka", target: "smyk" },
      { w: "průsmyk", target: "smyk" },
      { w: "smýkat", target: "smyk" },
      { w: "mít (kolo)", target: "trap" },
      { w: "mísa", target: "trap" },
      { w: "smích", target: "trap" },
    ],
  },
];

function renderChests(container, setNum) {
  const cur =
    setNum === 6
      ? r2SetsM[Math.floor(Math.random() * r2SetsM.length)]
      : r2SetsM[setNum - 1] || r2SetsM[0];

  let remaining = shuffle(cur.cards);
  const placed = { trap: [] };
  cur.chests.forEach((ch) => (placed[ch.id] = []));
  let selectedWord = null;

  function checkAndPlace(wordObj, targetId) {
    if (wordObj.target === targetId) {
      playSuccess();
      remaining = remaining.filter((c) => c.w !== wordObj.w);
      placed[targetId].push(wordObj.w);
      selectedWord = null;
      document.getElementById("station-feedback").classList.add("hidden");
      draw();
      if (remaining.length === 0) {
        completeSet(2, setNum);
      }
    } else {
      recordMistake(`Truhličky: „${wordObj.w}“`);
      playError();
      const targetName =
        targetId === "trap"
          ? "Koš na chytáky"
          : cur.chests.find((c) => c.id === targetId)?.title || "truhličky";
      showFeedback(
        `Slovo „${wordObj.w}“ nepatří do ${targetName}! Zkus to znovu.`,
        false,
      );
    }
  }

  function draw() {
    state.currentHint =
      "Klikni na kartičku se slovem a pak na správnou truhličku (nebo ji přetáhni). Nepříbuzná slova patří do koše!";

    const cardsHtml = remaining
      .map(
        (c, i) => `
      <div class="drag-card ${selectedWord && selectedWord.w === c.w ? "selected-card" : ""}"
           draggable="true"
           data-idx="${i}"
           onclick="window._chestSelectCard(${i})"
           ondragstart="window._chestDragStart(event, ${i})">
        🍃 ${c.w}
      </div>`,
      )
      .join("");

    const chestsHtml = cur.chests
      .map(
        (ch) => `
      <div class="chest-dropzone chest-mini"
           onclick="window._chestDrop('${ch.id}')"
           ondragover="event.preventDefault(); this.classList.add('drag-over')"
           ondragleave="this.classList.remove('drag-over')"
           ondrop="event.preventDefault(); this.classList.remove('drag-over'); window._chestDrop('${ch.id}')">
        <div class="chest-emoji-icon">🧰</div>
        <h4>${ch.title}</h4>
        <div class="chest-items">
          ${placed[ch.id].map((w) => `<span class="sorted-badge">${w}</span>`).join("")}
        </div>
      </div>`,
      )
      .join("");

    container.innerHTML = `
      <div style="text-align: center; margin-bottom: 10px;">
        <span class="step-counter">${setNum === 6 ? "🎲 Náhodný mix" : `Sada ${setNum}`} • ${cur.title} • Zbývá kartiček: ${remaining.length}</span>
      </div>
      <div class="drag-words-pool">${cardsHtml}</div>
      <div class="three-chests-row">${chestsHtml}</div>
      <div class="chest-dropzone trap-zone"
           onclick="window._chestDrop('trap')"
           ondragover="event.preventDefault(); this.classList.add('drag-over')"
           ondragleave="this.classList.remove('drag-over')"
           ondrop="event.preventDefault(); this.classList.remove('drag-over'); window._chestDrop('trap')">
        <div class="trap-header">🗑️ Koš na chytáky (nepříbuzná slova) – sem odlož slova, která nepatří ani do jedné truhličky</div>
        <div class="chest-items">
          ${placed.trap.map((w) => `<span class="trap-badge">${w}</span>`).join("")}
        </div>
      </div>
    `;
  }

  window._chestSelectCard = (i) => {
    selectedWord = remaining[i];
    draw();
  };
  window._chestDragStart = (e, i) => {
    selectedWord = remaining[i];
    e.dataTransfer.setData("text/plain", String(i));
  };
  window._chestDrop = (targetId) => {
    if (!selectedWord) return;
    checkAndPlace(selectedWord, targetId);
  };

  draw();
}

/* === 3. STEZKA PŘES LESNÍ MÝTINU – 10 PEVNÝCH SAD PO 6 KROCÍCH === */
const r3MasterPool = [
  {
    good: {
      label: "Uprostřed lesa se rozprostírá slunná mýtina.",
      hint: "„mýtina“ (od MÝTIT) → tvrdé Ý.",
    },
    bad: {
      label: "Na konci stezky je malá lesní mítina.",
      hint: "„mýtina“ se píše s tvrdým Ý.",
    },
  },
  {
    good: {
      label: "Na keři v lese dozrály sladké červené maliny.",
      hint: "„maliny“ není vyjmenované slovo → měkké I.",
    },
    bad: {
      label: "Do košíku jsme nasbírali čerstvé malyny.",
      hint: "„maliny“ mají měkké I.",
    },
  },
  {
    good: {
      label: "Kolem lesní studánky bzučel drobný hmyz.",
      hint: "„hmyz“ je vyjmenované slovo → tvrdé Y.",
    },
    bad: {
      label: "Nad loukou poletoval všelijaký hmiz.",
      hint: "„hmyz“ má tvrdé Y.",
    },
  },
  {
    good: {
      label: "Ze střechy hájenky stoupá bílý kouř z komína.",
      hint: "„komína“ není vyjmenované slovo → měkké Í.",
    },
    bad: {
      label: "Vlaštovka usedla na vysoký cihlový komýn.",
      hint: "„komín“ má měkké Í.",
    },
  },
  {
    good: {
      label: "Po umytí rukou zůstaly v umyvadle bílé mydlinky.",
      hint: "„umytí“ i „mydlinky“ mají tvrdé Y.",
    },
    bad: {
      label: "Na dlani se mi vytvořily voňavé midlinky.",
      hint: "„mydlinky“ (od MÝDLO) mají tvrdé Y.",
    },
  },
  {
    good: {
      label: "Našli jsme tajné místo pod starým dubem.",
      hint: "„místo“ není vyjmenované slovo → měkké Í.",
    },
    bad: {
      label: "Tohle je naše nejoblíbenější mýsto v lese.",
      hint: "„místo“ má měkké Í.",
    },
  },
  {
    good: {
      label: "Auto dostalo na namrzlé silnici nebezpečný smyk.",
      hint: "„smyk“ je vyjmenované slovo → tvrdé Y.",
    },
    bad: {
      label: "Sáně dostaly v zatáčce prudký smik.",
      hint: "„smyk“ má tvrdé Y.",
    },
  },
  {
    good: {
      label: "Nezapomeň večer pečlivě zamykat zahradní branku.",
      hint: "„zamykat“ je vyjmenované slovo → tvrdé Y.",
    },
    bad: {
      label: "Hajný začal těžkým klíčem zamikat dveře.",
      hint: "„zamykat“ má tvrdé Y.",
    },
  },
  {
    good: {
      label: "Z poraněné kůry smrku vytékala lepkavá míza.",
      hint: "„míza“ není vyjmenované slovo → měkké Í.",
    },
    bad: {
      label: "Na kmeni stromu se leskla pryskyřičná mýza.",
      hint: "„míza“ má měkké Í.",
    },
  },
  {
    good: {
      label: "Vítr rozfoukal po louce bílé chmýří pampelišek.",
      hint: "„chmýří“ je vyjmenované slovo → tvrdé Ý.",
    },
    bad: {
      label: "Ptáčata v hnízdě mají ještě jemné chmíří.",
      hint: "„chmýří“ má tvrdé Ý.",
    },
  },
  {
    good: {
      label: "Včera vál přes mýtinu jen mírný vánek.",
      hint: "„mírný“ (od mír) má měkké Í.",
    },
    bad: {
      label: "Od potoka foukal příjemný a mýrný vítr.",
      hint: "„mírný“ má měkké Í.",
    },
  },
  {
    good: {
      label: "Ten starý myslivec se v lese nikdy nezmýlí.",
      hint: "„myslivec“ i „nezmýlí“ mají tvrdé Y/Ý.",
    },
    bad: {
      label: "Ani zkušený stopař se občas nezmílí v cestě.",
      hint: "„nezmýlí“ (od MÝLIT SE) má tvrdé Ý.",
    },
  },
  {
    good: {
      label: "K našemu táboráku se náhodou nachomýtl zvědavý ježek.",
      hint: "„nachomýtl“ → tvrdé Ý.",
    },
    bad: {
      label: "Kolem stanu se přichomítl malý zatoulaný pes.",
      hint: "„přichomýtl“ má tvrdé Ý.",
    },
  },
  {
    good: {
      label: "Horský průsmyk byl po nočním dešti rozblácený.",
      hint: "„průsmyk“ (od SMYK) → tvrdé Y.",
    },
    bad: {
      label: "Úzký skalní průsmik vedl na druhou stranu hory.",
      hint: "„průsmyk“ má tvrdé Y.",
    },
  },
  {
    good: {
      label: "Každý strážce přírody musí o lese přemýšlet.",
      hint: "„přemýšlet“ (od MYSLIT) → tvrdé Ý.",
    },
    bad: {
      label: "Dlouho jsme museli přemíšlet nad těžkou hádankou.",
      hint: "„přemýšlet“ má tvrdé Ý.",
    },
  },
  {
    good: {
      label: "Dědeček míval na zahradě velký dřevěný stůl.",
      hint: "„míval“ (dříve měl) → měkké Í.",
    },
    bad: {
      label: "U potoka si oplachoval tlapky pruhovaný míval.",
      hint: "Zvíře „mýval“ má tvrdé Ý.",
    },
  },
  {
    good: {
      label: "Před jídlem si musíme pořádně mýt ruce.",
      hint: "Čistit vodou = „mýt“ (tvrdé Ý).",
    },
    bad: {
      label: "Chtěl bych mýt doma malého křečka.",
      hint: "Vlastnit = „mít“ (měkké Í).",
    },
  },
  {
    good: {
      label: "Podej mi prosím ten proutěný košík na houby.",
      hint: "Mně = „mi“ (měkké I).",
    },
    bad: {
      label: "Mi všichni půjdeme v sobotu na výlet.",
      hint: "Všichni = „my“ (tvrdé Y).",
    },
  },
];

const r3Sets = [
  [0, 1, 2, 3, 4, 5],
  [6, 7, 8, 9, 10, 11],
  [12, 13, 14, 15, 16, 17],
  [0, 4, 6, 8, 10, 14],
  [1, 3, 5, 7, 11, 12],
  [2, 5, 9, 13, 15, 16],
  [0, 2, 7, 9, 14, 17],
  [3, 4, 8, 11, 13, 15],
  [1, 6, 10, 12, 16, 17],
  [0, 3, 6, 9, 12, 15],
];

function renderMaze(container, setNum) {
  const pathCoords = [
    [0, 0],
    [1, 0],
    [2, 0],
    [2, 1],
    [2, 2],
    [3, 2],
    [3, 3],
  ];

  const steps =
    setNum === 11
      ? shuffle(r3MasterPool).slice(0, 6)
      : (r3Sets[setNum - 1] || r3Sets[0]).map((i) => r3MasterPool[i]);

  let stepIdx = 0;
  let hasWeb = false;
  let swapOrder = false;

  function renderSvgMaze(currentStep, showWeb) {
    const cell = 68,
      pad = 16,
      w = 4 * cell + pad * 2,
      h = 4 * cell + pad * 2;
    const isPath = (c, r) =>
      pathCoords.some(([pc, pr]) => pc === c && pr === r);
    const isVisited = (c, r) =>
      pathCoords
        .slice(0, currentStep + 1)
        .some(([pc, pr]) => pc === c && pr === r);

    let cellsSvg = "";
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const x = pad + c * cell,
          y = pad + r * cell;
        cellsSvg += !isPath(c, r)
          ? `<rect x="${x + 2}" y="${y + 2}" width="${cell - 4}" height="${cell - 4}" rx="12" fill="#2d6a4f" stroke="#1b4332" stroke-width="2.5" />`
          : `<rect x="${x + 2}" y="${y + 2}" width="${cell - 4}" height="${cell - 4}" rx="12" fill="${isVisited(c, r) ? "rgba(254,243,199,0.96)" : "rgba(255,251,235,0.8)"}" stroke="${isVisited(c, r) ? "#f59e0b" : "rgba(116,198,157,0.65)"}" stroke-width="2" />`;
      }
    }

    const goal = pathCoords[pathCoords.length - 1];
    const cur = pathCoords[currentStep];
    return `
      <svg viewBox="0 0 ${w} ${h}" class="maze-svg-board">
        <rect x="3" y="3" width="${w - 6}" height="${h - 6}" rx="20" fill="rgba(19,34,23,0.88)" stroke="#52b788" stroke-width="4" />
        ${cellsSvg}
        <g transform="translate(${pad + goal[0] * cell + cell / 2}, ${pad + goal[1] * cell + cell / 2})">
          <circle r="22" fill="#fef08a" /><text y="8" text-anchor="middle" font-size="26">🏆</text>
        </g>
        <g transform="translate(${pad + cur[0] * cell + cell / 2}, ${pad + cur[1] * cell + cell / 2})">
          <circle r="23" fill="${showWeb ? "#fee2e2" : "#fffbeb"}" stroke="${showWeb ? "#dc2626" : "#d97706"}" stroke-width="3" />
          <text y="8" text-anchor="middle" font-size="25">${showWeb ? "🕸️" : "🦝"}</text>
        </g>
      </svg>
    `;
  }

  function choose(isGood) {
    const s = steps[stepIdx];
    if (isGood) {
      hasWeb = false;
      document.getElementById("station-feedback").classList.add("hidden");
      playSuccess();
      stepIdx++;
      swapOrder = Math.random() > 0.5;
      if (stepIdx >= steps.length) {
        container.innerHTML = `
          <div class="maze-layout">
            ${renderSvgMaze(steps.length, false)}
            <div class="maze-controls-card">
              <div class="step-counter">Cíl dosažen! 6 / 6 kroků</div>
              <p class="maze-prompt">🦝 Mýval Míša úspěšně přešel stezku přes mýtinu!</p>
            </div>
          </div>`;
        completeSet(3, setNum);
      } else draw();
    } else {
      recordMistake(`Stezka: „${s.bad.label}“`);
      playError();
      hasWeb = true;
      if (stepIdx > 0) stepIdx--;
      swapOrder = Math.random() > 0.5;
      draw();
      showFeedback(`${s.bad.hint} Vracíš se o políčko zpět!`, false);
    }
  }

  function draw() {
    const s = steps[stepIdx];
    state.currentHint = s.good.hint;
    const btnGood = `<button class="maze-sign-btn" onclick="window._mazePick(true)">🪧 ${s.good.label}</button>`;
    const btnBad = `<button class="maze-sign-btn" onclick="window._mazePick(false)">🪧 ${s.bad.label}</button>`;
    container.innerHTML = `
      <div class="maze-layout">
        ${renderSvgMaze(stepIdx, hasWeb)}
        <div class="maze-controls-card">
          <div class="step-counter">${setNum === 11 ? "🎲 Náhodný mix" : `Sada ${setNum}`} • Krok ${stepIdx + 1} z ${steps.length}</div>
          <p class="maze-prompt">Vyber pravopisně správnou větu:</p>
          <div class="maze-signs-col">${swapOrder ? btnBad + btnGood : btnGood + btnBad}</div>
        </div>
      </div>`;
  }

  window._mazePick = choose;
  draw();
}

/* === 4. ZÁPISNÍK LESNÍHO STRÁŽCE – 10 UNIKÁTNÍCH ZÁPISŮ (KAŽDÝ 3 CHYBY) === */
function mkLetter(title, hint, text) {
  return {
    title,
    hint,
    tokens: text
      .trim()
      .split(/\s+/)
      .map((w) => {
        if (w.includes("|")) {
          const [bad, fix] = w.split("|");
          return { t: bad, err: true, fix };
        }
        return { t: w, err: false };
      }),
  };
}

const r4SetsM = [
  mkLetter(
    "Ranní pochůzka kolem potoka",
    "Hledej 3 chyby: zamykat, hmyz a chmýří.",
    "Dnes ráno jsem musel zamikat|zamykat bránu u potoka. Nad vodou bzučel drobný hmiz.|hmyz. V trávě rostly sladké maliny a létalo bílé chmíří.|chmýří.",
  ),
  mkLetter(
    "Vzkaz od mývala Míši",
    "Hledej 3 chyby: mýdlem, myška a mýval.",
    "Milý kamaráde, před jídlem si umyj tlapky voňavým mídlem.|mýdlem. Na stole stojí velká miska a malá miška.|myška. Zdraví tě tvůj míval|mýval Míša.",
  ),
  mkLetter(
    "Zpráva od staré mýtné brány",
    "Hledej 3 chyby: mýtina, mýto a smyk.",
    "Za kopcem začíná široká lesní mítina.|mýtina. Na tomto místě se dříve platilo míto.|mýto. Na cestě dostal vozík smik,|smyk, ale vše skončilo smíchem.",
  ),
  mkLetter(
    "Poznámka myslivce",
    "Hledej 3 chyby: myslivec, nezmýlí a přichomýtl.",
    "Zkušený mislivec|myslivec se v lese nikdy nezmílí.|nezmýlí. K našemu stanu se včera přichomítl|přichomýtl malý zatoulaný pes.",
  ),
  mkLetter(
    "Výlet do horského průsmyku",
    "Hledej 3 chyby: průsmyk, přemýšlet a umýt.",
    "Úzký skalní průsmik|průsmyk vedl přes kopec. Museli jsme dlouho přemíšlet,|přemýšlet, kde si můžeme umít|umýt zablácené boty.",
  ),
  mkLetter(
    "Zápis z lesní školky",
    "Hledej 3 chyby: vymýtit, mydlinky a myš.",
    "Dřevorubci museli vimítit|vymýtit staré stromy. Děti foukaly barevné midlinky|mydlinky a v trávě se mihla malá miš.|myš.",
  ),
  mkLetter(
    "Podvečerní hlášení",
    "Hledej 3 chyby: odemykat, omyl a hmyzožravý.",
    "Při příchodu jsme museli odemikat|odemykat chatu. Stál se tam drobný omil.|omyl. Ježek je užitečný hmizožravý|hmyzožravý tvor.",
  ),
  mkLetter(
    "Letní den na louce",
    "Hledej 3 chyby: chmýříčko, mývalí a smyčka.",
    "Ve vzduchu létalo jemné chmíříčko|chmýříčko z pampelišek. U potoka jsme našli mívalí|mývalí stopy. Na plotě visela smička|smyčka z provazu.",
  ),
  mkLetter(
    "Hádanka u tábora",
    "Hledej 3 chyby: mýtnice, ochmýřený a neomylný.",
    "U cesty stojí stará mítnice.|mýtnice. V hnízdě seděl malý ochmířený|ochmýřený ptáček. Náš průvodce je téměř neomilný.|neomylný.",
  ),
  mkLetter(
    "Večerní zpráva ze srubu",
    "Hledej 3 chyby: myší, myšlenka a nachomýtl.",
    "Na půdě jsme slyšeli miší|myší pískání. Napadla mě dobrá mišlenka.|myšlenka. U dveří se zrovna nachomítl|nachomýtl náš kocour.",
  ),
];

function renderBook(container, setNum) {
  const cur =
    setNum === 11
      ? r4SetsM[Math.floor(Math.random() * r4SetsM.length)]
      : r4SetsM[setNum - 1] || r4SetsM[0];

  let selected = new Set();
  let evaluated = false;

  function toggleWord(idx) {
    if (evaluated) return;
    document.getElementById("station-feedback").classList.add("hidden");
    if (selected.has(idx)) {
      selected.delete(idx);
    } else {
      if (selected.size >= 3) {
        showFeedback("Už máš označená 3 slova! Jedno nejprve odklikni.", false);
        return;
      }
      selected.add(idx);
    }
    draw();
  }

  function submitLetter() {
    if (evaluated) return;
    if (selected.size < 3) {
      showFeedback(`Označil jsi zatím jen ${selected.size} ze 3 slov.`, false);
      return;
    }

    let correctCount = 0;
    selected.forEach((idx) => {
      if (cur.tokens[idx].err) correctCount++;
    });

    evaluated = true;
    draw();

    if (correctCount === 3) {
      completeSet(4, setNum);
    } else {
      recordMistake(`Zápisník (${cur.title}): našel ${correctCount}/3 chyb`);
      playError();
      showFeedback(
        `Správně jsi našel ${correctCount} ze 3 chyb. Zkus to opravit znovu!`,
        false,
      );
    }
  }

  function retryLetter() {
    selected.clear();
    evaluated = false;
    document.getElementById("station-feedback").classList.add("hidden");
    draw();
  }

  function draw() {
    state.currentHint = cur.hint;
    const allCorrect =
      evaluated &&
      selected.size === 3 &&
      [...selected].every((i) => cur.tokens[i].err);

    const wordsHtml = cur.tokens
      .map((tok, idx) => {
        const isSel = selected.has(idx);
        let cls = "book-word";
        let displayText = tok.t;
        if (!evaluated && isSel) cls += " book-word-selected";
        else if (evaluated && isSel && tok.err) {
          cls += " found-error";
          displayText = tok.fix;
        } else if (evaluated && isSel && !tok.err) cls += " book-word-wrong";
        return `<span class="${cls}" onclick="window._bookToggle(${idx})">${displayText}</span>`;
      })
      .join(" ");

    container.innerHTML = `
      <div style="text-align: center; margin-bottom: 10px;">
        <span class="step-counter">${setNum === 11 ? "🎲 Náhodný mix" : `Sada ${setNum}`} • ${cur.title} • Označeno: ${selected.size} / 3 slov</span>
      </div>
      <div class="book-page">${wordsHtml}</div>
      <div style="text-align: center; margin-top: 14px;">
        ${
          !evaluated
            ? `<button class="btn-primary" onclick="window._bookSubmit()">✉️ Zkontrolovat zápis (${selected.size}/3)</button>`
            : !allCorrect
              ? `<button class="btn-primary" onclick="window._bookRetry()">🔄 Opravit výběr</button>`
              : ""
        }
      </div>
    `;
  }

  window._bookToggle = toggleWord;
  window._bookSubmit = submitLetter;
  window._bookRetry = retryLetter;
  draw();
}

/* === 5. LESNÍ VÁHA U PAŘEZU – 10 UNIKÁTNÍCH SAD PO 4 HÁDANKÁCH === */
const r5SetsM = [
  // Sada 1
  [
    {
      question:
        "Jak se říká jemnému, lehounkému peříčku nebo bílým chomáčkům pampelišky?",
      options: [
        {
          text: "chmýří",
          ok: true,
          explain: "„chmýří“ je vyjmenované slovo po M → tvrdé Ý.",
        },
        { text: "chmíří", ok: false, hint: "Patří tam tvrdé Ý." },
        { text: "míza", ok: false, hint: "„míza“ je šťáva uvnitř stromu." },
      ],
    },
    {
      question:
        "Jak se nazýval poplatek, který se dříve platil za průjezd přes most nebo bránu?",
      options: [
        {
          text: "mýto",
          ok: true,
          explain: "„mýto“ je vyjmenované slovo po M → tvrdé Ý.",
        },
        { text: "míto", ok: false, hint: "Patří tam tvrdé Ý." },
        { text: "místo", ok: false, hint: "„místo“ označuje polohu." },
      ],
    },
    {
      question:
        "Jakým slovem označíme kácení stromů v lese, po kterém vznikne volná mýtina?",
      options: [
        {
          text: "mýtit",
          ok: true,
          explain: "„mýtit“ je vyjmenované slovo po M → tvrdé Ý.",
        },
        { text: "mítit", ok: false, hint: "Patří tam tvrdé Ý." },
        { text: "míchat", ok: false, hint: "„míchat“ znamená promíchávat." },
      ],
    },
    {
      question:
        "Jak jedním slovem nazveme uklouznutí kol auta nebo saní na ledu?",
      options: [
        {
          text: "smyk",
          ok: true,
          explain: "„smyk“ je vyjmenované slovo po M → tvrdé Y.",
        },
        { text: "smik", ok: false, hint: "Patří tam tvrdé Y." },
        { text: "smích", ok: false, hint: "„smích“ je projev radosti." },
      ],
    },
  ],
  // Sada 2
  [
    {
      question: "Jak se jmenuje drobný lesní hlodavec s dlouhým ocáskem?",
      options: [
        {
          text: "myš",
          ok: true,
          explain: "„myš“ je první vyjmenované slovo po M → tvrdé Y.",
        },
        { text: "miš", ok: false, hint: "Patří tam tvrdé Y." },
        { text: "mýval", ok: false, hint: "„mýval“ je větší šelma." },
      ],
    },
    {
      question:
        "Co používáme spolu s vodou k mytí rukou, aby vznikly bublinky?",
      options: [
        {
          text: "mýdlo",
          ok: true,
          explain: "„mýdlo“ je vyjmenované slovo po M → tvrdé Ý.",
        },
        { text: "mídlo", ok: false, hint: "Patří tam tvrdé Ý." },
        { text: "mísa", ok: false, hint: "„mísa“ je nádoba." },
      ],
    },
    {
      question: "Jaké sloveso vyjadřuje činnost, kdy otáčíme klíčem v zámku?",
      options: [
        {
          text: "zamykat",
          ok: true,
          explain: "„zamykat“ je vyjmenované slovo po M → tvrdé Y.",
        },
        { text: "zamikat", ok: false, hint: "Patří tam tvrdé Y." },
        { text: "míchat", ok: false, hint: "„míchat“ znamená promíchávat." },
      ],
    },
    {
      question: "Jak souhrnně nazýváme všechny brouky, včely, motýly a komáry?",
      options: [
        {
          text: "hmyz",
          ok: true,
          explain: "„hmyz“ je vyjmenované slovo po M → tvrdé Y.",
        },
        { text: "hmiz", ok: false, hint: "Patří tam tvrdé Y." },
        { text: "myš", ok: false, hint: "„myš“ je hlodavec." },
      ],
    },
  ],
  // Sada 3
  [
    {
      question:
        "Jak řekneme, když se někdo náhodou a nečekaně objeví na nějakém místě?",
      options: [
        {
          text: "nachomýtnout se",
          ok: true,
          explain: "„nachomýtnout se“ → tvrdé Ý.",
        },
        { text: "nachomítnout se", ok: false, hint: "Patří tam tvrdé Ý." },
        {
          text: "namydlit se",
          ok: false,
          hint: "To znamená potřít se mýdlem.",
        },
      ],
    },
    {
      question: "Jak se říká medvídkovi s černou maskou kolem očí?",
      options: [
        { text: "mýval", ok: true, explain: "„mýval“ → tvrdé Ý." },
        { text: "míval", ok: false, hint: "„míval“ znamená dříve měl." },
        { text: "myslivec", ok: false, hint: "„myslivec“ je člověk." },
      ],
    },
    {
      question:
        "Jak jedním slovem nazveme úzký horský průchod mezi dvěma hřebeny hor?",
      options: [
        {
          text: "průsmyk",
          ok: true,
          explain: "„průsmyk“ (od SMYK) → tvrdé Y.",
        },
        { text: "průsmik", ok: false, hint: "Patří tam tvrdé Y." },
        { text: "průhled", ok: false, hint: "To je výhled skrz." },
      ],
    },
    {
      question: "Jaké podstatné jméno znamená chybu nebo nedopatření?",
      options: [
        { text: "omyl", ok: true, explain: "„omyl“ (od MÝLIT SE) → tvrdé Y." },
        { text: "omil", ok: false, hint: "Patří tam tvrdé Y." },
        { text: "smích", ok: false, hint: "„smích“ není chyba." },
      ],
    },
  ],
  // Sada 4
  [
    {
      question: "Jak nazýváme člověka, který se stará o zvěř a les?",
      options: [
        {
          text: "myslivec",
          ok: true,
          explain: "„myslivec“ (od MYSLIT) → tvrdé Y.",
        },
        { text: "mislivec", ok: false, hint: "Patří tam tvrdé Y." },
        { text: "mýtný", ok: false, hint: "„mýtný“ vybíral poplatky." },
      ],
    },
    {
      question: "Jak se říká jemným bílým bublinkám z mýdla?",
      options: [
        {
          text: "mydlinky",
          ok: true,
          explain: "„mydlinky“ (od MÝDLO) → tvrdé Y.",
        },
        { text: "midlinky", ok: false, hint: "Patří tam tvrdé Y." },
        { text: "maliny", ok: false, hint: "„maliny“ jsou lesní plody." },
      ],
    },
    {
      question:
        "Jak se nazývá slunný, otevřený prostor uprostřed lesa po vykácení stromů?",
      options: [
        { text: "mýtina", ok: true, explain: "„mýtina“ (od MÝTIT) → tvrdé Ý." },
        { text: "mítina", ok: false, hint: "Patří tam tvrdé Ý." },
        { text: "místnost", ok: false, hint: "„místnost“ je pokoj." },
      ],
    },
    {
      question: "Co znamená, když je na kmeni stromu lepkavá tekutina?",
      options: [
        {
          text: "míza",
          ok: true,
          explain: "„míza“ není vyjmenované slovo → měkké Í.",
        },
        { text: "mýza", ok: false, hint: "Stromová „míza“ má měkké Í." },
        { text: "mýdlo", ok: false, hint: "„mýdlo“ je na mytí." },
      ],
    },
  ],
  // Sada 5–10 (mixy ze zbývajících pojmů)
  [
    {
      question:
        "Jak se jmenuje sladký červený plod, který roste na lesním keři?",
      options: [
        {
          text: "malina",
          ok: true,
          explain: "„malina“ není vyjmenované slovo → měkké I.",
        },
        { text: "malyna", ok: false, hint: "Patří tam měkké I." },
        { text: "mísa", ok: false, hint: "„mísa“ je nádoba." },
      ],
    },
    {
      question: "Jak se nazývá nádoba na polévku nebo salát?",
      options: [
        { text: "mísa", ok: true, explain: "„mísa“ → měkké Í." },
        { text: "mýsa", ok: false, hint: "Patří tam měkké Í." },
        { text: "myš", ok: false, hint: "„myš“ je zvíře." },
      ],
    },
    {
      question: "Jaký je opak slova „odemykat“?",
      options: [
        { text: "zamykat", ok: true, explain: "„zamykat“ → tvrdé Y." },
        { text: "zamikat", ok: false, hint: "Patří tam tvrdé Y." },
        { text: "vymýtit", ok: false, hint: "To znamená vykácet." },
      ],
    },
    {
      question: "Jaké slovo znamená, že něco vlastníme?",
      options: [
        { text: "mít", ok: true, explain: "Vlastnit = „mít“ (měkké Í)." },
        { text: "mýt", ok: false, hint: "„mýt“ znamená čistit vodou." },
        { text: "my", ok: false, hint: "„my“ jsme všichni." },
      ],
    },
  ],
  [
    {
      question: "Jaké slovo vyjadřuje čištění rukou vodou?",
      options: [
        { text: "mýt", ok: true, explain: "Čistit vodou = „mýt“ (tvrdé Ý)." },
        { text: "mít", ok: false, hint: "„mít“ znamená vlastnit." },
        { text: "mi", ok: false, hint: "„mi“ znamená mně." },
      ],
    },
    {
      question: "Jaký je název pro budovu, kde se vybíral poplatek za průjezd?",
      options: [
        {
          text: "mýtnice",
          ok: true,
          explain: "„mýtnice“ (od MÝTO) → tvrdé Ý.",
        },
        { text: "mítnice", ok: false, hint: "Patří tam tvrdé Ý." },
        { text: "komín", ok: false, hint: "„komín“ je na střeše." },
      ],
    },
    {
      question: "Jak říkáme člověku, který se nikdy nemýlí?",
      options: [
        {
          text: "neomylný",
          ok: true,
          explain: "„neomylný“ (od MÝLIT SE) → tvrdé Y.",
        },
        { text: "neomilný", ok: false, hint: "Patří tam tvrdé Y." },
        { text: "milý", ok: false, hint: "„milý“ znamená hodný." },
      ],
    },
    {
      question: "Jak se jmenuje nápad, který nám přijde na mysl?",
      options: [
        {
          text: "myšlenka",
          ok: true,
          explain: "„myšlenka“ (od MYSLIT) → tvrdé Y.",
        },
        { text: "mišlenka", ok: false, hint: "Patří tam tvrdé Y." },
        { text: "mísa", ok: false, hint: "„mísa“ je nádoba." },
      ],
    },
  ],
  [
    {
      question: "Jak říkáme ježkovi, protože se živí brouky a hmyzem?",
      options: [
        {
          text: "hmyzožravý",
          ok: true,
          explain: "„hmyzožravý“ (od HMYZ) → tvrdé Y.",
        },
        { text: "hmizožravý", ok: false, hint: "Patří tam tvrdé Y." },
        { text: "mývalí", ok: false, hint: "To patří k mývalovi." },
      ],
    },
    {
      question: "Jak se říká části střechy, kudy odchází kouř z kamen?",
      options: [
        { text: "komín", ok: true, explain: "„komín“ → měkké Í." },
        { text: "komýn", ok: false, hint: "Patří tam měkké Í." },
        { text: "mýto", ok: false, hint: "„mýto“ je poplatek." },
      ],
    },
    {
      question: "Jaký je tvar slova „myš“ pro mláďátko nebo malou myš?",
      options: [
        { text: "myška", ok: true, explain: "„myška“ (od MYŠ) → tvrdé Y." },
        { text: "miška", ok: false, hint: "Patří tam tvrdé Y." },
        { text: "miska", ok: false, hint: "„miska“ je nádoba." },
      ],
    },
    {
      question:
        "Jakým slovem označíme dřívější vlastnictví (např. dědeček ___ kolo)?",
      options: [
        { text: "míval", ok: true, explain: "„míval“ (dříve měl) → měkké Í." },
        { text: "mýval", ok: false, hint: "„mýval“ je zvíře." },
        { text: "mýdlo", ok: false, hint: "„mýdlo“ je na mytí." },
      ],
    },
  ],
  [
    {
      question: "Které slovo znamená, že vítr fouká jen slabě a příjemně?",
      options: [
        { text: "mírný", ok: true, explain: "„mírný“ (od mír) → měkké Í." },
        { text: "mýrný", ok: false, hint: "Patří tam měkké Í." },
        { text: "milý", ok: false, hint: "„milý“ je hodný." },
      ],
    },
    {
      question: "Jak se jmenuje uzel nebo oko z provazu?",
      options: [
        { text: "smyčka", ok: true, explain: "„smyčka“ (od SMYK) → tvrdé Y." },
        { text: "smička", ok: false, hint: "Patří tam tvrdé Y." },
        { text: "smích", ok: false, hint: "„smích“ je radost." },
      ],
    },
    {
      question: "Co musíme udělat, když máme zašpiněné ruce od hlíny?",
      options: [
        { text: "umýt", ok: true, explain: "„umýt“ (od MÝT) → tvrdé Ý." },
        { text: "umít", ok: false, hint: "Patří tam tvrdé Ý." },
        { text: "míchat", ok: false, hint: "To se dělá s těstem." },
      ],
    },
    {
      question: "Jaké slovo znamená „všichni dohromady“ (já a moji kamarádi)?",
      options: [
        { text: "my", ok: true, explain: "„my“ (všichni) → tvrdé Y." },
        { text: "mi", ok: false, hint: "„mi“ znamená mně." },
        { text: "mýt", ok: false, hint: "„mýt“ je činnost." },
      ],
    },
  ],
  [
    {
      question: "Jaké slovo znamená „mně“ (jedné osobě)?",
      options: [
        { text: "mi", ok: true, explain: "„mi“ (mně) → měkké I." },
        { text: "my", ok: false, hint: "„my“ znamená všichni." },
        { text: "mít", ok: false, hint: "„mít“ je vlastnit." },
      ],
    },
    {
      question: "Jak se říká jemnému chmýří, kterým je pokryto mládě ptáka?",
      options: [
        {
          text: "ochmýřený",
          ok: true,
          explain: "„ochmýřený“ (od CHMÝŘÍ) → tvrdé Ý.",
        },
        { text: "ochmířený", ok: false, hint: "Patří tam tvrdé Ý." },
        { text: "mírný", ok: false, hint: "„mírný“ znamená slabý." },
      ],
    },
    {
      question: "Jaký je tvar pro domeček určený broučkům a včelkám?",
      options: [
        { text: "hmyzí", ok: true, explain: "„hmyzí“ (od HMYZ) → tvrdé Y." },
        { text: "hmizí", ok: false, hint: "Patří tam tvrdé Y." },
        { text: "myší", ok: false, hint: "To patří k myši." },
      ],
    },
    {
      question: "Jak říkáme činnosti, když v hlavě hledáme řešení úkolu?",
      options: [
        {
          text: "přemýšlet",
          ok: true,
          explain: "„přemýšlet“ (od MYSLIT) → tvrdé Ý.",
        },
        { text: "přemíšlet", ok: false, hint: "Patří tam tvrdé Ý." },
        { text: "mýlit se", ok: false, hint: "To je dělat chybu." },
      ],
    },
  ],
  [
    {
      question: "Jak se říká pokoji uvnitř domu nebo chaty?",
      options: [
        {
          text: "místnost",
          ok: true,
          explain: "„místnost“ (od místo) → měkké Í.",
        },
        { text: "mýstnost", ok: false, hint: "Patří tam měkké Í." },
        { text: "mýtina", ok: false, hint: "„mýtina“ je v lese." },
      ],
    },
    {
      question:
        "Jaké slovo použijeme, když uděláme v kuchyni něco s těstem pomocí vařečky?",
      options: [
        { text: "míchat", ok: true, explain: "„míchat“ → měkké Í." },
        { text: "mýchat", ok: false, hint: "Patří tam měkké Í." },
        { text: "mýtit", ok: false, hint: "„mýtit“ znamená kácet." },
      ],
    },
    {
      question: "Jak říkáme někomu, kdo je hodný, příjemný a laskavý?",
      options: [
        { text: "milý", ok: true, explain: "„milý“ → měkké I." },
        { text: "mylý", ok: false, hint: "Patří tam měkké I." },
        { text: "mýlí", ok: false, hint: "„mýlí“ je od mýlit se." },
      ],
    },
    {
      question: "Jaký je tvar slova „mýto“ pro bránu, kde se platilo?",
      options: [
        {
          text: "mýtná brána",
          ok: true,
          explain: "„mýtná“ (od MÝTO) → tvrdé Ý.",
        },
        { text: "mítná brána", ok: false, hint: "Patří tam tvrdé Ý." },
        { text: "místní brána", ok: false, hint: "To znamená zdejší." },
      ],
    },
  ],
];

const r5MasterPoolM = r5SetsM.flat();

function renderScale(container, setNum) {
  const riddles = (
    setNum === 11
      ? shuffle(r5MasterPoolM).slice(0, 4)
      : r5SetsM[setNum - 1] || r5SetsM[0]
  ).map((r) => ({
    ...r,
    options: shuffle(r.options),
  }));

  let idx = 0;
  let balanced = false;
  let tiltAngle = -12;
  let pickedWord = "???";
  let lastExplanation = "";

  function renderSvgScale(angle, isBalanced, leftWord, rightWord) {
    return `
      <svg viewBox="0 0 560 250" class="modern-scale-svg">
        <rect x="165" y="214" width="230" height="22" rx="11" fill="#1b4332" stroke="#fbbf24" stroke-width="2" />
        <rect x="271" y="54" width="18" height="160" rx="8" fill="#d97706" stroke="#78350f" stroke-width="1.5" />
        <polygon points="280,22 273,34 287,34" fill="${isBalanced ? "#22c55e" : "#f59e0b"}" />
        <g transform="translate(280, 68) rotate(${angle})" style="transition: transform 0.5s ease;">
          <rect x="-185" y="-6" width="370" height="12" rx="6" fill="#d97706" stroke="#78350f" stroke-width="1.5" />
          <g transform="translate(-165, 0) rotate(${-angle})">
            <line x1="0" y1="0" x2="-48" y2="78" stroke="#d97706" stroke-width="2.5" />
            <line x1="0" y1="0" x2="48" y2="78" stroke="#d97706" stroke-width="2.5" />
            <path d="M-36,76 C-44,44 -26,24 -12,24 L12,24 C26,24 44,44 36,76 Z" fill="#fef3c7" stroke="#b45309" stroke-width="2" />
            <text y="53" text-anchor="middle" font-size="13" font-weight="900" fill="#78350f">${leftWord}</text>
            <path d="M-56,78 Q0,96 56,78 Z" fill="#d97706" />
          </g>
          <g transform="translate(165, 0) rotate(${-angle})">
            <line x1="0" y1="0" x2="-48" y2="78" stroke="#d97706" stroke-width="2.5" />
            <line x1="0" y1="0" x2="48" y2="78" stroke="#d97706" stroke-width="2.5" />
            ${
              rightWord !== "???"
                ? `<path d="M-42,76 C-50,44 -30,24 -14,24 L14,24 C30,24 50,44 42,76 Z" fill="#fef3c7" stroke="${isBalanced ? "#16a34a" : "#dc2626"}" stroke-width="2.5" />
                   <text y="53" text-anchor="middle" font-size="12.5" font-weight="900" fill="${isBalanced ? "#14532d" : "#7f1d1d"}">${rightWord}</text>`
                : `<text y="64" text-anchor="middle" font-size="14" font-weight="800" fill="rgba(254,243,199,0.8)">Prázdná miska</text>`
            }
            <path d="M-56,78 Q0,96 56,78 Z" fill="#d97706" />
          </g>
        </g>
      </svg>
    `;
  }

  function pickSack(optIdx) {
    if (balanced) return;
    const r = riddles[idx];
    const opt = r.options[optIdx];
    pickedWord = opt.text;

    if (opt.ok) {
      tiltAngle = 0;
      balanced = true;
      lastExplanation = opt.explain;
      document.getElementById("station-feedback").classList.add("hidden");
      playSuccess();
      draw();
      if (idx === riddles.length - 1) {
        completeSet(5, setNum);
      }
    } else {
      tiltAngle = 11;
      recordMistake(`Váha: zvolil „${opt.text}“`);
      playError();
      draw();
      showFeedback(opt.hint, false);
    }
  }

  function nextRiddle() {
    if (idx < riddles.length - 1) {
      idx++;
      balanced = false;
      tiltAngle = -12;
      pickedWord = "???";
      lastExplanation = "";
      document.getElementById("station-feedback").classList.add("hidden");
      draw();
    }
  }

  function draw() {
    const r = riddles[idx];
    const correctOpt = r.options.find((o) => o.ok);
    state.currentHint = correctOpt ? `Nápověda: ${correctOpt.explain}` : "";

    container.innerHTML = `
      <div class="scale-arena">
        <div class="scale-riddle-card">
          <div class="step-counter">${setNum === 11 ? "🎲 Náhodný mix" : `Sada ${setNum}`} • Hádanka ${idx + 1} z ${riddles.length} ${balanced ? "• ⚖️ VYVÁŽENO!" : ""}</div>
          <p class="scale-riddle-text">${r.question}</p>
        </div>
        ${renderSvgScale(tiltAngle, balanced, `Hádanka ${idx + 1}`, pickedWord)}
        ${
          balanced
            ? `<div class="scale-answer-panel">
                <div class="scale-answer-msg">✅ ${lastExplanation}</div>
                ${
                  idx < riddles.length - 1
                    ? `<button id="btn-scale-next" class="btn-primary">Další hádanka (${idx + 2}/${riddles.length}) ➡</button>`
                    : ""
                }
              </div>`
            : `<div class="scale-sacks-row">
                ${r.options
                  .map(
                    (o, i) =>
                      `<button class="flour-sack-btn" data-opt="${i}"><span class="sack-icon">🌰</span><span>${o.text}</span></button>`,
                  )
                  .join("")}
              </div>`
        }
      </div>
    `;

    // Napojení událostí přímo na prvky (spolehlivější než window._...)
    const nextBtn = container.querySelector("#btn-scale-next");
    if (nextBtn) {
      nextBtn.addEventListener("click", nextRiddle);
    }

    container.querySelectorAll(".flour-sack-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        pickSack(Number(btn.dataset.opt));
      });
    });
  }

  draw();
}

/* === DIPLOM A PŘEHLED CHYB PRO RODIČE === */
function finishTrainer() {
  document.getElementById("screen-map").classList.add("hidden");
  document.getElementById("screen-station").classList.add("hidden");
  document.getElementById("top-bar").classList.add("hidden");
  document.getElementById("screen-victory").classList.remove("hidden");

  const c = state.completedSets;
  document.getElementById("diploma-stats").innerHTML = `
    ⭐ Celkem splněných sad: <strong>${totalCompletedCount()} / 45</strong><br/>
    (Brána: ${c[1].length}/10 • Truhličky: ${c[2].length}/5 • Stezka: ${c[3].length}/10 • Zápisník: ${c[4].length}/10 • Váha: ${c[5].length}/10)
  `;

  const mBox = document.getElementById("diploma-mistakes-box");
  const entries = Object.entries(state.mistakesList).sort(
    (a, b) => b[1] - a[1],
  );
  if (entries.length === 0) {
    mBox.innerHTML = "🌟 <strong>Zatím žádné chyby!</strong> Skvělá práce!";
  } else {
    mBox.innerHTML =
      `<strong>📌 Kde se ještě pleteme (pro rodiče):</strong><ul style="margin:6px 0 0 18px;">` +
      entries
        .slice(0, 6)
        .map(([k, v]) => `<li>${k} — ${v}×</li>`)
        .join("") +
      `</ul>`;
  }
  playSuccess();
}

function backToTrainerMap() {
  document.getElementById("screen-victory").classList.add("hidden");
  showMap();
}
