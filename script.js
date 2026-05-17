/* ============================================================
   ESCAPE GAME — script.js
   Navigation, sons, sauvegarde localStorage, validations
   ============================================================ */

/* ─── Constantes ─── */
const TOTAL_PAGES   = 5;          // pages 1..5
const STORAGE_KEY   = 'escape_progress';
const DWARFS_KEY    = 'escape_dwarfs';

/* page actuelle (1..4) déduite de l'URL */
const currentPage = (() => {
  const m = location.pathname.match(/page(\d+)\.html$/);
  return m ? parseInt(m[1]) : 0;
})();

/* ─── Sauvegarde ─── */
function getProgress() {
  try { return parseInt(localStorage.getItem(STORAGE_KEY) || '0', 10); }
  catch { return 0; }
}
function setProgress(n) {
  try { localStorage.setItem(STORAGE_KEY, String(n)); }
  catch {}
}
function getSolvedDwarfs() {
  try { return JSON.parse(localStorage.getItem(DWARFS_KEY) || '[]'); }
  catch { return []; }
}
function saveSolvedDwarfs(arr) {
  try { localStorage.setItem(DWARFS_KEY, JSON.stringify(arr)); }
  catch {}
}
function resetAll() {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(DWARFS_KEY);
  } catch {}
}

/* Avancer la progression si besoin */
function unlockPage(n) {
  if (n > getProgress()) setProgress(n);
}

/* ─── Audio (Web Audio API) ─── */
let _actx = null;
function getAudioCtx() {
  if (!_actx) _actx = new (window.AudioContext || window.webkitAudioContext)();
  return _actx;
}

function playTone(opts = {}) {
  const { type='sine', freq=440, endFreq, duration=.18, gain=.18 } = opts;
  try {
    const ctx = getAudioCtx();
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, ctx.currentTime + duration);
    env.gain.setValueAtTime(gain, ctx.currentTime);
    env.gain.exponentialRampToValueAtTime(.001, ctx.currentTime + duration);
    osc.connect(env); env.connect(ctx.destination);
    osc.start(); osc.stop(ctx.currentTime + duration);
  } catch {}
}

function soundSuccess() {
  playTone({ freq: 523, endFreq: 784, duration: .18 });
  setTimeout(() => playTone({ freq: 784, endFreq: 1046, duration: .22 }), 160);
  setTimeout(() => playTone({ freq: 1046, duration: .35, gain: .14 }), 340);
}

function soundError() {
  playTone({ type:'sawtooth', freq: 220, endFreq: 130, duration: .3, gain: .12 });
}

function soundDwarf() {
  // petit son de clochette pour chaque nain
  [523,659,784].forEach((f,i) => {
    setTimeout(() => playTone({ type:'triangle', freq: f, duration: .15, gain: .15 }), i*120);
  });
}

/* ─── Musique de fond ─── */
(function initBgMusic() {
  const POS_KEY = 'escape_music_pos';
  const audio = document.createElement('audio');
  audio.src = 'images/music.mp3';
  audio.loop = true;
  audio.volume = 0.35;
  audio.preload = 'auto';
  document.body.appendChild(audio);

  // Restaurer la position avant la navigation (sauvegardée dans navigateTo)
  audio.addEventListener('canplay', () => {
    const saved = parseFloat(sessionStorage.getItem(POS_KEY) || '0');
    if (saved > 0 && saved < audio.duration) audio.currentTime = saved;
    // Restaurer l'état mute
    if (sessionStorage.getItem('escape_muted') === '1') audio.muted = true;
  }, { once: true });

  // Sauvegarder la position toutes les 500ms
  setInterval(() => {
    if (!audio.paused && audio.currentTime > 0) {
      sessionStorage.setItem(POS_KEY, String(audio.currentTime));
    }
  }, 500);

  // Sauvegarder aussi juste avant de quitter la page
  window.addEventListener('pagehide', () => {
    sessionStorage.setItem(POS_KEY, String(audio.currentTime));
  });

  function play() {
    audio.play().catch(() => {});
  }

  // Tentative immédiate
  play();

  // Fallback sur premier geste utilisateur
  document.addEventListener('click',      play, { once: true });
  document.addEventListener('touchstart', play, { once: true });
  document.addEventListener('keydown',    play, { once: true });
})();
function flashScreen(type) {
  const el = document.getElementById('flash-overlay');
  if (!el) return;
  el.className = '';
  void el.offsetWidth;
  el.className = type === 'success' ? 'flash-success' : 'flash-error';
}

