// "Shared ..." times for Explore cards, always relative like "3 weeks ago" or
// "2 years ago". The full date and time go in a tooltip.

const plural = (n, unit) => `${n} ${unit}${n === 1 ? '' : 's'} ago`;

export function timeAgo(value, now = new Date()) {
  const date = new Date(value);
  const minutes = Math.floor((now - date) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return plural(hours, 'hour');
  const days = Math.floor(hours / 24);
  if (days === 1) return 'yesterday';
  if (days < 7) return plural(days, 'day');
  if (days < 30) return plural(Math.floor(days / 7), 'week');
  // Average month length; close enough for "about when".
  if (days < 365) return plural(Math.max(1, Math.floor(days / 30.44)), 'month');
  return plural(Math.floor(days / 365), 'year');
}

export function fullDateTime(value) {
  return new Date(value).toLocaleString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}
