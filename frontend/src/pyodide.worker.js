// Runs the student's Python inside Pyodide (WebAssembly) in a Web Worker.
// The worker has no access to the page, so student code can't touch the app.
// The main thread kills this worker if the code runs too long (infinite loop).
importScripts("https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js");

const HELPER = `
import ast, io, json, contextlib

def _run_all(code, tests_json):
    tests = json.loads(tests_json)
    ns = {}
    out = io.StringIO()
    try:
        with contextlib.redirect_stdout(out):
            exec(code, ns)
    except BaseException as e:
        return json.dumps({"error": (type(e).__name__ + ": " + str(e))[:300], "results": [], "stdout": out.getvalue()[:1000]})
    results = []
    for t in tests:
        r = {"call": str(t["call"])[:200], "expected": str(t["expected"])[:200], "actual": "", "passed": False, "error": ""}
        try:
            with contextlib.redirect_stdout(out):
                actual = eval(t["call"], ns)
            r["actual"] = repr(actual)[:200]
            try:
                exp = ast.literal_eval(str(t["expected"]))
            except Exception:
                exp = str(t["expected"])
            r["passed"] = bool(actual == exp)
        except BaseException as e:
            r["error"] = (type(e).__name__ + ": " + str(e))[:300]
        results.append(r)
    return json.dumps({"error": "", "results": results, "stdout": out.getvalue()[:1000]})
`;

const ready = (async () => {
  const py = await loadPyodide();
  py.runPython(HELPER);
  return py;
})();

self.onmessage = async (e) => {
  try {
    const py = await ready;
    self.postMessage({ type: "started" });
    py.globals.set("_code", e.data.code);
    py.globals.set("_tests", JSON.stringify(e.data.tests || []));
    const out = py.runPython("_run_all(_code, _tests)");
    self.postMessage({ type: "done", result: JSON.parse(out) });
  } catch (err) {
    self.postMessage({ type: "done", result: { error: String(err).slice(0, 300), results: [], stdout: "" } });
  }
};
