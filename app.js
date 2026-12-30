/* ============================================================
   APP DE LA POCHA
   ------------------------------------------------------------
   Estructura del archivo (léelo de arriba abajo):
     1. Guardado (localStorage)
     2. Reglas del juego (rondas y puntos)
     3. Estado de la app (qué pantalla se ve)
     4. Pantallas: inicio, nueva partida, juego, resumen
     5. Arranque
   ============================================================ */


/* ============================================================
   1. GUARDADO
   localStorage es un "cajón" del navegador que guarda texto
   aunque cierres la app. Guardamos todas las partidas como JSON.
   ============================================================ */

const CLAVE_GUARDADO = 'pocha.partidas.v1';

function cargarPartidas() {
  try {
    return JSON.parse(localStorage.getItem(CLAVE_GUARDADO)) || [];
  } catch {
    return [];
  }
}

function guardarPartidas(partidas) {
  localStorage.setItem(CLAVE_GUARDADO, JSON.stringify(partidas));
}

// Guarda (o actualiza si ya existe) una partida concreta
function guardarPartida(partida) {
  const partidas = cargarPartidas();
  const i = partidas.findIndex(p => p.id === partida.id);
  if (i >= 0) partidas[i] = partida;
  else partidas.unshift(partida); // las nuevas, arriba
  guardarPartidas(partidas);
}

function borrarPartida(id) {
  guardarPartidas(cargarPartidas().filter(p => p.id !== id));
}

function buscarPartida(id) {
  return cargarPartidas().find(p => p.id === id);
}


/* ============================================================
   2. REGLAS DEL JUEGO
   ============================================================ */

// Baraja española completa: 48 cartas = 4 palos × 12 números
// (As, 2, 3, 4, 5, 6, 7, 8, 9, Sota, Caballo, Rey).
//
// Hay que repartir TODAS las cartas a partes iguales. Si no sale
// exacto, quitamos un número entero (sus 4 cartas, una por palo),
// empezando por el más bajo: primero el 2, luego el 3, el 4...
// y volvemos a probar.
//
// Ejemplo con 5 jugadores:
//   48 ÷ 5 no es exacto -> quitamos el 2 -> 44 cartas
//   44 ÷ 5 no es exacto -> quitamos el 3 -> 40 cartas
//   40 ÷ 5 = 8 ✓  -> 8 cartas por jugador
//
// Si se pasa "tamanoElegido" (p. ej. 32), se usa ese tamaño en vez
// de buscar el más grande. Debe ser uno de tamanosValidos().
function configurarBaraja(numJugadores, tamanoElegido = null) {
  // Si no nos dicen tamaño, cogemos el más grande que reparte exacto
  const total = tamanoElegido || tamanosValidos(numJugadores)[0];

  // Cuántos números hay que quitar: cada número son 4 cartas
  const numerosAQuitar = (48 - total) / 4;
  const quitar = [];
  for (let k = 0; k < numerosAQuitar; k++) {
    quitar.push(2 + k); // 2, 3, 4, 5...
  }

  return {
    total,                              // cartas con las que se juega
    quitar,                             // números que hay que sacar
    porJugador: total / numJugadores,   // cartas máximas por jugador
    masBajo: 2 + numerosAQuitar         // número más bajo que queda (sin contar el As)
  };
}

// Todos los tamaños de baraja posibles para N jugadores, de mayor a menor.
// Un tamaño vale si:
//   - sale de quitar números enteros (48, 44, 40, 36... de 4 en 4)
//   - se reparte exacto entre los jugadores
//   - como mucho se quitan del 2 al 9 (nunca el As ni las figuras),
//     así que la baraja más pequeña es de 16 cartas
// Ejemplo, 2 jugadores: [48, 44, 40, 36, 32, 28, 24, 20, 16]
//          5 jugadores: [40, 20]
const BARAJA_MINIMA = 16;
function tamanosValidos(numJugadores) {
  const validos = [];
  for (let total = 48; total >= BARAJA_MINIMA; total -= 4) {
    if (total % numJugadores === 0) validos.push(total);
  }
  return validos;
}

function maxCartas(numJugadores, tamanoElegido = null) {
  return configurarBaraja(numJugadores, tamanoElegido).porJugador;
}

// Frase para decir en la mesa qué cartas sacar
function textoBaraja(b) {
  if (!b.quitar.length) {
    return `Baraja completa de ${b.total} cartas: no hay que quitar nada.`;
  }
  const lista = b.quitar.length === 1
    ? `el ${b.quitar[0]}`
    : `los ${b.quitar.slice(0, -1).join(', ')} y ${b.quitar[b.quitar.length - 1]}`;
  return `Jugad con ${b.total} cartas: quitad ${lista} de cada palo ` +
         `(${b.quitar.length * 4} cartas). El ${b.masBajo} pasa a ser el número más bajo.`;
}

