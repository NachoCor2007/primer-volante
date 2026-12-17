const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const PORT = process.env.PORT ? Number(process.env.PORT) : 8080;

const SLIDE_TITLES = [
  '1. Portada — Mi Primer Volante',
  '2. Apertura — ¿A qué edad sacaron la licencia?',
  '3. El miedo',
  '4. Siniestralidad',
  '5. Otros simuladores',
  '6. ¿Qué nos planteamos hacer?',
  '7. 01 · El habitáculo',
  '8. 02 · Las lecciones',
  '9. 03 · Circuito integrador',
  '10. 04 · Registro de infracciones',
  '11. Arquitectura del Sistema',
  '12. Plan de Trabajo',
  '13. User testing',
  '14. Desafíos',
  '15. El código',
  '16. Desarrollo asistido por IA',
  '17. Limitaciones',
  '18. Trabajo futuro',
  '19. Conclusión',
  '20. Cierre — ¡Muchas gracias!',
  '21. [Extra] Modelo de Negocio'
];

// Cantidad de pasos internos por diapositiva (debe coincidir con data-steps en index.html)
const SLIDE_STEPS = [
  1, // 0: Portada
  4, // 1: Apertura
  5, // 2: El miedo
  4, // 3: Siniestralidad
  4, // 4: Otros simuladores
  5, // 5: Que nos planteamos hacer
  5, // 6: 01 Habitaculo (3 videos + banda)
  4, // 7: 02 Lecciones (2 videos + banda)
  2, // 8: 03 Circuito integrador (solo video)
  3, // 9: 04 Infracciones (catalogo + imagen del resumen)
  8, // 10: Arquitectura del Sistema (titulo + 7 modulos animados con flechas)
  5, // 11: Plan de Trabajo (grilla + 4 sprints)
  4, // 12: User testing (titulo + stats + fixes + cita)
  8, // 13: Desafios
  5, // 14: El codigo
  4, // 15: IA
  4, // 16: Limitaciones (titulo + demostramos + no afirmamos + cierre)
  5, // 17: Trabajo futuro (titulo + 3 etapas + frase final)
  4, // 18: Conclusion (titulo + recorrido + banda + frase final)
  1, // 19: Muchas gracias
  1  // 20: Extra Modelo de Negocio
];

