import { useMemo } from 'react';
import { parseMarkdownBlocks, tokenizeInline } from '../utils/safeMarkdown';

interface SafeMarkdownViewProps {
  markdown: string;
}

function InlineContent({ text }: { text: string }) {
  const tokens = useMemo(() => tokenizeInline(text), [text]);

  return (
    <>
      {tokens.map((tok, idx) => {
        if (tok.type === 'bold') {
          return (
            <strong key={idx} className="font-semibold text-slate-900 dark:text-slate-100">
              {tok.value}
            </strong>
          );
        }
        if (tok.type === 'italic') {
          return (
            <em key={idx} className="italic">
              {tok.value}
            </em>
          );
        }
        if (tok.type === 'code') {
          return (
            <code
              key={idx}
              className="font-mono text-[13px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200"
            >
              {tok.value}
            </code>
          );
        }
        if (tok.type === 'link') {
          const innerParts = tok.text.split(/(`[^`]+`)/g).filter(Boolean);
          return (
            <a
              key={idx}
              href={tok.href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-indigo-700 dark:text-indigo-400 underline underline-offset-2 decoration-indigo-300 dark:decoration-indigo-700 hover:decoration-indigo-600"
            >
              {innerParts.map((part, pIdx) =>
                part.startsWith('`') && part.endsWith('`') && part.length > 2 ? (
                  <code
                    key={pIdx}
                    className="font-mono text-[13px] px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                  >
                    {part.slice(1, -1)}
                  </code>
                ) : (
                  <span key={pIdx}>{part}</span>
                )
              )}
            </a>
          );
        }
        return <span key={idx}>{tok.value}</span>;
      })}
    </>
  );
}

export function SafeMarkdownView({ markdown }: SafeMarkdownViewProps) {
  const blocks = useMemo(() => parseMarkdownBlocks(markdown), [markdown]);

  if (blocks.length === 0) {
    return (
      <p className="text-sm text-slate-500 dark:text-slate-400">
        No readable README content was found.
      </p>
    );
  }

  return (
    <div className="space-y-4 max-w-[72ch] text-[15px] leading-relaxed text-slate-700 dark:text-slate-300">
      {blocks.map((block, idx) => {
        if (block.type === 'heading') {
          if (block.level === 1) {
            return (
              <h1
                key={idx}
                className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 pb-2 border-b border-slate-200 dark:border-slate-800"
              >
                <InlineContent text={block.text} />
              </h1>
            );
          }
          if (block.level === 2) {
            return (
              <h2
                key={idx}
                className="font-display text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100 pt-2 pb-1.5 border-b border-slate-100 dark:border-slate-800/80"
              >
                <InlineContent text={block.text} />
              </h2>
            );
          }
          return (
            <h3
              key={idx}
              className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 pt-1"
            >
              <InlineContent text={block.text} />
            </h3>
          );
        }

        if (block.type === 'code') {
          return (
            <div
              key={idx}
              className="rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100"
            >
              {block.lang && (
                <div className="px-3 py-1.5 text-[11px] font-mono text-slate-400 border-b border-slate-800">
                  {block.lang}
                </div>
              )}
              <pre className="p-3.5 overflow-x-auto text-[13px] leading-relaxed font-mono">
                <code>{block.code}</code>
              </pre>
            </div>
          );
        }

        if (block.type === 'list') {
          const Tag = block.ordered ? 'ol' : 'ul';
          return (
            <Tag
              key={idx}
              className={`space-y-1.5 pl-5 ${block.ordered ? 'list-decimal' : 'list-disc'}`}
            >
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx}>
                  <InlineContent text={item} />
                </li>
              ))}
            </Tag>
          );
        }

        if (block.type === 'blockquote') {
          return (
            <blockquote
              key={idx}
              className="px-4 py-2.5 rounded-lg bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 italic"
            >
              <InlineContent text={block.text} />
            </blockquote>
          );
        }

        if (block.type === 'hr') {
          return <hr key={idx} className="border-slate-200 dark:border-slate-800 my-4" />;
        }

        return (
          <p key={idx}>
            <InlineContent text={block.text} />
          </p>
        );
      })}
    </div>
  );
}
