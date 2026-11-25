/* Login and register pages (one script, mode comes from <form data-auth="..."> ) */
(() => {
  const form = document.querySelector('form[data-auth]');
  if (!form) return;

  const mode = form.dataset.auth; // 'login' or 'register'
  const alertBox = document.getElementById('form-alert');
  const submitBtn = form.querySelector('button[type="submit"]');
  const field = (name) => (form.querySelector('[name="' + name + '"]') || { value: '' }).value;

  // Only allow redirecting to our own pages (prevents open-redirect tricks)
  function nextPage() {
    const next = new URLSearchParams(window.location.search).get('next');
    return next && /^[A-Za-z0-9_-]+\.html(\?[A-Za-z0-9_=&%.-]*)?$/.test(next) ? next : 'index.html';
  }

  // Already logged in? Nothing to do here.
  if (localStorage.getItem('token')) {
    window.location.replace(nextPage());
    return;
  }

  // Keep ?next=... when switching between login and register
  const altLink = document.getElementById('alt-link');
  const nextParam = new URLSearchParams(window.location.search).get('next');
  if (altLink && nextParam) {
    altLink.setAttribute('href', altLink.getAttribute('href') + '?next=' + encodeURIComponent(nextParam));
  }

  function showAlert(message) {
    alertBox.textContent = message;
    alertBox.hidden = false;
  }

  // Show / hide password buttons
  document.querySelectorAll('.pw-toggle').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = btn.parentElement.querySelector('input');
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.textContent = show ? 'Hide' : 'Show';
    });
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    alertBox.hidden = true;

    const email = field('email').trim();
    const password = field('password');
    let path;
    let payload;

    if (mode === 'login') {
      if (!email || !password) return showAlert('Please enter your email and password.');
      path = '/auth/login';
      payload = { email, password };
    } else {
      const name = field('name').trim();
      if (name.length < 2) return showAlert('Please enter your full name.');
      if (!/^\S+@\S+\.\S+$/.test(email)) return showAlert('Please enter a valid email address.');
      if (password.length < 6) return showAlert('Password must be at least 6 characters.');
      if (password !== field('confirm')) return showAlert('Passwords do not match.');
      path = '/auth/register';
      payload = { name, email, password };
    }

    const label = submitBtn.textContent;
    submitBtn.disabled = true;
    submitBtn.textContent = 'Please wait...';

    try {
      const data = await api(path, { method: 'POST', body: JSON.stringify(payload) });
      saveSession(data);
      window.location.href = nextPage();
    } catch (err) {
      showAlert(err.message);
      submitBtn.disabled = false;
      submitBtn.textContent = label;
    }
  });
})();
