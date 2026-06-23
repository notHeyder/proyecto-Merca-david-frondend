/* ═══════════════════════════════════════════════
   PORTAL DE ARRENDAMIENTOS — MERCADO PÚBLICO DAVID
   JavaScript integrado con Supabase
   
   CONFIGURACIÓN: reemplaza SUPABASE_URL y SUPABASE_ANON_KEY
   con los valores de tu proyecto en supabase.com → Settings → API
═══════════════════════════════════════════════ */

// ── SUPABASE CONFIG ─────────────────────────────
const SUPABASE_URL  = 'https://bnssqqxrydqebejbfiwk.supabase.co'; 
const SUPABASE_KEY  = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJuc3NxcXhyeWRxZWJlamJmaXdrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE0NDY4MTIsImV4cCI6MjA5NzAyMjgxMn0.QQq-9lQxCGjMRyiSjdX0XijzfuNo3cap3skRyV0GINw';                     // ← CAMBIA ESTO

const { createClient } = supabase;
const sb = createClient(SUPABASE_URL, SUPABASE_KEY);

// ── STATE ──────────────────────────────────────
let LOCALES            = [];
let NEWS               = [];
let ADMIN_SOLICITUDES  = [];

let currentStep        = 1;
let adminLoggedIn      = false;
let currentAdminTab    = 'solicitudes';
let currentFilter      = 'all';
let uploadedFiles      = {};

// ── INIT ──────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  setupNav();
  setupParallax();
  setupScrollReveal();

  // Carga datos desde Supabase en paralelo
  await Promise.all([
    loadLocales(),
    loadNews(),
  ]);

  await loadHeroStatsTargets(); // calcula los números reales ANTES de animar el contador
  animateStats();

  renderLocales();
  renderNews();
  renderAdminTable();
  renderLocalesAdmin();
  renderNewsAdmin();
});

// ── SUPABASE: LOCALES ───────────────────────────
async function loadLocales() {
  const { data, error } = await sb.from('locales').select('*').order('code');
  if (error) { console.error('Error cargando locales:', error); return; }
  LOCALES = data.map(l => ({
    id:       l.id,
    code:     l.code,
    name:     l.name,
    category: l.category,
    type:     l.type,
    area:     l.area,
    price:    parseFloat(l.price),
    floor:    l.floor,
    icon:     l.icon || '🏪',
    occupied: l.occupied,
  }));
}

async function saveLocalToDB(local) {
  const { error } = await sb.from('locales').upsert({
    code:     local.code,
    name:     local.name,
    category: local.category,
    type:     local.type,
    area:     local.area,
    price:    local.price,
    floor:    local.floor,
    icon:     local.icon,
    occupied: local.occupied,
  }, { onConflict: 'code' });
  if (error) { showToast('Error guardando local', 'error'); console.error(error); return false; }
  return true;
}

async function deleteLocalDB(code) {
  const { error } = await sb.from('locales').delete().eq('code', code);
  if (error) { showToast('Error eliminando local', 'error'); console.error(error); return false; }
  return true;
}

async function toggleOcupadoDB(code, occupied) {
  const { error } = await sb.from('locales').update({ occupied }).eq('code', code);
  if (error) { showToast('Error actualizando estado', 'error'); console.error(error); return false; }
  return true;
}

async function insertLocalDB(local) {
  const { error } = await sb.from('locales').insert(local);
  if (error) { showToast('Error insertando local', 'error'); console.error(error); return false; }
  return true;
}

// ── SUPABASE: NOTICIAS ──────────────────────────
async function loadNews() {
  const { data, error } = await sb.from('noticias')
    .select('*').eq('active', true).order('id', { ascending: false });
  if (error) { console.error('Error cargando noticias:', error); return; }
  NEWS = data.map(n => ({
    id:      n.id,
    type:    n.type,
    icon:    n.icon || '📢',
    title:   n.title,
    excerpt: n.excerpt,
    content: n.content || '',
    date:    n.pub_date,
    active:  n.active,
  }));
}

async function saveNoticiaDB(noticia) {
  const payload = {
    type: noticia.type, icon: noticia.icon,
    title: noticia.title, excerpt: noticia.excerpt,
    content: noticia.content || null,
    pub_date: noticia.date, active: true,
  };
  if (noticia.id) {
    const { error } = await sb.from('noticias').update(payload).eq('id', noticia.id);
    if (error) { showToast('Error actualizando noticia', 'error'); console.error(error); return false; }
  } else {
    const { error } = await sb.from('noticias').insert(payload);
    if (error) { showToast('Error creando noticia', 'error'); console.error(error); return false; }
  }
  return true;
}

async function uploadNoticiaImagen(noticiaId, file) {
  const ext  = file.name.split('.').pop();
  const path = `noticias/${noticiaId || Date.now()}.${ext}`;
  const { error } = await sb.storage.from('noticias-img').upload(path, file, { upsert: true });
  if (error) { console.error('Error subiendo imagen noticia:', error); return null; }
  const { data } = sb.storage.from('noticias-img').getPublicUrl(path);
  // Cache-busting: como el upload reemplaza el mismo path, la URL pública es idéntica
  // a la anterior y el navegador serviría la imagen vieja desde caché si no agregamos esto.
  return data?.publicUrl ? `${data.publicUrl}?v=${Date.now()}` : null;
}

async function deleteNoticiaDB(id) {
  const { error } = await sb.from('noticias').update({ active: false }).eq('id', id);
  if (error) { showToast('Error eliminando noticia', 'error'); console.error(error); return false; }
  return true;
}

// ── SUPABASE: SOLICITUDES ───────────────────────
async function loadSolicitudes() {
  const { data, error } = await sb
    .from('v_admin_solicitudes')   // usa la vista creada en el SQL
    .select('*');
  if (error) { console.error('Error cargando solicitudes:', error); return; }
  ADMIN_SOLICITUDES = data.map(s => ({
    tramite:    s.tramite,
    nombre:     s.nombre,
    cedula:     s.cedula,
    local:      s.local,
    fecha:      s.fecha,
    estado:     s.estado,
    funcionario: s.funcionario,
  }));
  renderAdminTable();
}

async function insertSolicitudDB(tramite, formData) {
  // 1. Insertar solicitud principal
  const { error: errSol } = await sb.from('solicitudes').insert({
    tramite,
    nombre:       formData.nombre,
    cedula:       formData.cedula,
    email:        formData.email,
    telefono:     formData.telefono,
    direccion:    formData.direccion,
    nacimiento:   formData.nacimiento || null,
    local_code:   formData.localCode  || null,
    local_nombre: formData.localNombre || null,
    actividad:    formData.actividad   || null,
    descripcion:  formData.descripcion || null,
    estado:       'pendiente',
    documentos:   JSON.stringify(formData.documentos || []),
  });
  if (errSol) { console.error('Error insertando solicitud:', errSol); return false; }

  // 2. Insertar los 5 pasos del timeline
  const now = new Date();
  const fechaHora = now.toLocaleDateString('es-ES', { day:'2-digit', month:'short', year:'numeric' })
    .replace('.', '') + ', ' + now.toLocaleTimeString('es-ES', { hour:'2-digit', minute:'2-digit', hour12:true });

  const timeline = [
    { tramite, step_order:1, label:'Solicitud recibida',          step_date: fechaHora,   status:'done'    },
    { tramite, step_order:2, label:'Documentos verificados',       step_date:'Pendiente',  status:'pending' },
    { tramite, step_order:3, label:'En revisión administrativa',   step_date:'Pendiente',  status:'pending' },
    { tramite, step_order:4, label:'Aprobación de comisión',       step_date:'Pendiente',  status:'pending' },
    { tramite, step_order:5, label:'Firma de contrato',            step_date:'Pendiente',  status:'pending' },
  ];
  const { error: errTl } = await sb.from('tramite_timeline').insert(timeline);
  if (errTl) console.error('Error insertando timeline:', errTl);

  return true;
}

async function updateEstadoDB(tramite, newStatus) {
  const { error } = await sb.from('solicitudes')
    .update({ estado: newStatus }).eq('tramite', tramite);
  if (error) { showToast('Error actualizando estado', 'error'); console.error(error); return false; }
  return true;
}

async function updateAsignacionDB(tramite, local_nombre, funcionario) {
  const { error } = await sb.from('solicitudes')
    .update({ local_nombre, funcionario }).eq('tramite', tramite);
  if (error) { showToast('Error guardando asignación', 'error'); console.error(error); return false; }
  return true;
}

async function updateTimelineDB(tramite, steps) {
  // BUG FIX: capturar errores en cada actualizacion del timeline
  const results = await Promise.all(steps.map(step =>
    sb.from('tramite_timeline')
      .update({ step_date: step.step_date, status: step.status })
      .eq('tramite', tramite)
      .eq('step_order', step.step_order)
  ));
  const failed = results.filter(r => r.error);
  if (failed.length > 0) {
    failed.forEach(r => console.error('Error actualizando timeline paso:', r.error));
    showToast('Advertencia: algunos pasos del timeline no se actualizaron', 'error');
    return false;
  }
  return true;
}

async function deleteSolicitudDB(tramite) {
  // 1. Eliminar primero los pasos del timeline asociados (evita conflicto de llave foránea)
  const { error: errTl } = await sb.from('tramite_timeline').delete().eq('tramite', tramite);
  if (errTl) { showToast('Error eliminando el timeline de la solicitud', 'error'); console.error(errTl); return false; }

  // 2. Eliminar la solicitud principal.
  // IMPORTANTE: encadenamos .select() para que Supabase nos devuelva las filas
  // realmente borradas. Si una política RLS bloquea el DELETE, Postgrest NO
  // devuelve error: simplemente borra 0 filas. Sin el .select() no hay forma
  // de distinguir "se borró" de "RLS lo bloqueó silenciosamente".
  const { data, error: errSol } = await sb.from('solicitudes').delete().eq('tramite', tramite).select();
  if (errSol) { showToast('Error eliminando la solicitud', 'error'); console.error(errSol); return false; }

  if (!data || data.length === 0) {
    showToast('No se eliminó: revisa los permisos (RLS) en Supabase', 'error');
    console.error(
      `El DELETE en "solicitudes" para tramite=${tramite} no afectó ninguna fila.\n` +
      `Esto casi siempre significa que falta una política RLS de DELETE para el rol "anon" en la tabla "solicitudes" (y "tramite_timeline").`
    );
    return false;
  }

  return true;
}

