import type { ReactNode } from "react";

export function Card({
  title,
  action,
  children,
  className = "",
}: {
  title?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`card ${className}`.trim()}>
      {(title || action) && (
        <div className="card-head">
          {title && <h3>{title}</h3>}
          {action}
        </div>
      )}
      <div className="card-body">{children}</div>
    </section>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <header className="page-head">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {description && <p className="muted">{description}</p>}
      </div>
      {action}
    </header>
  );
}

export function Metric({
  label,
  value,
  note,
}: {
  label: string;
  value: string;
  note?: string;
}) {
  return (
    <div className="kpi-card">
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{value}</div>
      {note && <div className="small muted">{note}</div>}
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const normalized = status.toLowerCase();
  let className = "badge badge-neutral";
  if (
    normalized.includes("lunas") ||
    ["selesai", "aman", "aktif", "diterima", "berhasil"].includes(normalized)
  ) {
    className = "badge badge-ok";
  } else if (
    normalized.includes("diproses") ||
    normalized.includes("disiapkan") ||
    ["menipis", "dikirim", "berlangsung", "draf"].includes(normalized)
  ) {
    className = "badge badge-warn";
  } else if (
    normalized.includes("menunggu") ||
    ["kritis", "batal", "gagal", "nonaktif"].includes(normalized)
  ) {
    className = "badge badge-danger";
  } else if (["customer web", "customer version", "qris"].includes(normalized)) {
    className = "badge badge-info";
  }
  return <span className={className}>{status}</span>;
}

export function SampleNote({ children }: { children?: ReactNode }) {
  return (
    <div className="note">
      {children ?? "Data pada halaman ini adalah contoh dari desain Pen.dev, bukan data produksi."}
    </div>
  );
}

export function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="placeholder-visual">
      <div>
        <strong>{title}</strong>
        <p className="small muted">{description}</p>
      </div>
    </div>
  );
}
