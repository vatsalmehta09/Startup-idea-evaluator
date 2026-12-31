import { fieldLabel } from "@/lib/formatters";

export function StructuredDetails({ data }: { data: unknown }) {
  if (data === null || data === undefined) return null;
  if (typeof data !== "object") {
    return <p className="text-[13.5px] leading-relaxed text-[var(--text)]">{String(data)}</p>;
  }
  if (Array.isArray(data)) {
    return (
      <ul className="space-y-1.5 text-[13.5px]">
        {data.map((item, idx) => (
          <li key={idx} className="flex items-start gap-2.5">
            <span className="mt-2 size-1.5 shrink-0 rounded-full bg-[var(--brand)]" />
            <div className="min-w-0 flex-1 text-[var(--text)]">
              {typeof item === "object" ? <StructuredDetails data={item} /> : String(item)}
            </div>
          </li>
        ))}
      </ul>
    );
  }
  const entries = Object.entries(data as Record<string, unknown>).filter(
    ([, v]) => v !== undefined && v !== null
  );
  return (
    <dl className="divide-y divide-[var(--rule)] text-[13.5px]">
      {entries.map(([k, v]) => (
        <div key={k} className="py-2.5 first:pt-0 last:pb-0">
          <dt className="text-[12px] font-medium text-[var(--muted)]">{fieldLabel(k)}</dt>
          <dd className="mt-1 text-[var(--text)]">
            {typeof v === "object" ? <StructuredDetails data={v} /> : String(v)}
          </dd>
        </div>
      ))}
    </dl>
  );
}
