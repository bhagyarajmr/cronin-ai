import { useEffect, useRef, useState } from "react";
import * as api from "./api";
import Message from "./Message";
import CodeRunner from "./CodeRunner";
import Progress from "./Progress";
import Logo from "./Logo";

const NAME_OK = /^[A-Za-z0-9 _.\-]{1,40}$/;

// SQLite stores UTC; show time for today's chats and the date for older ones
const when = (ts) => {
  const d = new Date(String(ts).replace(" ", "T") + "Z");
  if (isNaN(d)) return "";
  return new Date().toDateString() === d.toDateString()
    ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString([], { day: "numeric", month: "short" });
};

export default function App() {
  const [name, setName] = useState(localStorage.getItem("cronin_name") || "");
  const [view, setView] = useState(null);      // current session as sent by the backend
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState(null);
  const [sessions, setSessions] = useState([]);
  const bottom = useRef(null);
  const [theme, setTheme] = useState(
    () => localStorage.getItem("cronin_theme") ||
      (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
  const [splash, setSplash] = useState(true);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("cronin_theme", theme);
  }, [theme]);

  useEffect(() => {
    const t = setTimeout(() => setSplash(false), 1800);
    return () => clearTimeout(t);
  }, []);

  const student = name.trim();
  const nameOk = NAME_OK.test(student);
  const active = view && view.status === "active" && view.session_id;

  const refreshProgress = () => {
    if (nameOk) api.getProgress(student).then(setProgress).catch(() => {});
  };
  const refreshSessions = () => {
    if (nameOk) api.listSessions(student).then((d) => setSessions(d.sessions)).catch(() => {});
  };

  useEffect(() => {
    if (nameOk) localStorage.setItem("cronin_name", student);
    const t = setTimeout(() => { refreshProgress(); refreshSessions(); }, 400);   // wait while typing
    return () => clearTimeout(t);
  }, [student]);

  const lastKey = `cronin_last_${student}`;

  useEffect(() => {                       // remember the open chat so a refresh brings it back
    if (view?.session_id && nameOk) localStorage.setItem(lastKey, view.session_id);
  }, [view?.session_id]);

  useEffect(() => {                       // on first load, reopen the last chat
    if (!nameOk) return;
    const sid = localStorage.getItem(lastKey);
    if (!sid) return;
    api.getSession(sid, student).then(setView).catch(() => localStorage.removeItem(lastKey));
  }, []);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [view, busy]);

  async function run(fn, optimistic) {
    const prev = view;
    setBusy(true);
    setError("");
    if (optimistic && view) {
      setView({ ...view, history: [...view.history, { role: "student", content: optimistic }] });
    }
    try {
      setView(await fn());
      refreshProgress();
      refreshSessions();
    } catch (e) {
      setError(e.message);
      setView(prev);
    } finally {
      setBusy(false);
    }
  }

  async function start() {
    const problem = text.trim();
    if (!problem || busy || !nameOk) return;
    setText("");
    setBusy(true);
    setError("");
    setView({ session_id: null, status: "active", history: [{ role: "student", content: problem }],
              analysis: {}, hint_level: 0, max_hints: 3 });
    try {
      setView(await api.startSession(student, problem));
      refreshProgress();
      refreshSessions();
    } catch (e) {
      setError(e.message);
      setView(null);
      setText(problem);
    } finally {
      setBusy(false);
    }
  }

  function send() {
    const t = text.trim();
    if (!t || busy || !view?.session_id) return;
    setText("");
    run(() => api.sendAnswer(view.session_id, student, { text: t, code_results: [] }), t);
  }

  function sendCode({ text: note, code, code_results }) {
    const shown = (note ? note + "\n\n" : "") + "```python\n" + code + "\n```";
    run(() => api.sendAnswer(view.session_id, student, { text: note, code, code_results }), shown);
  }

  function newProblem() {
    localStorage.removeItem(lastKey);
    setView(null);
    setError("");
    setText("");
  }

  async function openSession(id) {
    if (busy || id === view?.session_id) return;
    setBusy(true);
    setError("");
    try {
      setView(await api.getSession(id, student));
      setText("");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function removeSession(id) {
    if (!window.confirm("Delete this chat? Your progress scores stay.")) return;
    try {
      await api.deleteSession(id, student);
      if (view?.session_id === id) newProblem();
      refreshSessions();
    } catch (e) {
      setError(e.message);
    }
  }

  function pick(option) {              // a quick-check choice is sent as the student's answer
    if (busy || !active) return;
    run(() => api.sendAnswer(view.session_id, student, { text: option, code_results: [] }), option);
  }

  const onKey = (fn) => (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      fn();
    }
  };

  const a = view?.analysis || {};
  const useRunner = active && a.kind === "coding" && String(a.language).toLowerCase() === "python";

  return (
    <>
    {splash && (
      <div className="splash">
        <Logo className="splash-logo" />
      </div>
    )}
    <div className="layout">
      <aside className="side">
        <Logo className="brand" />
        <p className="muted">I won't just tell you the answer. I'll help you find it.</p>

        <button className="wide" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
          {theme === "dark" ? "☀️ Light Mode" : "🌙 Dark Mode"}
        </button>

        <label className="label">Your Name</label>
        <input value={name} onChange={(e) => setName(e.target.value)} disabled={!!view}
               placeholder="e.g. Bhagy" />
        {name && !nameOk && <p className="warn">Use letters, numbers, spaces, _ . - (max 40).</p>}

        <button className="wide" onClick={newProblem} disabled={busy || !view}>
          ➕ New Problem
        </button>

        <h2>Past Chats</h2>
        {sessions.length === 0 ? (
          <p className="muted small">Your earlier chats will appear here.</p>
        ) : (
          <div className="history-list">
            {sessions.map((s) => (
              <div key={s.id} className={`hist ${view?.session_id === s.id ? "current" : ""}`}>
                <button className="hist-main" onClick={() => openSession(s.id)} disabled={busy}>
                  <span className="hist-title">
                    {s.status === "solved" ? "✅" : s.status === "revealed" ? "🏳️" : "💬"} {s.title}
                  </span>
                  <span className="muted small">{[s.topic, when(s.updated)].filter(Boolean).join(" · ")}</span>
                </button>
                <button className="hist-del" onClick={() => removeSession(s.id)} title="Delete chat" aria-label="Delete chat">✕</button>
              </div>
            ))}
          </div>
        )}

        <h2>Your Progress</h2>
        <Progress progress={progress} />
      </aside>

      <main className="main">
        {!view && (
          <div className="start">
            <h2>What would you like to work on?</h2>
            <p className="muted">Maths, physics, coding, history, languages... paste any problem or question.</p>
            <textarea rows={5} value={text} onChange={(e) => setText(e.target.value)}
                      onKeyDown={onKey(start)} placeholder="e.g. Solve for x: 2x + 3 = 27" />
            <button className="primary" onClick={start} disabled={busy || !text.trim() || !nameOk}>
              Start
            </button>
            {!nameOk && <p className="muted small">Enter your name on the left first.</p>}
          </div>
        )}

        {view && (
          <>
            {a.topic && (
              <div className="tag">
                {a.subject} › {a.topic} · difficulty {a.difficulty}/5
              </div>
            )}
            <div className="chat">
              {view.history.map((m, i) => (
                <Message key={i} role={m.role} content={m.content} visual={m.visual}
                         options={i === view.history.length - 1 && active && !busy ? m.options : undefined}
                         onPick={pick} />
              ))}
              {busy && <div className="msg tutor thinking">CRONIN is thinking…</div>}
              <div ref={bottom} />
            </div>

            {error && <div className="error">{error}</div>}

            {view.status !== "active" && (
              <div className="banner">
                {view.status === "solved" ? "🎉 Solved! Nice work." : "Solution shown."}{" "}
                Ask me anything about it below, or click <b>New Problem</b>.
              </div>
            )}

            {view.session_id && (
              <div className="composer">
                {active && (
                <div className="row">
                  <button onClick={() => run(() => api.askHint(view.session_id, student))}
                          disabled={busy || view.hint_level >= view.max_hints}>
                    💡 Hint ({view.hint_level}/{view.max_hints})
                  </button>
                  <button onClick={() => run(() => api.askVisual(view.session_id, student))} disabled={busy}>
                    📊 Show Visual
                  </button>
                  <button onClick={() => run(() => api.askQuickCheck(view.session_id, student))} disabled={busy}>
                    🎯 Quick Check
                  </button>
                  <button onClick={() => {
                            if (window.confirm("Show the full solution? You'll learn more by trying first.")) {
                              run(() => api.showSolution(view.session_id, student));
                            }
                          }}
                          disabled={busy}>
                    🏳️ Show Solution
                  </button>
                </div>
                )}
                {useRunner ? (
                  <CodeRunner key={view.session_id} analysis={a} disabled={busy} onSubmit={sendCode} />
                ) : (
                  <div className="row">
                    <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)}
                              onKeyDown={onKey(send)} disabled={busy}
                              placeholder={active ? "Type your answer or thinking… (Enter to send, Shift+Enter for new line)" : "Ask a follow-up question…"} />
                    <button className="primary" onClick={send} disabled={busy || !text.trim()}>Send</button>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </main>
    </div>
    </>
  );
}
