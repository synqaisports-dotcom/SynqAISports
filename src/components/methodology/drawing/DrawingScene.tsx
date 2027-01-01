import type {
  CircleShapeElement,
  CurveShapeElement,
  DrawingElement,
  ExerciseDrawingDocument,
  LegacyStroke,
  LineShapeElement,
  MaterialElement,
  RectShapeElement,
  TextShapeElement,
  WaveShapeElement,
} from '@/lib/exercise-drawing';
import {
  arrowHeadPoints,
  DEFAULT_WAVE_WAVELENGTH_NORM,
  getElementAnchors,
  quadBezierEndAngle,
  RECT_STROKE_OPACITY,
  RECT_STROKE_WIDTH_FACTOR,
  sortElementsByLayer,
  textFontSizePx,
  wavePathPoints,
} from '@/lib/exercise-drawing';
import { FIELD_VIEWBOX, MATERIAL_SCALE_NORM } from '@/lib/field-engine';

type Props = {
  document: ExerciseDrawingDocument;
  selectedId: string | null;
  showAnchors?: boolean;
  onSelect?: (id: string | null) => void;
};

function dashArray(dash: boolean) {
  return dash ? '2.5 1.8' : undefined;
}

export function DrawingScene({
  document,
  selectedId,
  showAnchors = false,
  onSelect,
}: Props) {
  const vb = FIELD_VIEWBOX[document.field];
  const viewW = vb.width;
  const viewH = vb.height;
  const layeredElements = sortElementsByLayer(document.elements);

  function toVb(nx: number, ny: number) {
    return { x: nx * viewW, y: ny * viewH };
  }

  return (
    <svg
      viewBox={`0 0 ${viewW} ${viewH}`}
      preserveAspectRatio="xMidYMid meet"
      className="absolute inset-0 h-full w-full touch-none"
      onClick={(event) => {
        if (event.target === event.currentTarget) onSelect?.(null);
      }}
    >
      {document.legacyStrokes?.map((stroke, index) => (
        <LegacyStrokePath key={`legacy-${index}`} stroke={stroke} viewW={viewW} viewH={viewH} />
      ))}
      {layeredElements.map((element) => (
        <g
          key={element.id}
          onClick={(event) => {
            event.stopPropagation();
            onSelect?.(element.id);
          }}
          className="cursor-pointer"
          opacity={
            selectedId && selectedId !== element.id
              ? Math.min(0.72, element.opacity)
              : element.opacity
          }
        >
          <DrawingElementShape
            element={element}
            selected={selectedId === element.id}
            toVb={toVb}
            viewW={viewW}
            viewH={viewH}
          />
        </g>
      ))}
      {showAnchors && selectedId
        ? layeredElements
            .filter((el) => el.id === selectedId)
            .flatMap((el) => getElementAnchors(el))
            .map((anchor) => (
              <circle
                key={anchor.id}
                cx={anchor.x * viewW}
                cy={anchor.y * viewH}
                r={viewW * 0.017}
                fill="#22d3ee"
                stroke="#0f172a"
                strokeWidth={viewW * 0.004}
                className="pointer-events-none"
              />
            ))
        : null}
    </svg>
  );
}

function LegacyStrokePath({
  stroke,
  viewW,
  viewH,
}: {
  stroke: LegacyStroke;
  viewW: number;
  viewH: number;
}) {
  if (stroke.points.length < 2) return null;
  const d = stroke.points
    .map((point, index) => {
      const x = (point[0] / 400) * viewW;
      const y = (point[1] / 440) * viewH;
      return `${index === 0 ? 'M' : 'L'} ${x} ${y}`;
    })
    .join(' ');
  return (
    <path
      d={d}
      fill="none"
      stroke={stroke.color}
      strokeWidth={stroke.width / 8}
      strokeLinecap="round"
      strokeLinejoin="round"
      opacity={0.7}
    />
  );
}

function DrawingElementShape({
  element,
  selected,
  toVb,
  viewW,
  viewH,
}: {
  element: DrawingElement;
  selected: boolean;
  toVb: (nx: number, ny: number) => { x: number; y: number };
  viewW: number;
  viewH: number;
}) {
  switch (element.type) {
    case 'shape-line':
      return <LineShape element={element} selected={selected} toVb={toVb} viewW={viewW} />;
    case 'shape-curve':
      return <CurveShape element={element} selected={selected} toVb={toVb} viewW={viewW} />;
    case 'shape-wave':
      return <WaveShape element={element} selected={selected} toVb={toVb} viewW={viewW} viewH={viewH} />;
    case 'shape-rect':
      return <RectShape element={element} selected={selected} toVb={toVb} viewW={viewW} viewH={viewH} />;
    case 'shape-circle':
      return <CircleShape element={element} selected={selected} toVb={toVb} viewW={viewW} />;
    case 'shape-text':
      return <TextShape element={element} selected={selected} toVb={toVb} viewW={viewW} />;
    case 'material':
      return <MaterialShape element={element} selected={selected} toVb={toVb} viewW={viewW} />;
    default:
      return null;
  }
}

