import { chmod, mkdir, writeFile, rename, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync } from 'node:fs';
import { InputError, Inventory } from './inventory.mjs';

const assets = new Map([
  ['/', ['text/html; charset=utf-8', './web/index.html']],
  ['/ui.js', ['text/javascript; charset=utf-8', './web/ui.js']],
  ['/style.css', ['text/css; charset=utf-8', './web/style.css']],
  ['/icon.png', ['image/png', './icon.png']],
].map(([route, [type, file]]) => [route, { type, bytes: readFileSync(new URL(file, import.meta.url)) }]));

function json(response, status, data) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(data));
}

function printInventory(snapshot) {
  const script = fileURLToPath(new URL('./print_inventory.py', import.meta.url));
  return new Promise((resolve, reject) => {
    const child = execFile('python3', [script], { encoding: 'buffer', timeout: 60000, maxBuffer: 64 * 1024 * 1024 },
      (error, stdout) => error ? reject(error) : resolve(stdout));
    child.stdin.on('error', reject);
    child.stdin.end(JSON.stringify(snapshot));
  });
}

async function readJson(request) {
  if (request.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new InputError(415, 'De app verwacht JSON.');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 64 * 1024) throw new InputError(413, 'De invoer is te lang.');
    chunks.push(chunk);
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
    return body;
  } catch {
    throw new InputError(400, 'De aanvraag kon niet worden gelezen.');
  }
}

export function createInventoryServer(inventory, ingressPeer = '172.30.32.2', exportDir = '/share/verhuisinventaris') {
  return createServer({ requestTimeout: 15000, headersTimeout: 10000 }, async (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'");
    const peer = request.socket.remoteAddress?.replace(/^::ffff:/, '');
    if (peer !== ingressPeer) return json(response, 403, { error: 'Open Verhuisinventaris via Home Assistant.' });
    try {
      const path = new URL(request.url, 'http://localhost').pathname;
      if (request.method === 'GET' || request.method === 'HEAD') {
        const asset = assets.get(path);
        if (asset) {
          response.writeHead(200, { 'Content-Type': asset.type, 'Content-Length': asset.bytes.length });
          return response.end(request.method === 'HEAD' ? undefined : asset.bytes);
        }
        if (path === '/api/inventaris.pdf') {
          const bytes = await printInventory(inventory.snapshot());
          const date = new Date().toISOString().slice(0, 10);
          response.setHeader('Content-Security-Policy', "frame-ancestors 'self'");
          response.writeHead(200, {
            'Content-Type': 'application/pdf', 'Content-Length': bytes.length,
            'Content-Disposition': 'inline; filename="verhuisinventaris-' + date + '.pdf"',
          });
          return response.end(request.method === 'HEAD' ? undefined : bytes);
        }
        if (path === '/api/inventory') return json(response, 200, inventory.snapshot());
      }
      if (request.method === 'POST' && path === '/api/export') {
        const {mode,boxId,containerIds = []} = await readJson(request);
        if (!['overview','labels','box','containers'].includes(mode)) throw new InputError(400,'Ongeldige export.');
        const data = inventory.snapshot();
        if (mode === 'box') {
          data.boxes = data.boxes.filter(box => box.id === boxId);
          if (!data.boxes.length) throw new InputError(404,'Deze doos bestaat niet meer.');
        }
        data.etiketten = mode === 'labels' || mode === 'box';
        if (mode === 'containers') {
          const known = new Set(data.labels.filter(label => label.kind === 'container').map(label => label.id));
          if (!Array.isArray(containerIds) || !containerIds.every(id => known.has(id))) {
            throw new InputError(400,'Ongeldige containerselectie.');
          }
          data.containerIds = containerIds;
        }
        const filename = mode === 'box' ? 'doos-' + data.boxes[0].number + '.pdf' :
          mode === 'containers' ? 'containeroverzicht.pdf' : mode === 'labels' ? 'doosetiketten.pdf' : 'verhuisinventaris.pdf';
        const bytes = await printInventory(data);
        const dir = exportDir;
        const created = await mkdir(dir,{recursive:true});
        if (created) await chmod(dir,0o755);
        const tmp = dir + '/.' + randomUUID();
        try {
          await writeFile(tmp,bytes,{mode:0o644});
          await chmod(tmp,0o644);
          await rename(tmp,dir + '/' + filename);
        } finally { await rm(tmp,{force:true}); }
        response.writeHead(200,{'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="'+filename+'"'});
        return response.end(bytes);
      }
      if (request.method === 'POST' && path === '/api/change') {
        const { requestId, command } = await readJson(request);
        const result = inventory.change(requestId, command);
        return json(response, 200, { result, inventory: inventory.snapshot() });
      }
      return json(response, 404, { error: 'Pagina niet gevonden.' });
    } catch (error) {
      if (error instanceof InputError) {
        const data = { error: error.message };
        if (error.status === 404 || error.status === 409) data.inventory = inventory.snapshot();
        return json(response, error.status, data);
      }
      console.error('Fout bij het verwerken van de aanvraag:', error);
      return json(response, 500, { error: 'Opslaan of lezen is mislukt. Controleer het logboek van de app.' });
    }
  });
}

if (import.meta.main) {
  process.umask(0o077);
  mkdirSync('/data', { recursive: true });
  const inventory = new Inventory('/data/verhuisinventaris.sqlite');
  const server = createInventoryServer(inventory);
  server.listen(8099, '0.0.0.0', () => console.log('Verhuisinventaris is klaar voor Home Assistant Ingress.'));
  const stop = () => server.close(() => inventory.db.close());
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
}
