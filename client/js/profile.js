/* Profile page: view + update every profile option, one section at a time */
(async () => {
  if (!requireLogin()) return;

  const root = document.getElementById('profile-root');
  const COLORS = ['indigo', 'sunset', 'ocean', 'forest', 'rose', 'amber', 'violet', 'slate'];
  const TABS = [
    { id: 'personal',      icon: '\u{1F464}', label: 'Personal info',   sub: 'Name, email, phone' },
    { id: 'address',       icon: '\u{1F4CD}', label: 'Address',         sub: 'Used at checkout' },
    { id: 'photo',         icon: '\u{1F5BC}\uFE0F', label: 'Photo & colour', sub: 'Make it yours' },
    { id: 'notifications', icon: '\u{1F514}', label: 'Notifications',   sub: 'Emails you receive' },
    { id: 'security',      icon: '\u{1F512}', label: 'Security',        sub: 'Password & account' },
    { id: 'danger',        icon: '\u26A0\uFE0F', label: 'Delete account', sub: 'Permanent action', danger: true },
  ];

  let user;
  let stats = null; // { orders, spent, items }

  /* ------------------------------------------------------------------ load */
  try {
    const data = await api('/auth/me');
    user = data.user;
    localStorage.setItem('user', JSON.stringify(user)); // sync cached copy (also picks up new profile fields)
    renderNavbar();
  } catch (err) {
    root.innerHTML = '<div class="state error"><h2>Could not load your profile</h2><p>' + esc(err.message) + '</p>' +
      '<a class="btn btn-primary" href="index.html">Back to shop</a></div>';
    return;
  }

  /* --------------------------------------------------------------- helpers */
  const $ = (sel, scope) => (scope || root).querySelector(sel);
  const $$ = (sel, scope) => Array.from((scope || root).querySelectorAll(sel));

  function memberSince(iso) {
    return iso ? new Date(iso).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : '';
  }

  function completeness(u) {
    const a = u.address || {};
    const items = [
      ['your name', !!u.name], ['email', !!u.email], ['a phone number', !!u.phone],
      ['your date of birth', !!u.dateOfBirth], ['a short bio', !!u.bio],
      ['a street address', !!a.street], ['your city', !!a.city], ['a profile photo', !!u.avatar],
    ];
    const done = items.filter((i) => i[1]).length;
    const missing = items.filter((i) => !i[1]).map((i) => i[0]);
    return { percent: Math.round((done / items.length) * 100), missing };
  }

  function countUp(el, target, format, duration) {
    format = format || ((n) => String(Math.round(n)));
    if (REDUCED_MOTION || !target) { el.textContent = format(target); return; }
    const start = performance.now();
    (function frame(now) {
      const t = Math.min((now - start) / (duration || 900), 1);
      const eased = 1 - Math.pow(1 - t, 3);
      el.textContent = format(target * eased);
      if (t < 1) requestAnimationFrame(frame);
    })(start);
  }

  /* ------------------------------------------------------------ page shell */
  function renderShell() {
    root.innerHTML =
      '<section class="pf-hero" id="pf-hero"></section>' +
      '<section class="pf-stats" id="pf-stats">' +
        statCard('orders', '\u{1F4E6}', 'Orders placed') +
        statCard('spent', '\u{1F4B3}', 'Total spent') +
        statCard('items', '\u{1F6CD}\uFE0F', 'Items bought') +
      '</section>' +
      '<div class="pf-layout">' +
        '<aside class="pf-nav" role="tablist" aria-label="Profile sections">' +
          TABS.map((t) =>
            '<button type="button" class="pf-tab' + (t.danger ? ' danger' : '') + '" role="tab" data-tab="' + t.id + '">' +
              '<span class="pf-tab-icon">' + t.icon + '</span>' +
              '<span class="pf-tab-text"><strong>' + t.label + '</strong><small>' + t.sub + '</small></span>' +
            '</button>'
          ).join('') +
        '</aside>' +
        '<div class="pf-content" id="pf-content"></div>' +
      '</div>';
  }

  function statCard(key, icon, label) {
    return '<div class="stat-card" data-stat="' + key + '"><span class="stat-icon">' + icon + '</span>' +
      '<div><strong class="stat-num">&ndash;</strong><span>' + label + '</span></div></div>';
  }

  function renderHero() {
    const c = completeness(user);
    const R = 34, C = 2 * Math.PI * R;
    $('#pf-hero').innerHTML =
      '<div class="pf-avatar-wrap">' + avatarHTML(user, 'xl') +
        '<button type="button" class="pf-cam" data-goto="photo" title="Change photo" aria-label="Change photo">\u{1F4F7}</button>' +
      '</div>' +
      '<div class="pf-id">' +
        '<h1>' + esc(user.name) + '</h1>' +
        '<p class="pf-email">' + esc(user.email) + '</p>' +
        '<div class="pf-chips">' +
          '<span class="chip">' + (user.role === 'admin' ? '\u{1F6E1}\uFE0F ' + esc((user.staffRole && user.staffRole.name) || 'Staff') : '\u2728 Member') + '</span>' +
          (user.createdAt ? '<span class="chip">Since ' + esc(memberSince(user.createdAt)) + '</span>' : '') +
        '</div>' +
        (user.bio ? '<p class="pf-bio">&ldquo;' + esc(user.bio) + '&rdquo;</p>' : '') +
      '</div>' +
      '<div class="pf-complete">' +
        '<div class="pf-ring">' +
          '<svg viewBox="0 0 80 80" aria-hidden="true"><circle class="ring-bg" cx="40" cy="40" r="' + R + '"/>' +
          '<circle class="ring-fg" cx="40" cy="40" r="' + R + '" stroke-dasharray="' + C.toFixed(2) + '" stroke-dashoffset="' + C.toFixed(2) + '"/></svg>' +
          '<b class="ring-num">0%</b>' +
        '</div>' +
        '<small>' + (c.percent === 100 ? 'Profile complete \u{1F389}' : 'Add ' + esc(c.missing[0]) + ' to improve') + '</small>' +
      '</div>';

    const fg = $('.ring-fg', $('#pf-hero'));
    const offset = C * (1 - c.percent / 100);
    requestAnimationFrame(() => requestAnimationFrame(() => { fg.style.strokeDashoffset = offset.toFixed(2); }));
    countUp($('.ring-num', $('#pf-hero')), c.percent, (n) => Math.round(n) + '%', 1000);
  }

  function fillStats() {
    if (!stats) return;
    const set = (key, value, fmt) => {
      const el = $('[data-stat="' + key + '"] .stat-num');
      if (el) countUp(el, value, fmt);
    };
    set('orders', stats.orders);
    set('spent', stats.spent, money);
    set('items', stats.items);
  }

  /* ----------------------------------------------------------------- panels */
  function field(label, name, value, opts) {
    opts = opts || {};
    const attrs = (opts.type ? ' type="' + opts.type + '"' : '') +
      (opts.autocomplete ? ' autocomplete="' + opts.autocomplete + '"' : '') +
      (opts.placeholder ? ' placeholder="' + esc(opts.placeholder) + '"' : '') +
      (opts.max ? ' max="' + opts.max + '"' : '') +
      (opts.maxlength ? ' maxlength="' + opts.maxlength + '"' : '');
    return '<div class="field' + (opts.full ? ' full' : '') + '">' +
      '<label for="f-' + name + '">' + label + '</label>' +
      '<input id="f-' + name + '" name="' + name + '"' + attrs + ' value="' + esc(value) + '">' +
    '</div>';
  }

  function panelHead(title, text) {
    return '<div class="pf-panel-head"><h2>' + title + '</h2><p class="muted">' + text + '</p></div>';
  }

  function actions(label) {
    return '<div class="pf-actions"><button type="submit" class="btn btn-primary" disabled>' + (label || 'Save changes') + '</button>' +
      '<span class="pf-dirty" aria-live="polite">&#9679; Unsaved changes</span></div>';
  }

  function toggleRow(name, title, text, checked) {
    return '<label class="pref-row"><span><strong>' + title + '</strong><small>' + text + '</small></span>' +
      '<span class="switch"><input type="checkbox" name="' + name + '"' + (checked ? ' checked' : '') + '><span></span></span></label>';
  }

  function panelPersonal() {
    const today = new Date().toISOString().slice(0, 10);
    const g = [['', 'Select...'], ['male', 'Male'], ['female', 'Female'], ['other', 'Other'], ['prefer-not', 'Prefer not to say']];
    return '<form class="pf-panel" data-panel="personal" data-form="personal" novalidate hidden>' +
      panelHead('Personal info', 'Your basic details. Changing your email needs your current password.') +
      '<div id="alert-personal" class="alert error" role="alert" hidden></div>' +
      '<div class="form-grid">' +
        field('Full name', 'name', user.name, { autocomplete: 'name', maxlength: 60 }) +
        field('Email', 'email', user.email, { type: 'email', autocomplete: 'email' }) +
        '<div class="field full field-slide" id="pw-wrap"><label for="f-currentPassword">Current password <span class="muted">(required to change email)</span></label>' +
          '<input id="f-currentPassword" name="currentPassword" type="password" autocomplete="current-password" placeholder="Your current password"></div>' +
        field('Phone number', 'phone', user.phone, { type: 'tel', autocomplete: 'tel', placeholder: '03XX XXXXXXX' }) +
        field('Date of birth', 'dateOfBirth', user.dateOfBirth, { type: 'date', max: today, autocomplete: 'bday' }) +
        '<div class="field"><label for="f-gender">Gender</label><select id="f-gender" name="gender">' +
          g.map((o) => '<option value="' + o[0] + '"' + (user.gender === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') +
        '</select></div>' +
        '<div class="field full"><label for="f-bio">Short bio <span class="muted counter" id="bio-count">' + user.bio.length + '/200</span></label>' +
          '<textarea id="f-bio" name="bio" maxlength="200" placeholder="Tell us a little about yourself...">' + esc(user.bio) + '</textarea></div>' +
      '</div>' + actions() +
    '</form>';
  }

  function panelAddress() {
    const a = user.address;
    return '<form class="pf-panel" data-panel="address" data-form="address" novalidate hidden>' +
      panelHead('Address', 'Your default delivery address. We pre-fill it for you at checkout.') +
      '<div id="alert-address" class="alert error" role="alert" hidden></div>' +
      '<div class="form-grid">' +
        field('Street address', 'street', a.street, { full: true, autocomplete: 'street-address', placeholder: 'House, street, area', maxlength: 120 }) +
        field('City', 'city', a.city, { autocomplete: 'address-level2', maxlength: 60 }) +
        field('Postal code', 'postalCode', a.postalCode, { autocomplete: 'postal-code', maxlength: 12 }) +
        field('Country', 'country', a.country, { full: true, autocomplete: 'country-name', placeholder: 'Pakistan', maxlength: 60 }) +
      '</div>' + actions('Save address') +
    '</form>';
  }

  function panelPhoto() {
    return '<form class="pf-panel" data-panel="photo" data-form="photo" novalidate hidden>' +
      panelHead('Photo & colour', 'Upload a profile photo, or pick a colour for your initials avatar.') +
      '<div id="alert-photo" class="alert error" role="alert" hidden></div>' +
      '<input type="hidden" name="avatar" value="' + esc(user.avatar) + '">' +
      '<input type="hidden" name="avatarColor" value="' + esc(user.avatarColor) + '">' +
      '<div class="photo-grid">' +
        '<div class="photo-preview" id="photo-preview">' + avatarHTML(user, 'xl') + '</div>' +
        '<div class="photo-tools">' +
          '<label class="dropzone" id="dropzone"><input type="file" id="photo-file" accept="image/png,image/jpeg,image/webp" hidden>' +
            '<strong>\u2B06\uFE0F Drop a photo here</strong><span>or click to browse &middot; JPG, PNG or WebP</span></label>' +
          '<button type="button" class="btn btn-ghost btn-sm" id="photo-remove"' + (user.avatar ? '' : ' disabled') + '>Remove photo</button>' +
        '</div>' +
      '</div>' +
      '<h3 class="pf-sub">Avatar colour</h3>' +
      '<div class="swatches" role="radiogroup" aria-label="Avatar colour">' +
        COLORS.map((c) => '<button type="button" class="swatch av-' + c + (user.avatarColor === c ? ' active' : '') + '" data-color="' + c + '" role="radio" aria-checked="' + (user.avatarColor === c) + '" aria-label="' + c + '"></button>').join('') +
      '</div>' + actions('Save photo') +
    '</form>';
  }

  function panelNotifications() {
    const p = user.preferences;
    return '<form class="pf-panel" data-panel="notifications" data-form="notifications" novalidate hidden>' +
      panelHead('Notifications', 'Choose which emails you would like to receive from CodeShop.') +
      '<div id="alert-notifications" class="alert error" role="alert" hidden></div>' +
      toggleRow('orderUpdates', 'Order updates', 'Confirmations and shipping status for your orders.', p.orderUpdates) +
      toggleRow('promotions', 'Deals & promotions', 'Discounts, sales and special offers.', p.promotions) +
      toggleRow('newsletter', 'Newsletter', 'New arrivals and tips, once in a while.', p.newsletter) +
      actions('Save preferences') +
    '</form>';
  }

  function panelSecurity() {
    return '<div class="pf-panel" data-panel="security" hidden>' +
      panelHead('Security', 'Keep your account safe with a strong password.') +
      '<form data-form="password" novalidate>' +
        '<div id="alert-password" class="alert error" role="alert" hidden></div>' +
        '<h3 class="pf-sub first">Change password</h3>' +
        '<div class="form-grid">' +
          pwField('Current password', 'currentPassword', 'current-password', true) +
          pwField('New password', 'newPassword', 'new-password', false) +
          '<div class="full strength" id="strength"><div class="meter"><i></i></div><small class="muted">Use 8+ characters with upper &amp; lower case, numbers and symbols.</small></div>' +
          pwField('Confirm new password', 'confirm', 'new-password', true) +
        '</div>' +
        '<div class="pf-actions"><button type="submit" class="btn btn-primary" disabled>Update password</button>' +
          '<span class="pf-match" id="pw-match"></span></div>' +
      '</form>' +
      '<h3 class="pf-sub">Account details</h3>' +
      '<dl class="info-list">' +
        '<div><dt>Account type</dt><dd>' + (user.role === 'admin' ? esc((user.staffRole && user.staffRole.name) || 'Staff') : 'Customer') + '</dd></div>' +
        '<div><dt>Member since</dt><dd>' + esc(memberSince(user.createdAt) || '-') + '</dd></div>' +
        '<div><dt>Account ID</dt><dd>#' + esc(shortId(user.id)) + '</dd></div>' +
      '</dl>' +
      '<button type="button" class="btn btn-ghost" id="logout-here">Log out of this device</button>' +
    '</div>';
  }

  function pwField(label, name, ac, full) {
    return '<div class="field' + (full ? ' full' : ' full') + '"><label for="f-' + name + '">' + label + '</label>' +
      '<div class="pw-field"><input id="f-' + name + '" name="' + name + '" type="password" autocomplete="' + ac + '">' +
      '<button type="button" class="pw-toggle">Show</button></div></div>';
  }

  function panelDanger() {
    const isAdmin = user.role === 'admin';
    return '<form class="pf-panel pf-danger" data-panel="danger" data-form="danger" novalidate hidden>' +
      panelHead('Delete account', 'This permanently removes your account and profile. Your past orders stay on record for the store.') +
      '<div id="alert-danger" class="alert error" role="alert" hidden></div>' +
      (isAdmin
        ? '<div class="alert info">Administrator accounts can\u2019t be deleted from here.</div>'
        : '<div class="field"><label for="f-delPassword">Your password</label>' +
            '<div class="pw-field"><input id="f-delPassword" name="password" type="password" autocomplete="current-password"><button type="button" class="pw-toggle">Show</button></div></div>' +
          '<div class="field"><label for="f-delConfirm">Type <b>DELETE</b> to confirm</label><input id="f-delConfirm" name="confirm" autocomplete="off" placeholder="DELETE"></div>' +
          '<div class="pf-actions"><button type="submit" class="btn btn-solid-danger" disabled>Delete my account</button></div>') +
    '</form>';
  }

  /* ------------------------------------------------------------ form engine */
  function showAlert(name, message) {
    const box = $('#alert-' + name);
    if (!box) return toast(message, 'error');
    box.textContent = message;
    box.hidden = false;
    box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function fieldError(form, name, message) {
    const input = form.elements[name];
    if (!input) return;
    const wrap = input.closest('.field');
    wrap.classList.add('has-error');
    const old = wrap.querySelector('.field-error');
    if (old) old.remove();
    const small = document.createElement('small');
    small.className = 'field-error';
    small.textContent = message;
    wrap.appendChild(small);
    input.focus();
  }

  function clearErrors(form) {
    $$('.has-error', form).forEach((w) => w.classList.remove('has-error'));
    $$('.field-error', form).forEach((e) => e.remove());
    const box = $('.alert', form);
    if (box) box.hidden = true;
  }

  const snapshot = (form) => JSON.stringify(Array.from(form.elements).filter((e) => e.name).map((e) => (e.type === 'checkbox' ? e.checked : e.value)));

  // Wires dirty-tracking, validation and saving for one form.
  // opts: { validate(data) -> [field, msg] | null, payload(form) -> object, send(data) -> Promise, success(res), reset: bool }
  function wireForm(form, opts) {
    const btn = form.querySelector('button[type="submit"]');
    const dirtyLabel = form.querySelector('.pf-dirty');
    const label = btn.textContent;
    let initial = snapshot(form);

    const check = () => {
      const dirty = snapshot(form) !== initial;
      btn.disabled = !dirty;
      if (dirtyLabel) dirtyLabel.classList.toggle('show', dirty);
      if (opts.onChange) opts.onChange(form);
    };
    form.addEventListener('input', (e) => {
      const w = e.target.closest && e.target.closest('.field');
      if (w && w.classList.contains('has-error')) {
        w.classList.remove('has-error');
        const er = w.querySelector('.field-error');
        if (er) er.remove();
      }
      check();
    });
    form.addEventListener('change', check);
    form.rebase = () => { initial = snapshot(form); check(); };

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearErrors(form);
      const data = opts.payload(form);
      const problem = opts.validate && opts.validate(data);
      if (problem) {
        if (problem[0]) fieldError(form, problem[0], problem[1]); else showAlert(form.dataset.form, problem[1]);
        return;
      }
      btn.disabled = true;
      btn.textContent = 'Saving...';
      try {
        const res = await opts.send(data);
        await opts.success(res, form);
        btn.textContent = opts.doneLabel || '\u2713 Saved';
        btn.classList.add('is-added');
        setTimeout(() => { btn.textContent = label; btn.classList.remove('is-added'); }, 1400);
        if (opts.reset) form.reset();
        form.rebase();
      } catch (err) {
        btn.textContent = label;
        btn.disabled = false;
        showAlert(form.dataset.form, err.message);
      }
    });
    return form;
  }

  function saveProfile(data) {
    return api('/auth/profile', { method: 'PUT', body: JSON.stringify(data) });
  }

  function applyUser(res, message) {
    user = res.user;
    updateStoredUser(user); // redraws the navbar (name + avatar)
    renderHero();
    toast(message || 'Profile updated');
  }

  /* ---------------------------------------------------------- wire panels */
  function wirePanels() {
    // ---- personal ----
    const personal = $('[data-form="personal"]');
    const pwWrap = $('#pw-wrap', personal);
    const bio = personal.elements.bio;
    wireForm(personal, {
      onChange: (f) => {
        const changed = f.elements.email.value.trim().toLowerCase() !== user.email;
        pwWrap.classList.toggle('open', changed);
        $('#bio-count').textContent = bio.value.length + '/200';
      },
      payload: (f) => {
        const d = {
          name: f.elements.name.value.trim(),
          email: f.elements.email.value.trim(),
          phone: f.elements.phone.value.trim(),
          dateOfBirth: f.elements.dateOfBirth.value,
          gender: f.elements.gender.value,
          bio: f.elements.bio.value.trim(),
        };
        if (d.email.toLowerCase() !== user.email) d.currentPassword = f.elements.currentPassword.value;
        return d;
      },
      validate: (d) => {
        if (d.name.length < 2) return ['name', 'Please enter your full name.'];
        if (!/^\S+@\S+\.\S+$/.test(d.email)) return ['email', 'Please enter a valid email address.'];
        if (d.email.toLowerCase() !== user.email && !d.currentPassword) return ['currentPassword', 'Enter your current password to change your email.'];
        if (d.phone && !/^[0-9+\-\s()]{7,20}$/.test(d.phone)) return ['phone', 'Please enter a valid phone number.'];
        return null;
      },
      send: saveProfile,
      success: (res, f) => { applyUser(res, 'Personal info saved'); f.elements.currentPassword.value = ''; },
    });

    // ---- address ----
    wireForm($('[data-form="address"]'), {
      payload: (f) => ({ address: {
        street: f.elements.street.value.trim(), city: f.elements.city.value.trim(),
        postalCode: f.elements.postalCode.value.trim(), country: f.elements.country.value.trim(),
      } }),
      send: saveProfile,
      success: (res) => applyUser(res, 'Address saved'),
    });

    // ---- notifications ----
    wireForm($('[data-form="notifications"]'), {
      payload: (f) => ({ preferences: {
        orderUpdates: f.elements.orderUpdates.checked, promotions: f.elements.promotions.checked, newsletter: f.elements.newsletter.checked,
      } }),
      send: saveProfile,
      success: (res) => applyUser(res, 'Preferences saved'),
    });

    // ---- photo & colour ----
    const photo = $('[data-form="photo"]');
    const preview = $('#photo-preview');
    const removeBtn = $('#photo-remove');
    const drawPreview = () => {
      preview.innerHTML = avatarHTML({ name: user.name, avatar: photo.elements.avatar.value, avatarColor: photo.elements.avatarColor.value }, 'xl');
      const av = preview.firstElementChild;
      if (av) { av.classList.remove('bounce'); void av.offsetWidth; av.classList.add('bounce'); }
      removeBtn.disabled = !photo.elements.avatar.value;
    };
    const touch = () => photo.dispatchEvent(new Event('input', { bubbles: true }));

    wireForm(photo, {
      payload: (f) => ({ avatar: f.elements.avatar.value, avatarColor: f.elements.avatarColor.value }),
      send: saveProfile,
      success: (res) => applyUser(res, 'Photo saved'),
    });

    $$('.swatch', photo).forEach((s) => s.addEventListener('click', () => {
      photo.elements.avatarColor.value = s.dataset.color;
      $$('.swatch', photo).forEach((x) => { const on = x === s; x.classList.toggle('active', on); x.setAttribute('aria-checked', on); });
      drawPreview(); touch();
    }));

    const handleFile = async (file) => {
      if (!file) return;
      try {
        photo.elements.avatar.value = await fileToAvatar(file);
        drawPreview(); touch();
      } catch (err) { toast(err.message, 'error'); }
    };
    const fileInput = $('#photo-file');
    fileInput.addEventListener('change', () => { handleFile(fileInput.files[0]); fileInput.value = ''; });
    removeBtn.addEventListener('click', () => { photo.elements.avatar.value = ''; drawPreview(); touch(); });
    const dz = $('#dropzone');
    ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('drag'); }));
    ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('drag'); }));
    dz.addEventListener('drop', (e) => handleFile(e.dataTransfer.files[0]));

    // ---- password ----
    const pw = $('[data-form="password"]');
    const meter = $('.meter i', pw);
    const matchEl = $('#pw-match', pw);
    const LEVELS = [['', 0, '#e2e8f0'], ['Weak', 25, '#dc2626'], ['Fair', 50, '#d97706'], ['Good', 75, '#2563eb'], ['Strong', 100, '#16a34a']];
    wireForm(pw, {
      onChange: (f) => {
        const v = f.elements.newPassword.value;
        let score = 0;
        if (v.length >= 6) score++;
        if (v.length >= 10 || (/[a-z]/.test(v) && /[A-Z]/.test(v))) score++;
        if (/\d/.test(v) && v.length >= 8) score++;
        if (/[^A-Za-z0-9]/.test(v) && v.length >= 8) score++;
        const lvl = LEVELS[v ? Math.max(score, 1) : 0];
        meter.style.width = lvl[1] + '%';
        meter.style.background = lvl[2];
        const hint = $('.strength small', pw);
        hint.textContent = v ? 'Password strength: ' + lvl[0] : 'Use 8+ characters with upper & lower case, numbers and symbols.';
        hint.style.color = v ? lvl[2] : '';
        const c = f.elements.confirm.value;
        matchEl.textContent = c ? (c === v ? '\u2713 Passwords match' : '\u2717 Passwords do not match') : '';
        matchEl.className = 'pf-match' + (c ? (c === v ? ' ok' : ' bad') : '');
      },
      payload: (f) => ({ currentPassword: f.elements.currentPassword.value, newPassword: f.elements.newPassword.value, confirm: f.elements.confirm.value }),
      validate: (d) => {
        if (!d.currentPassword) return ['currentPassword', 'Enter your current password.'];
        if (d.newPassword.length < 6) return ['newPassword', 'New password must be at least 6 characters.'];
        if (d.newPassword === d.currentPassword) return ['newPassword', 'New password must be different from the current one.'];
        if (d.newPassword !== d.confirm) return ['confirm', 'Passwords do not match.'];
        return null;
      },
      send: (d) => api('/auth/password', { method: 'PUT', body: JSON.stringify({ currentPassword: d.currentPassword, newPassword: d.newPassword }) }),
      success: () => toast('Password changed successfully'),
      reset: true,
    });
    $('#logout-here').addEventListener('click', logout);

    // ---- delete account ----
    const danger = $('[data-form="danger"]');
    if (user.role !== 'admin') {
      wireForm(danger, {
        payload: (f) => ({ password: f.elements.password.value, confirm: f.elements.confirm.value }),
        validate: (d) => {
          if (!d.password) return ['password', 'Enter your password.'];
          if (d.confirm !== 'DELETE') return ['confirm', 'Type DELETE (in capitals) to confirm.'];
          return null;
        },
        doneLabel: '\u2713 Deleted',
        send: (d) => api('/auth/me', { method: 'DELETE', body: JSON.stringify({ password: d.password }) }),
        success: () => {
          localStorage.removeItem('token');
          localStorage.removeItem('user');
          toast('Your account has been deleted');
          setTimeout(() => { window.location.href = 'index.html'; }, 1200);
        },
      });
    }

    // show/hide password buttons
    $$('.pw-toggle').forEach((b) => b.addEventListener('click', () => {
      const input = b.parentElement.querySelector('input');
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      b.textContent = show ? 'Hide' : 'Show';
    }));
  }

  // Crop to a square, shrink to 256px and compress so it stays small enough to store
  function fileToAvatar(file) {
    return new Promise((resolve, reject) => {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return reject(new Error('Please choose a JPG, PNG or WebP image.'));
      if (file.size > 10 * 1024 * 1024) return reject(new Error('That image is too large (max 10 MB).'));
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const S = 256;
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = S;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, S, S);
        const m = Math.min(img.width, img.height);
        ctx.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, S, S);
        URL.revokeObjectURL(url);
        let q = 0.88, out;
        do { out = canvas.toDataURL('image/jpeg', q); q -= 0.1; } while (out.length > 55000 && q > 0.2);
        out.length > 58000 ? reject(new Error('That image is too detailed. Try a different one.')) : resolve(out);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read that image.')); };
      img.src = url;
    });
  }

  /* ------------------------------------------------------------------ tabs */
  function showTab(id, push) {
    if (!TABS.some((t) => t.id === id)) id = 'personal';
    $$('.pf-tab').forEach((t) => {
      const on = t.dataset.tab === id;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', on);
    });
    $$('.pf-panel').forEach((p) => {
      const on = p.dataset.panel === id;
      p.hidden = !on;
      p.classList.remove('enter');
      if (on) { void p.offsetWidth; p.classList.add('enter'); }
    });
    if (push && window.history.replaceState) window.history.replaceState(null, '', '#' + id);
    const active = $('.pf-tab.active');
    if (active && active.scrollIntoView) active.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }

  /* ------------------------------------------------------------------ boot */
  renderShell();
  renderHero();
  $('#pf-content').innerHTML = panelPersonal() + panelAddress() + panelPhoto() + panelNotifications() + panelSecurity() + panelDanger();
  wirePanels();

  root.addEventListener('click', (e) => {
    const tab = e.target.closest('[data-tab]');
    if (tab) { showTab(tab.dataset.tab, true); return; }
    const go = e.target.closest('[data-goto]');
    if (go) {
      showTab(go.dataset.goto, true);
      $('.pf-layout').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
  window.addEventListener('hashchange', () => showTab(window.location.hash.slice(1), false));
  showTab(window.location.hash.slice(1), false);

  // Order stats load in the background (the page is already usable)
  try {
    const { orders } = await api('/orders/my');
    stats = {
      orders: orders.length,
      spent: orders.filter((o) => o.status !== 'Cancelled').reduce((s, o) => s + o.totalPrice, 0),
      items: orders.filter((o) => o.status !== 'Cancelled').reduce((s, o) => s + o.items.reduce((n, i) => n + i.quantity, 0), 0),
    };
    fillStats();
  } catch (err) {
    $$('.stat-num').forEach((el) => { el.textContent = '-'; });
  }
})();
