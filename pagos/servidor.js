// Cobra con Mercado Pago (Checkout Pro) y muestra los pedidos pagados en /pedidos.
// No guarda nada: los datos del pedido viajan en la metadata del pago.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { timingSafeEqual, createHash, randomUUID } from 'node:crypto';

const { MP_ACCESS_TOKEN = '', PEDIDOS_CLAVE = '', PORT = 3000 } = process.env;
const SITIO_URL = (process.env.SITIO_URL || 'http://localhost:8080').replace(/\/$/, '');
const MP_API = process.env.MP_API || 'https://api.mercadopago.com';

// los precios salen de data-precio en index.html: se cambian en un solo lugar.
// "$12.000" y "$12.000,50" son precios válidos; vacío o $0 no se puede comprar
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const productos = {};
for (const [, tipo, nombre, precio, formato] of html.matchAll(/data-tipo="([^"]*)" data-nombre="([^"]*)" data-precio="([^"]*)"(?: data-formato="([^"]*)")?/g)) {
  productos[tipo] = { titulo: `${tipo} ${nombre}`.trim(), precio: leerPrecio(precio), formato };
}
function leerPrecio(texto) {
  const limpio = texto.replace(/[$\s]/g, '');
  return /^(\d+|\d{1,3}(\.\d{3})+)(,\d{1,2})?$/.test(limpio) ? Number(limpio.replaceAll('.', '').replace(',', '.')) : 0;
}

class Rechazo extends Error {
  constructor(codigo, mensaje) { super(mensaje); this.codigo = codigo; }
}

async function mercadoPago(ruta, opciones = {}) {
  if (!MP_ACCESS_TOKEN) throw new Rechazo(503, 'mercado pago todavía no está conectado');
  const r = await fetch(MP_API + ruta, {
    ...opciones,
    signal: AbortSignal.timeout(15000),
    headers: { Authorization: `Bearer ${MP_ACCESS_TOKEN}`, 'Content-Type': 'application/json', ...opciones.headers },
  });
  if (!r.ok) {
    console.error('Mercado Pago', r.status, (await r.text()).slice(0, 500));
    throw new Rechazo(502, 'mercado pago no respondió bien, probá de nuevo');
  }
  return r.json();
}

async function leerCuerpo(req) {
  let texto = '';
  for await (const parte of req) {
    texto += parte;
    if (texto.length > 10000) throw new Rechazo(413, 'pedido demasiado largo');
  }
  try { return Object(JSON.parse(texto)); } catch { throw new Rechazo(400, 'pedido inválido'); }
}

async function crearPago(req) {
  const datos = await leerCuerpo(req);
  const campo = nombre => {
    const valor = typeof datos[nombre] === 'string' ? datos[nombre].trim().slice(0, 200) : '';
    if (!valor) throw new Rechazo(400, `revisá: ${nombre}`);
    return valor;
  };
  const tipo = campo('producto');
  const producto = Object.hasOwn(productos, tipo) ? productos[tipo] : null;
  if (!producto) throw new Rechazo(400, 'ese producto no existe');
  if (!producto.precio) throw new Rechazo(409, 'este producto todavía no está a la venta');

  const pedido = { producto: producto.titulo, nombre: campo('nombre'), mail: campo('mail'), telefono: campo('teléfono') };
  if (!/^\S+@\S+\.\S+$/.test(pedido.mail)) throw new Rechazo(400, 'revisá: mail');
  if (producto.formato) pedido.envio = `${producto.formato} (mandar por mail)`;
  else pedido.envio = datos.envio === 'retiro' ? 'retiro en persona' : 'a domicilio';
  if (!producto.formato && datos.envio !== 'retiro') {
    pedido.direccion = ['dirección', 'ciudad', 'provincia', 'código postal'].map(campo).join(', ');
  }

  const vuelta = estado => `${SITIO_URL}/?pago=${estado}`;
  const preferencia = await mercadoPago('/checkout/preferences', {
    method: 'POST',
    headers: { 'X-Idempotency-Key': randomUUID() },
    body: JSON.stringify({
      items: [{ id: tipo, title: `documento — ${producto.titulo}`, quantity: 1, currency_id: 'ARS', unit_price: producto.precio }],
      payer: { name: pedido.nombre, email: pedido.mail },
      metadata: pedido,
      external_reference: `documento-${randomUUID()}`,
      back_urls: { success: vuelta('aprobado'), pending: vuelta('pendiente'), failure: vuelta('rechazado') },
      ...(SITIO_URL.startsWith('https://') && { auto_return: 'approved' }),
    }),
  });
  return { url: preferencia.init_point };
}

