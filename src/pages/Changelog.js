import { CHANGELOG_CATEGORIES, changelog } from '../data/changelog.js';
import { escapeHtml } from '../utils/html.js';

const safe = (value) => escapeHtml(value ?? '');
const normalizeKey = (value = '') => String(value).trim().toLowerCase();

const CATEGORY_ENTRIES = Object.entries(CHANGELOG_CATEGORIES).map(([id, meta]) => ({
  id: normalizeKey(id),
  label: meta.label,
  icon: meta.icon,
  badgeClass: meta.badgeClass,
}));
const CATEGORY_MAP = new Map(CATEGORY_ENTRIES.map((cat) => [cat.id, cat]));
const FILTER_CATEGORIES = [{ id: 'all', label: 'Todas' }, ...CATEGORY_ENTRIES];

function formatEntryDate(dateStr) {
  if (!dateStr) return 'SIN FECHA';
  const raw = String(dateStr);
  const parsed = new Date(raw.includes('T') ? raw : `${raw}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return raw.toUpperCase();
  return new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: 'short', year: 'numeric' })
    .format(parsed)
    .replaceAll('.', '')
    .toUpperCase();
}

function getEntrySections(entry) {
  if (!entry?.changes || typeof entry.changes !== 'object') return [];
  return Object.entries(entry.changes)
    .filter(([, items]) => Array.isArray(items) && items.length > 0)
    .map(([key, items]) => {
      const meta = CATEGORY_MAP.get(normalizeKey(key)) || {
        id: normalizeKey(key),
        label: key,
        icon: 'label',
        badgeClass: 'status-info',
      };
      return { ...meta, items };
    });
}

function filterEntries(entries, { category = 'all', query = '' } = {}) {
  const activeCategory = normalizeKey(category) || 'all';
  const q = normalizeKey(query);
  return entries.filter((entry) => {
    const sections = getEntrySections(entry);
    if (activeCategory !== 'all' && !sections.some((s) => s.id === activeCategory)) return false;
    if (!q) return true;
    const haystack = [
      entry.title,
      entry.summary,
      entry.author,
      entry.date,
      ...sections.flatMap((s) => [s.label, ...s.items]),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

function categoryButtonClass(isSelected) {
  return `changelog-category-btn rounded-full border px-3.5 py-1.5 text-[12px] font-medium transition-colors ${
    isSelected
      ? 'border-[var(--vune-ink)] bg-[var(--vune-ink)] text-[var(--vune-cream)]'
      : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
  }`;
}

function renderEntryCard(entry, index) {
  const entryId = safe(entry.id || `entry-${index}`);
  const sections = getEntrySections(entry);

  return `<article id="${entryId}" class="panel" aria-labelledby="changelog-title-${entryId}">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-2">
        <time class="tabular-nums text-[12px] font-medium tracking-[0.08em] text-[var(--text-secondary)]"${entry.date ? ` datetime="${safe(entry.date)}"` : ''}>${safe(formatEntryDate(entry.date))}</time>
        ${entry.author ? `<span class="text-[12px] text-[var(--text-muted)]" aria-hidden="true">·</span><span class="text-[12px] text-[var(--text-secondary)]">${safe(entry.author)}</span>` : ''}
      </div>
      ${sections.length ? `<div class="flex flex-wrap items-center gap-1.5">
        ${sections
          .map(
            (s) => `<span class="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${safe(s.badgeClass)}">
              <span class="material-symbols-outlined text-[14px]" aria-hidden="true">${safe(s.icon)}</span>
              <span>${safe(s.label)}</span>
            </span>`
          )
          .join('')}
      </div>` : ''}
    </div>

    <h2 id="changelog-title-${entryId}" class="mt-3 text-[22px] font-semibold leading-snug tracking-tight text-[var(--text-primary)] sm:text-[24px]">${safe(entry.title)}</h2>
    ${entry.summary ? `<p class="mt-2 text-[14px] leading-relaxed text-[var(--text-secondary)]">${safe(entry.summary)}</p>` : ''}

    ${sections.length ? `<div class="mt-5 space-y-4 border-t border-[var(--border-default)] pt-4">
      ${sections
        .map(
          (s) => `<div class="space-y-2">
            <h3 class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold tracking-tight ${safe(s.badgeClass)}">
              <span class="material-symbols-outlined text-[15px]" aria-hidden="true">${safe(s.icon)}</span>
              <span>${safe(s.label)}</span>
            </h3>
            <ul class="space-y-1.5 pl-0.5">
              ${s.items
                .map(
                  (item) => `<li class="flex items-start gap-2.5 text-[14px] leading-relaxed text-[var(--text-primary)]">
                    <span class="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--vune-brown)] opacity-55" aria-hidden="true"></span>
                    <span class="min-w-0 break-words">${safe(item)}</span>
                  </li>`
                )
                .join('')}
            </ul>
          </div>`
        )
        .join('')}
    </div>` : ''}
  </article>`;
}

function renderResultsCount(count, total, { category = 'all', query = '' } = {}) {
  const hasFilter = Boolean(normalizeKey(query) || (normalizeKey(category) && normalizeKey(category) !== 'all'));
  if (hasFilter) return `${count} ${count === 1 ? 'resultado' : 'resultados'} de ${total}`;
  return `${total} ${total === 1 ? 'publicación' : 'publicaciones'}`;
}

export function renderChangelogFeed(filters = {}) {
  const entries = Array.isArray(changelog) ? changelog : [];
  const filtered = filterEntries(entries, filters);

  if (!filtered.length) {
    return `<div class="panel text-center">
      <span class="material-symbols-outlined text-[32px] text-[var(--text-muted)]" aria-hidden="true">search_off</span>
      <p class="mt-2 text-[15px] font-medium text-[var(--text-primary)]">No encontramos publicaciones para ese filtro</p>
      <p class="mt-1 text-[13px] text-[var(--text-secondary)]">Probá con otra palabra clave o volvé a mostrar todas las categorías.</p>
      <button type="button" id="changelog-reset-filters" class="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[var(--action-primary-bg)] px-4 py-2 text-[12px] font-medium text-[var(--action-primary-fg)]">
        Limpiar filtros
      </button>
    </div>`;
  }

  return filtered.map((entry, idx) => renderEntryCard(entry, idx)).join('');
}

export function renderChangelog({ filters = {} } = {}) {
  const activeCategory = normalizeKey(filters.category || 'all') || 'all';
  const query = String(filters.query || '');
  const entries = Array.isArray(changelog) ? changelog : [];
  const filtered = filterEntries(entries, { category: activeCategory, query });

  return `<main class="min-h-screen bg-[var(--bg-app)] px-4 py-8 sm:px-6 sm:py-12">
    <div class="mx-auto w-full max-w-[820px] space-y-6">
      <header class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-3">
            <img class="h-7 w-20 object-contain object-left" src="/assets/vune-logo.svg" alt="Estudio Vuné" />
            <span class="rounded-full border border-[var(--border-default)] bg-[var(--vune-warm-white)] px-3 py-1 text-[11px] font-medium text-[var(--text-secondary)]">Registro de cambios</span>
          </div>
          <span id="changelog-count" class="tabular-nums text-[12px] text-[var(--text-secondary)]" aria-live="polite">${safe(renderResultsCount(filtered.length, entries.length, { category: activeCategory, query }))}</span>
        </div>
        <div>
          <h1 class="page-title text-[34px] leading-tight text-[var(--text-primary)] sm:text-[42px]">Changelog</h1>
          <p class="mt-1.5 max-w-[60ch] text-[14px] leading-relaxed text-[var(--text-secondary)]">Seguí la evolución del ERP de Estudio Vuné: nuevas funcionalidades, mejoras de flujo y correcciones.</p>
        </div>
      </header>

      <section class="panel" aria-label="Filtros del registro de cambios">
        <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div class="relative min-w-0 flex-1">
            <label for="changelog-search" class="sr-only">Buscar en el changelog</label>
            <span class="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-[var(--text-secondary)]" aria-hidden="true">search</span>
            <input
              id="changelog-search"
              type="text"
              role="searchbox"
              class="form-control w-full pl-9! pr-10!"
              placeholder="Buscar por título, cambio o fecha…"
              value="${safe(query)}"
              autocomplete="off"
            />
            <button
              type="button"
              id="changelog-clear-search"
              class="${query ? '' : 'hidden '}absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
              aria-label="Limpiar búsqueda"
            >
              <span class="material-symbols-outlined text-[16px]" aria-hidden="true">close</span>
            </button>
          </div>

          <div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="Categorías">
            ${FILTER_CATEGORIES.map((cat) => {
              const isPressed = activeCategory === cat.id;
              return `<button type="button" class="${categoryButtonClass(isPressed)}" data-category="${safe(cat.id)}" aria-pressed="${isPressed ? 'true' : 'false'}">${safe(cat.label)}</button>`;
            }).join('')}
          </div>
        </div>
      </section>

      <section id="changelog-feed" class="space-y-4" aria-label="Publicaciones del changelog">
        ${renderChangelogFeed({ category: activeCategory, query })}
      </section>
    </div>
  </main>`;
}

export function bindChangelog({ root = document } = {}) {
  const scope = root || document;
  const searchInput = scope.querySelector('#changelog-search');
  const clearBtn = scope.querySelector('#changelog-clear-search');
  const feedEl = scope.querySelector('#changelog-feed');
  const countEl = scope.querySelector('#changelog-count');
  const categoryButtons = [...scope.querySelectorAll('.changelog-category-btn')];

  const entries = Array.isArray(changelog) ? changelog : [];
  const state = {
    category: categoryButtons.find((btn) => btn.getAttribute('aria-pressed') === 'true')?.dataset.category || 'all',
    query: searchInput?.value || '',
  };

  function syncCategoryButtons() {
    categoryButtons.forEach((btn) => {
      const isSelected = btn.dataset.category === state.category;
      btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
      btn.className = categoryButtonClass(isSelected);
    });
  }

  function updateFeed() {
    if (clearBtn) clearBtn.classList.toggle('hidden', !state.query);
    if (feedEl) feedEl.innerHTML = renderChangelogFeed(state);
    if (countEl) {
      const filtered = filterEntries(entries, state);
      countEl.textContent = renderResultsCount(filtered.length, entries.length, state);
    }
  }

  searchInput?.addEventListener('input', (event) => {
    state.query = event.target.value;
    updateFeed();
  });

  clearBtn?.addEventListener('click', () => {
    state.query = '';
    if (searchInput) {
      searchInput.value = '';
      searchInput.focus();
    }
    updateFeed();
  });

  categoryButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.category = btn.dataset.category || 'all';
      syncCategoryButtons();
      updateFeed();
    });
  });

  feedEl?.addEventListener('click', (event) => {
    if (!event.target.closest('#changelog-reset-filters')) return;
    state.category = 'all';
    state.query = '';
    if (searchInput) {
      searchInput.value = '';
      searchInput.focus();
    }
    syncCategoryButtons();
    updateFeed();
  });
}

export function mountChangelogPage(root, initialFilters = { category: 'all', query: '' }) {
  if (!root) return;
  root.innerHTML = renderChangelog({ filters: initialFilters });
  bindChangelog({ root });
}
