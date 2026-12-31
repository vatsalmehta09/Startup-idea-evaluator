import { useEffect, useRef } from "react";
import { Download, FileText, Printer, X } from "lucide-react";

interface MemoPreviewModalProps {
  open: boolean;
  htmlDoc: string;
  onClose: () => void;
  onDownloadHtml: () => void;
  onDownloadMarkdown: () => void;
}

export function MemoPreviewModal({
  open,
  htmlDoc,
  onClose,
  onDownloadHtml,
  onDownloadMarkdown,
}: MemoPreviewModalProps) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    restoreFocusRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    // Move initial focus inside dialog
    const focusableSelector =
      'button:not([disabled]), [href], iframe, input, select, textarea, [tabindex]:not([tabindex="-1"])';
    const first = dialogRef.current?.querySelector<HTMLElement>(focusableSelector);
    first?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key === "Tab" && dialogRef.current) {
        const items = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(focusableSelector)
        ).filter((el) => el.offsetParent !== null);
        if (items.length === 0) return;
        const head = items[0];
        const tail = items[items.length - 1];
        if (e.shiftKey && document.activeElement === head) {
          e.preventDefault();
          tail.focus();
        } else if (!e.shiftKey && document.activeElement === tail) {
          e.preventDefault();
          head.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
      restoreFocusRef.current?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  const handlePrint = () => {
    frameRef.current?.contentWindow?.focus();
    frameRef.current?.contentWindow?.print();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="IC memo print preview"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#101215]/60 p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        className="vl-popover flex h-[88dvh] w-full max-w-4xl flex-col overflow-hidden rounded-[14px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2">
            <FileText className="size-4 text-[var(--brand)]" />
            <span className="text-[14.5px] font-semibold text-[var(--text)]">
              IC memo preview
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handlePrint}
              className="vl-press inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[8px] bg-[var(--primary)] px-3 text-[12.5px] font-semibold text-[var(--primary-ink)] hover:opacity-90"
            >
              <Printer className="size-3.5" />
              Print or PDF
            </button>
            <button
              type="button"
              onClick={onDownloadHtml}
              className="vl-press inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-3 text-[12.5px] font-medium text-[var(--text)] hover:border-[var(--control)]"
            >
              <Download className="size-3.5 text-[var(--muted)]" />
              HTML
            </button>
            <button
              type="button"
              onClick={onDownloadMarkdown}
              className="vl-press inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-3 text-[12.5px] font-medium text-[var(--text)] hover:border-[var(--control)]"
            >
              <Download className="size-3.5 text-[var(--muted)]" />
              Markdown
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close memo preview"
              className="inline-flex size-9 cursor-pointer items-center justify-center rounded-[8px] border border-[var(--border)] text-[var(--muted)] hover:border-[var(--control)] hover:text-[var(--text)]"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        <div className="vl-scroll flex-1 bg-[var(--ground)] p-3 sm:p-5">
          <iframe
            ref={frameRef}
            title="VentureLens IC memo preview"
            sandbox="allow-same-origin allow-modals"
            srcDoc={htmlDoc}
            className="h-full w-full rounded-[10px] border border-[var(--border)] bg-white"
          />
        </div>
      </div>
    </div>
  );
}
