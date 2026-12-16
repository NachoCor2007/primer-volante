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
  '5. Otros simuladores',
  '6. 01 · El habitáculo',
  '7. 02 · Las lecciones',
  '8. 03 · Circuito integrador',
  '9. 04 · Registro de infracciones',
  '10. User testing',
  '11. Limitaciones',
  '12. Desafíos',
  '13. El código',
  '14. Desarrollo asistido por IA',
  '15. Trabajo futuro',
  '16. Conclusión',
  '17. Cierre — ¡Muchas gracias!',
  '18. [Extra] Arquitectura del Sistema',
  '19. [Extra] Plan de Trabajo'
];

// Cantidad de pasos internos por diapositiva (debe coincidir con data-steps en index.html)
const SLIDE_STEPS = [4, 5, 4, 5, 4, 5, 6, 5, 5, 4, 4, 8, 5, 6, 5, 4, 1, 1, 1];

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
  [
    'Otros simuladores: no somos los primeros en pensarlo. Dos grandes grupos en el mercado.',
    'Cabinas profesionales (DriveSim del ACA, LANDER, Simumak): volante, pedales, movimiento… pero miles de USD y fijas en una sede.',
    'Simuladores de consumo (City Car Driving, Virtual Driving School): cualquiera los compra, pero enseñan reglas de Europa, EE. UU. o Rusia → señales y prioridades que acá no aplican.',
    'Ninguno ofrece práctica accesible (solo un visor) + ley argentina. Ese lugar viene a ocupar Mi Primer Volante.'
  ],
  [
    'Ahora sí, el proyecto. Primero: familiarizarse con el habitáculo. Las tres primeras lecciones, con el auto detenido.',
    'Lección 1: calibrar la posición en el asiento, sentir el recorrido del volante, ajustar el retrovisor con la mano y los laterales con el selector de la puerta y el joystick.',
    'Lección 2: puesta en marcha. Freno antes de tocar cualquier mando, botón de arranque, bajar el freno de mano, de P a N.',
    'Lección 3: guiños a cada lado, balizas y las tres posiciones de la perilla: posición, bajas y altas.',
    'Todo se acciona con las manos, como en un auto real: cuando llegue a manejar, ya sabe dónde está cada cosa.'
  ],
  [
    'Con el habitáculo conocido, las siguientes cuatro lecciones ponen el auto en movimiento.',
    'Lección 4: arrancar, avanzar en línea recta, frenar de forma progresiva, reversa mirando los espejos y estacionar seguro.',
    'Lección 5: slalom entre conos, adelante y en reversa, con la regla del medio auto mirando solo los espejos.',
    'Lección 6: guiño con 20 m de anticipación, semáforo en rojo, giro a la izquierda sin invadir el carril contrario, detención en el cordón.',
    'Lección 7: las tres maniobras del examen: espiga a 45°, culata a 90° y paralelo.',
    'Cada lección en pasos cortos: un panel explica qué hacer, resalta el elemento a usar, y el sistema detecta solo cuándo se completó.'
  ],
  [
    'Las lecciones enseñan cada habilidad por separado; en la calle hay que aplicarlas todas juntas. Para eso, el circuito integrador.',
    'Un recorrido por una ciudad guiado por el GPS del tablero. Ya no hay paso a paso. Termina al estacionar en el destino.',
    'Respetar semáforos, señalizar cada giro, mantener las luces bajas, no pasarse de la velocidad máxima y circular por su carril.',
    'La ciudad está viva: otros autos que circulan y frenan, peatones que cruzan y sonido ambiente que cambia según la zona.',
    'En un punto del recorrido aparece un peatón cruzando: hay que reaccionar a tiempo.'
  ],
  [
    'Mientras maneja, el simulador está atento a lo que hace.',
    'Siete infracciones basadas en la ley de tránsito: rojo, contramano y choque (graves); roce, velocidad, giro sin guiño y sin luces bajas (leves).',
    'Se entera en el momento: testigo rojo en el tablero, aviso sonoro y el GPS le muestra qué hizo mal.',
    'Al terminar: resumen de faltas agrupadas por gravedad y tipo, para saber qué mejorar la próxima vez.',
    'El objetivo no es castigarlo: que se equivoque acá, en un entorno seguro, y no en la calle.'
  ],
  [
    'User testing: nada de esto lo diseñamos solos.',
    '19 personas de 16 a 27 años: algunos manejaban, otros nunca; algunos jugaban videojuegos y la mayoría nunca se había puesto un visor VR. Los observamos y anotamos dónde se trababan.',
    'En las versiones tempranas se trabaron bastante: trabajamos la interacción con el interior del auto, sumamos lecciones de refuerzo y aclaramos los pasos.',
    'Un adolescente: le gustó porque podía practicar sin usar el auto de su padre, con el miedo de romperlo. Es el miedo del principio, esta vez dicho por alguien que está por empezar a manejar.'
  ],
  [
    'Limitaciones: tenemos que ser honestos con lo que este trabajo puede afirmar y lo que no.',
    'Demostramos que se puede construir un simulador de manejo completo que funcione solo con un visor VR.',
    'No podemos afirmar que enseñe a manejar: no medimos el manejo real. Sin instructor ni autoridad de tránsito que revise las reglas; 7 infracciones, no toda la ley. Gatillo ≠ pedal; la confusión de botones fue el problema más repetido.',
    'Por eso no reemplaza a la autoescuela ni a la práctica real: es un primer acercamiento, previo a subirse al auto.'
  ],
  [
    'Desafíos: llevar la idea a la realidad no fue directo.',
    'Al principio pensamos en pedalera y volante físicos: encarecía la solución y dependía de periféricos.',
    'Al probar el habitáculo con el casco: perillas difíciles de girar, espejos difíciles de regular, paneles que tapaban la vista.',
    'Dentro del visor, la cámara: el usuario aparecía fuera del asiento, girado, o la vista saltaba de altura.',
    'Descartamos la pedalera y optamos por standalone: solo el visor y sus mandos.',
    'Probando con usuarios reales pulimos la ubicación y el uso de cada elemento del habitáculo.',
    'Agregamos la calibración de la cámara: te ubica en el asiento y lo recuerda entre lecciones.',
    'Y uno de los mayores obstáculos de un proyecto...'
  ],
  [
    '...el código en sí, como en cualquier proyecto de software.',
    'Documentación: motor + media docena de paquetes VR, cada uno con versiones y funciones que quedan obsoletas.',
    'Dependencias: un cambio en el auto rompe una lección; uno en una lección rompe las infracciones.',
    'Entropía: +500 cambios entre dos personas → duplicados, decisiones olvidadas, errores que vuelven.',
    'Pruebas costosas: compilar, cargar en el visor y ponérselo. Mantener todo bajo control es un desafío tan grande como el simulador. (No adelantar la IA.)'
  ],
  [
    'Para enfrentar ese obstáculo nos apoyamos en la IA. Pero no alcanza con pedirle "IA, hacé un simulador de manejo"...',
    '...no conoce el proyecto, no sabe qué versiones usamos y escribe funciones obsoletas. Hay que prepararla para Unity + VR.',
    'Skills: guías de cómo trabajar acá. Documentación oficial de los paquetes XR en las versiones exactas, la arquitectura elegida y reglas (qué funciones no usar).',
    'Tools: abrir el editor de Unity, ejecutar el juego y manejar el auto de forma automática para comprobar lo que hizo, sin ponernos el casco en cada cambio.',
    'Flujo: la IA investiga el código → acordamos el diseño → un agente especializado implementa → nuestra revisión + pruebas automáticas.',
    'La IA no tomó las decisiones: nos sacó de encima el peso del código para enfocarnos en el problema.'
  ],
  [
    'Trabajo futuro: empieza por las limitaciones que mencionamos.',
    'Validar: instructores que revisen las reglas y una nueva ronda de pruebas que compare a quienes practicaron con quienes no.',
    'Producto: más lecciones, circuitos y señales; guardar el progreso entre sesiones; pedalera como accesorio opcional, sin dejar de funcionar solo con el visor.',
    'Negocio: tiendas de Meta y Steam. Autoescuelas: el alumno llega conociendo el auto y el instructor ve el resumen de faltas. Empresas con vehículos: capacitar y revalidar licencias.',
    'Porque practicar sin riesgo no solo le sirve al que empieza: también al que ya maneja.'
  ],
  [
    'Empezamos con una pregunta: a qué edad sacaron la licencia. Para muchos se demora por miedo, y no es un miedo infundado.',
    'Mi Primer Volante es nuestra respuesta: conoce el auto, practica cada habilidad en lecciones cortas, la aplica en la ciudad y se equivoca donde no cuesta nada.',
    'Solo un visor VR, reglas de la ley de tránsito argentina. No reemplaza a la autoescuela, pero la primera práctica puede ser en un entorno seguro.',
    'Un adolescente nos dijo que podía practicar sin miedo a romper el auto de su padre. Ojalá que, para muchos más, el primer volante sea este. Muchas gracias.'
  ],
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
