#!/usr/bin/env node

/**
 * Converts a Markdown file to clean HTML using only standard HTML tags (no CSS).
 * Zero external dependencies — uses basic regex-based parsing.
 *
 * Usage:
 *   node md-to-html.js <input.md> <output.html>
 */

import fs from 'fs';
import path from 'path';

function main() {
  const args = process.argv.slice(2);

  if (args.length < 2) {
    console.error('Usage: node md-to-html.js <input.md> <output.html>');
    process.exit(1);
  }

  const inputPath = path.resolve(args[0]);
  const outputPath = path.resolve(args[1]);

  if (!fs.existsSync(inputPath)) {
    console.error(`Input file not found: ${inputPath}`);
    process.exit(1);
  }

  const markdown = fs.readFileSync(inputPath, 'utf-8');
  const html = convertMarkdownToHtml(markdown);

  // Ensure output directory exists
  const outDir = path.dirname(outputPath);
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }

  fs.writeFileSync(outputPath, html, 'utf-8');
  console.log(`Converted: ${inputPath} -> ${outputPath}`);
  console.log(`Output size: ${(Buffer.byteLength(html, 'utf-8') / 1024).toFixed(1)} KB`);
}

/**
 * Convert Markdown text to HTML using only standard tags.
 * @param {string} md
 * @returns {string}
 */
function convertMarkdownToHtml(md) {
  const lines = md.split('\n');
  const htmlLines = [];
  let inCodeBlock = false;
  let inList = false;
  let listType = '';       // 'ul' or 'ol'
  let inBlockquote = false;
  let inTable = false;
  let tableRows = [];

  // Extract title from first H1 if present
  let title = 'Report';
  for (const line of lines) {
    const h1Match = line.match(/^#\s+(.+)/);
    if (h1Match) {
      title = h1Match[1].replace(/[*_`]/g, '');
      break;
    }
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Code blocks
    if (line.trim().startsWith('```')) {
      if (inCodeBlock) {
        htmlLines.push('</code></pre>');
        inCodeBlock = false;
      } else {
        closeOpenBlocks();
        inCodeBlock = true;
        htmlLines.push('<pre><code>');
      }
      continue;
    }

    if (inCodeBlock) {
      htmlLines.push(escapeHtml(line));
      continue;
    }

    // Table rows
    if (line.trim().startsWith('|') && line.trim().endsWith('|')) {
      if (!inTable) {
        closeOpenBlocks();
        inTable = true;
        tableRows = [];
      }
      tableRows.push(line.trim());
      continue;
    } else if (inTable) {
      htmlLines.push(renderTable(tableRows));
      inTable = false;
      tableRows = [];
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(line.trim())) {
      closeOpenBlocks();
      htmlLines.push('<hr>');
      continue;
    }

    // Headings
    const headingMatch = line.match(/^(#{1,6})\s+(.+)/);
    if (headingMatch) {
      closeOpenBlocks();
      const level = headingMatch[1].length;
      const text = processInline(headingMatch[2]);
      htmlLines.push(`<h${level}>${text}</h${level}>`);
      continue;
    }

    // Blockquotes
    if (line.trim().startsWith('>')) {
      if (!inBlockquote) {
        closeList();
        inBlockquote = true;
        htmlLines.push('<blockquote>');
      }
      const content = processInline(line.trim().replace(/^>\s?/, ''));
      htmlLines.push(`<p>${content}</p>`);
      continue;
    } else if (inBlockquote) {
      htmlLines.push('</blockquote>');
      inBlockquote = false;
    }

    // Unordered list items
    const ulMatch = line.match(/^(\s*)[-*+]\s+(.+)/);
    if (ulMatch) {
      if (!inList || listType !== 'ul') {
        closeList();
        inList = true;
        listType = 'ul';
        htmlLines.push('<ul>');
      }
      htmlLines.push(`<li>${processInline(ulMatch[2])}</li>`);
      continue;
    }

    // Ordered list items
    const olMatch = line.match(/^(\s*)\d+\.\s+(.+)/);
    if (olMatch) {
      if (!inList || listType !== 'ol') {
        closeList();
        inList = true;
        listType = 'ol';
        htmlLines.push('<ol>');
      }
      htmlLines.push(`<li>${processInline(olMatch[2])}</li>`);
      continue;
    }

    // Close list if we're no longer in list items
    if (inList && line.trim() !== '') {
      closeList();
    }

    // Empty lines
    if (line.trim() === '') {
      if (inList) {
        // Keep list open across single blank lines
      }
      continue;
    }

    // Regular paragraph
    htmlLines.push(`<p>${processInline(line)}</p>`);
  }

  // Close any remaining open blocks
  closeOpenBlocks();
  if (inTable) {
    htmlLines.push(renderTable(tableRows));
  }

  const body = htmlLines.join('\n');

  return `<!DOCTYPE html>
<html lang="sr">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
</head>
<body>
${body}
</body>
</html>`;

  function closeOpenBlocks() {
    closeList();
    if (inBlockquote) {
      htmlLines.push('</blockquote>');
      inBlockquote = false;
    }
  }

  function closeList() {
    if (inList) {
      htmlLines.push(listType === 'ol' ? '</ol>' : '</ul>');
      inList = false;
      listType = '';
    }
  }
}

/**
 * Process inline Markdown formatting.
 * @param {string} text
 * @returns {string}
 */
function processInline(text) {
  let result = text;

  // Escape HTML entities first (but preserve our generated HTML later)
  result = escapeHtml(result);

  // Bold + italic: ***text*** or ___text___
  result = result.replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>');
  result = result.replace(/___(.+?)___/g, '<strong><em>$1</em></strong>');

  // Bold: **text** or __text__
  result = result.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  result = result.replace(/__(.+?)__/g, '<strong>$1</strong>');

  // Italic: *text* or _text_ (but not in the middle of words for _)
  result = result.replace(/\*(.+?)\*/g, '<em>$1</em>');
  result = result.replace(/(?<!\w)_(.+?)_(?!\w)/g, '<em>$1</em>');

  // Inline code: `text`
  result = result.replace(/`([^`]+)`/g, '<code>$1</code>');

  // Links: [text](url)
  result = result.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');

  return result;
}

/**
 * Escape HTML special characters.
 * @param {string} text
 * @returns {string}
 */
function escapeHtml(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Render a set of table rows to HTML.
 * @param {string[]} rows
 * @returns {string}
 */
function renderTable(rows) {
  if (rows.length === 0) return '';

  const parseRow = (row) =>
    row.split('|').slice(1, -1).map(cell => cell.trim());

  // Check if second row is a separator row (---, :--:, etc.)
  let headerRow = null;
  let dataStartIndex = 0;

  if (rows.length >= 2) {
    const secondRowCells = parseRow(rows[1]);
    const isSeparator = secondRowCells.every(cell => /^[-:]+$/.test(cell));
    if (isSeparator) {
      headerRow = parseRow(rows[0]);
      dataStartIndex = 2;
    }
  }

  let html = '<table>\n';

  if (headerRow) {
    html += '<thead>\n<tr>\n';
    for (const cell of headerRow) {
      html += `<th>${processInline(cell)}</th>\n`;
    }
    html += '</tr>\n</thead>\n';
  }

  html += '<tbody>\n';
  for (let i = dataStartIndex; i < rows.length; i++) {
    const cells = parseRow(rows[i]);
    html += '<tr>\n';
    for (const cell of cells) {
      html += `<td>${processInline(cell)}</td>\n`;
    }
    html += '</tr>\n';
  }
  html += '</tbody>\n</table>';

  return html;
}

main();