async function getTramiteDetalle(tramiteNum) {
  const { data, error } = await sb
    .from('v_tramite_detalle')
    .select('*').eq('tramite', tramiteNum).single();
  if (error) return null;

  // Parsear timeline si viene como string JSON desde Supabase
  if (data && data.timeline) {
    if (typeof data.timeline === 'string') {
      try { data.timeline = JSON.parse(data.timeline); } catch { data.timeline = []; }
    }
    if (!Array.isArray(data.timeline)) data.timeline = [];
  } else if (data) {
    // Si la vista no incluye timeline, cargarlo directamente de la tabla
    const { data: tlRows, error: tlErr } = await sb
      .from('tramite_timeline')
      .select('step_order, label, step_date, status')
      .eq('tramite', tramiteNum)
      .order('step_order');
    if (!tlErr && tlRows) data.timeline = tlRows;
    else data.timeline = [];
  }

  return data;
}

// ── NAVIGATION ──────────────────────────────────
function setupNav() {
  const nav = document.getElementById('nav');
  const burger = document.getElementById('navBurger');
  const mobileNav = document.getElementById('navMobile');

  window.addEventListener('scroll', () => {
    if (window.scrollY > 60) nav.classList.add('scrolled');
    else nav.classList.remove('scrolled');
  });

  burger.addEventListener('click', () => {
    const open = mobileNav.classList.toggle('open');
    burger.setAttribute('aria-expanded', open);
  });
}

function closeMobileNav() {
  document.getElementById('navMobile').classList.remove('open');
}

function scrollToSection(id) {
  const el = document.getElementById(id);
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ── PARALLAX ──────────────────────────────────
function setupParallax() {
  const layer = document.getElementById('heroParallax');
  if (!layer) return;
  window.addEventListener('scroll', () => {
    const y = window.scrollY;
    if (y < window.innerHeight * 1.2) layer.style.transform = `translateY(${y * 0.25}px)`;
  }, { passive: true });
}

// ── SCROLL REVEAL ──────────────────────────────
function setupScrollReveal() {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry, i) => {
      if (entry.isIntersecting) {
        setTimeout(() => entry.target.classList.add('visible'), i * 80);
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.08, rootMargin: '0px 0px -40px 0px' });

  document.querySelectorAll('.reveal').forEach(el => observer.observe(el));
}

// ── STATS ANIMATION ──────────────────────────────
// Calcula los números reales de "Locales Totales", "Disponibles" y
// "Solicitantes Atendidos" y los pone en data-target ANTES de animar,
// para que el contador del hero ya no muestre cifras fijas/falsas.
async function loadHeroStatsTargets() {
  const elTotales     = document.getElementById('stat_locales_totales');
  const elDisponibles = document.getElementById('stat_locales_disponibles');
  const elAtendidos   = document.getElementById('stat_solicitantes_atendidos');

  // Locales totales y disponibles: ya están en el array LOCALES (cargado con loadLocales()).
  // Si por algún motivo no cargaron (LOCALES vacío), dejamos el valor de respaldo del HTML.
  if (LOCALES.length > 0) {
    const totalLocales = LOCALES.length;
    const disponibles  = LOCALES.filter(l => !l.occupied).length;
    if (elTotales)     elTotales.setAttribute('data-target', totalLocales);
    if (elDisponibles) elDisponibles.setAttribute('data-target', disponibles);
  }

  // Solicitantes atendidos: solo necesitamos el conteo, no los datos (head:true evita traer filas).
  try {
    const { count, error } = await sb
      .from('solicitudes')
      .select('*', { count: 'exact', head: true });
    if (!error && typeof count === 'number' && elAtendidos) {
      elAtendidos.setAttribute('data-target', count);
    } else if (error) {
      console.error('Error contando solicitudes para el hero:', error);
    }
  } catch (e) {
    console.error('Error contando solicitudes para el hero:', e);
  }
}

function animateStats() {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        document.querySelectorAll('.stat-number').forEach(el => {
          const target = parseInt(el.getAttribute('data-target'));
          animateCount(el, 0, target, 1800);
        });
        observer.disconnect();
      }
    });
  }, { threshold: 0.5 });

  const heroStats = document.querySelector('.hero-stats');
  if (heroStats) observer.observe(heroStats);
}

function animateCount(el, from, to, duration) {
  const start = performance.now();
  const update = (now) => {
    const elapsed = now - start;
    const progress = Math.min(elapsed / duration, 1);
    const ease = 1 - Math.pow(1 - progress, 4);
    el.textContent = Math.round(from + (to - from) * ease).toLocaleString('es');
    if (progress < 1) requestAnimationFrame(update);
  };
  requestAnimationFrame(update);
}

// ── FAQ ──────────────────────────────────────
function toggleFaq(btn) {
  const allBtns = document.querySelectorAll('.faq-q');
  const allAnswers = document.querySelectorAll('.faq-a');
  allBtns.forEach((b, i) => {
    if (b !== btn) { b.classList.remove('open'); allAnswers[i].classList.remove('open'); }
  });
  const answer = btn.nextElementSibling;
  btn.classList.toggle('open');
  answer.classList.toggle('open');
}

// ── LOCALES ──────────────────────────────────
function renderLocales() {
  const grid = document.getElementById('localesGrid');
  if (!grid) return;
  grid.innerHTML = LOCALES.map(l => {
    const iconIsUrl = l.icon && l.icon.startsWith('http');
    const thumbContent = iconIsUrl
      ? `<img src="${l.icon}" alt="${l.name}" style="width:100%;height:100%;object-fit:cover;position:absolute;inset:0;border-radius:inherit">`
      : l.icon || '🏪';
    return `
    <div class="local-card reveal" data-type="${l.type}">
      <div class="local-thumb local-thumb-${l.type}" style="${iconIsUrl ? 'position:relative;overflow:hidden;padding:0' : ''}">
        ${thumbContent}
        <div class="local-badge-available" ${l.occupied ? 'style="background:rgba(239,68,68,.15);color:#f87171;border-color:rgba(239,68,68,.25)"' : ''}>${l.occupied ? 'Ocupado' : 'Disponible'}</div>
      </div>
      <div class="local-body">
        <div class="local-code">${l.code}</div>
        <div class="local-name">${l.name}</div>
        <div class="local-category">${getCategoryLabel(l.category)}</div>
        <div class="local-meta">
          <div class="local-meta-item"><strong>${l.area} m²</strong> Área</div>
          <div class="local-meta-item"><strong>${l.floor}</strong></div>
        </div>
        <div class="local-price">B/. ${l.price.toFixed(2)} <span>/mes</span></div>
        ${l.occupied
          ? `<button class="local-cta" style="background:var(--c-surface2);color:var(--text-tertiary);cursor:not-allowed" disabled>No Disponible</button>`
          : `<button class="local-cta" onclick="preSelectLocal('${l.code}', '${l.name}')">Solicitar este Local</button>`}
      </div>
    </div>
  `;
  }).join('');

  setTimeout(() => {
    document.querySelectorAll('.local-card.reveal').forEach(el => {
      const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
          if (entry.isIntersecting) { entry.target.classList.add('visible'); observer.unobserve(entry.target); }
        });
      }, { threshold: 0.05 });
      observer.observe(el);
    });
  }, 50);
}

function getCategoryLabel(cat) {
  return { alimentos:'Alimentos y Bebidas', ropa:'Ropa y Calzado', servicios:'Servicios', artesania:'Artesanía', otros:'Otros' }[cat] || cat;
}

function filterLocales(type, btn) {
  currentFilter = type;
  document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  document.querySelectorAll('.local-card').forEach(card => {
    if (type === 'all' || card.dataset.type === type) card.classList.remove('hidden');
    else card.classList.add('hidden');
  });
}

function preSelectLocal(code, name) {
  document.getElementById('f_local').value = `Local ${code} — ${name.split(' ').slice(1,3).join(' ')}`;
  scrollToSection('solicitud');
  setTimeout(() => showToast(`Local ${code} preseleccionado`), 500);
}

// ── FORM STEPS ──────────────────────────────────
function goToStep(n) {
  if (n > currentStep && !validateStep(currentStep)) return;
  document.getElementById(`step${currentStep}`).classList.remove('active');
  currentStep = n;
  document.getElementById(`step${currentStep}`).classList.add('active');
  document.querySelectorAll('.step-indicator').forEach((ind, i) => {
    ind.classList.remove('active', 'done');
    if (i + 1 === currentStep) ind.classList.add('active');
    else if (i + 1 < currentStep) ind.classList.add('done');
  });
  document.querySelector('.form-wrapper').scrollIntoView({ behavior:'smooth', block:'start' });
}

function validateStep(step) {
  if (step === 1) {
    const fields = ['f_nombre','f_cedula','f_email','f_telefono','f_direccion','f_nacimiento'];
    let valid = true;
    fields.forEach(id => {
      const el = document.getElementById(id);
      if (!el.value.trim()) { markError(el, 'Este campo es obligatorio'); valid = false; }
    });
    const em = document.getElementById('f_email');
    if (em.value && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em.value)) {
      markError(em, 'Ingrese un correo válido'); valid = false;
    }
    return valid;
  }
  if (step === 2) {
    const act = document.getElementById('f_actividad');
    if (!act.value) { markError(act, 'Seleccione una actividad'); return false; }
    const desc = document.getElementById('f_descripcion');
    if (desc.value.trim().length < 30) { markError(desc, 'Mínimo 30 caracteres'); return false; }
    return true;
  }
  return true;
}

