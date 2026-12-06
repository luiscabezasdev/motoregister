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
function mostrar(vista) {
for (const v of ['login', 'moto', 'tanqueos', 'documentos']) {
$('vista-' + v).classList.toggle('oculto', v !== vista);
}
document.querySelectorAll('#pestanas button').forEach(b =>
b.classList.toggle('activa', b.dataset.vista === vista));
}
document.querySelectorAll('#pestanas button').forEach(b =>
b.addEventListener('click', () => mostrar(b.dataset.vista)));
$('form-login').addEventListener('submit', async (e) => {
e.preventDefault();
$('msg-login').className = 'mensaje';
$('msg-login').textContent = 'Entrando…';
const { error } = await db.auth.signInWithPassword({
email: $('correo').value.trim(),
password: $('clave').value,
});
$('clave').value = '';
if (error) {
$('msg-login').className = 'mensaje error';
$('msg-login').textContent = 'Correo o contraseña incorrectos.';
}
});
$('btn-salir').addEventListener('click', () => db.auth.signOut({ scope: 'global' }));
db.auth.onAuthStateChange((_evento, sesion) => {
setTimeout(() => sesion ? iniciarApp(sesion.user) : salirApp(), 0);
});
function salirApp() {
moto = null;
tanqueos = [];
lecturas = [];
docs = { soat: [], tecnomecanica: [], impuesto: [] };
ahorro = {};
if ($('popup-doc').open) $('popup-doc').close();
for (const f of ['form-soat', 'form-tecnomecanica', 'form-impuesto']) $(f).reset();
if ($('popup-km').open) $('popup-km').close();
for (const f of ['form-km', 'form-moto', 'form-login']) $(f).reset();
for (const id of ['lista', 'estaciones', 'digitos', 'moto-chips', 'km-mes', 'km-hace', 'rend-pie',
'contador-tanqueos', 'p-gasto', 'p-rend', 'p-km', 'p-ult',
'msg-moto', 'msg-login', 'saludo', 'ahorro-tarjetas', 'ahorro-total',
'lista-soat', 'lista-tecnomecanica', 'lista-impuesto']) {
$(id).replaceChildren();
}
for (const k of ['k-gasto', 'k-rend', 'k-km', 'k-ult']) $(k).textContent = '–';
$('g-rend').textContent = 'Sin datos aún';
$('tablero').classList.add('oculto');
$('btn-salir').classList.add('oculto');
$('pestanas').classList.add('oculto');
mostrar('login');
}
async function iniciarApp(usuario) {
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
mostrar('moto');
return;
}
llenarFormMoto();
$('pestanas').classList.remove('oculto');
mostrar('tanqueos');
await Promise.all([cargarLecturas(), cargarDocumentos()]);
cargarTanqueos();
}
function llenarFormMoto() {
const f = $('form-moto');
$('titulo-moto').textContent = 'Tu moto';
$('campo-companero').classList.add('oculto');
for (const campo of ['marca', 'modelo', 'cilindraje', 'estado', 'placa', 'km_inicial', 'fecha_compra']) {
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
const est = [...new Set(tanqueos.map(t => t.estacion).filter(Boolean))];
$('estaciones').replaceChildren(...est.map(e => { const o = document.createElement('option'); o.value = e; return o; }));
}
function calcularRendimientos(lista) {
let kmUltimoLleno = null, galonesAcum = 0;
for (const t of lista) {
t.rendimiento = null;
galonesAcum += Number(t.galones);
if (t.tanque_lleno) {
if (kmUltimoLleno !== null) {
t.rendimiento = (t.kilometraje - kmUltimoLleno) / galonesAcum;
t.kmTramo = t.kilometraje - kmUltimoLleno;
t.galTramo = galonesAcum;
}
kmUltimoLleno = t.kilometraje;
galonesAcum = 0;
}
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
const casillas = String(Math.round(kmActual())).padStart(6, '0').split('').map(d => crear('span', '', d));
$('digitos').replaceChildren(...casillas, crear('span', 'unidad', 'km'));
const nombre = [moto.marca, moto.modelo].filter(Boolean).join(' ')
+ (moto.cilindraje ? ` · ${moto.cilindraje} cc` : '');
const chips = [crear('span', 'chip', nombre)];
if (moto.placa) chips.push(crear('span', 'chip placa', moto.placa));
$('moto-chips').replaceChildren(...chips);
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
$('rend-etiqueta').textContent = promedio ? 'Calculado' : 'Pendiente';
$('rend-etiqueta').classList.toggle('ok', !!promedio);
$('ind-rend').classList.toggle('ok', !!promedio);
$('rend-pie').textContent = promedio
? 'Promedio de ' + plural(tramos.length, 'tramo') + ' de tanque lleno a tanque lleno.'
: faltaParaRendimiento() + ' para calcular tus km/galón.';
$('btn-ir-tanqueo').classList.toggle('oculto', !!promedio);
$('tablero').classList.remove('oculto');
}
$('btn-ir-tanqueo').addEventListener('click', () => {
$('btn-km').click();
$('km-tanquee').checked = true;
alternarTanqueo();
});
function pintarLista() {
const lista = $('lista');
$('contador-tanqueos').textContent = plural(tanqueos.length, 'registro');
if (!tanqueos.length) {
lista.replaceChildren(crear('p', 'vacio', 'Aún no hay tanqueadas. Regístralas con «Actualizar kilometraje» marcando «Tanqueé hoy».'));
return;
}
const tarjetas = [...tanqueos].reverse().map(t => {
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
lista.replaceChildren(...tarjetas);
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
if (!tanquee && valor === minimo) { msg.textContent = 'Ese kilometraje ya está registrado.'; return; }
if (tanquee && !(Number(fk.precio_galon.value) >= 1000 && Number(fk.precio_total.value) > 0)) {
msg.textContent = 'Escribe el precio del galón y el total tanqueado.'; return;
}
if (tanquee && fk.aditivo.checked && !(Number(fk.aditivo_valor.value || 0) >= 0)) {
msg.textContent = 'El valor del aditivo no puede ser negativo.'; return;
}
$('km-guardar').disabled = true;
msg.textContent = '';
const { error } = tanquee
? await db.from('tanqueos').insert({
moto_id: moto.id,
fecha,
kilometraje: valor,
tipo_gasolina: fk.tipo_gasolina.value,
estacion: fk.estacion.value.trim() || null,
precio_galon: Number(fk.precio_galon.value),
precio_total: Number(fk.precio_total.value),
tanque_lleno: fk.tanque_lleno.checked,
aditivo: fk.aditivo.checked,
aditivo_marca: fk.aditivo.checked ? (fk.aditivo_marca.value.trim() || null) : null,
aditivo_valor: fk.aditivo.checked ? Number(fk.aditivo_valor.value || 0) : 0,
})
: await db.from('lecturas_km').insert({ moto_id: moto.id, fecha, kilometraje: valor });
$('km-guardar').disabled = false;
if (error) { msg.textContent = 'No se guardó: ' + errorAmable(error); return; }
popup.close();
await cargarLecturas();
cargarTanqueos();
});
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
total += p.faltante > 0 && p.aportes > 0 ? p.necesario : p.sigMensual;
return card;
});
$('ahorro-tarjetas').replaceChildren(...tarjetas);
$('ahorro-total').textContent = total ? pesos(total) : '—';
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
lineas = [`Pagado el ${fechaLarga(r.fecha)} · ${r.canal}`,
[r.avaluo ? 'avalúo ' + pesos(r.avaluo) : '', r.tarifa ? String(r.tarifa).replace('.', ',') + ' %' : '',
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
const lista = $('lista-' + tipo);
lista.replaceChildren(...(docs[tipo].length ? docs[tipo].map(r => tarjeta(tipo, r))
: [crear('p', 'vacio', `Sin registros. Toca «+ Registrar» cuando ${tipo === 'impuesto' ? 'pagues' : 'compres o renueves'}.`)]));
}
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
f.semaforizacion.value = TARIFAS.semaforizacion;
if (ultimo) { f.avaluo.value = ultimo.avaluo ?? ''; f.canal.value = ultimo.canal; }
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
fi.valor.value = Number(fi.impuesto.value) + Number(fi.semaforizacion.value || 0) - Number(fi.descuento.value || 0);
}
}
for (const n of ['avaluo', 'tarifa', 'impuesto', 'semaforizacion', 'descuento']) {
fi[n].addEventListener('input', () => calcularImpuesto(n === 'avaluo' || n === 'tarifa'));
}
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
for (const c of ['avaluo', 'semaforizacion', 'descuento']) if (d[c] != null && !montoOk(d[c])) return 'Los valores no pueden ser negativos.';
}
if (!montoOk(d.valor)) return 'Escribe el valor pagado.';
return null;
}
$('doc-guardar').addEventListener('click', async () => {
const datos = leerFormulario($('form-' + tipoDoc));
const problema = validarDocumento(tipoDoc, datos);
if (problema) { $('msg-doc').textContent = problema; return; }
if (tipoDoc === 'impuesto') {
datos.semaforizacion ??= 0;
datos.descuento ??= 0;
}
$('doc-guardar').disabled = true;
const { error } = await db.from(TABLA_DOC[tipoDoc]).insert({ moto_id: moto.id, ...datos });
$('doc-guardar').disabled = false;
if (error) { $('msg-doc').textContent = 'No se guardó: ' + errorAmable(error); return; }
popupDoc.close();
await cargarDocumentos();
pintarTablero();
});
