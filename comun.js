// Utilidades compartidas entre la página de reservas y el panel de administración
(function () {
  const TZ = 'America/Santiago';
  const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const DIAS_CORTO = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const MESES_CORTO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

  // "HH:MM[:SS]" → minutos desde medianoche
  const aMin = (t) => { if (!t) return null; const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const aHora = (m) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');

  // Fecha y hora actual en Chile, sin depender de la zona horaria del teléfono
  function ahoraCL() {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
      timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    }).formatToParts(new Date()).map(x => [x.type, x.value]));
    return { fecha: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) };
  }

  const fechaUTC = (f) => { const [y, m, d] = f.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  const diaSemana = (f) => fechaUTC(f).getUTCDay();
  function sumarDias(f, n) { const d = fechaUTC(f); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function fechaLarga(f) { const d = fechaUTC(f); return `${DIAS[d.getUTCDay()]} ${d.getUTCDate()} de ${MESES[d.getUTCMonth()]}`; }
  function fechaCorta(f) { const d = fechaUTC(f); return { dia: DIAS_CORTO[d.getUTCDay()], num: d.getUTCDate(), mes: MESES_CORTO[d.getUTCMonth()] }; }
  const clp = (n) => '$' + Number(n || 0).toLocaleString('es-CL');
  const hhmm = (t) => (t || '').slice(0, 5);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const soloDigitos = (s) => String(s || '').replace(/\D/g, '');

  // Horas disponibles para un servicio en una fecha.
  // ocupadas: [{fecha, hora_inicio, hora_fin}] ; bloqueos: [{fecha, hora_inicio, hora_fin}]
  function horasDisponibles({ fecha, duracion, horario, bloqueos, ocupadas, ajustes, ignorarAnticipacion }) {
    const h = horario.find(x => x.dia === diaSemana(fecha));
    if (!h || !h.abierto) return [];
    const bl = bloqueos.filter(b => b.fecha === fecha);
    if (bl.some(b => !b.hora_inicio || !b.hora_fin)) return [];
    const ocup = ocupadas.filter(o => o.fecha === fecha).map(o => [aMin(o.hora_inicio), aMin(o.hora_fin)]);
    bl.forEach(b => ocup.push([aMin(b.hora_inicio), aMin(b.hora_fin)]));
    if (h.colacion_inicio && h.colacion_fin) ocup.push([aMin(h.colacion_inicio), aMin(h.colacion_fin)]);

    const ahora = ahoraCL();
    let minimo = -1;
    if (fecha < ahora.fecha) return [];
    if (fecha === ahora.fecha) minimo = ahora.min + (ignorarAnticipacion ? 0 : ajustes.anticipacion_min);

    const paso = Math.max(5, ajustes.intervalo_min || 30);
    const ini = aMin(h.apertura), fin = aMin(h.cierre), res = [];
    for (let t = ini; t + duracion <= fin; t += paso) {
      if (t < minimo) continue;
      if (ocup.some(([a, b]) => t < b && t + duracion > a)) continue;
      res.push(aHora(t));
    }
    return res;
  }

  // Imagen de la reserva (para que el cliente la guarde en su galería)
  let LOGO_IMG = null;
  function cargarLogo() {
    if (LOGO_IMG) return Promise.resolve(LOGO_IMG);
    return new Promise((ok) => { const i = new Image(); i.onload = () => { LOGO_IMG = i; ok(i); }; i.onerror = () => ok(null); i.src = '/logo.png'; });
  }
  function telBonito(t) { const d = soloDigitos(t).replace(/^56/, ''); return d.length === 9 ? `${d[0]} ${d.slice(1, 5)} ${d.slice(5)}` : t; }
  async function imagenReserva(d) {
    try { await Promise.all([document.fonts.load('100px "Bebas Neue"'), document.fonts.load('700 40px Inter'), document.fonts.load('400 30px Inter')]); } catch (_) {}
    const logo = await cargarLogo();
    const W = 1080, H = 1350, AZ = '#1D3FAF', RJ = '#D62828';
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    const bebas = (px) => `${px}px "Bebas Neue", "Arial Narrow", sans-serif`;
    const inter = (px, w = 700) => `${w} ${px}px Inter, Arial, sans-serif`;
    const ajustar = (txt, fuente, px, max) => { let t = px; c.font = fuente(t); while (c.measureText(txt).width > max && t > 18) { t -= 2; c.font = fuente(t); } return t; };
    const redondo = (x, y, w, h, rad) => { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, rad); else c.rect(x, y, w, h); };
    c.fillStyle = AZ; c.fillRect(0, 0, W, H);
    c.fillStyle = '#fff'; redondo(60, 60, 960, 1230, 48); c.fill();
    if (logo) { const lw = 400, lh = lw * logo.height / logo.width; c.drawImage(logo, (W - lw) / 2, 120, lw, lh); }
    else { c.fillStyle = AZ; c.font = bebas(110); c.textAlign = 'center'; c.fillText(d.local || 'Jessid Barber', W / 2, 230); }
    c.textAlign = 'center'; c.font = inter(36); const pill = '✓ Hora reservada'; const pw = c.measureText(pill).width + 70;
    c.fillStyle = '#e8f7ee'; redondo((W - pw) / 2, 300, pw, 72, 36); c.fill();
    c.fillStyle = '#15803d'; c.fillText(pill, W / 2, 349);
    c.strokeStyle = '#d1d5db'; c.lineWidth = 6; c.setLineDash([18, 12]); c.beginPath(); c.moveTo(120, 430); c.lineTo(960, 430); c.stroke(); c.setLineDash([]);
    c.fillStyle = AZ; c.beginPath(); c.arc(60, 430, 31, 0, Math.PI * 2); c.arc(1020, 430, 31, 0, Math.PI * 2); c.fill();
    const X = 140, MAX = 800;
    const lbl = (t, y, der) => { c.textAlign = der ? 'right' : 'left'; c.fillStyle = '#6b7280'; c.font = inter(26, 600); c.fillText(t.toUpperCase().split('').join(String.fromCharCode(8202)), der ? 940 : X, y); };
    const val = (t, y, px = 42) => { c.textAlign = 'left'; c.fillStyle = '#111'; ajustar(t, (n) => inter(n), px, MAX); c.fillText(t, X, y); };
    lbl('Fecha', 490);
    const fecha = fechaLarga(d.fecha).toUpperCase();
    c.fillStyle = AZ; c.textAlign = 'left'; ajustar(fecha, bebas, 96, MAX); c.fillText(fecha, X, 580);
    lbl('Hora', 650); lbl('Código', 650, true);
    c.fillStyle = AZ; c.font = bebas(140); c.textAlign = 'left'; c.fillText(hhmm(d.hora), X, 780);
    c.fillStyle = '#111'; c.font = inter(60); c.textAlign = 'right'; c.fillText(d.codigo || '', 940, 760);
    lbl('Cliente', 840); val(d.nombre || '', 890);
    lbl('Servicio', 955); val(d.servicio || '', 1005);
    lbl('Dirección', 1070); val(d.direccion || '', 1118, 38);
    c.save(); redondo(60, 60, 960, 1230, 48); c.clip(); c.fillStyle = RJ; c.fillRect(60, 1150, 960, 140); c.restore();
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = inter(34); c.fillText('📌 Guarda esta imagen en tu galería', W / 2, 1210);
    c.font = inter(28, 400); c.fillText(d.whatsapp ? `Si no puedes venir, avísanos al ${telBonito(d.whatsapp)}` : 'Si no puedes venir, avísanos', W / 2, 1254);
    return new Promise((ok) => cv.toBlob(ok, 'image/png'));
  }

  // Link de WhatsApp (Chile: agrega 56 si falta)
  function linkWhatsapp(tel, texto) {
    let n = soloDigitos(tel);
    if (n.length === 9) n = '56' + n;
    if (n.length === 8) n = '569' + n;
    return `https://wa.me/${n}?text=${encodeURIComponent(texto || '')}`;
  }

  // Estado de la licencia: { tipo: 'activa' | 'quedan' | 'hoy' | 'vencida', dias, fin, bloquear, contacto, wsp }
  async function licencia() {
    try {
      const r = await fetch('/api/licencia', { cache: 'no-store' });
      const l = (await r.json()).data || {};
      if (l.estado === 'pausa') return { tipo: 'pausa', bloquear: true, contacto: l.contacto || 'el administrador', wsp: l.contacto_whatsapp || '' };
      if (l.estado !== 'prueba' || !l.prueba_hasta) return { tipo: 'activa' };
      const hoy = ahoraCL().fecha, fin = l.prueba_hasta;
      const dias = Math.round((fechaUTC(fin) - fechaUTC(hoy)) / 86400000);
      const tipo = dias > 0 ? 'quedan' : dias === 0 ? 'hoy' : 'vencida';
      return { tipo, dias, fin, bloquear: tipo === 'vencida' && !!l.bloquear_al_vencer, contacto: l.contacto || 'el administrador', wsp: l.contacto_whatsapp || '' };
    } catch (_) { return { tipo: 'activa' }; }
  }

  function cliente() {
    const c = window.APP_CONFIG || {};
    return window.supabase.createClient(c.SUPABASE_URL, c.SUPABASE_ANON_KEY);
  }

  window.U = { TZ, DIAS, aMin, aHora, ahoraCL, diaSemana, sumarDias, fechaLarga, fechaCorta, clp, hhmm, esc,
    soloDigitos, horasDisponibles, linkWhatsapp, cliente, licencia, imagenReserva };
})();
