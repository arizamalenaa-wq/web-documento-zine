const paginas = ['home', 'shop', 'work', 'about', 'contact'];
const gris = document.querySelector('.gris');
const zine = document.querySelector('.zine');
const partes = [...document.querySelectorAll('.zine [data-note]')];
const fotos = [...document.querySelectorAll('.zine img:not([data-clara]), .proyecto img:not([data-clara])')];
const entrevistas = document.querySelector('.entrevistas');
const datos = document.querySelector('.datos');
const datoTipo = document.getElementById('dato-tipo');
const datoSection = document.getElementById('dato-section');
const datoNote = document.getElementById('dato-note');
const marca = document.querySelector('.marca');
const textosFijos = document.querySelectorAll('.marca, .datos dt, .datos dd, .menu a, .idioma, .trabajos a');

const movimiento = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
const RECORRIDO = .85, DEMORA = .35; // en altos del gris, igual que --recorrido y --demora en estilo.css
const sinAnimacionPorScroll = !CSS.supports('animation-timeline: scroll()');
let actual = null;

/* ---------- idioma ----------
   el español está en index.html y el inglés en ingles.js. El menú no se traduce */
let idioma = 'es';
try { idioma = localStorage.getItem('idioma') === 'en' ? 'en' : 'es'; } catch {}
const botonIdioma = document.querySelector('.idioma');
const t = texto => (idioma === 'en' && typeof INGLES !== 'undefined' && INGLES[texto]) || texto;
const normal = texto => texto.replace(/\s+/g, ' ').trim();

// cada texto e imagen guarda su versión en español, para poder volver
const textos = [];
const recorrido = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
while (recorrido.nextNode()) {
  const nodo = recorrido.currentNode;
  if (normal(nodo.data) && !nodo.parentElement.closest('.menu, .idioma, .marca, script')) textos.push([nodo, nodo.data]);
}
const atributos = [...document.querySelectorAll('main [alt], main [aria-label], footer [alt]')]
  .flatMap(e => ['alt', 'aria-label'].filter(a => e.getAttribute(a)).map(a => [e, a, e.getAttribute(a)]));

function traducir() {
  document.documentElement.lang = idioma;
  for (const [nodo, original] of textos) nodo.data = original.replace(/\S[^]*\S|\S/, parte => t(normal(parte)));
  for (const [elemento, atributo, original] of atributos) elemento.setAttribute(atributo, t(original));
  botonIdioma.textContent = idioma === 'es' ? 'english' : 'español';
  botonIdioma.lang = idioma === 'es' ? 'en' : 'es';
}
botonIdioma.addEventListener('click', () => {
  idioma = idioma === 'es' ? 'en' : 'es';
  try { localStorage.setItem('idioma', idioma); } catch {}
  traducir();
  abrirLomo(lomoAbierto());
  poner(aviso, '');
  actualizar();
});
traducir();

/* ---------- páginas ----------
   home y zine son la misma: "zine" sube el gris y "documento" lo vuelve a bajar */
function abrir() {
  const [destino, trabajo] = location.hash.slice(1).split('/'); // #work/andba-archive abre ese trabajo
  const pagina = paginas.includes(destino) ? destino : 'home';
  const mismaPagina = pagina === actual;
  document.body.dataset.pagina = pagina;
  if (pagina === 'work') abrirTrabajo(trabajo);

  for (const p of paginas) document.getElementById('pagina-' + p).hidden = p !== pagina;

  if (actual !== null || destino === 'zine') {
    scrollTo({
      top: destino === 'zine' ? Math.ceil(gris.offsetHeight * RECORRIDO) + 1 : 0,
      behavior: mismaPagina && pagina !== 'work' ? movimiento() : 'instant',
    });
  }
  actual = pagina;
  actualizar();
}

/* ---------- home: el gris se va y la zine arranca ----------
   lo mueve estilo.css; esto es solo para navegadores que todavía no animan con el scroll */
