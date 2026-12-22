import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMarkdownBlocks, tokenizeInline } from './safeMarkdown';

test('parseMarkdownBlocks parses headings, code blocks, lists, and paragraphs safely', () => {
  const md = `# Title

Hello world.

<script>alert(1)</script>

## Install

\`\`\`bash
npm install
\`\`\`

- Item one
- Item two
`;
  const blocks = parseMarkdownBlocks(md);
  assert.equal(blocks[0].type, 'heading');
  assert.equal(blocks[1].type, 'paragraph');
  assert.equal(blocks.some((b) => b.type === 'code' && b.lang === 'bash'), true);
  assert.equal(blocks.some((b) => b.type === 'list' && b.items.length === 2), true);
  // Raw script tag stripped by HTML tag removal
  assert.equal(
    blocks.some((b) => b.type === 'paragraph' && b.text.includes('<script>')),
    false
  );
});

test('tokenizeInline neutralizes javascript: links and keeps valid https: links', () => {
  const tokens = tokenizeInline('Click [bad](javascript:alert(1)) or [good](https://vite.dev) and `code`');
  const bad = tokens.find((t) => t.type === 'text' && t.value === 'bad');
  const good = tokens.find((t) => t.type === 'link' && t.text === 'good');
  const code = tokens.find((t) => t.type === 'code' && t.value === 'code');

  assert.ok(bad, 'javascript link should degrade to plain text');
  assert.equal(good?.type === 'link' ? good.href : '', 'https://vite.dev/');
  assert.ok(code);
});
