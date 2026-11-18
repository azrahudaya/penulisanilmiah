import schedule from 'node-schedule';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc.js';
import timezone from 'dayjs/plugin/timezone.js';
import { config } from './config.js';
import { getReminderOffsetsForChat, getTask } from './db.js';
import { logger } from './logger.js';

dayjs.extend(utc);
dayjs.extend(timezone);

// ── Teori & riset di balik pola eskalasi ini ──────────────────────────────────
//
// [1] Studi notifikasi terbesar (Mehrotra et al., ~10 juta notif / 922 user):
//     - Mayoritas user merespons notifikasi dalam hitungan menit di siang hari.
//     - Tapi jika diabaikan, notif berikutnya perlu context baru agar tidak habituasi.
//     Sumber: https://www.ncbi.nlm.nih.gov/pmc/articles/PMC11053777/
//
// [2] Sweet spot frekuensi (appointment reminder research, Vark.io 2025):
//     - 2–3 notifikasi = optimal. Setelah 4+ tanpa respons → otak masuk mode
//       habituation (mengabaikan otomatis seperti background noise).
//     Sumber: https://vark.io/appointment-reminder-text-best-timing-and-frequency-2025/
//
// [3] Pola "burst" (social urgency principle):
//     - 3 pesan cepat dalam ~20 detik meniru cara manusia ping darurat:
//       "hei" → "hei!" → "OI PENTING NIH"
//     - Otak membaca sinyal ini sebagai "ada orang yang butuh perhatianku"
//       (social presence reflex), jauh lebih efektif dari 1 notif tunggal.
//
// [4] WhatsApp violation (WASenderApi, Chatarmin 2025):
//     - Kirim 3–5x ke 1 ORANG yang sama = chat normal, TIDAK memicu ban.
//     - Ban terjadi karena blast ke BANYAK orang berbeda sekaligus (bulk).
//     Sumber: https://molt.waiflow.app/guides/configure-anti-spam-rules
//
// Pola yang dipilih berdasarkan data:
//   T+0        → Reminder utama (1)
//   T+7–12 det → Burst 1: punchy, tanpa ulangi deadline (2)
//   T+15–22 det→ Burst 2: punchy, variasi berbeda         (3)
//   T+5 menit  → Spaced 1: dengan konteks deadline (4)
//   T+20 menit → Spaced 2: final, dengan konteks deadline (5)
//
//   ✓ Total maks 5 kiriman per task.
//   ✓ Berhenti otomatis jika user ketik done/delete/snooze.
// ─────────────────────────────────────────────────────────────────────────────

// ── Konfigurasi fase eskalasi ─────────────────────────────────────────────────
const ESCALATION_PHASES = [
  { type: 'burst',  minMs: 7_000,        maxMs: 12_000 },
  { type: 'burst',  minMs: 7_000,        maxMs: 10_000 },
  { type: 'spaced', minMs: 5 * 60_000,   maxMs: 5 * 60_000 + 15_000 },
  { type: 'spaced', minMs: 15 * 60_000,  maxMs: 15 * 60_000 + 20_000 },
];

// ── Send-time jitter untuk reminder awal ──────────────────────────────────────
// Tambah ±30 detik ke waktu jadwal agar pola timestamp tidak identik setiap hari.
const JITTER_MS = 30_000;

// ── Template pesan ────────────────────────────────────────────────────────────
// Dipilih acak setiap kali kirim → menghindari fingerprint pesan identik.

const INITIAL_TEMPLATES = [
  (label, title, deadline) => `[${label}] "${title}" — ${deadline}`,
  (label, title, deadline) => `🔔 Pengingat ${label}:\n${title}\n⏰ ${deadline}`,
  (label, title, deadline) => `Waktunya!\n"${title}" — ${deadline}`,
  (label, title, deadline) => `Reminder:\n${title}\n📅 ${deadline}`,
  (label, title, deadline) => `Hei, jangan lupa: ${title}\n(${deadline}) ✅`,
];

// Burst: pendek, langsung ke titik, tanpa ulangi deadline (sudah ada di pesan 1)
const BURST_TEMPLATES = [
  (title) => `Hei! 👋 Masih ingat: "${title}"?`,
  (title) => `Oi, "${title}" nih 📌`,
  (title) => `Eh, jangan kelewatan — "${title}" ya!`,
  (title) => `Psst! "${title}" masih nunggu 👀`,
  (title) => `Halo? "${title}" — udah selesai belum? ⏰`,
  (title) => `"${title}" — kamu lupa kah? 😅`,
  (title) => `Masih di sini: "${title}" 📍`,
];