function markError(el, msg) {
  el.classList.add('error'); el.classList.remove('valid');
  const errEl = document.getElementById(`err_${el.id.replace('f_','')}`);
  if (errEl) errEl.textContent = msg;
  el.addEventListener('input', () => clearError(el), { once: true });
}

function clearError(el) {
  el.classList.remove('error');
  const errEl = document.getElementById(`err_${el.id.replace('f_','')}`);
  if (errEl) errEl.textContent = '';
  if (el.value.trim()) el.classList.add('valid');
}

function validateField(el) {
  if (el.value.trim()) {
    el.classList.remove('error'); el.classList.add('valid');
    const errEl = document.getElementById(`err_${el.id.replace('f_','')}`);
    if (errEl) errEl.textContent = '';
  }
}

function validateEmail(el) {
  if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(el.value)) {
    el.classList.remove('error'); el.classList.add('valid');
    const errEl = document.getElementById('err_email');
    if (errEl) errEl.textContent = '';
  } else if (el.value) {
    el.classList.add('error'); el.classList.remove('valid');
  }
}

function validateCedula(el) {
  const v = el.value.replace(/[^0-9\-]/g,'');
  el.value = v;
  if (v.length >= 8) { el.classList.add('valid'); el.classList.remove('error'); }
}

function validateTextarea(el) {
  const errEl = document.getElementById(`err_${el.id.replace('f_','')}`);
  if (el.value.trim().length >= 30) {
    el.classList.add('valid'); el.classList.remove('error');
    if (errEl) errEl.textContent = '';
  }
}

// ── UPLOADS ──────────────────────────────────
function triggerUpload(id) {
  document.getElementById(id).click();
}

function handleUpload(input, areaId, iconId, nameId) {
  const file = input.files[0];
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) { showToast('El archivo excede 5 MB', 'error'); return; }
  uploadedFiles[areaId] = file;
  document.getElementById(areaId).classList.add('uploaded');
  // Mostrar preview si es imagen
  const isImg = file.type.startsWith('image/');
  const iconEl = document.getElementById(iconId);
  if (isImg) {
    const reader = new FileReader();
    reader.onload = e => {
      iconEl.innerHTML = `<img src="${e.target.result}" alt="preview" style="width:56px;height:56px;object-fit:cover;border-radius:8px;display:block;margin:0 auto">`;
    };
    reader.readAsDataURL(file);
  } else {
    iconEl.textContent = '✅';
  }
  document.getElementById(nameId).textContent = file.name.length > 22 ? file.name.slice(0,20)+'…' : file.name;
}

// Subir un archivo a Supabase Storage y retornar la URL pública
async function uploadFileToStorage(tramite, areaId, file) {
  const ext  = file.name.split('.').pop();
  const path = `solicitudes/${tramite}/${areaId}.${ext}`;
  const { error } = await sb.storage.from('documentos').upload(path, file, { upsert: true });
  if (error) { console.error('Error subiendo archivo:', error); return null; }
  const { data } = sb.storage.from('documentos').getPublicUrl(path);
  return data?.publicUrl || null;
}

// ── FORM SUBMIT (integrado con Supabase) ─────────
async function submitForm() {
  if (!document.getElementById('f_terminos').checked) {
    showToast('Debe aceptar los términos y condiciones', 'error');
    return;
  }

  const btn     = document.querySelector('#step3 .btn-primary');
  const txt     = document.getElementById('submitBtnText');
  const spinner = document.getElementById('btnSpinner');
  txt.style.display = 'none';
  spinner.style.display = 'block';
  btn.disabled = true;

  try {
    const tramite = 'MPD-' + new Date().getFullYear() + '-' + String(Math.floor(Math.random()*9000)+1000);

    // Subir archivos a Supabase Storage y guardar URLs
    // Los IDs deben coincidir con los usados en handleUpload (el areaId)
    const docLabels = {
      area_cedula:        'Cédula de Identidad',
      area_antecedentes:  'Antecedentes Penales',
      area_paz:           'Paz y Salvo Municipal',
      area_plan:          'Plan de Negocio',
    };
    const documentos = await Promise.all(
      Object.entries(uploadedFiles).map(async ([areaId, file]) => {
        const url = await uploadFileToStorage(tramite, areaId, file);
        return {
          label: docLabels[areaId] || file.name,
          name:  file.name,
          type:  file.type,
          size:  file.size,
          url:   url || null,
        };
      })
    );

    const localRaw = document.getElementById('f_local').value.trim();
    const localCode = localRaw.match(/([A-Z]-\d+)/)?.[1] || null;

    const formData = {
      nombre:       document.getElementById('f_nombre').value.trim(),
      cedula:       document.getElementById('f_cedula').value.trim(),
      email:        document.getElementById('f_email').value.trim(),
      telefono:     document.getElementById('f_telefono').value.trim(),
      direccion:    document.getElementById('f_direccion').value.trim(),
      nacimiento:   document.getElementById('f_nacimiento').value || null,
      localCode,
      localNombre:  localRaw || 'Por confirmar',
      actividad:    document.getElementById('f_actividad')?.value || null,
      descripcion:  document.getElementById('f_descripcion')?.value?.trim() || null,
      documentos,
    };

    const ok = await insertSolicitudDB(tramite, formData);

    if (ok) {
      document.getElementById('tramiteNumero').textContent = tramite;

      // Agregar al panel admin local para reflejo inmediato sin recargar
      const hoy = new Date();
      const fechaCorta = hoy.toLocaleDateString('es-ES', { day:'2-digit', month:'short', year:'numeric' }).replace('.', '')
        + ', ' + hoy.toLocaleTimeString('es-ES', { hour:'2-digit', minute:'2-digit', hour12:true });
      ADMIN_SOLICITUDES.unshift({
        tramite, nombre: formData.nombre, cedula: formData.cedula,
        local: formData.localNombre, fecha: fechaCorta, estado: 'pendiente',
      });
      renderAdminTable();

      document.getElementById('step3').classList.remove('active');
      document.getElementById('stepSuccess').classList.add('active');
      document.querySelectorAll('.step-indicator').forEach(ind => { ind.classList.remove('active'); ind.classList.add('done'); });
    } else {
      showToast('Error al enviar la solicitud. Intente de nuevo.', 'error');
    }
  } catch (e) {
    console.error(e);
    showToast('Error inesperado. Intente de nuevo.', 'error');
  } finally {
    txt.style.display = '';
    spinner.style.display = 'none';
    btn.disabled = false;
  }
}

function resetForm() {
  currentStep = 1;
  document.getElementById('stepSuccess').classList.remove('active');
  document.getElementById('step1').classList.add('active');
  document.querySelectorAll('.step-indicator').forEach((ind, i) => {
    ind.classList.remove('active','done');
    if (i === 0) ind.classList.add('active');
  });
  document.querySelectorAll('.form-input').forEach(el => { el.value = ''; el.classList.remove('valid','error'); });
  document.getElementById('f_terminos').checked = false;
  uploadedFiles = {};
  document.querySelectorAll('.upload-area').forEach(a => a.classList.remove('uploaded'));
  document.querySelectorAll('.upload-icon').forEach((ic, i) => { ic.textContent = ['📄','📋','✅','📊'][i]; });
  document.querySelectorAll('.upload-sub').forEach(s => s.textContent = 'Haga clic para seleccionar');
}

// ── SEGUIMIENTO (integrado con Supabase) ─────────
async function buscarTramite() {
  const num = document.getElementById('t_tramite').value.trim().toUpperCase();
  const ced = document.getElementById('t_cedula').value.trim();
  const result = document.getElementById('trackingResult');
  const btn = document.querySelector('#seguimiento .btn-primary');

  if (!num || !ced) { showToast('Ingrese el número de trámite y cédula', 'error'); return; }

  btn.disabled = true;
  btn.innerHTML = '<div class="btn-spinner"></div>';

  try {
    const data = await getTramiteDetalle(num);

    if (!data) {
      showToast('Trámite no encontrado', 'error');
      result.style.display = 'none';
      return;
    }

    // Verificar que la cédula coincide
    if (data.cedula && ced && data.cedula.replace(/[^0-9]/g,'') !== ced.replace(/[^0-9]/g,'')) {
      showToast('Cédula no coincide con el trámite', 'error');
      result.style.display = 'none';
      return;
    }

    document.getElementById('tr_numero').textContent = num;
    document.getElementById('tr_nombre').textContent = data.nombre || '—';
    document.getElementById('tr_local').textContent  = data.local_nombre || data.local || '—';
    document.getElementById('tr_fecha').textContent  = data.fecha || '—';
    document.getElementById('tr_func').textContent   = data.funcionario || 'Por asignar';

    // Parsear documentos si existen
    let documentos = [];
    if (data.documentos) {
      try { documentos = typeof data.documentos === 'string' ? JSON.parse(data.documentos) : data.documentos; }
      catch { documentos = []; }
    }

    // Próxima acción basada en el timeline
    const tl = Array.isArray(data.timeline) ? data.timeline : [];
    const activeStep = tl.find(s => s.status === 'active');
    const nextStep   = tl.find(s => s.status === 'pending');
    const proxText   = activeStep ? activeStep.label : nextStep ? nextStep.label : 'Proceso completado';
    document.getElementById('tr_prox').textContent = proxText;

    // Badge
    const badge = document.getElementById('tr_badge');
    const badgeMap = {
      pendiente: ['badge-pendiente','⏳ Pendiente'],
      revision:  ['badge-revision','🔍 En Revisión'],
      aprobado:  ['badge-aprobado','✅ Aprobado'],
      rechazado: ['badge-rechazado','❌ Rechazado']
    };
    const [badgeClass, badgeText] = badgeMap[data.estado] || ['badge-pendiente','⏳ Pendiente'];
    badge.className = `tracking-status-badge ${badgeClass}`;
    badge.textContent = badgeText;

    // Timeline
    const tlEl = document.getElementById('tr_timeline');
    tlEl.innerHTML = tl.map((step, i, arr) => `
      <div class="timeline-step">
        <div style="display:flex;flex-direction:column;align-items:center">
          <div class="timeline-icon ${step.status}">${step.status==='done'?'✓':step.status==='active'?'●':'○'}</div>
          ${i < arr.length-1 ? '<div class="timeline-connector"></div>' : ''}
        </div>
        <div class="timeline-body">
          <div class="timeline-label">${step.label}</div>
          <div class="timeline-date">${step.step_date}</div>
        </div>
      </div>
    `).join('');

    // Mostrar documentos enviados si existen
    const docsEl = document.getElementById('tr_documentos');
    if (docsEl) {
      if (documentos.length > 0) {
        docsEl.style.display = 'block';
        const docsGrid = document.getElementById('tr_documentos_grid');
        if (docsGrid) {
          docsGrid.innerHTML = documentos.map(doc => {
            const isImg = doc.type && doc.type.startsWith('image/');
            const isPdf = doc.type === 'application/pdf';
            const icon  = isImg ? '🖼' : isPdf ? '📄' : '📎';
            const sizeKb = doc.size ? (doc.size / 1024).toFixed(0) + ' KB' : '';
            if (doc.url) {
              return `
                <a href="${doc.url}" target="_blank" rel="noopener" class="doc-preview-item" title="${doc.label}">
                  ${isImg
                    ? `<img src="${doc.url}" alt="${doc.label}" style="width:100%;height:80px;object-fit:cover;border-radius:6px;margin-bottom:.4rem">`
                    : `<div style="font-size:2rem;margin-bottom:.4rem">${icon}</div>`}
                  <div style="font-size:.75rem;font-weight:500;word-break:break-word">${doc.label}</div>
                  <div style="font-size:.7rem;color:var(--text-tertiary)">${sizeKb}</div>
                </a>`;
            } else {
              return `
                <div class="doc-preview-item" title="${doc.label}">
                  <div style="font-size:2rem;margin-bottom:.4rem">${icon}</div>
                  <div style="font-size:.75rem;font-weight:500;word-break:break-word">${doc.label}</div>
                  <div style="font-size:.7rem;color:var(--text-tertiary)">${sizeKb}</div>
                </div>`;
            }
          }).join('');
        }
      } else {
        docsEl.style.display = 'none';
      }
    }

    result.style.display = 'none';
    void result.offsetWidth;
    result.style.display = 'block';
    showToast('Trámite encontrado');

  } catch(e) {
    console.error(e);
    showToast('Error consultando trámite', 'error');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<span>Consultar Estado</span><svg width="16" height="16" viewBox="0 0 16 16" fill="none"><circle cx="7" cy="7" r="4" stroke="currentColor" stroke-width="1.5"/><path d="M11 11l2.5 2.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
  }
}