/* ─── Navigation avec fondu ─── */
function navigateTo(url) {
  // Sauvegarder la position musicale avant de partir
  const aud = document.querySelector('audio');
  if (aud && !aud.paused) sessionStorage.setItem('escape_music_pos', String(aud.currentTime));
  document.body.classList.add('page-out');
  setTimeout(() => { location.href = url; }, 400);
}

/* ─── Barre de progression ─── */
function buildNav() {
  const progress = getProgress();
  // N'affiche la nav que si on a débloqué au moins la page 1 (donc on est en jeu)
  if (progress < 1 && currentPage === 0) return;

  const nav = document.createElement('nav');
  nav.id = 'progress-nav';

  const labels = ['1','2','3','♡','★'];
  for (let i = 1; i <= TOTAL_PAGES; i++) {
    const a = document.createElement('a');
    a.textContent = labels[i-1];
    a.href = `page${i}.html`;
    if (i > progress) {
      a.classList.add('locked');
      a.removeAttribute('href');
    }
    if (i === currentPage) a.classList.add('active');
    a.addEventListener('click', e => {
      if (a.classList.contains('locked')) return;
      e.preventDefault();
      navigateTo(`page${i}.html`);
    });
    nav.appendChild(a);
  }

  document.body.prepend(nav);
  document.body.classList.add('has-nav');

  /* Bouton mute/démute musique */
  const MUTE_KEY = 'escape_muted';
  const muteBtn = document.createElement('button');
  muteBtn.id = 'btn-mute';
  muteBtn.setAttribute('aria-label', 'Couper/Activer la musique');

  function getMuted() { return sessionStorage.getItem(MUTE_KEY) === '1'; }
  function updateMuteBtn() {
    const muted = getMuted();
    muteBtn.innerHTML = muted
      ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`
      : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>`;
    muteBtn.classList.toggle('muted', muted);
    const aud = document.querySelector('audio');
    if (aud) aud.muted = muted;
  }

  muteBtn.addEventListener('click', () => {
    sessionStorage.setItem(MUTE_KEY, getMuted() ? '0' : '1');
    updateMuteBtn();
  });

  // Appliquer l'état sauvegardé dès que l'audio est dispo
  // (l'audio est injecté par initBgMusic qui tourne après buildNav)
  setTimeout(updateMuteBtn, 0);

  nav.appendChild(muteBtn);

  /* Bouton reset */
  const btn = document.createElement('button');
  btn.id = 'btn-reset';
  btn.textContent = '↺ Réinitialiser';
  btn.addEventListener('click', () => {
    if (confirm('Réinitialiser tout le jeu ? La prochaine personne repartira de zéro.')) {
      resetAll();
      navigateTo('index.html');
    }
  });
  document.body.appendChild(btn);
}

/* ─── Flash overlay global ─── */
function buildFlash() {
  if (document.getElementById('flash-overlay')) return;
  const el = document.createElement('div');
  el.id = 'flash-overlay';
  document.body.appendChild(el);
}

