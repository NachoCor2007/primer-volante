const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const PORT = process.env.PORT ? Number(process.env.PORT) : 8080;
const SLIDE_TITLES = [
  '1. Carátula — Primer Volante',
  '2. Introducción',
  '3. Demo en Vivo (Meta Quest 3S)',
  '4. Cierre — ¡Muchas gracias!'
];

let state = {
  slide: 0,
  total: SLIDE_TITLES.length,
  titles: SLIDE_TITLES
};

const clients = new Set();

function getLocalIPs() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  return ips;
}

function broadcast() {
  const payload = `data: ${JSON.stringify(state)}\n\n`;
  for (const res of clients) {
    try {
      res.write(payload);
    } catch {
      clients.delete(res);
    }
  }
}

function serveFile(res, filename, contentType) {
  const filePath = path.join(__dirname, filename);
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Error leyendo ' + filename);
      return;
    }
    res.writeHead(200, { 'Content-Type': contentType, 'Cache-Control': 'no-store' });
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
    return serveFile(res, 'index.html', 'text/html; charset=utf-8');
  }

  if (req.method === 'GET' && (url.pathname === '/remote' || url.pathname === '/remote.html')) {
    return serveFile(res, 'remote.html', 'text/html; charset=utf-8');
  }

  if (req.method === 'GET' && url.pathname === '/info') {
    const ips = getLocalIPs();
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({
      port: PORT,
      ips,
      remoteUrls: ips.map(ip => `http://${ip}:${PORT}/remote`)
    }));
    return;
  }

  if (req.method === 'GET' && url.pathname === '/events') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*'
    });
    res.write(`data: ${JSON.stringify(state)}\n\n`);
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }

  if (req.method === 'POST' && url.pathname === '/cmd') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try {
        const msg = JSON.parse(body || '{}');
        if (msg.action === 'next') {
          state.slide = Math.min(state.total - 1, state.slide + 1);
        } else if (msg.action === 'prev') {
          state.slide = Math.max(0, state.slide - 1);
        } else if (msg.action === 'goto' && typeof msg.index === 'number') {
          state.slide = Math.max(0, Math.min(state.total - 1, Math.floor(msg.index)));
        }
        broadcast();
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(state));
      } catch {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Invalid JSON' }));
      }
    });
    return;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not found');
});

server.listen(PORT, '0.0.0.0', () => {
  const ips = getLocalIPs();
  console.log('=======================================================');
  console.log('  PRIMER VOLANTE - Presentacion Web + Control Remoto');
  console.log('=======================================================');
  console.log(`  Presentacion (Notebook): http://localhost:${PORT}`);
  if (ips.length > 0) {
    console.log('  Control Remoto (Celular, misma red Wi-Fi / Hotspot):');
    for (const ip of ips) {
      console.log(`    -> http://${ip}:${PORT}/remote`);
    }
  } else {
    console.log(`  Control Remoto: http://<IP-DE-LA-PC>:${PORT}/remote`);
  }
  console.log('=======================================================');
  console.log('  Presiona Ctrl+C para cerrar el servidor.');
});