// Devuelve la lista de rondas de la partida. Cada ronda es
// { cartas, subasta } -> cuántas cartas se reparten y si es de subasta.
//
//  - "familia" (la vuestra):
//      vuelta con 1  ->  2, 3, ..., máx-1  ->  vuelta con máx  ->
//      vuelta de SUBASTA (con máx)  ->  máx-1, ..., 2  ->  vuelta con 1
//    "Vuelta" = tantas rondas como jugadores, para que todos repartan.
//  - "corta": 1, 2, ..., máx, ..., 2, 1
//  - "larga": 1, 2, ..., máx (una vuelta), ..., 2, 1
function secuenciaCartas(numJugadores, tipo, tamanoBaraja = null) {
  const max = maxCartas(numJugadores, tamanoBaraja);
  const ronda = (cartas, subasta = false) => ({ cartas, subasta });
  const vuelta = (cartas, subasta = false) =>
    Array.from({ length: numJugadores }, () => ronda(cartas, subasta));

  // Las rondas "de en medio": 2, 3, ..., máx-1
  const intermedias = [];
  for (let c = 2; c < max; c++) intermedias.push(c);

  if (tipo === 'familia') {
    return [
      ...vuelta(1),
      ...intermedias.map(c => ronda(c)),
      ...vuelta(max),
      ...vuelta(max, true),                       // la subasta
      ...[...intermedias].reverse().map(c => ronda(c)),
      ...vuelta(1)
    ];
  }
  if (tipo === 'larga') {
    return [ronda(1), ...intermedias.map(c => ronda(c)), ...vuelta(max),
            ...[...intermedias].reverse().map(c => ronda(c)), ronda(1)];
  }
  // corta
  return [ronda(1), ...intermedias.map(c => ronda(c)), ronda(max),
          ...[...intermedias].reverse().map(c => ronda(c)), ronda(1)];
}

// Las partidas guardadas antes de este cambio tenían solo números
// en la secuencia. Esta función entiende los dos formatos.
function rondaDeSecuencia(partida, k) {
  const x = partida.secuencia[k];
  return typeof x === 'number' ? { cartas: x, subasta: false } : x;
}

const PALOS = ['Oros', 'Copas', 'Espadas', 'Bastos'];

// LA FUNCIÓN CLAVE: cuántos puntos se lleva un jugador en una ronda.
//  - Si acierta lo que pidió: acierto + porBaza * bazas
//  - Si falla: -fallo por cada baza de diferencia
function calcularPuntos(apuesta, bazas, config) {
  if (apuesta === bazas) {
    return config.acierto + config.porBaza * bazas;
  }
  return -config.fallo * Math.abs(apuesta - bazas);
}

// Puntos de TODOS los jugadores en una ronda.
// Regla de casa: si solo acierta UN jugador, sus puntos de esa
// ronda se multiplican por 2 (ej.: pide 0 y acierta -> +10 -> +20).
// Devuelve { puntos: [...], doble: índice del que dobla o null }
function calcularPuntosRonda(apuestas, bazas, config) {
  const puntos = apuestas.map((a, i) => calcularPuntos(a, bazas[i], config));

  const acertantes = apuestas
    .map((a, i) => (a === bazas[i] ? i : -1))
    .filter(i => i >= 0);

  let doble = null;
  if (config.dobleSiUnico && acertantes.length === 1) {
    doble = acertantes[0];
    puntos[doble] *= 2;
  }
  return { puntos, doble };
}

// Orden en el que se habla en una ronda: empieza el de la
// izquierda del que reparte y el que reparte habla el último.
function ordenDeJuego(numJugadores, repartidor) {
  const orden = [];
  for (let k = 1; k <= numJugadores; k++) {
    orden.push((repartidor + k) % numJugadores);
  }
  return orden;
}

// Total acumulado de cada jugador
function totales(partida) {
  const t = partida.jugadores.map(() => 0);
  for (const ronda of partida.rondas) {
    ronda.puntos.forEach((p, i) => { t[i] += p; });
  }
  return t;
}

// Prepara la siguiente ronda (o null si ya se acabó la secuencia)
function nuevaRonda(partida) {
  const n = partida.rondas.length;
  if (n >= partida.secuencia.length) return null;
  const numJug = partida.jugadores.length;
  const { cartas, subasta } = rondaDeSecuencia(partida, n);
  return {
    cartas,
    subasta,
    ganadorSubasta: null,   // índice del jugador que gana la subasta
    palo: null,             // palo que pinta (solo subasta)
    repartidor: (partida.primerRepartidor + n) % numJug,
    apuestas: partida.jugadores.map(() => 0),
    bazas: partida.jugadores.map(() => 0),
    // Ronda normal:  'apuestas' -> 'bazas'
    // Subasta:       'subasta' -> 'apuestas' -> 'bazas'
    fase: subasta ? 'subasta' : 'apuestas'
  };
}

// Orden en que se habla en la ronda r. En la subasta empieza el
// ganador y sigue hacia su izquierda; si no, el de después del que reparte.
function ordenDeRonda(r, numJugadores) {
  if (r.subasta && r.ganadorSubasta !== null) {
    return ordenDeJuego(numJugadores, (r.ganadorSubasta - 1 + numJugadores) % numJugadores);
  }
  return ordenDeJuego(numJugadores, r.repartidor);
}


