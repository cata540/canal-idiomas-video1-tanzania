// Calcula el timeline real (frames a 30fps) a partir de la duración real de cada frase de voz,
// con huecos cortos entre frases y pausas algo más largas en los cambios de capítulo.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const FPS = 30;
const sentences = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'sentences_dur.json'), 'utf8'));

// Huecos extra (segundos) ANTES de la frase con ese id, para marcar un cambio de capítulo.
// Regla del proyecto: 0 silencios >= 0,6 s en toda la locución. Todos los huecos se quedan por debajo.
const EXTRA_GAP_BEFORE = {
  7: 0.55,  // tras el gancho, salto a "hoy salimos de..."
  10: 0.45, // tras CTA1, empieza causa 1
  17: 0.5,  // causa 1 -> alemanes
  22: 0.5,  // alemanes -> británicos
  28: 0.5,  // británicos -> Zanzíbar
  35: 0.45, // Zanzíbar -> Nyerere/independencia
  46: 0.5,  // estadísticas -> comparación con vecinos
  52: 0.55, // comparación -> CTA final
};
const BASE_GAP = 0.32;

let t = 0.5; // pequeño margen de entrada antes de la primera frase
const timed = sentences.map((s) => {
  t += (EXTRA_GAP_BEFORE[s.id] ?? BASE_GAP);
  const start = t;
  t += s.dur;
  return {...s, start, end: t, startFrame: Math.round(start * FPS), endFrame: Math.round(t * FPS)};
});
const totalSeconds = t + 1.0; // margen de salida
const totalFrames = Math.round(totalSeconds * FPS);

fs.writeFileSync(path.join(ROOT, 'data', 'timeline.json'), JSON.stringify({fps: FPS, totalSeconds, totalFrames, sentences: timed}, null, 2));
console.log(`timeline: ${(totalSeconds / 60).toFixed(2)} min · ${totalFrames} frames a ${FPS}fps`);