function moverHome() {
  const alto = gris.offsetHeight;
  const avance = Math.min(scrollY / (alto * RECORRIDO), 1);
  gris.style.transform = `translateY(${alto * (RECORRIDO - 1) * avance}px)`;
  gris.style.visibility = avance === 1 ? 'hidden' : '';
  zine.style.transform = `translateY(${alto * DEMORA * avance * (2 - avance)}px)`;
}

/* ---------- menú de la derecha: dice qué parte se está leyendo ---------- */
function actualizarDatos() {
  const linea = innerHeight * .55;
  const parte = partes.findLast(p => p.getBoundingClientRect().top <= linea) || partes[0];
  const enEntrevista = parte === entrevistas;
  const nombre = enEntrevista ? entrevistas.children[entrevistaVisible()].dataset.interview : parte.dataset.note;
  datos.classList.toggle('en-entrevista', enEntrevista);
  datos.classList.toggle('detras', parte.classList.contains('libro'));
  poner(datoSection, parte.dataset.section);
  poner(datoTipo, enEntrevista ? 'interview' : 'note');
  poner(datoNote, nombre);
}
function poner(elemento, original) {
  const texto = t(original);
  if (elemento.textContent !== texto) elemento.textContent = texto;
}

/* ---------- entrevistas: scroll horizontal continuo, arrastrando o con la flecha ---------- */
function entrevistaVisible() {
  return Math.round(entrevistas.scrollLeft / entrevistas.clientWidth) || 0;
}
for (const flecha of entrevistas.querySelectorAll('.flecha')) {
  flecha.addEventListener('click', () => {
    const paso = flecha.classList.contains('siguiente') ? 1 : -1;
    entrevistas.scrollTo({ left: (entrevistaVisible() + paso) * entrevistas.clientWidth, behavior: movimiento() });
  });
}

let arrastre = null;
entrevistas.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse' && e.button === 0 && !e.target.closest('button')) arrastre = { x: e.clientX, desde: entrevistas.scrollLeft };
});
addEventListener('pointermove', e => {
  if (!arrastre) return;
  entrevistas.classList.add('arrastrando');
  entrevistas.scrollLeft = arrastre.desde - (e.clientX - arrastre.x);
});
addEventListener('pointerup', () => { arrastre = null; entrevistas.classList.remove('arrastrando'); });

/* ---------- librito: se pasa tocando la página, deslizando o con las flechas ---------- */
const TIRAS = 14, DURACION = 1500, BLANDURA = .55; // más blandura: la hoja se curva más
const libro = document.querySelector('.hojas');
const hojas = [...libro.children];
const [atras, adelante] = document.querySelectorAll('.pasar .flecha');
const celular = matchMedia('(max-width: 820px)');
let primera = 0; // primera página a la vista
let girando = false;

const porVez = () => celular.matches ? 1 : 2;

function mostrar(...visibles) {
  hojas.forEach((hoja, i) => {
    hoja.classList.toggle('a-la-vista', visibles.includes(i));
    hoja.inert = !visibles.includes(i);
  });
}
function abrirEn(pagina) {
  primera = pagina - pagina % porVez();
  mostrar(primera, primera + porVez() - 1);
  atras.disabled = primera === 0;
  adelante.disabled = primera + porVez() >= hojas.length;
}

function pasarPagina(sentido) {
  const destino = primera + sentido * porVez();
  if (girando || destino < 0 || destino >= hojas.length) return;
  if (movimiento() === 'instant') return abrirEn(destino);

  const antes = Math.min(primera, destino); // el par de páginas de la izquierda del giro
  const doble = porVez() === 2;
  const papel = doble ? armarPapel(antes + 1, antes + 2) : armarPapel(antes, null);
  if (doble) mostrar(antes, antes + 3); else mostrar(antes + 1);
  girando = true;

  const inicio = performance.now();
  (function cuadro(ahora) {
    const t = Math.min(Math.max(ahora - inicio, 0) / DURACION, 1);
    curvar(papel.tiras, t, sentido);
    if (!doble) papel.hoja.style.opacity = Math.min(1, (sentido > 0 ? 1 - t : t) * 2.5);
    if (t < 1) return requestAnimationFrame(cuadro);
    papel.hoja.remove();
    girando = false;
    abrirEn(destino);
  })(inicio);
}