/* ============================================================
   3. ESTADO DE LA APP
   "pantalla" decide qué se dibuja. Cada vez que algo cambia
   llamamos a pintar() y se redibuja todo. Simple y suficiente.
   ============================================================ */

const app = document.getElementById('app');

let estado = {
  pantalla: 'inicio',  // 'inicio' | 'nueva' | 'juego' | 'resumen'
  partidaId: null,
  // borrador de la pantalla "nueva partida"
  borrador: {
    jugadores: [],
    primerRepartidor: 0,
    acierto: 10,
    porBaza: 5,
    fallo: 5,
    tipoSecuencia: 'familia',
    reglaRepartidor: false,  // en casa se pide lo que se quiera
    dobleSiUnico: true,      // si solo acierta uno, x2
    tamanoBaraja: null   // null = la más grande posible
  }
};

function ir(pantalla, partidaId = estado.partidaId) {
  estado.pantalla = pantalla;
  estado.partidaId = partidaId;
  pintar();
  window.scrollTo(0, 0);
}

function pintar() {
  if (estado.pantalla === 'inicio') pintarInicio();
  else if (estado.pantalla === 'nueva') pintarNueva();
  else if (estado.pantalla === 'juego') pintarJuego();
  else if (estado.pantalla === 'resumen') pintarResumen();
}

// Evita que un nombre como "<b>Ana" rompa el HTML
function esc(texto) {
  return String(texto).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function formatearFecha(ms) {
  return new Date(ms).toLocaleString('es-ES', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
  });
}

function conSigno(n) {
  return n > 0 ? `+${n}` : `${n}`;
}


/* ============================================================
   4a. PANTALLA DE INICIO: nueva partida + partidas guardadas
   ============================================================ */

function pintarInicio() {
  const partidas = cargarPartidas();
  const enCurso = partidas.filter(p => !p.terminada);
  const terminadas = partidas.filter(p => p.terminada);

  const item = p => {
    const t = totales(p);
    const lider = t.indexOf(Math.max(...t));
    return `
      <li class="partida-item" data-abrir="${p.id}">
        <div class="info">
          <strong>${p.jugadores.map(esc).join(', ')}</strong><br>
          <span class="suave">${formatearFecha(p.fecha)} · ronda ${p.rondas.length}/${p.secuencia.length}
          ${p.rondas.length ? ` · va ganando ${esc(p.jugadores[lider])}` : ''}</span>
        </div>
        <button class="btn-peligro" data-borrar="${p.id}">🗑</button>
      </li>`;
  };

  app.innerHTML = `
    <h1>🃏 Pocha</h1>
    <button class="btn-principal" id="btn-nueva">Nueva partida</button>
    <div style="height:14px"></div>

    ${enCurso.length ? `
      <div class="tarjeta">
        <h2>Partidas en curso</h2>
        <ul class="lista">${enCurso.map(item).join('')}</ul>
      </div>` : ''}

    ${terminadas.length ? `
      <div class="tarjeta">
        <h2>Partidas terminadas</h2>
        <ul class="lista">${terminadas.map(item).join('')}</ul>
      </div>` : ''}

    ${!partidas.length ? `<div class="tarjeta suave centro">Aún no hay partidas guardadas.</div>` : ''}
  `;

  document.getElementById('btn-nueva').onclick = () => ir('nueva');

  app.querySelectorAll('[data-abrir]').forEach(el => {
    el.onclick = () => {
      const p = buscarPartida(el.dataset.abrir);
      ir(p.terminada ? 'resumen' : 'juego', p.id);
    };
  });

  app.querySelectorAll('[data-borrar]').forEach(el => {
    el.onclick = (e) => {
      e.stopPropagation(); // que no abra la partida al pulsar la papelera
      if (confirm('¿Borrar esta partida? No se puede deshacer.')) {
        borrarPartida(el.dataset.borrar);
        pintar();
      }
    };
  });
}


/* ============================================================
   4b. PANTALLA NUEVA PARTIDA: jugadores y reglas
   ============================================================ */

