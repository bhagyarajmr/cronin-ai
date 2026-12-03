import { useEffect, useRef, useState } from "react";

const TIMEOUT_MS = 5000;

export default function CodeRunner({ analysis, disabled, onSubmit }) {
  const [code, setCode] = useState(analysis.starter_code || "");
  const [note, setNote] = useState("");
  const [result, setResult] = useState(null);
  const [running, setRunning] = useState(false);
  const worker = useRef(null);

  useEffect(() => () => worker.current?.terminate(), []);

  function runTests() {
    return new Promise((resolve) => {
      if (!worker.current) {
        worker.current = new Worker(new URL("./pyodide.worker.js", import.meta.url));
      }
      const w = worker.current;
      let timer;
      const finish = (r) => {
        clearTimeout(timer);
        w.onmessage = null;
        w.onerror = null;
        resolve(r);
      };
      w.onerror = () => finish({ error: "The Python runner failed to load (check your internet).", results: [], stdout: "" });
      w.onmessage = (e) => {
        if (e.data.type === "started") {
          // timer starts only once Python is loaded and the code begins to run
          timer = setTimeout(() => {
            w.terminate();
            worker.current = null;
            finish({ error: "Timed out after 5 seconds (infinite loop?)", results: [], stdout: "" });
          }, TIMEOUT_MS);
        } else if (e.data.type === "done") {
          finish(e.data.result);
        }
      };
      w.postMessage({ code, tests: analysis.tests || [] });
    });
  }

  async function run() {
    setRunning(true);
    const r = await runTests();
    setResult(r);
    setRunning(false);
    return r;
  }

  async function submit() {
    const r = await run();
    // a crash counts as a failed test so the grader treats it as ground truth
    const results = r.error
      ? [{ call: "(running your code)", expected: "no error", actual: "", passed: false, error: r.error }]
      : r.results;
    onSubmit({ text: note.trim(), code, code_results: results });
    setNote("");
  }

  return (
    <div className="coderunner">
      <textarea
        className="code"
        spellCheck={false}
        value={code}
        onChange={(e) => setCode(e.target.value)}
        rows={10}
        disabled={disabled}
      />
      <input
        className="note"
        placeholder="Optional: tell CRONIN what you were thinking"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        disabled={disabled}
      />
      <div className="row">
        <button onClick={run} disabled={disabled || running}>
          {running ? "Running… (first run loads Python)" : "▶ Run tests"}
        </button>
        <button className="primary" onClick={submit} disabled={disabled || running || !code.trim()}>
          Submit code
        </button>
      </div>
      {result && (
        <div className="results">
          {result.error && <div className="fail">Error: {result.error}</div>}
          {result.results.map((r, i) => (
            <div key={i} className={r.passed ? "pass" : "fail"}>
              {r.passed ? "✓" : "✗"} <code>{r.call}</code>
              {!r.passed && (r.error ? ` → ${r.error}` : ` → got ${r.actual}, expected ${r.expected}`)}
            </div>
          ))}
          {result.stdout && <pre className="stdout">{result.stdout}</pre>}
        </div>
      )}
    </div>
  );
}
