import { PALETTE_30, normalizeHex } from '../utils/colors.js';
import { escapeHtml } from '../utils/html.js';

export function renderColorPicker({
  name = 'color_hex',
  value = '',
  idPrefix = 'color-picker',
  label = 'Color identificador',
} = {}) {
  const initialHex = normalizeHex(value) ?? '';
  const safePrefix = escapeHtml(idPrefix);
  const safeName = escapeHtml(name);
  const swatches = PALETTE_30.map((item) => {
    const selected = initialHex === item.hex;
    const text = `${item.code} · ${item.name} (${item.hex})`;
    return `<button type="button" class="color-picker-swatch" data-color-swatch data-hex="${escapeHtml(item.hex)}" aria-pressed="${selected}" aria-label="${escapeHtml(`${item.name} ${item.hex}`)}" title="${escapeHtml(text)}" style="background-color:${escapeHtml(item.hex)}"></button>`;
  }).join('');

  return `<div class="color-picker space-y-2.5" data-color-picker data-color-name="${safeName}">
    <div class="flex items-center justify-between gap-2">
      <label for="${safePrefix}-hex" class="block text-[12px] font-medium">${escapeHtml(label)}</label>
      <span class="tabular-nums text-[11px] muted" data-color-badge>${initialHex ? escapeHtml(initialHex) : 'Sin color'}</span>
    </div>
    <input type="hidden" name="${safeName}" value="${escapeHtml(initialHex)}" data-color-value />
    <div class="color-picker-grid" role="group" aria-label="Paleta de 30 colores Vuné" data-color-grid>${swatches}</div>
    <div class="flex flex-wrap items-center gap-2 pt-0.5">
      <span class="color-picker-preview h-9 w-9 shrink-0 rounded-[var(--radius-control)] border border-[var(--border-default)]" data-color-preview style="background-color:${escapeHtml(initialHex || '#F6F3EC')}" aria-hidden="true"></span>
      <label class="sr-only" for="${safePrefix}-native">Selector visual de color</label>
      <input id="${safePrefix}-native" type="color" value="${escapeHtml(initialHex || '#32C8E1')}" class="h-9 w-11 shrink-0 cursor-pointer rounded-[var(--radius-control)] border border-[var(--border-default)] bg-white p-0.5" data-color-native />
      <input id="${safePrefix}-hex" type="text" value="${escapeHtml(initialHex)}" maxlength="7" placeholder="#RRGGBB" spellcheck="false" autocomplete="off" class="form-control tabular-nums min-w-[112px] flex-1 uppercase" data-color-hex aria-describedby="${safePrefix}-hint" />
      <button type="button" class="shrink-0 rounded-full border border-[var(--border-default)] px-3 py-1.5 text-[11px] hover:bg-[var(--surface-hover)]" data-color-clear>Limpiar</button>
    </div>
    <p id="${safePrefix}-hint" class="min-h-4 text-[11px] muted" data-color-hint role="status" aria-live="polite"></p>
  </div>`;
}

export function bindColorPicker(container, { onChange = () => {} } = {}) {
  const root = container?.matches?.('[data-color-picker]')
    ? container
    : container?.querySelector?.('[data-color-picker]');

  if (!root) {
    return {
      getValue: () => null,
      setValue: () => {},
    };
  }

  const valueInput = root.querySelector('[data-color-value]');
  const hexInput = root.querySelector('[data-color-hex]');
  const nativeInput = root.querySelector('[data-color-native]');
  const preview = root.querySelector('[data-color-preview]');
  const badge = root.querySelector('[data-color-badge]');
  const hint = root.querySelector('[data-color-hint]');
  const clearBtn = root.querySelector('[data-color-clear]');
  const swatches = [...root.querySelectorAll('[data-color-swatch]')];

  let currentHex = normalizeHex(valueInput?.value ?? '') ?? '';

  const applyVisualState = (nextHex, { syncText = true } = {}) => {
    currentHex = nextHex ? normalizeHex(nextHex) ?? '' : '';
    if (valueInput) valueInput.value = currentHex;
    if (syncText && hexInput) {
      hexInput.value = currentHex;
      hexInput.removeAttribute('aria-invalid');
    }
    if (nativeInput) nativeInput.value = currentHex || '#32C8E1';
    if (preview) preview.style.backgroundColor = currentHex || '#F6F3EC';
    if (badge) badge.textContent = currentHex || 'Sin color';
    if (hint) {
      hint.textContent = '';
      hint.className = 'min-h-4 text-[11px] muted';
    }
    swatches.forEach((btn) => {
      const selected = Boolean(currentHex) && btn.dataset.hex === currentHex;
      btn.setAttribute('aria-pressed', String(selected));
    });
  };

  const commit = (nextHex, { notify = true, syncText = true } = {}) => {
    const normalized = nextHex ? normalizeHex(nextHex) ?? '' : '';
    const changed = normalized !== currentHex;
    applyVisualState(normalized, { syncText });
    if (notify && changed) onChange(normalized || null);
  };

  swatches.forEach((btn, idx) => {
    btn.addEventListener('click', () => {
      const hex = btn.dataset.hex || '';
      commit(hex);
    });
    btn.addEventListener('keydown', (event) => {
      const cols = window.innerWidth >= 520 ? 10 : 6;
      let targetIdx = null;
      if (event.key === 'ArrowRight') targetIdx = (idx + 1) % swatches.length;
      else if (event.key === 'ArrowLeft') targetIdx = (idx - 1 + swatches.length) % swatches.length;
      else if (event.key === 'ArrowDown') targetIdx = Math.min(swatches.length - 1, idx + cols);
      else if (event.key === 'ArrowUp') targetIdx = Math.max(0, idx - cols);
      if (targetIdx !== null) {
        event.preventDefault();
        swatches[targetIdx]?.focus();
      }
    });
  });

  nativeInput?.addEventListener('input', () => {
    commit(nativeInput.value);
  });

  hexInput?.addEventListener('input', () => {
    const raw = hexInput.value.trim();
    if (!raw) {
      commit('', { syncText: false });
      return;
    }
    const prefixed = raw.startsWith('#') ? raw : `#${raw}`;
    const normalized = normalizeHex(prefixed);
    if (normalized) {
      commit(normalized, { syncText: false });
    }
  });

  hexInput?.addEventListener('blur', () => {
    const raw = hexInput.value.trim();
    if (!raw) {
      commit('');
      return;
    }
    const normalized = normalizeHex(raw);
    if (normalized) {
      commit(normalized);
    } else {
      hexInput.setAttribute('aria-invalid', 'true');
      if (hint) {
        hint.textContent = 'Ingresá un código hexadecimal válido (ej. #32C8E1).';
        hint.className = 'min-h-4 text-[11px] text-[var(--status-danger-fg)]';
      }
    }
  });

  clearBtn?.addEventListener('click', () => {
    commit('');
  });

  return {
    getValue: () => currentHex || null,
    setValue: (hex) => {
      applyVisualState(hex ?? '');
    },
  };
}
