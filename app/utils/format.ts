export function formatKopecks(kopecks: number): string {
  const sign = kopecks < 0 ? '-' : '';
  const abs = Math.abs(kopecks);
  const rub = Math.floor(abs / 100);
  const kop = abs % 100;

  return `${sign}${rub},${kop.toString().padStart(2, '0')} ₽`;
}

export function formatDuration(ms: number): string {
  if (ms <= 0) {
    return '0 мин';
  }

  const totalMin = Math.floor(ms / 60000);
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;

  if (hours > 0) {
    return `${hours} ч ${mins} мин`;
  }

  return `${mins} мин`;
}
