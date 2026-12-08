
const form = document.querySelector('#loginForm');
const errorBox = document.querySelector('#loginError');

let isSigningIn = false;

// ==========================================
// SHARED LOGIN REQUEST
// ==========================================

async function authenticate(endpoint, payload) {
  if (isSigningIn) return;

  isSigningIn = true;

  if (errorBox) {
    errorBox.textContent = '';
  }

  document.body.classList.add('login-loading');

  const demoButtons = document.querySelectorAll(
    '.demo-account[data-role]'
  );

  demoButtons.forEach(button => {
    button.disabled = true;
  });

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      credentials: 'same-origin',
      body: JSON.stringify(payload)
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.error || 'Unable to sign in.'
      );
    }

    location.href = '/dashboard.html';

  } catch (error) {
    if (errorBox) {
      errorBox.textContent = error.message;
    }
  } finally {
    isSigningIn = false;

    document.body.classList.remove('login-loading');

    demoButtons.forEach(button => {
      button.disabled = false;
    });
  }
}

// ==========================================
// MANUAL LOGIN
// ==========================================

async function signIn(email, password) {
  return authenticate('/api/auth/login', {
    email,
    password
  });
}

form?.addEventListener('submit', (event) => {
  event.preventDefault();

  const data = new FormData(form);

  signIn(
    data.get('email'),
    data.get('password')
  );
});

// ==========================================
// ONE-CLICK DEMO LOGIN
// ==========================================

document.querySelectorAll(
  '.demo-account[data-role]'
).forEach(button => {
  button.addEventListener('click', () => {
    const role = button.dataset.role;

    if (!['owner', 'staff', 'customer'].includes(role)) {
      if (errorBox) {
        errorBox.textContent = 'Invalid demo account.';
      }

      return;
    }

    authenticate('/api/auth/demo-login', {
      role
    });
  });
});