function pintarNueva() {
  const b = estado.borrador;
  const n = b.jugadores.length;

  // Si cambia el nº de jugadores, el tamaño elegido puede dejar de valer
  // (32 vale para 2 jugadores pero no para 5). En ese caso, volvemos al máximo.
  const tamanos = n >= 2 ? tamanosValidos(n) : [];
  if (!tamanos.includes(b.tamanoBaraja)) b.tamanoBaraja = tamanos[0] || null;

  const baraja = n >= 2 ? configurarBaraja(n, b.tamanoBaraja) : null;
  const rondas = n >= 2 ? secuenciaCartas(n, b.tipoSecuencia, b.tamanoBaraja).length : 0;

  app.innerHTML = `
    <div class="cabecera">
      <h1>Nueva partida</h1>
      <button class="btn-texto" id="btn-volver">✕</button>
    </div>

    <div class="tarjeta">
      <h2>Jugadores</h2>
      <p class="suave">Añádelos en el orden en que estáis sentados.</p>
      <div class="fila-input">
        <input type="text" id="nombre" placeholder="Nombre" maxlength="20" autocomplete="off">
        <button class="btn-secundario" id="btn-anadir">Añadir</button>
      </div>
      <ul class="lista" style="margin-top:8px">
        ${b.jugadores.map((nombre, i) => `
          <li>
            <span>${i + 1}. ${esc(nombre)}</span>
            <span>
              ${i > 0 ? `<button class="btn-secundario" data-subir="${i}">↑</button>` : ''}
              <button class="btn-peligro" data-quitar="${i}">✕</button>
            </span>
          </li>`).join('')}
      </ul>

      ${n >= 2 ? `
        <label for="repartidor">¿Quién reparte primero?</label>
        <select id="repartidor">
          ${b.jugadores.map((nombre, i) =>
            `<option value="${i}" ${i === b.primerRepartidor ? 'selected' : ''}>${esc(nombre)}</option>`).join('')}
        </select>` : ''}
    </div>

    ${n >= 2 ? `
      <div class="tarjeta">
        <h2>🂠 Baraja</h2>
        <label for="tamano">¿Con cuántas cartas jugáis?</label>
        <select id="tamano">
          ${tamanos.map(t => `
            <option value="${t}" ${t === b.tamanoBaraja ? 'selected' : ''}>
              ${t} cartas · ${t / n} por jugador${t === tamanos[0] ? ' (máximo)' : ''}
            </option>`).join('')}
        </select>
        <p>${textoBaraja(baraja)}</p>
        <p class="suave">${baraja.porJugador} cartas por jugador en la ronda más grande · ${rondas} rondas.</p>
      </div>` : ''}

    <div class="tarjeta">
      <h2>Reglas</h2>
      <div class="rejilla-3">
        <div><label>Acertar</label><input type="number" id="acierto" value="${b.acierto}" inputmode="numeric"></div>
        <div><label>+ por baza</label><input type="number" id="porBaza" value="${b.porBaza}" inputmode="numeric"></div>
        <div><label>− por fallo</label><input type="number" id="fallo" value="${b.fallo}" inputmode="numeric"></div>
      </div>
      <p class="suave">Aciertas: ${b.acierto} + ${b.porBaza} por baza. Fallas: −${b.fallo} por cada baza de diferencia.</p>

      <label for="secuencia">Rondas</label>
      <select id="secuencia">
        <option value="familia" ${b.tipoSecuencia === 'familia' ? 'selected' : ''}>Con subasta (vuelta de 1 → máx → subasta → vuelta de 1)</option>
        <option value="corta" ${b.tipoSecuencia === 'corta' ? 'selected' : ''}>Simple: 1 → máximo → 1</option>
        <option value="larga" ${b.tipoSecuencia === 'larga' ? 'selected' : ''}>1 → vuelta con máximo → 1</option>
      </select>
      ${b.tipoSecuencia === 'familia' ? `<p class="suave">Vuelta entera con 1 carta, una ronda con 2, 3… hasta el máximo,
        vuelta entera con el máximo, vuelta de subasta, se baja de nuevo y vuelta entera con 1.</p>` : ''}
      ${n >= 2 ? `<p class="suave">Con ${n} jugadores y ${baraja.total} cartas: máximo ${baraja.porJugador} por jugador, ${rondas} rondas.</p>` : ''}

      <label class="check">
        <input type="checkbox" id="regla" ${b.reglaRepartidor ? 'checked' : ''}>
        El que reparte no puede hacer que las apuestas sumen el nº de cartas
      </label>
      <label class="check">
        <input type="checkbox" id="doble" ${b.dobleSiUnico ? 'checked' : ''}>
        Si solo acierta un jugador, sus puntos de la ronda valen ×2
      </label>
    </div>

    <button class="btn-principal" id="btn-empezar" ${n < 2 ? 'disabled' : ''}>
      ${n < 2 ? 'Añade al menos 2 jugadores' : 'Empezar partida'}
    </button>
  `;

  const input = document.getElementById('nombre');
  const anadir = () => {
    const nombre = input.value.trim();
    if (!nombre) return;
    if (b.jugadores.length >= 8) { alert('Máximo 8 jugadores.'); return; }
    b.jugadores.push(nombre);
    pintar();
    document.getElementById('nombre').focus();
  };
  document.getElementById('btn-anadir').onclick = anadir;
  input.onkeydown = e => { if (e.key === 'Enter') anadir(); };

  app.querySelectorAll('[data-quitar]').forEach(el => {
    el.onclick = () => {
      b.jugadores.splice(Number(el.dataset.quitar), 1);
      b.primerRepartidor = 0;
      pintar();
    };
  });
  app.querySelectorAll('[data-subir]').forEach(el => {
    el.onclick = () => {
      const i = Number(el.dataset.subir);
      [b.jugadores[i - 1], b.jugadores[i]] = [b.jugadores[i], b.jugadores[i - 1]];
      pintar();
    };
  });

  const rep = document.getElementById('repartidor');
  if (rep) rep.onchange = () => { b.primerRepartidor = Number(rep.value); };

  // Al cambiar un número de las reglas, lo guardamos y repintamos
  ['acierto', 'porBaza', 'fallo'].forEach(campo => {
    document.getElementById(campo).onchange = e => {
      b[campo] = Math.max(0, Number(e.target.value) || 0);
      pintar();
    };
  });
  document.getElementById('secuencia').onchange = e => { b.tipoSecuencia = e.target.value; pintar(); };
  const selTamano = document.getElementById('tamano');
  if (selTamano) selTamano.onchange = e => { b.tamanoBaraja = Number(e.target.value); pintar(); };
  document.getElementById('regla').onchange = e => { b.reglaRepartidor = e.target.checked; };
  document.getElementById('doble').onchange = e => { b.dobleSiUnico = e.target.checked; };

  document.getElementById('btn-volver').onclick = () => ir('inicio');
  document.getElementById('btn-empezar').onclick = () => {
    const partida = {
      id: String(Date.now()),
      fecha: Date.now(),
      jugadores: [...b.jugadores],
      primerRepartidor: b.primerRepartidor,
      config: {
        acierto: b.acierto,
        porBaza: b.porBaza,
        fallo: b.fallo,
        reglaRepartidor: b.reglaRepartidor,
        dobleSiUnico: b.dobleSiUnico
      },
      baraja: configurarBaraja(b.jugadores.length, b.tamanoBaraja),
      secuencia: secuenciaCartas(b.jugadores.length, b.tipoSecuencia, b.tamanoBaraja),
      rondas: [],       // rondas ya cerradas
      rondaActual: null,
      terminada: false
    };
    partida.rondaActual = nuevaRonda(partida);
    guardarPartida(partida);
    ir('juego', partida.id);
  };
}


