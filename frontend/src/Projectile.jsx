import { useEffect, useRef, useState } from "react";

const W = 640, H = 300, M = { l: 20, r: 20, t: 16, b: 24 };
const PLANETS = { Earth: 9.8, Moon: 1.6, Mars: 3.7 };

// Exploration only: numbers are hidden until the student chooses to show them, so they can predict first.
export default function Projectile({ spec }) {
  const [angle, setAngle] = useState(spec.angle);
  const [speed, setSpeed] = useState(spec.speed);
  const [planet, setPlanet] = useState("Earth");
  const [show, setShow] = useState(false);
  const [p, setP] = useState(0);                 // launch progress: 0 = at launcher, 1 = landed
  const raf = useRef(null);

  const g = PLANETS[planet];
  const rad = (angle * Math.PI) / 180;
  const vx = speed * Math.cos(rad), vy = speed * Math.sin(rad);
  const T = (2 * vy) / g, R = vx * T, Hmax = (vy * vy) / (2 * g);

  const worldX = Math.max(R, 1) * 1.1, worldY = Math.max(Hmax, 1) * 1.35;
  const scale = Math.min((W - M.l - M.r) / worldX, (H - M.t - M.b) / worldY);
  const X = (x) => M.l + x * scale;
  const Y = (y) => H - M.b - y * scale;
  const pos = (t) => [vx * t, vy * t - 0.5 * g * t * t];

  const path = Array.from({ length: 61 }, (_, i) => {
    const [x, y] = pos((T * i) / 60);
    return `${i ? "L" : "M"}${X(x).toFixed(1)} ${Y(Math.max(y, 0)).toFixed(1)}`;
  }).join("");
  const [bx, by] = pos(p * T);

  useEffect(() => { cancelAnimationFrame(raf.current); setP(0); }, [angle, speed, planet]);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  function launch() {
    cancelAnimationFrame(raf.current);
    const start = performance.now();
    const step = (now) => {
      const f = Math.min(1, (now - start) / 2200);
      setP(f);
      if (f < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
  }

  return (
    <div className="plot-box">
      <svg viewBox={`0 0 ${W} ${H}`} className="plot">
        <line className="axis" x1={M.l} x2={W - M.r} y1={Y(0)} y2={Y(0)} />
        <line className="axis" x1={X(0)} y1={Y(0)} x2={X(0) + 34 * Math.cos(rad)} y2={Y(0) - 34 * Math.sin(rad)} strokeWidth="4" />
        <path d={path} fill="none" stroke="#6366f1" strokeWidth="2.4" strokeDasharray="6 5" />
        {show && (
          <g>
            <line className="grid" x1={X(R / 2)} x2={X(R / 2)} y1={Y(0)} y2={Y(Hmax)} />
            <text x={X(R / 2) + 6} y={Y(Hmax / 2)}>{Hmax.toFixed(1)} m</text>
            <text x={X(R) - 4} y={Y(0) + 16} textAnchor="end">{R.toFixed(1)} m</text>
          </g>
        )}
        <circle cx={X(bx)} cy={Y(Math.max(by, 0))} r="7" fill="#f97316" />
      </svg>

      <div className="sliders">
        <label>Angle <input type="range" min="5" max="85" step="1" value={angle} onChange={(e) => setAngle(+e.target.value)} /> <b>{angle}°</b></label>
        <label>Speed <input type="range" min="5" max="60" step="1" value={speed} onChange={(e) => setSpeed(+e.target.value)} /> <b>{speed} m/s</b></label>
      </div>
      <div className="range-row">
        <span>Planet</span>
        {Object.keys(PLANETS).map((n) => (
          <button key={n} className={n === planet ? "primary" : ""} onClick={() => setPlanet(n)}>{n}</button>
        ))}
        <button onClick={launch}>▶ Launch</button>
        <label className="check"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show the numbers</label>
      </div>
      <div className="readout">
        {show
          ? `Range ≈ ${R.toFixed(1)} m · Max height ≈ ${Hmax.toFixed(1)} m · Flight time ≈ ${T.toFixed(2)} s (g = ${g} m/s²)`
          : "Numbers are hidden. Predict first, then tick the box to check."}
      </div>
    </div>
  );
}