// Un string por diapo, o un array con una guia por paso
const SPEAKER_CUES = [
  'Portada de espera antes de iniciar. Cuando el jurado dé luz verde, avanzar para arrancar con la pregunta de apertura.',
  [
    'Buenas tardes. ¿A qué edad sacaron la licencia?',
    'Según una encuesta privada de La Caja, tenés más del 50 % de probabilidades de haberla sacado a los 18.',
    'Si sos mujer, el rango de edad comienza a los 25.',
    '¿Por qué? El 91 % de las encuestadas respondió que se debía al miedo.'
  ],
  [
    'Y tiene sentido, extrapolándolo a todo conductor principiante...',
    '...el miedo de chocar el auto de tus padres...',
    '...de chocar contra otros vehículos o peatones...',
    '...de las miles de cosas que pueden pasar en la calle.',
    'Experiencia personal + presentación: Tomás Bernardez e Ignacio Correa → entorno VR seguro y de bajo riesgo.'
  ],
  [
    'Siniestralidad: pero el miedo no es infundado.',
    'ANSV 2025: 3.255 siniestros fatales, 4.060 víctimas → más de 11 personas por día.',
    'El 43 % tenía entre 15 y 34 años: justo la franja en la que se empieza a manejar.',
    'Ley 24.449: curso + exámenes, pero 0 horas mínimas de práctica obligatoria → preparación desigual.'
  ],
  [
    'Otros simuladores: no somos los primeros en pensarlo. Dos grandes grupos en el mercado.',
    'Cabinas profesionales (DriveSim del ACA, LANDER, Simumak): miles de USD y fijas en una sede.',
    'Simuladores de consumo (City Car Driving, Virtual Driving School): reglas de Europa, EE. UU. o Rusia que acá no aplican.',
    'Ninguno ofrece práctica accesible (solo un visor VR) + ley de tránsito argentina. Ese lugar viene a ocupar Mi Primer Volante.'
  ],
  [
    '¿Qué nos planteamos hacer? Un entorno VR para el primer acercamiento al volante.',
    '01 · Familiarizarse con los elementos del habitáculo del auto.',
    '02 · Lecciones que hagan aplicar buenas prácticas y reglas de manejo.',
    '03 · Circuitos integradores para aplicar todo lo aprendido.',
    '04 · Registro de infracciones para poder mejorar la técnica.'
  ],
  [
    '01 · El habitáculo: lo primero al subir al auto no es manejar, es conocerlo. Las 3 primeras lecciones son con el auto detenido.',
    'El volante y espejos (Lección 1): postura en el asiento, recorrido del volante a dos manos y regulación de espejos.',
    'La palanca y arranque (Lección 2): freno antes que nada, botón de arranque, freno de mano y palanca P-R-N-D.',
    'El guiño y las luces (Lección 3): guiños a cada lado, balizas y perilla de posición, bajas y altas.',
    'Todo se acciona con las manos, como en un auto real: el aprendiz sabe qué objetos hay y dónde se ubican.'
  ],
  [
    '02 · Las lecciones: con el habitáculo conocido, las siguientes 4 lecciones ponen el auto en movimiento.',
    'Estacionamiento: 45°, 90° de culata y en paralelo — la maniobra más difícil en la vida real, repetible sin riesgo.',
    'Slalom: acelerar, frenar, reversa y zigzag por un corredor de obstáculos para practicar el movimiento del vehículo.',
    'Cada lección en pasos cortos: un panel guía, resalta el elemento a usar y el sistema detecta solo cuándo se completó.'
  ],
  [
    '03 · Circuito integrador: las lecciones enseñan cada habilidad por separado; en la calle hay que aplicarlas todas juntas.',
    'Recorrido por la ciudad guiado por GPS: semáforos, guiño, luces bajas, velocidad máxima, otros autos, peatones y sonido ambiente por zona.'
  ],
  [
    '04 · Registro de infracciones: ante este grado de libertad, integramos un sistema que avisa cuando se incumple una regla.',
    '7 tipos de infracciones basadas en la Ley 24.449: 3 graves (rojo, contramano, choque) y 4 leves (roce, velocidad, guiño, luces bajas).',
    'En el momento avisamos con testigo rojo, sonido y GPS; al terminar, el resumen de faltas agrupadas por gravedad y tipo, para saber qué mejorar.'
  ],
  [
    'Arquitectura modular para VR standalone: dividida por responsabilidades.',
    'Cabina y vehículo: volante, palanca, motor, postura del asiento y física simplificada (tope 60 km/h).',
    'Menú, lecciones y pausa: guía paso a paso y bloqueo de cabina.',
    'Datos (en el medio): pasos de lecciones y calibración separados del código para sumar lecciones sin tocar la lógica del auto.',
    'Tablero, GPS y espejos: reciben velocidad y luces en tiempo real.',
    'Evaluación: recibe estado del auto y fin de circuito → detecta infracciones, devuelve alertas al tablero y arma el resumen final.',
    'Entorno: semáforos, autos y peatones con recorridos predecibles y audio por zonas → informa el estado del tránsito a Evaluación.',
    'Plataforma: corre nativo en Meta Quest standalone, capturando manos y estado del visor sin PC.'
  ],
  [
    'Plan de trabajo: 4 sprints entre septiembre y noviembre (12 semanas reales vs. 11,5 planificadas, 345 hs cumplidas).',
    'Sprint 1 (S1–S3): física base del vehículo y controles VR → primer vehículo conducible.',
    'Sprint 2 (S4–S6): entorno urbano, NPC y 1.ª lección → primer prototipo de lección.',
    'Sprint 3 (S7–S9): evaluación, GPS y lecciones 2–6 → CI en cada PR, build Android standalone y primeras pruebas (24/10).',
    'Sprint 4 (S10–S12): estacionamiento, circuito integrador y cierre → 3 rondas más de pruebas (19 participantes) → pase a User testing.'
  ],
  [
    'User testing: nada de esto lo diseñamos solos.',
    '19 personas de 16 a 27 años: algunos manejaban, otros nunca, y la mayoría nunca se había puesto un visor VR. Cero incidentes de cinetosis. Probado en Quest 3S y Quest 2.',
    'En las versiones tempranas se trabaron bastante: trabajamos la interacción con el interior del auto, sumamos la lección de slalom y aclaramos los pasos (10/17 hallazgos llevados a código).',
    'Un adolescente de 16 años nos dijo que le gustó porque podía practicar sin usar el auto de su padre, con el miedo de romperlo. Es el miedo del principio, dicho por alguien que está por empezar a manejar.'
  ],
  [
    'Desafíos: llevar esta idea a la realidad no fue directo.',
    'Al principio pensamos en pedalera y volante físicos: encarecía la solución y dependía de periféricos.',
    'Al probar el habitáculo con el casco: perillas difíciles de girar, espejos difíciles de regular, paneles que tapaban la vista.',
    'Dentro del visor, la cámara: el usuario aparecía fuera del asiento, girado, o la vista saltaba de altura al volver del passthrough.',
    'Descartamos la pedalera y optamos por standalone: solo el visor y sus mandos.',
    'Probando con usuarios reales pulimos la ubicación y el uso de cada elemento del habitáculo.',
    'Agregamos la calibración de la cámara a nivel de sesión: te ubica en el asiento y lo recuerda entre lecciones.',
    'Y uno de los mayores obstáculos de un proyecto...'
  ],
  [
    '...el código en sí, como en cualquier proyecto de software.',
    'Documentación: Unity 6 + media docena de paquetes VR, cada uno con versiones y funciones que quedan obsoletas.',
    'Dependencias: un cambio en el auto rompe una lección; uno en una lección rompe la detección de infracciones.',
    'Entropía: más de 500 cambios entre dos personas → duplicados, decisiones olvidadas, errores que vuelven.',
    'Pruebas costosas: compilar, cargar en el visor y ponérselo. Mantener todo bajo control es un desafío tan grande como el simulador. (No adelantar la IA.)'
  ],
  [
    'Para enfrentar ese obstáculo nos apoyamos en la IA, pero tuvimos que prepararla para trabajar en Unity + VR.',
    'Skills: guías de cómo trabajar acá. Documentación oficial XR en las versiones exactas, la arquitectura elegida y reglas (qué funciones no usar).',
    'Tools: abrir el editor de Unity, ejecutar el juego y manejar el auto de forma automática para comprobar lo que hizo, sin ponernos el casco en cada cambio.',
    'Flujo: investiga el código → acordamos el diseño → un agente implementa → nuestra revisión + 41/41 pruebas automáticas en CI.'
  ],
  [
    'Limitaciones: tenemos que ser honestos con lo que este trabajo puede afirmar y lo que no.',
    'Demostramos que se puede construir un simulador de manejo completo que funcione solo con un visor VR (factibilidad técnica).',
    'No podemos afirmar que enseñe a manejar: no medimos el manejo real ni aplicamos SSQ. Sin instructor ni autoridad de tránsito que revise las reglas; 7 infracciones, no toda la ley. Gatillo ≠ pedal; la confusión de botones fue el problema más repetido.',
    'Por eso no reemplaza a la autoescuela ni a la práctica real: es un primer acercamiento, previo a subirse al auto.'
  ],
  [
    'Trabajo futuro: lo que nos queda por delante empieza por las limitaciones que mencionamos.',
    'Validar: instructores que revisen las reglas y una nueva ronda de pruebas pre/post (con SSQ) que compare a quienes practicaron con quienes no.',
    'Ampliar: más lecciones, circuitos y señales; guardar el progreso entre sesiones; pedalera como accesorio opcional, sin dejar de funcionar solo con el visor.',
    'Llegar a más: tiendas de Meta y Steam. Autoescuelas: el alumno llega conociendo el auto y el instructor ve el resumen de faltas. Empresas con vehículos: capacitar y revalidar licencias.',
    'Porque practicar sin riesgo no solo le sirve al que empieza: también al que ya maneja.'
  ],
  [
    'Empezamos con una pregunta: a qué edad sacaron la licencia. Para muchos se demora por miedo, y no es un miedo infundado.',
    'Mi Primer Volante es nuestra respuesta: conoce el auto, practica cada habilidad en lecciones cortas, la aplica en la ciudad y se equivoca donde no cuesta nada.',
    'Solo un visor VR, reglas de la ley de tránsito argentina. No reemplaza a la autoescuela, pero la primera práctica puede ser en un entorno seguro.',
    'Un adolescente nos dijo que podía practicar sin miedo a romper el auto de su padre. Esperamos que, para muchos más, este sea su Primer Volante. Muchas gracias.'
  ],
  'Cierre: alumnos, director y profesora. Espacio de preguntas. Extra: tecla N (Modelo de Negocio) o desde el control remoto.',
  'Anexo negocio (Anexo B): modelo SaaS B2B para autoescuelas (USD 40–60/mes/visor) + flotas; VAN optimista USD 58.540, TIR 199,4%, payback ~13,7 meses.'
];

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.ogg': 'video/ogg'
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

