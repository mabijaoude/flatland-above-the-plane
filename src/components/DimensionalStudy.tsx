import { ArrowUpRight, Pause, Play, RotateCcw, X } from "lucide-react";
import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import "./DimensionalStudy.css";

type StudyProps = {
  onClose: () => void;
  onReadChapter: (chapter: "chap17" | "chap19") => void;
};

// Both visitors have unit radius. A perpendicular cut fixes the last
// coordinate, leaving x²+y² = 1−d² or x²+y²+z² = 1−d² respectively.
export function sectionAt(distance: number) {
  const offset = Math.abs(distance);
  if (offset > 1) return { radius: null, phase: distance < 0 ? "Before contact" : "Passed through" };
  if (offset === 1) return { radius: 0, phase: "A single point" };
  const phase = distance === 0 ? "Widest section" : distance < 0 ? "Growing" : "Shrinking";
  return { radius: Math.sqrt(1 - distance * distance), phase };
}

// Orthographic projection of a horizontal plane, turned 45° and
// foreshortened to 40%. A vertical unit therefore projects to √(1−0.4²).
const tilt = 0.4;
const vertical = Math.sqrt(1 - tilt * tilt);
const R = 54;
const halfSide = 80;
const roomHeight = halfSide * vertical;
const corner = halfSide * Math.SQRT2;
const depth = corner * tilt;
const viewBox = "-160 -127 320 254";

const Ground = memo(function Ground() {
  return (
    <g>
      <defs>
        <pattern id="study-grid" width="18" height="18" patternUnits="userSpaceOnUse">
          <path d="M0 18V0H18" stroke="currentColor" strokeWidth="1.3" opacity=".38" fill="none" />
        </pattern>
        <pattern id="study-cut" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(40)">
          <path d="M0 0V4" stroke="#fff4ce" strokeWidth="1.8" />
        </pattern>
      </defs>
      <g transform={`scale(1 ${tilt}) rotate(45)`} stroke="currentColor">
        <rect x="-108" y="-108" width="216" height="216" fill="#bdcaba" fillOpacity=".45" strokeWidth="1.3" />
        <rect x="-108" y="-108" width="216" height="216" fill="url(#study-grid)" stroke="none" />
        <rect x={-halfSide} y={-halfSide} width={2*halfSide} height={2*halfSide} fill="#fff6db" fillOpacity=".38" strokeWidth="3.5" />
        <rect x={4-halfSide} y={4-halfSide} width={2*halfSide-8} height={2*halfSide-8} fill="none" />
      </g>
      <path d="M0 -120V120 M-125 0H125" stroke="currentColor" strokeDasharray="4 5" opacity=".7" />
      <path d="M-4 -112L0 -122L4 -112L0 -115Z" fill="currentColor" />
      <text x="9" y="-110" fontSize="18" fontStyle="italic" fill="currentColor">z</text>
    </g>
  );
});

const WireSphere = memo(function WireSphere() {
  return (
    <g stroke="currentColor" fill="none">
      <circle r={R} strokeWidth="1.6" fill="#f6f0df" fillOpacity=".32" />
      {[-.96, -.86, -.72, -.54, -.32, 0, .32, .54, .72, .86, .96].map(z => {
        const radius = R * Math.sqrt(1 - z * z);
        return (
          <g key={z} transform={`translate(0 ${-z * vertical * R}) scale(1 ${tilt})`}>
            <path d={`M${-radius} 0 A${radius} ${radius} 0 0 1 ${radius} 0`} strokeDasharray="3 3" opacity=".48" />
            <path d={`M${-radius} 0 A${radius} ${radius} 0 0 0 ${radius} 0`} strokeWidth="1.3" />
          </g>
        );
      })}
      <path d={`M0 ${-R}V${R}`} opacity=".5" />
      {[-72, -54, -36, -18, 18, 36, 54, 72].map(degrees => {
        const angle = degrees * Math.PI / 180;
        // Project vertical great circles by mapping each meridian's two basis vectors.
        return <circle key={degrees} r={R} opacity=".5" strokeWidth=".75" vectorEffect="non-scaling-stroke"
          transform={`matrix(${Math.sin(angle)} ${tilt * Math.cos(angle)} 0 ${vertical} 0 0)`} />;
      })}
    </g>
  );
});

