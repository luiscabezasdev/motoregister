if (window.top !== window.self) {
document.documentElement.textContent = '';
throw new Error('Motoregister no se puede abrir dentro de otra página.');
}
const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const enLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
function errorAmable(error) {
if (enLocal) console.error(error);
if (!navigator.onLine) return 'Sin conexión a internet.';
if (error?.code === '42501') return 'No tienes permiso para hacer eso.';
if (error?.code === '23514') return 'Algún dato no es válido, revísalo.';
return 'Ocurrió un error. Intenta de nuevo.';
}
let moto = null;
let tanqueos = [];
let lecturas = [];
let docs = { soat: [], tecnomecanica: [], impuesto: [] };
let ahorro = {};
let mants = [];
let aceiteCfg = null;
let otros = [];
let presuPiezas = {};
let presuCfg = null;
let presuError = false;
const $ = (id) => document.getElementById(id);
const pesos = (n) => '$' + Math.round(n).toLocaleString('es-CO');
const km = (n) => Math.round(n).toLocaleString('es-CO');
const plural = (n, palabra) => `${n} ${palabra}${n === 1 ? '' : 's'}`;
const hoy = () => new Date().toLocaleDateString('en-CA');
const fechaLocal = (s) => { const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d); };
const fechaLarga = (s) => fechaLocal(s).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' });
function crear(etiqueta, clase, texto) {
const el = document.createElement(etiqueta);
if (clase) el.className = clase;
if (texto != null) el.textContent = texto;
return el;
}
const POR_PAGINA = 10;
const paginas = {};
function paginar(id, filas) {
const total = Math.max(1, Math.ceil(filas.length / POR_PAGINA));
const pag = Math.min(paginas[id] ?? 1, total);
paginas[id] = pag;
const ini = (pag - 1) * POR_PAGINA;
const visibles = filas.slice(ini, ini + POR_PAGINA);
if (total === 1) { $(id).replaceChildren(...visibles); return; }
const ir = (n) => {
paginas[id] = n;
paginar(id, filas);
$(id).scrollIntoView({ block: 'start', behavior: 'smooth' });
};
const boton = (texto, n, etiqueta) => {
const b = crear('button', 'btn-pagina', texto);
b.type = 'button';
b.disabled = n < 1 || n > total;
b.setAttribute('aria-label', etiqueta);
b.addEventListener('click', () => ir(n));
return b;
};
const barra = crear('nav', 'paginacion');
barra.setAttribute('aria-label', 'Páginas');
const info = crear('span', 'paginacion-info');
info.append(crear('b', '', `Página ${pag} de ${total}`),
crear('small', '', `${ini + 1}–${ini + visibles.length} de ${filas.length}`));
barra.append(boton('‹ Anterior', pag - 1, 'Página anterior'), info, boton('Siguiente ›', pag + 1, 'Página siguiente'));
$(id).replaceChildren(...visibles, barra);
}
const aPrimeraPagina = (id) => { paginas[id] = 1; };
const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
let calCampo = null;
let calVista = null;
const aISO = (a, m, d) => `${a}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const fechaPermitida = (iso) => (!calCampo.min || iso >= calCampo.min) && (!calCampo.max || iso <= calCampo.max);
function prepararFecha(input) {
input.type = 'text';
input.readOnly = true;
input.classList.add('campo-fecha');
input.placeholder = 'Toca para elegir';
input.addEventListener('click', () => abrirCalendario(input));
input.addEventListener('keydown', (e) => {
if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrirCalendario(input); }
});
}
document.querySelectorAll('input[type=date]').forEach(prepararFecha);
function abrirCalendario(input) {
calCampo = input;
const base = input.value || (input.max && input.max < hoy() ? input.max : hoy());
const [a, m] = base.split('-').map(Number);
calVista = { a, m: m - 1 };
$('cal-borrar').classList.toggle('oculto', input.required);
$('cal-hoy').disabled = !fechaPermitida(hoy());
pintarCalendario();
$('calendario').showModal();
}
function pintarCalendario() {
const { a, m } = calVista;
const elegida = calCampo.value;
const hoyISO = hoy();
$('cal-anio').textContent = elegida ? elegida.slice(0, 4) : 'Sin fecha';
$('cal-elegida').textContent = elegida
? fechaLocal(elegida).toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short' })
: 'Elige un día';
const anioHoy = Number(hoyISO.slice(0, 4));
const anios = [];
for (let x = Math.min(anioHoy - 15, a); x <= Math.max(anioHoy + 3, a); x++) anios.push(x);
$('cal-mes-sel').replaceChildren(...MESES.map((nombre, i) => { const o = crear('option', '', nombre); o.value = i; return o; }));
$('cal-anio-sel').replaceChildren(...anios.map(x => { const o = crear('option', '', x); o.value = x; return o; }));
$('cal-mes-sel').value = m;
$('cal-anio-sel').value = a;
const huecos = (new Date(a, m, 1).getDay() + 6) % 7;
const diasMes = new Date(a, m + 1, 0).getDate();
const celdas = Array.from({ length: huecos }, () => crear('span'));
for (let d = 1; d <= diasMes; d++) {
const iso = aISO(a, m, d);
const boton = crear('button', 'cal-dia' + (iso === hoyISO ? ' hoy' : '') + (iso === elegida ? ' elegido' : ''), d);
boton.type = 'button';
boton.disabled = !fechaPermitida(iso);
boton.setAttribute('aria-label', fechaLarga(iso));
boton.setAttribute('aria-pressed', String(iso === elegida));
boton.addEventListener('click', () => ponerFecha(iso));
celdas.push(boton);
}
$('cal-dias').replaceChildren(...celdas);
$('cal-ant').disabled = Boolean(calCampo.min && aISO(a, m, 1) <= calCampo.min);
$('cal-sig').disabled = Boolean(calCampo.max && aISO(a, m, diasMes) >= calCampo.max);
}
function moverMes(n) {
const f = new Date(calVista.a, calVista.m + n, 1);
calVista = { a: f.getFullYear(), m: f.getMonth() };
pintarCalendario();
}
function ponerFecha(iso) {
calCampo.value = iso;
calCampo.dispatchEvent(new Event('input', { bubbles: true }));
calCampo.dispatchEvent(new Event('change', { bubbles: true }));
$('calendario').close();
}
$('cal-ant').addEventListener('click', () => moverMes(-1));
$('cal-sig').addEventListener('click', () => moverMes(1));
$('cal-mes-sel').addEventListener('change', (e) => { calVista.m = Number(e.target.value); pintarCalendario(); });
$('cal-anio-sel').addEventListener('change', (e) => { calVista.a = Number(e.target.value); pintarCalendario(); });
$('cal-hoy').addEventListener('click', () => ponerFecha(hoy()));
$('cal-borrar').addEventListener('click', () => ponerFecha(''));
$('cal-cancelar').addEventListener('click', () => $('calendario').close());
$('calendario').addEventListener('click', (e) => { if (e.target === $('calendario')) $('calendario').close(); });
function mostrar(vista) {
for (const v of ['login', 'moto', 'tanqueos', 'mantenimiento', 'documentos', 'gastos']) {
$('vista-' + v).classList.toggle('oculto', v !== vista);
}
document.querySelectorAll('#pestanas button').forEach(b =>
b.classList.toggle('activa', b.dataset.vista === vista));
if (vista === 'tanqueos') pintarAnalisis();
}
document.querySelectorAll('#pestanas button').forEach(b =>
b.addEventListener('click', () => mostrar(b.dataset.vista)));
const MAX_INTENTOS = 3;
const MS_BLOQUEO = 5 * 60_000;
const CLAVE_INTENTOS = 'intentos-login';
let intentosMemoria = null;
let relojBloqueo = null;
let entrando = false;
function leerIntentos() {
let dato = intentosMemoria;
try { dato = JSON.parse(localStorage.getItem(CLAVE_INTENTOS)) ?? dato; } catch {   }
const falta = (dato?.vence ?? 0) - Date.now();
return falta > 0 && falta <= MS_BLOQUEO ? dato : { fallos: 0, vence: 0 };
}
function guardarIntentos(dato) {
intentosMemoria = dato;
try {
if (dato) localStorage.setItem(CLAVE_INTENTOS, JSON.stringify(dato));
else localStorage.removeItem(CLAVE_INTENTOS);
} catch {   }
}
function revisarBloqueo() {
const { fallos, vence } = leerIntentos();
const bloqueado = fallos >= MAX_INTENTOS;
$('btn-entrar').disabled = bloqueado || entrando;
if (bloqueado) {
const seg = Math.ceil((vence - Date.now()) / 1000);
$('msg-login').className = 'mensaje error';
$('msg-login').textContent = `Demasiados intentos. Espera ${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, '0')} para volver a probar.`;
relojBloqueo ??= setInterval(revisarBloqueo, 1000);
} else if (relojBloqueo) {
clearInterval(relojBloqueo);
relojBloqueo = null;
$('msg-login').className = 'mensaje';
$('msg-login').textContent = 'Ya puedes intentar de nuevo.';
}
return bloqueado;
}
$('form-login').addEventListener('submit', async (e) => {
e.preventDefault();
if (entrando || revisarBloqueo()) return;
entrando = true;
marcarActividad();
$('btn-entrar').disabled = true;
$('msg-login').className = 'mensaje';
$('msg-login').textContent = 'Entrando…';
const { error } = await db.auth.signInWithPassword({
email: $('correo').value.trim(),
password: $('clave').value,
});
$('clave').value = '';
entrando = false;
$('btn-entrar').disabled = false;
if (!error) { guardarIntentos(null); return; }
$('msg-login').className = 'mensaje error';
if (error.code !== 'invalid_credentials') {
$('msg-login').textContent = error.status === 429
? 'Demasiados intentos seguidos. Espera unos minutos.' : errorAmable(error);
return;
}
const fallos = leerIntentos().fallos + 1;
guardarIntentos({ fallos, vence: Date.now() + MS_BLOQUEO });
if (revisarBloqueo()) return;
const quedan = MAX_INTENTOS - fallos;
$('msg-login').textContent = `Correo o contraseña incorrectos. Te ${quedan === 1 ? 'queda' : 'quedan'} ${plural(quedan, 'intento')}.`;
});
$('btn-salir').addEventListener('click', () => db.auth.signOut({ scope: 'global' }));
const MS_INACTIVIDAD = 15 * 60_000;
const MS_AVISO = 60_000;
const CLAVE_ACTIVIDAD = 'ultima-actividad';
let actividadMemoria = 0;
let haySesion = false;
let cerradaPorInactividad = false;
function marcarActividad() {
actividadMemoria = Date.now();
try { localStorage.setItem(CLAVE_ACTIVIDAD, String(actividadMemoria)); } catch {   }
}
function tiempoRestante() {
let ultima = actividadMemoria;
try { ultima = Number(localStorage.getItem(CLAVE_ACTIVIDAD)) || ultima; } catch {   }
if (!ultima || ultima > Date.now() + 5000) { marcarActividad(); return MS_INACTIVIDAD; }
return ultima + MS_INACTIVIDAD - Date.now();
}
async function cerrarPorInactividad() {
if (cerradaPorInactividad) return;
cerradaPorInactividad = true;
salirApp();
await db.auth.signOut({ scope: 'local' });
}
function revisarInactividad() {
if (!haySesion) return;
const falta = tiempoRestante();
const aviso = $('popup-inactividad');
if (falta <= 0) { cerrarPorInactividad(); return; }
if (falta <= MS_AVISO) {
$('inactividad-seg').textContent = plural(Math.ceil(falta / 1000), 'segundo');
if (!aviso.open) aviso.showModal();
} else if (aviso.open) {
aviso.close();
}
}
let ultimaMarca = 0;
function alUsarLaApp() {
if (!haySesion || $('popup-inactividad').open || Date.now() - ultimaMarca < 5000) return;
if (tiempoRestante() <= 0) { cerrarPorInactividad(); return; }
ultimaMarca = Date.now();
marcarActividad();
}
for (const evento of ['pointerdown', 'keydown', 'input', 'scroll']) {
document.addEventListener(evento, alUsarLaApp, { capture: true, passive: true });
}
function seguirConectado() {
if (tiempoRestante() > 0) marcarActividad();
$('popup-inactividad').close();
revisarInactividad();
}
$('inactividad-seguir').addEventListener('click', seguirConectado);
$('popup-inactividad').addEventListener('cancel', (e) => { e.preventDefault(); seguirConectado(); });
$('inactividad-salir').addEventListener('click', () => { salirApp(); db.auth.signOut({ scope: 'local' }); });
setInterval(revisarInactividad, 1000);
document.addEventListener('visibilitychange', () => {
if (document.visibilityState === 'visible') revisarInactividad();
});
db.auth.onAuthStateChange((_evento, sesion) => {
setTimeout(() => {
if (!sesion) salirApp();
else if (tiempoRestante() <= 0) cerrarPorInactividad();
else iniciarApp(sesion.user);
}, 0);
});
function salirApp() {
haySesion = false;
if ($('popup-inactividad').open) $('popup-inactividad').close();
moto = null;
tanqueos = [];
lecturas = [];
docs = { soat: [], tecnomecanica: [], impuesto: [] };
ahorro = {};
mants = [];
aceiteCfg = null;
otros = [];
bombaElegida = null;
if ($('popup-resultado').open) $('popup-resultado').close();
elegirVistaTq('historial');
$('simulador').open = false;
for (const id of ['sp-km', 'sp-rend', 'sp-objetivo']) $(id).value = '';
presuPiezas = {};
presuCfg = null;
presuError = false;
simKm = null;
for (const p of ['popup-pieza', 'popup-ajustes', 'popup-cotiza']) if ($(p).open) $(p).close();
for (const f of ['form-pieza', 'form-ajustes', 'form-cotiza']) $(f).reset();
elegirVistaMant('historial');
if ($('popup-otro').open) $('popup-otro').close();
$('form-otro').reset();
if ($('popup-mant').open) $('popup-mant').close();
$('form-mant').reset();
$('form-aceite').reset();
$('mant-buscar').value = '';
$('form-aceite').classList.add('oculto');
if ($('popup-doc').open) $('popup-doc').close();
for (const f of ['form-soat', 'form-tecnomecanica', 'form-impuesto']) $(f).reset();
if ($('popup-km').open) $('popup-km').close();
if ($('calendario').open) $('calendario').close();
for (const f of ['form-km', 'form-moto', 'form-login']) $(f).reset();
for (const id of ['lista', 'estaciones', 'digitos', 'moto-nombre', 'moto-cc', 'moto-placa', 'km-mes', 'km-hace', 'rend-pie',
'contador-tanqueos', 'p-gasto', 'p-rend', 'p-km', 'p-ult',
'msg-moto', 'msg-login', 'saludo', 'ahorro-tarjetas', 'ahorro-total',
'lista-soat', 'lista-tecnomecanica', 'lista-impuesto',
'lista-mant', 'duraciones', 'talleres', 'm-anio-pie', 'm-aceite-pie', 'm-lav-pie', 'msg-aceite',
'gt-rango', 'gt-total-pie', 'gt-mes-pie', 'gt-km-pie', 'gt-costo-km-pie',
'gt-categorias', 'gt-lista', 'gt-contador', 'gt-ahorro', 'gt-ahorro-total', 'mant-resultado',
'gm-mes', 'gm-pie', 'gm-grupos', 'gm-normal-pie', 'gm-tabla',
'og-lista', 'og-mensualidad', 'og-lugares', 'tq-resumen',
'pr-barra', 'pr-leyenda', 'pr-anio', 'pr-km', 'pr-falta', 'pr-falta-pie', 'pr-lista',
'popup-pieza-titulo', 'marcas', 'pieza-ultimo', 'pieza-dura', 'ajustes-km',
'ac-precio', 'ac-valor', 'ac-nota', 'ac-msg', 'cotiza-ultimo', 'cotiza-compara',
'an-ahora', 'an-comparar', 'an-falta', 'an-bomba', 'an-p-ult-pie', 'an-p-total-pie', 'an-p-nota', 'an-p-tabla',
'resultado-valor', 'resultado-lineas',
'sp-base', 'sp-origen', 'sp-mensaje', 'sp-pct', 'sp-meta', 'sp-restan', 'sp-gal', 'sp-detalle', 'sp-aviso']) {
$(id).replaceChildren();
}
for (const k of ['k-gasto', 'k-rend', 'k-km', 'k-ult', 'm-anio', 'm-aceite', 'm-lav',
'gt-total', 'gt-mes', 'gt-km', 'gt-costo-km', 'pr-total',
'gm-total', 'gm-normal', 'gm-ocasional',
'ac-meses', 'ac-cambios', 'ac-anual', 'cotiza-total',
'an-p-ult', 'an-p-total', 'an-p-desv']) $(k).textContent = '–';
for (const id in paginas) delete paginas[id];
mesGt = null;
elegirVistaGt('periodo');
elegirPeriodo('mes', false);
$('gt-desde').value = $('gt-hasta').value = '';
elegirPeriodoTq('todo', false);
$('tq-desde').value = $('tq-hasta').value = '';
$('g-rend').textContent = 'Sin datos aún';
$('tablero').classList.add('oculto');
$('btn-salir').classList.add('oculto');
$('pestanas').classList.add('oculto');
mostrar('login');
if (cerradaPorInactividad) {
$('msg-login').className = 'mensaje';
$('msg-login').textContent = 'Cerramos tu sesión por inactividad. Vuelve a entrar.';
}
revisarBloqueo();
}
async function iniciarApp(usuario) {
haySesion = true;
cerradaPorInactividad = false;
$('btn-salir').classList.remove('oculto');
const { data: perfil } = await db.from('perfiles').select('nombre').eq('id', usuario.id).maybeSingle();
$('saludo').textContent = perfil?.nombre ? 'Hola, ' + perfil.nombre : 'Hola';
const { data } = await db.from('motos').select('*').order('creado_en').limit(1);
moto = data?.[0] ?? null;
if (!moto) {
$('tablero').classList.add('oculto');
$('pestanas').classList.add('oculto');
$('titulo-moto').textContent = 'Registra tu moto para empezar';
$('campo-companero').classList.remove('oculto');
$('campo-tanque').classList.add('oculto');
$('form-aceite').classList.add('oculto');
mostrar('moto');
return;
}
llenarFormMoto();
$('pestanas').classList.remove('oculto');
mostrar('tanqueos');
$('form-aceite').classList.remove('oculto');
await Promise.all([cargarLecturas(), cargarDocumentos(), cargarMantenimientos(), cargarAceite(), cargarOtros(), cargarPresupuesto()]);
cargarTanqueos();
}
function llenarFormMoto() {
const f = $('form-moto');
$('titulo-moto').textContent = 'Tu moto';
$('campo-companero').classList.add('oculto');
$('campo-tanque').classList.remove('oculto');
for (const campo of ['marca', 'modelo', 'cilindraje', 'estado', 'placa', 'km_inicial', 'fecha_compra', 'tanque_litros']) {
f[campo].value = moto[campo] ?? '';
}
}
$('form-moto').addEventListener('submit', async (e) => {
e.preventDefault();
const f = e.target;
const msg = $('msg-moto');
const v = (campo) => f[campo].value.trim() || null;
const n = (campo) => f[campo].value === '' ? null : Number(f[campo].value);
let error;
if (!moto) {
({ error } = await db.rpc('crear_moto', {
p_marca: v('marca'), p_modelo: v('modelo'), p_cilindraje: n('cilindraje'),
p_estado: f.estado.value, p_placa: v('placa')?.toUpperCase() ?? null,
p_km_inicial: n('km_inicial'), p_fecha_compra: v('fecha_compra'),
p_correo_companero: v('correo_companero'),
}));
} else {
({ error } = await db.from('motos').update({
marca: v('marca'), modelo: v('modelo'), cilindraje: n('cilindraje'),
estado: f.estado.value, placa: v('placa')?.toUpperCase() ?? null,
km_inicial: n('km_inicial'), fecha_compra: v('fecha_compra'),
...('tanque_litros' in moto ? { tanque_litros: n('tanque_litros') } : {}),
}).eq('id', moto.id));
}
msg.className = 'mensaje' + (error ? ' error' : '');
msg.textContent = error ? 'No se guardó: ' + errorAmable(error) : 'Moto guardada ✔';
if (!error) {
const { data: { user } } = await db.auth.getUser();
iniciarApp(user);
}
});
async function cargarTanqueos() {
const { data, error } = await db
.from('tanqueos')
.select('*, perfiles(nombre)')
.eq('moto_id', moto.id)
.order('kilometraje', { ascending: true });
if (error) { $('lista').textContent = 'Error cargando: ' + errorAmable(error); return; }
tanqueos = data;
calcularRendimientos(tanqueos);
pintarKpis();
pintarLista();
pintarTablero();
pintarAnalisis();
llenarSimulador();
const est = [...new Set(tanqueos.map(t => t.estacion).filter(Boolean))];
$('estaciones').replaceChildren(...est.map(e => { const o = document.createElement('option'); o.value = e; return o; }));
}
function calcularRendimientos(lista) {
let kmUltimoLleno = null, galonesAcum = 0;
let apertura = null, parciales = [];
for (const t of lista) {
t.rendimiento = null;
galonesAcum += Number(t.galones);
if (t.tanque_lleno) {
if (kmUltimoLleno !== null) {
t.rendimiento = (t.kilometraje - kmUltimoLleno) / galonesAcum;
t.kmTramo = t.kilometraje - kmUltimoLleno;
t.galTramo = galonesAcum;
t.origen = origenDelTramo(apertura, parciales, t);
}
apertura = t;
parciales = [];
kmUltimoLleno = t.kilometraje;
galonesAcum = 0;
} else parciales.push(t);
}
}
function rendimientoPromedio() {
const tramos = tanqueos.filter(t => t.rendimiento);
const kmTotal = tramos.reduce((s, t) => s + t.kmTramo, 0);
const galTotal = tramos.reduce((s, t) => s + t.galTramo, 0);
return { tramos, kmTotal, galTotal, promedio: galTotal ? kmTotal / galTotal : null };
}
function faltaParaRendimiento() {
const llenos = tanqueos.filter(t => t.tanque_lleno).length;
return llenos === 0 ? 'Necesitas 2 tanqueadas con tanque lleno' : 'Falta 1 tanqueada llena más';
}
function pintarKpis() {
const gasto = tanqueos.reduce((s, t) => s + Number(t.precio_total) + Number(t.aditivo_valor), 0);
const { tramos, kmTotal, galTotal, promedio } = rendimientoPromedio();
const precioProm = tanqueos.length
? tanqueos.reduce((s, t) => s + Number(t.precio_total), 0) / tanqueos.reduce((s, t) => s + Number(t.galones), 0) : 0;
$('k-gasto').textContent = pesos(gasto);
$('k-rend').textContent = promedio ? promedio.toFixed(1) : '–';
$('k-km').textContent = kmTotal ? pesos(galTotal * precioProm / kmTotal) : '–';
$('k-ult').textContent = tramos.length ? tramos.at(-1).rendimiento.toFixed(1) + ' km/gal' : '–';
$('p-gasto').textContent = tanqueos.length ? plural(tanqueos.length, 'tanqueada') + ' en total' : 'Aún no hay tanqueadas';
$('p-rend').textContent = promedio ? 'Promedio de ' + plural(tramos.length, 'tramo') : faltaParaRendimiento();
$('p-km').textContent = kmTotal ? `Sobre ${km(kmTotal)} km medidos` : 'Se calcula al comparar 2 llenados';
$('p-ult').textContent = tramos.length ? `Tramo de ${km(tramos.at(-1).kmTramo)} km` : 'Disponible tras la próxima tanqueada llena';
pintarGastos();
}
function registrosKm() {
const lista = [
...tanqueos.map(t => ({ fecha: t.fecha, km: t.kilometraje })),
...lecturas.map(l => ({ fecha: l.fecha, km: l.kilometraje })),
];
if (moto.km_inicial != null) {
lista.push({ fecha: new Date(moto.creado_en).toLocaleDateString('en-CA'), km: moto.km_inicial });
}
return lista;
}
function ultimoRegistro() {
return registrosKm().sort((a, b) => a.km - b.km || a.fecha.localeCompare(b.fecha)).at(-1) ?? null;
}
const kmActual = () => ultimoRegistro()?.km ?? 0;
function mesesEntre(desde, hasta) {
const a = fechaLocal(desde), b = fechaLocal(hasta);
return (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth() + (b.getDate() - a.getDate()) / 30;
}
function kmPorMes() {
const lista = registrosKm().sort((a, b) => a.fecha.localeCompare(b.fecha) || a.km - b.km);
if (lista.length < 2) return null;
const primero = lista[0], ultimo = ultimoRegistro();
const meses = mesesEntre(primero.fecha, ultimo.fecha);
return meses >= 1 && ultimo.km > primero.km ? (ultimo.km - primero.km) / meses : null;
}
function pintarTablero() {
const texto = String(Math.round(kmActual())).padStart(6, '0');
const primero = texto.search(/[1-9]/);
const casillas = texto.split('').map((d, i) =>
crear('span', 'digito' + (primero === -1 || i < primero ? ' cero' : ''), d));
$('digitos').replaceChildren(...casillas);
$('digitos').setAttribute('aria-label', km(kmActual()) + ' kilómetros');
$('moto-nombre').textContent = [moto.marca?.toUpperCase(), moto.modelo].filter(Boolean).join(' ');
$('moto-cc').textContent = moto.cilindraje ? moto.cilindraje + ' cc' : '';
$('moto-placa').textContent = moto.placa ?? '';
$('moto-placa').classList.toggle('oculto', !moto.placa);
const kmMes = kmPorMes();
$('km-mes').textContent = kmMes ? `~${km(kmMes)} km/mes según tus registros` : '';
const ultima = [...tanqueos, ...lecturas].map(x => x.fecha).sort().at(-1);
const dias = ultima ? Math.round((fechaLocal(hoy()) - fechaLocal(ultima)) / 86400000) : null;
$('km-hace').textContent = dias === null ? 'Sin lecturas'
: dias <= 0 ? 'Actualizado hoy' : dias === 1 ? 'Actualizado ayer' : `Actualizado hace ${dias} días`;
pintarVencimiento('ind-soat', venceSoat(), docs.soat[0]?.aseguradora);
pintarVencimiento('ind-rtm', venceRtm(), docs.tecnomecanica.find(r => r.resultado === 'Aprobada')?.cda);
const { tramos, promedio } = rendimientoPromedio();
$('g-rend').textContent = promedio ? promedio.toFixed(1) + ' km/gal' : 'Sin datos aún';
const consumo = consumoReciente(), auto = autonomia();
$('rend-etiqueta').textContent = consumo?.alerta ? 'Gasta más' : promedio ? 'Calculado' : 'Pendiente';
$('rend-etiqueta').classList.toggle('ok', !!promedio && !consumo?.alerta);
$('rend-etiqueta').classList.toggle('warn', !!consumo?.alerta);
$('ind-rend').classList.toggle('ok', !!promedio);
$('rend-pie').textContent = promedio
? 'Promedio de ' + plural(tramos.length, 'tramo') + '. '
+ (!auto ? '' : auto.poca ? 'Tanquea pronto.' : `Tanquea antes de los ${km(auto.tanquearEn)} km.`)
: faltaParaRendimiento() + ' para calcular tus km/galón.';
$('btn-ir-tanqueo').classList.toggle('oculto', !!promedio);
pintarMantenimientos();
$('tablero').classList.remove('oculto');
}
$('btn-ir-tanqueo').addEventListener('click', () => {
$('btn-km').click();
$('km-tanquee').checked = true;
alternarTanqueo();
});
let periodoTq = 'todo';
function resumenTanqueos(visibles) {
const gasto = visibles.reduce((s, t) => s + Number(t.precio_total) + Number(t.aditivo_valor), 0);
const galones = visibles.reduce((s, t) => s + Number(t.galones), 0);
const tramos = visibles.filter(t => t.rendimiento);
const kmTramos = tramos.reduce((s, t) => s + t.kmTramo, 0), galTramos = tramos.reduce((s, t) => s + t.galTramo, 0);
const partes = [crear('b', '', plural(visibles.length, 'tanqueada')), ' · ', crear('b', '', pesos(gasto)),
' · ', crear('b', '', galones.toFixed(2).replace('.', ',') + ' gal')];
if (galTramos) partes.push(' · rendimiento ', crear('b', '', (kmTramos / galTramos).toFixed(1).replace('.', ',') + ' km/gal'));
return partes;
}
function kmDelHistorial(desde, hasta) {
const l = lecturasDelPeriodo(desde, hasta), kms = l && l.fin.km - l.inicio.km;
if (!kms) return [crear('span', 'resumen-km', 'Km recorridos: faltan lecturas del odómetro en este periodo.')];
const linea = crear('span', 'resumen-km', 'Recorriste ');
linea.append(crear('b', '', km(kms) + ' km'),
`: de ${km(l.inicio.km)} (${fechaLarga(l.inicio.fecha)}) a ${km(l.fin.km)} (${fechaLarga(l.fin.fecha)}).`);
return [linea];
}
function pintarLista() {
const lista = $('lista');
if (!tanqueos.length) {
$('contador-tanqueos').textContent = plural(0, 'registro');
$('tq-resumen').replaceChildren();
lista.replaceChildren(crear('p', 'vacio', 'Aún no hay tanqueadas. Regístralas con «Actualizar kilometraje» marcando «Tanqueé hoy».'));
return;
}
const { desde, hasta } = rangoPeriodo(periodoTq, $('tq-desde'), $('tq-hasta'));
if (desde && desde > hasta) {
$('tq-resumen').textContent = 'La fecha «desde» debe ser anterior a «hasta».';
return;
}
const visibles = tanqueos.filter(t => (!desde || t.fecha >= desde) && t.fecha <= hasta);
$('contador-tanqueos').textContent = periodoTq === 'todo'
? plural(tanqueos.length, 'registro') : `${visibles.length} de ${tanqueos.length}`;
$('tq-resumen').replaceChildren(...(visibles.length
? [...(desde ? [`Del ${fechaLarga(desde)} al ${fechaLarga(hasta)}: `] : []), ...resumenTanqueos(visibles)] : []),
...kmDelHistorial(desde, hasta));
if (!visibles.length) {
lista.replaceChildren(crear('p', 'vacio', 'No hay tanqueadas en este periodo.'));
return;
}
const tarjetas = [...visibles].reverse().map(t => {
const titulo = crear('div', 'tanqueo-titulo', fechaLarga(t.fecha));
titulo.append(crear('span', 'etiqueta' + (t.tanque_lleno ? ' ok' : ''), t.tanque_lleno ? 'Tanque lleno' : 'Parcial'));
const detalle = crear('div', 'meta',
[km(t.kilometraje) + ' km', t.tipo_gasolina, t.estacion].filter(Boolean).join(' · '));
const quien = crear('div', 'meta', 'Registró: ' + (t.perfiles?.nombre ?? '?')
+ (t.aditivo ? ` · aditivo ${t.aditivo_marca ?? ''} ${pesos(t.aditivo_valor)}` : ''));
const info = crear('div');
info.append(titulo, detalle, quien);
const valores = crear('div', 'tanqueo-valores');
valores.append(crear('b', '', pesos(t.precio_total)),
crear('small', '', Number(t.galones).toFixed(2).replace('.', ',') + ' gal'));
if (t.rendimiento) valores.append(crear('small', 'rend', t.rendimiento.toFixed(1) + ' km/gal'));
const btn = crear('button', 'btn-borrar', 'Borrar');
btn.type = 'button';
btn.addEventListener('click', () => borrarTanqueo(t));
valores.append(btn);
const fila = crear('div', 'tanqueo');
fila.append(info, valores);
return fila;
});
paginar('lista', tarjetas);
}
async function borrarTanqueo(t) {
if (!confirm(`¿Borrar la tanqueada del ${fechaLarga(t.fecha)} a los ${km(t.kilometraje)} km?`)) return;
const { error } = await db.from('tanqueos').delete().eq('id', t.id);
if (error) alert('No se borró: ' + errorAmable(error));
cargarTanqueos();
}
async function cargarLecturas() {
const { data, error } = await db
.from('lecturas_km')
.select('fecha, kilometraje')
.eq('moto_id', moto.id)
.order('kilometraje', { ascending: true });
if (error) errorAmable(error);
lecturas = data ?? [];
}
const popup = $('popup-km');
const fk = $('form-km');
const campoKm = $('km-nuevo');
const campoFecha = $('km-fecha');
const fechaPopup = () => $('km-tanquee').checked ? hoy() : (campoFecha.value || hoy());
function limitesKm(fecha) {
const lista = registrosKm();
const antes = lista.filter(r => r.fecha <= fecha).map(r => r.km);
const despues = lista.filter(r => r.fecha > fecha).sort((a, b) => a.km - b.km)[0] ?? null;
return { minimo: antes.length ? Math.max(...antes) : 0, siguiente: despues };
}
function pintarDelta() {
const delta = Number(campoKm.value) - limitesKm(fechaPopup()).minimo;
const el = $('km-delta');
el.className = delta > 0 ? 'sube' : delta < 0 ? 'baja' : '';
const cuando = fechaPopup() === hoy() ? ' hoy' : '';
el.textContent = !campoKm.value || delta === 0 ? ''
: delta > 0 ? `+${km(delta)} km${cuando}` : `${km(-delta)} km menos que el anterior`;
}
function galonesPopup() {
const total = Number(fk.precio_total.value), precio = Number(fk.precio_galon.value);
$('km-galones').textContent = total > 0 && precio > 0 ? (total / precio).toFixed(3) : '—';
}
function sugerirPrecioPopup() {
const ultimo = [...tanqueos].reverse().find(t => t.tipo_gasolina === fk.tipo_gasolina.value);
fk.precio_galon.value = ultimo ? ultimo.precio_galon : '';
galonesPopup();
}
function alternarTanqueo() {
const si = $('km-tanquee').checked;
$('km-campos-tanqueo').classList.toggle('oculto', !si);
$('km-campo-fecha').classList.toggle('oculto', si);
$('km-guardar').textContent = si ? 'Guardar tanqueada' : 'Guardar kilometraje';
pintarDelta();
}
$('btn-km').addEventListener('click', () => {
fk.reset();
$('msg-km').textContent = '';
$('km-campos-aditivo').classList.add('oculto');
$('km-campos-lavada').classList.add('oculto');
$('km-campo-propina').classList.add('oculto');
const ultLav = mants.filter(m => m.tipo === 'Lavado').sort((a, b) => b.fecha.localeCompare(a.fecha))[0];
fk.lavada_valor.value = ultLav ? Number(ultLav.costo) - Number(ultLav.propina) : '';
fk.lavada_lugar.value = ultLav?.taller ?? '';
fk.lavada_propina.value = Number(ultLav?.propina) || '';
const ult = ultimoRegistro();
if (ult) {
$('km-ultimo').replaceChildren('Último registro: ', crear('b', '', km(ult.km) + ' km'),
` (${fechaLarga(ult.fecha)}). Al guardar, recalculamos tu km al mes.`);
} else {
$('km-ultimo').textContent = 'Aún no hay registros de kilometraje.';
}
campoKm.value = ult ? ult.km : '';
campoFecha.value = hoy();
campoFecha.max = hoy();
alternarTanqueo();
sugerirPrecioPopup();
popup.showModal();
campoKm.select();
});
popup.querySelectorAll('[data-cerrar]').forEach(b => b.addEventListener('click', () => popup.close()));
$('km-menos').addEventListener('click', () => { campoKm.value = Math.max(1, Number(campoKm.value || 0) - 1); pintarDelta(); });
$('km-mas').addEventListener('click', () => { campoKm.value = Number(campoKm.value || 0) + 1; pintarDelta(); });
campoKm.addEventListener('input', pintarDelta);
campoFecha.addEventListener('change', pintarDelta);
$('km-tanquee').addEventListener('change', alternarTanqueo);
fk.aditivo.addEventListener('change', () =>
$('km-campos-aditivo').classList.toggle('oculto', !fk.aditivo.checked));
$('km-lave').addEventListener('change', () =>
$('km-campos-lavada').classList.toggle('oculto', !$('km-lave').checked));
fk.lavada_propina_si.addEventListener('change', () =>
$('km-campo-propina').classList.toggle('oculto', !fk.lavada_propina_si.checked));
fk.precio_total.addEventListener('input', galonesPopup);
fk.precio_galon.addEventListener('input', galonesPopup);
fk.tipo_gasolina.addEventListener('change', sugerirPrecioPopup);
fk.addEventListener('submit', async (e) => {
e.preventDefault();
const msg = $('msg-km');
const valor = Number(campoKm.value);
const tanquee = $('km-tanquee').checked;
const fecha = fechaPopup();
const { minimo, siguiente } = limitesKm(fecha);
if (!Number.isInteger(valor) || valor < 1) { msg.textContent = 'Escribe el kilometraje del tablero.'; return; }
if (fecha > hoy()) { msg.textContent = 'La fecha no puede ser futura.'; return; }
if (valor < minimo) { msg.textContent = `Es menor que lo registrado hasta esa fecha (${km(minimo)} km). Revisa el número.`; return; }
if (siguiente && valor > siguiente.km) {
msg.textContent = `Es mayor que un registro posterior (${km(siguiente.km)} km el ${fechaLarga(siguiente.fecha)}).`; return;
}
const lave = $('km-lave').checked;
if (!tanquee && !lave && valor === minimo) { msg.textContent = 'Ese kilometraje ya está registrado.'; return; }
if (tanquee && !(Number(fk.precio_galon.value) >= 1000 && Number(fk.precio_total.value) > 0)) {
msg.textContent = 'Escribe el precio del galón y el total tanqueado.'; return;
}
const galones = Number(fk.precio_total.value) / Number(fk.precio_galon.value);
const caben = moto.tanque_litros ? Number(moto.tanque_litros) / LITROS_GALON : null;
if (tanquee && caben && galones > caben * 1.15) {
msg.textContent = `Eso da ${num(galones)} galones y al tanque le caben ${num(caben)}. Revisa los valores.`; return;
}
if (tanquee && fk.aditivo.checked && !(Number(fk.aditivo_valor.value || 0) >= 0)) {
msg.textContent = 'El valor del aditivo no puede ser negativo.'; return;
}
const valorLavada = Number(fk.lavada_valor.value);
const propina = lave && fk.lavada_propina_si.checked ? Number(fk.lavada_propina.value) : 0;
if (lave && !(valorLavada > 0)) { msg.textContent = 'Escribe el valor de la lavada.'; return; }
if (lave && fk.lavada_propina_si.checked && !(propina > 0)) { msg.textContent = 'Escribe el valor de la propina.'; return; }
$('km-guardar').disabled = true;
msg.textContent = '';
const soloLavada = !tanquee && lave && valor === minimo;
let error = null;
if (!soloLavada) ({ error } = tanquee
? await db.from('tanqueos').insert({
moto_id: moto.id,
fecha,
kilometraje: valor,
tipo_gasolina: fk.tipo_gasolina.value,
estacion: fk.estacion.value.trim() || null,
precio_galon: Number(fk.precio_galon.value),
precio_total: Number(fk.precio_total.value),
tanque_lleno: fk.tanque_lleno.checked,
...(fk.recorrido.value ? { recorrido: fk.recorrido.value } : {}),
aditivo: fk.aditivo.checked,
aditivo_marca: fk.aditivo.checked ? (fk.aditivo_marca.value.trim() || null) : null,
aditivo_valor: fk.aditivo.checked ? Number(fk.aditivo_valor.value || 0) : 0,
})
: await db.from('lecturas_km').insert({ moto_id: moto.id, fecha, kilometraje: valor }));
if (error) { $('km-guardar').disabled = false; msg.textContent = 'No se guardó: ' + errorAmable(error); return; }
if (lave) {
({ error } = await db.from('mantenimientos').insert({
moto_id: moto.id, tipo: 'Lavado', fecha, kilometraje: valor, cantidad: 1,
costo: valorLavada + propina, propina, taller: fk.lavada_lugar.value.trim() || null,
}));
await cargarMantenimientos();
}
$('km-guardar').disabled = false;
if (error) {
msg.textContent = (soloLavada ? 'No se guardó la lavada: ' : 'El kilometraje se guardó, pero la lavada no: ') + errorAmable(error);
await cargarLecturas();
cargarTanqueos();
return;
}
popup.close();
await cargarLecturas();
await cargarTanqueos();
const nueva = tanqueos.at(-1);
if (tanquee && nueva?.kilometraje === valor && nueva.fecha === fecha) mostrarResultado(nueva);
});
const LITROS_GALON = 3.785411784;
const MIN_TRAMOS = 3;
const CAIDA_ALERTA = 0.15;
const RESERVA = 0.2;
const AFECTAN_CONSUMO = ['Aceite', 'Filtro de aire', 'Bujía', 'Llantas', 'Kit de arrastre', 'Mantenimiento general'];
const num = (n, d = 1) => n.toLocaleString('es-CO', { minimumFractionDigits: d, maximumFractionDigits: d });
const signo = (n) => n > 0 ? '+' : n < 0 ? '−' : '';
const porciento = (x) => signo(Math.round(x * 1000)) + num(Math.abs(x) * 100) + '\u00a0%';
const pesosCambio = (n) => signo(Math.round(n)) + pesos(Math.abs(n));
const mesCorto = (m) => fechaLocal(m + '-01').toLocaleDateString('es-CO', { month: 'short', year: 'numeric' });
const claveBomba = (t) => (t.estacion ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
const nombreBomba = (clave) => tanqueos.findLast(t => claveBomba(t) === clave)?.estacion.trim() ?? clave;
const tramosCompletos = () => tanqueos.filter(t => t.rendimiento);
const rendDe = (tramos) => tramos.reduce((s, t) => s + t.kmTramo, 0) / tramos.reduce((s, t) => s + t.galTramo, 0);
function origenDelTramo(apertura, parciales, cierre) {
const cargas = [apertura, ...parciales];
const unico = (f) => new Set(cargas.map(f)).size === 1 ? f(apertura) : null;
return {
tipo: unico(t => t.tipo_gasolina), bomba: unico(claveBomba),
aditivo: cargas.some(t => t.aditivo), recorrido: cierre.recorrido ?? null,
costo: parciales.reduce((s, t) => s + Number(t.precio_total), 0) + Number(cierre.galones) * Number(apertura.precio_galon),
costoAditivo: cargas.reduce((s, t) => s + Number(t.aditivo_valor), 0),
};
}
function agruparTramos(clave, conAditivo = false) {
const grupos = new Map();
for (const t of tramosCompletos()) {
const k = clave(t.origen);
if (!k) continue;
const g = grupos.get(k) ?? { nombre: k, n: 0, km: 0, gal: 0, costo: 0 };
g.n++; g.km += t.kmTramo; g.gal += t.galTramo;
g.costo += t.origen.costo + (conAditivo ? t.origen.costoAditivo : 0);
grupos.set(k, g);
}
return [...grupos.values()].map(g => ({ ...g, rend: g.km / g.gal, costoKm: g.costo / g.km }))
.sort((a, b) => a.costoKm - b.costoKm);
}
function autonomia() {
const { promedio } = rendimientoPromedio();
const i = tanqueos.findLastIndex(t => t.tanque_lleno);
if (!promedio || i < 0 || !moto?.tanque_litros) return null;
const tope = Number(moto.tanque_litros) / LITROS_GALON;
let gal = tope, desde = tanqueos[i].kilometraje;
for (const t of tanqueos.slice(i + 1)) {
gal = Math.min(tope, Math.max(0, gal - (t.kilometraje - desde) / promedio) + Number(t.galones));
desde = t.kilometraje;
}
gal = Math.max(0, gal - (kmActual() - desde) / promedio);
return { quedan: gal * promedio, tanquearEn: kmActual() + (gal - tope * RESERVA) * promedio,
poca: gal <= tope * RESERVA, aproximado: i < tanqueos.length - 1 };
}
function consumoReciente() {
const tramos = tramosCompletos(), ult = tramos.at(-1);
const cambio = (t, antes) => {
const iguales = antes.filter(x => t.origen.recorrido && x.origen.recorrido === t.origen.recorrido);
const base = iguales.length >= MIN_TRAMOS ? iguales : antes;
return base.length >= MIN_TRAMOS ? t.rendimiento / rendDe(base) - 1 : null;
};
if (!ult) return null;
const dif = cambio(ult, tramos.slice(0, -1));
if (dif === null) return null;
const previo = cambio(tramos.at(-2), tramos.slice(0, -2));
const alerta = dif <= -CAIDA_ALERTA;
return { dif, alerta, seguidos: alerta && previo !== null && previo <= -CAIDA_ALERTA };
}
const textoAlerta = (c) => `El último tanque rindió ${num(-c.dif * 100, 0)}\u00a0% menos de lo normal. `
+ (c.seguidos ? 'Ya van dos seguidos: revisa' : 'Si se repite, revisa') + ' la presión de las llantas, el filtro de aire y la cadena.';
function preciosPorMes(lista) {
const meses = new Map();
for (const t of lista) {
const m = t.fecha.slice(0, 7);
meses.set(m, [...(meses.get(m) ?? []), Number(t.precio_galon)]);
}
const filas = [...meses].sort(([a], [b]) => a.localeCompare(b))
.map(([mes, p]) => ({ mes, precio: p.reduce((s, x) => s + x, 0) / p.length }));
return filas.map((f, i) => i ? { ...f, cambio: f.precio - filas[i - 1].precio, cambioPct: f.precio / filas[i - 1].precio - 1 } : f);
}
let bombaElegida = null;
const partirClave = (v) => { const i = v.lastIndexOf('|'); return { bomba: v.slice(0, i), tipo: v.slice(i + 1) }; };
const tanqueosDe = (v) => {
const { bomba, tipo } = partirClave(v);
return tanqueos.filter(t => t.tipo_gasolina === tipo && (bomba === '*' || claveBomba(t) === bomba));
};
function fraseDePrecio(filas) {
const ult = filas.at(-1), primero = filas[0];
if (filas.length < 2) return `En ${mesCorto(ult.mes)} el galón está a ${pesos(ult.precio)}. Con una tanqueada de otro mes te digo cuánto cambió.`;
const DANE = ' Compáralo con la inflación anual que publica el DANE.';
const haceUnAnio = filas.find(f => f.mes === masMeses(ult.mes + '-01', -12).slice(0, 7));
if (haceUnAnio) return `En un año pasó de ${pesos(haceUnAnio.precio)} a ${pesos(ult.precio)}: ${porciento(ult.precio / haceUnAnio.precio - 1)}.${DANE}`;
const meses = mesesEntre(primero.mes + '-01', ult.mes + '-01');
if (meses >= 6) return `A este ritmo cambiaría ${porciento((ult.precio / primero.precio) ** (12 / meses) - 1)} en un año.${DANE}`;
const dif = Math.round(ult.cambio);
return `${dif > 0 ? `Subió ${pesos(dif)}` : dif < 0 ? `Bajó ${pesos(-dif)}` : 'Sigue igual'} frente a ${mesCorto(filas.at(-2).mes)}. Desde 6 meses de datos lo comparo con la inflación.`;
}
function pintarPrecios() {
$('an-precio').classList.toggle('oculto', !tanqueos.length);
if (!tanqueos.length) return;
const recientes = [...tanqueos].reverse();
const opciones = [...new Set([...recientes.filter(claveBomba).map(t => claveBomba(t) + '|' + t.tipo_gasolina),
...recientes.map(t => '*|' + t.tipo_gasolina)])];
if (!opciones.includes(bombaElegida)) bombaElegida = opciones[0];
$('an-bomba').replaceChildren(...opciones.map(v => {
const { bomba, tipo } = partirClave(v);
const o = crear('option', '', (bomba === '*' ? 'Todas las bombas' : nombreBomba(bomba)) + ' · ' + tipo);
o.value = v;
return o;
}));
$('an-bomba').value = bombaElegida;
const filas = preciosPorMes(tanqueosDe(bombaElegida)), ult = filas.at(-1), primero = filas[0];
const varios = filas.length > 1;
$('an-p-ult').textContent = varios ? porciento(ult.cambioPct) : '–';
$('an-p-ult-pie').textContent = varios ? `frente a ${mesCorto(filas.at(-2).mes)}` : 'frente al mes anterior';
$('an-p-total').textContent = varios ? porciento(ult.precio / primero.precio - 1) : '–';
$('an-p-total-pie').textContent = varios ? `desde ${mesCorto(primero.mes)}` : 'desde el primer mes';
const media = filas.reduce((s, f) => s + f.precio, 0) / filas.length;
const varianza = filas.reduce((s, f) => s + (f.precio - media) ** 2, 0) / filas.length;
$('an-p-desv').textContent = filas.length >= 3 ? '±' + pesos(Math.sqrt(varianza)) : '–';
$('an-p-nota').textContent = fraseDePrecio(filas);
$('an-p-tabla').replaceChildren(tablaAnalisis(['Mes', 'Galón', 'Cambio'], filas.slice(-13).reverse().map(f => {
const dif = Math.round(f.cambio ?? 0);
const cambio = crear('span', dif > 0 ? 'sube' : dif < 0 ? 'baja' : '', f.cambio == null ? '–' : dif ? pesosCambio(dif) : 'Igual');
if (dif) cambio.append(crear('small', '', porciento(f.cambioPct)));
return [mesCorto(f.mes), pesos(f.precio), cambio];
})));
}
$('an-bomba').addEventListener('change', (e) => { bombaElegida = e.target.value; pintarPrecios(); });
function tablaAnalisis(titulos, filas) {
const t = crear('table', 'an-tabla'), cabeza = crear('thead'), cuerpo = crear('tbody');
const fila = (celdas, etiqueta) => {
const tr = crear('tr');
tr.append(...celdas.map(c => { const el = crear(etiqueta); el.append(c); return el; }));
return tr;
};
cabeza.append(fila(titulos, 'th'));
cuerpo.append(...filas.map(f => fila(f, 'td')));
t.append(cabeza, cuerpo);
return t;
}
function tarjetaAnalisis(titulo, ...contenido) {
const d = crear('div', 'tarjeta');
d.append(crear('h2', '', titulo), ...contenido);
return d;
}
const notaAnalisis = (texto, alerta) => crear('p', 'ac-nota' + (alerta ? ' alerta' : ''), texto);
const tablaGrupos = (grupos) => tablaAnalisis(['', 'Km/gal', 'Costo por km'], grupos.map(g => {
const nombre = crear('span', '', g.nombre);
nombre.append(crear('small', '', [g.detalle, plural(g.n, 'tanque')].filter(Boolean).join(' · ')));
return [nombre, num(g.rend), pesos(g.costoKm)];
}));
const nombreGrupo = (g) => g.nombre + (g.tipo ? ` (${g.tipo.toLowerCase()})` : '');
function pocosTanques(grupos) {
const listos = grupos.filter(g => g.n >= MIN_TRAMOS).length;
const faltan = grupos.filter(g => g.n < MIN_TRAMOS).sort((a, b) => b.n - a.n).slice(0, 2 - listos);
return listos >= 2 ? null
: `Todavía es pronto para concluir. Tanques que faltan: ${faltan.map(g => `${nombreGrupo(g)}, ${MIN_TRAMOS - g.n}`).join('; ')}.`;
}
function veredicto(grupos) {
const pocos = pocosTanques(grupos);
if (pocos) return pocos;
const [a, b] = grupos.filter(g => g.n >= MIN_TRAMOS), dif = b.costoKm / a.costoKm - 1;
return dif < 0.03 ? `${nombreGrupo(a)} y ${nombreGrupo(b)} te salen casi igual por km.`
: `${nombreGrupo(a)} te sale mejor: ${pesos(b.costoKm - a.costoKm)} menos por km que ${nombreGrupo(b)}.`;
}
function tarjetaAutonomia() {
const a = autonomia(), c = consumoReciente();
if (!rendimientoPromedio().promedio) return `Cuántos km te quedan: ${faltaParaRendimiento().toLowerCase()}.`;
const partes = a ? [
crear('b', 'presu-valor', `~${km(a.quedan)} km`),
crear('p', 'sub', (a.poca ? 'Según tu último kilometraje, ya vas en el último 20\u00a0% del tanque. Tanquea pronto.'
: `Tanquea antes de que el odómetro marque ${km(a.tanquearEn)} km: ahí te queda el 20\u00a0% del tanque.`)
+ (a.aproximado ? ' Es más aproximado porque tu última tanqueada no fue a tanque lleno.' : '')),
crear('p', 'sub', 'Es un cálculo con tu rendimiento promedio. Manda el indicador de la moto.'),
] : [crear('p', 'sub', 'Escribe la capacidad del tanque en la pestaña Moto para saber cuántos km te quedan.')];
partes.push(!c ? notaAnalisis('Con 4 tanques medidos te aviso si la moto empieza a gastar de más.')
: notaAnalisis(c.alerta ? textoAlerta(c) : `Consumo normal: el último tanque rindió ${porciento(c.dif)} frente a lo habitual.`, c.alerta));
return tarjetaAnalisis('Te quedan', ...partes);
}
function tarjetaProximoMes() {
const { promedio } = rendimientoPromedio(), kmMes = kmMesPresupuesto(), ult = tanqueos.at(-1);
if (!promedio) return `Gasolina del próximo mes: ${faltaParaRendimiento().toLowerCase()}.`;
if (!kmMes.valor) return 'Gasolina del próximo mes: falta un mes de registros, o escribe tus km al mes en Presupuesto → Ajustes.';
const galones = kmMes.valor / promedio, gasolina = galones * Number(ult.precio_galon);
const presu = presuError ? null : calcularPresupuesto();
const partes = [crear('b', 'presu-valor', pesos(gasolina)),
crear('p', 'sub', `${num(galones)} galones de ${ult.tipo_gasolina.toLowerCase()} a ${pesos(ult.precio_galon)}, para ${km(kmMes.valor)} km (${kmMes.fuente}).`)];
if (presu?.listas.length) partes.push(notaAnalisis(`Sumando el mantenimiento (${pesos(presu.total)}), aparta ${pesos(gasolina + presu.total)} al mes.`));
return tarjetaAnalisis('Gasolina del próximo mes', ...partes);
}
function tarjetaTipos() {
const ultimoDe = (tipo) => tanqueos.findLast(t => t.tipo_gasolina === tipo);
const c = ultimoDe('Corriente'), e = ultimoDe('Extra');
if (!c || !e) return `Corriente o extra: aún no has registrado ${!c ? 'corriente' : 'extra'}.`;
const grupos = agruparTramos(o => o.tipo), corriente = grupos.find(g => g.nombre === 'Corriente');
const mas = Number(e.precio_galon) / Number(c.precio_galon) - 1;
const empate = mas <= 0 ? 'La extra no te está costando más que la corriente.'
: `La extra cuesta ${num(mas * 100)}\u00a0% más. Para empatar tendría que rendir ${corriente ? num(corriente.rend * (1 + mas)) + ' km/gal' : 'ese mismo porcentaje de más'}.`;
return tarjetaAnalisis('Corriente o extra', ...(grupos.length ? [tablaGrupos(grupos)] : []),
notaAnalisis(grupos.length > 1 ? veredicto(grupos) : 'Falta medir un tanque completo de cada una.'), crear('p', 'sub', empate));
}
function tarjetaBombas() {
const grupos = agruparTramos(o => o.bomba && o.tipo ? o.bomba + '|' + o.tipo : null).map(g => {
const { bomba, tipo } = partirClave(g.nombre);
return { ...g, nombre: nombreBomba(bomba), tipo, detalle: `${tipo}, último a ${pesos(tanqueosDe(g.nombre).at(-1).precio_galon)}` };
});
if (grupos.length < 2) return 'Qué bomba te conviene: necesito un tanque completo de dos bombas distintas, con su nombre.';
return tarjetaAnalisis('Qué bomba te conviene', tablaGrupos(grupos), notaAnalisis(veredicto(grupos)));
}
function tarjetaCambioGasto() {
const mesActual = hoy().slice(0, 7) + '-01';
const m1 = masMeses(mesActual, -1).slice(0, 7), m0 = masMeses(mesActual, -2).slice(0, 7);
const suma = (m) => tanqueos.filter(t => t.fecha.startsWith(m))
.reduce((s, t) => ({ gasto: s.gasto + Number(t.precio_total), gal: s.gal + Number(t.galones) }), { gasto: 0, gal: 0 });
const a = suma(m0), b = suma(m1);
const primera = tanqueos.map(t => t.fecha).sort()[0] ?? '';
if (!a.gal || !b.gal || primera > m0 + '-07') return 'Por qué cambió tu gasto: necesito dos meses seguidos completos.';
const pa = a.gasto / a.gal, pb = b.gasto / b.gal, dif = b.gasto - a.gasto;
return tarjetaAnalisis('Por qué cambió tu gasto',
tablaAnalisis(['', mesCorto(m0), mesCorto(m1)], [
['Gasto', pesos(a.gasto), pesos(b.gasto)], ['Galones', num(a.gal), num(b.gal)], ['Precio del galón', pesos(pa), pesos(pb)]]),
notaAnalisis(Math.abs(dif) < 1 ? 'Gastaste lo mismo los dos meses.'
: `Gastaste ${pesos(Math.abs(dif))} ${dif > 0 ? 'más' : 'menos'}: ${pesosCambio((pb - pa) * b.gal)} por el precio y ${pesosCambio((b.gal - a.gal) * pa)} por la cantidad de galones.`));
}
function tarjetaRecorrido() {
const grupos = agruparTramos(o => o.recorrido).sort((a, b) => b.rend - a.rend);
if (grupos.length < 2) return 'Ciudad o carretera: marca el recorrido cada vez que tanquees.';
const listos = grupos.filter(g => g.n >= MIN_TRAMOS), mejor = listos[0], peor = listos.at(-1);
return tarjetaAnalisis('Ciudad o carretera', tablaGrupos(grupos), notaAnalisis(pocosTanques(grupos)
?? `En ${mejor.nombre.toLowerCase()} rindes ${num((mejor.rend / peor.rend - 1) * 100, 0)}\u00a0% más que en ${peor.nombre.toLowerCase()}.`));
}
function tarjetaAditivo() {
const grupos = agruparTramos(o => o.aditivo ? 'Con aditivo' : 'Sin aditivo', true);
if (grupos.length < 2) return 'Si sirve el aditivo: necesito tanques completos con y sin aditivo.';
return tarjetaAnalisis('¿Sirve el aditivo?', tablaGrupos(grupos), notaAnalisis(veredicto(grupos)),
crear('p', 'sub', 'El costo por km incluye lo que pagaste por el aditivo.'));
}
function tarjetaTaller() {
const tramos = tramosCompletos(), visitas = new Map();
for (const m of mants.filter(x => AFECTAN_CONSUMO.includes(x.tipo))) {
const v = visitas.get(m.kilometraje) ?? { km: m.kilometraje, fecha: m.fecha, tipos: new Set() };
v.tipos.add(m.tipo);
visitas.set(m.kilometraje, v);
}
const filas = [...visitas.values()].sort((a, b) => b.km - a.km).map(v => ({ ...v,
antes: tramos.filter(t => t.kilometraje <= v.km).slice(-3),
despues: tramos.filter(t => t.kilometraje - t.kmTramo >= v.km).slice(0, 3),
})).filter(v => v.antes.length >= 2 && v.despues.length >= 2).slice(0, 3);
if (!filas.length) return 'Antes y después del taller: necesito 2 tanques completos a cada lado de un mantenimiento.';
return tarjetaAnalisis('Antes y después del taller', tablaAnalisis(['', 'Antes', 'Después'], filas.map(v => {
const a = rendDe(v.antes), d = rendDe(v.despues), nombre = crear('span', '', fechaLarga(v.fecha)), fin = crear('span', '', num(d));
nombre.append(crear('small', '', [...v.tipos].join(', ')));
fin.append(crear('small', '', porciento(d / a - 1)));
return [nombre, num(a), fin];
})), crear('p', 'sub', 'En km/gal. Si cambiaste varias piezas el mismo día, no se sabe cuál influyó.'));
}
function pintarAnalisis() {
if (!moto) return;
const simulado = simKm;
simKm = null;
const falta = [];
const poner = (id, funciones) => {
const r = funciones.map(f => f());
$(id).replaceChildren(...r.filter(x => typeof x !== 'string'));
falta.push(...r.filter(x => typeof x === 'string'));
};
poner('an-ahora', [tarjetaAutonomia, tarjetaProximoMes]);
poner('an-comparar', [tarjetaTipos, tarjetaBombas, tarjetaCambioGasto, tarjetaRecorrido, tarjetaAditivo, tarjetaTaller]);
simKm = simulado;
pintarPrecios();
$('an-caja-falta').classList.toggle('oculto', !falta.length);
$('an-falta').replaceChildren(...falta.map(x => {
const corte = x.indexOf(': '), li = crear('li');
li.append(crear('b', '', x.slice(0, corte)), x.slice(corte));
return li;
}));
}
function elegirVistaTq(vista) {
for (const id of ['tq-historial', 'simulador']) $(id).classList.toggle('oculto', vista !== 'historial');
$('tq-analisis').classList.toggle('oculto', vista !== 'analisis');
document.querySelectorAll('[data-vista-tq]').forEach(b => {
b.classList.toggle('activo', b.dataset.vistaTq === vista);
b.setAttribute('aria-pressed', String(b.dataset.vistaTq === vista));
});
}
document.querySelectorAll('[data-vista-tq]').forEach(b => b.addEventListener('click', () => elegirVistaTq(b.dataset.vistaTq)));
function mostrarResultado(t) {
const lineas = [], antes = tramosCompletos().filter(x => x !== t);
if (t.rendimiento) {
const dif = antes.length ? t.rendimiento / rendDe(antes) - 1 : null;
$('resultado-valor').textContent = num(t.rendimiento) + ' km/gal';
lineas.push(notaAnalisis(`Recorriste ${km(t.kmTramo)} km y cada uno te costó ${pesos(t.origen.costo / t.kmTramo)}.`
+ (dif === null ? ' Es tu primer rendimiento medido.' : Math.abs(dif) < 0.005 ? ' Rindió igual que tu promedio.'
: ` Rindió ${num(Math.abs(dif) * 100)}\u00a0% ${dif > 0 ? 'más' : 'menos'} que tu promedio.`)));
const c = consumoReciente();
if (c?.alerta) lineas.push(notaAnalisis(textoAlerta(c), true));
} else {
$('resultado-valor').textContent = num(Number(t.galones), 2) + ' gal';
lineas.push(notaAnalisis(t.tanque_lleno ? 'Primer tanque lleno registrado. Con el próximo lleno calculo tu rendimiento.'
: 'Tanqueada parcial: sus galones se suman al próximo tanque lleno.'));
}
const previa = claveBomba(t) && tanqueos.findLast(x => x !== t && claveBomba(x) === claveBomba(t) && x.tipo_gasolina === t.tipo_gasolina);
if (previa) {
const dif = Number(t.precio_galon) - Number(previa.precio_galon);
lineas.push(notaAnalisis(dif ? `En esta bomba el galón ${dif > 0 ? 'subió' : 'bajó'} ${pesos(Math.abs(dif))} (${porciento(dif / Number(previa.precio_galon))}) desde el ${fechaLarga(previa.fecha)}.`
: `En esta bomba el galón sigue igual que el ${fechaLarga(previa.fecha)}.`));
}
const a = autonomia();
if (a && !a.poca) lineas.push(notaAnalisis(`Próxima tanqueada: antes de los ${km(a.tanquearEn)} km.`));
$('resultado-lineas').replaceChildren(...lineas);
$('popup-resultado').showModal();
}
document.querySelectorAll('[data-cerrar-resultado]').forEach(b => b.addEventListener('click', () => $('popup-resultado').close()));
$('resultado-analisis').addEventListener('click', () => {
$('popup-resultado').close();
mostrar('tanqueos');
elegirVistaTq('analisis');
});
const GAL_OBJETIVO = 2.4;
const SP_CERCA = 0.8;
function calcularSimulacion(kmActuales, rendBase, galObjetivo = GAL_OBJETIVO) {
if (!(kmActuales >= 0) || !(rendBase > 0) || !(galObjetivo > 0)) return null;
const metaKm = rendBase * galObjetivo;
const avance = kmActuales / metaKm;
return { metaKm, kmRestantes: metaKm - kmActuales, avance, galGastados: kmActuales / rendBase,
estado: avance >= 1 ? 'Ya toca' : avance >= SP_CERCA ? 'Cerca' : 'Aún no' };
}
function faltabaPorLlenar(rend) {
const i = tanqueos.findLastIndex(t => t.tanque_lleno);
if (i < 0 || !(rend > 0)) return 0;
let falta = 0, desde = tanqueos[i].kilometraje;
for (const t of tanqueos.slice(i + 1)) {
falta = Math.max(0, falta + (t.kilometraje - desde) / rend - Number(t.galones));
desde = t.kilometraje;
}
return falta;
}
function llenarSimulador() {
const { tramos, promedio } = rendimientoPromedio();
$('sp-km').value = kmActual() || '';
$('sp-rend').value = promedio ? promedio.toFixed(1) : '';
$('sp-objetivo').value = GAL_OBJETIVO;
$('sp-origen').textContent = promedio
? `Tu promedio en ${plural(tramos.length, 'tramo')}; el último tanque rindió ${num(tramos.at(-1).rendimiento)}. Puedes probar otros valores.`
: 'Aún no tengo tu promedio: escribe un rendimiento para probar.';
pintarSimulador();
}
function pintarSimulador() {
const leer = (id) => $(id).value === '' ? NaN : Number($(id).value);
const ult = tanqueos.at(-1), rend = leer('sp-rend'), objetivo = leer('sp-objetivo');
const faltaba = faltabaPorLlenar(rend);
const tablero = leer('sp-km'), recorridos = ult ? tablero - ult.kilometraje : NaN;
$('sp-base').textContent = !ult ? '' : recorridos >= 0
? `${km(tablero)} − ${km(ult.kilometraje)} (última tanqueada, ${fechaLarga(ult.fecha)}) = ${km(recorridos)} km recorridos.`
: `Tu última tanqueada fue a los ${km(ult.kilometraje)} km, el ${fechaLarga(ult.fecha)}.`;
const r = calcularSimulacion(recorridos, rend, objetivo - faltaba);
$('sp-resultado').classList.toggle('oculto', !r);
const aviso = $('sp-aviso');
aviso.className = 'ac-nota';
if (!ult) { aviso.textContent = 'Registra tu primera tanqueada para poder hacer la resta.'; return; }
if (recorridos < 0) {
aviso.className = 'ac-nota alerta';
aviso.textContent = `Es menor que tu última tanqueada (${km(ult.kilometraje)} km). Escribe el número completo del tablero.`;
return;
}
if (!r && faltaba > 0 && objetivo > 0 && faltaba >= objetivo) {
aviso.className = 'ac-nota alerta';
aviso.textContent = `Ya toca: tu última tanqueada fue parcial y al tanque le seguían faltando unos ${num(faltaba)} gal.`;
return;
}
if (!r) { aviso.textContent = 'Escribe lo que marca el tablero, el rendimiento y los galones para ver el resultado.'; return; }
$('sp-resultado').className = 'sp-resultado ' + { 'Aún no': 'ok', 'Cerca': 'warn', 'Ya toca': 'bad' }[r.estado];
const faltan = Math.round(r.kmRestantes);
$('sp-mensaje').textContent = r.estado + (faltan > 0 ? `: te faltan ${km(faltan)} km` : '');
$('sp-pct').textContent = `${num(Math.floor(r.avance * 100), 0)}\u00a0% de la meta`;
$('sp-barra').style.width = Math.min(100, r.avance * 100) + '%';
$('sp-meta').textContent = km(r.metaKm);
$('sp-restan').textContent = km(Math.abs(r.kmRestantes));
$('sp-restan-pie').textContent = r.kmRestantes >= 0 ? 'km restantes' : 'km de más';
const porLlenar = r.galGastados + faltaba;
$('sp-gal').textContent = '~' + num(porLlenar);
$('sp-detalle').textContent = [
`Tanquea cuando el odómetro marque ${km(ult.kilometraje + r.metaKm)} km.`,
faltaba > 0 ? `La meta es más corta porque tu última tanqueada fue parcial: al tanque le faltaban unos ${num(faltaba)} gal.` : '',
porLlenar > 0 ? `Llenar ahora costaría cerca de ${pesos(porLlenar * Number(ult.precio_galon))}, con el galón a ${pesos(ult.precio_galon)}.` : '',
].filter(Boolean).join(' ');
const caben = moto?.tanque_litros ? Number(moto.tanque_litros) / LITROS_GALON : null;
const problema = caben && objetivo >= caben ? `Al tanque le caben ${num(caben)} gal: con esa meta te quedarías sin gasolina.`
: caben && porLlenar >= caben ? `Con esos km ya se habría gastado todo el tanque (${num(caben)} gal). Revisa los km o el rendimiento.` : '';
aviso.textContent = problema || 'Es una estimación. Manda el indicador de la moto.';
aviso.classList.toggle('alerta', Boolean(problema));
}
for (const id of ['sp-km', 'sp-rend', 'sp-objetivo']) $(id).addEventListener('input', pintarSimulador);
$('sp-restablecer').addEventListener('click', llenarSimulador);
$('simulador').addEventListener('toggle', () => { if ($('simulador').open && moto) llenarSimulador(); });
const TARIFAS = {
anio: 2026,
soat: (cc) => !cc ? null : cc < 100 ? 256200 : cc <= 200 ? 343300 : 761400,
rtm: { min: 217781, max: 247490 },
impTarifa: 1.7,
impAvaluoProvisional: 10000000,
semaforizacion: 77350,
};
const ALZA_DEFECTO = { soat: 6.3, tecnomecanica: 6.3, impuesto: 0 };
const NOMBRE_DOC = { soat: 'SOAT', tecnomecanica: 'Tecnomecánica', impuesto: 'Impuesto vehicular' };
const TABLA_DOC = { soat: 'soat', tecnomecanica: 'tecnomecanicas', impuesto: 'impuestos' };
const ORDEN_DOC = { soat: 'desde', tecnomecanica: 'fecha', impuesto: 'fecha' };
const masUnAnio = (s) => (Number(s.slice(0, 4)) + 1) + s.slice(4);
const diasHasta = (s) => Math.round((fechaLocal(s) - fechaLocal(hoy())) / 86400000);
async function cargarDocumentos() {
const consultas = Object.keys(TABLA_DOC).map(tipo => db
.from(TABLA_DOC[tipo])
.select('*, perfiles(nombre)')
.eq('moto_id', moto.id)
.order(ORDEN_DOC[tipo], { ascending: false }));
consultas.push(db.from('ahorro_documentos').select('documento, ahorrado, aporte, alza_pct').eq('moto_id', moto.id));
const [soat, rtm, imp, plan] = await Promise.all(consultas);
for (const r of [soat, rtm, imp, plan]) if (r.error) errorAmable(r.error);
docs = { soat: soat.data ?? [], tecnomecanica: rtm.data ?? [], impuesto: imp.data ?? [] };
ahorro = Object.fromEntries((plan.data ?? []).map(a => [a.documento, a]));
pintarDocumentos();
pintarAhorro();
}
const venceSoat = () => docs.soat.map(s => s.hasta).sort().at(-1) ?? null;
const venceRtm = () => docs.tecnomecanica.filter(r => r.resultado === 'Aprobada').map(r => r.vence).sort().at(-1) ?? null;
function venceImpuesto() {
const f = docs.impuesto.map(i => i.limite_proximo).filter(Boolean).sort().at(-1);
return !f ? null : f < hoy() ? masUnAnio(f) : f;
}
const VENCE = { soat: venceSoat, tecnomecanica: venceRtm, impuesto: venceImpuesto };
const estadoDias = (d) => d < 0 ? 'bad' : d <= 30 ? 'warn' : 'ok';
const TEXTO_ESTADO = { bad: 'Vencido', warn: 'Por vencer', ok: 'Vigente' };
function pintarVencimiento(id, fecha, dondeSeCompro) {
const card = $(id);
const etiqueta = card.querySelector('.etiqueta'), barra = card.querySelector('.vigencia');
if (!fecha) {
card.className = 'indicador';
etiqueta.className = 'etiqueta';
etiqueta.textContent = 'Sin registro';
card.querySelector('.indicador-valor').textContent = 'Sin fecha';
card.querySelector('.indicador-pie').textContent = 'Regístralo en la pestaña Documentos.';
barra.classList.add('oculto');
return;
}
const d = diasHasta(fecha), estado = estadoDias(d);
card.className = 'indicador ' + estado;
etiqueta.className = 'etiqueta ' + estado;
etiqueta.textContent = TEXTO_ESTADO[estado];
card.querySelector('.indicador-valor').textContent =
d < 0 ? `Vencido hace ${plural(-d, 'día')}` : d === 0 ? 'Vence hoy' : `Vence en ${plural(d, 'día')}`;
card.querySelector('.indicador-pie').textContent = `Vence el ${fechaLarga(fecha)}` + (dondeSeCompro ? ` · ${dondeSeCompro}` : '');
barra.classList.remove('oculto');
barra.firstElementChild.style.width = Math.min(100, Math.max(0, 100 - d / 365 * 100)) + '%';
}
function valorBase(tipo) {
const ultimo = docs[tipo][0];
if (ultimo) {
const anio = tipo === 'impuesto' ? ultimo.anio : Number(ultimo[ORDEN_DOC[tipo]].slice(0, 4));
return { valor: Number(ultimo.valor), anio, fuente: 'último valor pagado' };
}
if (tipo === 'soat') {
const v = TARIFAS.soat(moto.cilindraje);
return v ? { valor: v, anio: TARIFAS.anio, fuente: `tarifa ${TARIFAS.anio}` } : null;
}
if (tipo === 'tecnomecanica') {
return { valor: Math.round((TARIFAS.rtm.min + TARIFAS.rtm.max) / 2), anio: TARIFAS.anio, fuente: `tarifa promedio ${TARIFAS.anio}` };
}
if (!(moto.cilindraje > 125)) return null;
return {
valor: Math.round(TARIFAS.impAvaluoProvisional * TARIFAS.impTarifa / 100 + TARIFAS.semaforizacion),
anio: TARIFAS.anio, fuente: `provisional: avalúo supuesto de ${pesos(TARIFAS.impAvaluoProvisional)}`,
};
}
function valorProyectado(base, fecha, alzaPct) {
const anios = Math.max(0, Number(fecha.slice(0, 4)) - base.anio);
return { valor: Math.round(base.valor * (1 + alzaPct / 100) ** anios), anios };
}
function planAhorro(tipo) {
const base = valorBase(tipo), fecha = VENCE[tipo]();
if (!base || !fecha) return null;
const a = ahorro[tipo] ?? {};
const ahorrado = Number(a.ahorrado ?? 0), aporte = Number(a.aporte ?? 0);
const alza = Number(a.alza_pct ?? ALZA_DEFECTO[tipo]);
const dias = diasHasta(fecha);
const aportes = Math.max(0, Math.floor(dias / 30.4));
const { valor, anios } = valorProyectado(base, fecha, alza);
const tendras = ahorrado + aporte * aportes;
const faltante = valor - tendras;
const necesario = aportes > 0 ? Math.max(0, Math.ceil((valor - ahorrado) / aportes / 1000) * 1000) : null;
const sigFecha = masUnAnio(fecha), sig = valorProyectado(base, sigFecha, alza);
const sigMeses = Math.max(1, Math.floor(diasHasta(sigFecha) / 30.4) - aportes);
return { tipo, base, fecha, dias, aportes, valor, anios, ahorrado, aporte, alza, tendras, faltante, necesario,
sigFecha, sigValor: sig.valor, sigMeses, sigMensual: Math.ceil(sig.valor / sigMeses / 1000) * 1000 };
}
function campoPlan(tipo, columna, etiqueta, valor, opciones = {}) {
const label = crear('label', '', etiqueta);
const input = crear('input');
Object.assign(input, { type: 'number', min: opciones.min ?? 0, step: opciones.step ?? 1, inputMode: 'decimal', value: valor });
if (opciones.max != null) input.max = opciones.max;
input.addEventListener('change', () => guardarPlan(tipo, columna, input));
label.append(input);
const caja = crear('div');
caja.append(label);
return caja;
}
function pintarAhorro() {
let total = 0;
const tarjetas = Object.keys(NOMBRE_DOC).map(tipo => {
const card = crear('article', 'ahorro-doc');
card.append(crear('h3', '', NOMBRE_DOC[tipo]));
const p = planAhorro(tipo);
if (!p) {
card.append(crear('p', 'ahorro-dato', tipo === 'impuesto' && !(moto.cilindraje > 125)
? 'Tu moto no paga impuesto (125 cc o menos).'
: `Registra el último ${tipo === 'impuesto' ? 'pago con la fecha límite del próximo año' : 'documento con su vencimiento'} para calcular el plan.`));
return card;
}
card.classList.add(p.faltante <= 0 ? 'ok' : p.dias <= 30 ? 'bad' : 'warn');
card.append(
crear('div', 'ahorro-valor', pesos(p.valor)),
crear('p', 'ahorro-dato', p.anios ? `Proyectado +${plural(p.anios, 'año')} con ${String(p.alza).replace('.', ',')} % de alza` : p.base.fuente),
crear('p', 'ahorro-dato', p.dias < 0 ? `Venció el ${fechaLarga(p.fecha)}: renuévalo cuanto antes.`
: `Pago: ${fechaLarga(p.fecha)} · faltan ${plural(p.dias, 'día')} (${plural(p.aportes, 'aporte')} mensual${p.aportes === 1 ? '' : 'es'})`),
);
const fila = crear('div', 'fila');
fila.append(campoPlan(tipo, 'ahorrado', 'Ya tengo ahorrado ($)', p.ahorrado || ''),
campoPlan(tipo, 'aporte', 'Aparto al mes ($)', p.aporte || ''));
card.append(fila, campoPlan(tipo, 'alza_pct', 'Alza anual estimada (%)', p.alza, { min: -50, max: 100, step: 0.1 }));
const resultado = p.faltante <= 0 ? `Vas bien: te sobran ${pesos(-p.faltante)}.`
: p.aportes === 0 ? `Te faltan ${pesos(p.faltante)} y no alcanzas a hacer otro aporte: complétalo antes del pago.`
: `Te faltan ${pesos(p.faltante)}. Aparta ${pesos(p.necesario)} al mes` + (p.aporte ? ` (hoy apartas ${pesos(p.aporte)}).` : '.');
card.append(
crear('p', 'ahorro-resultado', resultado),
crear('p', 'ahorro-siguiente', `Siguiente: ${fechaLarga(p.sigFecha)} ≈ ${pesos(p.sigValor)}. Después de este pago, aparta ${pesos(p.sigMensual)} al mes durante ${plural(p.sigMeses, 'mes')}.`),
);
total += cuotaMensual(p).valor;
return card;
});
$('ahorro-tarjetas').replaceChildren(...tarjetas);
$('ahorro-total').textContent = total ? pesos(total) : '—';
pintarRecordatorio();
}
function cuotaMensual(p) {
return p.faltante > 0 && p.aportes > 0
? { valor: p.necesario, fecha: p.fecha, meta: p.valor }
: { valor: p.sigMensual, fecha: p.sigFecha, meta: p.sigValor };
}
function pintarRecordatorio() {
let total = 0;
const filas = Object.keys(NOMBRE_DOC).map(tipo => planAhorro(tipo)).filter(Boolean).map(p => {
const cuota = cuotaMensual(p);
total += cuota.valor;
const fila = crear('div', 'categoria');
const nombre = crear('span', '', NOMBRE_DOC[p.tipo] + ' ');
nombre.append(crear('small', '', `pago el ${fechaLarga(cuota.fecha)} ≈ ${pesos(cuota.meta)}`));
const ahorradoMeta = cuota.fecha === p.fecha ? p.ahorrado : 0;
const barra = crear('div', 'cat-barra');
const relleno = crear('i');
relleno.style.width = (cuota.meta ? Math.min(100, ahorradoMeta / cuota.meta * 100) : 0) + '%';
barra.append(relleno);
fila.append(nombre, crear('b', '', pesos(cuota.valor) + '/mes'), barra,
crear('small', '', ahorradoMeta ? `Llevas ${pesos(ahorradoMeta)} ahorrados` : 'Aún sin ahorro registrado'));
return fila;
});
$('gt-ahorro-total').textContent = total ? pesos(total) + '/mes' : '—';
$('gt-ahorro').replaceChildren(...(filas.length ? filas
: [crear('p', 'vacio', 'Registra tus documentos en la pestaña Documentos para calcular cuánto apartar.')]));
}
async function guardarPlan(tipo, columna, input) {
const n = input.value === '' ? 0 : Number(input.value);
const min = columna === 'alza_pct' ? -50 : 0, max = columna === 'alza_pct' ? 100 : 9999999999;
if (!Number.isFinite(n) || n < min || n > max) { input.setCustomValidity('Valor no válido'); input.reportValidity(); return; }
input.setCustomValidity('');
const actual = ahorro[tipo] ?? { ahorrado: 0, aporte: 0, alza_pct: ALZA_DEFECTO[tipo] };
const fila = { moto_id: moto.id, documento: tipo, ahorrado: Number(actual.ahorrado), aporte: Number(actual.aporte),
alza_pct: Number(actual.alza_pct), [columna]: n };
const { error } = await db.from('ahorro_documentos').upsert(fila);
if (error) { alert('No se guardó el plan: ' + errorAmable(error)); return; }
ahorro[tipo] = fila;
pintarAhorro();
}
function pintarDocumentos() {
const hoyStr = hoy();
const tarjeta = (tipo, r) => {
let titulo, etiqueta, lineas;
if (tipo === 'soat') {
const vigente = r.desde <= hoyStr && r.hasta >= hoyStr;
titulo = `${fechaLarga(r.desde)} – ${fechaLarga(r.hasta)}`;
etiqueta = [vigente ? 'Vigente' : r.hasta < hoyStr ? 'Vencido' : 'Futuro', vigente ? 'ok' : ''];
lineas = [[r.aseguradora, r.poliza ? 'póliza ' + r.poliza : ''].filter(Boolean).join(' · '), 'Comprado en: ' + r.canal];
} else if (tipo === 'tecnomecanica') {
titulo = fechaLarga(r.fecha);
etiqueta = [r.resultado, r.resultado === 'Aprobada' ? 'ok' : 'bad'];
lineas = ['CDA: ' + r.cda, [r.certificado ? 'certificado ' + r.certificado : '', 'vence ' + fechaLarga(r.vence),
r.kilometraje ? km(r.kilometraje) + ' km' : ''].filter(Boolean).join(' · ')];
} else {
titulo = 'Año gravable ' + r.anio;
etiqueta = ['Pagado', 'ok'];
lineas = [`Pagado el ${fechaLarga(r.fecha)} · ${r.canal} · matrícula ${r.matricula === 'Bogotá' ? 'en Bogotá' : 'fuera de Bogotá'}`,
[r.avaluo ? 'avalúo ' + pesos(r.avaluo) : '', r.tarifa ? String(r.tarifa).replace('.', ',') + ' %' : '',
Number(r.semaforizacion) ? 'semaforización ' + pesos(r.semaforizacion) : '',
Number(r.costos_admin) ? 'costos administrativos ' + pesos(r.costos_admin) : '',
Number(r.descuento) ? 'descuento ' + pesos(r.descuento) : ''].filter(Boolean).join(' · ')];
}
const cab = crear('div', 'tanqueo-titulo', titulo);
cab.append(crear('span', 'etiqueta ' + etiqueta[1], etiqueta[0]));
const info = crear('div');
info.append(cab, ...lineas.filter(Boolean).map(l => crear('div', 'meta', l)),
crear('div', 'meta', 'Registró: ' + (r.perfiles?.nombre ?? '?') + (r.nota ? ' · ' + r.nota : '')));
const valores = crear('div', 'tanqueo-valores');
const btn = crear('button', 'btn-borrar', 'Borrar');
btn.type = 'button';
btn.addEventListener('click', () => borrarDocumento(tipo, r));
valores.append(crear('b', '', pesos(r.valor)), btn);
const fila = crear('div', 'tanqueo');
fila.append(info, valores);
return fila;
};
for (const tipo of Object.keys(NOMBRE_DOC)) {
paginar('lista-' + tipo, (docs[tipo].length ? docs[tipo].map(r => tarjeta(tipo, r))
: [crear('p', 'vacio', `Sin registros. Toca «+ Registrar» cuando ${tipo === 'impuesto' ? 'pagues' : 'compres o renueves'}.`)]));
}
pintarGastos();
}
async function borrarDocumento(tipo, r) {
if (!confirm(`¿Borrar este registro de ${NOMBRE_DOC[tipo]}? No se puede deshacer.`)) return;
const { error } = await db.from(TABLA_DOC[tipo]).delete().eq('id', r.id);
if (error) alert('No se borró: ' + errorAmable(error));
await cargarDocumentos();
pintarTablero();
}
const popupDoc = $('popup-doc');
let tipoDoc = null;
function abrirDocumento(tipo) {
tipoDoc = tipo;
for (const t of Object.keys(NOMBRE_DOC)) $('form-' + t).classList.toggle('oculto', t !== tipo);
$('popup-doc-titulo').textContent = 'Registrar ' + NOMBRE_DOC[tipo].toLowerCase();
$('msg-doc').textContent = '';
const f = $('form-' + tipo), ultimo = docs[tipo][0];
f.reset();
if (tipo === 'soat') {
f.desde.value = hoy();
f.hasta.value = masUnAnio(hoy());
f.valor.value = TARIFAS.soat(moto.cilindraje) ?? '';
if (ultimo) { f.aseguradora.value = ultimo.aseguradora; f.canal.value = ultimo.canal; }
} else if (tipo === 'tecnomecanica') {
f.fecha.value = hoy();
f.vence.value = masUnAnio(hoy());
f.valor.value = ultimo ? Number(ultimo.valor) : TARIFAS.rtm.min;
f.kilometraje.value = kmActual() || '';
if (ultimo) f.cda.value = ultimo.cda;
} else {
f.anio.value = hoy().slice(0, 4);
f.fecha.value = hoy();
f.tarifa.value = ultimo?.tarifa ?? TARIFAS.impTarifa;
f.matricula.value = ultimo?.matricula ?? 'Bogotá';
f.semaforizacion.value = TARIFAS.semaforizacion;
f.costos_admin.value = Number(ultimo?.costos_admin) || '';
if (ultimo) { f.avaluo.value = ultimo.avaluo ?? ''; f.canal.value = ultimo.canal; }
alternarMatricula();
}
popupDoc.showModal();
}
document.querySelectorAll('[data-abrir-doc]').forEach(b =>
b.addEventListener('click', () => abrirDocumento(b.dataset.abrirDoc)));
popupDoc.querySelectorAll('[data-cerrar-doc]').forEach(b => b.addEventListener('click', () => popupDoc.close()));
$('form-soat').desde.addEventListener('change', (e) => { if (e.target.value) $('form-soat').hasta.value = masUnAnio(e.target.value); });
$('form-tecnomecanica').fecha.addEventListener('change', (e) => { if (e.target.value) $('form-tecnomecanica').vence.value = masUnAnio(e.target.value); });
const fi = $('form-impuesto');
function calcularImpuesto(desdeAvaluo) {
if (desdeAvaluo && Number(fi.avaluo.value) && Number(fi.tarifa.value)) {
fi.impuesto.value = Math.round(Number(fi.avaluo.value) * Number(fi.tarifa.value) / 100);
}
if (fi.impuesto.value) {
fi.valor.value = Number(fi.impuesto.value) + Number(fi.semaforizacion.value || 0)
+ Number(fi.costos_admin.value || 0) - Number(fi.descuento.value || 0);
}
}
for (const n of ['avaluo', 'tarifa', 'impuesto', 'semaforizacion', 'costos_admin', 'descuento']) {
fi[n].addEventListener('input', () => calcularImpuesto(n === 'avaluo' || n === 'tarifa'));
}
function alternarMatricula() {
const bogota = fi.matricula.value === 'Bogotá';
$('imp-campo-semaforizacion').classList.toggle('oculto', !bogota);
if (!bogota) fi.semaforizacion.value = 0;
else if (!Number(fi.semaforizacion.value)) fi.semaforizacion.value = TARIFAS.semaforizacion;
calcularImpuesto(false);
}
fi.matricula.addEventListener('change', alternarMatricula);
function leerFormulario(f) {
const datos = {};
for (const campo of f.querySelectorAll('input, select')) {
const v = campo.value.trim();
datos[campo.name] = v === '' ? null : campo.type === 'number' ? Number(v) : v;
}
return datos;
}
function validarDocumento(tipo, d) {
const montoOk = (v) => v != null && Number.isFinite(v) && v >= 0;
if (tipo === 'soat') {
if (!d.aseguradora) return 'Escribe la aseguradora.';
if (!d.desde || !d.hasta) return 'Escribe las fechas de vigencia.';
if (d.hasta <= d.desde) return 'El vencimiento debe ser después del inicio.';
} else if (tipo === 'tecnomecanica') {
if (!d.cda) return 'Escribe el CDA donde la hiciste.';
if (!d.fecha || !d.vence) return 'Escribe la fecha de revisión y el vencimiento.';
if (d.fecha > hoy()) return 'La fecha de revisión no puede ser futura.';
if (d.vence <= d.fecha) return 'El vencimiento debe ser después de la revisión.';
} else {
if (!d.anio || d.anio < 2000 || d.anio > 2100) return 'Escribe el año gravable.';
if (!d.fecha) return 'Escribe la fecha de pago.';
if (d.fecha > hoy()) return 'La fecha de pago no puede ser futura.';
if (!montoOk(d.impuesto)) return 'Escribe el valor del impuesto.';
if (d.tarifa != null && (d.tarifa < 0 || d.tarifa > 10)) return 'La tarifa debe estar entre 0 y 10 %.';
for (const c of ['avaluo', 'semaforizacion', 'costos_admin', 'descuento']) if (d[c] != null && !montoOk(d[c])) return 'Los valores no pueden ser negativos.';
if (d.matricula !== 'Bogotá' && d.semaforizacion) return 'Fuera de Bogotá no se paga semaforización.';
}
if (!montoOk(d.valor)) return 'Escribe el valor pagado.';
return null;
}
$('doc-guardar').addEventListener('click', async () => {
const datos = leerFormulario($('form-' + tipoDoc));
const problema = validarDocumento(tipoDoc, datos);
if (problema) { $('msg-doc').textContent = problema; return; }
const referencia = tipoDoc === 'soat' ? TARIFAS.soat(moto.cilindraje) : tipoDoc === 'tecnomecanica' ? TARIFAS.rtm.min : null;
if (referencia && datos.valor < referencia / 2 &&
!confirm(`Escribiste ${pesos(datos.valor)}, pero la tarifa ronda ${pesos(referencia)}. ¿Es correcto?`)) return;
if (tipoDoc === 'impuesto') {
datos.semaforizacion ??= 0;
datos.descuento ??= 0;
datos.costos_admin ??= 0;
}
$('doc-guardar').disabled = true;
const { error } = await db.from(TABLA_DOC[tipoDoc]).insert({ moto_id: moto.id, ...datos });
$('doc-guardar').disabled = false;
if (error) { $('msg-doc').textContent = 'No se guardó: ' + errorAmable(error); return; }
popupDoc.close();
await cargarDocumentos();
pintarTablero();
});
const CATALOGO = [
{ sistema: 'Motor', items: [
{ t: 'Aceite' }, { t: 'Filtro de aceite' }, { t: 'Filtro de aire' }, { t: 'Bujía' }, { t: 'Refrigerante' }, { t: 'Filtro de gasolina' },
{ t: 'Limpieza de inyector y cuerpo de aceleración' }, { t: 'Calibración de válvulas' }, { t: 'Empaques y retenedores de motor' }] },
{ sistema: 'Transmisión', items: [
{ t: 'Kit de arrastre', pos: ['Completo', 'Cadena', 'Piñón', 'Corona'] }, { t: 'Lubricación y tensión de cadena' },
{ t: 'Discos de clutch' }, { t: 'Guaya del clutch' }] },
{ sistema: 'Frenos', items: [
{ t: 'Pastillas de freno', pos: ['Delanteras', 'Traseras'] }, { t: 'Disco de freno', pos: ['Delantero', 'Trasero'] },
{ t: 'Líquido de frenos', pos: ['Delantero', 'Trasero', 'Ambos'] }, { t: 'Manguera de freno', pos: ['Delantera', 'Trasera'] },
{ t: 'Sensor ABS', pos: ['Delantero', 'Trasero'] }] },
{ sistema: 'Suspensión', items: [
{ t: 'Aceite de barras', pos: ['Izquierda', 'Derecha', 'Ambas'] }, { t: 'Retenedores de barras', pos: ['Izquierda', 'Derecha', 'Ambas'] },
{ t: 'Amortiguador trasero (monoshock)' }, { t: 'Bujes del basculante' }, { t: 'Rodamientos de dirección' }] },
{ sistema: 'Ruedas', items: [
{ t: 'Llantas', pos: ['Delantera', 'Trasera'] }, { t: 'Válvula de llanta', pos: ['Delantera', 'Trasera'] },
{ t: 'Rodamientos de rueda', pos: ['Delantera', 'Trasera'] }, { t: 'Despinche', pos: ['Delantera', 'Trasera'] },
{ t: 'Balanceo', pos: ['Delantera', 'Trasera', 'Ambas'] }] },
{ sistema: 'Eléctrico', items: [
{ t: 'Batería' }, { t: 'Bombillo o LED', pos: ['Farola', 'Stop', 'Direccional delantera izquierda', 'Direccional delantera derecha',
'Direccional trasera izquierda', 'Direccional trasera derecha', 'Placa', 'Tablero'] },
{ t: 'Fusible' }, { t: 'Regulador o rectificador' }, { t: 'Diagnóstico con escáner' }] },
{ sistema: 'Controles y cables', items: [
{ t: 'Guaya del acelerador' }, { t: 'Manigueta', pos: ['Freno', 'Clutch'] }, { t: 'Espejo', pos: ['Izquierdo', 'Derecho'] },
{ t: 'Puños' }, { t: 'Pedal', pos: ['Freno', 'Cambios'] }] },
{ sistema: 'Carrocería', items: [
{ t: 'Bujes antivibrantes' }, { t: 'Carenaje o plásticos', pos: ['Delantero', 'Lateral izquierdo', 'Lateral derecho', 'Trasero'] },
{ t: 'Sillín' }, { t: 'Guardabarros', pos: ['Delantero', 'Trasero'] }] },
{ sistema: 'Servicios', items: [
{ t: 'Mantenimiento general' }, { t: 'Lavado' }, { t: 'Repuesto' }, { t: 'Otro' }] },
];
const posicionesDe = (tipo) => CATALOGO.flatMap(g => g.items).find(i => i.t === tipo)?.pos ?? null;
const RUBROS_DURACION = ['Aceite', 'Pastillas de freno · Delanteras', 'Pastillas de freno · Traseras', 'Llantas · Delantera',
'Llantas · Trasera', 'Kit de arrastre', 'Filtro de aire', 'Bujía', 'Líquido de frenos', 'Refrigerante', 'Aceite de barras', 'Batería'];
function esDelRubro(m, rubro) {
const [tipo, pos] = rubro.split(' · ');
if (m.tipo !== tipo) return false;
return !pos || m.posicion === pos || ['Ambos', 'Ambas', 'Completo'].includes(m.posicion);
}
async function cargarMantenimientos() {
const { data, error } = await db
.from('mantenimientos')
.select('*, perfiles(nombre)')
.eq('moto_id', moto.id)
.order('kilometraje', { ascending: false })
.order('creado_en', { ascending: false });
if (error) errorAmable(error);
mants = data ?? [];
pintarMantenimientos();
}
function duracionPromedio(registros) {
const r = [...registros].sort((a, b) => a.kilometraje - b.kilometraje);
const difs = r.slice(1).map((x, i) => x.kilometraje - r[i].kilometraje).filter(d => d > 0);
return difs.length ? difs.reduce((a, b) => a + b, 0) / difs.length : null;
}
function duracionesMant() {
return RUBROS_DURACION
.map(rubro => ({ rubro, promedio: duracionPromedio(mants.filter(m => esDelRubro(m, rubro))) }))
.filter(d => d.promedio);
}
function pintarMantenimientos() {
const haceUnAnio = (Number(hoy().slice(0, 4)) - 1) + hoy().slice(4);
const delAnio = mants.filter(m => m.fecha > haceUnAnio);
$('m-anio').textContent = delAnio.length ? pesos(delAnio.reduce((s, m) => s + Number(m.costo), 0)) : '–';
$('m-anio-pie').textContent = delAnio.length ? plural(delAnio.length, 'registro') : 'Sin registros';
const aceite = mants.filter(m => m.tipo === 'Aceite').sort((a, b) => b.kilometraje - a.kilometraje)[0];
$('m-aceite').textContent = aceite ? km(aceite.kilometraje) + ' km' : '–';
$('m-aceite-pie').textContent = aceite
? `${fechaLarga(aceite.fecha)} · llevas ${km(Math.max(0, kmActual() - aceite.kilometraje))} km`
: 'Sin registro';
pintarAceite(aceite);
const lavadas = delAnio.filter(m => m.tipo === 'Lavado');
const propinas = lavadas.reduce((s, m) => s + Number(m.propina), 0);
$('m-lav').textContent = lavadas.length ? pesos(lavadas.reduce((s, m) => s + Number(m.costo), 0)) : '–';
$('m-lav-pie').textContent = lavadas.length
? plural(lavadas.length, 'lavada') + (propinas ? ` · ${pesos(propinas)} en propinas` : '')
: 'Regístralas en «Actualizar kilometraje»';
$('duraciones').replaceChildren(...duracionesMant().map(d => {
const ficha = crear('span', 'duracion', d.rubro + ': ');
ficha.append(crear('b', '', km(d.promedio) + ' km'));
return ficha;
}));
const talleres = [...new Set(mants.map(m => m.taller).filter(Boolean))];
$('talleres').replaceChildren(...talleres.map(t => { const o = document.createElement('option'); o.value = t; return o; }));
const tarjeta = (m) => {
const cab = crear('div', 'tanqueo-titulo', m.tipo + (m.posicion ? ' · ' + m.posicion : ''));
if (m.pendiente) cab.append(crear('span', 'etiqueta warn', 'Pendiente'));
const detalle = [m.marca, m.referencia ? 'ref. ' + m.referencia : '', m.cantidad > 1 ? m.cantidad + ' unidades' : '']
.filter(Boolean).join(' · ');
const info = crear('div');
info.append(cab,
crear('div', 'meta', `${fechaLarga(m.fecha)} · ${km(m.kilometraje)} km` + (m.taller ? ' · ' + m.taller : '')));
if (detalle) info.append(crear('div', 'meta', detalle));
if (m.nota) info.append(crear('div', 'meta', m.nota));
if (Number(m.propina)) info.append(crear('div', 'meta', 'Incluye propina de ' + pesos(m.propina)));
if (m.observaciones) info.append(crear('div', 'meta', 'Observaciones: ' + m.observaciones));
info.append(crear('div', 'meta', 'Registró: ' + (m.perfiles?.nombre ?? '?')));
const valores = crear('div', 'tanqueo-valores');
const btn = crear('button', 'btn-borrar', 'Borrar');
btn.type = 'button';
btn.addEventListener('click', () => borrarMantenimiento(m));
valores.append(crear('b', '', pesos(m.costo)), btn);
const fila = crear('div', 'tanqueo');
fila.append(info, valores);
return fila;
};
const buscado = sinTildes($('mant-buscar').value.trim());
const visibles = buscado ? mants.filter(m => coincide(m, buscado)) : mants;
$('mant-resultado').textContent = buscado
? `${visibles.length} de ${mants.length}` + (visibles.length ? ' · ' + pesos(visibles.reduce((s, m) => s + Number(m.costo), 0)) : '')
: '';
paginar('lista-mant', (visibles.length ? visibles.map(tarjeta)
: [crear('p', 'vacio', buscado ? `Nada coincide con «${$('mant-buscar').value.trim()}».`
: 'Sin mantenimientos todavía. Toca «+ Registrar» cuando cambies algo.')]));
pintarGastos();
pintarPresupuesto();
}
const sinTildes = (texto) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function coincide(m, buscado) {
const texto = sinTildes([m.tipo, m.posicion, m.marca, m.referencia, m.taller, m.nota, m.observaciones]
.filter(Boolean).join(' '));
return buscado.split(/\s+/).every(palabra => texto.includes(palabra));
}
$('mant-buscar').addEventListener('input', () => { aPrimeraPagina('lista-mant'); pintarMantenimientos(); });
async function borrarMantenimiento(m) {
if (!confirm(`¿Borrar «${m.tipo}» del ${fechaLarga(m.fecha)}? No se puede deshacer.`)) return;
const { error } = await db.from('mantenimientos').delete().eq('id', m.id);
if (error) alert('No se borró: ' + errorAmable(error));
await cargarMantenimientos();
}
const popupMant = $('popup-mant');
const fmant = $('form-mant');
for (const g of CATALOGO) {
const grupo = document.createElement('optgroup');
grupo.label = g.sistema;
grupo.append(...g.items.map(i => crear('option', '', i.t)));
fmant.tipo.append(grupo);
}
function actualizarPosicion() {
const pos = posicionesDe(fmant.tipo.value);
$('mant-campo-posicion').classList.toggle('oculto', !pos);
$('mant-campo-propina').classList.toggle('oculto', fmant.tipo.value !== 'Lavado');
fmant.posicion.replaceChildren(...(pos ?? []).map(p => crear('option', '', p)));
}
fmant.tipo.addEventListener('change', actualizarPosicion);
$('btn-mant').addEventListener('click', () => {
fmant.reset();
fmant.fecha.value = hoy();
fmant.kilometraje.value = kmActual() || '';
$('msg-mant').textContent = '';
actualizarPosicion();
popupMant.showModal();
});
popupMant.querySelectorAll('[data-cerrar-mant]').forEach(b => b.addEventListener('click', () => popupMant.close()));
function validarMantenimiento(d) {
if (!d.tipo) return 'Escoge el repuesto o servicio.';
if (!d.fecha) return 'Escribe la fecha.';
if (d.fecha > hoy()) return 'La fecha no puede ser futura.';
if (!Number.isInteger(d.kilometraje) || d.kilometraje <= 0) return 'Escribe el kilometraje.';
if (!Number.isInteger(d.cantidad) || d.cantidad < 1 || d.cantidad > 99) return 'La cantidad debe estar entre 1 y 99.';
if (d.costo == null || !Number.isFinite(d.costo) || d.costo < 0) return 'Escribe el costo total.';
if (!(d.propina >= 0) || d.propina > d.costo) return 'La propina no puede ser mayor que el costo total.';
return null;
}
fmant.addEventListener('submit', async (e) => {
e.preventDefault();
const datos = leerFormulario(fmant);
datos.observaciones = fmant.observaciones.value.trim() || null;
datos.pendiente = fmant.pendiente.checked;
datos.cantidad ??= 1;
if (!posicionesDe(datos.tipo)) datos.posicion = null;
datos.propina = datos.tipo === 'Lavado' ? (datos.propina ?? 0) : 0;
const problema = validarMantenimiento(datos);
if (problema) { $('msg-mant').textContent = problema; return; }
$('mant-guardar').disabled = true;
const { error } = await db.from('mantenimientos').insert({ moto_id: moto.id, ...datos });
$('mant-guardar').disabled = false;
if (error) { $('msg-mant').textContent = 'No se guardó: ' + errorAmable(error); return; }
popupMant.close();
await cargarMantenimientos();
});
const AVISO_DEFECTO = { aviso_km: 500, aviso_dias: 15 };
async function cargarAceite() {
const { data, error } = await db.from('aceite_config').select('*').eq('moto_id', moto.id).maybeSingle();
if (error) errorAmable(error);
aceiteCfg = data ?? null;
llenarFormAceite();
}
function llenarFormAceite() {
const f = $('form-aceite');
f.reset();
const c = aceiteCfg ?? { modo: 'Fabricante', ...AVISO_DEFECTO };
for (const campo of ['marca', 'referencia', 'tipo_aceite', 'fab_km', 'fab_meses', 'pref_km', 'pref_meses', 'modo', 'aviso_km', 'aviso_dias']) {
f[campo].value = c[campo] ?? '';
}
}
function intervaloAceite() {
if (!aceiteCfg) return null;
const pref = aceiteCfg.modo === 'Mi preferencia';
return {
km: (pref ? aceiteCfg.pref_km : aceiteCfg.fab_km) || null,
meses: (pref ? aceiteCfg.pref_meses : aceiteCfg.fab_meses) || null,
modo: aceiteCfg.modo,
};
}
function masMeses(s, n) {
const d = fechaLocal(s);
d.setMonth(d.getMonth() + n);
return d.toLocaleDateString('en-CA');
}
function estadoAceite(ultimo) {
const iv = intervaloAceite();
if (!ultimo || !iv || (!iv.km && !iv.meses)) return null;
const usados = kmActual() - ultimo.kilometraje;
const faltan = iv.km ? iv.km - usados : null;
const fechaLim = iv.meses ? masMeses(ultimo.fecha, iv.meses) : null;
const dias = fechaLim ? diasHasta(fechaLim) : null;
const pctKm = iv.km ? usados / iv.km * 100 : 0;
const pctT = iv.meses ? (iv.meses * 30.4 - dias) / (iv.meses * 30.4) * 100 : 0;
const kmMes = kmPorMes();
const diasPorKm = faltan !== null && kmMes ? faltan / kmMes * 30.4 : null;
const porTiempo = dias !== null && (diasPorKm === null || dias < diasPorKm);
return { proximo: iv.km ? ultimo.kilometraje + iv.km : null, faltan, fechaLim, dias, porTiempo, iv,
pct: Math.min(100, Math.max(0, pctKm, pctT)) };
}
const TEXTO_ACEITE = { bad: 'Toca cambio', warn: 'Pronto', ok: 'Al día' };
function pintarAceite(ultimo) {
const card = $('ind-aceite');
const etiqueta = card.querySelector('.etiqueta'), barra = card.querySelector('.vigencia');
const valor = card.querySelector('.indicador-valor'), pie = card.querySelector('.indicador-pie');
const ac = estadoAceite(ultimo);
if (!ac) {
card.className = 'indicador';
etiqueta.className = 'etiqueta';
barra.classList.add('oculto');
etiqueta.textContent = ultimo ? 'Sin intervalo' : 'Sin registro';
valor.textContent = ultimo ? 'Llevas ' + km(Math.max(0, kmActual() - ultimo.kilometraje)) + ' km' : 'Sin datos';
pie.textContent = ultimo ? 'Escribe cada cuánto lo cambias en la pestaña Moto.' : 'Regístralo en la pestaña Mantenimiento.';
return;
}
const avisoKm = aceiteCfg.aviso_km ?? AVISO_DEFECTO.aviso_km, avisoDias = aceiteCfg.aviso_dias ?? AVISO_DEFECTO.aviso_dias;
const vencido = (ac.faltan !== null && ac.faltan < 0) || (ac.dias !== null && ac.dias < 0);
const cerca = (ac.faltan !== null && ac.faltan <= avisoKm) || (ac.dias !== null && ac.dias <= avisoDias);
const estado = vencido ? 'bad' : cerca ? 'warn' : 'ok';
card.className = 'indicador ' + estado;
etiqueta.className = 'etiqueta ' + estado;
etiqueta.textContent = TEXTO_ACEITE[estado];
valor.textContent = ac.porTiempo
? (ac.dias < 0 ? `Vencido hace ${plural(-ac.dias, 'día')}` : `Faltan ${plural(ac.dias, 'día')}`)
: (ac.faltan < 0 ? `Pasado ${km(-ac.faltan)} km` : `Faltan ${km(ac.faltan)} km`);
pie.textContent = [
ac.proximo ? `Cambio a los ${km(ac.proximo)} km` : '',
ac.fechaLim ? `o el ${fechaLarga(ac.fechaLim)}` : '',
'· ' + ac.iv.modo.toLowerCase(),
].filter(Boolean).join(' ');
barra.classList.remove('oculto');
barra.firstElementChild.style.width = ac.pct + '%';
}
$('form-aceite').addEventListener('submit', async (e) => {
e.preventDefault();
const msg = $('msg-aceite');
const d = leerFormulario(e.target);
const entero = (v, min, max) => v == null || (Number.isInteger(v) && v >= min && v <= max);
let problema = null;
if (!entero(d.fab_km, 500, 30000) || !entero(d.pref_km, 500, 30000)) problema = 'Los km deben estar entre 500 y 30.000.';
else if (!entero(d.fab_meses, 1, 24) || !entero(d.pref_meses, 1, 24)) problema = 'Los meses deben estar entre 1 y 24.';
else if (!entero(d.aviso_km, 0, 5000) || !entero(d.aviso_dias, 0, 90)) problema = 'El aviso: hasta 5.000 km o 90 días antes.';
else if (d.modo === 'Mi preferencia' && !d.pref_km && !d.pref_meses) problema = 'Escribe tu preferencia en km o en meses.';
else if (d.modo === 'Fabricante' && !d.fab_km && !d.fab_meses) problema = 'Escribe la recomendación del fabricante en km o en meses.';
if (problema) { msg.className = 'mensaje error'; msg.textContent = problema; return; }
d.aviso_km ??= AVISO_DEFECTO.aviso_km;
d.aviso_dias ??= AVISO_DEFECTO.aviso_dias;
const fila = { moto_id: moto.id, ...d };
const { error } = await db.from('aceite_config').upsert(fila);
msg.className = 'mensaje' + (error ? ' error' : '');
msg.textContent = error ? 'No se guardó: ' + errorAmable(error) : 'Aceite guardado ✔';
if (error) return;
aceiteCfg = { ...aceiteCfg, ...fila };
simKm = null;
llenarFormAceite();
pintarTablero();
});
const IMPREVISTOS_DEFECTO = 10;
const PIEZAS = [...RUBROS_DURACION, 'Mantenimiento general'];
const AYUDA_PIEZA = {
'Llantas · Delantera': 'La llanta con montaje y balanceo. Pregunta también cuántos km suele durar.',
'Llantas · Trasera': 'La llanta con montaje y balanceo. Suele gastarse antes que la delantera.',
'Kit de arrastre': 'Cadena, piñón y corona, con mano de obra.',
'Pastillas de freno · Delanteras': 'Dependen de cómo frenas. Con dos cambios registrados calculo cuánto te duran.',
'Pastillas de freno · Traseras': 'Dependen de cómo frenas. Con dos cambios registrados calculo cuánto te duran.',
'Líquido de frenos': 'Normalmente se cambia por tiempo, no por km. Mira tu manual.',
'Batería': 'Se gasta más por tiempo que por km.',
'Aceite de barras': 'El de la suspensión delantera.',
'Mantenimiento general': 'El alistamiento antes de la tecnomecánica.',
};
const EJEMPLO_REFERENCIA = {
'Llantas · Delantera': 'Modelo y medida', 'Llantas · Trasera': 'Modelo y medida',
'Kit de arrastre': 'Paso y dientes', 'Líquido de frenos': 'DOT 4, por ejemplo',
};
const nombreRepuesto = (x) => [x?.marca, x?.referencia].filter(Boolean).join(' ');
async function cargarPresupuesto() {
const [p, c] = await Promise.all([
db.from('presupuesto_piezas').select('*').eq('moto_id', moto.id),
db.from('presupuesto_config').select('*').eq('moto_id', moto.id).maybeSingle(),
]);
presuError = Boolean(p.error || c.error);
if (presuError) errorAmable(p.error ?? c.error);
presuPiezas = Object.fromEntries((p.data ?? []).map(x => [x.pieza, x]));
presuCfg = c.data ?? null;
pintarPresupuesto();
}
function kmMesPresupuesto(sinManual = false) {
if (presuCfg?.km_mes && !sinManual) return { valor: presuCfg.km_mes, fuente: 'el dato de Ajustes' };
const real = kmPorMes();
if (real) return { valor: real, fuente: 'según tus registros' };
const ultimo = ultimoRegistro();
if (moto.estado === 'Nueva' && moto.fecha_compra && ultimo?.km) {
const meses = mesesEntre(moto.fecha_compra, ultimo.fecha);
if (meses >= 1) return { valor: ultimo.km / meses, fuente: 'estimado desde que la compraste' };
}
return { valor: null, fuente: '' };
}
const registrosPieza = (pieza) => mants
.filter(m => esDelRubro(m, pieza) && (pieza !== 'Kit de arrastre' || !m.posicion || m.posicion === 'Completo'))
.sort((a, b) => b.kilometraje - a.kilometraje || b.fecha.localeCompare(a.fecha));
function calcularPieza(pieza, kmMes) {
const p = presuPiezas[pieza] ?? {};
const historial = registrosPieza(pieza), ultimo = historial[0] ?? null;
const pagado = historial.find(m => Number(m.costo) > 0);
const usaCotizado = Boolean(p.costo) && (!pagado || p.cotizado_en >= pagado.fecha);
const costo = usaCotizado ? Number(p.costo) : pagado ? Number(pagado.costo) : null;
const vieja = Boolean(p.costo) && !usaCotizado;
const repuesto = usaCotizado ? nombreRepuesto(p) : nombreRepuesto(pagado) || (vieja ? '' : nombreRepuesto(p));
const aceite = intervaloPresupuesto(), dura = duracionPromedio(historial);
const cadaKm = pieza === 'Aceite' ? aceite?.km ?? null
: p.cada_km ?? (p.cada_cambios && aceite?.km ? p.cada_cambios * aceite.km : null) ?? (p.cada_meses ? null : dura);
const cadaMeses = pieza === 'Aceite' ? aceite?.meses ?? null : p.cada_meses ?? null;
const meses = mesesDeIntervalo(cadaKm, cadaMeses, kmMes);
const proxKm = ultimo && cadaKm ? ultimo.kilometraje + cadaKm : null;
const fechas = [];
if (proxKm && kmMes) {
const d = fechaLocal(hoy());
d.setDate(d.getDate() + Math.round((proxKm - kmActual()) / kmMes * 30.4));
fechas.push(d.toLocaleDateString('en-CA'));
}
if (ultimo && cadaMeses) fechas.push(masMeses(ultimo.fecha, cadaMeses));
let fecha = fechas.sort()[0] ?? null;
if (pieza === 'Mantenimiento general' && cadaMeses === 12 && !cadaKm && venceRtm()) {
const d = fechaLocal(venceRtm());
d.setDate(d.getDate() - 5);
fecha = d.toLocaleDateString('en-CA');
}
const falta = [costo ? '' : 'precio', meses ? '' : 'cada cuánto'].filter(Boolean);
return { pieza, costo, usaCotizado, repuesto, vieja, costoFecha: usaCotizado ? p.cotizado_en : pagado?.fecha ?? null,
pagado, dura, proxKm, fecha, falta, mensual: falta.length ? 0 : costo / meses };
}
function calcularPresupuesto() {
const kmMes = kmMesPresupuesto();
const filas = PIEZAS.map(x => calcularPieza(x, kmMes.valor));
const listas = filas.filter(f => !f.falta.length);
const subtotal = listas.reduce((s, f) => s + f.mensual, 0);
const pct = presuCfg?.imprevistos_pct ?? IMPREVISTOS_DEFECTO;
const imprevistos = subtotal * pct / 100;
return { kmMes, listas, faltan: filas.filter(f => f.falta.length), pct, imprevistos, total: subtotal + imprevistos };
}
function pintarPresupuesto() {
if (!moto) return;
if (presuError) {
$('pr-total').textContent = '–';
for (const id of ['pr-barra', 'pr-leyenda', 'pr-km', 'pr-falta', 'pr-falta-pie', 'pr-lista']) $(id).replaceChildren();
$('pr-anio').textContent = 'No se pudo cargar el presupuesto. Recarga la página.';
return;
}
const r = calcularPresupuesto();
pintarAceiteSimulado(r.kmMes.valor);
$('pr-total').textContent = r.listas.length ? pesos(r.total) : '–';
$('pr-anio').textContent = r.listas.length
? `${pesos(r.total * 12)} al año · incluye ${r.listas.length} de ${PIEZAS.length} piezas`
: 'Completa el precio y el intervalo de una pieza para empezar.';
$('pr-km').textContent = r.kmMes.valor ? `Con ${km(r.kmMes.valor)} km al mes, ${r.kmMes.fuente}.`
: 'Escribe en Ajustes cuántos km ruedas al mes para usar los intervalos en km.';
const marcas = [...new Set([...mants, ...Object.values(presuPiezas)].map(x => x.marca).filter(Boolean))].sort();
$('marcas').replaceChildren(...marcas.map(x => { const o = crear('option'); o.value = x; return o; }));
const orden = [...r.listas].sort((a, b) => b.mensual - a.mensual);
const otras = orden.slice(4).reduce((s, f) => s + f.mensual, 0);
const partes = [...orden.slice(0, 4).map((f, i) => [f.pieza, f.mensual, 'seg-' + i]),
['Otras', otras, 'seg-4'], [`Imprevistos ${r.pct}%`, r.imprevistos, 'seg-5']].filter(x => x[1] > 0);
$('pr-barra').replaceChildren(...partes.map(([, valor, clase]) => {
const i = crear('i', clase);
i.style.width = valor / r.total * 100 + '%';
return i;
}));
$('pr-leyenda').replaceChildren(...partes.map(([nombre, valor, clase]) => {
const s = crear('span');
s.append(crear('i', clase), `${nombre} `, crear('b', '', pesos(valor)));
return s;
}));
$('pr-caja-falta').classList.toggle('oculto', !r.faltan.length);
$('pr-falta-pie').textContent = `El total todavía no incluye ${r.faltan.length === 1 ? 'esta pieza' : 'estas ' + r.faltan.length + ' piezas'}, así que necesitas apartar más.`;
$('pr-falta').replaceChildren(...r.faltan.map(f => {
const b = crear('button', 'presu-falta', f.pieza);
b.type = 'button';
if (f.repuesto) b.append(crear('small', 'presu-repuesto', f.repuesto));
b.append(crear('small', '', 'Falta: ' + f.falta.join(' y ')));
b.addEventListener('click', () => abrirPieza(f.pieza));
return b;
}));
const porFecha = [...r.listas].sort((a, b) => (a.fecha ?? '9999').localeCompare(b.fecha ?? '9999'));
$('pr-lista').replaceChildren(...(porFecha.length ? porFecha.map(f => {
const toca = Boolean(f.fecha && f.fecha <= hoy()) || Boolean(f.proxKm && f.proxKm <= kmActual());
const cuando = toca ? 'Ya toca'
: f.fecha ? fechaLocal(f.fecha).toLocaleDateString('es-CO', { month: 'long', year: 'numeric' })
: 'Registra el último cambio para saber cuándo toca';
const b = crear('button', 'presu-fila');
b.type = 'button';
const info = crear('span', 'presu-info');
info.append(crear('b', '', f.pieza),
...(f.repuesto ? [crear('small', 'presu-repuesto', f.repuesto)] : []),
crear('small', toca ? 'toca' : '', cuando + (f.proxKm ? ` · ${km(f.proxKm)} km` : '')),
crear('small', '', `${pesos(f.costo)} ${f.usaCotizado ? 'cotizado' : 'pagado'} el ${fechaLarga(f.costoFecha)}`));
const valor = crear('span', 'presu-mes');
valor.append(crear('b', '', pesos(f.mensual)), crear('small', '', 'al mes'));
b.append(info, valor);
b.addEventListener('click', () => abrirPieza(f.pieza));
return b;
}) : [crear('p', 'vacio', 'Todavía no hay piezas completas.')]));
}
let simKm = null;
const intervaloPresupuesto = () => simKm ? { km: simKm, meses: aceiteCfg?.pref_meses || null } : intervaloAceite();
function mesesDeIntervalo(cadaKm, cadaMeses, kmMes) {
const opciones = [cadaKm && kmMes ? cadaKm / kmMes : null, cadaMeses].filter(Boolean);
return opciones.length ? Math.min(...opciones) : null;
}
const decimal = (n) => n.toFixed(1).replace('.', ',');
function pintarAceiteSimulado(kmMes) {
const actual = intervaloAceite(), iv = intervaloPresupuesto(), f = calcularPieza('Aceite', kmMes);
$('ac-precio').textContent = f.costo
? [f.repuesto, `${pesos(f.costo)} ${f.usaCotizado ? 'cotizado' : 'pagado'} el ${fechaLarga(f.costoFecha)}`].filter(Boolean).join(' · ')
: 'Todavía no tiene precio. Toca «Cotizar».';
$('ac-simulador').classList.toggle('oculto', !iv?.km);
$('ac-acciones').classList.toggle('oculto', !simKm);
$('pr-simulando').classList.toggle('oculto', !simKm);
const nota = $('ac-nota');
nota.className = 'ac-nota';
if (!iv?.km) { nota.textContent = 'Para simular, escribe en la pestaña Moto cada cuántos km cambias el aceite.'; return; }
const fabKm = aceiteCfg.fab_km, control = $('ac-km');
control.min = Math.min(2000, actual.km);
control.max = Math.max(7000, (fabKm ?? 0) + 2000, actual.km);
control.value = iv.km;
control.setAttribute('aria-valuetext', km(iv.km) + ' kilómetros');
$('ac-valor').textContent = km(iv.km) + ' km';
if (simKm) {
$('ac-volver').textContent = `Volver a ${km(actual.km)}`;
$('ac-usar').textContent = `Usar ${km(simKm)} km`;
}
const meses = mesesDeIntervalo(iv.km, iv.meses, kmMes);
const anual = f.costo && meses ? f.costo * 12 / meses : null;
$('ac-meses').textContent = meses ? decimal(meses) + (decimal(meses) === '1,0' ? ' mes' : ' meses') : '–';
$('ac-cambios').textContent = meses ? decimal(12 / meses) : '–';
$('ac-anual').textContent = anual ? pesos(anual) : '–';
const mesesFab = fabKm ? mesesDeIntervalo(fabKm, aceiteCfg.fab_meses, kmMes) : null;
const dif = anual && mesesFab ? (anual - f.costo * 12 / mesesFab) / 12 : null;
if (fabKm && iv.km > fabKm) {
nota.classList.add('alerta');
nota.textContent = `Pasa los ${km(fabKm)} km del fabricante. Ahorrar aquí puede salir caro en el motor.`;
} else if (fabKm && iv.km === fabKm) nota.textContent = 'Es el intervalo del fabricante.';
else if (dif !== null && dif >= 1) nota.textContent = `Cambiarlo antes te cuesta ${pesos(dif)} más al mes que cada ${km(fabKm)} km, lo que dice el fabricante.`;
else nota.textContent = fabKm ? `El fabricante recomienda cada ${km(fabKm)} km.` : '';
}
$('ac-km').addEventListener('input', (e) => {
const v = Number(e.target.value);
simKm = v === intervaloAceite()?.km ? null : v;
$('ac-msg').textContent = '';
pintarPresupuesto();
});
$('ac-volver').addEventListener('click', () => { simKm = null; pintarPresupuesto(); });
$('ac-usar').addEventListener('click', async () => {
const msg = $('ac-msg'), cambio = { pref_km: simKm, modo: 'Mi preferencia' };
$('ac-usar').disabled = true;
const { error } = await db.from('aceite_config').upsert({ moto_id: moto.id, ...cambio });
$('ac-usar').disabled = false;
msg.className = 'mensaje' + (error ? ' error' : '');
if (error) { msg.textContent = 'No se guardó: ' + errorAmable(error); return; }
aceiteCfg = { ...aceiteCfg, ...cambio };
simKm = null;
msg.textContent = 'Guardado ✔ La alerta del tablero también cambió.';
llenarFormAceite();
pintarTablero();
});
const fcotiza = $('form-cotiza');
function totalCotizado(d) {
if (!d.precio_litro || !d.litros) return null;
return Math.round(d.precio_litro * d.litros + (d.filtro ?? 0) + (d.mano_obra ?? 0));
}
function pintarTotalCotizado() {
const total = totalCotizado(leerFormulario(fcotiza));
const { pagado } = calcularPieza('Aceite', null);
$('cotiza-total').textContent = total ? pesos(total) : '–';
const dif = total && pagado ? total - Number(pagado.costo) : 0;
$('cotiza-compara').textContent = !total || !pagado ? ''
: dif === 0 ? 'Cuesta lo mismo que tu último pago.'
: `${pesos(Math.abs(dif))} ${dif < 0 ? 'más barato' : 'más caro'} que tu último pago.`;
}
fcotiza.addEventListener('input', pintarTotalCotizado);
function abrirCotizador() {
fcotiza.reset();
$('msg-cotiza').textContent = '';
const p = presuPiezas['Aceite'] ?? {}, f = calcularPieza('Aceite', null);
for (const campo of ['precio_litro', 'litros', 'filtro', 'mano_obra']) fcotiza[campo].value = aceiteCfg?.[campo] ?? '';
const marca = f.usaCotizado ? p : aceiteCfg ?? {};
for (const campo of ['marca', 'referencia']) fcotiza[campo].value = marca[campo] ?? '';
const instalado = nombreRepuesto(f.pagado);
$('cotiza-ultimo').textContent = [
f.usaCotizado ? `Cotización guardada: ${pesos(f.costo)}.` : '',
f.pagado ? `Último pago: ${instalado ? instalado + ', ' : ''}${pesos(f.pagado.costo)} el ${fechaLarga(f.pagado.fecha)}${f.pagado.nota ? ` (${f.pagado.nota})` : ''}. Si borras los precios, uso ese.` : '',
].filter(Boolean).join(' ');
pintarTotalCotizado();
$('popup-cotiza').showModal();
}
$('btn-cotizar').addEventListener('click', abrirCotizador);
document.querySelectorAll('[data-cerrar-cotiza]').forEach(b => b.addEventListener('click', () => $('popup-cotiza').close()));
fcotiza.addEventListener('submit', async (e) => {
e.preventDefault();
const msg = $('msg-cotiza');
const { marca, referencia, ...partes } = leerFormulario(fcotiza);
const total = totalCotizado(partes);
const sinPrecio = !partes.precio_litro && !partes.filtro && !partes.mano_obra;
if (!enteroOVacio(partes.precio_litro, 1, 9_999_999) || !enteroOVacio(partes.filtro, 0, 9_999_999) || !enteroOVacio(partes.mano_obra, 0, 9_999_999)) {
msg.textContent = 'Escribe los precios sin puntos ni decimales. Ejemplo: 73900.'; return;
}
if (partes.litros != null && !(partes.litros >= 0.1 && partes.litros <= 10)) { msg.textContent = 'Los litros deben estar entre 0,1 y 10.'; return; }
if (!total && !sinPrecio) { msg.textContent = 'Escribe el precio por litro y los litros.'; return; }
$('cotiza-guardar').disabled = true;
let { error } = await db.from('aceite_config').upsert({ moto_id: moto.id, ...partes });
if (!error) ({ error } = await db.from('presupuesto_piezas').upsert({
moto_id: moto.id, pieza: 'Aceite', marca, referencia, costo: total, cotizado_en: total ? hoy() : null }));
$('cotiza-guardar').disabled = false;
if (error) { msg.textContent = 'No se guardó: ' + errorAmable(error); return; }
$('popup-cotiza').close();
await Promise.all([cargarAceite(), cargarPresupuesto()]);
pintarPresupuesto();
});
function elegirVistaMant(vista) {
if (simKm) { simKm = null; pintarPresupuesto(); }
$('ac-msg').textContent = '';
$('mant-historial').classList.toggle('oculto', vista !== 'historial');
$('mant-presupuesto').classList.toggle('oculto', vista !== 'presupuesto');
document.querySelectorAll('[data-vista-mant]').forEach(b => {
b.classList.toggle('activo', b.dataset.vistaMant === vista);
b.setAttribute('aria-pressed', String(b.dataset.vistaMant === vista));
});
}
document.querySelectorAll('[data-vista-mant]').forEach(b => b.addEventListener('click', () => elegirVistaMant(b.dataset.vistaMant)));
const fpieza = $('form-pieza');
let piezaAbierta = null;
function abrirPieza(pieza) {
if (pieza === 'Aceite') { abrirCotizador(); return; }
piezaAbierta = pieza;
fpieza.reset();
$('msg-pieza').textContent = '';
const p = presuPiezas[pieza] ?? {}, f = calcularPieza(pieza, kmMesPresupuesto().valor);
$('popup-pieza-titulo').textContent = pieza;
$('pieza-ayuda').textContent = AYUDA_PIEZA[pieza] ?? 'El repuesto con mano de obra.';
fpieza.costo.value = f.usaCotizado ? Number(p.costo) : '';
for (const campo of ['marca', 'referencia']) fpieza[campo].value = f.vieja ? '' : p[campo] ?? '';
fpieza.referencia.placeholder = EJEMPLO_REFERENCIA[pieza] ?? 'N.º de parte';
const instalado = nombreRepuesto(f.pagado);
$('pieza-ultimo').textContent = f.pagado
? `Último pago: ${instalado ? instalado + ', ' : ''}${pesos(f.pagado.costo)} el ${fechaLarga(f.pagado.fecha)}. Si dejas el precio vacío, uso ese.` : '';
for (const campo of ['cada_km', 'cada_meses', 'cada_cambios']) fpieza[campo].value = p[campo] ?? '';
$('pieza-campo-cambios').classList.toggle('oculto', pieza !== 'Filtro de aire');
$('pieza-dura').textContent = f.dura ? `Según tu historial te dura ${km(f.dura)} km. Si lo dejas vacío, uso ese dato.`
: 'Si llenas varios, cuenta lo que llegue primero.';
$('popup-pieza').showModal();
}
document.querySelectorAll('[data-cerrar-pieza]').forEach(b => b.addEventListener('click', () => $('popup-pieza').close()));
const enteroOVacio = (v, min, max) => v == null || (Number.isInteger(v) && v >= min && v <= max);
fpieza.addEventListener('submit', async (e) => {
e.preventDefault();
const msg = $('msg-pieza');
const d = leerFormulario(fpieza);
if (!enteroOVacio(d.costo, 1, 99_999_999)) { msg.textContent = 'Escribe el precio sin puntos ni decimales. Ejemplo: 250000.'; return; }
if (!enteroOVacio(d.cada_km, 500, 100000)) { msg.textContent = 'Los km deben estar entre 500 y 100.000.'; return; }
if (!enteroOVacio(d.cada_meses, 1, 120)) { msg.textContent = 'Los meses deben estar entre 1 y 120.'; return; }
if (!enteroOVacio(d.cada_cambios, 1, 20)) { msg.textContent = 'Los cambios de aceite deben estar entre 1 y 20.'; return; }
const antes = presuPiezas[piezaAbierta];
const mismoPrecio = antes?.costo && Number(antes.costo) === d.costo;
const fila = { moto_id: moto.id, pieza: piezaAbierta, ...d,
cotizado_en: d.costo ? (mismoPrecio ? antes.cotizado_en : hoy()) : null };
$('pieza-guardar').disabled = true;
const { error } = await db.from('presupuesto_piezas').upsert(fila);
$('pieza-guardar').disabled = false;
if (error) { msg.textContent = 'No se guardó: ' + errorAmable(error); return; }
$('popup-pieza').close();
await cargarPresupuesto();
});
const fajustes = $('form-ajustes');
$('btn-pr-ajustes').addEventListener('click', () => {
fajustes.reset();
$('msg-ajustes').textContent = '';
fajustes.imprevistos_pct.value = presuCfg?.imprevistos_pct ?? IMPREVISTOS_DEFECTO;
fajustes.km_mes.value = presuCfg?.km_mes ?? '';
const auto = kmMesPresupuesto(true);
$('ajustes-km').textContent = auto.valor ? `Si lo dejas vacío uso ${km(auto.valor)} km, ${auto.fuente}.`
: 'Con un mes de registros lo calculo solo.';
$('popup-ajustes').showModal();
});
document.querySelectorAll('[data-cerrar-ajustes]').forEach(b => b.addEventListener('click', () => $('popup-ajustes').close()));
fajustes.addEventListener('submit', async (e) => {
e.preventDefault();
const msg = $('msg-ajustes');
const d = leerFormulario(fajustes);
d.imprevistos_pct ??= 0;
if (!enteroOVacio(d.imprevistos_pct, 0, 50)) { msg.textContent = 'Los imprevistos deben estar entre 0 y 50%.'; return; }
if (!enteroOVacio(d.km_mes, 1, 20000)) { msg.textContent = 'Los km al mes deben estar entre 1 y 20.000.'; return; }
$('ajustes-guardar').disabled = true;
const { error } = await db.from('presupuesto_config').upsert({ moto_id: moto.id, ...d });
$('ajustes-guardar').disabled = false;
if (error) { msg.textContent = 'No se guardó: ' + errorAmable(error); return; }
$('popup-ajustes').close();
await cargarPresupuesto();
});
let periodo = 'mes';
const diaSiguiente = (s) => { const d = fechaLocal(s); d.setDate(d.getDate() + 1); return d.toLocaleDateString('en-CA'); };
function rangoPeriodo(p, campoDesde, campoHasta) {
const h = hoy();
if (p === 'mes') return { desde: diaSiguiente(masMeses(h, -1)), hasta: h };
if (p === 'anio') return { desde: diaSiguiente(masMeses(h, -12)), hasta: h };
if (p === 'todo') return { desde: null, hasta: h };
return { desde: campoDesde.value || null, hasta: campoHasta.value || h };
}
const rangoGastos = () => rangoPeriodo(periodo, $('gt-desde'), $('gt-hasta'));
function movimientos() {
const lista = [];
for (const t of tanqueos) {
lista.push({ fecha: t.fecha, categoria: 'Gasolina', titulo: 'Gasolina ' + t.tipo_gasolina.toLowerCase(),
detalle: [t.estacion, Number(t.galones).toFixed(2).replace('.', ',') + ' gal',
t.aditivo ? 'con aditivo' : ''].filter(Boolean).join(' · '),
valor: Number(t.precio_total) + Number(t.aditivo_valor) });
}
for (const m of mants) {
const lavado = m.tipo === 'Lavado';
lista.push({ fecha: m.fecha, categoria: lavado ? 'Lavadas' : 'Mantenimiento',
titulo: lavado ? 'Lavada' : m.tipo + (m.posicion ? ' · ' + m.posicion : ''),
detalle: [m.taller, Number(m.propina) ? 'propina ' + pesos(m.propina) : ''].filter(Boolean).join(' · '),
valor: Number(m.costo) });
}
for (const r of docs.soat) lista.push({ fecha: r.desde, categoria: 'SOAT', titulo: 'SOAT', detalle: r.aseguradora, valor: Number(r.valor) });
for (const r of docs.tecnomecanica) lista.push({ fecha: r.fecha, categoria: 'Tecnomecánica', titulo: 'Tecnomecánica', detalle: r.cda, valor: Number(r.valor) });
for (const r of docs.impuesto) lista.push({ fecha: r.fecha, categoria: 'Impuesto', titulo: 'Impuesto vehicular', detalle: 'Año gravable ' + r.anio, valor: Number(r.valor) });
for (const o of otros) lista.push({ fecha: o.fecha, categoria: o.categoria, titulo: o.categoria, detalle: detalleOtro(o), valor: Number(o.valor) });
return lista;
}
const CATEGORIAS = ['Gasolina', 'Mantenimiento', 'Lavadas', 'SOAT', 'Tecnomecánica', 'Impuesto',
'Parqueadero mensual', 'Parqueadero ocasional', 'Aire'];
function lecturasDelPeriodo(desde, hasta) {
const regs = registrosKm().filter(r => r.fecha <= hasta).sort((a, b) => a.km - b.km || a.fecha.localeCompare(b.fecha));
const antes = regs.filter(r => desde && r.fecha < desde), dentro = regs.filter(r => !desde || r.fecha >= desde);
if (!dentro.length) return null;
return { inicio: antes.at(-1) ?? dentro[0], fin: regs.at(-1) };
}
function kmEnPeriodo(desde, hasta) {
const l = lecturasDelPeriodo(desde, hasta);
return l && l.fin.km - l.inicio.km;
}
function filaCategoria(texto, nota, valor, parte) {
const fila = crear('div', 'categoria');
const nombre = crear('span', '', texto + ' ');
nombre.append(crear('small', '', nota));
const barra = crear('div', 'cat-barra');
const relleno = crear('i');
relleno.style.width = (parte * 100) + '%';
barra.append(relleno);
fila.append(nombre, crear('b', '', pesos(valor)), barra);
return fila;
}
function pintarGastos() {
if (!moto) return;
pintarMeses();
let { desde, hasta } = rangoGastos();
if (desde && desde > hasta) {
$('gt-rango').textContent = 'La fecha «desde» debe ser anterior a «hasta».';
return;
}
const todos = movimientos();
if (!desde) desde = todos.map(g => g.fecha).sort()[0] ?? null;
const delPeriodo = todos.filter(g => (!desde || g.fecha >= desde) && g.fecha <= hasta)
.sort((a, b) => b.fecha.localeCompare(a.fecha));
const total = delPeriodo.reduce((s, g) => s + g.valor, 0);
$('gt-rango').textContent = desde ? `Del ${fechaLarga(desde)} al ${fechaLarga(hasta)}` : 'Aún no hay gastos registrados';
const dias = desde ? Math.round((fechaLocal(hasta) - fechaLocal(desde)) / 86400000) + 1 : 0;
const meses = dias / 30.4;
$('gt-total').textContent = pesos(total);
$('gt-total-pie').textContent = plural(delPeriodo.length, 'movimiento');
$('gt-mes').textContent = dias >= 28 && total ? pesos(total / meses) : '–';
$('gt-mes-pie').textContent = dias >= 28 ? `En ${meses.toFixed(1).replace('.', ',')} meses` : 'Elige un periodo de un mes o más';
const kms = desde ? kmEnPeriodo(desde, hasta) : null;
$('gt-km').textContent = kms ? km(kms) : '–';
$('gt-km-pie').textContent = kms ? 'Según tus registros de km' : 'Faltan registros de km en el periodo';
$('gt-costo-km').textContent = kms && total ? pesos(total / kms) : '–';
$('gt-costo-km-pie').textContent = kms && total ? 'Todos los gastos ÷ km' : 'Necesita gastos y km';
const porCat = CATEGORIAS.map(c => ({ c, valor: delPeriodo.filter(g => g.categoria === c).reduce((s, g) => s + g.valor, 0) }))
.filter(x => x.valor > 0).sort((a, b) => b.valor - a.valor);
const mayor = porCat[0]?.valor ?? 1;
$('gt-categorias').replaceChildren(...(porCat.length
? porCat.map(x => filaCategoria(x.c, Math.round(x.valor / total * 100) + ' %', x.valor, x.valor / mayor))
: [crear('p', 'vacio', 'Sin gastos en este periodo.')]));
$('gt-contador').textContent = delPeriodo.length ? plural(delPeriodo.length, 'registro') : '';
paginar('gt-lista', (delPeriodo.length ? delPeriodo.map(g => {
const fila = crear('div', 'movimiento');
const info = crear('div');
info.append(crear('div', '', g.titulo),
crear('div', 'meta', [fechaLarga(g.fecha), g.categoria === 'Mantenimiento' ? 'Mantenimiento' : '', g.detalle]
.filter(Boolean).join(' · ')));
fila.append(info, crear('b', '', pesos(g.valor)));
return fila;
}) : [crear('p', 'vacio', 'Sin movimientos en este periodo.')]));
}
function elegirPeriodo(nuevo, repintar = true) {
if (nuevo === 'rango' && !$('gt-desde').value) {
const r = rangoGastos();
$('gt-desde').value = r.desde ?? '';
$('gt-hasta').value = r.hasta;
}
periodo = nuevo;
aPrimeraPagina('gt-lista');
document.querySelectorAll('[data-periodo]').forEach(b => b.classList.toggle('activo', b.dataset.periodo === nuevo));
$('gt-fechas').classList.toggle('oculto', nuevo !== 'rango');
if (repintar) pintarGastos();
}
document.querySelectorAll('[data-periodo]').forEach(b => b.addEventListener('click', () => elegirPeriodo(b.dataset.periodo)));
$('gt-desde').addEventListener('change', () => { aPrimeraPagina('gt-lista'); pintarGastos(); });
$('gt-hasta').addEventListener('change', () => { aPrimeraPagina('gt-lista'); pintarGastos(); });
$('gt-hasta').max = $('gt-desde').max = hoy();
const CADA_MES = ['Gasolina', 'Lavadas', 'Parqueadero mensual', 'Parqueadero ocasional', 'Aire'];
let mesGt = null;
const sumaValor = (gastos) => gastos.reduce((s, g) => s + g.valor, 0);
const nombreMes = (m) => MESES[Number(m.slice(5)) - 1] + ' de ' + m.slice(0, 4);
const sumarMes = (m, n) => masMeses(m + '-01', n).slice(0, 7);
function gastosPorMes() {
const h = hoy();
const meses = new Map([[h.slice(0, 7), []]]);
for (const g of movimientos()) {
if (g.fecha > h) continue;
const m = g.fecha.slice(0, 7);
if (!meses.has(m)) meses.set(m, []);
meses.get(m).push(g);
}
return [...meses].sort(([a], [b]) => a.localeCompare(b)).map(([mes, gastos]) => {
const total = sumaValor(gastos), cada = sumaValor(gastos.filter(g => CADA_MES.includes(g.categoria)));
return { mes, gastos, cada, ocasional: total - cada, total };
});
}
function mesNormal(meses) {
const primera = tanqueos.map(t => t.fecha).sort()[0], actual = hoy().slice(0, 7);
if (!primera) return { n: 0, desde: null };
let desde = primera.slice(8) <= '07' ? primera.slice(0, 7) : sumarMes(primera.slice(0, 7), 1);
if (desde >= actual) return { n: 0, desde };
if (desde < sumarMes(actual, -12)) desde = sumarMes(actual, -12);
const n = mesesEntre(desde + '-01', actual + '-01');
return { n, desde, valor: meses.filter(m => m.mes >= desde && m.mes < actual).reduce((s, m) => s + m.cada, 0) / n };
}
function pintarMeses() {
const meses = gastosPorMes(), actual = hoy().slice(0, 7);
let i = meses.findIndex(m => m.mes === mesGt);
if (i < 0) i = meses.length - 1;
const v = meses[i];
$('gm-mes').textContent = nombreMes(v.mes);
$('gm-antes').disabled = i === 0;
$('gm-despues').disabled = i === meses.length - 1;
$('gm-antes').onclick = () => elegirMes(meses[i - 1].mes);
$('gm-despues').onclick = () => elegirMes(meses[i + 1].mes);
$('gm-ver').onclick = () => verMovimientosDe(v.mes);
$('gm-total').textContent = pesos(v.total);
$('gm-pie').textContent = plural(v.gastos.length, 'movimiento')
+ (v.mes === actual ? ` hasta hoy, ${fechaLarga(hoy())}. El mes no ha terminado.` : ' en el mes.');
$('gm-ver').classList.toggle('oculto', !v.gastos.length);
const porCat = CATEGORIAS.map(c => {
const suyos = v.gastos.filter(g => g.categoria === c);
return { c, n: suyos.length, valor: sumaValor(suyos) };
}).filter(x => x.valor > 0).sort((a, b) => b.valor - a.valor);
const grupo = (titulo, lista, subtotal) => {
if (!lista.length) return [];
const cabeza = crear('h3', 'mes-grupo', titulo), filas = crear('div', 'categorias');
cabeza.append(crear('b', '', pesos(subtotal)));
filas.append(...lista.map(x => filaCategoria(x.c, plural(x.n, 'pago'), x.valor, x.valor / porCat[0].valor)));
return [cabeza, filas];
};
$('gm-grupos').replaceChildren(
...grupo('Cada mes', porCat.filter(x => CADA_MES.includes(x.c)), v.cada),
...grupo('De vez en cuando', porCat.filter(x => !CADA_MES.includes(x.c)), v.ocasional));
const normal = mesNormal(meses), haceUnAnio = sumarMes(actual, -11);
$('gm-normal').textContent = normal.n ? pesos(normal.valor) : '–';
$('gm-normal-pie').textContent = normal.n === 1 ? `según ${nombreMes(normal.desde).toLowerCase()}`
: normal.n ? `promedio de ${normal.n} meses completos`
: normal.desde ? `sale cuando termine ${nombreMes(normal.desde).toLowerCase()}`
: 'sale con tus tanqueadas';
$('gm-ocasional').textContent = pesos(meses.filter(m => m.mes >= haceUnAnio).reduce((s, m) => s + m.ocasional, 0));
$('gm-tabla').replaceChildren(tablaAnalisis(['Mes', 'Cada mes', 'De vez en cuando', 'Total'], meses.slice(-13).reverse().map(m => {
const b = crear('button', 'mes-boton', mesCorto(m.mes).replace(' de ', ' '));
b.type = 'button';
if (m === v) b.setAttribute('aria-current', 'true');
if (m.mes === actual) b.append(crear('small', '', 'en curso'));
b.addEventListener('click', () => elegirMes(m.mes));
return [b, pesos(m.cada), pesos(m.ocasional), pesos(m.total)];
})));
}
function elegirMes(m) {
mesGt = m;
pintarMeses();
}
function elegirVistaGt(vista) {
$('gt-periodo').classList.toggle('oculto', vista !== 'periodo');
$('gt-meses').classList.toggle('oculto', vista !== 'meses');
document.querySelectorAll('[data-vista-gt]').forEach(b => {
b.classList.toggle('activo', b.dataset.vistaGt === vista);
b.setAttribute('aria-pressed', String(b.dataset.vistaGt === vista));
});
}
document.querySelectorAll('[data-vista-gt]').forEach(b => b.addEventListener('click', () => elegirVistaGt(b.dataset.vistaGt)));
function verMovimientosDe(m) {
const [a, n] = m.split('-').map(Number);
const ultimoDia = new Date(a, n, 0).toLocaleDateString('en-CA');
$('gt-desde').value = m + '-01';
$('gt-hasta').value = ultimoDia > hoy() ? hoy() : ultimoDia;
elegirPeriodo('rango');
elegirVistaGt('periodo');
}
async function cargarOtros() {
const { data, error } = await db
.from('otros_gastos')
.select('*, perfiles(nombre)')
.eq('moto_id', moto.id)
.order('fecha', { ascending: false })
.order('creado_en', { ascending: false });
if (error) errorAmable(error);
otros = data ?? [];
pintarOtros();
}
const detalleOtro = (o) => [o.lugar, o.hasta ? 'cubre hasta ' + fechaLarga(o.hasta) : '', o.nota].filter(Boolean).join(' · ');
function pintarOtros() {
const mensual = otros.filter(o => o.categoria === 'Parqueadero mensual' && o.hasta)
.sort((a, b) => b.hasta.localeCompare(a.hasta))[0];
const estado = $('og-mensualidad');
if (!mensual) {
estado.className = 'sub';
estado.textContent = 'Sin mensualidad registrada.';
} else {
const d = diasHasta(mensual.hasta), donde = mensual.lugar ? ` (${mensual.lugar})` : '';
estado.className = 'sub' + (d < 0 ? ' vencido' : d <= 5 ? ' aviso' : '');
estado.textContent = d < 0 ? `La mensualidad${donde} venció el ${fechaLarga(mensual.hasta)}.`
: d <= 5 ? `La mensualidad${donde} vence en ${plural(d, 'día')} (${fechaLarga(mensual.hasta)}).`
: `Mensualidad${donde} al día hasta el ${fechaLarga(mensual.hasta)}.`;
}
const filas = otros.map(o => {
const fila = crear('div', 'movimiento');
const info = crear('div');
info.append(crear('div', '', o.categoria),
crear('div', 'meta', [fechaLarga(o.fecha), detalleOtro(o), 'registró ' + (o.perfiles?.nombre ?? '?')].filter(Boolean).join(' · ')));
const valores = crear('div', 'movimiento-valor');
const btn = crear('button', 'btn-borrar', 'Borrar');
btn.type = 'button';
btn.addEventListener('click', () => borrarOtro(o));
valores.append(crear('b', '', Number(o.valor) ? pesos(o.valor) : 'Gratis'), btn);
fila.append(info, valores);
return fila;
});
paginar('og-lista', (filas.length ? filas
: [crear('p', 'vacio', 'Sin registros. Usa los botones de arriba cuando pagues parqueadero o le eches aire.')]));
const lugares = [...new Set(otros.map(o => o.lugar).filter(Boolean))];
$('og-lugares').replaceChildren(...lugares.map(l => { const op = document.createElement('option'); op.value = l; return op; }));
pintarGastos();
}
async function borrarOtro(o) {
if (!confirm(`¿Borrar «${o.categoria}» del ${fechaLarga(o.fecha)}? No se puede deshacer.`)) return;
const { error } = await db.from('otros_gastos').delete().eq('id', o.id);
if (error) alert('No se borró: ' + errorAmable(error));
await cargarOtros();
}
const popupOtro = $('popup-otro');
const fotro = $('form-otro');
let categoriaOtro = null;
const AYUDA_OTRO = {
'Parqueadero mensual': 'La mensualidad cuenta completa en Gastos el día que la pagas.',
'Parqueadero ocasional': 'Cuando sales y pagas por horas o por día.',
'Aire': 'Si fue gratis, deja el valor en 0: igual sirve para saber cada cuánto lo revisas.',
};
function abrirOtro(categoria) {
categoriaOtro = categoria;
fotro.reset();
$('msg-otro').textContent = '';
$('popup-otro-titulo').textContent = categoria === 'Aire' ? 'Le eché aire' : 'Pagué ' + categoria.toLowerCase();
$('og-ayuda').textContent = AYUDA_OTRO[categoria];
const mensual = categoria === 'Parqueadero mensual';
$('og-campo-hasta').classList.toggle('oculto', !mensual);
const ultimo = otros.find(o => o.categoria === categoria);
fotro.fecha.value = hoy();
fotro.fecha.max = hoy();
fotro.valor.value = ultimo ? Number(ultimo.valor) : (categoria === 'Aire' ? 0 : '');
fotro.lugar.value = ultimo?.lugar ?? '';
if (mensual) fotro.hasta.value = masMeses(hoy(), 1);
popupOtro.showModal();
}
document.querySelectorAll('[data-otro]').forEach(b => b.addEventListener('click', () => abrirOtro(b.dataset.otro)));
popupOtro.querySelectorAll('[data-cerrar-otro]').forEach(b => b.addEventListener('click', () => popupOtro.close()));
fotro.fecha.addEventListener('change', () => {
if (categoriaOtro === 'Parqueadero mensual' && fotro.fecha.value) fotro.hasta.value = masMeses(fotro.fecha.value, 1);
});
fotro.addEventListener('submit', async (e) => {
e.preventDefault();
const msg = $('msg-otro');
const d = leerFormulario(fotro);
if (categoriaOtro !== 'Parqueadero mensual') d.hasta = null;
if (d.valor == null || !Number.isFinite(d.valor) || d.valor < 0) { msg.textContent = 'Escribe el valor (0 si fue gratis).'; return; }
if (!d.fecha) { msg.textContent = 'Escribe la fecha de pago.'; return; }
if (d.fecha > hoy()) { msg.textContent = 'La fecha no puede ser futura.'; return; }
if (categoriaOtro === 'Parqueadero mensual' && !(d.hasta > d.fecha)) { msg.textContent = '«Cubre hasta» debe ser después de la fecha de pago.'; return; }
$('otro-guardar').disabled = true;
const { error } = await db.from('otros_gastos').insert({ moto_id: moto.id, categoria: categoriaOtro, ...d });
$('otro-guardar').disabled = false;
if (error) { msg.textContent = 'No se guardó: ' + errorAmable(error); return; }
popupOtro.close();
await cargarOtros();
});
function elegirPeriodoTq(nuevo, repintar = true) {
if (nuevo === 'rango' && !$('tq-desde').value) {
const r = rangoPeriodo(periodoTq, $('tq-desde'), $('tq-hasta'));
$('tq-desde').value = r.desde ?? (tanqueos[0]?.fecha ?? '');
$('tq-hasta').value = r.hasta;
}
periodoTq = nuevo;
aPrimeraPagina('lista');
document.querySelectorAll('[data-periodo-tq]').forEach(b => b.classList.toggle('activo', b.dataset.periodoTq === nuevo));
$('tq-fechas').classList.toggle('oculto', nuevo !== 'rango');
if (repintar) pintarLista();
}
document.querySelectorAll('[data-periodo-tq]').forEach(b => b.addEventListener('click', () => elegirPeriodoTq(b.dataset.periodoTq)));
$('tq-desde').addEventListener('change', () => { aPrimeraPagina('lista'); pintarLista(); });
$('tq-hasta').addEventListener('change', () => { aPrimeraPagina('lista'); pintarLista(); });
$('tq-hasta').max = $('tq-desde').max = hoy();
const huellasDe = (direcciones) => [...new Set(direcciones.filter(d => d?.includes('?v=')))].sort().join(' ');
const huellasActuales = huellasDe([...document.querySelectorAll('[src], [href]')]
.map(el => el.getAttribute('src') ?? el.getAttribute('href')));
let ultimaRevision = 0;
async function revisarVersion() {
if (!huellasActuales || Date.now() - ultimaRevision < 60_000) return;
ultimaRevision = Date.now();
try {
const resp = await fetch(location.href.split('#')[0], { cache: 'reload' });
if (!resp.ok) return;
const html = await resp.text();
const nuevas = huellasDe([...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(m => m[1]));
if (nuevas && nuevas !== huellasActuales) $('aviso-version').classList.remove('oculto');
} catch {
}
}
$('btn-actualizar').addEventListener('click', () => location.reload());
setTimeout(revisarVersion, 3000);
document.addEventListener('visibilitychange', () => {
if (document.visibilityState === 'visible') revisarVersion();
});
