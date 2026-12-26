const api = window.churchDesktop;
const $ = id => document.getElementById(id);
let busy = false;
api.onProgress(message => { $('progress').textContent = message; });

async function perform(action) {
  if (busy) return;
  busy = true;
  $('error').hidden = true;
  document.querySelectorAll('button, fieldset').forEach(element => { element.disabled = true; });
  try {
    const response = await action();
    if (!response.ok) throw new Error(response.error);
    return response.result;
  } catch (error) {
    $('error').textContent = error.message || 'Setup could not complete. Please retry.';
    $('error').hidden = false; $('error').focus();
  } finally {
    busy = false;
    document.querySelectorAll('button, fieldset').forEach(element => { element.disabled = false; });
  }
}
$('start').addEventListener('click', async () => {
  const status = await perform(() => api.start());
  if (!status) return;
  $('admin-section').hidden = !status.needsAdmin;
  $('ready-section').hidden = status.needsAdmin;
  $('progress').textContent = status.needsAdmin ? 'Local services are ready. Create your first admin account.' : 'Local services are ready. Sign in with your existing local account.';
  (status.needsAdmin ? $('email') : $('open')).focus();
});
$('admin-form').addEventListener('submit', async event => {
  event.preventDefault();
  if ($('password').value !== $('confirm').value) {
    $('confirm').setCustomValidity('The passwords must match.'); $('confirm').reportValidity(); return;
  }
  const result = await perform(() => api.createAdmin({ email: $('email').value.trim(), password: $('password').value }));
  if (!result) return;
  $('admin-form').reset(); $('admin-section').hidden = true; $('ready-section').hidden = false; $('open').focus();
});
$('confirm').addEventListener('input', () => $('confirm').setCustomValidity(''));
$('password').addEventListener('input', () => $('confirm').setCustomValidity(''));
$('open').addEventListener('click', () => perform(() => api.open()));
$('backup').addEventListener('click', async () => {
  const file = await perform(() => api.backup()); if (file) $('progress').textContent = `Backup saved: ${file}`;
});
$('docker-help').addEventListener('click', () => perform(() => api.dockerHelp()));
$('logs').addEventListener('click', () => perform(() => api.logs()));

for (const input of document.querySelectorAll('input')) {
  input.setAttribute('aria-invalid', 'false');
  input.addEventListener('invalid', () => input.setAttribute('aria-invalid', 'true'));
  input.addEventListener('input', () => { if (input.validity.valid) input.setAttribute('aria-invalid', 'false'); });
  input.addEventListener('blur', () => input.setAttribute('aria-invalid', input.matches(':user-invalid') ? 'true' : 'false'));
}
