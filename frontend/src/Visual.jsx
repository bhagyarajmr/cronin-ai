import FunctionPlot from "./FunctionPlot";
import Projectile from "./Projectile";
import Timeline from "./Timeline";

export default function Visual({ spec }) {
  const body =
    spec.type === "function_plot" ? <FunctionPlot spec={spec} /> :
    spec.type === "timeline" ? <Timeline spec={spec} /> :
    spec.type === "projectile" ? <Projectile spec={spec} /> : null;
  if (!body) return null;
  return (
    <div className="visual">
      {spec.title && <div className="visual-title">{spec.title}</div>}
      {body}
    </div>
  );
}