function LineShape({
  element,
  selected,
  toVb,
  viewW,
}: {
  element: LineShapeElement;
  selected: boolean;
  toVb: (nx: number, ny: number) => { x: number; y: number };
  viewW: number;
}) {
  const p1 = toVb(element.x1, element.y1);
  const p2 = toVb(element.x2, element.y2);
  const color = selected ? '#22d3ee' : element.style.color;
  const sw = element.style.width / (viewW / 35);

  if (element.arrowEnd || element.arrowStart) {
    const markerEnd = element.arrowEnd ? `url(#arrow-end-${element.id})` : undefined;
    const markerStart = element.arrowStart ? `url(#arrow-start-${element.id})` : undefined;
    return (
      <g>
        <defs>
          {element.arrowEnd ? (
            <marker
              id={`arrow-end-${element.id}`}
              markerWidth="4"
              markerHeight="4"
              refX="3"
              refY="2"
              orient="auto"
            >
              <polygon points="0 0, 4 2, 0 4" fill={color} />
            </marker>
          ) : null}
          {element.arrowStart ? (
            <marker
              id={`arrow-start-${element.id}`}
              markerWidth="4"
              markerHeight="4"
              refX="1"
              refY="2"
              orient="auto"
            >
              <polygon points="4 0, 0 2, 4 4" fill={color} />
            </marker>
          ) : null}
        </defs>
        <line
          x1={p1.x}
          y1={p1.y}
          x2={p2.x}
          y2={p2.y}
          stroke={color}
          strokeWidth={sw}
          strokeLinecap="round"
          strokeDasharray={dashArray(element.style.dash)}
          markerEnd={markerEnd}
          markerStart={markerStart}
        />
      </g>
    );
  }

  return (
    <line
      x1={p1.x}
      y1={p1.y}
      x2={p2.x}
      y2={p2.y}
      stroke={color}
      strokeWidth={sw}
      strokeLinecap="round"
      strokeDasharray={dashArray(element.style.dash)}
    />
  );
}

function CurveShape({
  element,
  selected,
  toVb,
  viewW,
}: {
  element: CurveShapeElement;
  selected: boolean;
  toVb: (nx: number, ny: number) => { x: number; y: number };
  viewW: number;
}) {
  const p1 = toVb(element.x1, element.y1);
  const p2 = toVb(element.x2, element.y2);
  const pc = toVb(element.cx, element.cy);
  const color = selected ? '#22d3ee' : element.style.color;
  const sw = element.style.width / (viewW / 35);
  const path = `M ${p1.x} ${p1.y} Q ${pc.x} ${pc.y} ${p2.x} ${p2.y}`;

  return (
    <g>
      <path
        d={path}
        fill="none"
        stroke={color}
        strokeWidth={sw}
        strokeLinecap="round"
        strokeDasharray={dashArray(element.style.dash)}
      />
      {element.arrowEnd ? (
        <polygon
          points={arrowHeadPoints(
            p2.x,
            p2.y,
            quadBezierEndAngle(p1, pc, p2),
            Math.max(3.5, sw * 2.8)
          ).join(' ')}
          fill={color}
        />
      ) : null}
    </g>
  );
}

function WaveShape({
  element,
  selected,
  toVb,
  viewW,
  viewH,
}: {
  element: WaveShapeElement;
  selected: boolean;
  toVb: (nx: number, ny: number) => { x: number; y: number };
  viewW: number;
  viewH: number;
}) {
  const p1 = toVb(element.x1, element.y1);
  const p2 = toVb(element.x2, element.y2);
  const amp = element.amplitude * viewW;
  const wavelength = DEFAULT_WAVE_WAVELENGTH_NORM * viewW;
  const pts = wavePathPoints(p1.x, p1.y, p2.x, p2.y, amp, wavelength);
  const color = selected ? '#22d3ee' : element.style.color;
  const sw = element.style.width / (viewW / 35);
  const d = pts.reduce((acc, val, i) => {
    if (i % 2 !== 0) return acc;
    const x = pts[i];
    const y = pts[i + 1];
    return acc + (i === 0 ? `M ${x} ${y}` : ` L ${x} ${y}`);
  }, '');

  return (
    <path
      d={d}
      fill="none"
      stroke={color}
      strokeWidth={sw}
      strokeLinecap="round"
      strokeDasharray={dashArray(element.style.dash)}
    />
  );
}

