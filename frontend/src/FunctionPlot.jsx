import { useId, useMemo, useRef, useState } from "react";
import { curvesFrom } from "./expr";

const W = 640, H = 340, M = { l: 48, r: 14, t: 12, b: 30 };
const PW = W - M.l - M.r, PH = H - M.t - M.b;
const COLORS = ["#6366f1", "#f97316", "#10b981", "#ec4899"];

function niceTicks(lo, hi, target = 6) {
  const span = hi - lo;
  if (!(span > 0)) return [];
  const raw = span / target;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) || 10 * mag;
  const out = [];
  for (let n = Math.ceil(lo / step); n <= Math.floor(hi / step); n++) out.push(+(n * step).toPrecision(12));
  return out;
}
const fmt = (v) =>
  v !== 0 && (Math.abs(v) >= 10000 || Math.abs(v) < 0.001) ? v.toExponential(1) : String(+v.toFixed(3));

function toPath(pts, sx, sy, yLo, yHi) {
  const span = yHi - yLo;
  let d = "", prev = null;
  for (const [x, y] of pts) {
    if (y === null) { prev = null; continue; }
    const yc = Math.max(yLo - 3 * span, Math.min(yHi + 3 * span, y));
    const jump = prev !== null && (y > 0) !== (prev > 0) && Math.abs(y - prev) > 3 * span; // asymptote
    d += (prev === null || jump ? "M" : "L") + sx(x).toFixed(1) + " " + sy(yc).toFixed(1);
    prev = y;
  }
  return d;
}

// Exploration only: it draws the curves but never marks where they meet or cross.
export default function FunctionPlot({ spec }) {
  const [exprs, setExprs] = useState(spec.expressions);
  const [x0, setX0] = useState(String(spec.x_min));
  const [x1, setX1] = useState(String(spec.x_max));
  const [hover, setHover] = useState(null);
  const svgRef = useRef(null);
  const clipId = "clip" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const lo = Number(x0), hi = Number(x1);
  const rangeOk = Number.isFinite(lo) && Number.isFinite(hi) && hi > lo;

  const view = useMemo(() => {
    const curves = curvesFrom(exprs);
    if (!rangeOk) return { curves, series: [], yLo: -1, yHi: 1 };
    const N = 400;
    const series = curves.map((c) => {
      const pts = [];
      if (c.fn) {
        for (let i = 0; i <= N; i++) {
          const x = lo + ((hi - lo) * i) / N;
          let y;
          try { y = c.fn(x); } catch { y = NaN; }
          pts.push([x, Number.isFinite(y) ? y : null]);
        }
      }
      return pts;
    });
    const ys = series.flat().map((p) => p[1]).filter((v) => v !== null).sort((a, b) => a - b);
    let yLo = -1, yHi = 1;
    if (ys.length) {
      yLo = ys[Math.floor(ys.length * 0.03)];
      yHi = ys[Math.min(ys.length - 1, Math.ceil(ys.length * 0.97) - 1)];
      if (yHi - yLo < 1e-9) { yLo -= 1; yHi += 1; }
    }
    const pad = (yHi - yLo) * 0.12;
    return { curves, series, yLo: yLo - pad, yHi: yHi + pad };
  }, [exprs, lo, hi, rangeOk]);

  const { curves, series, yLo, yHi } = view;
  const sx = (x) => M.l + ((x - lo) / (hi - lo)) * PW;
  const sy = (y) => M.t + PH - ((y - yLo) / (yHi - yLo)) * PH;
  const xTicks = rangeOk ? niceTicks(lo, hi) : [];
  const yTicks = rangeOk ? niceTicks(yLo, yHi) : [];

  function onMove(e) {
    if (!rangeOk || !svgRef.current) return;
    const r = svgRef.current.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    setHover(px < M.l || px > W - M.r ? null : lo + ((px - M.l) / PW) * (hi - lo));
  }

  const setExpr = (i, v) => setExprs(exprs.map((e, k) => (k === i ? v : e)));

  return (
    <div className="plot-box">
      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="plot" onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
        <defs>
          <clipPath id={clipId}><rect x={M.l} y={M.t} width={PW} height={PH} /></clipPath>
        </defs>
        {xTicks.map((t) => (
          <g key={"x" + t}>
            <line className="grid" x1={sx(t)} x2={sx(t)} y1={M.t} y2={M.t + PH} />
            <text x={sx(t)} y={H - 10} textAnchor="middle">{fmt(t)}</text>
          </g>
        ))}
        {yTicks.map((t) => (
          <g key={"y" + t}>
            <line className="grid" x1={M.l} x2={M.l + PW} y1={sy(t)} y2={sy(t)} />
            <text x={M.l - 6} y={sy(t) + 4} textAnchor="end">{fmt(t)}</text>
          </g>
        ))}
        {rangeOk && lo < 0 && hi > 0 && <line className="axis" x1={sx(0)} x2={sx(0)} y1={M.t} y2={M.t + PH} />}
        {rangeOk && yLo < 0 && yHi > 0 && <line className="axis" x1={M.l} x2={M.l + PW} y1={sy(0)} y2={sy(0)} />}
        <g clipPath={`url(#${clipId})`}>
          {series.map((pts, i) => (
            <path key={i} d={toPath(pts, sx, sy, yLo, yHi)} fill="none" stroke={COLORS[i % COLORS.length]} strokeWidth="2.4" />
          ))}
          {hover !== null && <line className="hover" x1={sx(hover)} x2={sx(hover)} y1={M.t} y2={M.t + PH} />}
        </g>
      </svg>

      <div className="legend">
        {curves.map((c, i) => (
          <span key={i}>
            <span className="swatch" style={{ background: COLORS[i % COLORS.length] }} />
            {c.label || "(empty)"}{c.error && <em className="fail"> — {c.error}</em>}
          </span>
        ))}
      </div>
      <div className="readout">
        {hover !== null
          ? `x = ${fmt(hover)}  →  ` + curves.map((c) => {
              let y = NaN;
              try { y = c.fn ? c.fn(hover) : NaN; } catch { /* ignore */ }
              return `${c.label}: ${Number.isFinite(y) ? fmt(y) : "undefined"}`;
            }).join("   ·   ")
          : "Move your mouse over the graph to read values."}
      </div>

      <div className="plot-controls">
        {exprs.map((e, i) => (
          <div className="expr-row" key={i}>
            <input value={e} onChange={(ev) => setExpr(i, ev.target.value)} placeholder="e.g. x^2 - 4  or  2x + 1 = 7" />
            {exprs.length > 1 && <button onClick={() => setExprs(exprs.filter((_, k) => k !== i))} title="Remove">✕</button>}
          </div>
        ))}
        <div className="range-row">
          {exprs.length < 3 && <button onClick={() => setExprs([...exprs, ""])}>+ Add curve</button>}
          <span>x from</span>
          <input value={x0} onChange={(e) => setX0(e.target.value)} />
          <span>to</span>
          <input value={x1} onChange={(e) => setX1(e.target.value)} />
          <button onClick={() => { setExprs(spec.expressions); setX0(String(spec.x_min)); setX1(String(spec.x_max)); }}>Reset</button>
        </div>
        {!rangeOk && <div className="fail">The x range needs two numbers, with "from" smaller than "to".</div>}
      </div>
    </div>
  );
}