/* ============================================================
   4c. PANTALLA DE JUEGO: apuestas, bazas y marcador
   ============================================================ */

function pintarJuego() {
  const partida = buscarPartida(estado.partidaId);
  if (!partida) return ir('inicio');

  const r = partida.rondaActual;
  const jug = partida.jugadores;

  let htmlRonda = '';
  if (r) {
    const orden = ordenDeRonda(r, jug.length);
    const ultimo = orden[orden.length - 1];   // el último en hablar
    const sumaApuestas = r.apuestas.reduce((a, b) => a + b, 0);
    const sumaBazas = r.bazas.reduce((a, b) => a + b, 0);

    // Regla opcional: el último en hablar no puede "cuadrar" la mesa.
    // Nunca se aplica en la subasta.
    const aplicaRegla = partida.config.reglaRepartidor && !r.subasta;
    const prohibido = r.cartas - (sumaApuestas - r.apuestas[ultimo]);
    const infringeRegla = aplicaRegla && sumaApuestas === r.cartas;

    // Etiquetas al lado del nombre
    const etiquetas = i =>
      (i === r.repartidor ? '<span class="etiqueta">reparte</span>' : '') +
      (r.subasta && i === r.ganadorSubasta ? '<span class="etiqueta">🔨 subasta</span>' : '');

    let filas, pie, puedeSeguir, textoBoton;

    if (r.fase === 'subasta') {
      // PASO 0 (solo subasta): quién gana, cuántas y qué palo pinta
      filas = `
        <p class="suave">¿Quién ha ganado la subasta?</p>
        <div class="chips">
          ${jug.map((nombre, i) => `
            <button class="chip ${i === r.ganadorSubasta ? 'activo' : ''}" data-ganador="${i}">${esc(nombre)}</button>`).join('')}
        </div>
        ${r.ganadorSubasta !== null ? `
          <div class="jugador-fila" style="margin-top:8px">
            <span>¿Cuántas se hace ${esc(jug[r.ganadorSubasta])}?</span>
            ${stepper('apuesta', r.ganadorSubasta, r.apuestas[r.ganadorSubasta])}
          </div>
          <p class="suave">Palo que pinta (opcional):</p>
          <div class="chips">
            ${PALOS.map(p => `<button class="chip ${p === r.palo ? 'activo' : ''}" data-palo="${p}">${p}</button>`).join('')}
          </div>` : ''}`;
      pie = '';
      puedeSeguir = r.ganadorSubasta !== null;
      textoBoton = 'Subasta hecha → piden los demás';
    } else if (r.fase === 'apuestas') {
      filas = orden.map(i => `
        <div class="jugador-fila">
          <span>${esc(jug[i])}${etiquetas(i)}</span>
          ${r.subasta && i === r.ganadorSubasta
            ? `<span class="stepper"><span class="valor">${r.apuestas[i]}</span></span>`  // fijo: lo que dijo en la subasta
            : stepper('apuesta', i, r.apuestas[i])}
        </div>`).join('');

      pie = `<p class="suave centro">Pedidas: <strong>${sumaApuestas}</strong> de ${r.cartas} cartas</p>`;
      if (aplicaRegla && prohibido >= 0 && prohibido <= r.cartas) {
        pie += `<div class="aviso ${infringeRegla ? 'error' : ''}">
          ${esc(jug[ultimo])} (habla el último) no puede pedir <strong>${prohibido}</strong>.</div>`;
      }
      puedeSeguir = !infringeRegla;
      textoBoton = 'Apuestas hechas → a jugar';
    } else {
      filas = orden.map(i => `
        <div class="jugador-fila">
          <span>${esc(jug[i])}${r.subasta && i === r.ganadorSubasta ? ' 🔨' : ''} <span class="suave">pidió ${r.apuestas[i]}</span></span>
          ${stepper('baza', i, r.bazas[i])}
        </div>`).join('');

      const faltan = r.cartas - sumaBazas;
      pie = `<p class="suave centro">Bazas apuntadas: <strong>${sumaBazas}</strong> de ${r.cartas}</p>`;
      if (faltan !== 0) {
        pie += `<div class="aviso">${faltan > 0 ? `Faltan ${faltan} baza(s) por apuntar.` : `Sobran ${-faltan} baza(s).`}</div>`;
      }
      puedeSeguir = faltan === 0;
      textoBoton = 'Cerrar ronda y sumar ✓';
    }

    const nombreFase = {
      subasta: '🔨 Subasta',
      apuestas: '1️⃣ Apuestas',
      bazas: '2️⃣ Bazas ganadas'
    }[r.fase];

    // Botón para volver un paso atrás dentro de la ronda
    const faseAnterior = r.fase === 'bazas' ? 'apuestas'
                       : (r.fase === 'apuestas' && r.subasta) ? 'subasta' : null;

    htmlRonda = `
      <div class="tarjeta ${r.subasta ? 'tarjeta-subasta' : ''}">
        <h2>Ronda ${partida.rondas.length + 1} de ${partida.secuencia.length}${r.subasta ? ' · SUBASTA' : ''}</h2>
        <p class="suave" style="margin-top:-6px">
          ${r.cartas} carta${r.cartas > 1 ? 's' : ''} · reparte ${esc(jug[r.repartidor])} · ${nombreFase}
          ${r.subasta && r.palo && r.fase !== 'subasta' ? ` · pinta ${r.palo}` : ''}
        </p>
        ${filas}
        ${pie}
        <div class="fila-botones">
          ${faseAnterior ? `<button class="btn-secundario" id="btn-atras" data-a="${faseAnterior}" style="flex:0 0 auto">← Atrás</button>` : ''}
          <button class="btn-principal" id="btn-siguiente" ${puedeSeguir ? '' : 'disabled'}>${textoBoton}</button>
        </div>
      </div>`;
  }

  app.innerHTML = `
    <div class="cabecera">
      <h1>🃏 Pocha</h1>
      <button class="btn-texto" id="btn-inicio">Inicio</button>
    </div>
    ${htmlRonda}
    ${partida.baraja ? `<div class="tarjeta suave">🂠 ${textoBaraja(partida.baraja)}</div>` : ''}
    <div class="tarjeta">
      <h2>Marcador</h2>
      ${tablaMarcador(partida)}
      <div class="fila-botones">
        <button class="btn-secundario" id="btn-deshacer" ${partida.rondas.length ? '' : 'disabled'}>↶ Deshacer ronda</button>
        <button class="btn-peligro" id="btn-terminar">Terminar partida</button>
      </div>
    </div>
  `;

  // El marcador empieza mostrando las últimas rondas (las más recientes)
  const marcador = app.querySelector('.marcador-scroll');
  if (marcador) marcador.scrollTop = marcador.scrollHeight;

  // ----- Eventos -----
  document.getElementById('btn-inicio').onclick = () => ir('inicio');

  app.querySelectorAll('[data-paso]').forEach(el => {
    el.onclick = () => {
      const i = Number(el.dataset.jugador);
      const lista = el.dataset.tipo === 'apuesta' ? r.apuestas : r.bazas;
      lista[i] = Math.min(r.cartas, Math.max(0, lista[i] + Number(el.dataset.paso)));
      guardarPartida(partida);
      pintar();
    };
  });

  // Subasta: elegir ganador
  app.querySelectorAll('[data-ganador]').forEach(el => {
    el.onclick = () => {
      const nuevo = Number(el.dataset.ganador);
      if (r.ganadorSubasta !== null && r.ganadorSubasta !== nuevo) {
        // pasamos su número al nuevo ganador
        r.apuestas[nuevo] = r.apuestas[r.ganadorSubasta];
        r.apuestas[r.ganadorSubasta] = 0;
      }
      r.ganadorSubasta = nuevo;
      guardarPartida(partida);
      pintar();
    };
  });
  // Subasta: elegir palo (pulsar otra vez lo quita)
  app.querySelectorAll('[data-palo]').forEach(el => {
    el.onclick = () => {
      r.palo = r.palo === el.dataset.palo ? null : el.dataset.palo;
      guardarPartida(partida);
      pintar();
    };
  });

  const atras = document.getElementById('btn-atras');
  if (atras) atras.onclick = () => { r.fase = atras.dataset.a; guardarPartida(partida); pintar(); };

  const sig = document.getElementById('btn-siguiente');
  if (sig) sig.onclick = () => {
    if (r.fase === 'subasta') {
      r.fase = 'apuestas';
    } else if (r.fase === 'apuestas') {
      r.fase = 'bazas';
    } else {
      // Cerrar la ronda: aquí se hace la SUMA AUTOMÁTICA
      partida.rondas.push({
        cartas: r.cartas,
        subasta: !!r.subasta,
        ganadorSubasta: r.subasta ? r.ganadorSubasta : null,
        palo: r.subasta ? r.palo : null,
        repartidor: r.repartidor,
        apuestas: [...r.apuestas],
        bazas: [...r.bazas],
        ...calcularPuntosRonda(r.apuestas, r.bazas, partida.config)  // añade "puntos" y "doble"
      });
      partida.rondaActual = nuevaRonda(partida);
      if (!partida.rondaActual) {
        partida.terminada = true;
        guardarPartida(partida);
        return ir('resumen');
      }
    }
    guardarPartida(partida);
    pintar();
  };

  document.getElementById('btn-deshacer').onclick = () => {
    if (!confirm('¿Deshacer la última ronda cerrada?')) return;
    const ultima = partida.rondas.pop();
    partida.rondaActual = { ...ultima, fase: 'bazas' };
    delete partida.rondaActual.puntos;
    delete partida.rondaActual.doble;
    guardarPartida(partida);
    pintar();
  };

  document.getElementById('btn-terminar').onclick = () => {
    if (!confirm('¿Terminar la partida ya y ver el resumen?')) return;
    partida.terminada = true;
    partida.rondaActual = null;
    guardarPartida(partida);
    ir('resumen');
  };
}

