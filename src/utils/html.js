export function escapeHtml(value = '') {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

export function formatDate(date, options = { day: '2-digit', month: 'short', year: 'numeric' }) {
  if (!date) return '—';
  return new Intl.DateTimeFormat('es-AR', options).format(new Date(`${date}`.includes('T') ? date : `${date}T12:00:00`));
}