// Spaced: punya konteks lebih lengkap karena user mungkin sudah lupa detail
const SPACED_TEMPLATES = [
  (title, deadline, n) => `Pengingat ke-${n}: "${title}" belum selesai\n(${deadline})`,
  (title, deadline, n) => `Hei! "${title}" masih pending ⏳\nDeadline: ${deadline}`,
  (title, deadline, n) => `Follow-up ${n}x: "${title}"\n⏰ Sudah lewat: ${deadline}`,
  (title, deadline, n) => `Masih ada yang belum:\n"${title}" (${deadline}) 📌`,
  (title, deadline, n) => `Terakhir ya!\n"${title}" — ${deadline} 🔔`,
  (title, deadline, n) => `[Pengingat ${n}] ${title}\nDeadline: ${deadline}`,
];

const SNOOZE_TEMPLATES = [
  (title, deadline) => `[Snooze] "${title}" — ${deadline}`,
  (title, deadline) => `Bangun! 🔔 "${title}"\n${deadline}`,
  (title, deadline) => `Snooze selesai: "${title}" (${deadline})`,
  (title, deadline) => `Hei, sudah waktunya lagi:\n"${title}" — ${deadline}`,
];

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randInRange(minMs, maxMs) {
  return minMs + Math.floor(Math.random() * (maxMs - minMs));
}

function jitter() {
  return Math.floor(Math.random() * 2 * JITTER_MS) - JITTER_MS;
}

// ─────────────────────────────────────────────────────────────────────────────

const jobs = new Map();
export const REMINDER_OFFSET_OPTIONS = [
  { key: 'd7', label: 'H-7',         ms: 7 * 24 * 60 * 60 * 1000 },
  { key: 'd3', label: 'H-3',         ms: 3 * 24 * 60 * 60 * 1000 },
  { key: 'd1', label: 'H-1',         ms: 24 * 60 * 60 * 1000 },
  { key: 'h1', label: 'H-1 jam',     ms: 60 * 60 * 1000 },
  { key: 'm30', label: 'H-30 menit', ms: 30 * 60 * 1000 },
  { key: 'm10', label: 'H-10 menit', ms: 10 * 60 * 1000 },
  { key: 'due', label: 'Saat deadline', ms: 0 },
];
export const DEFAULT_REMINDER_OFFSET_KEYS = ['m10', 'due'];

function formatDeadline(ms) {
  return dayjs(ms).tz(config.timezone).format('DD MMM YYYY HH:mm');
}

function getActiveOffsets(chatId) {
  const selectedKeys = getReminderOffsetsForChat(chatId);
  const activeKeys = selectedKeys?.length ? selectedKeys : DEFAULT_REMINDER_OFFSET_KEYS;
  const activeOffsets = REMINDER_OFFSET_OPTIONS.filter((offset) => activeKeys.includes(offset.key));
  return { activeKeys, activeOffsets };
}

export function getReminderSchedulePreview(task, now = Date.now()) {
  const { activeOffsets } = getActiveOffsets(task.chat_id);
  const items = activeOffsets
    .map((offset) => ({
      key: offset.key,
      label: offset.label,
      remindAt: task.deadline_ms - offset.ms,
    }))
    .filter((item) => item.remindAt > now)
    .sort((a, b) => a.remindAt - b.remindAt);

  if (!items.length && task.deadline_ms > now) {
    items.push({ key: 'due', label: 'Saat deadline', remindAt: task.deadline_ms });
  }
  return items;
}

export function cancelReminders(taskId) {
  const existing = jobs.get(taskId) || [];
  existing.forEach((j) => j.cancel());
  jobs.delete(taskId);
}

function addJob(taskId, job) {
  if (!job) return;
  const list = jobs.get(taskId) || [];
  list.push(job);
  jobs.set(taskId, list);
}