// Botones − número + (más cómodos que un teclado en el móvil)
function stepper(tipo, jugador, valor) {
  return `
    <div class="stepper">
      <button data-tipo="${tipo}" data-jugador="${jugador}" data-paso="-1">−</button>
      <span class="valor">${valor}</span>
      <button data-tipo="${tipo}" data-jugador="${jugador}" data-paso="1">+</button>
    </div>`;
}

// Tabla con una fila por ronda y el total abajo
function tablaMarcador(partida) {
  if (!partida.rondas.length) return '<p class="suave">Todavía no hay rondas cerradas.</p>';
  const t = totales(partida);
  return `
    <div class="marcador-scroll">
      <table>
        <thead><tr><th></th>${partida.jugadores.map(j => `<th>${esc(j)}</th>`).join('')}</tr></thead>
        <tbody>
          ${partida.rondas.map((r, k) => `
            <tr>
              <td class="ronda">R${k + 1}${r.subasta ? ' 🔨' : ''}<span class="sub">${r.cartas} c.</span></td>
              ${r.puntos.map((p, i) => `
                <td class="${p >= 0 ? 'bien' : 'mal'}">${conSigno(p)}
                  <span class="sub">${r.apuestas[i]}/${r.bazas[i]}${r.subasta && i === r.ganadorSubasta ? ' 🔨' : ''}${r.doble === i ? ' <strong class="x2">×2</strong>' : ''}</span></td>`).join('')}
            </tr>`).join('')}
        </tbody>
        <tfoot><tr><td></td>${t.map(x => `<td>${x}</td>`).join('')}</tr></tfoot>
      </table>
    </div>
    <p class="suave">Debajo de cada número: pidió / hizo. 🔨 = subasta (y quién la ganó). ×2 = único en acertar.</p>`;
}


