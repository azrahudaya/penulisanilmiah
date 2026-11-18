// Hitung ulang Precision, Recall, dan F1-Score ekstraksi dari ekspor research_logs.csv
// menggunakan kriteria akhir penelitian (Tabel 3.10):
//   judul  : kemiripan karakter Levenshtein > 40%
//   tanggal: harus sama persis (YYYY-MM-DD)
//   waktu  : toleransi 60 menit, hanya bila transkrip menyebut jam secara eksplisit
// Pemakaian: node scripts/recompute-extraction-metrics.js research_logs.csv
import fs from 'node:fs';

const TITLE_THRESHOLD = 0.4;
const TIME_TOLERANCE_MINUTES = 60;
const EXPLICIT_TIME_PATTERNS = [
  /\bjam\s*(\d{1,2})(?:[:.](\d{1,2}))?/,
  /\b(\d{1,2})[:.](\d{1,2})\b/,
  /\b(?:dalam\s+)?(\d+)\s*(menit|jam)\s*(?:lagi|dari sekarang)/,
  /\bsetengah\s+jam/,
];

function similarity(left, right) {
  const a = String(left || '').toLowerCase();
  const b = String(right || '').toLowerCase();
  if (!a && !b) return 1;
  const matrix = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i += 1) matrix[i][0] = i;
  for (let j = 0; j <= b.length; j += 1) matrix[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(matrix[i - 1][j] + 1, matrix[i][j - 1] + 1, matrix[i - 1][j - 1] + cost);
    }
  }
  return 1 - matrix[a.length][b.length] / Math.max(a.length, b.length, 1);
}

function taskDate(task) {
  if (task.deadline_iso) return String(task.deadline_iso).slice(0, 10);
  return task.date || '';
}

function taskMinutes(task) {
  let time = task.time || '';
  if (task.deadline_iso && String(task.deadline_iso).includes('T')) {
    time = String(task.deadline_iso).split('T')[1].slice(0, 5);
  }
  const match = String(time).match(/^(\d{2}):(\d{2})/);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function hasExplicitTime(transcript) {
  const text = String(transcript || '').toLowerCase();
  return EXPLICIT_TIME_PATTERNS.some((pattern) => pattern.test(text));
}

export function calculateExtractionMetrics(extracted, groundTruth, transcript) {
  const checkTime = hasExplicitTime(transcript);
  const matched = new Set();
  let tp = 0;
  extracted.forEach((item) => {
    let best = null;
    groundTruth.forEach((gt, idx) => {
      if (matched.has(idx)) return;
      const score = similarity(item.title, gt.title);
      if (!best || score > best.score) best = { idx, score, gt };
    });
    if (!best) return;
    let ok = best.score > TITLE_THRESHOLD && taskDate(item) === taskDate(best.gt);
    if (ok && checkTime) {
      const a = taskMinutes(item);
      const b = taskMinutes(best.gt);
      ok = a != null && b != null && Math.abs(a - b) <= TIME_TOLERANCE_MINUTES;
    }
    if (ok) {
      tp += 1;
      matched.add(best.idx);
    }
  });
  const precision = extracted.length ? tp / extracted.length : 0;
  const recall = groundTruth.length ? tp / groundTruth.length : 0;
  const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0;
  return { precision, recall, f1 };
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += ch;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const [header, ...data] = rows.filter((r) => r.length > 1);
  return data.map((r) => Object.fromEntries(header.map((h, i) => [h.replace(/^\uFEFF/, ''), r[i] ?? ''])));
}

function parseList(value) {
  try {
    const parsed = JSON.parse(value || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function mean(values) {
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

function populationSd(values) {
  const m = mean(values);
  return Math.sqrt(mean(values.map((v) => (v - m) ** 2)));
}

if (process.argv[1] && process.argv[1].endsWith('recompute-extraction-metrics.js')) {
  const file = process.argv[2];
  if (!file) {
    console.error('Pemakaian: node scripts/recompute-extraction-metrics.js research_logs.csv');
    process.exit(1);
  }
  const rows = parseCsv(fs.readFileSync(file, 'utf8')).filter((r) => r.status === 'reviewed');
  const results = rows.map((r) => calculateExtractionMetrics(
    parseList(r.extracted_tasks), parseList(r.ground_truth_tasks), r.transcript_whisper,
  ));
  const f1 = results.map((r) => r.f1);
  const pct = (v) => (v * 100).toFixed(2) + '%';
  console.log('Voice note dievaluasi :', rows.length);
  console.log('Rata-rata Precision   :', pct(mean(results.map((r) => r.precision))));
  console.log('Rata-rata Recall      :', pct(mean(results.map((r) => r.recall))));
  console.log('Rata-rata F1-Score    :', pct(mean(f1)));
  console.log('Standar deviasi F1    :', pct(populationSd(f1)));
  console.log('F1 = 1 / F1 > 0 / F1 = 0:', f1.filter((v) => v === 1).length, '/', f1.filter((v) => v > 0).length, '/', f1.filter((v) => v === 0).length);
}
