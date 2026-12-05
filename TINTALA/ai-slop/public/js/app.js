const form = document.querySelector('#loginForm');
const errorBox = document.querySelector('#loginError');
async function signIn(email, password) {
  errorBox.textContent = '';
  document.body.classList.add('login-loading');
  try {
    const response = await fetch('/api/auth/login', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({email,password}) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Unable to sign in.');
    location.href = '/dashboard.html';
  } catch (error) { errorBox.textContent = error.message; }
  finally { document.body.classList.remove('login-loading'); }
}
form?.addEventListener('submit', (event) => {
  event.preventDefault();
  const data = new FormData(form);
  signIn(data.get('email'), data.get('password'));
});
document.querySelectorAll('[data-role]').forEach((button) => {
  button.addEventListener('click', () => signIn(`${button.dataset.role}01@tintala.demo`, 'TintalaDemo123!'));
});
