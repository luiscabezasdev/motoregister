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
for (const v of ['login', 'moto', 'tanqueos']) {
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
if ($('popup-km').open) $('popup-km').close();
for (const f of ['form-km', 'form-moto', 'form-login']) $(f).reset();
for (const id of ['lista', 'estaciones', 'digitos', 'moto-chips', 'km-mes', 'km-hace', 'rend-pie',
'contador-tanqueos', 'p-gasto', 'p-rend', 'p-km', 'p-ult',
'msg-moto', 'msg-login', 'saludo']) {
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
await cargarLecturas();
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
