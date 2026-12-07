import React from "react";
import { Download, ExternalLink, Info, X } from "lucide-react";
export async function api(url: string, body?: unknown, method?: string) {
  const r = await fetch(url, {
    method: method || (body === undefined ? "GET" : "POST"),
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const b = await r.json();
  if (!r.ok) throw Error(b.error || "Request failed");
  return b;
}
export const fmt = (v: number | null | undefined, d = 2) =>
  v == null
    ? "—"
    : v.toLocaleString("en-US", {
        minimumFractionDigits: d,
        maximumFractionDigits: d,
      });
export const pct = (v: number | null | undefined, cert = false) =>
  v == null
    ? "Unavailable"
    : !cert && v === 0
      ? "<0.1%"
      : !cert && v === 1
        ? ">99.9%"
        : (v * 100).toFixed(1) + "%";
export const time = (date: string) =>
  new Date(date).toLocaleString("en-US", {
    timeZone: "America/Los_Angeles",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });
export function download(
  name: string,
  text: string,
  type = "application/json",
) {
  const u = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = u;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 2000);
}
export function Badge({
  children,
  tone = "muted",
}: {
  children: React.ReactNode;
  tone?: string;
}) {
  return <span className={"badge " + tone}>{children}</span>;
}
export function Note({ children }: { children: React.ReactNode }) {
  return (
    <div className="note">
      <Info size={16} />
      <div>{children}</div>
    </div>
  );
}
export function Avatar({
  id,
  name,
  size = "",
}: {
  id: number;
  name: string;
  size?: string;
}) {
  return (
    <span
      className={"avatar " + size}
      style={{ "--hue": String((id * 41 + 130) % 360) } as React.CSSProperties}
    >
      {name
        .split(" ")
        .map((w) => w[0])
        .join("")
        .slice(0, 2)
        .toUpperCase()}
    </span>
  );
}
export function Audit({
  data,
  title = "Audit this number",
}: {
  data: unknown;
  title?: string;
}) {
  return (
    <details className="audit">
      <summary>
        <Info size={12} />
        {title}
      </summary>
      <pre>{JSON.stringify(data, null, 2)}</pre>
      <button
        className="text-btn"
        onClick={() =>
          download("nexus-audit.json", JSON.stringify(data, null, 2))
        }
      >
        <Download size={13} /> Export audit JSON
      </button>
    </details>
  );
}
export function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  const ref = React.useRef<HTMLDialogElement>(null);
  React.useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} onCancel={onClose} className="modal">
      <div className="modal-head">
        <h2>{title}</h2>
        <button
          aria-label="Close dialog"
          className="icon-btn"
          onClick={onClose}
        >
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function SourceLink() {
  return (
    <a
      className="source-link"
      href="https://thetradecalc.com"
      target="_blank"
      rel="noreferrer"
    >
      Values by TheTradeCalc <ExternalLink size={11} />
    </a>
  );
}
export function Section({
  eyebrow,
  title,
  aside,
}: {
  eyebrow: string;
  title: string;
  aside?: React.ReactNode;
}) {
  return (
    <div className="section-head">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h2>{title}</h2>
      </div>
      {aside}
    </div>
  );
}