// ── NEWS ──────────────────────────────────────
function renderNews() {
  const grid = document.getElementById('newsGrid');
  if (!grid) return;
  grid.innerHTML = NEWS.map((n, i) => {
    const isImgIcon = n.icon && n.icon.startsWith('http');
    return `
    <div class="news-card reveal" data-type="${n.type}">
      <div class="news-thumb news-thumb-${n.type}" style="${isImgIcon ? 'padding:0;overflow:hidden' : ''}">
        ${isImgIcon ? `<img src="${n.icon}" alt="${n.title}" style="width:100%;height:100%;object-fit:cover;display:block">` : n.icon}
      </div>
      <div class="news-body">
        <div class="news-meta">
          <span class="news-type-badge badge-${n.type}">${{noticia:'Noticia',evento:'Evento',comunicado:'Comunicado'}[n.type]}</span>
          <span class="news-date">${n.date}</span>
        </div>
        <div class="news-title">${n.title}</div>
        <div class="news-excerpt">${n.excerpt}</div>
        <a href="#" class="news-read-more" onclick="event.preventDefault(); openNewsDetail(${i})">Leer más <span>›</span></a>
      </div>
    </div>
  `})
  .join('');
  setTimeout(() => {
    document.querySelectorAll('.news-card.reveal').forEach(el => {
      const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
          if (entry.isIntersecting) { entry.target.classList.add('visible'); observer.unobserve(entry.target); }
        });
      }, { threshold: 0.05 });
      observer.observe(el);
    });
  }, 50);
}

function filterNews(type, btn) {
  document.querySelectorAll('.news-tab').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  document.querySelectorAll('.news-card').forEach(card => {
    if (type === 'all' || card.dataset.type === type) card.classList.remove('hidden');
    else card.classList.add('hidden');
  });
}

function openNewsDetail(idx) {
  const n = NEWS[idx];
  if (!n) return;
  const typeLabel = { noticia:'Noticia', evento:'Evento', comunicado:'Comunicado' }[n.type] || n.type;
  const isImgIcon = n.icon && n.icon.startsWith('http');
  const body = (n.content && n.content.trim()) ? n.content : n.excerpt;

  document.getElementById('modalContent').innerHTML = `
    ${isImgIcon ? `<div style="margin:-2rem -2rem 1.25rem;border-radius:var(--radius-xl) var(--radius-xl) 0 0;overflow:hidden">
      <img src="${n.icon}" alt="${n.title}" style="width:100%;height:200px;object-fit:cover;display:block">
    </div>` : ''}
    <div class="news-meta" style="margin-bottom:.75rem">
      <span class="news-type-badge badge-${n.type}">${typeLabel}</span>
      <span class="news-date">${n.date}</span>
    </div>
    <h3 style="font-size:1.2rem;font-weight:700;margin-bottom:1rem;line-height:1.35">${n.title}</h3>
    <div style="font-size:.92rem;color:var(--text-secondary);line-height:1.75;white-space:pre-line">${body}</div>
    <div style="margin-top:1.5rem">
      <button class="btn-ghost" style="width:100%" onclick="closeModal()">Cerrar</button>
    </div>
  `;
  document.getElementById('modalOverlay').classList.add('open');
}

// ── ADMIN ──────────────────────────────────────
function adminLogin() {
  const user = document.getElementById('admin_user').value.trim();
  const pass = document.getElementById('admin_pass').value.trim();

  if (!user || !pass) { showToast('Ingrese usuario y contraseña', 'error'); return; }

  if (user === 'admin' && pass === '1234') {
    document.getElementById('adminLogin').style.display = 'none';
    document.getElementById('adminPanel').style.display = 'block';
    adminLoggedIn = true;
    loadSolicitudes();   // ← Carga real desde Supabase al entrar al panel
    showToast('Bienvenido, Administrador');
  } else {
    showToast('Credenciales incorrectas. Use admin / 1234', 'error');
    document.getElementById('admin_pass').value = '';
  }
}

function adminLogout() {
  document.getElementById('adminPanel').style.display = 'none';
  document.getElementById('adminLogin').style.display = 'block';
  document.getElementById('admin_user').value = '';
  document.getElementById('admin_pass').value = '';
  adminLoggedIn = false;
  showToast('Sesión cerrada');
}