function FlatlandPlate({ distance, radius }: { distance: number; radius: number | null }) {
  return (
    <svg viewBox={viewBox} aria-hidden="true">
      <Ground />
      <g transform={`translate(0 ${distance * vertical * R})`}>
        <WireSphere />
      </g>
      {radius !== null && (radius === 0
        ? <circle r="3" fill="var(--study-red)" />
        : <g transform={`scale(1 ${tilt})`}>
            <circle r={R * radius} fill="#cc5530" stroke="var(--study-red)" strokeWidth="4" />
            <circle r={R * radius} fill="url(#study-cut)" />
          </g>)}
      <path d={`M${-corner} 0L0 ${depth}L${corner} 0`} stroke="currentColor" strokeWidth="2.2" fill="none" />
    </svg>
  );
}

const EngravedSphere = memo(function EngravedSphere() {
  return (
    <g transform="rotate(-32)">
      <defs>
        <radialGradient id="study-orb" fx=".48" fy=".15" cx=".5" cy=".41" r=".63">
          <stop stopColor="#fbe8bd" />
          <stop offset=".5" stopColor="#db6839" />
          <stop offset=".92" stopColor="#94361f" />
          <stop offset="1" stopColor="#ce7248" />
        </radialGradient>
      </defs>
      <circle r={R} fill="url(#study-orb)" stroke="#833620" strokeWidth="1.7" />
      {Array.from({ length: 43 }, (_, i) => {
        const angle = (i + 1) * Math.PI / 44;
        const y = -R * Math.cos(angle);
        const x = R * Math.sin(angle);
        const arc = x * x * .008;
        return <path key={i} d={`M${-x} ${y}Q0 ${y + arc} ${x} ${y}`} fill="none"
          stroke={i < 19 ? "#fff2cc" : "#4e211d"} strokeWidth={i < 19 ? 1.2 : .95} opacity=".7" />;
      })}
    </g>
  );
});

// Turn the transparent box so the near edge doesn't obscure the slice.
function SpacelandPlate({ radius }: { radius: number | null }) {
  const angle = Math.PI / 10;
  const x = halfSide * (Math.cos(angle) + Math.sin(angle));
  const a = halfSide * (Math.cos(angle) - Math.sin(angle));
  const d = x * tilt, b = a * tilt, y = roomHeight;
  const face = `M${-x} ${b}L${-a} ${-d}L${x} ${-b}L${a} ${d}Z`;
  return (
    <svg viewBox={viewBox} aria-hidden="true">
      <defs>
        <pattern id="study-shading" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(48)">
          <path d="M0 0V4" stroke="currentColor" strokeWidth=".8" />
        </pattern>
      </defs>
      <g stroke="currentColor" fill="none">
        <path d={`M${-a} ${y-d}v${-2*y}`} strokeDasharray="4 4" />
        <path d={face} transform={`translate(0 ${y})`} strokeDasharray="4 4" fill="#b4c2b9" fillOpacity=".42" />
        <path d={`M${x} ${-y-b}L${a} ${-y+d}v${2*y}L${x} ${y-b}Z`} fill="url(#study-shading)" opacity=".58" />
        <path d={face} transform={`translate(0 ${-y})`} fill="#f6ecd3" fillOpacity=".5" strokeWidth="1.9" />
        <path d={`M${-x} ${-y+b}v${2*y}L${a} ${y+d}L${x} ${y-b}v${-2*y}`} strokeWidth="2" />
        <path d={`M${-x+4} ${-y+b+5}v${2*y-9}L${a} ${y+d-4}L${x-4} ${y-b-1}v${-2*y+9}`} />
        <path d="M-128 0H128" strokeDasharray="4 5" opacity=".65" />
      </g>
      {radius !== null && (radius === 0
        ? <circle r="3" fill="var(--study-red)" />
        : <g transform={`scale(${radius})`}><EngravedSphere /></g>)}
      <path d={`M${-x} ${-y+b}L${a} ${-y+d}V${y+d}`} fill="none" stroke="currentColor" strokeWidth="1.7" />
    </svg>
  );
}

const limit = 125;
const duration = 8000;

