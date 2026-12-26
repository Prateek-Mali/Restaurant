export function getElapsedMinutes(createdAt, now = Date.now()) {
  return Math.floor((now - new Date(createdAt).getTime()) / 60000);
}

export function formatElapsedLabel(elapsedMin) {
  if (elapsedMin < 60) return elapsedMin < 1 ? 'Just now' : `${elapsedMin} min`;
  return `${Math.floor(elapsedMin / 60)} h ${elapsedMin % 60} min`;
}

// A kitchen card is yellow from WARN_MIN minutes and red from LATE_MIN.
export const WARN_MIN = 10;
export const LATE_MIN = 20;

export function getElapsedColor(elapsedMin) {
  if (elapsedMin > 10) return '#FF5A5A';
  if (elapsedMin >= 5) return '#FFC94A';
  return '#A89C8E';
}