function serveFile(req, res, relativePath, contentType) {
  const safePath = path.normalize(relativePath).replace(/^(\.\.(\/|\\|$))+/, '');
  const filePath = path.join(__dirname, safePath);
  if (!filePath.startsWith(__dirname)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found: ' + relativePath);
      return;
    }

    const total = stat.size;
    const range = req.headers.range;

    if (range) {
      const match = /bytes=(\d+)-(\d*)/.exec(range);
      if (!match) {
        res.writeHead(416, { 'Content-Range': `bytes */${total}` });
        res.end();
        return;
      }
      const start = parseInt(match[1], 10);
      const end = match[2] ? Math.min(parseInt(match[2], 10), total - 1) : total - 1;
      if (start >= total || start > end) {
        res.writeHead(416, { 'Content-Range': `bytes */${total}` });
        res.end();
        return;
      }
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${total}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': end - start + 1,
        'Content-Type': contentType,
        'Cache-Control': 'no-store'
      });
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return;
    }

    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': total,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-store'
    });
    fs.createReadStream(filePath).pipe(res);
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
    return serveFile(req, res, 'index.html', 'text/html; charset=utf-8');
  }

  if (req.method === 'GET' && (url.pathname === '/remote' || url.pathname === '/remote.html')) {
    return serveFile(req, res, 'remote.html', 'text/html; charset=utf-8');
  }

  if (req.method === 'GET' && url.pathname.startsWith('/assets/')) {
    const ext = path.extname(url.pathname).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    return serveFile(req, res, decodeURIComponent(url.pathname.slice(1)), contentType);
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
          if (state.step < stepsOf(state.slide) - 1) {
            state.step++;
          } else if (state.slide < state.total - 1) {
            state.slide++;
            state.step = 0;
          }
        } else if (msg.action === 'prev') {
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
  console.log('  Atajos: Flechas / Espacio (navegar) | S (control remoto) | F (fullscreen) | A/P/N (extras)');
  console.log('  Presiona Ctrl+C para cerrar el servidor.');
});
