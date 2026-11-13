import fs from 'fs';
import path from 'path';

const SRC_DIR = path.join(process.cwd(), 'src');

function walk(dir) {
  let results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results = results.concat(walk(full));
    } else if (full.endsWith('.tsx') || full.endsWith('.ts')) {
      results.push(full);
    }
  }
  return results;
}

const REPLACEMENTS = [
  // Replace any remaining Unsplash URLs with local SVG placeholder
  [/https:\/\/images\.unsplash\.com\/[^\s'")`]+/g, '/placeholders/restaurant.svg'],
  // Legacy .png store paths -> .webp
  [/\/stores\/([a-z0-9-]+)\.png/g, '/stores/$1.webp'],

  // Sub-13px font sizes -> text-[13px]
  [/\btext-\[(8|9|10|11|12)px\]/g, 'text-[13px]'],

  // Font weight cleanup
  [/\bfont-black\b/g, 'font-bold'],

  // Radii normalization
  [/\brounded-3xl\b/g, 'rounded-[14px]'],
  [/\brounded-t-3xl\b/g, 'rounded-t-[14px]'],
  [/\brounded-2xl\b/g, 'rounded-[14px]'],
  [/\brounded-xl\b/g, 'rounded-[8px]'],

  // Card shadows -> clean flat design
  [/\bshadow-(xs|sm|md|lg|xl|2xl)\b/g, ''],
  [/\bhover:shadow-(xs|sm|md|lg|xl|2xl)\b/g, ''],
  [/\bhover:-translate-y-[0-9.]+\b/g, ''],
  [/\bhover:scale-\[[0-9.]+\]/g, ''],
  [/\bgroup-hover:scale-[0-9]+/g, ''],

  // Emerald / Teal -> Brand
  [/\bbg-emerald-(950|900|800)\b/g, 'bg-brand-deep'],
  [/\bbg-emerald-(700|600|500)\b/g, 'bg-brand'],
  [/\bbg-emerald-(50|100|200)(?:\/[0-9]+)?\b/g, 'bg-brand-light'],
  [/\bhover:bg-emerald-(800|700|600|500)\b/g, 'hover:bg-brand-deep'],
  [/\bhover:bg-emerald-(50|100)(?:\/[0-9]+)?\b/g, 'hover:bg-brand-light'],
  [/\btext-emerald-(950|900|800|700|600|500)\b/g, 'text-brand'],
  [/\btext-emerald-(50|100|200|300|400)\b/g, 'text-paper'],
  [/\bborder-emerald-(100|200|300|400|500|600|700|800|900)(?:\/[0-9]+)?\b/g, 'border-brand'],
  [/\bfocus:border-emerald-[0-9]+\b/g, 'focus:border-brand'],
  [/\bfocus:ring-emerald-[0-9]+(?:\/[0-9]+)?\b/g, 'focus:ring-brand/20'],
  [/\bring-emerald-[0-9]+(?:\/[0-9]+)?\b/g, 'ring-brand/20'],
  [/\bfrom-emerald-[0-9]+(?:\/[0-9]+)?\b/g, 'from-brand-deep'],
  [/\bvia-emerald-[0-9]+(?:\/[0-9]+)?\b/g, 'via-brand'],
  [/\bto-emerald-[0-9]+(?:\/[0-9]+)?\b/g, 'to-brand'],

  [/\bbg-teal-[0-9]+(?:\/[0-9]+)?\b/g, 'bg-brand'],
  [/\btext-teal-[0-9]+\b/g, 'text-brand'],
  [/\bborder-teal-[0-9]+(?:\/[0-9]+)?\b/g, 'border-brand'],
  [/\bfrom-teal-[0-9]+(?:\/[0-9]+)?\b/g, 'from-brand'],
  [/\bvia-teal-[0-9]+(?:\/[0-9]+)?\b/g, 'via-brand'],
  [/\bto-teal-[0-9]+(?:\/[0-9]+)?\b/g, 'to-brand-deep'],

  // Rose / Red -> Hibiscus / Danger
  [/\bbg-rose-(600|700|500)\b/g, 'bg-hibiscus'],
  [/\bbg-rose-(50|100|200)(?:\/[0-9]+)?\b/g, 'bg-hibiscus-light'],
  [/\bhover:bg-rose-(600|700|500|100|50)\b/g, 'hover:bg-hibiscus-light'],
  [/\btext-rose-(900|800|700|600|500|400)\b/g, 'text-hibiscus'],
  [/\bborder-rose-[0-9]+(?:\/[0-9]+)?\b/g, 'border-hibiscus'],
  [/\bring-rose-[0-9]+(?:\/[0-9]+)?\b/g, 'ring-hibiscus/20'],
  [/\bfrom-rose-[0-9]+(?:\/[0-9]+)?\b/g, 'from-hibiscus'],
  [/\bto-rose-[0-9]+(?:\/[0-9]+)?\b/g, 'to-hibiscus'],

  // Amber -> Warning / Sand
  [/\bbg-amber-(500|600|700)\b/g, 'bg-warning'],
  [/\bbg-amber-(50|100|200|300|400)(?:\/[0-9]+)?\b/g, 'bg-warning-light'],
  [/\bhover:bg-amber-[0-9]+(?:\/[0-9]+)?\b/g, 'hover:bg-warning-light'],
  [/\btext-amber-(950|900|800|700|600|500|400|300)\b/g, 'text-warning'],
  [/\bborder-amber-[0-9]+(?:\/[0-9]+)?\b/g, 'border-sand'],
  [/\bring-amber-[0-9]+(?:\/[0-9]+)?\b/g, 'ring-warning/20'],
  [/\bfrom-amber-[0-9]+(?:\/[0-9]+)?\b/g, 'from-warning'],
  [/\bto-amber-[0-9]+(?:\/[0-9]+)?\b/g, 'to-warning'],

  // Indigo / Sky -> Brand / Paper
  [/\bbg-indigo-(600|700|500)\b/g, 'bg-brand'],
  [/\bbg-indigo-(50|100|200)(?:\/[0-9]+)?\b/g, 'bg-brand-light'],
  [/\btext-indigo-[0-9]+\b/g, 'text-brand'],
  [/\bborder-indigo-[0-9]+(?:\/[0-9]+)?\b/g, 'border-sand'],
  [/\bring-indigo-[0-9]+(?:\/[0-9]+)?\b/g, 'ring-brand/20'],
  [/\bfrom-indigo-[0-9]+(?:\/[0-9]+)?\b/g, 'from-brand'],
  [/\bto-indigo-[0-9]+(?:\/[0-9]+)?\b/g, 'to-brand'],

  // Slate -> Ink / Paper / Sand
  [/\bbg-slate-(950|900|800|700)\b/g, 'bg-ink'],
  [/\bhover:bg-slate-(900|800|700)\b/g, 'hover:bg-ink'],
  [/\bbg-slate-(50|100|200)(?:\/[0-9]+)?\b/g, 'bg-paper'],
  [/\bhover:bg-slate-(50|100|200)(?:\/[0-9]+)?\b/g, 'hover:bg-paper'],
  [/\btext-slate-(950|900|800|700)\b/g, 'text-ink'],
  [/\btext-slate-(600|500|400|300)\b/g, 'text-ink-muted'],
  [/\bplaceholder:text-slate-[0-9]+\b/g, 'placeholder:text-ink-muted'],
  [/\bborder-slate-(100|200|300|400|500|600|700|800)(?:\/[0-9]+)?\b/g, 'border-sand'],
  [/\bhover:border-slate-[0-9]+\b/g, 'hover:border-sand'],
  [/\bdivide-slate-[0-9]+\b/g, 'divide-sand'],
  [/\bring-slate-[0-9]+(?:\/[0-9]+)?\b/g, 'ring-sand'],
  [/\bfrom-slate-[0-9]+(?:\/[0-9]+)?\b/g, 'from-paper'],
  [/\bto-slate-[0-9]+(?:\/[0-9]+)?\b/g, 'to-paper'],

  // Physical directional utilities -> Logical RTL utilities (in RTL: right = start, left = end)
  [/\bmr-([0-9.]+|auto)\b/g, 'ms-$1'],
  [/\bml-([0-9.]+|auto)\b/g, 'me-$1'],
  [/\bpr-([0-9.]+)\b/g, 'ps-$1'],
  [/\bpl-([0-9.]+)\b/g, 'pe-$1'],
  [/\bright-([0-9.]+)\b/g, 'start-$1'],
  [/\bleft-([0-9.]+)\b/g, 'end-$1'],
  [/\btext-right\b/g, 'text-start'],
  [/\btext-left\b/g, 'text-end'],
];

const files = walk(SRC_DIR);
let updatedCount = 0;

for (const file of files) {
  const original = fs.readFileSync(file, 'utf-8');
  let modified = original;
  for (const [regex, replacement] of REPLACEMENTS) {
    modified = modified.replace(regex, replacement);
  }
  if (modified !== original) {
    fs.writeFileSync(file, modified, 'utf-8');
    updatedCount++;
  }
}

console.log(`Codemod applied semantic tokens & RTL logical utilities to ${updatedCount} files.`);
