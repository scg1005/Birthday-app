const DEFAULT_MESSAGES = [
  (n) => `Happy birthday, ${n}! 🎂 Hope your day is just as lovely as you are.`,
  (n) => `Hey ${n}! 🎉 Wishing you the best birthday — go celebrate properly today.`,
  (n) => `${n}!! 🎂 Big birthday energy coming your way. Have an amazing day.`,
  (n) => `Happy birthday ${n} ✨ Hope this year brings everything you've been hoping for.`,
  (n) => `🎉 Birthday wishes, ${n}! Hope you're surrounded by good people and good cake.`,
  (n) => `Hey ${n} — happy birthday! 🎂 Thinking of you today.`,
  (n) => `${n}!! 🥳 Have the best birthday. You deserve every bit of it.`,
];

export function daysUntil(month, day) {
  const today = new Date();
  let next = new Date(today.getFullYear(), month - 1, day);
  if (next <= today) next = new Date(today.getFullYear() + 1, month - 1, day);
  return Math.round((next - today) / 86400000);
}

export function isToday(month, day) {
  const t = new Date();
  return t.getMonth() + 1 === month && t.getDate() === day;
}

export function formatDate(month, day) {
  return new Date(2000, month - 1, day).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
  });
}

export function initials(name) {
  return (name || '?')
    .split(' ')
    .filter(Boolean)
    .map(w => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

// Rotates through pool deterministically based on the day-of-year, so the message
// for a given person varies year-over-year but stays stable within a save.
export function defaultMessage(name) {
  const seed = (name || '').split('').reduce((s, c) => s + c.charCodeAt(0), 0) + new Date().getDate();
  const fn = DEFAULT_MESSAGES[seed % DEFAULT_MESSAGES.length];
  return fn(name || 'them');
}

const AVI_COLORS = [
  '#fce4ec', '#e3f2fd', '#e8f5e9', '#fff8e1',
  '#f3e5f5', '#e0f2f1', '#fbe9e7', '#e8eaf6',
];
export function avatarColor(name) {
  let h = 0;
  for (const c of (name || '')) h = (h * 31 + c.charCodeAt(0)) % AVI_COLORS.length;
  return AVI_COLORS[h];
}

export function whatsappUrl(contact) {
  const phone = (contact.phone || '').replace(/\D/g, '');
  const msg = contact.message || defaultMessage(contact.name);
  return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
}
