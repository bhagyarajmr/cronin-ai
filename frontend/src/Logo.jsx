// Two transparent versions of the logo stacked on top of each other.
// CSS cross-fades between them when the theme changes (see .logo-swap in styles.css).
export default function Logo({ className = "" }) {
  return (
    <span className={`logo-swap ${className}`}>
      <img className="logo-light" src="/logo-light.png" alt="CRONIN Ai" />
      <img className="logo-dark" src="/logo-dark.png" alt="" aria-hidden="true" />
    </span>
  );
}
