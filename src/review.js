// SM-2 uses the local calendar, including on 23/25-hour DST days.
export function startOfDay(now, days = 0) {
  const day = new Date(now);
  day.setDate(day.getDate() + days);
  return day.setHours(0, 0, 0, 0);
}

export function learned(record) {
  return record?.status === 'mastered' || record?.status === 'known';
}

export function due(record, now) {
  return learned(record) ? (record.reviewTempStage != null || !record.nextReviewAt || record.nextReviewAt <= now)
    : record?.status === 'unknown' && record.nextReviewAt != null && record.nextReviewAt <= now;
}

export function schedule(previous, quality, now) {
  // 2 = forgot, 3 = hard, 4 = good, 5 = easy.
  const ease = previous.easeFactor ?? 2.5;
  const penalty = 5 - quality;
  const easeFactor = Math.max(1.3, Math.round((ease + 0.1 - penalty * (0.08 + penalty * 0.02)) * 100) / 100);
  const correctStreak = quality < 3 ? 0 : (previous.correctStreak ?? 0) + 1;
  const intervalDays = correctStreak < 2 ? 1 : correctStreak === 2 ? 6 :
    Math.min(3650, Math.ceil((previous.intervalDays || 6) * ease));
  return { easeFactor, correctStreak, intervalDays, nextReviewAt: startOfDay(now, intervalDays) };
}

export function recordAnswer(previous = {}, updates, now) {
  const { quality, ...changes } = updates;
  const record = { ...previous, ...changes, lastReviewed: now };
  // A successful early practice or an immediate retry cannot count as a second scheduled recall.
  if (quality != null && (quality < 3 || !previous.nextReviewAt || previous.nextReviewAt <= now)) {
    Object.assign(record, schedule(previous, quality, now));
  }
  return record;
}

export function migrate(records, now, cards = []) {
  const migrated = Object.fromEntries(Object.entries(records).map(([id, raw]) => {
    const record = typeof raw === 'string' ? { status: raw } : { ...raw };
    if (learned(record) || record.nextReviewAt != null) {
      record.nextReviewAt ??= startOfDay(now);
      record.intervalDays ??= 0;
      record.easeFactor ??= 2.5;
      record.correctStreak ??= 0;
    }
    return [id, record];
  }));
  // Only migrate retired IDs with one unambiguous target. An active ID from the other
  // major, even for the same drug, never becomes this major's study record.
  const ids = new Set(cards.map(c => c.id));
  for (const [id, record] of Object.entries(migrated)) {
    if (ids.has(id)) continue;
    const candidates = cards.filter(c => id.endsWith('-' + c.en) || id.endsWith('-' + c.en.replaceAll(' ', '-')));
    if (candidates.length === 1) migrated[candidates[0].id] ??= { ...record };
  }
  return migrated;
}

export function selectCards(cards, progress, disabled, mode, now, includeFuture = false) {
  return cards.filter(({ id }) => {
    if (disabled.includes(id)) return false;
    if (mode === 'learning') return !learned(progress[id]);
    return due(progress[id], now) || (includeFuture && learned(progress[id]));
  });
}

export function difficulty(record) {
  return record.easeFactor < 2.5 ? '较难' : record.easeFactor > 2.5 ? '轻松' : '适中';
}