/* ============================================================
   4d. PANTALLA RESUMEN: clasificación y mejores jugadas
   ============================================================ */

function calcularEstadisticas(partida) {
  const jug = partida.jugadores;

  // Cada jugada = lo que hizo un jugador en una ronda
  const jugadas = [];
  partida.rondas.forEach((r, k) => {
    jug.forEach((nombre, i) => {
      jugadas.push({
        nombre, ronda: k + 1, cartas: r.cartas,
        subasta: !!r.subasta && r.ganadorSubasta === i,
        doble: r.doble === i,
        palo: r.palo,
        apuesta: r.apuestas[i], bazas: r.bazas[i], puntos: r.puntos[i]
      });
    });
  });

  const porJugador = jug.map((nombre, i) => {
    let aciertos = 0, racha = 0, mejorRacha = 0;
    partida.rondas.forEach(r => {
      if (r.apuestas[i] === r.bazas[i]) {
        aciertos++; racha++; mejorRacha = Math.max(mejorRacha, racha);
      } else {
        racha = 0;
      }
    });
    return { nombre, aciertos, mejorRacha };
  });

  const mejores = [...jugadas].sort((a, b) => b.puntos - a.puntos).slice(0, 3);
  const peor = [...jugadas].sort((a, b) => a.puntos - b.puntos)[0];
  const rachaTop = [...porJugador].sort((a, b) => b.mejorRacha - a.mejorRacha)[0];
  const punteria = [...porJugador].sort((a, b) => b.aciertos - a.aciertos)[0];

  return { jugadas, porJugador, mejores, peor, rachaTop, punteria };
}

