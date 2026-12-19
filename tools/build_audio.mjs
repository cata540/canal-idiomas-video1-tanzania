// Narración (concat con huecos reales del timeline) + cama musical ambiente propia (síntesis, sin derechos) + mezcla final.
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync, spawnSync} from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const A = path.join(ROOT, 'data', 'audio');
fs.mkdirSync(A, {recursive: true});
const ff = (args) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], {stdio: ['ignore', 'inherit', 'inherit']});
const timeline = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'timeline.json'), 'utf8'));
const VOICE_DIR = path.join(ROOT, 'data', 'voice');

// 1) narración: concat de frases + silencios (duración exacta = hueco real antes de cada frase)
const lines = [];
let cursor = 0;
const silFile = (ms) => {
  const p = path.join(A, `sil_${ms}.wav`);
  if (!fs.existsSync(p)) ff(['-f', 'lavfi', '-i', 'anullsrc=r=24000:cl=mono', '-t', String(ms / 1000), '-c:a', 'pcm_s16le', p]);
  return p;
};
for (const s of timeline.sentences) {
  const gapMs = Math.max(0, Math.round((s.start - cursor) * 1000));
  if (gapMs > 0) lines.push(`file '${silFile(gapMs).replace(/\\/g, '/')}'`);
  lines.push(`file '${path.join(VOICE_DIR, `s_${String(s.id).padStart(4, '0')}.wav`).replace(/\\/g, '/')}'`);
  cursor = s.end;
}
const tailMs = Math.max(0, Math.round((timeline.totalSeconds - cursor) * 1000));
if (tailMs > 0) lines.push(`file '${silFile(tailMs).replace(/\\/g, '/')}'`);
fs.writeFileSync(path.join(A, 'concat.txt'), lines.join('\n'));
ff(['-f', 'concat', '-safe', '0', '-i', path.join(A, 'concat.txt'), '-c:a', 'pcm_s16le', path.join(A, 'narration_raw.wav')]);
ff(['-i', path.join(A, 'narration_raw.wav'), '-af', 'highpass=f=60,acompressor=threshold=-22dB:ratio=2:attack=15:release=250:makeup=2,aresample=48000,pan=stereo|c0=c0|c1=c0', path.join(A, 'narration.wav')]);

// 2) cama musical ambiente propia: pad de cuerdas sintetizado (sin SFX, vídeo corto y de datos, no documental de guerra)
const SR = 48000;
const N = Math.ceil(timeline.totalSeconds * SR);
const TAU = Math.PI * 2;
const midi = (m) => 440 * 2 ** ((m - 69) / 12);
const saw = (ph) => 2 * (ph - Math.floor(ph + 0.5));
const smooth = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
const CH = [[45, 52, 57, 64], [43, 50, 55, 62], [41, 48, 53, 60], [40, 47, 52, 59]]; // Am9 - Fmaj7 - Em9 - Dm9 (cálido, no bélico)
const BARS = 8, BAR_SECS = 7.2;
let lpL = 0, lpR = 0;
function musicBlock(s0, len, L, R) {
  for (let n = 0; n < len; n++) {
    const t = (s0 + n) / SR;
    const barIdx = Math.floor(t / BAR_SECS), local = t - barIdx * BAR_SECS;
    const cur = CH[barIdx % 4], prev = CH[(barIdx + 3) % 4];
    const w = smooth(local / 2.2);
    let padL = 0, padR = 0;
    for (let v = 0; v < 4; v++) {
      for (const [notes, g] of [[cur, w], [prev, 1 - w]]) {
        if (g <= 0.001) continue;
        const f = midi(notes[v]);
        padL += (saw(f * 0.998 * t) + saw(f * t) * 0.85) * g * 0.05;
        padR += (saw(f * 1.002 * t) + saw(f * t) * 0.85) * g * 0.05;
      }
    }
    const cut = 900;
    const al = 1 - Math.exp(-TAU * cut / SR);
    lpL += al * (padL - lpL); lpR += al * (padR - lpR);
    const fadeIn = smooth(t / 3), fadeOut = smooth((timeline.totalSeconds - t) / 3);
    L[n] = Math.tanh(lpL * 1.4) * fadeIn * fadeOut;
    R[n] = Math.tanh(lpR * 1.4) * fadeIn * fadeOut;
  }
}
function writeWav(file, nSamples, producer) {
  const fd = fs.openSync(file, 'w');
  const hdr = Buffer.alloc(44);
  const dataBytes = nSamples * 4;
  hdr.write('RIFF', 0); hdr.writeUInt32LE(36 + dataBytes, 4); hdr.write('WAVEfmt ', 8);
  hdr.writeUInt32LE(16, 16); hdr.writeUInt16LE(1, 20); hdr.writeUInt16LE(2, 22); hdr.writeUInt32LE(SR, 24);
  hdr.writeUInt32LE(SR * 4, 28); hdr.writeUInt16LE(4, 32); hdr.writeUInt16LE(16, 34); hdr.write('data', 36); hdr.writeUInt32LE(dataBytes, 40);
  fs.writeSync(fd, hdr);
  const CHUNK = SR * 10;
  for (let s0 = 0; s0 < nSamples; s0 += CHUNK) {
    const len = Math.min(CHUNK, nSamples - s0);
    const L = new Float32Array(len), R = new Float32Array(len);
    producer(s0, len, L, R);
    const buf = Buffer.alloc(len * 4);
    for (let i = 0; i < len; i++) {
      buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(L[i] * 32767))), i * 4);
      buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(R[i] * 32767))), i * 4 + 2);
    }
    fs.writeSync(fd, buf);
  }
  fs.closeSync(fd);
}
writeWav(path.join(A, 'music.wav'), N, musicBlock);