/* ─── Confetti léger ─── */
function launchConfetti(count = 55) {
  const canvas = document.createElement('canvas');
  canvas.id = 'confetti-canvas';
  canvas.width  = window.innerWidth;
  canvas.height = window.innerHeight;
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  const colors = ['#e8c98a','#c97b8a','#6fcf8c','#f0e6d3','#a8894a'];
  const pieces = Array.from({length: count}, () => ({
    x: Math.random() * canvas.width,
    y: -10 - Math.random() * 40,
    vx: (Math.random() - .5) * 3,
    vy: 2 + Math.random() * 3,
    r: 3 + Math.random() * 5,
    color: colors[Math.floor(Math.random() * colors.length)],
    rot: Math.random() * Math.PI * 2,
    rv: (Math.random() - .5) * .15,
  }));
  let frame;
  function draw() {
    ctx.clearRect(0,0,canvas.width,canvas.height);
    pieces.forEach(p => {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.r, -p.r*.5, p.r*2, p.r);
      ctx.restore();
      p.x  += p.vx; p.y += p.vy;
      p.rot += p.rv; p.vy += .06;
    });
    if (pieces.some(p => p.y < canvas.height + 20)) {
      frame = requestAnimationFrame(draw);
    } else {
      canvas.remove();
    }
  }
  draw();
  setTimeout(() => { cancelAnimationFrame(frame); canvas.remove(); }, 4000);
}

/* ============================================================
   PAGE 1 — Énigme date
   ============================================================ */
function initPage1() {
  /* Réponse attendue — MODIFIE ICI */
  const CORRECT_DATE = '2026-01-22'; // format YYYY-MM-DD

  const form    = document.getElementById('dateForm');
  const input   = document.getElementById('dateInput');
  const message = document.getElementById('dateMessage');
  if (!form) return;

  form.addEventListener('submit', e => {
    e.preventDefault();
    if (input.value === CORRECT_DATE) {
      message.textContent = '✨ Ouiii ! J\'ai tellement hâte d\'y retourner…🥹';
      message.className = 'message success';
      soundSuccess();
      flashScreen('success');
      launchConfetti();
      unlockPage(2);
      setTimeout(() => navigateTo('page2.html'), 1600);
    } else {
      message.textContent = 'Ce n\'est pas la bonne date…';
      message.className = 'message error';
      soundError();
      flashScreen('error');
    }
  });
}

/* ============================================================
   PAGE 2 — Tri des photos
   ============================================================ */
function initPage2() {
  /* Ordre correct : data-id des cartes dans l'ordre attendu (index 0=position 1) */
  const CORRECT_ORDER = ['img1','img2','img3','img4','img5','img6','img7','img8','img9','img10','img11'];

  const sortable = document.getElementById('sortable');
  const validateBtn = document.getElementById('orderValidate');
  const message = document.getElementById('orderMessage');
  if (!sortable) return;

  let selected = null; // carte sélectionnée pour le tap-swap

  /* ── Touch/tap swap ── */
  sortable.addEventListener('click', e => {
    const card = e.target.closest('.card');
    if (!card) return;
    if (!selected) {
      selected = card;
      card.classList.add('selected');
    } else if (selected === card) {
      selected.classList.remove('selected');
      selected = null;
    } else {
      swapCards(selected, card);
      selected.classList.remove('selected');
      selected = null;
    }
  });

  /* ── Drag & drop desktop ── */
  let dragged = null;
  sortable.addEventListener('dragstart', e => {
    dragged = e.target.closest('.card');
    if (dragged) dragged.classList.add('dragging');
  });
  sortable.addEventListener('dragend', () => {
    if (dragged) dragged.classList.remove('dragging');
    dragged = null;
  });
  sortable.addEventListener('dragover', e => e.preventDefault());
  sortable.addEventListener('drop', e => {
    e.preventDefault();
    const target = e.target.closest('.card');
    if (target && dragged && target !== dragged) swapCards(dragged, target);
  });

  function swapCards(a, b) {
    const tmp = document.createElement('div');
    a.parentNode.insertBefore(tmp, a);
    b.parentNode.insertBefore(a, b);
    tmp.parentNode.insertBefore(b, tmp);
    tmp.remove();
    updateIndexes();
  }

  function updateIndexes() {
    [...sortable.querySelectorAll('.card')].forEach((card, i) => {
      card.querySelector('.index').textContent = i + 1;
    });
  }

  /* ── Validation ── */
  validateBtn.addEventListener('click', () => {
    const cards = [...sortable.querySelectorAll('.card')];
    let allCorrect = true;
    cards.forEach((card, i) => {
      const id = card.dataset.id;
      if (id === CORRECT_ORDER[i]) {
        card.classList.add('correct');
        card.classList.remove('wrong');
      } else {
        card.classList.add('wrong');
        card.classList.remove('correct');
        allCorrect = false;
      }
    });

    if (allCorrect) {
      message.textContent = '✨ Bravo mon amour ! Tu t\'en souviens hihi ❤️';
      message.className = 'message success';
      soundSuccess();
      flashScreen('success');
      launchConfetti();
      unlockPage(3);
      setTimeout(() => navigateTo('page3.html'), 1800);
    } else {
      message.textContent = 'Pas tout à fait… Les rouges sont mal placées.';
      message.className = 'message error';
      soundError();
      flashScreen('error');
    }
  });
}