// el borde de la hoja se levanta primero y el lomo lo sigue: eso es lo que la curva
function curvar(tiras, t, sentido) {
  let anterior = 0;
  tiras.forEach((tira, i) => {
    const local = Math.min(Math.max(t * (1 + BLANDURA) - BLANDURA * (1 - (i + 1) / tiras.length), 0), 1);
    const suave = local * local * (3 - 2 * local);
    const angulo = -180 * (sentido > 0 ? suave : 1 - suave);
    tira.style.transform = `rotateY(${angulo - anterior}deg)`;
    tira.style.setProperty('--sombra', .09 * Math.abs(Math.sin(angulo * Math.PI / 180)));
    anterior = angulo;
  });
}

function armarPapel(frente, dorso) {
  const ancho = hojas[primera].offsetWidth;
  const corte = i => Math.round(ancho * i / TIRAS); // en píxeles enteros, para que el texto coincida
  const hoja = document.createElement('div');
  hoja.className = 'papel';
  hoja.inert = true;
  hoja.style.cssText = `left:${libro.offsetWidth - ancho}px`;
  const tiras = [];
  let padre = hoja;
  for (let i = 0; i < TIRAS; i++) {
    const tira = document.createElement('div');
    tira.className = 'tira';
    tira.style.width = corte(i + 1) - corte(i) + 'px';
    tira.append(cara(frente, -corte(i), ancho), cara(dorso, corte(i + 1) + 1 - ancho, ancho, 'dorso'));
    padre.append(tira);
    tiras.push(tira);
    padre = tira;
  }
  libro.append(hoja);
  return { hoja, tiras };
}

// el pedacito de página que le toca a cada tira
function cara(pagina, corrimiento, ancho, clase = '') {
  const cara = document.createElement('div');
  cara.className = `cara ${clase}`;
  const copia = pagina === null ? document.createElement('div') : hojas[pagina].cloneNode(true);
  copia.className = 'hoja';
  if (pagina !== null) copia.style.padding = getComputedStyle(hojas[pagina]).padding;
  copia.style.left = corrimiento + 'px';
  copia.style.width = ancho + 'px';
  cara.append(copia);
  return cara;
}

atras.addEventListener('click', () => pasarPagina(-1));
adelante.addEventListener('click', () => pasarPagina(1));
celular.addEventListener('change', () => abrirEn(primera));

let toque = 0;
libro.addEventListener('pointerdown', e => { toque = e.clientX; });
libro.addEventListener('pointerup', e => {
  const corrida = e.clientX - toque;
  const caja = libro.getBoundingClientRect();
  if (Math.abs(corrida) < 8) pasarPagina(e.clientX > caja.left + caja.width / 2 ? 1 : -1);
  else if (e.pointerType !== 'mouse' && Math.abs(corrida) > 30) pasarPagina(corrida < 0 ? 1 : -1);
});
abrirEn(0);

/* ---------- work: la columna de fotos muestra cada trabajo en grande; el click lo abre ---------- */
const work = document.getElementById('pagina-work');
const vista = work.querySelector('.vista');

const proporcion = foto => foto.getAttribute('width') / foto.getAttribute('height');
for (const foto of work.querySelectorAll('.proyecto img')) foto.style.setProperty('--p', proporcion(foto));

function abrirTrabajo(cual) {
  const proyectos = [...work.querySelectorAll('.proyecto')];
  const abierto = proyectos.find(p => p.id === 'work-' + cual);
  for (const p of proyectos) p.hidden = p !== abierto;
  for (const grupo of abierto?.querySelectorAll('.pasa') ?? []) [...grupo.children].forEach((foto, i) => {
    foto.loading = 'eager'; // se cargan todas al abrir, así el click no espera
    foto.hidden = i > 0;
  });
  work.classList.toggle('abierto', !!abierto);
  vista.classList.remove('visible');
  work.querySelector('.activa')?.classList.remove('activa');
  for (const enlace of work.querySelectorAll('.trabajos a')) {
    if (abierto && enlace.hash === '#work/' + cual) enlace.setAttribute('aria-current', 'page');
    else enlace.removeAttribute('aria-current');
  }
  const { nombre = '', client = '', date = '', discipline = 'design, art direction, audiovisual' } = abierto?.dataset ?? {};
  for (const [dato, texto] of Object.entries({ project: nombre, client, date })) poner(document.getElementById('work-' + dato), texto);
  document.getElementById('work-discipline').replaceChildren(...discipline.split(',').flatMap(d => [d.trim(), document.createElement('br')]));
}