function pintarResumen() {
  const partida = buscarPartida(estado.partidaId);
  if (!partida) return ir('inicio');

  const t = totales(partida);
  const nRondas = partida.rondas.length;
  const clasif = partida.jugadores
    .map((nombre, i) => ({ nombre, total: t[i], i }))
    .sort((a, b) => b.total - a.total);
  const medallas = ['🥇', '🥈', '🥉'];

  let htmlJugadas = '<p class="suave">No se jugó ninguna ronda.</p>';
  let htmlStats = '';

  if (nRondas) {
    const s = calcularEstadisticas(partida);
    const describir = j =>
      `${esc(j.nombre)} en la ronda ${j.ronda} (${j.cartas} carta${j.cartas > 1 ? 's' : ''}): ` +
      (j.subasta
        ? `ganó la subasta con ${j.apuesta}${j.palo ? ` a ${j.palo.toLowerCase()}` : ''} e hizo ${j.bazas}`
        : `pidió ${j.apuesta} e hizo ${j.bazas}`) +
      (j.doble ? ' · único en acertar (×2)' : '');

    htmlJugadas = `
      ${s.mejores.map((j, k) => `
        <div class="jugada">
          <strong>${medallas[k]} ${conSigno(j.puntos)} puntos</strong><br>
          <span class="suave">${describir(j)}</span>
        </div>`).join('')}
      ${s.peor.puntos < 0 ? `
        <div class="jugada">
          <strong>💥 Batacazo: ${s.peor.puntos} puntos</strong><br>
          <span class="suave">${describir(s.peor)}</span>
        </div>` : ''}
      ${s.rachaTop.mejorRacha > 1 ? `
        <div class="jugada">
          <strong>🔥 Mejor racha: ${s.rachaTop.mejorRacha} aciertos seguidos</strong><br>
          <span class="suave">${esc(s.rachaTop.nombre)}</span>
        </div>` : ''}
      <div class="jugada">
        <strong>🎯 Más puntería: ${esc(s.punteria.nombre)}</strong><br>
        <span class="suave">acertó ${s.punteria.aciertos} de ${nRondas} rondas</span>
      </div>`;

    htmlStats = `
      <div class="tarjeta">
        <h2>Aciertos por jugador</h2>
        <ul class="lista">
          ${s.porJugador.map(p => `
            <li><span>${esc(p.nombre)}</span>
                <span>${p.aciertos}/${nRondas} (${Math.round(100 * p.aciertos / nRondas)}%)</span></li>`).join('')}
        </ul>
      </div>`;
  }

  app.innerHTML = `
    <div class="cabecera">
      <h1>🏆 Resumen</h1>
      <button class="btn-texto" id="btn-inicio">Inicio</button>
    </div>

    <div class="tarjeta">
      <h2>Clasificación</h2>
      <p class="suave" style="margin-top:-6px">${formatearFecha(partida.fecha)} · ${nRondas} rondas</p>
      <ul class="lista ranking">
        ${clasif.map((c, k) => `
          <li>
            <span><span class="puesto">${medallas[k] || (k + 1) + 'º'}</span> ${esc(c.nombre)}</span>
            <span class="total">${c.total}</span>
          </li>`).join('')}
      </ul>
    </div>

    <div class="tarjeta">
      <h2>Mejores jugadas</h2>
      ${htmlJugadas}
    </div>

    ${htmlStats}

    <div class="tarjeta">
      <h2>Marcador completo</h2>
      ${tablaMarcador(partida)}
    </div>

    <div class="fila-botones">
      <button class="btn-secundario" id="btn-reabrir">Reabrir partida</button>
      <button class="btn-principal" id="btn-revancha">Revancha</button>
    </div>
  `;

  document.getElementById('btn-inicio').onclick = () => ir('inicio');

  // Por si le disteis a "terminar" sin querer
  document.getElementById('btn-reabrir').onclick = () => {
    partida.terminada = false;
    partida.rondaActual = nuevaRonda(partida);
    guardarPartida(partida);
    ir('juego');
  };

  // Mismos jugadores y reglas; reparte el siguiente
  document.getElementById('btn-revancha').onclick = () => {
    estado.borrador = {
      ...estado.borrador,
      jugadores: [...partida.jugadores],
      primerRepartidor: (partida.primerRepartidor + 1) % partida.jugadores.length,
      acierto: partida.config.acierto,
      porBaza: partida.config.porBaza,
      fallo: partida.config.fallo,
      reglaRepartidor: partida.config.reglaRepartidor,
      dobleSiUnico: !!partida.config.dobleSiUnico,
      tamanoBaraja: partida.baraja ? partida.baraja.total : null
    };
    ir('nueva');
  };
}


/* ============================================================
   5. ARRANQUE
   ============================================================ */

pintar();

// Registra el "service worker" para que la app funcione sin internet
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
