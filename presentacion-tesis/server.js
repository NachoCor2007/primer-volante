const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const PORT = process.env.PORT ? Number(process.env.PORT) : 8080;

const SLIDE_TITLES = [
  '1. Apertura — ¿A qué edad sacaron la licencia?',
  '2. El miedo',
  '3. Siniestralidad',
  '4. ¿Qué nos planteamos hacer?',
  '5. El Motivo — Anécdota y Problemática',
  '6. Desarrollo con IA — Skills y Enfoque',
  '7. Demo en Vivo — Meta Quest 3S',
  '8. User Testing — Hallazgos e Impacto',
  '9. Cierre — ¡Muchas gracias!',
  '10. [Extra] Arquitectura del Sistema',
  '11. [Extra] Plan de Trabajo'
];

// Cantidad de pasos internos por diapositiva (debe coincidir con data-steps en index.html)
const SLIDE_STEPS = [4, 5, 4, 5, 1, 1, 1, 1, 1, 1, 1];

// Un string por diapo, o un array con una guia por paso
const SPEAKER_CUES = [
  [
    'Buenas tardes. ¿A qué edad sacaron la licencia?',
    'Según una encuesta privada de La Caja, tenés más del 50 % de probabilidades de haberla sacado a los 18.',
    'Si sos mujer, el rango de edad comienza a los 25.',
    '¿Por qué? El 91 % de las encuestadas respondió que se debía al miedo.'
  ],
  [
    'Y tiene sentido, extrapolándolo a todo conductor principiante: el miedo de chocar el auto de tus padres...',
    '...de chocar contra otros vehículos o peatones...',
    '...de las miles de cosas que pueden pasar en la calle.',
    'Experiencia personal + presentación: Tomás Bernardez e Ignacio Correa → entorno VR seguro y de bajo riesgo.'
  ],
  [
    'Siniestralidad: pero el miedo no es infundado.',
    'ANSV 2025: 3.255 siniestros fatales, 4.060 víctimas → más de 11 por día.',
    'El 43 % tenía entre 15 y 34 años: justo la franja en la que se empieza a manejar.',
    'Ley 24.449: curso + exámenes, pero ninguna cantidad mínima de horas de práctica. Depende de autoescuela o familiar → preparación desigual.'
  ],
  [
    '¿Qué nos planteamos hacer? Un entorno VR para el primer acercamiento al volante.',
    'Familiarizarse con los elementos del habitáculo del auto.',
    'Lecciones que hagan aplicar buenas prácticas y reglas de manejo.',
    'Circuitos integradores para aplicar todo lo aprendido.',
    'Registro de infracciones para poder mejorar la técnica.'
  ],
  'Contar la anécdota disparadora + 43 % víctimas 15-34 años (ANSV) + 0 hs obligatorias (Ley 24.449).',
  'Cita central: "Nos permitió enfocarnos en el problema, y no en su código". Explicar IA con skills.',
  'Demo en vivo: 1) Lección 1 (calibración) · 2) Circuito urbano con infracciones en tiempo real.',
  '16 testers (13 sin VR), 0 cinetosis, 10/17 hallazgos a código. Destacar al participante de 16 años.',
  'Cierre: alumnos, director y profesora. Espacio de preguntas. Extras en el control remoto (Arquitectura y Plan de Trabajo).',
  'Anexo técnico: Unity 6 + OpenXR standalone, ScriptableObjects, Splines y física cinemática-híbrida.',
  'Anexo gestión: Scrumban, 4 sprints / 12 semanas, 345 hs cumplidas, 566 commits, 41/41 CI.'
];

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp'
};

let state = {
  slide: 0,
  step: 0,
  steps: SLIDE_STEPS,
  total: SLIDE_TITLES.length,
  titles: SLIDE_TITLES,
  cues: SPEAKER_CUES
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

function serveFile(res, relativePath, contentType) {
  const safePath = path.normalize(relativePath).replace(/^(\.\.(\/|\\|$))+/, '');
  const filePath = path.join(__dirname, safePath);
  if (!filePath.startsWith(__dirname)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found: ' + relativePath);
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

  if (req.method === 'GET' && url.pathname.startsWith('/assets/')) {
    const ext = path.extname(url.pathname).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    return serveFile(res, url.pathname.slice(1), contentType);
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
        const stepsOf = (i) => SLIDE_STEPS[i] || 1;
        if (msg.action === 'next') {
          // Primero recorre los pasos internos de la diapo, despues pasa a la siguiente
          if (state.step < stepsOf(state.slide) - 1) {
            state.step++;
          } else if (state.slide < state.total - 1) {
            state.slide++;
            state.step = 0;
          }
        } else if (msg.action === 'prev') {
          // Al volver a una diapo anterior se muestra completa (ultimo paso)
          if (state.step > 0) {
            state.step--;
          } else if (state.slide > 0) {
            state.slide--;
            state.step = stepsOf(state.slide) - 1;
          }
        } else if (msg.action === 'goto' && typeof msg.index === 'number') {
          state.slide = Math.max(0, Math.min(state.total - 1, Math.floor(msg.index)));
          state.step = 0;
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
  console.log('==============================================================');
  console.log('  MI PRIMER VOLANTE - Presentacion de Tesis + Control Remoto');
  console.log('==============================================================');
  console.log(`  Presentacion (Notebook): http://localhost:${PORT}`);
  if (ips.length > 0) {
    console.log('  Control Remoto (Celular, misma red Wi-Fi / Hotspot):');
    for (const ip of ips) {
      console.log(`    -> http://${ip}:${PORT}/remote`);
    }
  } else {
    console.log(`  Control Remoto: http://<IP-DE-LA-PC>:${PORT}/remote`);
  }
  console.log('==============================================================');
  console.log('  Atajos: Flechas / Espacio (navegar) | S (setup VR) | F (fullscreen) | 1-9 y 0 (ir a diapo)');
  console.log('  Presiona Ctrl+C para cerrar el servidor.');
});