/* ============================================================
   PAGE 3 — Nains (7 nains de Blanche-Neige)
   ============================================================ */
function initPage3() {
  /* Mapping data-id → bonne réponse (insensible à la casse) */
  const ANSWERS = {
    Prof:      'prof',
    Timide:    'timide',
    Dormeur:   'dormeur',
    Atchoum:   'atchoum',
    Joyeux:    'joyeux',
    Simplet:   'simplet',
    Grincheux: 'grincheux',
  };

  const grid     = document.getElementById('codeGrid');
  const panel    = document.getElementById('codePanel');
  const input    = document.getElementById('codeInput');
  const validate = document.getElementById('codeValidate');
  const msgEl    = document.getElementById('codeMessage');
  if (!grid) return;

  let selectedCard = null;
  let solved = getSolvedDwarfs();   // tableau de data-id résolus

  /* Restaurer l'état sauvegardé */
  solved.forEach(id => markSolved(id, false));

  function markSolved(id, animate = true) {
    const card = grid.querySelector(`[data-id="${id}"]`);
    if (!card) return;
    card.classList.add('solved');
    if (animate) card.classList.add('just-found');
    // coche ✓
    if (!card.querySelector('.check-mark')) {
      const ck = document.createElement('span');
      ck.className = 'check-mark';
      ck.textContent = '✓';
      card.appendChild(ck);
    }
    if (animate) setTimeout(() => card.classList.remove('just-found'), 600);
  }

  /* Sélection d'une carte */
  grid.addEventListener('click', e => {
    const card = e.target.closest('.code-card');
    if (!card || card.classList.contains('solved')) return;

    // désélection éventuelle
    if (selectedCard) selectedCard.style.boxShadow = '';
    selectedCard = card;
    card.style.boxShadow = `0 0 0 2px var(--gold)`;

    panel.removeAttribute('hidden');
    input.value = '';
    msgEl.textContent = '';
    msgEl.className = 'message';
    panel.querySelector('.label').textContent =
      `Nom du nain sélectionné (image ${[...grid.children].indexOf(card)+1})`;
    input.focus();
  });

  /* Validation */
  function validateDwarf() {
    if (!selectedCard) return;
    const id  = selectedCard.dataset.id;
    const val = input.value.trim().toLowerCase();
    const correct = ANSWERS[id];
    if (val === correct) {
      markSolved(id, true);
      if (!solved.includes(id)) {
        solved.push(id);
        saveSolvedDwarfs(solved);
      }
      soundDwarf();
      flashScreen('success');
      msgEl.textContent = `✨ Bien joué ! C'est ${id} !`;
      msgEl.className = 'message success';
      panel.setAttribute('hidden', '');
      selectedCard.style.boxShadow = '';
      selectedCard = null;

      // Tous trouvés ?
      if (solved.length === Object.keys(ANSWERS).length) {
        setTimeout(() => {
          soundSuccess();
          launchConfetti(80);
          unlockPage(4);
          setTimeout(() => navigateTo('page4.html'), 2000);
        }, 700);
      }
    } else {
      msgEl.textContent = 'Ce n\'est pas son nom…';
      msgEl.className = 'message error';
      soundError();
      flashScreen('error');
    }
  }

  validate.addEventListener('click', validateDwarf);
  input.addEventListener('keydown', e => { if (e.key === 'Enter') validateDwarf(); });
}

