import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useDemo } from "./demoContext";

/**
 * A link to a public page (Privacy, Terms, Disclaimer). Inside the demo the app runs on its own
 * in-memory pages, so these open as a normal web page instead.
 */
export function PageLink({ to, className, children }: { to: string; className?: string; children: ReactNode }) {
  const demo = useDemo();
  if (demo) return <a href={to} className={className}>{children}</a>;
  return <Link to={to} className={className}>{children}</Link>;
}