/* ---------- pedidos: los pagos aprobados, con los datos para enviarlos ---------- */
const huella = texto => createHash('sha256').update(texto).digest();
function autorizado(req) {
  const [esquema, valor = ''] = (req.headers.authorization || '').split(' ');
  if (!PEDIDOS_CLAVE || esquema !== 'Basic') return false;
  const usuarioYClave = Buffer.from(valor, 'base64').toString();
  return timingSafeEqual(huella(usuarioYClave.slice(usuarioYClave.indexOf(':') + 1)), huella(PEDIDOS_CLAVE));
}
const escapar = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

async function verPedidos() {
  const { results = [] } = await mercadoPago('/v1/payments/search?sort=date_created&criteria=desc&limit=50&status=approved');
  const filas = results.filter(p => p.external_reference?.startsWith('documento-')).map(p => {
    const m = p.metadata || {};
    const fecha = new Date(p.date_created).toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' });
    const celdas = [fecha, p.id, m.producto, `$${p.transaction_amount}`, m.nombre, m.mail, m.telefono, m.envio, m.direccion];
    return `<tr>${celdas.map(c => `<td>${escapar(c)}</td>`).join('')}</tr>`;
  });
  const titulos = ['fecha', 'pago', 'producto', 'monto', 'nombre', 'mail', 'teléfono', 'envío', 'dirección'];
  return `<!DOCTYPE html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>pedidos — documento</title>
<style>body{font:14px/1.4 sans-serif;margin:32px}table{border-collapse:collapse}th,td{padding:8px 14px 8px 0;text-align:left;vertical-align:top;border-bottom:1px solid #d9d9d9;font-weight:400}th{color:#6b6b6a}</style>
<p>pedidos pagados (últimos 50 cobros)</p>${filas.length ? `<table><tr>${titulos.map(t => `<th>${t}</th>`).join('')}</tr>${filas.join('')}</table>` : '<p>todavía no hay pedidos</p>'}`;
}

createServer(async (req, res) => {
  const responder = (codigo, cuerpo, tipo = 'application/json') => {
    res.writeHead(codigo, { 'Content-Type': `${tipo}; charset=utf-8`, 'Cache-Control': 'no-store' });
    res.end(tipo === 'application/json' ? JSON.stringify(cuerpo) : cuerpo);
  };
  res.setHeader('Access-Control-Allow-Origin', SITIO_URL);
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  try {
    const ruta = `${req.method} ${req.url.split('?')[0]}`;
    if (req.method === 'OPTIONS') return res.writeHead(204).end();
    if (ruta === 'GET /salud') return responder(200, { ok: true });
    if (ruta === 'POST /pago') return responder(200, await crearPago(req));
    if (ruta === 'GET /pedidos') {
      if (autorizado(req)) return responder(200, await verPedidos(), 'text/html');
      res.setHeader('WWW-Authenticate', 'Basic realm="pedidos", charset="UTF-8"');
      return responder(401, 'hace falta la clave', 'text/plain');
    }
    responder(404, { error: 'no existe' });
  } catch (e) {
    if (!(e instanceof Rechazo)) console.error(e);
    responder(e.codigo >= 400 ? e.codigo : 500, { error: e instanceof Rechazo ? e.message : 'algo falló, probá de nuevo' });
  }
}).listen(PORT, () => console.log(`pagos en el puerto ${PORT}`));
