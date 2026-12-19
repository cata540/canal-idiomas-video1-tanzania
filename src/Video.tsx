import React, {useMemo} from 'react';
import {AbsoluteFill, Audio, Easing, interpolate, staticFile, useCurrentFrame} from 'remotion';
import {geoMercator, geoPath} from 'd3-geo';
import type {GeoPermissibleObjects} from 'd3-geo';
import countries from '../public/data/ne_50m_admin_0_countries.json';
import timeline from '../data/timeline.json';
import {loadFont as loadSerif} from '@remotion/google-fonts/CormorantGaramond';

const {fontFamily: SERIF} = loadSerif('normal', {weights: ['600', '700']});

// Paleta calcada de "Por Qué Se Habla Así": mar azul marino, territorio colonial en granate,
// territorio protagonista en verde, acentos en naranja/rojo para etiquetas.
const SEA = '#1b2a4a';
// Antes NEUTRAL era un khaki apagado: en el fotograma del gancho (f_hook.png) Tanzania -el pais
// protagonista de TODO el video- era la forma mas sosa de la pantalla, mas apagada que CUALQUIER
// vecino, mientras el "120" se leia encima de RD Congo. El protagonista tiene que ser el color
// mas vivo del mapa desde el fotograma 1 (como hace la competencia: la region de la que habla la
// narracion siempre es la mas saturada), no esperar a la fase colonial para destacar.
const NEUTRAL = '#c9843a';
const COLONIAL = '#b9892e';
const PROTAGONIST = '#2f6b4f';
const ACCENT = '#d94e2a';
const CREAM = '#f3ecd9';
// La competencia ("Por Que Se Habla Asi") no deja el resto del continente en un beige plano:
// cada pais vecino tiene su propio color saturado (granate, azul, verde oscuro...), asi el mapa
// nunca se queda como un lienzo vacio alrededor del pais protagonista durante los 30s+ de un
// bloque de guion. Paleta de fondo (nunca tan saturada como PROTAGONIST/COLONIAL, para que
// Tanzania y los paises resaltados sigan destacando).
const BG_PALETTE = ['#7c3f52', '#355070', '#4a6b4f', '#6b4a2f', '#5a4a6b', '#3f5f5a'];
const hashColor = (name: string) => {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return BG_PALETTE[h % BG_PALETTE.length];
};

const box = (x0: number, y0: number, x1: number, y1: number) => ({
  type: 'Polygon' as const,
  coordinates: [[[x0, y0], [x0, y1], [x1, y1], [x1, y0], [x0, y0]]],
});
const AFRICA_BOX = box(-12, -27, 46, 16);

const cl = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const W = 1920;
const H = 1080;
const FPS = timeline.fps;

const byId = new Map(timeline.sentences.map((s: any) => [s.id, s]));
const fAt = (id: number) => (byId.get(id)?.startFrame ?? 0);
const fEnd = (id: number) => (byId.get(id)?.endFrame ?? 0);

const GrainTexture: React.FC = () => (
  <AbsoluteFill
    style={{
      opacity: 0.55,
      mixBlendMode: 'overlay',
      backgroundImage:
        'repeating-linear-gradient(0deg, rgba(255,255,255,0.05) 0px, rgba(255,255,255,0.05) 1px, transparent 1px, transparent 3px),' +
        'repeating-linear-gradient(90deg, rgba(0,0,0,0.06) 0px, rgba(0,0,0,0.06) 1px, transparent 1px, transparent 3px)',
    }}
  />
);

const Vignette: React.FC = () => (
  <AbsoluteFill
    style={{background: 'radial-gradient(ellipse at center, transparent 45%, rgba(5,8,16,0.65) 100%)', pointerEvents: 'none'}}
  />
);

// --- Tarjetas de dato apiladas en el margen superior izquierdo, por "slot" para no solaparse ---
const DataCard: React.FC<{text: string; appearAt: number; fadeOutAt?: number; slot: number}> = ({text, appearAt, fadeOutAt, slot}) => {
  const frame = useCurrentFrame();
  const opIn = interpolate(frame, [appearAt, appearAt + 10], [0, 1], cl);
  const opOut = fadeOutAt ? interpolate(frame, [fadeOutAt, fadeOutAt + 14], [1, 0], cl) : 1;
  const op = Math.min(opIn, opOut);
  const y = interpolate(frame, [appearAt, appearAt + 10], [16, 0], cl);
  return (
    <div
      style={{
        position: 'absolute',
        top: 64 + slot * 62,
        left: 70,
        display: 'flex',
        alignItems: 'stretch',
        background: CREAM,
        boxShadow: '0 6px 18px rgba(0,0,0,.45)',
        opacity: op,
        transform: `translateY(${y}px)`,
        whiteSpace: 'nowrap',
      }}
    >
      <div style={{width: 7, background: ACCENT}} />
      <div
        style={{
          color: '#2a2017',
          fontFamily: SERIF,
          fontWeight: 700,
          fontSize: 28,
          letterSpacing: 1,
          textTransform: 'uppercase',
          padding: '9px 20px',
        }}
      >
        {text}
      </div>
    </div>
  );
};

const YearBadge: React.FC<{year: string; appearAt: number; fadeOutAt?: number}> = ({year, appearAt, fadeOutAt}) => {
  const frame = useCurrentFrame();
  const opIn = interpolate(frame, [appearAt, appearAt + 10], [0, 1], cl);
  const opOut = fadeOutAt ? interpolate(frame, [fadeOutAt, fadeOutAt + 14], [1, 0], cl) : 1;
  const op = Math.min(opIn, opOut);
  return (
    <div
      style={{
        position: 'absolute',
        top: 48,
        right: 70,
        background: CREAM,
        color: '#2a2017',
        fontFamily: SERIF,
        fontWeight: 700,
        fontSize: 27,
        letterSpacing: 1,
        padding: '6px 18px',
        border: '2px solid #2a2017',
        boxShadow: '0 4px 12px rgba(0,0,0,.35)',
        opacity: op,
      }}
    >
      {year}
    </div>
  );
};

const SmallDot: React.FC<{x: number; y: number; appearAt: number; fadeOutAt?: number}> = ({x, y, appearAt, fadeOutAt}) => {
  const frame = useCurrentFrame();
  const opIn = interpolate(frame, [appearAt, appearAt + 10], [0, 1], cl);
  const opOut = fadeOutAt ? interpolate(frame, [fadeOutAt, fadeOutAt + 14], [1, 0], cl) : 1;
  const op = Math.min(opIn, opOut);
  const pulse = 0.6 + 0.4 * Math.sin(frame / 14 + x);
  return (
    <div style={{position: 'absolute', left: x, top: y, opacity: op, transform: 'translate(-50%,-50%)'}}>
      <div style={{width: 7, height: 7, borderRadius: '50%', background: ACCENT, boxShadow: `0 0 0 ${3 * pulse}px ${ACCENT}55, 0 0 0 2px rgba(255,255,255,.6)`}} />
    </div>
  );
};

