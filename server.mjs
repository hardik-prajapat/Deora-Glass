import http from 'node:http';
import { readFile, mkdir, appendFile, stat } from 'node:fs/promises';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

const root = dirname(fileURLToPath(import.meta.url));
const publicDir = join(root, 'public');
try {
  const env = await readFile(join(root, '.env'), 'utf8');
  for (const line of env.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (match && process.env[match[1]] === undefined) process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
  }
} catch (error) { if (error.code !== 'ENOENT') throw error; }

const catalog = JSON.parse(await readFile(join(root, 'data', 'catalog.json'), 'utf8'));
const services = JSON.parse(await readFile(join(root, 'data', 'services.json'), 'utf8'));
const whatsapp = (process.env.WHATSAPP_NUMBER || '').replace(/\D/g, '');
const location = process.env.BUSINESS_LOCATION || 'Jodhpur, Rajasthan';
const inquiryDir = resolve(root, process.env.INQUIRY_DIR || 'data');
const mime = { '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.json':'application/json; charset=utf-8', '.webp':'image/webp', '.png':'image/png', '.svg':'image/svg+xml', '.jpg':'image/jpeg', '.woff2':'font/woff2', '.txt':'text/plain; charset=utf-8' };
function json(res, code, value) {
  res.writeHead(code, { 'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store' });
  res.end(JSON.stringify(value));
}
async function readBody(req) {
  let body = '';
  req.setEncoding('utf8');
  for await (const part of req) {
    body += part;
    if (body.length > 16000) throw new Error('Enquiry is too long.');
  }
  try {
    const parsed = JSON.parse(body);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error();
    return parsed;
  } catch { throw new Error('Please provide a valid enquiry.'); }
}
function shortText(value, max) { return typeof value === 'string' ? value.trim().slice(0, max) : ''; }
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const path = decodeURIComponent(url.pathname);
    if (req.method === 'GET' && path === '/api/catalog') {
      const category = url.searchParams.get('category');
      const type = url.searchParams.get('type');
      const search = (url.searchParams.get('q') || '').toLowerCase().trim();
      const products = catalog.products.filter(p => (!category || p.category === category) && (!type || p.type === type) && (!search || [p.name, p.type, p.description, ...p.applications].join(' ').toLowerCase().includes(search)));
      return json(res, 200, { categories:catalog.categories, products, types:[...new Set(catalog.products.map(p => p.type))] });
    }
    if (req.method === 'GET' && path.startsWith('/api/products/')) {
      const product = catalog.products.find(p => p.id === path.slice('/api/products/'.length));
      return json(res, product ? 200 : 404, product || { error:'Product not found.' });
    }
    if (req.method === 'GET' && path === '/api/services') return json(res, 200, services);
    if (req.method === 'GET' && path === '/api/config') return json(res, 200, { businessName:'Deora Glass', location, whatsappConfigured:Boolean(whatsapp) });
    if (req.method === 'POST' && path === '/api/inquiries') {
      let body;
      try { body = await readBody(req); } catch (error) { return json(res, 400, { error:error.message }); }
      const name = shortText(body.name, 100), phone = shortText(body.phone, 35), details = shortText(body.details, 4000);
      const product = catalog.products.find(p => p.id === body.product);
      const service = services.find(s => s.id === body.service);
      if (!name || !details) return json(res, 400, { error:'Please enter your name and project details.' });
      const enquiry = { id:randomUUID(), createdAt:new Date().toISOString(), name, phone, product:product?.name || '', service:service?.name || '', details };
      await mkdir(inquiryDir, { recursive:true });
      await appendFile(join(inquiryDir, 'inquiries.jsonl'), JSON.stringify(enquiry) + '\n', 'utf8');
      const message = [
        'Hello Deora Glass, I would like to enquire about a project.', '', `Name: ${name}`,
        phone && `Phone: ${phone}`, product && `Product: ${product.name}`, service && `Service: ${service.name}`,
        '', `Project details: ${details}`, `Reference: ${enquiry.id.slice(0, 8).toUpperCase()}`
      ].filter(v => v !== false && v !== undefined).join('\n');
      return json(res, 201, { reference:enquiry.id.slice(0, 8).toUpperCase(), whatsappUrl:`https://wa.me/${whatsapp}?text=${encodeURIComponent(message)}`, configured:Boolean(whatsapp) });
    }
    if (path.startsWith('/api/')) return json(res, 404, { error:'Endpoint not found.' });
    if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error:'Method not available.' });
    const file = resolve(publicDir, '.' + (path === '/' ? '/index.html' : path));
    if (!file.startsWith(publicDir + sep)) return json(res, 404, { error:'File not found.' });
    let info;
    try { info = await stat(file); } catch { return json(res, 404, { error:'File not found.' }); }
    if (!info.isFile()) return json(res, 404, { error:'File not found.' });
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type':mime[extname(file)] || 'application/octet-stream', 'Content-Length':data.length });
    res.end(req.method === 'HEAD' ? undefined : data);
  } catch (error) {
    console.error(error);
    if (!res.headersSent) json(res, 500, { error:'Something went wrong. Please try again.' });
    else res.end();
  }
});
server.listen(process.env.PORT === undefined ? 3000 : Number(process.env.PORT), '0.0.0.0', () => console.log(`Deora Glass is running at http://localhost:${server.address().port}`));
