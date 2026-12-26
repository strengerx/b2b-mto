/* global document, location, history */
const action = new URLSearchParams(location.search).get('action');
const token = location.hash.slice(1);
history.replaceState(null, '', location.pathname);
const reset = action === 'reset';
const form = document.querySelector('form');
const message = document.querySelector('[role=status]');
const button = form.querySelector('button');
const [password, confirmation] = form.querySelectorAll('input');

if ((reset || action === 'verify') && /^[a-f0-9]{64}$/.test(token)) {
    form.hidden = false;
    document.querySelector('h1').textContent = reset ? 'Reset your password' : 'Verify your email';
    message.textContent = reset
        ? 'Use at least 8 characters including an uppercase letter, a lowercase letter and a number. Maximum 72 UTF-8 bytes.'
        : 'Confirm this address only if you requested this account or email change.';
    if (reset) {
        form.querySelector('fieldset').hidden = false;
        password.required = confirmation.required = true;
        button.textContent = 'Reset password';
    }
}

form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled) return;
    if (reset && password.value !== confirmation.value) {
        message.textContent = 'Passwords do not match.';
        return;
    }
    button.disabled = true;
    const body = reset ? { token, newPassword: password.value, confirmPassword: confirmation.value } : { token };
    try {
        const response = await fetch('/api/v1/auth/' + (reset ? 'reset-password' : 'verify-email'), {
            method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });
        const result = await response.json();
        if (response.ok) {
            form.reset();
            form.hidden = true;
            message.textContent = result.message + (reset ? '' : ' You can now sign in.');
        } else {
            message.textContent = result.errors?.newPassword || result.message || 'Request a new link and try again.';
        }
    } catch {
        message.textContent = 'The service is unavailable. Try again.';
    } finally {
        button.disabled = false;
    }
});