// un click en la imagen pasa a la siguiente
for (const grupo of work.querySelectorAll('.pasa')) grupo.addEventListener('click', () => {
  const imagenes = [...grupo.children];
  const i = imagenes.findIndex(imagen => !imagen.hidden);
  imagenes[i].hidden = true;
  imagenes[(i + 1) % imagenes.length].hidden = false; // después de la última vuelve a la primera
});

// pasar por la foto o por el nombre en la lista hace lo mismo
for (const enlace of work.querySelectorAll('.tira-fotos a, .trabajos a')) {
  const miniatura = work.querySelector(`.tira-fotos a[href="${enlace.hash}"]`);
  const foto = miniatura.querySelector('img');
  const ver = () => {
    vista.querySelector('img').src = foto.src;
    vista.style.setProperty('--p', proporcion(foto));
    poner(vista.querySelector('figcaption'), miniatura.getAttribute('aria-label'));
    vista.classList.add('visible');
    miniatura.classList.add('activa');
  };
  const ocultar = () => { vista.classList.remove('visible'); miniatura.classList.remove('activa'); };
  enlace.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') ver(); });
  enlace.addEventListener('pointerleave', ocultar);
  enlace.addEventListener('focus', () => { if (enlace.matches(':focus-visible')) ver(); });
  enlace.addEventListener('blur', ocultar);
}

/* ---------- shop: el lomo abre su producto y corre al de al lado ---------- */
const lomos = [...document.querySelectorAll('.lomo')];
const checkout = document.getElementById('checkout');
const lomoAbierto = () => lomos.find(lomo => lomo.getAttribute('aria-expanded') === 'true');
const formato = () => (lomoAbierto() || lomos[0]).dataset.formato || ''; // solo lo digital tiene formato
const envioElegido = () => !formato() && checkout.envio.value === 'domicilio' ? ' + envío a confirmar' : '';
const ficha = dato => document.getElementById('ficha-' + dato);

// la zine se destapa corriendo el lomo del calendario; el calendario sale de atrás de su lomo.
// Para pasar de uno al otro, primero se guarda el que estaba
const repisa = document.querySelector('.lomos');
const quieto = () => repisa.getAnimations({ subtree: true }).length === 0;
let ultimo = '';

function destapar(abierto) {
  const cual = abierto?.dataset.tipo ?? '';
  const guardar = cual !== '' && cual !== ultimo && (!!repisa.dataset.abierto || !quieto());
  if (guardar) repisa.classList.add('cambia');
  if (!cual) repisa.classList.remove('cambia');
  if (cual && !guardar) ultimo = cual;
  repisa.dataset.abierto = guardar ? '' : cual;
}
for (const fin of ['transitionend', 'transitioncancel']) repisa.addEventListener(fin, () => {
  if (!quieto()) return;
  if (repisa.dataset.abierto) repisa.classList.remove('cambia');
  else destapar(lomoAbierto());
});

