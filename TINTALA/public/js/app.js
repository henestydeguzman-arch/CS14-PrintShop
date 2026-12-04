
const form = document.querySelector('#loginForm');
const errorBox = document.querySelector('#loginError');

const demoAccounts = {
  owner: {
    email: 'owner01@tintala.demo',
    password: 'TintalaDemo123!'
  },
  staff: {
    email: 'staff01@tintala.demo',
    password: 'TintalaDemo123!'
  },
  customer: {
    email: 'matthewzcrs0927@gmail.com',
    password: 'TintalaDemo123!'
  }
};

async function signIn(email, password) {
  errorBox.textContent = '';
  document.body.classList.add('login-loading');

  try {
    const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ email, password })
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || 'Unable to sign in.');
    }

    location.href = '/dashboard.html';
  } catch (error) {
    errorBox.textContent = error.message;
  } finally {
    document.body.classList.remove('login-loading');
  }
}

form?.addEventListener('submit', (event) => {
  event.preventDefault();

  const data = new FormData(form);
  signIn(data.get('email'), data.get('password'));
});

document.querySelectorAll('[data-role]').forEach((button) => {
  button.addEventListener('click', () => {
    const account = demoAccounts[button.dataset.role];

    if (!account) {
      errorBox.textContent = 'Invalid demo account.';
      return;
    }

    signIn(account.email, account.password);
  });
});
