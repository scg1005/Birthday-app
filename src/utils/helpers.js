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

export function defaultMessage(name) {
  return `Hey ${name}! 🎂 Wishing you a wonderful birthday — hope your day is as amazing as you are! 🎉`;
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