function RectShape({
  element,
  selected,
  toVb,
  viewW,
  viewH,
}: {
  element: RectShapeElement;
  selected: boolean;
  toVb: (nx: number, ny: number) => { x: number; y: number };
  viewW: number;
  viewH: number;
}) {
  const p = toVb(element.x, element.y);
  const color = selected ? '#22d3ee' : element.style.color;
  const fill = selected ? '#22d3ee' : element.fill;
  const cx = p.x + (element.width * viewW) / 2;
  const cy = p.y + (element.height * viewH) / 2;
  const sw = (element.style.width * RECT_STROKE_WIDTH_FACTOR) / (viewW / 35);

  return (
    <rect
      x={p.x}
      y={p.y}
      width={element.width * viewW}
      height={element.height * viewH}
      fill={fill}
      fillOpacity={element.fillOpacity}
      stroke={color}
      strokeOpacity={RECT_STROKE_OPACITY}
      strokeWidth={sw}
      strokeDasharray={dashArray(element.style.dash)}
      transform={`rotate(${element.rotation} ${cx} ${cy})`}
    />
  );
}

function CircleShape({
  element,
  selected,
  toVb,
  viewW,
}: {
  element: CircleShapeElement;
  selected: boolean;
  toVb: (nx: number, ny: number) => { x: number; y: number };
  viewW: number;
}) {
  const p = toVb(element.x, element.y);
  const color = selected ? '#22d3ee' : element.style.color;
  const fill = selected ? '#22d3ee' : element.fill;
  const sw = (element.style.width * RECT_STROKE_WIDTH_FACTOR) / (viewW / 35);

  return (
    <circle
      cx={p.x}
      cy={p.y}
      r={element.radius * viewW}
      fill={fill}
      fillOpacity={element.fillOpacity}
      stroke={color}
      strokeOpacity={RECT_STROKE_OPACITY}
      strokeWidth={sw}
      strokeDasharray={dashArray(element.style.dash)}
    />
  );
}

function TextShape({
  element,
  selected,
  toVb,
  viewW,
}: {
  element: TextShapeElement;
  selected: boolean;
  toVb: (nx: number, ny: number) => { x: number; y: number };
  viewW: number;
}) {
  const p = toVb(element.x, element.y);
  const fontSize = textFontSizePx(element.fontSize, viewW);
  const color = selected ? '#22d3ee' : element.color;

  return (
    <text
      x={p.x}
      y={p.y + fontSize * 0.85}
      fill={color}
      fontSize={fontSize}
      fontWeight="600"
      fontFamily="system-ui, -apple-system, sans-serif"
      style={{ userSelect: 'none' }}
    >
      {element.text}
    </text>
  );
}

