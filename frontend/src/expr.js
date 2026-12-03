// A small, safe maths-expression parser for the function grapher.
// It never uses eval() or new Function(): only the exact grammar below is understood.
const FUNCS = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, sqrt: Math.sqrt, abs: Math.abs,
  ln: Math.log, log: Math.log10, exp: Math.exp, asin: Math.asin, acos: Math.acos, atan: Math.atan,
};
const CONSTS = { pi: Math.PI, e: Math.E };
const NAMES = [...Object.keys(FUNCS), ...Object.keys(CONSTS), "x"].sort((a, b) => b.length - a.length);

function tokenize(src) {
  const s = src.toLowerCase().replace(/\s+/g, "").replace(/\*\*/g, "^");
  const raw = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/[0-9.]/.test(ch)) {
      let j = i;
      while (j < s.length && /[0-9.]/.test(s[j])) j++;
      const v = parseFloat(s.slice(i, j));
      if (Number.isNaN(v)) throw new Error("Bad number");
      raw.push({ t: "num", v });
      i = j;
    } else if (/[a-z]/.test(ch)) {
      let j = i;
      while (j < s.length && /[a-z]/.test(s[j])) j++;
      let word = s.slice(i, j);
      while (word) {
        const name = NAMES.find((n) => word.startsWith(n));
        if (!name) throw new Error(`Unknown name "${word}"`);
        if (name in FUNCS) raw.push({ t: "func", v: name });
        else if (name === "x") raw.push({ t: "var" });
        else raw.push({ t: "num", v: CONSTS[name] });
        word = word.slice(name.length);
      }
      i = j;
    } else if ("+-*/^(),".includes(ch)) {
      raw.push({ t: "op", v: ch });
      i++;
    } else {
      throw new Error(`Unexpected "${ch}"`);
    }
  }
  // implicit multiplication: 2x, 3(x+1), (x+1)(x-1), 2pi
  const out = [];
  for (const tok of raw) {
    const prev = out[out.length - 1];
    if (prev) {
      const prevVal = prev.t === "num" || prev.t === "var" || (prev.t === "op" && prev.v === ")");
      const nextVal = tok.t === "num" || tok.t === "var" || tok.t === "func" || (tok.t === "op" && tok.v === "(");
      if (prevVal && nextVal) out.push({ t: "op", v: "*" });
    }
    out.push(tok);
  }
  return out;
}

// Returns a function x -> number
export function compile(src) {
  const toks = tokenize(src);
  let p = 0;
  const isOp = (v) => toks[p] && toks[p].t === "op" && toks[p].v === v;

  function expr() {
    let left = term();
    while (isOp("+") || isOp("-")) {
      const op = toks[p++].v, a = left, b = term();
      left = op === "+" ? (x) => a(x) + b(x) : (x) => a(x) - b(x);
    }
    return left;
  }
  function term() {
    let left = unary();
    while (isOp("*") || isOp("/")) {
      const op = toks[p++].v, a = left, b = unary();
      left = op === "*" ? (x) => a(x) * b(x) : (x) => a(x) / b(x);
    }
    return left;
  }
  function unary() {
    if (isOp("-")) { p++; const f = unary(); return (x) => -f(x); }
    if (isOp("+")) { p++; return unary(); }
    return power();
  }
  function power() {
    const base = primary();
    if (isOp("^")) { p++; const ex = unary(); return (x) => Math.pow(base(x), ex(x)); }
    return base;
  }
  function primary() {
    const t = toks[p++];
    if (!t) throw new Error("Unexpected end of expression");
    if (t.t === "num") return () => t.v;
    if (t.t === "var") return (x) => x;
    if (t.t === "func") {
      if (!isOp("(")) throw new Error(`${t.v} needs brackets, like ${t.v}(x)`);
      p++;
      const arg = expr();
      if (!isOp(")")) throw new Error("Missing )");
      p++;
      const fn = FUNCS[t.v];
      return (x) => fn(arg(x));
    }
    if (t.t === "op" && t.v === "(") {
      const e = expr();
      if (!isOp(")")) throw new Error("Missing )");
      p++;
      return e;
    }
    throw new Error(`Unexpected "${t.v}"`);
  }

  const f = expr();
  if (p < toks.length) throw new Error(`Unexpected "${toks[p].v ?? "x"}"`);
  return f;
}

// "5^x + x = 3" -> two curves (both sides); "y = x^2" -> one curve
export function curvesFrom(list) {
  const out = [];
  for (const raw of list) {
    const text = String(raw).trim();
    if (!text) continue;
    const sides = text.includes("=") ? text.split("=") : [text];
    const parts = sides.length === 2 && /^(y|f\(x\))$/i.test(sides[0].trim()) ? [sides[1]] : sides.slice(0, 2);
    for (const part of parts) {
      try { out.push({ label: part.trim(), fn: compile(part), error: "" }); }
      catch (e) { out.push({ label: part.trim(), fn: null, error: e.message }); }
    }
  }
  return out.slice(0, 4);
}