/* ============================================================
   PAGE 4 — Finale intermédiaire (cœur + compte à rebours)
   ============================================================ */
function initPage4() {
  const section = document.querySelector('.final');
  if (!section) return;

  section.innerHTML = `
    <div class="final-content">
      <div class="hearts">♡</div>
      <h1 class="title">Tu as tout retrouvé…</h1>
      <p>Merci d'exister ma Joy.. et de m'avoir laissé te faire vivre ça.. 🥹 Je t'aime..❤️</p> 
      <p class="kiss-msg" style="
        font-family:'Playfair Display',serif;
        font-style:italic;
        color:var(--gold);
        font-size:1.05rem;
        opacity:0;
        animation:fadeInKiss 1s ease 1.2s forwards;
        text-shadow:0 2px 12px rgba(0,0,0,.5);
      ">Embrasse moi… si tu veux continuer.</p>

      <div class="countdown-ring counting" id="cdRing">
        <svg width="140" height="60" viewBox="-10 -10 150 70">
          <circle class="track"    cx="65" cy="25" r="52"/>
          <circle class="progress" cx="65" cy="25" r="52"
            id="cdCircle"
            stroke-dasharray="326.7"
            stroke-dashoffset="0"/>
        </svg>
        <span class="countdown-num" id="cdNum">12</span>
        <button class="btn-continue" id="btnContinue" disabled>
          Continuer ›
        </button>
      </div>
    </div>
  `;

  // Injecter keyframes kiss si besoin
  if (!document.getElementById('kiss-kf')) {
    const s = document.createElement('style');
    s.id = 'kiss-kf';
    s.textContent = `@keyframes fadeInKiss {
      from { opacity:0; transform:translateY(8px); }
      to   { opacity:1; transform:none; }
    }`;
    document.head.appendChild(s);
  }

  setTimeout(() => {
    soundSuccess();
    launchConfetti(70);
  }, 600);

  /* Compte à rebours 12 secondes */
  const TOTAL_SEC = 12;
  const circ = 2 * Math.PI * 52; // ≈ 326.7
  const circle  = document.getElementById('cdCircle');
  const numEl   = document.getElementById('cdNum');
  const btn     = document.getElementById('btnContinue');
  const ring    = document.getElementById('cdRing');

  circle.style.strokeDasharray  = circ;
  circle.style.strokeDashoffset = 0;

  let remaining = TOTAL_SEC;
  const tick = setInterval(() => {
    remaining--;
    if (remaining <= 0) {
      clearInterval(tick);
      circle.style.strokeDashoffset = circ;
      numEl.style.opacity = '0';
      ring.classList.remove('counting');
      btn.disabled = false;
      btn.addEventListener('click', () => { unlockPage(5); navigateTo('page5.html'); });
    } else {
      numEl.textContent = remaining;
      const progress = (TOTAL_SEC - remaining) / TOTAL_SEC;
      circle.style.strokeDashoffset = circ * progress;
    }
  }, 1000);
}

/* ============================================================
   PAGE 5 — Image plein écran finale
   ============================================================ */
function initPage5() {
  // Rien à initialiser côté JS, tout est dans le HTML/CSS
  // Juste un petit son romantique à l'arrivée
  setTimeout(() => {
    try {
      const ctx = getAudioCtx();
      // arpège doux
      [[523,.0],[659,.3],[784,.6],[1046,1.0]].forEach(([f,t]) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(.12, ctx.currentTime + t);
        g.gain.exponentialRampToValueAtTime(.001, ctx.currentTime + t + .6);
        o.connect(g); g.connect(ctx.destination);
        o.start(ctx.currentTime + t);
        o.stop(ctx.currentTime + t + .65);
      });
    } catch {}
  }, 600);
}

/* ============================================================
   Init globale
   ============================================================ */
document.addEventListener('DOMContentLoaded', () => {
  buildFlash();
  buildNav();

  switch (currentPage) {
    case 1: initPage1(); break;
    case 2: initPage2(); break;
    case 3: initPage3(); break;
    case 4: initPage4(); break;
    case 5: initPage5(); break;
  }
});