function MaterialShape({
  element,
  selected,
  toVb,
  viewW,
}: {
  element: MaterialElement;
  selected: boolean;
  toVb: (nx: number, ny: number) => { x: number; y: number };
  viewW: number;
}) {
  const p = toVb(element.x, element.y);
  const size = element.scale * (viewW * MATERIAL_SCALE_NORM);

  if (element.material.startsWith('player')) {
    const fill =
      selected
        ? '#22d3ee'
        : element.material === 'player-rival'
          ? '#ef4444'
          : element.material === 'player-neutral'
            ? '#a78bfa'
            : '#06b6d4';
    const label =
      element.label ??
      (element.material === 'player-rival' ? 'X' : element.material === 'player-neutral' ? 'N' : '1');
    return (
      <g transform={`rotate(${element.rotation} ${p.x} ${p.y})`}>
        <circle cx={p.x} cy={p.y} r={size / 2} fill={fill} stroke="#0f172a" strokeWidth={0.5} />
        <circle cx={p.x} cy={p.y} r={size / 2.2} fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth={0.25} />
        <text
          x={p.x}
          y={p.y + size * 0.08}
          textAnchor="middle"
          fontSize={size * 0.42}
          fontWeight="700"
          fill="#0f172a"
          style={{ userSelect: 'none' }}
        >
          {label}
        </text>
        <polygon
          points={`${p.x},${p.y - size * 0.72} ${p.x - size * 0.22},${p.y - size * 0.46} ${p.x + size * 0.22},${p.y - size * 0.46}`}
          fill={fill}
          stroke="#0f172a"
          strokeWidth={0.3}
        />
      </g>
    );
  }

  if (element.material === 'cone') {
    const h = size * 0.85;
    const w = size * 0.55;
    return (
      <g transform={`rotate(${element.rotation} ${p.x} ${p.y})`}>
        <polygon
          points={`${p.x},${p.y - h / 2} ${p.x - w},${p.y + h / 2} ${p.x + w},${p.y + h / 2}`}
          fill={selected ? '#22d3ee' : '#f97316'}
          stroke="#9a3412"
          strokeWidth={0.35}
        />
      </g>
    );
  }

  if (element.material === 'cone-pole') {
    return (
      <g transform={`rotate(${element.rotation} ${p.x} ${p.y})`}>
        <circle cx={p.x} cy={p.y - size * 0.35} r={size * 0.12} fill="#fde047" />
        <rect
          x={p.x - size * 0.05}
          y={p.y - size * 0.28}
          width={size * 0.1}
          height={size * 0.65}
          fill={selected ? '#22d3ee' : '#cbd5e1'}
        />
      </g>
    );
  }

  if (element.material === 'ball') {
    return (
      <g>
        <circle
          cx={p.x}
          cy={p.y}
          r={size * 0.38}
          fill={selected ? '#22d3ee' : '#f8fafc'}
          stroke="#0f172a"
          strokeWidth={0.45}
        />
      </g>
    );
  }

  if (element.material === 'goal') {
    const w = size * 1.4;
    const h = w * 0.35;
    const stroke = selected ? '#22d3ee' : '#e2e8f0';
    return (
      <g transform={`rotate(${element.rotation} ${p.x} ${p.y})`}>
        <rect x={p.x - w / 2} y={p.y - h / 2} width={w} height={h} fill="none" stroke={stroke} strokeWidth={0.8} />
        <line x1={p.x - w / 2} y1={p.y - h / 2} x2={p.x - w / 2} y2={p.y + h / 2} stroke={stroke} strokeWidth={1.2} />
        <line x1={p.x + w / 2} y1={p.y - h / 2} x2={p.x + w / 2} y2={p.y + h / 2} stroke={stroke} strokeWidth={1.2} />
      </g>
    );
  }

  if (element.material === 'hurdle') {
    const w = size * 1.1;
    return (
      <g transform={`rotate(${element.rotation} ${p.x} ${p.y})`}>
        <rect x={p.x - w / 2} y={p.y - size * 0.08} width={w} height={size * 0.12} fill={selected ? '#22d3ee' : '#f97316'} />
        <rect x={p.x - w / 2 + 2} y={p.y} width={size * 0.08} height={size * 0.45} fill="#94a3b8" />
        <rect x={p.x + w / 2 - size * 0.08 - 2} y={p.y} width={size * 0.08} height={size * 0.45} fill="#94a3b8" />
      </g>
    );
  }

  if (element.material === 'ladder') {
    const base = viewW * MATERIAL_SCALE_NORM;
    const scaleXn = element.scaleX ?? element.scale;
    const scaleYn = element.scaleY ?? element.scale;
    const unitH = 56;
    const unitW = 110;
    const ladderW = scaleXn * base;
    const ladderH = scaleYn * base * (unitH / unitW);
    const hw = ladderW / 2;
    const hh = ladderH / 2;
    const pole = selected ? '#22d3ee' : '#0f172a';
    const rung = selected ? '#22d3ee' : '#fbbf24';
    const rungs = 5;
    return (
      <g transform={`translate(${p.x} ${p.y}) rotate(${element.rotation})`}>
        <line x1={-hw} y1={-hh} x2={-hw} y2={hh} stroke={pole} strokeWidth={2.5} strokeLinecap="round" />
        <line x1={hw} y1={-hh} x2={hw} y2={hh} stroke={pole} strokeWidth={2.5} strokeLinecap="round" />
        {Array.from({ length: rungs }).map((_, i) => {
          const y = -hh + (i / (rungs - 1)) * ladderH;
          return (
            <line key={i} x1={-hw} y1={y} x2={hw} y2={y} stroke={rung} strokeWidth={2} strokeLinecap="round" />
          );
        })}
      </g>
    );
  }

  if (element.material === 'sports-arrow') {
    const w = size * 0.9;
    const h = size * 0.55;
    const fill = selected ? '#22d3ee' : '#fbbf24';
    return (
      <g transform={`rotate(${element.rotation} ${p.x} ${p.y})`}>
        <polygon
          points={`${p.x - w / 2},${p.y + h / 2} ${p.x + w / 2},${p.y + h / 2} ${p.x},${p.y - h / 2}`}
          fill={fill}
          stroke="#92400e"
          strokeWidth={0.35}
        />
        <polygon
          points={`${p.x - w * 0.12},${p.y + h * 0.05} ${p.x + w * 0.12},${p.y + h * 0.05} ${p.x},${p.y - h * 0.35}`}
          fill="rgba(255,255,255,0.25)"
        />
      </g>
    );
  }

  return null;
}
