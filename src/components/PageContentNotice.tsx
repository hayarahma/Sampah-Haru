import { useLocation } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { getDefaultPageContent } from "../data/sampleData";
import { IconSparkle } from "./icons";

export function PageContentNotice() {
  const { pathname } = useLocation();
  const { getPageContent } = useApp();
  const content = getPageContent(pathname);
  const fallback = getDefaultPageContent(pathname);
  if (!content || !fallback) return null;

  const changed =
    content.title !== fallback.title || Boolean(content.subtitle) || Boolean(content.body);
  if (!changed) return null;

  return (
    <section className="page-content-notice">
      <div className="page-content-notice-mark" aria-hidden="true">
        <IconSparkle size={14} />
      </div>
      <div>
        {content.title !== fallback.title && <strong>{content.title}</strong>}
        {content.subtitle && <span className="page-content-notice-sub">{content.subtitle}</span>}
        {content.body && <p>{content.body}</p>}
      </div>
    </section>
  );
}