async function sendReminderWithRetry(client, chatId, text, taskId) {
  const delays = [0, 10_000, 30_000];
  for (let i = 0; i < delays.length; i++) {
    if (delays[i]) await new Promise((r) => setTimeout(r, delays[i]));
    try {
      await client.sendMessage(chatId, text);
      return;
    } catch (err) {
      const isLast = i === delays.length - 1;
      if (isLast) {
        logger.error('Gagal kirim reminder setelah retry.', { taskId, message: err.message });
      } else {
        logger.warn('Reminder gagal, retry...', { taskId, attempt: i + 1, message: err.message });
      }
    }
  }
}

function scheduleEscalation(task, client, phaseIndex, sendCount) {
  if (phaseIndex >= ESCALATION_PHASES.length) return;
  const phase = ESCALATION_PHASES[phaseIndex];
  const delayMs = randInRange(phase.minMs, phase.maxMs);

  const job = schedule.scheduleJob(new Date(Date.now() + delayMs), async () => {
    const currentTask = getTask(task.id);
    if (!isTaskStillActive(currentTask)) {
      logger.info('Eskalasi dilewati, task tidak aktif.', { taskId: task.id, phaseIndex });
      return;
    }

    const deadline = formatDeadline(currentTask.deadline_ms);
    let msg;
    if (phase.type === 'burst') {
      msg = pickRandom(BURST_TEMPLATES)(currentTask.title);
    } else {
      msg = pickRandom(SPACED_TEMPLATES)(currentTask.title, deadline, sendCount);
    }

    await sendReminderWithRetry(client, currentTask.chat_id, msg, currentTask.id);
    logger.info('Eskalasi reminder terkirim.', {
      taskId: currentTask.id, phaseIndex, type: phase.type, sendCount,
    });

    scheduleEscalation(currentTask, client, phaseIndex + 1, sendCount + 1);
  });

  addJob(task.id, job);
}

export function scheduleReminders(task, client) {
  cancelReminders(task.id);
  const now = Date.now();
  let jobCount = 0;
  const { activeKeys, activeOffsets } = getActiveOffsets(task.chat_id);

  for (const offset of activeOffsets) {
    const remindAt = task.deadline_ms - offset.ms + jitter();
    if (remindAt <= now) continue;
    const isDue = offset.key === 'due';

    const job = schedule.scheduleJob(new Date(remindAt), async () => {
      const currentTask = getTask(task.id);
      if (!isTaskStillActive(currentTask)) {
        logger.info('Reminder dilewati, task tidak aktif.', { taskId: task.id });
        return;
      }
      const label = isDue ? 'Deadline' : offset.label;
      const msg = pickRandom(INITIAL_TEMPLATES)(label, currentTask.title, formatDeadline(currentTask.deadline_ms));
      await sendReminderWithRetry(client, currentTask.chat_id, msg, currentTask.id);
      if (isDue) scheduleEscalation(currentTask, client, 0, 2);
    });

    addJob(task.id, job);
    jobCount++;
  }

  // Fallback: semua offset sudah lewat tapi deadline masih future
  if (!jobCount && task.deadline_ms > now) {
    const fireAt = task.deadline_ms + jitter();
    const job = schedule.scheduleJob(new Date(fireAt), async () => {
      const currentTask = getTask(task.id);
      if (!isTaskStillActive(currentTask)) return;
      const msg = pickRandom(INITIAL_TEMPLATES)('Deadline', currentTask.title, formatDeadline(currentTask.deadline_ms));
      await sendReminderWithRetry(client, currentTask.chat_id, msg, currentTask.id);
      scheduleEscalation(currentTask, client, 0, 2);
    });
    addJob(task.id, job);
    jobCount++;
  }

  logger.info('Reminder dijadwalkan.', { taskId: task.id, jobCount, offsets: activeKeys });
}

export function rescheduleTaskReminders(task, client) {
  scheduleReminders(task, client);
}

export function scheduleSnooze(task, delayMs, client) {
  const fireAt = Date.now() + delayMs + jitter();
  const job = schedule.scheduleJob(new Date(fireAt), async () => {
    const currentTask = getTask(task.id);
    if (!isTaskStillActive(currentTask)) return;
    const deadline = formatDeadline(currentTask.deadline_ms);
    const msg = pickRandom(SNOOZE_TEMPLATES)(currentTask.title, deadline);
    await sendReminderWithRetry(client, currentTask.chat_id, msg, currentTask.id);
    scheduleEscalation(currentTask, client, 0, 2);
  });
  addJob(task.id, job);
}

function isTaskStillActive(task) {
  return Boolean(task && task.status === 'pending');
}
