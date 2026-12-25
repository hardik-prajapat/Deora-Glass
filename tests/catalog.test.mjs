import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
let child, base, temp;
before(async () => {
  temp = await mkdtemp(join(tmpdir(), 'deora-glass-test-'));
  child = spawn(process.execPath, ['server.mjs'], {
    cwd:root, env:{ ...process.env, PORT:'0', INQUIRY_DIR:temp, WHATSAPP_NUMBER:'919999999999' },
    stdio:['ignore','pipe','pipe']
  });
  base = await new Promise((resolve, reject) => {
    let output = '';
    child.stdout.on('data', chunk => {
      output += chunk;
      const match = output.match(/http:\/\/localhost:(\d+)/);
      if (match) resolve(`http://localhost:${match[1]}`);
    });
    child.once('error', reject);
    child.once('exit', code => reject(new Error(`Server exited with ${code}`)));
  });
});
after(async () => {
  if (child && child.exitCode === null) { child.kill(); await once(child, 'exit'); }
  if (temp) await rm(temp, { recursive:true, force:true });
});

test('catalog, category, type and search filters', async () => {
  const all = await (await fetch(`${base}/api/catalog`)).json();
  assert.equal(all.categories.length, 4);
  assert.equal(all.products.length, 8);
  const decorative = await (await fetch(`${base}/api/catalog?category=decorative`)).json();
  assert.equal(decorative.products.length, 2);
  const search = await (await fetch(`${base}/api/catalog?q=solar&type=Coated`)).json();
  assert.equal(search.products[0].id, 'solar-control');
  const product = await (await fetch(`${base}/api/products/fluted`)).json();
  assert.equal(product.appearance, 'fluted');
});

test('services and storefront are available', async () => {
  const services = await (await fetch(`${base}/api/services`)).json();
  assert.equal(services.length, 3);
  const home = await fetch(base);
  assert.equal(home.status, 200);
  assert.match(await home.text(), /Deora Glass/);
});

test('storefront scripts, styles and catalog images are served', async () => {
  const catalog = await (await fetch(`${base}/api/catalog`)).json();
  const assets = [
    '/app.js', '/viewer.js', '/styles.css', '/assets/fonts.css', '/assets/mark.svg',
    ...catalog.categories.map(category => `/assets/${category.image}`),
    ...catalog.products.map(product => `/assets/${product.image}`)
  ];
  for (const asset of assets) {
    const response = await fetch(`${base}${asset}`, { method:'HEAD' });
    assert.equal(response.status, 200, `${asset} should be available`);
    assert.ok(Number(response.headers.get('content-length')) > 0, `${asset} should not be empty`);
  }
});

test('enquiry is saved and prepares a WhatsApp message', async () => {
  const response = await fetch(`${base}/api/inquiries`, {
    method:'POST', headers:{ 'Content-Type':'application/json' },
    body:JSON.stringify({ name:'Test customer', product:'fluted', service:'cutting', details:'Two panels.' })
  });
  assert.equal(response.status, 201);
  const result = await response.json();
  assert.equal(result.configured, true);
  assert.match(result.whatsappUrl, /^https:\/\/wa\.me\/919999999999\?text=/);
  const saved = JSON.parse((await readFile(join(temp, 'inquiries.jsonl'), 'utf8')).trim());
  assert.equal(saved.product, 'Fluted Glass');
  assert.equal(saved.service, 'Custom Cutting & Finishing');
});

test('incomplete enquiries return a helpful response', async () => {
  const response = await fetch(`${base}/api/inquiries`, {
    method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ name:'Test customer' })
  });
  assert.equal(response.status, 400);
});
