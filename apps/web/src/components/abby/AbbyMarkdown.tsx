// =============================================================================
// Medgnosis × Abby 2.0 — XSS-Safe Structured Markdown Renderer
// React TypeScript adaptation of UDC/DayFlow Glance's glance-md.js:
// Supports headings, bold/italic, inline code, fenced code blocks w/ Copy,
// Markdown tables, blockquotes, lists, and safe https:// links.
// =============================================================================

import { Fragment, useState, type ReactNode } from 'react';
import { Check, ClipboardCopy } from 'lucide-react';

function renderInline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  // Match inline code, markdown links, bold, or italic
  const tokenRe =
    /`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|\*\*([^*]+)\*\*|\*([^*]+)\*/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(<Fragment key={key++}>{text.slice(lastIndex, match.index)}</Fragment>);
    }
    if (match[1] !== undefined) {
      nodes.push(
        <code
          key={key++}
          className="px-1.5 py-0.5 rounded bg-s2/90 border border-edge/30 font-data text-[11px] text-info"
        >
          {match[1]}
        </code>,
      );
    } else if (match[2] !== undefined && match[3] !== undefined) {
      nodes.push(
        <a
          key={key++}
          href={match[3]}
          target="_blank"
          rel="noopener noreferrer"
          className="text-info underline underline-offset-2 hover:text-bright"
        >
          {match[2]}
        </a>,
      );
    } else if (match[4] !== undefined) {
      nodes.push(
        <strong key={key++} className="font-bold text-bright">
          {match[4]}
        </strong>,
      );
    } else if (match[5] !== undefined) {
      nodes.push(
        <em key={key++} className="italic text-bright/90">
          {match[5]}
        </em>,
      );
    }
    lastIndex = tokenRe.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(<Fragment key={key++}>{text.slice(lastIndex)}</Fragment>);
  }
  return nodes;
}

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = () => {
    void navigator.clipboard.writeText(code).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };
  return (
    <div className="neo-well-deep overflow-hidden my-2 border border-edge/30">
      <div className="flex items-center justify-between px-2.5 py-1 bg-s2/60 border-b border-edge/25 text-[10px] font-data text-dim">
        <span className="uppercase">{lang || 'code'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 text-dim hover:text-bright"
        >
          {copied ? <Check size={10} className="text-emerald" /> : <ClipboardCopy size={10} />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="p-2.5 overflow-x-auto text-[11px] leading-relaxed font-data text-bright m-0">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function AbbyMarkdown({ content }: { content: string }) {
  const src = content.replace(/\r\n?/g, '\n');
  if (!src.trim()) return null;

  // Split by fenced code blocks first
  const blocks: ReactNode[] = [];
  const fenceParts = src.split(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g);
  let k = 0;

  for (let p = 0; p < fenceParts.length; p++) {
    if (p % 3 === 1) {
      const lang = fenceParts[p] ?? '';
      const code = (fenceParts[p + 1] ?? '').replace(/\n$/, '');
      blocks.push(<CodeBlock key={`cb-${k++}`} lang={lang} code={code} />);
      p += 1; // skip code body index
      continue;
    }

    const segment = fenceParts[p] ?? '';
    const lines = segment.split('\n');
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();
      if (!trimmed) {
        i++;
        continue;
      }

      // Headings
      const hMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
      if (hMatch) {
        const level = hMatch[1].length;
        const cls =
          level === 1
            ? 'text-sm font-extrabold text-bright mt-2.5 mb-1'
            : level === 2
              ? 'text-xs font-bold text-bright mt-2 mb-1 uppercase tracking-wide text-info'
              : 'text-xs font-bold text-bright mt-2 mb-0.5';
        blocks.push(
          <div key={`h-${k++}`} className={cls}>
            {renderInline(hMatch[2])}
          </div>,
        );
        i++;
        continue;
      }

      // Blockquote
      if (trimmed.startsWith('> ')) {
        const qLines: string[] = [];
        while (i < lines.length && lines[i].trim().startsWith('> ')) {
          qLines.push(lines[i].trim().slice(2));
          i++;
        }
        blocks.push(
          <blockquote
            key={`q-${k++}`}
            className="border-l-2 border-info/70 pl-2.5 my-1.5 text-[11.5px] text-dim italic space-y-0.5"
          >
            {qLines.map((ql, idx) => (
              <div key={idx}>{renderInline(ql)}</div>
            ))}
          </blockquote>,
        );
        continue;
      }

      // Markdown table
      if (
        trimmed.includes('|') &&
        i + 1 < lines.length &&
        /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])
      ) {
        const parseRow = (r: string) =>
          r
            .trim()
            .replace(/^\||\|$/g, '')
            .split('|')
            .map((c) => c.trim());
        const headers = parseRow(line);
        i += 2;
        const rows: string[][] = [];
        while (i < lines.length && lines[i].trim().includes('|')) {
          rows.push(parseRow(lines[i]));
          i++;
        }
        blocks.push(
          <div key={`tbl-${k++}`} className="overflow-x-auto my-2 rounded-lg border border-edge/30">
            <table className="w-full text-[11px] border-collapse">
              <thead className="bg-s2/70">
                <tr>
                  {headers.map((h, hi) => (
                    <th key={hi} className="px-2 py-1 text-left font-bold text-bright border-b border-edge/30">
                      {renderInline(h)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-edge/20">
                {rows.map((r, ri) => (
                  <tr key={ri}>
                    {r.map((cell, ci) => (
                      <td key={ci} className="px-2 py-1 text-dim">
                        {renderInline(cell)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>,
        );
        continue;
      }

      // Unordered list
      if (/^[-*+]\s+/.test(trimmed)) {
        const items: string[] = [];
        while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
          items.push(lines[i].trim().replace(/^[-*+]\s+/, ''));
          i++;
        }
        blocks.push(
          <ul key={`ul-${k++}`} className="list-disc pl-4 my-1 space-y-0.5 text-xs text-bright/95">
            {items.map((it, idx) => (
              <li key={idx} className="leading-relaxed">
                {renderInline(it)}
              </li>
            ))}
          </ul>,
        );
        continue;
      }

      // Ordered list
      if (/^\d+\.\s+/.test(trimmed)) {
        const items: string[] = [];
        while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
          items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
          i++;
        }
        blocks.push(
          <ol key={`ol-${k++}`} className="list-decimal pl-4 my-1 space-y-0.5 text-xs text-bright/95">
            {items.map((it, idx) => (
              <li key={idx} className="leading-relaxed">
                {renderInline(it)}
              </li>
            ))}
          </ol>,
        );
        continue;
      }

      // Paragraph
      const para: string[] = [];
      while (
        i < lines.length &&
        lines[i].trim() &&
        !/^(#{1,3}\s+|[-*+]\s+|\d+\.\s+|>\s+)/.test(lines[i].trim())
      ) {
        para.push(lines[i].trim());
        i++;
      }
      blocks.push(
        <p key={`p-${k++}`} className="text-xs leading-relaxed text-bright/95 my-1">
          {para.map((pl, idx) => (
            <Fragment key={idx}>
              {idx > 0 && <br />}
              {renderInline(pl)}
            </Fragment>
          ))}
        </p>,
      );
    }
  }

  return <div className="space-y-1">{blocks}</div>;
}