function switchAdminTab(tab, btn) {
  document.querySelectorAll('.admin-nav-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  document.querySelectorAll('.admin-tab').forEach(t => t.classList.remove('active'));
  document.getElementById(`tab_${tab}`).classList.add('active');
  currentAdminTab = tab;
}

function renderAdminTable() {
  const tbody = document.getElementById('adminTableBody');
  if (!tbody) return;
  const chipClass = { pendiente:'chip-pendiente', revision:'chip-revision', aprobado:'chip-aprobado', rechazado:'chip-rechazado' };
  const chipLabel = { pendiente:'Pendiente', revision:'En Revisión', aprobado:'Aprobado', rechazado:'Rechazado' };

  tbody.innerHTML = ADMIN_SOLICITUDES.map((s, i) => `
    <tr data-search="${s.tramite.toLowerCase()}${s.nombre.toLowerCase()}${s.cedula}">
      <td><strong>${s.tramite}</strong></td>
      <td>${s.nombre}</td>
      <td>${s.cedula}</td>
      <td>${s.local}</td>
      <td>${s.fecha}</td>
      <td><span class="status-chip ${chipClass[s.estado]}">${chipLabel[s.estado]}</span></td>
      <td>
        <div class="admin-action-btns">
          <button class="admin-action-btn" onclick="changeStatus('${s.tramite}')">🔄 Estado</button>
          <button class="admin-action-btn" onclick="viewSolicitudModal('${s.tramite}')">👁 Ver</button>
          <button class="admin-action-btn" style="color:#f87171;border-color:rgba(239,68,68,.3)" onclick="confirmDeleteSolicitud('${s.tramite}', '${s.nombre.replace(/'/g, "\\'")}')">&#128465; Eliminar</button>
        </div>
      </td>
    </tr>
  `).join('');

  updateSolicitudesStats();
}

// Calcula los contadores reales (Pendientes / En Revisión / Aprobadas / Rechazadas)
// a partir de ADMIN_SOLICITUDES, en vez de los números fijos que había antes en el HTML.
function updateSolicitudesStats() {
  const counts = { pendiente: 0, revision: 0, aprobado: 0, rechazado: 0 };
  ADMIN_SOLICITUDES.forEach(s => { if (counts[s.estado] !== undefined) counts[s.estado]++; });

  const elPend = document.getElementById('stat_pendientes');
  const elRev  = document.getElementById('stat_revision');
  const elApro = document.getElementById('stat_aprobadas');
  const elRech = document.getElementById('stat_rechazadas');
  if (elPend) elPend.textContent = counts.pendiente;
  if (elRev)  elRev.textContent  = counts.revision;
  if (elApro) elApro.textContent = counts.aprobado;
  if (elRech) elRech.textContent = counts.rechazado;
}

async function viewSolicitudModal(tramiteOrIdx) {
  // BUG FIX: buscar por tramite (string) o por idx legacy para compatibilidad
  const s = typeof tramiteOrIdx === 'string'
    ? ADMIN_SOLICITUDES.find(x => x.tramite === tramiteOrIdx)
    : ADMIN_SOLICITUDES[tramiteOrIdx];
  if (!s) return;
  const idx = ADMIN_SOLICITUDES.indexOf(s);

  const chipClass = { pendiente:'chip-pendiente', revision:'chip-revision', aprobado:'chip-aprobado', rechazado:'chip-rechazado' };
  const chipLabel = { pendiente:'Pendiente', revision:'En Revisión', aprobado:'Aprobado', rechazado:'Rechazado' };
  const statuses  = ['pendiente','revision','aprobado','rechazado'];

  // Obtener detalles completos desde Supabase
  const ext = await getTramiteDetalle(s.tramite);
  const tl  = ext?.timeline || [];

  document.getElementById('modalContent').innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:1rem;margin-bottom:1.25rem">
      <div>
        <div style="font-size:.75rem;font-weight:600;letter-spacing:.1em;text-transform:uppercase;color:var(--text-tertiary);margin-bottom:.25rem">${s.tramite}</div>
        <h3 style="font-size:1.05rem;font-weight:600;margin:0">${s.nombre}</h3>
      </div>
      <span class="status-chip ${chipClass[s.estado]}">${chipLabel[s.estado]}</span>
    </div>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:.75rem;margin-bottom:1.25rem;padding:1rem;background:var(--c-surface);border:1px solid var(--c-border);border-radius:var(--radius-md)">
      <div style="display:flex;flex-direction:column;gap:.2rem;font-size:.85rem">
        <span style="color:var(--text-tertiary)">Cédula</span>
        <strong style="color:var(--text-primary)">${s.cedula}</strong>
      </div>
      <div style="display:flex;flex-direction:column;gap:.2rem;font-size:.85rem">
        <span style="color:var(--text-tertiary)">Fecha de Ingreso</span>
        <strong style="color:var(--text-primary)">${s.fecha}</strong>
      </div>
      <div class="form-group" style="font-size:.85rem">
        <label class="form-label" style="font-size:.75rem;color:var(--text-tertiary);text-transform:none;letter-spacing:normal">Local Asignado</label>
        <input type="text" class="form-input form-input--dark" id="edit_sol_local" value="${s.local}" placeholder="Ej. Local A-12">
      </div>
      <div class="form-group" style="font-size:.85rem">
        <label class="form-label" style="font-size:.75rem;color:var(--text-tertiary);text-transform:none;letter-spacing:normal">Funcionario que Atendió</label>
        <input type="text" class="form-input form-input--dark" id="edit_sol_func" value="${ext?.funcionario !== 'Por asignar' ? (ext?.funcionario || '') : ''}" placeholder="Ej. Lic. Roberto Sánchez">
      </div>
      <div style="grid-column:1/-1">
        <button class="btn-ghost" style="width:100%" onclick="saveSolicitudAsignacion('${s.tramite}',${idx})">💾 Guardar Local y Funcionario</button>
      </div>
    </div>

    ${tl.length ? `
    <div style="margin-bottom:1.25rem">
      <div style="font-size:.75rem;font-weight:600;text-transform:uppercase;letter-spacing:.08em;color:var(--text-tertiary);margin-bottom:.75rem">Línea de Tiempo</div>
      ${tl.map((step, i, arr) => `
        <div style="display:flex;gap:.75rem;align-items:flex-start">
          <div style="display:flex;flex-direction:column;align-items:center">
            <div style="width:24px;height:24px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:.7rem;font-weight:700;flex-shrink:0;
              background:${step.status==='done'?'var(--c-accent)':step.status==='active'?'var(--c-primary)':'var(--c-surface2)'};
              color:${step.status==='pending'?'var(--text-tertiary)':'#fff'}">
              ${step.status==='done'?'✓':step.status==='active'?'●':'○'}
            </div>
            ${i<arr.length-1?'<div style="width:2px;height:18px;background:var(--c-border);margin:2px 0"></div>':''}
          </div>
          <div style="padding:2px 0 ${i<arr.length-1?'4':'0'}px">
            <div style="font-size:.85rem;font-weight:500">${step.label}</div>
            <div style="font-size:.75rem;color:var(--text-tertiary)">${step.step_date}</div>
          </div>
        </div>
      `).join('')}
    </div>` : ''}

    ${(()=>{
      let docs=[];
      try{ docs = ext?.documentos ? (typeof ext.documentos==='string' ? JSON.parse(ext.documentos) : ext.documentos) : []; }catch{}
      if(!docs.length) return '';
      return `
      <div style="margin-bottom:1.25rem">
        <div style="font-size:.75rem;font-weight:600;text-transform:uppercase;letter-spacing:.08em;color:var(--text-tertiary);margin-bottom:.75rem">Documentos del Solicitante</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:.6rem">
          ${docs.map(doc=>{
            const isImg = doc.type && doc.type.startsWith('image/');
            const isPdf = doc.type==='application/pdf';
            const icon  = isImg?'🖼':isPdf?'📄':'📎';
            const sizeKb = doc.size ? (doc.size/1024).toFixed(0)+' KB' : '';
            if(doc.url){
              return `<a href="${doc.url}" target="_blank" rel="noopener"
                style="display:flex;flex-direction:column;align-items:center;gap:.4rem;padding:.75rem .5rem;background:var(--c-surface);border:1px solid var(--c-border);border-radius:var(--radius-md);text-decoration:none;color:var(--text-primary);transition:border-color .2s"
                onmouseover="this.style.borderColor='var(--c-primary)'" onmouseout="this.style.borderColor='var(--c-border)'"
                title="${doc.label}">
                ${isImg
                  ? `<img src="${doc.url}" alt="${doc.label}" style="width:100%;height:70px;object-fit:cover;border-radius:6px">`
                  : `<div style="font-size:2rem;line-height:1">${icon}</div>`}
                <div style="font-size:.7rem;font-weight:500;text-align:center;word-break:break-word;line-height:1.3">${doc.label}</div>
                <div style="font-size:.65rem;color:var(--text-tertiary)">${sizeKb}</div>
                <div style="font-size:.65rem;color:var(--c-primary);font-weight:600">Ver ↗</div>
              </a>`;
            } else {
              return `<div style="display:flex;flex-direction:column;align-items:center;gap:.4rem;padding:.75rem .5rem;background:var(--c-surface);border:1px solid var(--c-border);border-radius:var(--radius-md);opacity:.6" title="${doc.label}">
                <div style="font-size:2rem;line-height:1">${icon}</div>
                <div style="font-size:.7rem;font-weight:500;text-align:center;word-break:break-word">${doc.label}</div>
                <div style="font-size:.65rem;color:var(--text-tertiary)">Sin URL</div>
              </div>`;
            }
          }).join('')}
        </div>
      </div>`;
    })()}

    <div style="font-size:.75rem;font-weight:600;text-transform:uppercase;letter-spacing:.08em;color:var(--text-tertiary);margin-bottom:.5rem">
      Cambiar Estado
    </div>
    <div style="display:flex;gap:.5rem;flex-wrap:wrap;margin-bottom:1.25rem">
      ${statuses.map(st => `
        <button class="admin-action-btn ${s.estado===st?'admin-action-btn--active':''}"
          style="${s.estado===st?'background:var(--c-primary);color:#fff;border-color:var(--c-primary)':''}"
          onclick="setStatus('${s.tramite}','${st}',${idx})">
          ${{pendiente:'⏳ Pendiente',revision:'🔍 En Revisión',aprobado:'✅ Aprobado',rechazado:'❌ Rechazado'}[st]}
        </button>
      `).join('')}
    </div>
    <div style="display:flex;gap:.75rem">
      <button class="btn-ghost" style="flex:1" onclick="closeModal()">Cerrar</button>
      <button class="btn-primary" style="flex:1;background:#ef4444" onclick="rejectSolicitud('${s.tramite}',${idx})">Rechazar</button>
      <button class="btn-primary" style="flex:1" onclick="approveSolicitud('${s.tramite}',${idx})">Aprobar</button>
    </div>
  `;
  document.getElementById('modalOverlay').classList.add('open');
}

async function saveSolicitudAsignacion(tramite, idx) {
  const s = ADMIN_SOLICITUDES.find(x => x.tramite === tramite);
  if (!s) return;

  const local      = document.getElementById('edit_sol_local').value.trim();
  const funcionario = document.getElementById('edit_sol_func').value.trim();
  if (!local) { showToast('Indique el local asignado', 'error'); return; }

  const ok = await updateAsignacionDB(tramite, local, funcionario || 'Por asignar');
  if (!ok) return;

  s.local = local;
  renderAdminTable();
  showToast(`Trámite ${tramite}: local y funcionario actualizados`);

  // BUG FIX: pasar tramite en lugar de idx
  if (idx !== undefined) viewSolicitudModal(tramite);
}

async function setStatus(tramite, newStatus, idx) {
  // ── BUG FIX: actualizar Supabase PRIMERO; mutar estado local solo si éxito ──
  const ok = await updateEstadoDB(tramite, newStatus);
  if (!ok) return;

  const s = ADMIN_SOLICITUDES.find(x => x.tramite === tramite);
  if (s) s.estado = newStatus;

  // Marca de tiempo actual
  const ahora = new Date();
  const fechaHora = ahora.toLocaleDateString('es-PA', { day:'2-digit', month:'short', year:'numeric' })
    + ', ' + ahora.toLocaleTimeString('es-PA', { hour:'2-digit', minute:'2-digit', hour12:true });

  // Cargar pasos actuales del timeline
  const { data: steps, error: stepsErr } = await sb
    .from('tramite_timeline')
    .select('*')
    .eq('tramite', tramite)
    .order('step_order');

  if (!stepsErr && steps && steps.length > 0) {
    let updates = [];

    if (newStatus === 'aprobado') {
      // Todos los pasos → done con la hora actual
      updates = steps.map(step => ({
        step_order: step.step_order,
        step_date:  step.status === 'done' ? step.step_date : fechaHora,
        status:     'done'
      }));

    } else if (newStatus === 'revision') {
      // Paso 2 (Documentos verificados) → done; paso 3 (En revisión admin) → active
      updates = steps.map(step => {
        if (step.step_order === 2 && step.status !== 'done')
          return { step_order: step.step_order, step_date: fechaHora, status: 'done' };
        if (step.step_order === 3 && step.status !== 'done')
          return { step_order: step.step_order, step_date: `Iniciado: ${fechaHora}`, status: 'active' };
        // Resetear activos anteriores que sean > 3 a pending (si se retrocede)
        if (step.step_order > 3 && step.status !== 'done')
          return { step_order: step.step_order, step_date: 'Pendiente', status: 'pending' };
        return null;
      }).filter(Boolean);

    } else if (newStatus === 'rechazado') {
      // Dejar los done como están; marcar el primer active/pending como rechazado
      const firstPending = steps.find(s => s.status === 'active' || s.status === 'pending');
      if (firstPending) {
        updates = [{ step_order: firstPending.step_order, step_date: `Rechazado: ${fechaHora}`, status: 'active' }];
      }

    } else if (newStatus === 'pendiente') {
      // Resetear al estado inicial: solo paso 1 done, resto pending
      updates = steps.map(step => ({
        step_order: step.step_order,
        step_date:  step.step_order === 1 ? step.step_date : 'Pendiente',
        status:     step.step_order === 1 ? 'done' : 'pending'
      }));
    }

    if (updates.length > 0) await updateTimelineDB(tramite, updates);
  }

  renderAdminTable();
  const labels = { pendiente:'Pendiente', revision:'En Revisión', aprobado:'Aprobado', rechazado:'Rechazado' };
  showToast(`Trámite ${tramite} → ${labels[newStatus]}`);
  // BUG FIX: pasar tramite en lugar de idx para evitar desfase de indices
  if (idx !== undefined) viewSolicitudModal(tramite);
}

function approveSolicitud(tramite, idx) { setStatus(tramite, 'aprobado', idx); }
function rejectSolicitud(tramite, idx)  { setStatus(tramite, 'rechazado', idx); }

function confirmDeleteSolicitud(tramite, nombre) {
  document.getElementById('modalContent').innerHTML = `
    <div style="text-align:center;padding:.5rem 0">
      <div style="font-size:2.5rem;margin-bottom:1rem">🗑</div>
      <h3 style="font-size:1.05rem;font-weight:600;margin-bottom:.5rem">¿Eliminar esta solicitud?</h3>
      <p style="color:var(--text-secondary);font-size:.88rem;margin-bottom:.5rem;line-height:1.6">
        <strong style="color:var(--text-primary)">${tramite} — ${nombre}</strong>
      </p>
      <p style="color:#f87171;font-size:.82rem;margin-bottom:1.5rem">Esta acción eliminará la solicitud y su línea de tiempo permanentemente de la base de datos.</p>
      <div style="display:flex;gap:.75rem;justify-content:center">
        <button class="btn-ghost" onclick="closeModal()">Cancelar</button>
        <button class="btn-primary" style="background:#ef4444" onclick="executeDeleteSolicitud('${tramite}')">Sí, eliminar</button>
      </div>
    </div>
  `;
  document.getElementById('modalOverlay').classList.add('open');
}

async function executeDeleteSolicitud(tramite) {
  const ok = await deleteSolicitudDB(tramite);
  if (!ok) return;
  const idx = ADMIN_SOLICITUDES.findIndex(s => s.tramite === tramite);
  if (idx !== -1) ADMIN_SOLICITUDES.splice(idx, 1);
  closeModal();
  renderAdminTable();
  showToast(`Solicitud ${tramite} eliminada correctamente`);
}

function filterAdminTable() {
  const q = document.getElementById('adminSearchInput').value.toLowerCase();
  document.querySelectorAll('#adminTableBody tr').forEach(row => {
    row.style.display = row.dataset.search.includes(q) ? '' : 'none';
  });
}

async function changeStatus(tramite) {
  const statuses = ['pendiente','revision','aprobado','rechazado'];
  const solicitud = ADMIN_SOLICITUDES.find(s => s.tramite === tramite);
  if (!solicitud) return;
  const next = statuses[(statuses.indexOf(solicitud.estado) + 1) % statuses.length];
  // BUG FIX: eliminado toast duplicado; setStatus ya muestra el toast
  await setStatus(tramite, next);
}

// ── LOCALES ADMIN ──────────────────────────────
function renderLocalesAdmin() {
  const tbody = document.getElementById('localesAdminBody');
  if (!tbody) return;
  tbody.innerHTML = LOCALES.map((l, i) => `
    <tr>
      <td><strong>${l.code}</strong></td>
      <td>${getCategoryLabel(l.type)}</td>
      <td>${l.area}</td>
      <td>B/. ${l.price.toFixed(2)}</td>
      <td><span class="status-chip ${l.occupied ? 'chip-rechazado' : 'chip-aprobado'}">${l.occupied ? 'Ocupado' : 'Disponible'}</span></td>
      <td><span style="color:var(--text-tertiary)">—</span></td>
      <td>
        <div class="admin-action-btns">
          <button class="admin-action-btn" onclick="openEditLocalModal(${i})">Editar</button>
          <button class="admin-action-btn" onclick="toggleOcupado('${l.code}')">${l.occupied ? 'Liberar' : 'Ocupar'}</button>
          <button class="admin-action-btn" style="color:#f87171;border-color:rgba(239,68,68,.3)" onclick="confirmDeleteLocal('${l.code}', '${l.name}')">&#128465; Eliminar</button>
        </div>
      </td>
    </tr>
  `).join('');
}

function openEditLocalModal(idx) {
  const l = LOCALES[idx];
  if (!l) return;
  const categories = { alimentos:'Alimentos', ropa:'Ropa', servicios:'Servicios', artesania:'Artesanía', otros:'Otros' };
  const hasImg = l.icon && l.icon.startsWith('http');
  document.getElementById('modalContent').innerHTML = `
    <h3 style="margin-bottom:1.25rem;font-size:1.1rem;font-weight:600">✏ Editar Local</h3>
    <div class="form-group" style="margin-bottom:.9rem">
      <label class="form-label">Código del Local</label>
      <input type="text" class="form-input form-input--dark" id="edit_local_code" value="${l.code}">
    </div>
    <div class="form-group" style="margin-bottom:.9rem">
      <label class="form-label">Nombre del Local</label>
      <input type="text" class="form-input form-input--dark" id="edit_local_name" value="${l.name}">
    </div>
    <div class="form-group" style="margin-bottom:.9rem">
      <label class="form-label">Zona / Categoría</label>
      <select class="form-input form-input--dark" id="edit_local_category">
        ${Object.entries(categories).map(([val, label]) => `<option value="${val}" ${l.type===val?'selected':''}>${label}</option>`).join('')}
      </select>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:.9rem;margin-bottom:.9rem">
      <div class="form-group">
        <label class="form-label">Área (m²)</label>
        <input type="number" class="form-input form-input--dark" id="edit_local_area" value="${l.area}">
      </div>
      <div class="form-group">
        <label class="form-label">Precio/mes (B/.)</label>
        <input type="number" class="form-input form-input--dark" id="edit_local_price" value="${l.price}">
      </div>
    </div>
    <div class="form-group" style="margin-bottom:.9rem">
      <label class="form-label">Piso / Ubicación</label>
      <input type="text" class="form-input form-input--dark" id="edit_local_floor" value="${l.floor}">
    </div>
    <div class="form-group" style="margin-bottom:1.25rem">
      <label class="form-label">Imagen del Local (reemplaza el emoji)</label>
      <div id="local_img_preview" style="margin-bottom:.5rem">
        ${hasImg
          ? `<img src="${l.icon}" alt="imagen" style="width:100%;height:120px;object-fit:cover;border-radius:8px">`
          : `<div style="width:100%;height:80px;background:var(--c-surface2);border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:2rem">${l.icon || '🏪'}</div>`}
      </div>
      <input type="file" id="edit_local_img" accept="image/*" style="display:none" onchange="previewLocalImg(this)">
      <button type="button" class="btn-ghost" style="width:100%;font-size:.85rem" onclick="document.getElementById('edit_local_img').click()">
        📷 ${hasImg ? 'Cambiar imagen' : 'Subir imagen (reemplaza emoji)'}
      </button>
      <div id="edit_local_img_status" style="font-size:.75rem;color:var(--text-tertiary);margin-top:.3rem;text-align:center"></div>
    </div>
    <div style="display:flex;gap:.75rem">
      <button class="btn-ghost" style="flex:1" onclick="closeModal()">Cancelar</button>
      <button class="btn-primary" style="flex:2" onclick="saveEditLocal(${idx})">Guardar Cambios</button>
    </div>
  `;
  document.getElementById('modalOverlay').classList.add('open');
}

function previewLocalImg(input) {
  const file = input.files[0];
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) { showToast('La imagen excede 5 MB', 'error'); return; }
  const reader = new FileReader();
  reader.onload = e => {
    document.getElementById('local_img_preview').innerHTML =
      `<img src="${e.target.result}" alt="preview" style="width:100%;height:120px;object-fit:cover;border-radius:8px">`;
    document.getElementById('edit_local_img_status').textContent = `✓ ${file.name}`;
  };
  reader.readAsDataURL(file);
}

async function saveEditLocal(idx) {
  const l = LOCALES[idx];
  if (!l) return;
  const code     = document.getElementById('edit_local_code').value.trim();
  const name     = document.getElementById('edit_local_name').value.trim();
  const category = document.getElementById('edit_local_category').value;
  const area     = parseFloat(document.getElementById('edit_local_area').value);
  const price    = parseFloat(document.getElementById('edit_local_price').value);
  const floor    = document.getElementById('edit_local_floor').value.trim();

  if (!code || !name || !floor) { showToast('Complete todos los campos obligatorios', 'error'); return; }
  if (isNaN(area) || area <= 0)  { showToast('Ingrese un área válida', 'error'); return; }
  if (isNaN(price) || price <= 0) { showToast('Ingrese un precio válido', 'error'); return; }

  // Subir imagen si se seleccionó una nueva
  let iconVal = l.icon;
  const imgInput = document.getElementById('edit_local_img');
  if (imgInput && imgInput.files[0]) {
    const file = imgInput.files[0];
    const ext  = file.name.split('.').pop();
    const path = `locales/${code}.${ext}`;
    const { error: upErr } = await sb.storage.from('locales-img').upload(path, file, { upsert: true });
    if (upErr) { showToast('Error subiendo imagen', 'error'); console.error(upErr); }
    else {
      const { data } = sb.storage.from('locales-img').getPublicUrl(path);
      // Cache-busting: el upload reemplaza el mismo path, así que sin esto el
      // navegador seguiría mostrando la imagen anterior desde caché.
      iconVal = data?.publicUrl ? `${data.publicUrl}?v=${Date.now()}` : iconVal;
    }
  }

  const updated = { ...l, code, name, category, type: category, area, price, floor, icon: iconVal };
  const ok = await saveLocalToDB(updated);
  if (!ok) return;

  LOCALES[idx] = updated;
  closeModal();
  renderLocalesAdmin();
  renderLocales();
  showToast(`Local ${code} actualizado correctamente`);
}

async function toggleOcupado(code) {
  const local = LOCALES.find(l => l.code === code);
  if (!local) return;
  const newVal = !local.occupied;
  const ok = await toggleOcupadoDB(code, newVal);
  if (!ok) return;
  local.occupied = newVal;
  renderLocalesAdmin();
  renderLocales();
  showToast(`Local ${code} marcado como ${newVal ? 'ocupado' : 'disponible'}`);
}

function confirmDeleteLocal(code, name) {
  document.getElementById('modalContent').innerHTML = `
    <div style="text-align:center;padding:.5rem 0">
      <div style="font-size:2.5rem;margin-bottom:1rem">🗑</div>
      <h3 style="font-size:1.05rem;font-weight:600;margin-bottom:.5rem">¿Eliminar este arrendatario?</h3>
      <p style="color:var(--text-secondary);font-size:.88rem;margin-bottom:.5rem;line-height:1.6">
        <strong style="color:var(--text-primary)">${code} — ${name}</strong>
      </p>
      <p style="color:#f87171;font-size:.82rem;margin-bottom:1.5rem">Esta acción eliminará el local permanentemente de la base de datos.</p>
      <div style="display:flex;gap:.75rem;justify-content:center">
        <button class="btn-ghost" onclick="closeModal()">Cancelar</button>
        <button class="btn-primary" style="background:#ef4444" onclick="executeDeleteLocal('${code}')">Sí, eliminar</button>
      </div>
    </div>
  `;
  document.getElementById('modalOverlay').classList.add('open');
}

async function executeDeleteLocal(code) {
  const ok = await deleteLocalDB(code);
  if (!ok) return;
  const idx = LOCALES.findIndex(l => l.code === code);
  if (idx !== -1) LOCALES.splice(idx, 1);
  closeModal();
  renderLocalesAdmin();
  renderLocales();
  showToast(`Local ${code} eliminado correctamente`);
}

function openLocalModal() {
  document.getElementById('modalContent').innerHTML = `
    <h3 style="margin-bottom:1.25rem;font-size:1.1rem;font-weight:600">Agregar Nuevo Local</h3>
    <div class="form-group" style="margin-bottom:.9rem">
      <label class="form-label">Código del Local</label>
      <input type="text" class="form-input form-input--dark" id="new_local_code" placeholder="Ej. H-01">
    </div>
    <div class="form-group" style="margin-bottom:.9rem">
      <label class="form-label">Nombre del Local</label>
      <input type="text" class="form-input form-input--dark" id="new_local_name" placeholder="Ej. Local Ropa H-01">
    </div>
    <div class="form-group" style="margin-bottom:.9rem">
      <label class="form-label">Zona / Categoría</label>
      <select class="form-input form-input--dark" id="new_local_category">
        <option value="alimentos">Alimentos</option>
        <option value="ropa">Ropa</option>
        <option value="servicios">Servicios</option>
        <option value="artesania">Artesanía</option>
        <option value="otros">Otros</option>
      </select>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:.9rem;margin-bottom:.9rem">
      <div class="form-group">
        <label class="form-label">Área (m²)</label>
        <input type="number" class="form-input form-input--dark" id="new_local_area" placeholder="20">
      </div>
      <div class="form-group">
        <label class="form-label">Precio/mes (B/.)</label>
        <input type="number" class="form-input form-input--dark" id="new_local_price" placeholder="300">
      </div>
    </div>
    <div class="form-group" style="margin-bottom:.9rem">
      <label class="form-label">Piso / Ubicación</label>
      <input type="text" class="form-input form-input--dark" id="new_local_floor" placeholder="Ej. Galería">
    </div>
    <div class="form-group" style="margin-bottom:1.25rem">
      <label class="form-label">Foto del Local (opcional)</label>
      <div id="new_local_img_preview" style="margin-bottom:.5rem;min-height:60px;background:var(--c-surface2);border-radius:8px;display:flex;align-items:center;justify-content:center;color:var(--text-tertiary);font-size:.85rem">
        Sin imagen seleccionada
      </div>
      <input type="file" id="new_local_img" accept="image/*" style="display:none" onchange="previewNewLocalImg(this)">
      <button type="button" class="btn-ghost" style="width:100%;font-size:.85rem" onclick="document.getElementById('new_local_img').click()">
        📷 Subir foto del local
      </button>
      <div id="new_local_img_status" style="font-size:.75rem;color:var(--text-tertiary);margin-top:.3rem;text-align:center"></div>
    </div>
    <div style="display:flex;gap:.75rem">
      <button class="btn-ghost" style="flex:1" onclick="closeModal()">Cancelar</button>
      <button class="btn-primary" style="flex:2" onclick="addLocalModal()">Guardar Local</button>
    </div>
  `;
  document.getElementById('modalOverlay').classList.add('open');
}

function previewNewLocalImg(input) {
  const file = input.files[0];
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) { showToast('La imagen excede 5 MB', 'error'); return; }
  const reader = new FileReader();
  reader.onload = e => {
    document.getElementById('new_local_img_preview').innerHTML =
      `<img src="${e.target.result}" alt="preview" style="width:100%;height:120px;object-fit:cover;border-radius:8px">`;
    document.getElementById('new_local_img_status').textContent = `✓ ${file.name}`;
  };
  reader.readAsDataURL(file);
}

async function addLocalModal() {
  const code     = document.getElementById('new_local_code').value.trim();
  const name     = document.getElementById('new_local_name').value.trim();
  const category = document.getElementById('new_local_category').value;
  const area     = parseFloat(document.getElementById('new_local_area').value);
  const price    = parseFloat(document.getElementById('new_local_price').value);
  const floor    = document.getElementById('new_local_floor').value.trim();

  if (!code || !name || !floor) { showToast('Complete todos los campos', 'error'); return; }
  if (isNaN(area) || area <= 0)  { showToast('Área inválida', 'error'); return; }
  if (isNaN(price) || price <= 0) { showToast('Precio inválido', 'error'); return; }
  if (LOCALES.find(l => l.code === code)) { showToast('Ya existe un local con ese código', 'error'); return; }

  // Subir imagen si se seleccionó
  let iconVal = '🏪';
  const imgInput = document.getElementById('new_local_img');
  if (imgInput && imgInput.files[0]) {
    const file = imgInput.files[0];
    const ext  = file.name.split('.').pop();
    const path = `locales/${code}.${ext}`;
    const { error: upErr } = await sb.storage.from('locales-img').upload(path, file, { upsert: true });
    if (upErr) { console.error('Error subiendo imagen de local:', upErr); }
    else {
      const { data } = sb.storage.from('locales-img').getPublicUrl(path);
      // Cache-busting por si más adelante se reemplaza esta misma imagen
      if (data?.publicUrl) iconVal = `${data.publicUrl}?v=${Date.now()}`;
    }
  }

  const newLocal = { code, name, category, type: category, area, price, floor, icon: iconVal, occupied: false };
  const ok = await insertLocalDB(newLocal);
  if (!ok) return;

  LOCALES.push(newLocal);
  closeModal();
  renderLocalesAdmin();
  renderLocales();
  showToast('Local agregado exitosamente');
}

// ── NEWS ADMIN ──────────────────────────────────
function renderNewsAdmin() {
  const grid = document.getElementById('newsAdminGrid');
  if (!grid) return;
  const typeLabel = { noticia:'Noticia', evento:'Evento', comunicado:'Comunicado' };
  grid.innerHTML = NEWS.map((n, i) => `
    <div class="news-admin-card" id="news-admin-card-${i}">
      <div class="news-meta" style="margin-bottom:.5rem">
        <span class="news-type-badge badge-${n.type}">${typeLabel[n.type] || n.type}</span>
        <span class="news-date">${n.date}</span>
      </div>
      <div class="news-admin-card-title">${n.title}</div>
      <div class="news-admin-card-meta">${n.excerpt.slice(0,70)}…</div>
      <div class="news-admin-actions">
        <button class="admin-action-btn" onclick="openEditNewsModal(${i})">✏ Editar</button>
        <button class="admin-action-btn" style="color:#f87171;border-color:rgba(239,68,68,.3)" onclick="deleteNews(${i})">🗑 Eliminar</button>
      </div>
    </div>
  `).join('');
}

function openEditNewsModal(idx) {
  const n = NEWS[idx];
  if (!n) return;
  document.getElementById('modalContent').innerHTML = `
    <h3 style="margin-bottom:1.25rem;font-size:1.1rem;font-weight:600">✏ Editar Publicación</h3>
    <div class="form-group" style="margin-bottom:.9rem">
      <label class="form-label">Tipo</label>
      <select class="form-input form-input--dark" id="edit_type">
        <option value="noticia" ${n.type==='noticia'?'selected':''}>Noticia</option>
        <option value="evento" ${n.type==='evento'?'selected':''}>Evento</option>
        <option value="comunicado" ${n.type==='comunicado'?'selected':''}>Comunicado</option>
      </select>
    </div>
    <div class="form-group" style="margin-bottom:.9rem">
      <label class="form-label">Título</label>
      <input type="text" class="form-input form-input--dark" id="edit_title" value="${n.title}">
    </div>
    <div class="form-group" style="margin-bottom:.9rem">
      <label class="form-label">Resumen (se muestra en la tarjeta)</label>
      <textarea class="form-input form-input--dark form-textarea" id="edit_excerpt" style="height:80px">${n.excerpt}</textarea>
    </div>
    <div class="form-group" style="margin-bottom:.9rem">
      <label class="form-label">Contenido completo (opcional — se muestra al hacer clic en "Leer más")</label>
      <textarea class="form-input form-input--dark form-textarea" id="edit_content" placeholder="Si lo dejas vacío, se mostrará el resumen" style="height:140px">${n.content || ''}</textarea>
    </div>
    <div class="form-group" style="margin-bottom:.9rem">
      <label class="form-label">Fecha</label>
      <input type="text" class="form-input form-input--dark" id="edit_date" value="${n.date}">
    </div>
    <div class="form-group" style="margin-bottom:1.25rem">
      <label class="form-label">Imagen de portada</label>
      <div id="edit_news_img_preview" style="margin-bottom:.5rem;border-radius:8px;overflow:hidden">
        ${n.icon && n.icon.startsWith('http')
          ? `<img src="${n.icon}" alt="portada" style="width:100%;height:120px;object-fit:cover;border-radius:8px">`
          : `<div style="min-height:60px;background:var(--c-surface2);border-radius:8px;display:flex;align-items:center;justify-content:center;color:var(--text-tertiary);font-size:.85rem">Sin imagen (emoji: ${n.icon})</div>`}
      </div>
      <input type="file" id="edit_news_img" accept="image/*" style="display:none" onchange="previewNewsImg(this,'edit_news_img_preview','edit_news_img_status')">
      <button type="button" class="btn-ghost" style="width:100%;font-size:.85rem" onclick="document.getElementById('edit_news_img').click()">📷 ${n.icon && n.icon.startsWith('http') ? 'Cambiar imagen' : 'Subir imagen de portada'}</button>
      <div id="edit_news_img_status" style="font-size:.75rem;color:var(--text-tertiary);margin-top:.3rem;text-align:center"></div>
    </div>
    <div style="display:flex;gap:.75rem">
      <button class="btn-ghost" style="flex:1" onclick="closeModal()">Cancelar</button>
      <button class="btn-primary" style="flex:2" onclick="saveEditNews(${idx})">Guardar Cambios</button>
    </div>
  `;
  document.getElementById('modalOverlay').classList.add('open');
}

async function saveEditNews(idx) {
  const title   = document.getElementById('edit_title').value.trim();
  const excerpt = document.getElementById('edit_excerpt').value.trim();
  const content = document.getElementById('edit_content').value.trim();
  const type    = document.getElementById('edit_type').value;
  const date    = document.getElementById('edit_date').value.trim();
  if (!title || !excerpt) { showToast('El título y el resumen son obligatorios', 'error'); return; }

  // Subir imagen si se seleccionó una nueva
  let iconVal = NEWS[idx].icon;
  const imgInput = document.getElementById('edit_news_img');
  if (imgInput && imgInput.files[0]) {
    const url = await uploadNoticiaImagen(NEWS[idx].id || Date.now(), imgInput.files[0]);
    if (url) iconVal = url;
  }

  const updated = { ...NEWS[idx], type, title, excerpt, content, icon: iconVal, date };
  const ok = await saveNoticiaDB(updated);
  if (!ok) return;

  NEWS[idx] = updated;
  closeModal();
  renderNewsAdmin();
  renderNews();
  showToast('Publicación actualizada correctamente');
}

function deleteNews(idx) {
  const n = NEWS[idx];
  if (!n) return;
  document.getElementById('modalContent').innerHTML = `
    <div style="text-align:center;padding:.5rem 0">
      <div style="font-size:2.5rem;margin-bottom:1rem">🗑</div>
      <h3 style="font-size:1.05rem;font-weight:600;margin-bottom:.5rem">¿Eliminar esta publicación?</h3>
      <p style="color:var(--text-secondary);font-size:.88rem;margin-bottom:1.5rem;line-height:1.6">"${n.title.slice(0,60)}${n.title.length>60?'…':''}"</p>
      <p style="color:#f87171;font-size:.82rem;margin-bottom:1.5rem">Esta acción no se puede deshacer.</p>
      <div style="display:flex;gap:.75rem;justify-content:center">
        <button class="btn-ghost" onclick="closeModal()">Cancelar</button>
        <button class="btn-primary" style="background:#ef4444" onclick="confirmDeleteNews(${idx})">Sí, eliminar</button>
      </div>
    </div>
  `;
  document.getElementById('modalOverlay').classList.add('open');
}

async function confirmDeleteNews(idx) {
  const n = NEWS[idx];
  if (!n) return;
  const ok = await deleteNoticiaDB(n.id);
  if (!ok) return;
  NEWS.splice(idx, 1);
  closeModal();
  renderNewsAdmin();
  renderNews();
  showToast('Publicación eliminada');
}

function openNewsModal() {
  document.getElementById('modalContent').innerHTML = `
    <h3 style="margin-bottom:1.25rem;font-size:1.1rem;font-weight:600">Nueva Publicación</h3>
    <div class="form-group" style="margin-bottom:.9rem">
      <label class="form-label">Tipo</label>
      <select class="form-input form-input--dark" id="new_type">
        <option value="noticia">Noticia</option>
        <option value="evento">Evento</option>
        <option value="comunicado">Comunicado</option>
      </select>
    </div>
    <div class="form-group" style="margin-bottom:.9rem">
      <label class="form-label">Título</label>
      <input type="text" class="form-input form-input--dark" id="new_news_title" placeholder="Título de la publicación">
    </div>
    <div class="form-group" style="margin-bottom:.9rem">
      <label class="form-label">Resumen (se muestra en la tarjeta)</label>
      <textarea class="form-input form-input--dark form-textarea" id="new_news_excerpt" placeholder="Resumen corto de la publicación..." style="height:80px"></textarea>
    </div>
    <div class="form-group" style="margin-bottom:.9rem">
      <label class="form-label">Contenido completo (opcional — se muestra al hacer clic en "Leer más")</label>
      <textarea class="form-input form-input--dark form-textarea" id="new_news_content" placeholder="Texto completo de la publicación... (si lo dejas vacío, se mostrará el resumen)" style="height:140px"></textarea>
    </div>
    <div class="form-group" style="margin-bottom:.9rem">
      <label class="form-label">Fecha (Ej. 14 Jun 2026)</label>
      <input type="text" class="form-input form-input--dark" id="new_news_date" placeholder="14 Jun 2026">
    </div>
    <div class="form-group" style="margin-bottom:1.25rem">
      <label class="form-label">Imagen de portada (opcional)</label>
      <div id="new_news_img_preview" style="margin-bottom:.5rem;min-height:60px;background:var(--c-surface2);border-radius:8px;display:flex;align-items:center;justify-content:center;color:var(--text-tertiary);font-size:.85rem">Sin imagen seleccionada</div>
      <input type="file" id="new_news_img" accept="image/*" style="display:none" onchange="previewNewsImg(this,'new_news_img_preview','new_news_img_status')">
      <button type="button" class="btn-ghost" style="width:100%;font-size:.85rem" onclick="document.getElementById('new_news_img').click()">📷 Subir imagen de portada</button>
      <div id="new_news_img_status" style="font-size:.75rem;color:var(--text-tertiary);margin-top:.3rem;text-align:center"></div>
    </div>
    <div style="display:flex;gap:.75rem">
      <button class="btn-ghost" style="flex:1" onclick="closeModal()">Cancelar</button>
      <button class="btn-primary" style="flex:2" onclick="addNewsModal()">Publicar</button>
    </div>
  `;
  document.getElementById('modalOverlay').classList.add('open');
}

function previewNewsImg(input, previewId, statusId) {
  const file = input.files[0];
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) { showToast('La imagen excede 5 MB', 'error'); return; }
  const reader = new FileReader();
  reader.onload = e => {
    document.getElementById(previewId).innerHTML =
      `<img src="${e.target.result}" alt="preview" style="width:100%;height:120px;object-fit:cover;border-radius:8px">`;
    document.getElementById(statusId).textContent = `✓ ${file.name}`;
  };
  reader.readAsDataURL(file);
}

async function addNewsModal() {
  const type    = document.getElementById('new_type').value;
  const title   = document.getElementById('new_news_title').value.trim();
  const excerpt = document.getElementById('new_news_excerpt').value.trim();
  const content = document.getElementById('new_news_content').value.trim();
  const date    = document.getElementById('new_news_date').value.trim();
  const iconMap = { noticia:'📢', evento:'🎉', comunicado:'📋' };

  if (!title || !excerpt) { showToast('Título y resumen son obligatorios', 'error'); return; }

  // Subir imagen si se seleccionó una
  let iconVal = iconMap[type];
  const imgInput = document.getElementById('new_news_img');
  if (imgInput && imgInput.files[0]) {
    const url = await uploadNoticiaImagen(Date.now(), imgInput.files[0]);
    if (url) iconVal = url;
  }

  const newNoticia = { type, icon: iconVal, title, excerpt, content, date: date || new Date().toLocaleDateString('es-ES', { day:'numeric', month:'short', year:'numeric' }) };
  const ok = await saveNoticiaDB(newNoticia);
  if (!ok) return;

  await loadNews();
  closeModal();
  renderNewsAdmin();
  renderNews();
  showToast('Publicación creada exitosamente');
}

// ── MODAL ──────────────────────────────────────
function closeModal() {
  document.getElementById('modalOverlay').classList.remove('open');
}

// ── TOAST ──────────────────────────────────────
let toastTimer;
function showToast(msg, type = 'success') {
  const toast = document.getElementById('toast');
  toast.textContent = (type === 'error' ? '⚠ ' : '✓ ') + msg;
  toast.style.borderColor = type === 'error' ? 'rgba(239,68,68,.3)' : 'rgba(34,197,94,.3)';
  toast.style.color = type === 'error' ? '#f87171' : '#4ade80';
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 3200);
}