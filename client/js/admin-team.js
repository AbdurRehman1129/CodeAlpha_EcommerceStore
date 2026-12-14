/* Admin: Customers, Staff and Roles tabs (Shopify-style "Users and permissions").
   Loaded before admin.js, which reads window.AdminTabs and shows each tab only to
   people whose role allows it. The server re-checks every action, so hiding a button
   here is a convenience, not the security. */
(() => {
  const tabs = (window.AdminTabs = window.AdminTabs || []);

  const roleChip = (r) =>
    r ? '<span class="role-chip' + (r.isSuperAdmin ? ' super' : '') + '">' + esc(r.name) + '</span>' : '<span class="muted">-</span>';
  const activeBadge = (active) =>
    '<span class="status ' + (active ? 'status-delivered' : 'status-cancelled') + '">' + (active ? 'Active' : 'Suspended') + '</span>';

  const pager = (d) =>
    d.pages > 1
      ? '<div class="pager"><button class="btn btn-ghost btn-sm" data-page="' + (d.page - 1) + '"' + (d.page <= 1 ? ' disabled' : '') + '>Previous</button>' +
        '<span class="muted">Page ' + d.page + ' of ' + d.pages + '</span>' +
        '<button class="btn btn-ghost btn-sm" data-page="' + (d.page + 1) + '"' + (d.page >= d.pages ? ' disabled' : '') + '>Next</button></div>'
      : '';

  /* Can the current user give this role to someone? (mirrors the server rule) */
  const canAssign = (ctx, role) =>
    ctx.user.isSuperAdmin || (!role.isSuperAdmin && role.permissions.every((p) => ctx.user.permissions.includes(p)));

  /* Can the current user change this staff account? (mirrors the server rule) */
  const canTouch = (ctx, u) => {
    if (String(u.id) === String(ctx.user.id)) return false;
    if (u.type === 'customer' || ctx.user.isSuperAdmin) return true;
    if (u.staffRole && u.staffRole.isSuperAdmin) return false;
    return !!u.perms ? u.perms.every((p) => ctx.user.permissions.includes(p)) : true;
  };

  async function loadRoles() {
    return (await api('/admin/roles')).roles;
  }

  /* =================================================================== customers */
  tabs.push({
    id: 'customers',
    label: 'Customers',
    allowed: (can) => can('customers.view') || can('users.manage'),
    async init(el, ctx) {
      let page = 1;
      let search = '';
      let roles = null;

      el.innerHTML =
        '<div class="admin-bar"><h2 id="cu-title">Customers</h2>' +
        '<input class="search-input" id="cu-search" type="search" placeholder="Search name or email" aria-label="Search customers"></div>' +
        '<div id="cu-form" hidden></div><div id="cu-list"></div>';
      const list = el.querySelector('#cu-list');
      const formBox = el.querySelector('#cu-form');

      async function load() {
        list.innerHTML = '<div class="card skeleton"></div>';
        try {
          const d = await api('/admin/users?type=customer&page=' + page + '&search=' + encodeURIComponent(search));
          el.querySelector('#cu-title').textContent = 'Customers (' + d.total + ')';
          const manage = ctx.can('users.manage');
          const rows = d.users.map((u) =>
            '<tr data-id="' + esc(u.id) + '">' +
              '<td><strong>' + esc(u.name) + '</strong><br><span class="muted">' + esc(u.email) + '</span></td>' +
              '<td>' + esc(u.orders) + '</td>' +
              '<td>' + money(u.spent) + '</td>' +
              '<td>' + esc(formatDate(u.createdAt)) + '</td>' +
              '<td>' + activeBadge(u.active) + '</td>' +
              '<td>' + (manage
                ? '<div class="actions">' +
                    '<button class="btn btn-ghost btn-sm" data-make-staff>Make staff</button>' +
                    '<button class="btn btn-ghost btn-sm" data-toggle="' + (u.active ? 'suspend' : 'activate') + '">' + (u.active ? 'Suspend' : 'Activate') + '</button>' +
                    '<button class="btn btn-danger btn-sm" data-delete>Delete</button>' +
                  '</div>'
                : '') + '</td>' +
            '</tr>'
          ).join('');
          list.innerHTML =
            '<div class="table-wrap"><table><thead><tr><th>Customer</th><th>Orders</th><th>Spent</th><th>Joined</th><th>Status</th><th></th></tr></thead>' +
            '<tbody>' + (rows || '<tr><td colspan="6">No customers found.</td></tr>') + '</tbody></table></div>' + pager(d);
          list._users = d.users;
        } catch (err) {
          list.innerHTML = '<div class="state error"><h2>Could not load customers</h2><p>' + esc(err.message) + '</p></div>';
        }
      }

      el.querySelector('#cu-search').addEventListener('input', debounce((e) => { search = e.target.value.trim(); page = 1; load(); }, 300));

      list.addEventListener('click', async (e) => {
        const pg = e.target.closest('[data-page]');
        if (pg) { page = Number(pg.dataset.page); return load(); }

        const row = e.target.closest('tr[data-id]');
        if (!row) return;
        const u = (list._users || []).find((x) => String(x.id) === row.dataset.id);
        if (!u) return;

        if (e.target.closest('[data-toggle]')) {
          const suspend = u.active;
          if (suspend && !(await confirmDialog(u.name + ' will be logged out and unable to sign in until you reactivate the account.', { title: 'Suspend ' + u.name + '?', confirmText: 'Suspend', danger: true }))) return;
          try {
            await api('/admin/users/' + encodeURIComponent(u.id), { method: 'PUT', body: JSON.stringify({ active: !suspend }) });
            toast(suspend ? 'Account suspended' : 'Account reactivated');
            load();
          } catch (err) { toast(err.message, 'error'); }
        }

        if (e.target.closest('[data-delete]')) {
          if (!(await confirmDialog(u.name + ' (' + u.email + ') will be removed for good. Their past orders stay on record. This cannot be undone.', { title: 'Delete this customer?', confirmText: 'Delete', danger: true }))) return;
          try {
            await api('/admin/users/' + encodeURIComponent(u.id), { method: 'DELETE' });
            toast('Account deleted');
            load();
          } catch (err) { toast(err.message, 'error'); }
        }

        if (e.target.closest('[data-make-staff]')) {
          try { if (!roles) roles = await loadRoles(); } catch (err) { return toast(err.message, 'error'); }
          const options = roles.filter((r) => canAssign(ctx, r));
          if (!options.length) return toast('There are no roles you are allowed to assign', 'error');
          formBox.innerHTML =
            '<form class="panel" id="ms-form" novalidate>' +
              '<h2>Make ' + esc(u.name) + ' a staff member</h2>' +
              '<p class="muted" style="margin-bottom:12px">They will keep their customer history and get access to the admin panel based on the role you choose.</p>' +
              '<div id="ms-alert" class="alert error" hidden></div>' +
              '<div class="field"><label for="ms-role">Role</label><select id="ms-role" class="status-select wide">' +
                options.map((r) => '<option value="' + esc(r.id) + '">' + esc(r.name) + '</option>').join('') +
              '</select></div>' +
              '<div style="display:flex;gap:10px"><button type="submit" class="btn btn-primary">Make staff</button>' +
              '<button type="button" class="btn btn-ghost" id="ms-cancel">Cancel</button></div>' +
            '</form>';
          formBox.hidden = false;
          formBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
          formBox.querySelector('#ms-cancel').onclick = () => { formBox.hidden = true; };
          formBox.querySelector('#ms-form').onsubmit = async (ev) => {
            ev.preventDefault();
            try {
              await api('/admin/users/' + encodeURIComponent(u.id), { method: 'PUT', body: JSON.stringify({ roleId: formBox.querySelector('#ms-role').value }) });
              toast(u.name + ' is now staff');
              formBox.hidden = true;
              load();
              if (ctx.refreshStaff) ctx.refreshStaff();
            } catch (err) {
              const a = formBox.querySelector('#ms-alert'); a.textContent = err.message; a.hidden = false;
            }
          };
        }
      });

      load();
      return { reload: load };
    },
  });

  /* =================================================================== staff */
  tabs.push({
    id: 'staff',
    label: 'Staff',
    allowed: (can) => can('users.view') || can('users.manage'),
    async init(el, ctx) {
      let page = 1;
      let search = '';
      let roles = [];
      const manage = ctx.can('users.manage');

      el.innerHTML =
        '<div class="admin-bar"><h2 id="st-title">Staff</h2>' +
        '<div class="bar-right"><input class="search-input" id="st-search" type="search" placeholder="Search name or email" aria-label="Search staff">' +
        (manage ? '<button class="btn btn-primary btn-sm" id="st-add">+ Add staff</button>' : '') + '</div></div>' +
        '<div id="st-form" hidden></div><div id="st-list"></div>';
      const list = el.querySelector('#st-list');
      const formBox = el.querySelector('#st-form');

      async function load() {
        list.innerHTML = '<div class="card skeleton"></div>';
        try {
          roles = await loadRoles();
          const d = await api('/admin/users?type=staff&page=' + page + '&search=' + encodeURIComponent(search));
          // attach each role's permissions so the UI can tell who outranks the current user
          const byId = new Map(roles.map((r) => [String(r.id), r]));
          d.users.forEach((u) => { const r = u.staffRole && byId.get(String(u.staffRole.id)); u.perms = r ? r.permissions : []; });
          el.querySelector('#st-title').textContent = 'Staff (' + d.total + ')';

          const rows = d.users.map((u) => {
            const self = String(u.id) === String(ctx.user.id);
            let actions = '';
            if (manage && self) actions = '<span class="muted">You</span>';
            else if (manage && canTouch(ctx, u)) {
              const opts = roles.filter((r) => canAssign(ctx, r));
              actions =
                '<div class="actions">' +
                  '<select class="status-select" data-role aria-label="Role for ' + esc(u.name) + '">' +
                    opts.map((r) => '<option value="' + esc(r.id) + '"' + (u.staffRole && String(u.staffRole.id) === String(r.id) ? ' selected' : '') + '>' + esc(r.name) + '</option>').join('') +
                    (u.staffRole && !opts.some((r) => String(r.id) === String(u.staffRole.id)) ? '<option selected disabled>' + esc(u.staffRole.name) + '</option>' : '') +
                  '</select>' +
                  '<button class="btn btn-ghost btn-sm" data-toggle="' + (u.active ? 'suspend' : 'activate') + '">' + (u.active ? 'Suspend' : 'Activate') + '</button>' +
                  (ctx.user.isSuperAdmin ? '<button class="btn btn-ghost btn-sm" data-reset>Reset password</button>' : '') +
                  '<button class="btn btn-ghost btn-sm" data-demote>Remove access</button>' +
                  '<button class="btn btn-danger btn-sm" data-delete>Delete</button>' +
                '</div>';
            } else if (manage) actions = '<span class="muted">Higher access</span>';

            return '<tr data-id="' + esc(u.id) + '">' +
              '<td><strong>' + esc(u.name) + '</strong>' + (self ? ' <span class="muted">(you)</span>' : '') + '<br><span class="muted">' + esc(u.email) + '</span></td>' +
              '<td>' + roleChip(u.staffRole) + '</td>' +
              '<td>' + esc(formatDate(u.createdAt)) + '</td>' +
              '<td>' + activeBadge(u.active) + '</td>' +
              '<td>' + actions + '</td></tr>';
          }).join('');

          list.innerHTML =
            '<div class="table-wrap"><table><thead><tr><th>Staff member</th><th>Role</th><th>Added</th><th>Status</th><th></th></tr></thead>' +
            '<tbody>' + (rows || '<tr><td colspan="5">No staff found.</td></tr>') + '</tbody></table></div>' + pager(d);
          list._users = d.users;
        } catch (err) {
          list.innerHTML = '<div class="state error"><h2>Could not load staff</h2><p>' + esc(err.message) + '</p></div>';
        }
      }

      el.querySelector('#st-search').addEventListener('input', debounce((e) => { search = e.target.value.trim(); page = 1; load(); }, 300));

      const addBtn = el.querySelector('#st-add');
      if (addBtn) addBtn.addEventListener('click', () => {
        const options = roles.filter((r) => canAssign(ctx, r));
        if (!options.length) return toast('There are no roles you are allowed to assign', 'error');
        formBox.innerHTML =
          '<form class="panel" id="st-new" novalidate autocomplete="off">' +
            '<h2>Add staff member</h2>' +
            '<div id="sn-alert" class="alert error" hidden></div>' +
            '<div class="form-grid">' +
              '<div class="field"><label for="sn-name">Full name</label><input id="sn-name"></div>' +
              '<div class="field"><label for="sn-email">Email</label><input id="sn-email" type="email"></div>' +
              '<div class="field"><label for="sn-pass">Temporary password</label><input id="sn-pass" type="text" autocomplete="off" placeholder="At least 6 characters"></div>' +
              '<div class="field"><label for="sn-role">Role</label><select id="sn-role" class="status-select wide">' +
                options.map((r) => '<option value="' + esc(r.id) + '">' + esc(r.name) + '</option>').join('') + '</select></div>' +
            '</div>' +
            '<p class="muted" style="margin-bottom:12px">Share the password with them privately. They can change it from Profile &gt; Password &amp; security.</p>' +
            '<div style="display:flex;gap:10px"><button type="submit" class="btn btn-primary">Create staff account</button>' +
            '<button type="button" class="btn btn-ghost" id="sn-cancel">Cancel</button></div>' +
          '</form>';
        formBox.hidden = false;
        formBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
        formBox.querySelector('#sn-cancel').onclick = () => { formBox.hidden = true; };
        formBox.querySelector('#st-new').onsubmit = async (ev) => {
          ev.preventDefault();
          const a = formBox.querySelector('#sn-alert');
          const body = {
            name: formBox.querySelector('#sn-name').value.trim(),
            email: formBox.querySelector('#sn-email').value.trim(),
            password: formBox.querySelector('#sn-pass').value,
            roleId: formBox.querySelector('#sn-role').value,
          };
          if (body.name.length < 2) { a.textContent = 'Enter the staff member’s name.'; a.hidden = false; return; }
          if (!/^\S+@\S+\.\S+$/.test(body.email)) { a.textContent = 'Enter a valid email address.'; a.hidden = false; return; }
          if (body.password.length < 6) { a.textContent = 'Password must be at least 6 characters.'; a.hidden = false; return; }
          try {
            await api('/admin/users', { method: 'POST', body: JSON.stringify(body) });
            toast('Staff account created');
            formBox.hidden = true;
            load();
          } catch (err) { a.textContent = err.message; a.hidden = false; }
        };
      });

      const patch = async (id, body, okMsg) => {
        try {
          await api('/admin/users/' + encodeURIComponent(id), { method: 'PUT', body: JSON.stringify(body) });
          toast(okMsg);
        } catch (err) { toast(err.message, 'error'); }
        load();
      };

      list.addEventListener('change', (e) => {
        if (!e.target.matches('[data-role]')) return;
        const row = e.target.closest('tr[data-id]');
        patch(row.dataset.id, { roleId: e.target.value }, 'Role updated');
      });

      list.addEventListener('click', async (e) => {
        const pg = e.target.closest('[data-page]');
        if (pg) { page = Number(pg.dataset.page); return load(); }

        const row = e.target.closest('tr[data-id]');
        if (!row) return;
        const u = (list._users || []).find((x) => String(x.id) === row.dataset.id);
        if (!u) return;

        if (e.target.closest('[data-toggle]')) {
          const suspend = u.active;
          if (suspend && !(await confirmDialog(u.name + ' will be logged out and unable to sign in until you reactivate the account.', { title: 'Suspend ' + u.name + '?', confirmText: 'Suspend', danger: true }))) return;
          patch(u.id, { active: !suspend }, suspend ? 'Account suspended' : 'Account reactivated');
        } else if (e.target.closest('[data-demote]')) {
          if (!(await confirmDialog(u.name + ' will become a regular customer and lose access to the admin panel.', { title: 'Remove admin access?', confirmText: 'Remove access', danger: true }))) return;
          patch(u.id, { roleId: null }, u.name + ' is now a customer');
        } else if (e.target.closest('[data-reset]')) {
          const pw = await promptDialog('Choose a new password for ' + u.name + '. Share it with them privately.', {
            title: 'Reset password', confirmText: 'Reset password', placeholder: 'At least 6 characters',
            validate: (v) => (v.length < 6 ? 'Password must be at least 6 characters.' : null),
          });
          if (pw === null) return;
          patch(u.id, { newPassword: pw }, 'Password reset');
        } else if (e.target.closest('[data-delete]')) {
          if (!(await confirmDialog(u.name + ' (' + u.email + ') will be removed for good. This cannot be undone.', { title: 'Delete this staff account?', confirmText: 'Delete', danger: true }))) return;
          try {
            await api('/admin/users/' + encodeURIComponent(u.id), { method: 'DELETE' });
            toast('Account deleted');
          } catch (err) { toast(err.message, 'error'); }
          load();
        }
      });

      ctx.refreshStaff = load;
      load();
      return { reload: load };
    },
  });

  /* =================================================================== roles */
  tabs.push({
    id: 'roles',
    label: 'Roles',
    allowed: (can) => can('roles.manage') || can('users.view') || can('users.manage'),
    async init(el, ctx) {
      const manage = ctx.can('roles.manage');
      let roles = [];
      let groups = [];

      el.innerHTML =
        '<div class="admin-bar"><h2 id="ro-title">Roles</h2>' +
        (manage ? '<button class="btn btn-primary btn-sm" id="ro-add">+ New role</button>' : '') + '</div>' +
        (manage ? '' : '<div class="alert info">You can see roles but need the "Roles &amp; permissions" permission to change them.</div>') +
        '<div id="ro-form" hidden></div><div id="ro-list"></div>';
      const list = el.querySelector('#ro-list');
      const formBox = el.querySelector('#ro-form');
      const total = () => groups.reduce((n, g) => n + g.permissions.length, 0);

      async function load() {
        list.innerHTML = '<div class="card skeleton"></div>';
        try {
          const [r, p] = await Promise.all([loadRoles(), api('/admin/permissions')]);
          roles = r; groups = p.groups;
          el.querySelector('#ro-title').textContent = 'Roles (' + roles.length + ')';
          const rows = roles.map((r) => {
            const editable = manage && !r.isSuperAdmin &&
              (ctx.user.isSuperAdmin || r.permissions.every((x) => ctx.user.permissions.includes(x)));
            return '<tr data-id="' + esc(r.id) + '">' +
              '<td>' + roleChip(r) + (r.isSuperAdmin ? ' <span class="muted">locked</span>' : '') +
                '<div class="muted" style="margin-top:4px">' + esc(r.description) + '</div></td>' +
              '<td>' + (r.isSuperAdmin ? 'All (' + total() + ')' : r.permissions.length + ' of ' + total()) + '</td>' +
              '<td>' + esc(r.userCount) + '</td>' +
              '<td>' + (editable
                ? '<div class="actions"><button class="btn btn-ghost btn-sm" data-edit>Edit</button>' +
                  '<button class="btn btn-danger btn-sm" data-delete>Delete</button></div>'
                : '') + '</td></tr>';
          }).join('');
          list.innerHTML =
            '<div class="table-wrap"><table><thead><tr><th>Role</th><th>Permissions</th><th>Staff</th><th></th></tr></thead>' +
            '<tbody>' + rows + '</tbody></table></div>';
        } catch (err) {
          list.innerHTML = '<div class="state error"><h2>Could not load roles</h2><p>' + esc(err.message) + '</p></div>';
        }
      }

      function openForm(role) {
        const r = role || { name: '', description: '', permissions: [] };
        const mine = ctx.user.permissions;
        formBox.innerHTML =
          '<form class="panel" id="ro-edit" novalidate>' +
            '<h2>' + (role ? 'Edit role' : 'New role') + '</h2>' +
            '<div id="rf-alert" class="alert error" hidden></div>' +
            '<div class="form-grid">' +
              '<div class="field"><label for="rf-name">Role name</label><input id="rf-name" maxlength="40" value="' + esc(r.name) + '" placeholder="e.g. Fulfilment"></div>' +
              '<div class="field"><label for="rf-desc">Description</label><input id="rf-desc" maxlength="200" value="' + esc(r.description) + '" placeholder="What is this role for?"></div>' +
            '</div>' +
            '<div class="perm-groups">' +
              groups.map((g) =>
                '<fieldset class="perm-group"><legend>' + esc(g.label) + '</legend>' +
                g.permissions.map((p) => {
                  const can = ctx.user.isSuperAdmin || mine.includes(p.key);
                  return '<label class="perm' + (can ? '' : ' off') + '"><input type="checkbox" value="' + esc(p.key) + '"' +
                    (r.permissions.includes(p.key) ? ' checked' : '') + (can ? '' : ' disabled') + '> <span>' + esc(p.label) + '</span></label>';
                }).join('') + '</fieldset>'
              ).join('') +
            '</div>' +
            (ctx.user.isSuperAdmin ? '' : '<p class="muted" style="margin-bottom:12px">Greyed-out permissions are ones you don’t have, so you can’t hand them out.</p>') +
            '<div style="display:flex;gap:10px"><button type="submit" class="btn btn-primary">Save role</button>' +
            '<button type="button" class="btn btn-ghost" id="rf-cancel">Cancel</button></div>' +
          '</form>';
        formBox.hidden = false;
        formBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
        formBox.querySelector('#rf-cancel').onclick = () => { formBox.hidden = true; };
        formBox.querySelector('#ro-edit').onsubmit = async (ev) => {
          ev.preventDefault();
          const a = formBox.querySelector('#rf-alert');
          const body = {
            name: formBox.querySelector('#rf-name').value.trim(),
            description: formBox.querySelector('#rf-desc').value.trim(),
            permissions: [...formBox.querySelectorAll('.perm input:checked')].map((c) => c.value),
          };
          if (body.name.length < 2) { a.textContent = 'Give the role a name (at least 2 characters).'; a.hidden = false; return; }
          try {
            await api(role ? '/admin/roles/' + encodeURIComponent(role.id) : '/admin/roles', {
              method: role ? 'PUT' : 'POST', body: JSON.stringify(body),
            });
            toast(role ? 'Role updated' : 'Role created');
            formBox.hidden = true;
            load();
            if (ctx.refreshStaff) ctx.refreshStaff();
          } catch (err) { a.textContent = err.message; a.hidden = false; }
        };
      }

      const addBtn = el.querySelector('#ro-add');
      if (addBtn) addBtn.addEventListener('click', () => openForm(null));

      list.addEventListener('click', async (e) => {
        const row = e.target.closest('tr[data-id]');
        if (!row) return;
        const role = roles.find((x) => String(x.id) === row.dataset.id);
        if (!role) return;
        if (e.target.closest('[data-edit]')) return openForm(role);
        if (e.target.closest('[data-delete]')) {
          if (!(await confirmDialog('The "' + role.name + '" role will be deleted. This cannot be undone.', { title: 'Delete role?', confirmText: 'Delete', danger: true }))) return;
          try {
            await api('/admin/roles/' + encodeURIComponent(role.id), { method: 'DELETE' });
            toast('Role deleted');
            load();
          } catch (err) { toast(err.message, 'error'); }
        }
      });

      load();
      return { reload: load };
    },
  });
})();
