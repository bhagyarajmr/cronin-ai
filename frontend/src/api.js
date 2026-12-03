// All calls to the CRONIN backend live here.
const headers = { "Content-Type": "application/json" };

async function handle(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = typeof data.detail === "string" ? data.detail : "Please check your input.";
    throw new Error(msg);
  }
  return data;
}

const q = (student) => `?student=${encodeURIComponent(student)}`;

export const startSession = (student, problem) =>
  fetch("/api/session/start", { method: "POST", headers, body: JSON.stringify({ student, problem }) }).then(handle);

export const sendAnswer = (sid, student, body) =>
  fetch(`/api/session/${sid}/answer${q(student)}`, { method: "POST", headers, body: JSON.stringify(body) }).then(handle);

export const askHint = (sid, student) =>
  fetch(`/api/session/${sid}/hint${q(student)}`, { method: "POST" }).then(handle);

export const showSolution = (sid, student) =>
  fetch(`/api/session/${sid}/reveal${q(student)}`, { method: "POST" }).then(handle);

export const getProgress = (student) =>
  fetch(`/api/progress/${encodeURIComponent(student)}`).then(handle);

export const askVisual = (sid, student) =>
  fetch(`/api/session/${sid}/visual${q(student)}`, { method: "POST" }).then(handle);

export const askQuickCheck = (sid, student) =>
  fetch(`/api/session/${sid}/quickcheck${q(student)}`, { method: "POST" }).then(handle);

export const listSessions = (student) =>
  fetch(`/api/sessions/${encodeURIComponent(student)}`).then(handle);

export const getSession = (sid, student) =>
  fetch(`/api/session/${sid}${q(student)}`).then(handle);

export const deleteSession = (sid, student) =>
  fetch(`/api/session/${sid}${q(student)}`, { method: "DELETE" }).then(handle);