// Red teje una fina red de puntos y lineas punteadas sobre el territorio que se mantiene visible
// durante todo un tramo (como hace la referencia), para que el mapa nunca se quede "pelado".
const NetworkWeb: React.FC<{points: [number, number][]; links: [number, number][]; appearAt: number; fadeOutAt?: number}> = ({
  points,
  links,
  appearAt,
  fadeOutAt,
}) => {
  return (
    <>
      <svg style={{position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none'}}>
        {links.map(([a, b], i) => (
          <Route key={i} x0={points[a][0]} y0={points[a][1]} x1={points[b][0]} y1={points[b][1]} appearAt={appearAt + i * 6} fadeOutAt={fadeOutAt} />
        ))}
      </svg>
      {points.map(([x, y], i) => (
        <SmallDot key={i} x={x} y={y} appearAt={appearAt + i * 4} fadeOutAt={fadeOutAt} />
      ))}
    </>
  );
};

const Pin: React.FC<{x: number; y: number; label: string; color?: string; appearAt: number; fadeOutAt?: number; anchor?: 'center' | 'left'}> = ({
  x,
  y,
  label,
  color = ACCENT,
  appearAt,
  fadeOutAt,
  anchor = 'center',
}) => {
  const frame = useCurrentFrame();
  const opIn = interpolate(frame, [appearAt, appearAt + 10], [0, 1], cl);
  const opOut = fadeOutAt ? interpolate(frame, [fadeOutAt, fadeOutAt + 14], [1, 0], cl) : 1;
  const op = Math.min(opIn, opOut);
  const pulse = 0.7 + 0.3 * Math.sin(frame / 6);
  // anchor="left": el PUNTO se queda en su coordenada real, pero la etiqueta ancla su borde
  // DERECHO justo en el punto y crece hacia la izquierda. width:0 explicito en el contenedor
  // (en vez de confiar en que el auto-width colapse a 0 con hijos absolutos) para que right:0
  // caiga de verdad sobre el punto: con translateX(-100%+7px) la etiqueta seguia arrancando en
  // el punto y creciendo a la DERECHA, sin ningun efecto visible del transform (visto en fotograma
  // real out_final14, frame 3540: "ZANZÍBAR" seguia tocando el borde con las dos correcciones previas).
  return (
    <div style={{position: 'absolute', left: x, top: y, width: 0, height: 0, opacity: op}}>
      <div style={{position: 'absolute', left: 0, top: 0, width: 14, height: 14, borderRadius: '50%', background: color, boxShadow: `0 0 0 ${6 * pulse}px ${color}59`, transform: 'translate(-50%,-50%)'}} />
      <div
        style={{
          position: 'absolute',
          ...(anchor === 'left' ? {right: 0} : {left: 0, transform: 'translateX(-50%)'}),
          top: 13,
          background: CREAM,
          color: '#20140f',
          fontFamily: SERIF,
          fontWeight: 700,
          fontSize: 20,
          letterSpacing: 1,
          textTransform: 'uppercase',
          padding: '3px 11px',
          borderRadius: 3,
          whiteSpace: 'nowrap',
          boxShadow: '0 4px 10px rgba(0,0,0,.4)',
        }}
      >
        {label}
      </div>
    </div>
  );
};

// Flecha gruesa con punta real y flujo animado constante (como las rutas transatlanticas de la
// referencia), para marcar movimiento/union/expansion en el mapa, no solo una linea punteada quieta.
const FlowArrow: React.FC<{x0: number; y0: number; x1: number; y1: number; label?: string; appearAt: number; fadeOutAt?: number}> = ({
  x0,
  y0,
  x1,
  y1,
  label,
  appearAt,
  fadeOutAt,
}) => {
  const frame = useCurrentFrame();
  // Se para un poco antes del punto final: ahi esta la etiqueta del Pin (arriba del punto) y una
  // punta de flecha llegando hasta el final tapaba el texto (visto en fotogramas de prueba).
  const SHORTEN = 0.88;
  const tx1 = x0 + (x1 - x0) * SHORTEN;
  const ty1 = y0 + (y1 - y0) * SHORTEN;
  const draw = interpolate(frame, [appearAt, appearAt + 30], [0, 1], {...cl, easing: Easing.out(Easing.cubic)});
  const opOut = fadeOutAt ? interpolate(frame, [fadeOutAt, fadeOutAt + 16], [1, 0], cl) : 1;
  const op = Math.min(interpolate(frame, [appearAt, appearAt + 10], [0, 1], cl), opOut);
  const ex = x0 + (tx1 - x0) * draw;
  const ey = y0 + (ty1 - y0) * draw;
  const ang = Math.atan2(y1 - y0, x1 - x0);
  const ah = 16;
  const mx = (x0 + x1) / 2;
  const my = (y0 + y1) / 2 - 22;
  return (
    <>
      <svg style={{position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none'}}>
        <line
          x1={x0}
          y1={y0}
          x2={ex}
          y2={ey}
          stroke={ACCENT}
          strokeWidth={5}
          strokeDasharray="4 14"
          strokeLinecap="round"
          opacity={0.95 * op}
          style={{strokeDashoffset: -(frame % 36)}}
        />
        {draw > 0.98 && (
          <polygon
            points={`${ex},${ey} ${ex - ah * Math.cos(ang - 0.45)},${ey - ah * Math.sin(ang - 0.45)} ${ex - ah * Math.cos(ang + 0.45)},${ey - ah * Math.sin(ang + 0.45)}`}
            fill={ACCENT}
            opacity={op}
          />
        )}
      </svg>
      {label && (
        <div
          style={{
            position: 'absolute',
            left: mx,
            top: my,
            transform: 'translate(-50%,-50%)',
            opacity: op,
            background: CREAM,
            color: '#20140f',
            fontFamily: SERIF,
            fontWeight: 700,
            fontSize: 19,
            letterSpacing: 0.5,
            textTransform: 'uppercase',
            padding: '4px 12px',
            borderRadius: 3,
            whiteSpace: 'nowrap',
            boxShadow: '0 4px 10px rgba(0,0,0,.4)',
          }}
        >
          {label}
        </div>
      )}
    </>
  );
};

const Route: React.FC<{x0: number; y0: number; x1: number; y1: number; appearAt: number; fadeOutAt?: number}> = ({
  x0,
  y0,
  x1,
  y1,
  appearAt,
  fadeOutAt,
}) => {
  const frame = useCurrentFrame();
  const draw = interpolate(frame, [appearAt, appearAt + 36], [0, 1], {...cl, easing: Easing.out(Easing.cubic)});
  const opOut = fadeOutAt ? interpolate(frame, [fadeOutAt, fadeOutAt + 14], [1, 0], cl) : 1;
  // Antes solo el patron de rayas se desplazaba (strokeDashoffset): de lejos, con una linea tan
  // fina, eso se lee como una raya quieta, no como movimiento real ("3 puntos ahi sin nada, sin
  // moverse, siempre en el mismo sitio" - usuario, 20-dic). Un punto brillante que viaja de verdad
  // de un extremo a otro (como una caravana en la ruta), en bucle mientras la ruta este visible.
  const travel = ((frame - appearAt) % 70) / 70;
  const tx = x0 + (x1 - x0) * travel;
  const ty = y0 + (y1 - y0) * travel;
  const travelOp = frame > appearAt + 20 ? opOut : 0;
  return (
    <>
      <line
        x1={x0}
        y1={y0}
        x2={x0 + (x1 - x0) * draw}
        y2={y0 + (y1 - y0) * draw}
        stroke={CREAM}
        strokeWidth={3}
        strokeDasharray="2 10"
        strokeLinecap="round"
        opacity={0.85 * opOut}
        style={{strokeDashoffset: -(frame % 24)}}
      />
      <circle cx={tx} cy={ty} r={6} fill={ACCENT} opacity={0.95 * travelOp} />
      <circle cx={tx} cy={ty} r={11} fill="none" stroke={ACCENT} strokeWidth={2} opacity={0.5 * travelOp} />
    </>
  );
};

const ComparisonCard: React.FC<{
  x: number;
  y: number;
  appearAt: number;
  fadeOutAt?: number;
  leftLabel: string;
  leftColor: string;
  leftText: string;
  rightLabel: string;
  rightColor: string;
  rightText: string;
}> = ({x, y, appearAt, fadeOutAt, leftLabel, leftColor, leftText, rightLabel, rightColor, rightText}) => {
  const frame = useCurrentFrame();
  const opIn = interpolate(frame, [appearAt, appearAt + 12], [0, 1], cl);
  const opOut = fadeOutAt ? interpolate(frame, [fadeOutAt, fadeOutAt + 16], [1, 0], cl) : 1;
  const op = Math.min(opIn, opOut);
  const yOff = interpolate(frame, [appearAt, appearAt + 12], [16, 0], cl);
  const chip = (label: string, color: string) => (
    <span style={{background: color, color: '#fff', fontFamily: SERIF, fontWeight: 700, fontSize: 20, letterSpacing: 1, textTransform: 'uppercase', padding: '4px 12px', borderRadius: 4}}>
      {label}
    </span>
  );
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        opacity: op,
        transform: `translateY(${yOff}px)`,
        background: CREAM,
        borderRadius: 8,
        padding: '16px 22px',
        boxShadow: '0 10px 24px rgba(0,0,0,.45)',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
      }}
    >
      <div style={{display: 'flex', alignItems: 'center', gap: 10}}>
        {chip(leftLabel, leftColor)}
        <span style={{color: ACCENT, fontSize: 22, fontWeight: 700}}>→</span>
        {chip(rightLabel, rightColor)}
      </div>
      <div style={{fontFamily: SERIF, fontSize: 21, color: '#20140f', display: 'flex', alignItems: 'center', gap: 10}}>
        <span>{leftText}</span>
        <span style={{color: ACCENT}}>→</span>
        <span>{rightText}</span>
      </div>
    </div>
  );
};

const Bocadillo: React.FC<{text: string; sub: string; x: number; y: number; appearAt: number; fadeOutAt?: number}> = ({
  text,
  sub,
  x,
  y,
  appearAt,
  fadeOutAt,
}) => {
  const frame = useCurrentFrame();
  const opIn = interpolate(frame, [appearAt, appearAt + 14], [0, 1], cl);
  const opOut = fadeOutAt ? interpolate(frame, [fadeOutAt, fadeOutAt + 16], [1, 0], cl) : 1;
  const op = Math.min(opIn, opOut);
  const scale = interpolate(frame, [appearAt, appearAt + 14], [0.85, 1], {...cl, easing: Easing.out(Easing.back(1.5))});
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        background: CREAM,
        color: '#20140f',
        padding: '14px 26px',
        borderRadius: 10,
        boxShadow: '0 10px 24px rgba(0,0,0,.5)',
        opacity: op,
        transform: `scale(${scale})`,
        transformOrigin: 'bottom left',
      }}
    >
      <div style={{fontFamily: SERIF, fontStyle: 'italic', fontWeight: 700, fontSize: 38}}>{text}</div>
      <div style={{fontFamily: SERIF, fontSize: 19, opacity: 0.7, marginTop: 2}}>{sub}</div>
      <div style={{position: 'absolute', left: 30, bottom: -14, width: 0, height: 0, borderLeft: '14px solid transparent', borderRight: '14px solid transparent', borderTop: `14px solid ${CREAM}`}} />
    </div>
  );
};

