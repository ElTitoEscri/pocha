/* ============================================================
   NUBE: sincronización con Firebase (Firestore)
   ------------------------------------------------------------
   Idea general:
   - La app sigue guardando todo en el móvil (localStorage), igual
     que antes. Si este archivo falla o no hay internet, la app
     funciona exactamente como siempre.
   - Además, cada cambio se sube a Firestore dentro de un "grupo"
     (la familia), identificado por un código secreto.
   - Cuando llega un cambio desde otro móvil, Firestore nos avisa
     (onSnapshot), lo copiamos a localStorage y repintamos.

   Estructura en Firestore:
     grupos/{codigo}                  -> { jugadores: [...] }
     grupos/{codigo}/partidas/{id}    -> una partida (el mismo JSON de siempre)

   Este archivo es un "módulo" (type="module" en index.html), por eso
   puede usar "import". Se ejecuta DESPUÉS de app.js, así que puede
   usar sus funciones (cargarPartidas, guardarPartidas, ...).
   ============================================================ */

import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, signInAnonymously } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  doc, collection, getDoc, setDoc, deleteDoc, writeBatch, onSnapshot
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

// Tu proyecto de Firebase (estos datos son públicos, no son una contraseña)
const firebaseConfig = {
  apiKey: 'AIzaSyDyqxrY89VndFgkfb9M4bSAgVCJssId7HU',
  authDomain: 'pocha-familia.firebaseapp.com',
  projectId: 'pocha-familia',
  storageBucket: 'pocha-familia.firebasestorage.app',
  messagingSenderId: '876630296260',
  appId: '1:876630296260:web:05625ebf695878d1262b91'
};

const CLAVE_GRUPO = 'pocha.grupo.v1';
const LARGO_MINIMO_CODIGO = 12;

const appFirebase = initializeApp(firebaseConfig);
const auth = getAuth(appFirebase);

// persistentLocalCache = Firestore guarda su propia copia en el móvil.
// Así, sin internet, los cambios se quedan en cola y se suben solos
// cuando vuelve la conexión.
const db = initializeFirestore(appFirebase, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
});

let grupo = localStorage.getItem(CLAVE_GRUPO);  // código del grupo o null
let estadoNube = grupo ? 'conectando' : 'sin-grupo';
let quitarEscuchas = [];

// Firestore no admite "undefined"; esto lo limpia
const limpio = obj => JSON.parse(JSON.stringify(obj));

const refGrupo = () => doc(db, 'grupos', grupo);
const refPartida = id => doc(db, 'grupos', grupo, 'partidas', id);

function cambiarEstado(nuevo) {
  if (estadoNube === nuevo) return;
  estadoNube = nuevo;
  window.pochaNubeCambio?.();   // app.js repinta el indicador
}

function aviso(error) {
  console.error('[nube]', error);
  cambiarEstado('error');
}

// Inicio de sesión anónimo: Firebase da a este móvil un usuario
// invisible (sin email ni contraseña). Las reglas de seguridad exigen
// estar "logueado", así que sin esto no se puede leer ni escribir.
async function entrar() {
  await auth.authStateReady();          // espera a recuperar la sesión guardada
  if (!auth.currentUser) await signInAnonymously(auth);
}

// Escucha los cambios del grupo en tiempo real
function escuchar() {
  quitarEscuchas.forEach(quitar => quitar());

  const escuchaPartidas = onSnapshot(
    collection(db, 'grupos', grupo, 'partidas'),
    { includeMetadataChanges: true },
    snap => {
      const partidas = snap.docs.map(d => d.data()).sort((a, b) => b.fecha - a.fecha);
      guardarPartidas(partidas);                    // función de app.js
      cambiarEstado(snap.metadata.fromCache ? 'sin-conexion' : 'conectado');
      window.pochaRepintar?.();
    },
    aviso
  );

  const escuchaGrupo = onSnapshot(refGrupo(), snap => {
    const jugadores = snap.exists() ? snap.data().jugadores : null;
    if (Array.isArray(jugadores)) {
      localStorage.setItem(CLAVE_JUGADORES, JSON.stringify(jugadores));
    }
  }, aviso);

  quitarEscuchas = [escuchaPartidas, escuchaGrupo];
}

// Primera vez en un grupo: sube lo que ya hay en este móvil
// y mezcla los jugadores habituales con los del grupo.
async function subirTodo() {
  const snap = await getDoc(refGrupo());
  const remotos = snap.exists() ? (snap.data().jugadores || []) : [];

  const lote = writeBatch(db);
  lote.set(refGrupo(), {
    jugadores: quitarRepetidos([...cargarHabituales(), ...remotos]),
    actualizado: Date.now()
  }, { merge: true });
  for (const p of cargarPartidas()) lote.set(refPartida(p.id), limpio(p));
  await lote.commit();
}

// Genera un código difícil de adivinar, p. ej. "pocha-k7m2-x9qt-4fhw"
function generarCodigo() {
  const letras = 'abcdefghjkmnpqrstuvwxyz23456789'; // sin 0/o ni 1/l/i para no liarse
  const azar = crypto.getRandomValues(new Uint32Array(12));
  const chars = [...azar].map(n => letras[n % letras.length]).join('');
  return `pocha-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

// Conecta este móvil a un grupo (nuevo o existente)
async function conectar(codigo) {
  codigo = codigo.trim().toLowerCase();
  if (codigo.length < LARGO_MINIMO_CODIGO) {
    throw new Error(`El código debe tener al menos ${LARGO_MINIMO_CODIGO} caracteres.`);
  }
  cambiarEstado('conectando');
  await entrar();
  grupo = codigo;
  await subirTodo();
  localStorage.setItem(CLAVE_GRUPO, codigo);
  escuchar();
}

// Deja de sincronizar (los datos se quedan en este móvil)
function desconectar() {
  quitarEscuchas.forEach(quitar => quitar());
  quitarEscuchas = [];
  grupo = null;
  localStorage.removeItem(CLAVE_GRUPO);
  cambiarEstado('sin-grupo');
}

// Lo que app.js puede usar. Si no hay grupo, no hace nada.
window.nube = {
  get grupo() { return grupo; },
  get estado() { return estadoNube; },
  generarCodigo,
  conectar,
  desconectar,

  subirPartida(partida) {
    if (!grupo) return;
    setDoc(refPartida(partida.id), limpio(partida)).catch(aviso);
  },
  subirVarias(partidas) {
    if (!grupo) return;
    const lote = writeBatch(db);
    partidas.forEach(p => lote.set(refPartida(p.id), limpio(p)));
    lote.commit().catch(aviso);
  },
  borrarPartida(id) {
    if (!grupo) return;
    deleteDoc(refPartida(id)).catch(aviso);
  },
  subirJugadores(lista) {
    if (!grupo) return;
    setDoc(refGrupo(), { jugadores: lista, actualizado: Date.now() }, { merge: true }).catch(aviso);
  }
};

// Al abrir la app: si este móvil ya estaba en un grupo, reconectamos
if (grupo) {
  entrar().then(escuchar).catch(error => {
    console.error('[nube]', error);
    cambiarEstado('sin-conexion');   // sin internet: la app sigue en local
  });
}
window.pochaNubeCambio?.();
