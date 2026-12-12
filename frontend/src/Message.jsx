import ReactMarkdown from "react-markdown";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import Visual from "./Visual";

// Gemini sometimes writes \( ... \) or \[ ... \] instead of $ ... $, so convert them.
// Plain numbers written as $5$ are turned back into normal text.
const fixMath = (s) =>
  s
    .replace(/\$(-?\d+(?:\.\d+)?)\$/g, "$1")
    .replace(/\\\[([\s\S]+?)\\\]/g, (_, m) => `$$${m}$$`)
    .replace(/\\\(([\s\S]+?)\\\)/g, (_, m) => `$${m}$`);

const capitalise = (s) => s.replace(/^(\s*)([a-z])/, (_, sp, c) => sp + c.toUpperCase());

// react-markdown does NOT render raw HTML, so tutor/student text cannot inject scripts (XSS-safe).
// `visual` is a spec the backend has validated; `options` are quick-check choices (last message only).
const stripTags = (s) => s.split(/<\s*student_message\s*>/i)[0].replace(/<\/?\s*(student_message|problem)\s*>/gi, "").trim();
export default function Message({ role, content, visual, options, onPick }) {
  return (
    <div className={`msg ${role} ${visual ? "has-visual" : ""}`}>
      <div className="who">{role === "student" ? "You" : "CRONIN"}</div>
      <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
        {fixMath(role === "student" ? content : capitalise(stripTags(content)))}
      </ReactMarkdown>
      {visual && <Visual spec={visual} />}
      {options && options.length > 0 && (
        <div className="chips">
          {options.map((o) => (
            <button key={o} className="chip" onClick={() => onPick(o)}>{o}</button>
          ))}
        </div>
      )}
    </div>
  );
}