const BigNumber: React.FC<{n: string; sub: string; appearAt: number; fadeOutAt: number}> = ({n, sub, appearAt, fadeOutAt}) => {
  const frame = useCurrentFrame();
  const op = Math.min(interpolate(frame, [appearAt, appearAt + 12], [0, 1], cl), interpolate(frame, [fadeOutAt, fadeOutAt + 14], [1, 0], cl));
  const scale = interpolate(frame, [appearAt, appearAt + 18], [0.8, 1], {...cl, easing: Easing.out(Easing.back(1.4))});
  return (
    <div style={{position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', opacity: op}}>
      <div style={{fontFamily: SERIF, fontWeight: 700, fontSize: 320, color: CREAM, textShadow: '0 10px 40px rgba(0,0,0,.6)', transform: `scale(${scale})`, lineHeight: 1}}>{n}</div>
      <div
        style={{
          marginTop: 10,
          background: ACCENT,
          color: '#fff',
          fontFamily: SERIF,
          fontWeight: 700,
          fontSize: 32,
          letterSpacing: 3,
          textTransform: 'uppercase',
          padding: '8px 24px',
          borderRadius: 4,
        }}
      >
        {sub}
      </div>
    </div>
  );
};

const TitleCard: React.FC<{appearAt: number}> = ({appearAt}) => {
  const frame = useCurrentFrame();
  const op = interpolate(frame, [appearAt, appearAt + 16], [0, 1], cl);
  const y = interpolate(frame, [appearAt, appearAt + 16], [26, 0], cl);
  return (
    <div style={{position: 'absolute', left: 70, bottom: 110, maxWidth: 1500}}>
      <div
        style={{
          display: 'inline-block',
          background: ACCENT,
          color: '#fff',
          fontFamily: SERIF,
          fontWeight: 700,
          fontSize: 27,
          letterSpacing: 2,
          textTransform: 'uppercase',
          padding: '6px 16px',
          marginBottom: 10,
          opacity: op,
        }}
      >
        Suajili venció a 120 lenguas y al inglés
      </div>
      <div
        style={{
          fontFamily: SERIF,
          fontWeight: 700,
          fontSize: 70,
          lineHeight: 1.05,
          color: CREAM,
          textShadow: '0 4px 14px rgba(0,0,0,.6)',
          opacity: op,
          transform: `translateY(${y}px)`,
        }}
      >
        El idioma que ganó la independencia
      </div>
    </div>
  );
};

// Tarjeta de cita/palabra, estilo "farina -> harina" o "izquierda <- ezkerra" de la competencia:
// una frase o termino destacado en una tarjeta flotante con textura papel.
const QuoteCard: React.FC<{quote: string; translation: string; x: number; y: number; appearAt: number; fadeOutAt?: number}> = ({
  quote,
  translation,
  x,
  y,
  appearAt,
  fadeOutAt,
}) => {
  const frame = useCurrentFrame();
  const opIn = interpolate(frame, [appearAt, appearAt + 12], [0, 1], cl);
  const opOut = fadeOutAt ? interpolate(frame, [fadeOutAt, fadeOutAt + 14], [1, 0], cl) : 1;
  const op = Math.min(opIn, opOut);
  const scale = interpolate(frame, [appearAt, appearAt + 16], [0.85, 1], {...cl, easing: Easing.out(Easing.back(1.3))});
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        background: CREAM,
        borderRadius: 8,
        padding: '18px 26px',
        boxShadow: '0 10px 30px rgba(0,0,0,.5)',
        opacity: op,
        transform: `scale(${scale})`,
        textAlign: 'center',
        maxWidth: 420,
      }}
    >
      <div style={{fontFamily: SERIF, fontWeight: 700, fontSize: 34, color: '#1b1510', lineHeight: 1.15}}>{quote}</div>
      <div style={{fontFamily: SERIF, fontWeight: 600, fontSize: 21, color: ACCENT, marginTop: 6, letterSpacing: 0.5}}>{translation}</div>
    </div>
  );
};

// Barras comparativas horizontales, estilo "la habla 30,2% / la usa tanto o mas 17,5%" de la competencia.
const StatBar: React.FC<{
  rows: {label: string; pct: number; color: string}[];
  x: number;
  y: number;
  appearAt: number;
  fadeOutAt?: number;
}> = ({rows, x, y, appearAt, fadeOutAt}) => {
  const frame = useCurrentFrame();
  const opIn = interpolate(frame, [appearAt, appearAt + 12], [0, 1], cl);
  const opOut = fadeOutAt ? interpolate(frame, [fadeOutAt, fadeOutAt + 14], [1, 0], cl) : 1;
  const op = Math.min(opIn, opOut);
  const maxW = 260;
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        background: CREAM,
        borderRadius: 8,
        padding: '18px 22px',
        boxShadow: '0 10px 30px rgba(0,0,0,.5)',
        opacity: op,
        minWidth: 420,
      }}
    >
      {rows.map((r, i) => {
        const w = interpolate(frame, [appearAt + 10 + i * 10, appearAt + 36 + i * 10], [0, (r.pct / 100) * maxW], cl);
        return (
          <div key={i} style={{display: 'flex', alignItems: 'center', gap: 14, marginTop: i === 0 ? 0 : 12}}>
            <div style={{fontFamily: SERIF, fontWeight: 600, fontSize: 19, color: '#1b1510', width: 210}}>{r.label}</div>
            <div style={{width: maxW, height: 20, background: '#e4dcc4', borderRadius: 4, overflow: 'hidden'}}>
              <div style={{width: w, height: '100%', background: r.color, borderRadius: 4}} />
            </div>
            <div style={{fontFamily: SERIF, fontWeight: 700, fontSize: 20, color: r.color, width: 60}}>{r.pct}%</div>
          </div>
        );
      })}
    </div>
  );
};