// 3) mezcla: voz a -19 LUFS, música de fondo bien por debajo con ducking real.
// Medido con earshot (18-dic): la mezcla anterior daba -16 LUFS CONSTANTE durante los 6 min enteros
// (LRA 1.7, ningun tramo baja cuando habla la voz) -> la musica tapaba la voz todo el rato.
// Fix: música bastante más baja de base (-38 LUFS, no -30) y side-chain mucho más agresivo
// (threshold más bajo = dispara con cualquier voz, ratio alto = la hunde de verdad al hablar).
const VOICE_LUFS = -19, MUSIC_LUFS = -38, MASTER_LUFS = -16;
const premix = [
  `[0:a]loudnorm=I=${VOICE_LUFS}:TP=-2:LRA=7,asplit=2[nar][key]`,
  `[1:a]highpass=f=150,loudnorm=I=${MUSIC_LUFS}:TP=-6:LRA=7[mus]`,
  '[mus][key]sidechaincompress=threshold=0.008:ratio=8:attack=25:release=400:makeup=1[duck]',
  '[nar][duck]amix=inputs=2:normalize=0:duration=longest,alimiter=limit=0.95[out]',
].join(';');
const outFile = path.join(ROOT, 'public', 'audio', 'mezcla_final.m4a');
fs.mkdirSync(path.dirname(outFile), {recursive: true});
const premixFile = path.join(A, 'premaster.wav');
ff(['-i', path.join(A, 'narration.wav'), '-i', path.join(A, 'music.wav'), '-filter_complex', premix, '-map', '[out]', '-c:a', 'pcm_s16le', '-ar', '48000', premixFile]);
const medicion = spawnSync('ffmpeg', ['-hide_banner', '-i', premixFile, '-af', 'ebur128', '-f', 'null', '-'], {encoding: 'utf8'});
const lufsMatches = [...(medicion.stderr || '').matchAll(/I:\s+(-?[\d.]+) LUFS/g)];
const measuredLufs = lufsMatches.length ? Number(lufsMatches[lufsMatches.length - 1][1]) : -23;
const gainDb = MASTER_LUFS - measuredLufs;
ff(['-i', premixFile, '-af', `volume=${gainDb.toFixed(2)}dB,alimiter=limit=0.95:level=disabled`, '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', outFile]);
console.log(`mezcla lista: ${(fs.statSync(outFile).size / 1e6).toFixed(1)} MB · ${(timeline.totalSeconds / 60).toFixed(2)} min → ${outFile}`);
