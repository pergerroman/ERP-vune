import { escapeHtml } from '../utils/html.js';
import { localizeError } from '../utils/errors.js';

export function renderLogin({ error = '', loading = false, recovery = false, disabled = false } = {}) {
  if (recovery) return `<main class="grid min-h-screen place-items-center px-5 py-12"><section class="panel w-full max-w-[440px] p-8 sm:p-10"><img class="mb-9 h-10 w-28 object-contain object-left" src="/assets/vune-logo.svg" alt="Vuné"/><p class="mb-2 text-[12px] muted">ERP interno · Estudio Vuné</p><h1 class="page-title mb-3 text-[32px]">Activá tu cuenta y creá tu contraseña</h1><p class="mb-7 text-[12px] muted">Elegí una contraseña nueva para ingresar al ERP.</p><form id="recovery-form" class="space-y-4"><label class="block text-[13px]">Nueva contraseña<input class="form-control mt-1.5 block w-full" type="password" name="password" autocomplete="new-password" minlength="8" required/></label><label class="block text-[13px]">Confirmar contraseña<input class="form-control mt-1.5 block w-full" type="password" name="confirmPassword" autocomplete="new-password" minlength="8" required/></label><p id="login-message" role="alert" class="min-h-5 text-[12px]"></p><button class="w-full rounded-full bg-[var(--action-primary-bg)] px-5 py-3 text-[13px] text-[var(--action-primary-fg)]" type="submit">Guardar contraseña</button></form></section></main>`;
  return `<main class="grid min-h-screen place-items-center px-5 py-12">
    <section class="panel w-full max-w-[440px] p-8 sm:p-10" style="border:1px solid rgba(91,51,33,0.12)" aria-labelledby="login-title">
      <img class="mb-9 h-10 w-28 object-contain object-left" src="/assets/vune-logo.svg" alt="Vuné" />
      <p class="mb-2 text-[12px] muted">ERP interno · Estudio Vuné</p>
      <h1 id="login-title" class="page-title mb-7 text-[36px] leading-tight">Iniciar sesión</h1>
      <form id="login-form" class="space-y-4">
        <label class="block text-[13px]">Correo electrónico<input class="form-control mt-1.5 block w-full" type="email" name="email" autocomplete="username" placeholder="tu@estudiovune.com" required ${disabled ? 'disabled' : ''} /></label>
        <label class="block text-[13px]">Contraseña<input class="form-control mt-1.5 block w-full" type="password" name="password" autocomplete="current-password" required ${disabled ? 'disabled' : ''} /></label>
        <p id="login-message" class="min-h-5 text-[12px] ${error ? 'status-danger rounded-lg px-3 py-2' : 'muted'}" role="status" aria-live="polite">${error ? escapeHtml(error) : ''}</p>
        <button class="w-full rounded-full bg-[var(--action-primary-bg)] px-5 py-3 text-[13px] font-medium text-[var(--action-primary-fg)] disabled:opacity-60" type="submit" ${loading || disabled ? 'disabled' : ''}>${loading ? 'Ingresando…' : 'Ingresar'}</button>
      </form>
      <div class="mt-5 flex items-center justify-between gap-3"><button id="forgot-password" class="inline-flex min-h-[44px] items-center whitespace-nowrap py-2 text-[12px] muted underline underline-offset-4 hover:text-[var(--text-primary)] disabled:opacity-50" type="button" ${disabled ? 'disabled' : ''}>¿Olvidaste tu contraseña?</button><span class="text-[11px] muted">Acceso exclusivo equipo Vuné</span></div>
    </section>
  </main>`;
}

export function bindLogin({ onSignIn, onResetPassword, onUpdatePassword }) {
  const recovery = document.querySelector('#recovery-form');
  if (recovery) {
    recovery.addEventListener('submit', async (event) => {
      event.preventDefault();
      const password = recovery.elements.password.value;
      const confirmation = recovery.elements.confirmPassword.value;
      const message = document.querySelector('#login-message');
      if (password.length < 8) { message.textContent = 'La contraseña debe tener al menos 8 caracteres.'; return; }
      if (password !== confirmation) { message.textContent = 'Las contraseñas no coinciden.'; return; }
      try {
        await onUpdatePassword(password);
        window.location.hash = '#inicio';
        window.location.reload();
      } catch (error) {
        message.textContent = localizeError(error, 'No se pudo actualizar la contraseña.');
      }
    });
    return;
  }
  const form = document.querySelector('#login-form');
  const message = document.querySelector('#login-message');
  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = form.querySelector('[type="submit"]');
    button.disabled = true;
    button.textContent = 'Ingresando…';
    message.textContent = '';
    message.className = 'min-h-5 text-[12px] muted';
    try {
      const values = new FormData(form);
      await onSignIn(values.get('email'), values.get('password'));
    } catch (error) {
      message.textContent = localizeError(error, 'No se pudo iniciar sesión. Revisá el correo y la contraseña.');
      message.className = 'min-h-5 rounded-lg bg-[var(--status-danger-bg)] px-3 py-2 text-[12px] text-[var(--status-danger-fg)]';
      button.disabled = false;
      button.textContent = 'Ingresar';
    }
  });
  document.querySelector('#forgot-password')?.addEventListener('click', async () => {
    const email = form.elements.email.value.trim();
    if (!email) {
      message.textContent = 'Escribí tu correo para enviarte el enlace de recuperación.';
      message.className = 'min-h-5 text-[12px] text-[var(--status-warn-fg)]';
      form.elements.email.focus();
      return;
    }
    try {
      await onResetPassword(email);
      message.textContent = 'Si la cuenta existe, recibirás un enlace para restablecer la contraseña.';
      message.className = 'min-h-5 text-[12px] text-[var(--status-ok-fg)]';
    } catch (error) {
      message.textContent = localizeError(error, 'No se pudo enviar el enlace. Intentá nuevamente.');
      message.className = 'min-h-5 text-[12px] text-[var(--status-danger-fg)]';
    }
  });
}
