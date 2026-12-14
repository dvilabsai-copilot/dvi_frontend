import React from "react";
import { cn } from "@/lib/utils";

function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);

  return parts
    .filter(Boolean)
    .map((part, index) => {
      if (/^`[^`]+`$/.test(part)) {
        return (
          <code
            key={`${index}-${part}`}
            className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[0.92em] text-slate-800"
          >
            {part.slice(1, -1)}
          </code>
        );
      }

      if (/^\*\*[^*]+\*\*$/.test(part)) {
        return (
          <strong key={`${index}-${part}`} className="font-semibold text-slate-900">
            {part.slice(2, -2)}
          </strong>
        );
      }

      return <React.Fragment key={`${index}-${part}`}>{part}</React.Fragment>;
    });
}

export function MarkdownPreview({
  markdown,
  className,
  showTables = false,
  fitWidth = false,
}: {
  markdown: string;
  className?: string;
  showTables?: boolean;
  fitWidth?: boolean;
}) {
  const lines = String(markdown || "").split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let codeLines: string[] | null = null;
  let codeBlockIndex = 0;
  let tableEnd = 0;
  const cells = (line: string) => line.trim().slice(1, -1).split(/(?<!\\)\|/)
    .map(value => value.trim().replace(/\\([\\|<>*_[\]`])/g, "$1"));

  const flushCode = () => {
    if (!codeLines) return;
    const key = `code-${codeBlockIndex += 1}`;
    blocks.push(
      <pre
        key={key}
        className={cn("rounded-xl border border-slate-200 bg-slate-950 p-4 text-sm leading-6 text-slate-100",
          fitWidth ? "whitespace-pre-wrap [overflow-wrap:anywhere]" : "overflow-x-auto")}
      >
        <code>{codeLines.join("\n")}</code>
      </pre>,
    );
    codeLines = null;
  };

  lines.forEach((line, index) => {
    if (index < tableEnd) return;
    const trimmed = line.trimEnd();

    if (trimmed.startsWith("```")) {
      if (codeLines) {
        flushCode();
      } else {
        codeLines = [];
      }
      return;
    }

    if (codeLines) {
      codeLines.push(line);
      return;
    }

    if (!trimmed) {
      blocks.push(<div key={`spacer-${index}`} className="h-3" />);
      return;
    }

    if (showTables && trimmed.startsWith("|") && trimmed.endsWith("|") &&
        /^\s*\|(?:\s*:?-{3,}:?\s*\|)+\s*$/.test(lines[index + 1] ?? "")) {
      const columns = cells(trimmed);
      const rows: string[][] = [];
      tableEnd = index + 2;
      while (tableEnd < lines.length && /^\|.*\|\s*$/.test(lines[tableEnd])) {
        const row = cells(lines[tableEnd]);
        if (row.length !== columns.length) break;
        rows.push(row);
        tableEnd += 1;
      }
      blocks.push(
        <div key={`table-${index}`} className={cn("rounded-md border border-slate-200", !fitWidth && "overflow-x-auto")}>
          <table aria-label="Sightseeing changes" role={fitWidth ? "table" : undefined} className={cn("w-full text-left text-sm",
            fitWidth ? "block [overflow-wrap:anywhere] md:table md:table-fixed" : "min-w-[38rem]")}>
            <thead role={fitWidth ? "rowgroup" : undefined} className={cn("text-slate-600", fitWidth && "max-md:sr-only")}>
              <tr role={fitWidth ? "row" : undefined}>{columns.map((column, i) => (
                <th key={i} scope="col" className="px-3 py-2 font-medium">{column}</th>
              ))}</tr>
            </thead>
            <tbody role={fitWidth ? "rowgroup" : undefined} className={fitWidth ? "block md:table-row-group" : undefined}>
              {rows.map((row, i) => <tr key={i} role={fitWidth ? "row" : undefined} className={cn("border-t border-slate-200 align-top",
                fitWidth && "grid grid-cols-2 gap-x-3 p-2 first:border-t-0 md:table-row md:p-0")}>
                {row.map((value, j) => <td key={j} role={fitWidth ? "cell" : undefined} className={cn(fitWidth
                  ? "block min-w-0 px-1 py-1 md:table-cell md:px-3 md:py-2" : "px-3 py-2",
                  fitWidth && (j === 0 || j === row.length - 1) && "max-md:col-span-2")}>
                  {fitWidth && <span className="block text-xs font-medium text-slate-600 md:hidden" aria-hidden="true">{columns[j]}</span>}
                  {value}
                </td>)}
              </tr>)}
            </tbody>
          </table>
        </div>,
      );
      return;
    }

    const heading = trimmed.match(/^(#{1,3})\s+(.*)$/);
    if (heading) {
      const level = heading[1].length;
      const text = heading[2];
      const baseClass =
        level === 1
          ? "text-3xl font-bold text-slate-950"
          : level === 2
            ? "text-2xl font-bold text-slate-950"
            : "text-xl font-semibold text-slate-900";
      const Tag = level === 1 ? "h1" : level === 2 ? "h2" : "h3";
      blocks.push(
        <Tag key={`heading-${index}`} className={cn(baseClass, "scroll-mt-6")}>
          {renderInline(text)}
        </Tag>,
      );
      return;
    }

    const quote = trimmed.match(/^>\s?(.*)$/);
    if (quote) {
      blocks.push(
        <div
          key={`quote-${index}`}
          className="rounded-lg border-l-4 border-[#d546ab] bg-[#fff7fb] px-4 py-3 text-sm leading-6 text-slate-700"
        >
          {renderInline(quote[1])}
        </div>,
      );
      return;
    }

    const ordered = trimmed.match(/^(\d+)\.\s+(.*)$/);
    if (ordered) {
      blocks.push(
        <div key={`ordered-${index}`} className="flex gap-3 pl-1 text-sm leading-7 text-slate-700">
          <span className="min-w-6 font-semibold text-slate-900">{ordered[1]}.</span>
          <span className="flex-1">{renderInline(ordered[2])}</span>
        </div>,
      );
      return;
    }

    const bullet = trimmed.match(/^[-*]\s+(.*)$/);
    if (bullet) {
      blocks.push(
        <div key={`bullet-${index}`} className="flex gap-3 pl-1 text-sm leading-7 text-slate-700">
          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#d546ab]" />
          <span className="flex-1">{renderInline(bullet[1])}</span>
        </div>,
      );
      return;
    }

    blocks.push(
      <p key={`para-${index}`} className="text-sm leading-7 text-slate-700">
        {renderInline(trimmed)}
      </p>,
    );
  });

  flushCode();

  return <div className={cn("space-y-3", fitWidth && "min-w-0 [overflow-wrap:anywhere]", className)}>{blocks}</div>;
}