function abrirLomo(abierto) {
  destapar(abierto);
  for (const lomo of lomos) lomo.setAttribute('aria-expanded', lomo === abierto);
  const { tipo, nombre, precio } = abierto?.dataset ?? { tipo: 'zine', nombre: '', precio: lomos[0].dataset.precio };
  poner(ficha('tipo'), tipo);
  poner(ficha('nombre'), nombre);
  poner(ficha('precio'), precio);
  verEnvio();
  poner(document.getElementById('total'), abierto ? t(precio || 'precio a confirmar') + t(envioElegido()) : '');
}
function verEnvio() {
  document.getElementById('formato').hidden = !formato();
  poner(document.querySelector('#formato span + span'), formato());
  document.getElementById('envio').hidden = !!formato();
  const domicilio = document.getElementById('domicilio');
  domicilio.hidden = !!formato() || checkout.envio.value !== 'domicilio';
  for (const campo of domicilio.querySelectorAll('input')) campo.disabled = domicilio.hidden;
}
// con una imagen o el checkout abiertos, el hover no cambia nada: se cambia con click
const enCompra = () => !checkout.hidden;
for (const lomo of lomos) {
  lomo.addEventListener('pointermove', e => {
    const enMovimiento = lomo.getAnimations().length > 0; // si el lomo pasa por debajo del mouse, no cuenta
    if (e.pointerType === 'mouse' && !enMovimiento && !enCompra() && !lomoAbierto()) abrirLomo(lomo);
  });
  lomo.addEventListener('focus', () => { if (lomo.matches(':focus-visible') && !enCompra()) abrirLomo(lomo); });
  lomo.addEventListener('click', () => abrirLomo(lomo));
}
// click afuera: se cierra todo (lo escrito en el checkout no se pierde)
const adentro = nodo => nodo.closest('.lomo, .producto, .compra');
let apretado = null;
document.addEventListener('pointerdown', e => { apretado = e.target; });
document.addEventListener('click', e => {
  if (actual !== 'shop' || adentro(e.target) || (apretado && adentro(apretado))) return;
  verCheckout(false);
  abrirLomo(null);
});

/* ---------- checkout: se abre debajo de "shop" ----------
   el cobro lo hace pagos/servidor.js, que manda a la página de Mercado Pago */
const PAGOS = ['localhost', '127.0.0.1'].includes(location.hostname) ? 'http://localhost:3000' : 'https://documento-pagos.onrender.com';
const aviso = document.getElementById('aviso');
const SIN_APPLE_PAY = 'apple pay todavía no está disponible. elegí mercado pago o transferencia.';

function verCheckout(abierto) {
  checkout.hidden = !abierto;
  ficha('shop').setAttribute('aria-expanded', abierto);
  poner(aviso, '');
}
ficha('shop').addEventListener('click', () => {
  verCheckout(!enCompra());
  if (enCompra()) abrirLomo(lomoAbierto() || lomos[0]);
  if (enCompra()) fetch(PAGOS + '/salud').catch(() => {}); // el servicio gratuito se duerme: esto lo va despertando
  if (enCompra() && matchMedia('(max-width: 820px)').matches) scrollTo({ top: 0, behavior: movimiento() });
});

checkout.addEventListener('change', () => {
  poner(aviso, checkout.pago.value === 'apple pay' ? SIN_APPLE_PAY : '');
  abrirLomo(lomoAbierto());
});

checkout.addEventListener('submit', async e => {
  e.preventDefault();
  const campos = [...checkout.querySelectorAll('.campo input:not([type="radio"])')];
  const faltan = campos.filter(campo => !campo.disabled && !campo.checkValidity());
  for (const campo of campos) campo.setAttribute('aria-invalid', faltan.includes(campo));
  if (faltan.length) {
    poner(aviso, t('revisá: ') + faltan.map(campo => t(campo.name)).join(', '));
    faltan[0].focus();
    return;
  }
  if (checkout.pago.value === 'apple pay') return poner(aviso, SIN_APPLE_PAY);
  if (checkout.pago.value === 'transferencia') return pedirPorMail();
  const pagar = document.getElementById('pagar');
  pagar.disabled = true;
  poner(aviso, 'abriendo mercado pago, puede tardar un minuto…');
  try {
    const respuesta = await fetch(PAGOS + '/pago', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...Object.fromEntries(new FormData(checkout)), producto: (lomoAbierto() || lomos[0]).dataset.tipo }),
    });
    const { url, error } = await respuesta.json();
    if (url) return location.assign(url);
    poner(aviso, error);
  } catch {
    poner(aviso, 'no pudimos abrir mercado pago. No se cobró nada, probá de nuevo.');
  }
  pagar.disabled = false;
});
// transferencia: el pedido se manda por mail y se contesta con los datos para transferir
function pedirPorMail() {
  const { tipo, nombre, precio } = (lomoAbierto() || lomos[0]).dataset;
  if (!/[1-9]/.test(precio)) return poner(aviso, 'este producto todavía no está a la venta');
  const lineas = [`producto: ${tipo} ${nombre}`.trim(), `total: ${precio}${envioElegido()}`];
  for (const campo of checkout.querySelectorAll('.campo input:not([type="radio"]):enabled')) lineas.push(`${campo.name}: ${campo.value.trim()}`);
  lineas.push(`envío: ${formato() || (checkout.envio.value === 'retiro' ? 'retiro en persona' : 'a domicilio')}`, 'pago: transferencia');
  const enlace = document.createElement('a');
  enlace.href = `mailto:arizamalenaa@gmail.com?subject=${encodeURIComponent('pedido ' + tipo)}&body=${encodeURIComponent(lineas.join('\r\n'))}`;
  enlace.textContent = t('mandanos tu pedido por mail');
  aviso.replaceChildren(enlace, t(' y te respondemos con los datos para transferir.'));
  aviso.scrollIntoView({ block: 'nearest' });
}
addEventListener('pageshow', e => { if (e.persisted) { document.getElementById('pagar').disabled = false; poner(aviso, ''); } });

