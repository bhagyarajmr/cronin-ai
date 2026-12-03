export default function Progress({ progress }) {
  if (!progress || progress.topics.length === 0) {
    return <p className="muted">Solve a problem to start tracking your progress.</p>;
  }
  return (
    <div>
      {progress.topics.map((t) => {
        const pct = Math.round((t.avg_score ?? 0) * 100);
        const weak = (t.avg_score ?? 0) < 0.6;
        return (
          <div key={t.subject + t.topic} className="topic">
            <div className="topic-row">
              <span>{t.topic}</span>
              <span>{pct}%</span>
            </div>
            <div className="bar">
              <div className={`fill ${weak ? "weak" : ""}`} style={{ width: `${pct}%` }} />
            </div>
            <div className="muted small">
              {t.subject} · {t.attempts} attempt{t.attempts === 1 ? "" : "s"}
            </div>
          </div>
        );
      })}
      {progress.weak_topics.length > 0 && (
        <p className="warn">Needs practice: {progress.weak_topics.join(", ")}</p>
      )}
    </div>
  );
}
