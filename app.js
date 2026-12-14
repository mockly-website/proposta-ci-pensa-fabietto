(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const ridotto = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ── Orari da Google Maps (letti l'11/12/2026). Chiave: giorno JS (0 = domenica). ── */
  const PRANZO = [[12 * 60 + 15, 15 * 60]];
  const PRANZO_CENA = [[12 * 60 + 15, 15 * 60], [20 * 60 + 15, 23 * 60]];
  const ORARI = { 0: PRANZO, 1: [], 2: PRANZO, 3: PRANZO, 4: PRANZO, 5: PRANZO_CENA, 6: PRANZO_CENA };
  const GIORNI = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
  const hhmm = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');

  /* Ora e giorno in Italia, qualunque sia il fuso del visitatore */
  function adesso() {
    const p = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Rome', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false
    }).formatToParts(new Date());
    const get = t => p.find(x => x.type === t).value;
    const g = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
    return { g, m: (+get('hour') % 24) * 60 + (+get('minute')) };
  }

  function prossimaApertura(g, m) {
    for (let i = 0; i < 8; i++) {
      const giorno = (g + i) % 7;
      for (const [a] of ORARI[giorno]) {
        if (i > 0 || a > m) return { i, giorno, a };
      }
    }
    return null;
  }

  function aggiornaStato() {
    const { g, m } = adesso();
    $$('.orari tr').forEach(tr => tr.classList.toggle('oggi', +tr.dataset.g === g));

    const turno = ORARI[g].find(([a, c]) => m >= a && m < c);
    let testo;
    if (turno) {
      testo = 'Aperto ora · fino alle ' + hhmm(turno[1]);
    } else {
      const n = prossimaApertura(g, m);
      const quando = !n ? '' : n.i === 0 ? 'oggi' : n.i === 1 ? 'domani' : GIORNI[n.giorno];
      testo = n ? 'Chiuso ora · riapre ' + quando + ' alle ' + hhmm(n.a) : 'Chiuso ora';
    }
    $$('[data-stato]').forEach(box => {
      box.classList.toggle('aperto', !!turno);
      box.classList.toggle('chiuso', !turno);
      $('[data-stato-testo]', box).textContent = testo;
    });
  }
  aggiornaStato();
  setInterval(aggiornaStato, 60000);

  /* ── Altezza reale del banner → spazio sotto, per tutte le schermate ── */
  const banner = $('[data-bozza]');
  const misura = () => document.documentElement.style.setProperty('--banner', banner.offsetHeight + 'px');
  misura();
  if ('ResizeObserver' in window) new ResizeObserver(misura).observe(banner);
  addEventListener('resize', misura);

  /* ── Schermate: quale è la corrente, il pensiero si barra, arriva la risposta ── */
  const schermate = $$('.sch');
  const rail = $$('.rail a');
  const avanti = $('[data-avanti]');
  const avantiTesto = $('[data-avanti-testo]');
  const avantiSr = $('[data-avanti-sr]');
  let corrente = -1;

  function conta(el) {
    const fine = +el.dataset.conta;
    if (ridotto || !fine) return;
    const t0 = performance.now(), durata = 900, ritardo = 900;
    el.textContent = '0';
    (function passo(t) {
      const k = Math.min(1, Math.max(0, (t - t0 - ritardo) / durata));
      el.textContent = String(Math.round(fine * (1 - Math.pow(1 - k, 3))));
      if (k < 1) requestAnimationFrame(passo);
    })(t0);
  }

  function imposta(i) {
    if (i === corrente) return;
    corrente = i;
    const s = schermate[i];
    if (!s.classList.contains('attiva')) {
      s.classList.add('attiva');
      const n = $('[data-conta]', s);
      if (n) conta(n);
    }
    rail.forEach((a, k) => k === i ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));

    /* La nuvoletta in basso mostra il pensiero della schermata dopo */
    const ultima = i === schermate.length - 1;
    const prossima = schermate[ultima ? 0 : i + 1];
    avanti.href = '#' + prossima.id;
    avantiTesto.textContent = ultima ? 'Da capo?' : prossima.dataset.q;
    avantiSr.textContent = ultima ? 'Torna all\'inizio' : 'Vai alla schermata successiva: ' + prossima.dataset.q;
    avanti.classList.toggle('su', ultima);
    avanti.classList.remove('cambia'); void avanti.offsetWidth; avanti.classList.add('cambia');
  }

  if (ridotto || !('IntersectionObserver' in window)) {
    schermate.forEach(s => s.classList.add('attiva'));
  }
  if ('IntersectionObserver' in window) {
    /* una fascia sottile al centro dello schermo: vale anche per schermate più alte del viewport */
    const io = new IntersectionObserver(es => {
      es.forEach(e => { if (e.isIntersecting) imposta(schermate.indexOf(e.target)); });
    }, { rootMargin: '-48% 0px -48% 0px', threshold: 0 });
    schermate.forEach(s => io.observe(s));
  }
  imposta(0);

  /* Il tasto "avanti" dell'ultima schermata riparte dall'inizio */
  avanti.addEventListener('click', e => {
    const dest = $(avanti.getAttribute('href'));
    if (!dest) return;
    e.preventDefault();
    dest.scrollIntoView({ behavior: ridotto ? 'auto' : 'smooth', block: 'start' });
    history.replaceState(null, '', '#' + dest.id);
    dest.setAttribute('tabindex', '-1');
    dest.focus({ preventScroll: true });
  });

  /* ── Mappa: l'iframe di Google si carica solo se la persona lo chiede, al posto della foto ── */
  const bottone = $('[data-mappa]');
  const box = $('[data-mappa-box]');
  if (bottone && box) {
    const sala = box.closest('.sala');
    bottone.addEventListener('click', () => {
      const apri = box.hidden;
      if (apri && !box.firstChild) {
        const f = document.createElement('iframe');
        f.src = 'https://www.google.com/maps?q=39.552706,8.7917161&z=17&hl=it&output=embed';
        f.title = 'Mappa di Google con la posizione di Ci pensa Fabietto in Via Roma, San Gavino Monreale';
        f.loading = 'lazy';
        f.referrerPolicy = 'no-referrer-when-downgrade';
        box.appendChild(f);
      }
      box.hidden = !apri;
      sala.classList.toggle('con-mappa', apri);
      bottone.setAttribute('aria-expanded', String(apri));
      bottone.textContent = apri ? 'Rimetti la foto' : 'Mostra la mappa qui';
    });
  }
})();