abrirLomo(null);

// a la vuelta de Mercado Pago
const vuelta = {
  aprobado: 'gracias por tu compra. mercado pago te manda el comprobante por mail.',
  pendiente: 'tu pago está pendiente. mercado pago te avisa cuando se acredite.',
  rechazado: 'el pago no se completó. podés probar de nuevo.',
}[new URLSearchParams(location.search).get('pago')];
if (vuelta) {
  verCheckout(true);
  poner(aviso, vuelta);
  history.replaceState(null, '', location.pathname + '#shop');
}

/* ---------- textos fijos: blancos mientras pasan sobre una foto ---------- */
function actualizarColor() {
  const finGris = gris.getBoundingClientRect().bottom;
  const cajas = fotos.map(f => f.getBoundingClientRect());
  const cruces = [...textosFijos].map(texto => {
    const t = texto.getBoundingClientRect();
    const medio = (t.top + t.bottom) / 2;
    const tapado = texto === marca && medio < finGris; // "documento" va por delante del gris
    const foto = !tapado && cajas.find(f => medio > f.top && medio < f.bottom && t.right > f.left && t.left < f.right);
    return foto ? { borde: foto.right - t.left, cortado: foto.right < t.right } : null;
  });
  cruces.forEach((cruce, i) => {
    const texto = textosFijos[i];
    texto.classList.toggle('sobre-foto', !!cruce && !cruce.cortado);
    texto.classList.toggle('borde-foto', !!cruce && cruce.cortado);
    if (cruce) texto.style.setProperty('--borde', cruce.borde + 'px');
  });
}

function actualizar() {
  if (actual === 'home') {
    if (sinAnimacionPorScroll) moverHome();
    actualizarDatos();
  }
  actualizarColor();
}

// el gris nunca queda a medias: al frenar el scroll termina de irse, y vuelve al subir del todo
const avanceGris = () => scrollY / (gris.offsetHeight * RECORRIDO);
let freno;
function cuidarGris() {
  clearTimeout(freno);
  if (avanceGris() < .15) gris.classList.remove('ido');
  else freno = setTimeout(() => gris.classList.add('ido'), 140);
}
gris.addEventListener('transitionend', () => actualizar());

let pendiente = false;
function alMover() {
  if (pendiente) return;
  pendiente = true;
  requestAnimationFrame(() => { pendiente = false; actualizar(); });
}

addEventListener('scroll', () => { if (actual === 'home') cuidarGris(); alMover(); }, { passive: true });
addEventListener('resize', alMover);
entrevistas.addEventListener('scroll', alMover, { passive: true });
addEventListener('hashchange', abrir);
// tocar de nuevo el enlace de la página en la que ya estás
document.addEventListener('click', e => {
  const enlace = e.target.closest('a[href^="#"]');
  if (enlace && enlace.hash === location.hash) { e.preventDefault(); abrir(); }
});

abrir();