// Pictograma de personas: fila de iconos, una parte coloreada, estilo "jovenes 16-24 anos" de la competencia.
const PersonGrid: React.FC<{
  title: string;
  total: number;
  filled: number;
  color: string;
  x: number;
  y: number;
  appearAt: number;
  fadeOutAt?: number;
}> = ({title, total, filled, color, x, y, appearAt, fadeOutAt}) => {
  const frame = useCurrentFrame();
  const opIn = interpolate(frame, [appearAt, appearAt + 12], [0, 1], cl);
  const opOut = fadeOutAt ? interpolate(frame, [fadeOutAt, fadeOutAt + 14], [1, 0], cl) : 1;
  const op = Math.min(opIn, opOut);
  const cols = 10;
  const rows = Math.ceil(total / cols);
  const revealed = Math.floor(interpolate(frame, [appearAt + 8, appearAt + 50], [0, total], {...cl, easing: Easing.out(Easing.cubic)}));
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        background: '#141a24',
        borderRadius: 8,
        padding: '16px 20px',
        boxShadow: '0 10px 30px rgba(0,0,0,.5)',
        opacity: op,
      }}
    >
      <div style={{fontFamily: SERIF, fontWeight: 700, fontSize: 16, color: CREAM, marginBottom: 10, letterSpacing: 0.5}}>{title}</div>
      <div style={{display: 'grid', gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: 6, width: cols * 22}}>
        {Array.from({length: total}).map((_, i) => {
          const isFilled = i < filled;
          const shown = i < revealed;
          return (
            <div
              key={i}
              style={{
                width: 16,
                height: 16,
                borderRadius: '50% 50% 45% 45%',
                background: shown ? (isFilled ? color : '#4a5568') : 'transparent',
                opacity: shown ? 1 : 0,
                transition: 'none',
              }}
            />
          );
        })}
      </div>
    </div>
  );
};

// Balanza de iconos: dos platillos con icono-personas, estilo "Roma vs vascones" de la competencia.
// La propia balanza se inclina hacia el lado con mas iconos (fisica real, no solo decorativa).
const BalanceScale: React.FC<{
  title: string;
  x: number;
  y: number;
  appearAt: number;
  fadeOutAt?: number;
  leftLabel: string;
  leftColor: string;
  leftCount: number;
  rightLabel: string;
  rightColor: string;
  rightCount: number;
}> = ({title, x, y, appearAt, fadeOutAt, leftLabel, leftColor, leftCount, rightLabel, rightColor, rightCount}) => {
  const frame = useCurrentFrame();
  const opIn = interpolate(frame, [appearAt, appearAt + 14], [0, 1], cl);
  const opOut = fadeOutAt ? interpolate(frame, [fadeOutAt, fadeOutAt + 16], [1, 0], cl) : 1;
  const op = Math.min(opIn, opOut);
  const settle = interpolate(frame, [appearAt + 10, appearAt + 50], [0, 1], {...cl, easing: Easing.out(Easing.cubic)});
  const diff = leftCount - rightCount;
  const norm = Math.max(-1, Math.min(1, diff / Math.max(leftCount, rightCount, 1)));
  const tiltDeg = norm * 9 * settle; // positivo = izquierda pesa mas
  const beamW = 250;
  const dotGrid = (n: number, color: string) => (
    <div style={{display: 'flex', flexWrap: 'wrap', width: 66, gap: 3, justifyContent: 'center'}}>
      {Array.from({length: n}).map((_, i) => (
        <div key={i} style={{width: 10, height: 10, borderRadius: '50% 50% 45% 45%', background: color}} />
      ))}
    </div>
  );
  return (
    <div style={{position: 'absolute', left: x, top: y, opacity: op, width: 430}}>
      <div style={{background: '#141a24', borderRadius: 10, padding: '20px 24px 24px', boxShadow: '0 12px 34px rgba(0,0,0,.55)'}}>
        <div style={{fontFamily: SERIF, fontWeight: 700, fontSize: 17, color: CREAM, marginBottom: 20, letterSpacing: 0.5, textAlign: 'center'}}>
          {title}
        </div>
        <div style={{position: 'relative', height: 142, display: 'flex', justifyContent: 'center'}}>
          <div
            style={{
              position: 'absolute',
              bottom: 0,
              left: '50%',
              transform: 'translateX(-50%)',
              width: 0,
              height: 0,
              borderLeft: '15px solid transparent',
              borderRight: '15px solid transparent',
              borderBottom: '42px solid #3a4454',
            }}
          />
          <div
            style={{
              position: 'absolute',
              bottom: 40,
              left: '50%',
              width: beamW,
              height: 5,
              background: '#8a94a6',
              borderRadius: 3,
              transformOrigin: 'center',
              transform: `translateX(-50%) rotate(${-tiltDeg}deg)`,
            }}
          />
          <div
            style={{
              position: 'absolute',
              bottom: 40,
              left: `calc(50% - ${beamW / 2}px)`,
              transform: `translateY(${tiltDeg * 2.6}px)`,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
            }}
          >
            <div style={{width: 1, height: 32, background: '#8a94a6'}} />
            <div
              style={{
                minWidth: 78,
                minHeight: 48,
                background: '#1d2531',
                border: `2px solid ${leftColor}`,
                borderRadius: '0 0 28px 28px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '7px 5px',
              }}
            >
              {dotGrid(leftCount, leftColor)}
            </div>
          </div>
          <div
            style={{
              position: 'absolute',
              bottom: 40,
              left: `calc(50% + ${beamW / 2}px)`,
              transform: `translateX(-100%) translateY(${-tiltDeg * 2.6}px)`,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
            }}
          >
            <div style={{width: 1, height: 32, background: '#8a94a6'}} />
            <div
              style={{
                minWidth: 78,
                minHeight: 48,
                background: '#1d2531',
                border: `2px solid ${rightColor}`,
                borderRadius: '0 0 28px 28px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '7px 5px',
              }}
            >
              {dotGrid(rightCount, rightColor)}
            </div>
          </div>
        </div>
        <div style={{display: 'flex', justifyContent: 'space-between', marginTop: 6}}>
          <span style={{fontFamily: SERIF, fontWeight: 700, fontSize: 15, color: leftColor}}>{leftLabel}</span>
          <span style={{fontFamily: SERIF, fontWeight: 700, fontSize: 15, color: rightColor}}>{rightLabel}</span>
        </div>
      </div>
    </div>
  );
};