const SectionComparison = memo(function SectionComparison() {
  const [position, setPosition] = useState(-60);
  const [playing, setPlaying] = useState(false);
  const start = useRef(-limit);
  const distance = position / 100;
  const { phase, radius } = sectionAt(distance);
  const percent = radius === null ? null : Math.round(radius * 100);
  const progress = percent === null ? "No section" : `Radius ${percent}% of maximum`;

  useEffect(() => {
    if (!playing) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const began = performance.now();
    const advance = (time: number) => {
      const delta = Math.max(time - began, 0) / duration * 2 * limit;
      const value = start.current + (reduced ? 25 * Math.floor(delta / 25) : Math.round(delta));
      setPosition(Math.min(value, limit));
      if (value >= limit) setPlaying(false);
      else frame = requestAnimationFrame(advance);
    };
    let frame = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  function togglePlayback() {
    if (!playing) {
      if (position === limit) start.current = -limit;
      setPosition(start.current);
    } else start.current = position;
    setPlaying(!playing);
  }

  return (
    <>
      <div className="study-plates">
        <figure>
          <span>Fig. I <b>3D → 2D</b></span>
          <h3>Flatland</h3>
          <FlatlandPlate distance={distance} radius={radius} />
          <figcaption>A sphere cuts the plane in a <em>circle</em>. The Square can see only its edge.</figcaption>
        </figure>
        <figure>
          <span>Fig. II <b>4D → 3D</b></span>
          <h3>Our space</h3>
          <SpacelandPlate radius={radius} />
          <figcaption>A four-dimensional hypersphere would cut our space in a <em>sphere</em>.</figcaption>
        </figure>
      </div>
      <div className="study-controls" role="group" aria-label="Compare the two sections">
        <button type="button" onClick={togglePlayback}>
          {playing ? <Pause /> : position === limit ? <RotateCcw /> : <Play />}
          {playing ? "Pause" : position === limit ? "Replay" : "Play"}
        </button>
        <label>
          <input type="range" min={-limit} max={limit} value={position}
            aria-label="Position along the extra direction" aria-valuetext={`${phase}. ${progress}.`}
            onChange={event => {
              setPlaying(false);
              start.current = event.currentTarget.valueAsNumber;
              setPosition(start.current);
            }} />
          <span aria-hidden="true"><span>Before</span><span>Middle</span><span>After</span></span>
        </label>
        <div><strong aria-live="polite">{phase}</strong><span>{progress}</span></div>
      </div>
    </>
  );
});

export function DimensionalStudy({ onClose, onReadChapter }: StudyProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);

  return (
    <dialog className="dimensional-study paper-grain" ref={dialog} aria-labelledby="study-title" aria-describedby="study-lead" aria-modal="true"
      onCancel={event => { event.preventDefault(); onClose(); }}
      onKeyUp={event => event.stopPropagation()}
      onKeyDown={event => {
        event.stopPropagation();
        if (event.key !== "Tab") return;
        const controls = event.currentTarget.querySelectorAll<HTMLElement>("button, input");
        const first = controls[0], last = controls[controls.length - 1];
        if (event.shiftKey ? event.target === first : event.target === last) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        }
      }}>
      <div className="study-folio">
        <header>
          <span>The fourth dimension</span>
          <button type="button" onClick={onClose} aria-label="Close the dimensional study"><X /></button>
        </header>
        <h2 id="study-title">What if <i>we</i> are the Flatlanders?</h2>
        <p id="study-lead">Move each visitor through a sealed room along a new axis. Only the red section enters.</p>
        <SectionComparison />
        <footer>
          <section>
            <h3>Beyond the walls</h3>
            <p>The Square’s walls end at the plane. If ours extend only through three dimensions, a traveller could bypass them in a fourth spatial direction. Geometry alone can’t tell us if that direction exists.</p>
            <button type="button" onClick={() => onReadChapter("chap17")}>Read section 17 <ArrowUpRight /></button>
          </section>
          <section>
            <h3>“There is no such land.”</h3>
            <p>In Abbott’s 1884 satire, the Square doubts the Sphere until his teacher lifts him above Flatland. Then he asks if a higher being could enter our locked rooms. This time the Sphere is the sceptic.</p>
            <button type="button" onClick={() => onReadChapter("chap19")}>Read section 19 <ArrowUpRight /></button>
          </section>
        </footer>
      </div>
    </dialog>
  );
}
