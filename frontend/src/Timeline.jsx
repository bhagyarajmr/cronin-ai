import { useState } from "react";

// Click a card to see its detail. The one "hidden" event is the student's job to work out first.
export default function Timeline({ spec }) {
  const [revealed, setRevealed] = useState({});
  const [open, setOpen] = useState(null);
  return (
    <ol className="timeline">
      {spec.events.map((e, i) => {
        const hidden = e.hidden && !revealed[i];
        return (
          <li key={i} className="tl-item">
            <span className="tl-dot" />
            {hidden ? (
              <button className="tl-card tl-secret" onClick={() => setRevealed({ ...revealed, [i]: true })}>
                ❓ <b>Your turn:</b> think about what happened here, then click to check
              </button>
            ) : e.detail ? (
              <button className="tl-card" onClick={() => setOpen(open === i ? null : i)}>
                {e.date && <b>{e.date} · </b>}{e.label}
                {open === i && <div className="tl-detail">{e.detail}</div>}
              </button>
            ) : (
              <div className="tl-card static">{e.date && <b>{e.date} · </b>}{e.label}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