export const Video: React.FC = () => {
  const frame = useCurrentFrame();

  const geo = useMemo(() => {
    const projection = geoMercator().fitExtent([[0, 0], [W, H]], AFRICA_BOX as GeoPermissibleObjects);
    const gp = geoPath(projection);
    const feats = (countries as any).features as any[];
    const kept = feats.map((f) => ({name: f.properties.NAME as string, d: gp(f) || ''})).filter((p) => p.d);
    const pt = (lon: number, lat: number) => projection([lon, lat])!;
    return {
      kept,
      dar: pt(39.28, -6.8),
      zanzibar: pt(39.19, -6.16),
      kilwa: pt(39.5, -8.97),
      mombasa: pt(39.66, -4.05),
      nairobi: pt(36.82, -1.28),
      lagos: pt(3.39, 6.45),
      kinshasa: pt(15.3, -4.32),
      tanzaniaCenter: pt(34.9, -6.4),
      nyererePin: pt(39.0, -6.9),
      sukuma: pt(33.0, -2.5),
      chagga: pt(37.35, -3.35),
      haya: pt(31.8, -1.3),
      dodoma: pt(35.74, -6.17),
      tabora: pt(32.8, -5.02),
      mbeya: pt(33.45, -8.9),
      arusha: pt(36.68, -3.37),
    };
  }, []);

  // ---- Fases de color del territorio (por frase real, no por tiempo inventado) ----
  const colonialIn = interpolate(frame, [fAt(17), fAt(17) + 24], [0, 1], cl); // neutro -> colonial (alemán, luego británico)
  const independenceIn = interpolate(frame, [fAt(35), fAt(38) + 20], [0, 1], cl); // colonial -> verde (Nyerere)
  const comparisonIn = interpolate(frame, [fAt(46), fAt(47) + 20], [0, 1], cl); // resalta vecinos en granate

  // ---- Empuje/reencuadre de cámara: 5 posiciones reales a lo largo del vídeo ----
  // 1) Apertura: plano general de África. 2) Costa suajili (causa 1). 3) Tanzania/Zanzíbar (causas 2-4).
  // 4) Plano general de nuevo para comparar vecinos. 5) Cierre en Tanzania.
  const seg = (a: number, b: number) => interpolate(frame, [a, b], [0, 1], {...cl, easing: Easing.inOut(Easing.cubic)});
  const snap = (a: number, b: number) => interpolate(frame, [a, b], [0, 1], {...cl, easing: Easing.out(Easing.cubic)});
  // Gancho: 3 empujes rápidos y perceptibles (no una deriva lenta continua), con "holds" entre medias.
  const hookPush1 = snap(20, 55); // posicion 1->2: salto rapido nada mas arrancar
  const hookPush2 = snap(260, 300); // posicion 2->3: segundo salto, cuando entra la 2a data card
  const hookPush3 = snap(560, 620); // posicion 3->4: tercer salto, antes de decir "Tanzania"
  // Tramo "costa suajili" (frases 10-16, ~45s-93s): saltos de cámara ligados a la narración (Kilwa/Mombasa/Zanzíbar).
  // Como la competencia: entre saltos la cámara se queda quieta y es el CONTENIDO (tarjetas, pictogramas) el que se mueve.
  const pushMombasa = snap(1400, 1460); // "Kilwa, Mombasa o Zanzíbar"
  const pushZanzibar1 = snap(1650, 1710); // comerciantes árabes y persas
  const pushZanzibar2 = snap(2060, 2120); // sultanes árabes en Zanzíbar
  const pullWideCoast = snap(2320, 2380); // "lengua de referencia de todo ese comercio"
  const toColonial = seg(fEnd(16), fAt(17) + 30);
  // Tramo colonial (frases 17-44, ~94s-270s): saltos ligados a la narración, el resto lo llevan las tarjetas/pictogramas.
  const pushBritish = snap(3860, 3920); // "pasa a manos británicas" (id22)
  const pushElite = snap(4610, 4680); // "inglés para la élite, suajili para la vida diaria" (id26)
  const pushZanzibarStory = snap(5240, 5310); // "aquí llega Zanzíbar" (id28)
  const pullUnion = snap(5800, 5870); // "se une al Tanganica... Tanzania" (id31-32)
  const pushNyerereFrame = snap(6500, 6560); // justo antes del tramo de Nyerere (id35)
  const pushNyerereMid = snap(7090, 7150); // "Nyerere hizo justo lo contrario" (id37)
  const pullBack = seg(fAt(45), fAt(46) + 10);
  // Comparacion con vecinos (frases 46-50, ~285s-321s): un pais distinto cada vez, no un plano general fijo.
  const pushKenya = snap(8700, 8760); // Kenia (id47)
  const pushNigeria = snap(8990, 9050); // Nigeria (id48)
  const pushDRC = snap(9330, 9390); // RD Congo (id49)
  const toFinal = seg(fAt(51), fAt(52) + 20);
  const pushCloseOut = snap(10220, 10280); // pequeno ultimo ajuste en el cierre, nunca clavado del todo

  // combinamos las transiciones en una única posición de cámara (último movimiento gana)
  // Antes camX/camY arrancaba en 50/50 (centro geometrico del AFRICA_BOX, que cae sobre RD Congo,
  // en el centro real del continente): el "120" del gancho (BigNumber, centrado en pantalla) se
  // leia encima de Congo, no de Tanzania, el pais del que habla TODO el video (visto en f_hook.png).
  // 55% no bastaba: en el fotograma real (d_50.png) el "120" seguia cayendo sobre RD Congo, solo
  // un poco mas desplazado. Centrado de verdad (95%) para que el gancho arranque sobre el pais
  // protagonista, no sobre su vecino.
  const initTzX = (geo.tanzaniaCenter[0] / W) * 100, initTzY = (geo.tanzaniaCenter[1] / H) * 100;
  let camScale = 1, camX = 50 + (initTzX - 50) * 0.95, camY = 50 + (initTzY - 50) * 0.95;
  const lerpCam = (p: number, scale: number, x: number, y: number) => {
    camScale = camScale + (scale - camScale) * p;
    camX = camX + (x - camX) * p;
    camY = camY + (y - camY) * p;
  };
  const kilwaX = (geo.kilwa[0] / W) * 100, kilwaY = (geo.kilwa[1] / H) * 100;
  const mombasaX = (geo.mombasa[0] / W) * 100, mombasaY = (geo.mombasa[1] / H) * 100;
  const zanzibarX = (geo.zanzibar[0] / W) * 100, zanzibarY = (geo.zanzibar[1] / H) * 100;
  // El mapa base (AFRICA_BOX) encaja TODO el Africa subsahariana en el encuadre: Tanzania por si
  // sola ocupa solo ~17% del ancho a escala 1. Un zoom de 1.2x-2.8x (visto en fotogramas de prueba)
  // deja medio continente vacio alrededor del pais protagonista. Para que Tanzania/la costa llenen
  // de verdad la pantalla (como hace la competencia) hace falta bastante mas zoom en los planos
  // cercanos; solo los planos de comparacion con varios vecinos a la vez se quedan mas abiertos.
  {/* Antes el destino de hookPush1 se calculaba sobre Kilwa*0.35 (quedaba en ~59%, muy cerca del
      centro real del encuadre, que es RD Congo): como el "120" se queda en pantalla mucho mas
      tiempo que lo que dura este empuje (manteniendo esta posicion durante toda su "espera" hasta
      hookPush2), el titulo se leia sobre Congo, no sobre Tanzania (visto en fotograma real
      d_50.png, identico antes y despues del primer intento de centrar la camara inicial: el
      "hold" posterior a hookPush1 borraba ese ajuste). Destino ligado de verdad a Tanzania. */}
  lerpCam(hookPush1, 2.2, 50 + (initTzX - 50) * 0.85, 50 + (initTzY - 50) * 0.85);
  lerpCam(hookPush2, 3.0, 50 + (kilwaX - 50) * 0.7, 50 + (kilwaY - 50) * 0.7);
  lerpCam(hookPush3, 3.8, kilwaX, kilwaY);
  lerpCam(pushMombasa, 3.6, mombasaX, mombasaY);
  lerpCam(pushZanzibar1, 4.2, zanzibarX, zanzibarY);
  lerpCam(pushZanzibar2, 4.6, zanzibarX, zanzibarY - 1.5);
  lerpCam(pullWideCoast, 2.6, (kilwaX + zanzibarX) / 2, (kilwaY + zanzibarY) / 2);
  const tzX = (geo.tanzaniaCenter[0] / W) * 100, tzY = (geo.tanzaniaCenter[1] / H) * 100;
  // Saltos ligados a la narración; entre medias la cámara se queda quieta y el contenido lleva el peso (como la competencia).
  lerpCam(toColonial, 4.8, tzX, tzY);
  lerpCam(pushBritish, 3.8, tzX + 3, tzY - 3);
  lerpCam(pushElite, 5.2, tzX - 2, tzY + 2);
  lerpCam(pushZanzibarStory, 3.8, zanzibarX - 2, zanzibarY + 2);
  lerpCam(pullUnion, 2.6, (tzX + zanzibarX) / 2, (tzY + zanzibarY) / 2);
  lerpCam(pushNyerereFrame, 4.6, tzX, tzY);
  lerpCam(pushNyerereMid, 4.8, tzX + 1.5, tzY - 1.2);
  lerpCam(pullBack, 1.8, 50, 48);
  // Centro desplazado hacia el pais vecino pero sin llegar a su punto exacto: a ese zoom la
  // etiqueta (mas ancha que el punto) se salia del encuadre por el lado (visto en fotograma
  // de prueba: "NIGERIA"/"TANZANIA" cortadas contra el borde). Blend 65/35 con el centro de
  // Tanzania deja margen real a ambos lados.
  const nairobiX = (geo.nairobi[0] / W) * 100, nairobiY = (geo.nairobi[1] / H) * 100;
  const lagosX = (geo.lagos[0] / W) * 100, lagosY = (geo.lagos[1] / H) * 100;
  const kinshasaX = (geo.kinshasa[0] / W) * 100, kinshasaY = (geo.kinshasa[1] / H) * 100;
  // d_9300 (frame dentro del hold de pushNigeria) seguia cortando "KENIA"/"TANZANIA" por la
  // derecha: con las 4 etiquetas de la comparacion visibles a la vez el margen real es mucho
  // menor del que parece, y la deriva (+-3.5) puede empujarlo justo al borde en el peor momento.
  // Mas centrado en Tanzania (75/25) y escala menor para dejar colchon de verdad.
  lerpCam(pushKenya, 1.7, nairobiX * 0.55 + tzX * 0.45, nairobiY * 0.55 + tzY * 0.45);
  lerpCam(pushNigeria, 1.5, lagosX * 0.55 + tzX * 0.45, lagosY * 0.55 + tzY * 0.45);
  lerpCam(pushDRC, 1.55, kinshasaX * 0.55 + tzX * 0.45, kinshasaY * 0.55 + tzY * 0.45);
  // d_9800 seguia cortando "NIGERIA" por la esquina: centrado solo en Tanzania, el pais mas
  // lejano (Nigeria, al otro extremo del continente) se sale del encuadre. Centro = media real
  // de los 4 paises de la comparacion, no solo el protagonista.
  const allX = (nairobiX + lagosX + kinshasaX + tzX) / 4;
  const allY = (nairobiY + lagosY + kinshasaY + tzY) / 4;
  lerpCam(toFinal, 1.3, allX, allY);
  // Quinto corte, visto en DOS fotogramas distintos del mismo hold (345s Y 348s): a 3.2x la
  // deriva todavia lo empuja fuera por la derecha mas tarde en el plano. Bajado mas en serio
  // y centro mas a la izquierda -- este es el ultimo plano del vídeo, tiene que quedar limpio
  // en TODO el hold, no solo al principio.
  lerpCam(pushCloseOut, 2.1, tzX - 4, tzY + 0.6);

  // Deriva continua: la cámara nunca queda pixel a pixel congelada, aunque no haya un empuje
  // grande en ese tramo (regla: nada de pantalla fija). Medido en fotogramas exactos (18-dic):
  // la amplitud anterior (0.02 / 1.3 / 1.0) era literalmente invisible a ojo -- comparando
  // fotogramas reales con 14s de diferencia la posicion no se movia ni un pixel. Subida de
  // verdad para que se note en cualquier plano, con periodo mas corto para que se perciba
  // dentro de la duracion tipica de un plano (8-12s), no solo en un ciclo de 20s+.
  const drift = 1 + 0.05 * Math.sin(frame / 50);
  const driftX = camX + 3.5 * Math.sin(frame / 65);
  const driftY = camY + 2.0 * Math.cos(frame / 78);

  // Desenfoque de profundidad de campo detras de la balanza (id24-25), como en el fotograma
  // real de la competencia (frame_0033 de "Por Que Se Habla Asi"): el mapa queda borroso de
  // fondo y el icono-grafico en primer plano se ve nitido, no es parte del mismo plano 2D.
  const mapBlur = interpolate(
    frame,
    [fAt(24) - 10, fAt(24) + 10, fAt(25) - 10, fAt(25) + 10],
    [0, 7, 7, 0],
    cl
  );

  return (
    <AbsoluteFill style={{background: SEA, overflow: 'hidden'}}>
      <Audio src={staticFile('audio/mezcla_final.m4a')} />
      <AbsoluteFill
        style={{
          transform: `scale(${camScale * drift})`,
          transformOrigin: `${driftX}% ${driftY}%`,
          filter: `blur(${mapBlur}px)`,
        }}
      >
        <svg width={W} height={H} style={{position: 'absolute', inset: 0}}>
          {geo.kept.map((p) => {
            const comparisonTarget = ['Kenya', 'Nigeria', 'Dem. Rep. Congo'].includes(p.name);
            const isTanzania = p.name === 'Tanzania';
            let fill = hashColor(p.name);
            if (isTanzania) {
              const colonial = `color-mix(in srgb, ${NEUTRAL}, ${COLONIAL} ${colonialIn * 100}%)`;
              fill = `color-mix(in srgb, ${colonial}, ${PROTAGONIST} ${independenceIn * 100}%)`;
            } else if (comparisonTarget) {
              {/* Antes color-mix partia de #cdbfa0 (beige plano viejo), no de su propio hashColor:
                  como RD Congo es enorme, se veia una mancha beige gigante tapando el color nuevo
                  durante los 285s previos a la comparacion final (visto en fotograma real t=95s,
                  full_95.png: region tan sin relacion con ningun color de BG_PALETTE). */}
              fill = `color-mix(in srgb, ${hashColor(p.name)}, ${COLONIAL} ${comparisonIn * 100}%)`;
            }
            return <path key={p.name} d={p.d} fill={fill} stroke={CREAM} strokeWidth={2} />;
          })}
          <Route x0={geo.kilwa[0]} y0={geo.kilwa[1]} x1={geo.mombasa[0]} y1={geo.mombasa[1]} appearAt={fAt(11)} fadeOutAt={fAt(17)} />
        </svg>

        <Pin x={geo.kilwa[0]} y={geo.kilwa[1]} label="Kilwa" appearAt={fAt(11)} fadeOutAt={fAt(17)} />
        <Pin x={geo.mombasa[0]} y={geo.mombasa[1]} label="Mombasa" appearAt={fAt(11) + 8} fadeOutAt={fAt(17)} />
        {/* fadeOutAt bajado de fAt(22) a fEnd(16): la camara "toColonial" recentra en Tanzania
            continental justo despues de fEnd(16) (fotograma real: a partir de ahi el punto de
            Zanzibar cae en x=2046px, fuera de los 1920px del encuadre -- ningun anclaje de CSS
            arregla un punto que esta literalmente fuera de pantalla, visto con la proyeccion real). */}
        <Pin x={geo.zanzibar[0]} y={geo.zanzibar[1]} label="Zanzíbar" appearAt={fAt(14)} fadeOutAt={fEnd(16)} anchor="left" />
        {/* Tramo costero (10-17): antes solo una ruta fija Kilwa-Mombasa durante 5 tarjetas
            seguidas ("pantallas vacias, no hay puntos largos sincronizados" - usuario, 20-dic).
            Una red nueva por tarjeta, siempre con conexiones largas de punta a punta de la costa. */}
        <NetworkWeb points={[geo.dar, geo.kilwa, geo.dodoma]} links={[[0, 1], [0, 2]]} appearAt={fAt(10)} fadeOutAt={fAt(12)} />
        <NetworkWeb points={[geo.kilwa, geo.mombasa, geo.tabora]} links={[[0, 1], [0, 2]]} appearAt={fAt(12)} fadeOutAt={fAt(14)} />
        <NetworkWeb points={[geo.zanzibar, geo.dar, geo.mombasa]} links={[[0, 1], [1, 2]]} appearAt={fAt(14)} fadeOutAt={fAt(15)} />
        <NetworkWeb points={[geo.zanzibar, geo.kilwa, geo.mombasa, geo.dar]} links={[[0, 1], [0, 2], [0, 3]]} appearAt={fAt(15)} fadeOutAt={fAt(16)} />
        <NetworkWeb points={[geo.mombasa, geo.zanzibar, geo.dodoma]} links={[[0, 1], [1, 2]]} appearAt={fAt(16)} fadeOutAt={fAt(17)} />

        {/* 4 bloques de 5-7 frases cada uno (hasta 54s SIN que la red cambiara) seguia sin bastar
            ("no hay los puntos esos largos de sitio a sitio sincronizados con el guion" - usuario,
            20-dic, tras la primera division en 4). Una red NUEVA por cada frase/tarjeta real (como
            hace la competencia: la linea punteada crece o salta de sitio en cada beat del guion),
            siempre con al menos una conexion larga de punta a punta del pais, nunca el mismo trazado
            quieto mientras el cartel de arriba va cambiando de texto por debajo. */}
        <NetworkWeb points={[geo.dar, geo.tabora, geo.mbeya]} links={[[0, 1], [1, 2]]} appearAt={fAt(17)} fadeOutAt={fAt(18)} />
        <NetworkWeb points={[geo.tabora, geo.mbeya, geo.dodoma]} links={[[0, 1], [0, 2]]} appearAt={fAt(18)} fadeOutAt={fAt(19)} />
        <NetworkWeb points={[geo.dodoma, geo.arusha, geo.dar]} links={[[0, 1], [0, 2]]} appearAt={fAt(19)} fadeOutAt={fAt(20)} />
        <NetworkWeb points={[geo.dar, geo.zanzibar, geo.mombasa]} links={[[0, 1], [1, 2]]} appearAt={fAt(20)} fadeOutAt={fAt(21)} />
        <NetworkWeb points={[geo.arusha, geo.tabora, geo.dar]} links={[[0, 1], [1, 2]]} appearAt={fAt(21)} fadeOutAt={fAt(22)} />
        <NetworkWeb points={[geo.dar, geo.zanzibar, geo.tabora, geo.mbeya]} links={[[0, 1], [0, 2], [2, 3]]} appearAt={fAt(22)} fadeOutAt={fAt(24)} />
        <NetworkWeb points={[geo.mbeya, geo.dodoma, geo.arusha]} links={[[0, 1], [1, 2]]} appearAt={fAt(25)} fadeOutAt={fAt(26)} />
        <NetworkWeb points={[geo.sukuma, geo.tabora, geo.mbeya]} links={[[0, 1], [1, 2]]} appearAt={fAt(26)} fadeOutAt={fAt(27)} />
        <NetworkWeb points={[geo.dar, geo.zanzibar, geo.dodoma]} links={[[0, 1], [0, 2]]} appearAt={fAt(27)} fadeOutAt={fAt(28)} />
        <NetworkWeb points={[geo.zanzibar, geo.dar, geo.tabora, geo.sukuma]} links={[[0, 1], [1, 2], [2, 3]]} appearAt={fAt(28)} fadeOutAt={fAt(30)} />
        <NetworkWeb points={[geo.zanzibar, geo.mombasa, geo.dar]} links={[[0, 1], [0, 2]]} appearAt={fAt(30)} fadeOutAt={fAt(31)} />
        <NetworkWeb points={[geo.dar, geo.dodoma, geo.arusha]} links={[[0, 1], [1, 2]]} appearAt={fAt(31)} fadeOutAt={fAt(33)} />
        <NetworkWeb points={[geo.dodoma, geo.tabora, geo.mbeya]} links={[[0, 1], [1, 2]]} appearAt={fAt(33)} fadeOutAt={fAt(34)} />
        <NetworkWeb points={[geo.dar, geo.sukuma, geo.chagga]} links={[[0, 1], [1, 2]]} appearAt={fAt(34)} fadeOutAt={fAt(35)} />
        <NetworkWeb points={[geo.dar, geo.haya, geo.chagga, geo.sukuma]} links={[[0, 1], [0, 2], [0, 3]]} appearAt={fAt(35)} fadeOutAt={fAt(36)} />
        <NetworkWeb points={[geo.dodoma, geo.mbeya, geo.tabora]} links={[[0, 1], [0, 2]]} appearAt={fAt(36)} fadeOutAt={fAt(38)} />
        <NetworkWeb points={[geo.dar, geo.sukuma, geo.haya, geo.chagga, geo.arusha]} links={[[0, 1], [1, 2], [0, 3], [3, 4]]} appearAt={fAt(38)} fadeOutAt={fAt(40)} />
        <NetworkWeb points={[geo.dar, geo.zanzibar, geo.dodoma, geo.tabora]} links={[[0, 1], [0, 2], [2, 3]]} appearAt={fAt(40)} fadeOutAt={fAt(42)} />
        <NetworkWeb points={[geo.dodoma, geo.arusha, geo.mbeya, geo.sukuma]} links={[[0, 1], [0, 2], [0, 3]]} appearAt={fAt(42)} fadeOutAt={fAt(44)} />
        <Pin x={geo.zanzibar[0]} y={geo.zanzibar[1]} label="Zanzíbar" color={PROTAGONIST} appearAt={fAt(28)} fadeOutAt={fAt(32)} anchor="left" />
        {/* Sin fadeOutAt se quedaba para siempre y chocaba con "Julius Nyerere" (mismo punto
            geografico, Dar es Salaam) en cuanto ese pin aparecia en fAt(35): se leia "JULIUS
            NYERERE ZANIA" superpuesto (visto en hoja de contactos real, out_final15). */}
        {/* fadeOutAt 20 frames antes de fAt(35): el fade-in de "Julius Nyerere" (10f) y el
            fade-out de este pin (14f) se solapaban en el instante exacto en que aparece Nyerere
            -- visto con cobertura densa cada 2s, se leian las dos etiquetas a la vez ~0.5s. */}
        <Pin x={geo.dar[0]} y={geo.dar[1]} label="Tanzania" color={PROTAGONIST} appearAt={fAt(32)} fadeOutAt={fAt(35) - 20} />
        <Pin x={geo.nyererePin[0]} y={geo.nyererePin[1]} label="Julius Nyerere" color={PROTAGONIST} appearAt={fAt(35)} fadeOutAt={fAt(42)} anchor="left" />
        <Pin x={geo.sukuma[0]} y={geo.sukuma[1]} label="Sukuma" appearAt={fAt(39)} fadeOutAt={fAt(42)} />
        <Pin x={geo.chagga[0]} y={geo.chagga[1]} label="Chagga" appearAt={fAt(39) + 10} fadeOutAt={fAt(42)} />
        <Pin x={geo.haya[0]} y={geo.haya[1]} label="Haya" appearAt={fAt(39) + 20} fadeOutAt={fAt(42)} />

        <Pin x={geo.nairobi[0]} y={geo.nairobi[1]} label="Kenia: inglés" color={COLONIAL} appearAt={fAt(47)} fadeOutAt={fAt(52)} />
        <FlowArrow x0={geo.dar[0]} y0={geo.dar[1]} x1={geo.nairobi[0]} y1={geo.nairobi[1]} appearAt={fAt(47)} fadeOutAt={fAt(52)} />
        <Pin x={geo.lagos[0]} y={geo.lagos[1]} label="Nigeria: inglés" color={COLONIAL} appearAt={fAt(48)} fadeOutAt={fAt(52)} />
        <FlowArrow x0={geo.dar[0]} y0={geo.dar[1]} x1={geo.lagos[0]} y1={geo.lagos[1]} appearAt={fAt(48)} fadeOutAt={fAt(52)} />
        <Pin x={geo.kinshasa[0]} y={geo.kinshasa[1]} label="RDC: francés" color={COLONIAL} appearAt={fAt(49)} fadeOutAt={fAt(52)} />
        <FlowArrow x0={geo.dar[0]} y0={geo.dar[1]} x1={geo.kinshasa[0]} y1={geo.kinshasa[1]} appearAt={fAt(49)} fadeOutAt={fAt(52)} />
      </AbsoluteFill>

      <GrainTexture />
      <Vignette />

      {/* Antes una sola red fija 45s (fAt(1) a fAt(10)) sin cambiar nada. Partida en 3 para que
          la red crezca de verdad a la vez que cambian las tarjetas de texto del gancho. */}
      <NetworkWeb
        points={[geo.dar, geo.zanzibar, geo.dodoma]}
        links={[[1, 0], [0, 2]]}
        appearAt={fAt(1)}
        fadeOutAt={fAt(5)}
      />
      <NetworkWeb
        points={[geo.dar, geo.zanzibar, geo.dodoma, geo.tabora, geo.arusha]}
        links={[[1, 0], [0, 2], [2, 3], [2, 4]]}
        appearAt={fAt(5)}
        fadeOutAt={fAt(7)}
      />
      <NetworkWeb
        points={[geo.dar, geo.zanzibar, geo.dodoma, geo.tabora, geo.arusha, geo.mbeya, geo.sukuma, geo.chagga, geo.haya]}
        links={[[0, 2], [2, 3], [2, 4], [2, 5], [3, 6], [4, 7], [3, 8], [1, 0]]}
        appearAt={fAt(7)}
        fadeOutAt={fAt(10)}
      />
      <BigNumber n="120" sub="lenguas en un solo país" appearAt={fAt(1)} fadeOutAt={fEnd(2) + 14} />
      <DataCard text="Y NINGUNA ES LA QUE LOS UNE" slot={0} appearAt={fAt(3)} fadeOutAt={fAt(5)} />
      <DataCard text="TAMPOCO ES EL INGLÉS COLONIAL" slot={0} appearAt={fAt(5)} fadeOutAt={fAt(7)} />
      <Pin x={geo.tanzaniaCenter[0]} y={geo.tanzaniaCenter[1]} label="Tanzania" appearAt={fAt(7)} fadeOutAt={fAt(9)} />
      <Bocadillo text="Jambo!" sub="suajili" x={1300} y={640} appearAt={fAt(8)} fadeOutAt={fAt(10)} />

      <YearBadge year="+1000 d.C." appearAt={fAt(10)} fadeOutAt={fAt(17)} />
      <DataCard text="+1000 AÑOS DE COMERCIO COSTERO" slot={0} appearAt={fAt(10)} fadeOutAt={fAt(12)} />
      <DataCard text="BANTÚES, ÁRABES Y PERSAS EN LA MISMA COSTA" slot={0} appearAt={fAt(12)} fadeOutAt={fAt(14)} />
      <QuoteCard
        quote="safari"
        translation="del árabe «safar» (viaje): bantú + árabe, la lengua mestiza de la costa"
        x={1280}
        y={760}
        appearAt={fAt(13)}
        fadeOutAt={fAt(14)}
      />
      <DataCard text="ZANZÍBAR: EL CENTRO DE ESE COMERCIO" slot={0} appearAt={fAt(14)} fadeOutAt={fAt(15)} />
      <DataCard text="SUAJILI: LENGUA FRANCA DE TODA LA COSTA" slot={0} appearAt={fAt(15)} fadeOutAt={fAt(16)} />
      <DataCard text="YA ERA LA LENGUA FRANCA ANTES DE LOS EUROPEOS" slot={0} appearAt={fAt(16)} fadeOutAt={fAt(17)} />
      <YearBadge year="1885" appearAt={fAt(17)} fadeOutAt={fAt(22)} />
      <DataCard text="1885: ÁFRICA ORIENTAL ALEMANA" slot={0} appearAt={fAt(17)} fadeOutAt={fAt(18)} />
      <DataCard text="NINGÚN FUNCIONARIO HABLABA LAS LENGUAS LOCALES" slot={0} appearAt={fAt(18)} fadeOutAt={fAt(19)} />
      <DataCard text="SOLUCIÓN: SUAJILI PARA GOBERNAR, NO ALEMÁN" slot={0} appearAt={fAt(19)} fadeOutAt={fAt(20)} />
      <DataCard text="NO ENSEÑAN ALEMÁN: ENSEÑAN SUAJILI A SUS FUNCIONARIOS" slot={0} appearAt={fAt(20)} fadeOutAt={fAt(21)} />
      <PersonGrid
        title="FUNCIONARIOS ALEMANES QUE APRENDEN SUAJILI"
        total={12}
        filled={12}
        color={COLONIAL}
        x={1330}
        y={740}
        appearAt={fAt(20) + 10}
        fadeOutAt={fAt(21)}
      />
      <DataCard text="SUSCRÍBETE SI TE GUSTAN ESTAS HISTORIAS" slot={0} appearAt={fAt(21)} fadeOutAt={fAt(22)} />
      <YearBadge year="1919" appearAt={fAt(22)} fadeOutAt={fAt(28)} />
      <DataCard text="1919: PASA A GRAN BRETAÑA" slot={0} appearAt={fAt(22)} fadeOutAt={fAt(24)} />
      <BalanceScale
        title="GRAN BRETAÑA: ¿INGLÉS O SUAJILI?"
        x={745}
        y={130}
        appearAt={fAt(24)}
        fadeOutAt={fAt(25)}
        leftLabel="ÉLITE: INGLÉS"
        leftColor={COLONIAL}
        leftCount={3}
        rightLabel="PUEBLO: SUAJILI"
        rightColor={PROTAGONIST}
        rightCount={15}
      />
      <DataCard text="MISMO PROBLEMA QUE LOS ALEMANES" slot={0} appearAt={fAt(25)} fadeOutAt={fAt(26)} />
      <DataCard text="DOS GENERACIONES CRECEN HABLANDO SUAJILI" slot={0} appearAt={fAt(26)} fadeOutAt={fAt(27)} />
      <DataCard text="ANTES DE LA INDEPENDENCIA: ZANZÍBAR" slot={0} appearAt={fAt(27)} fadeOutAt={fAt(28)} />
      <DataCard text="ZANZÍBAR: SULTANATO ÁRABE" slot={0} appearAt={fAt(28)} fadeOutAt={fAt(30)} />
      <YearBadge year="1963" appearAt={fAt(28)} fadeOutAt={fAt(31)} />
      <DataCard text="1963: ZANZÍBAR SE INDEPENDIZA" slot={0} appearAt={fAt(30)} fadeOutAt={fAt(31)} />
      <DataCard text="1964: REVOLUCIÓN Y UNIÓN CON TANGANICA" slot={0} appearAt={fAt(31)} fadeOutAt={fAt(33)} />
      <FlowArrow
        x0={geo.tanzaniaCenter[0]}
        y0={geo.tanzaniaCenter[1] - 40}
        x1={geo.zanzibar[0]}
        y1={geo.zanzibar[1] - 10}
        label="Tanganica + Zanzíbar = Tanzania"
        appearAt={fAt(31)}
        fadeOutAt={fAt(33)}
      />
      <YearBadge year="1964" appearAt={fAt(31)} fadeOutAt={fAt(38)} />
      <DataCard text="1964: NACE TANZANIA" slot={0} appearAt={fAt(33)} fadeOutAt={fAt(34)} />
      <DataCard text="UNIR DOS TERRITORIOS, DOS HISTORIAS" slot={0} appearAt={fAt(34)} fadeOutAt={fAt(35)} />
      <DataCard text="PRESIDENTE: JULIUS NYERERE" slot={0} appearAt={fAt(35)} fadeOutAt={fAt(36)} />
      <ComparisonCard
        x={70}
        y={150}
        appearAt={fAt(36)}
        fadeOutAt={fAt(38)}
        leftLabel="LA MAYORÍA"
        leftColor={COLONIAL}
        leftText="idioma del colonizador"
        rightLabel="NYERERE"
        rightColor={PROTAGONIST}
        rightText="eligió el suajili"
      />
      <DataCard text="120+ LENGUAS LOCALES, NINGUNA MAYORITARIA" slot={0} appearAt={fAt(38)} fadeOutAt={fAt(40)} />
      <ComparisonCard
        x={70}
        y={150}
        appearAt={fAt(40)}
        fadeOutAt={fAt(42)}
        leftLabel="DE NADIE"
        leftColor={COLONIAL}
        leftText="ninguna etnia grande"
        rightLabel="DE TODOS"
        rightColor={PROTAGONIST}
        rightText="suajili para el país"
      />
      <QuoteCard
        quote="Siasa ni Kiswahili"
        translation="«La política se hace en suajili» — lema de Nyerere, 1961"
        x={640}
        y={760}
        appearAt={fAt(42)}
        fadeOutAt={fAt(44)}
      />
      <StatBar
        x={70}
        y={150}
        appearAt={fAt(44)}
        fadeOutAt={fAt(45)}
        rows={[
          {label: 'Habla suajili', pct: 90, color: PROTAGONIST},
          {label: 'Domina el inglés', pct: 16, color: COLONIAL},
        ]}
      />
      <PersonGrid
        title="DE CADA 6 TANZANOS, DOMINA EL INGLÉS"
        total={18}
        filled={3}
        color={COLONIAL}
        x={70}
        y={150}
        appearAt={fAt(45)}
        fadeOutAt={fAt(46)}
      />

      <YearBadge year="HOY" appearAt={fAt(44)} fadeOutAt={fAt(52)} />
      <DataCard text="¿POR QUÉ TANZANIA ES DIFERENTE?" slot={0} appearAt={fAt(46)} fadeOutAt={fAt(47)} />
      {/* Bajada a la esquina inferior izquierda: con el nuevo zoom/deriva de la comparacion
          final, a (70,150) se solapaba con la etiqueta de Nigeria (visto en fotograma de
          prueba real, frame 9600). Abajo no hay pines de paises vecinos que puedan chocar. */}
      <ComparisonCard
        x={70}
        y={880}
        appearAt={fAt(50)}
        fadeOutAt={fAt(51)}
        leftLabel="VECINOS"
        leftColor={COLONIAL}
        leftText="lengua del colonizador"
        rightLabel="TANZANIA"
        rightColor={PROTAGONIST}
        rightText="lengua propia"
      />
      <DataCard text="HOY: UN COLONO PEDIRÁ PERDÓN EN SUAJILI" slot={2} appearAt={fAt(51)} fadeOutAt={fAt(52)} />

      <DataCard text="LA SEMANA QUE VIENE: OTRA LENGUA QUE SOBREVIVIÓ" slot={0} appearAt={fAt(52)} fadeOutAt={fAt(53)} />
      <DataCard text="¿CONOCÍAS LA HISTORIA DEL SUAJILI?" slot={0} appearAt={fAt(53)} fadeOutAt={fAt(54)} />
      <DataCard text="CUÉNTAME TU CASO AQUÍ ABAJO" slot={0} appearAt={fAt(54)} fadeOutAt={fAt(55) + 50} />

      <TitleCard appearAt={fAt(52)} />
    </AbsoluteFill>
  );
};
