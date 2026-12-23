const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];

const h = (tag, props = {}, children = []) => {
  const node = document.createElement(tag);
  Object.entries(props).forEach(([key, value]) => {
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key in node && key !== 'list') node[key] = value;
    else node.setAttribute(key, value);
  });
  node.append(...[].concat(children).filter((c) => c !== null && c !== undefined));
  return node;
};

let data = null;
let dirty = false;

const request = async (url, options = {}) => {
  const res = await fetch(url, {
    credentials: 'same-origin',
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
  });
  const body = await res.json().catch(() => ({}));
  if (res.status === 401 && url !== '/admin/api/login') showGuest();
  if (!res.ok) throw new Error(body.error || `Erreur ${res.status}`);
  return body;
};

let toastTimer;
const toast = (message, type = 'ok') => {
  const el = $('[data-toast]');
  el.textContent = message;
  el.dataset.type = type;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 3500);
};

const setDirty = (value = true) => {
  dirty = value;
  $('[data-dirty]').hidden = !dirty;
};

const show = (mode) => $$('[data-when]').forEach((el) => (el.hidden = el.dataset.when !== mode));

const showGuest = () => {
  show('guest');
  $('#password').focus();
};

const field = (label, value, onInput, { type = 'text', multiline = false, wide = false, rows = 3, ...attrs } = {}) => {
  const id = `f-${Math.random().toString(36).slice(2, 9)}`;
  const input = multiline
    ? h('textarea', { id, rows, value: value ?? '', ...attrs })
    : h('input', { id, type, value: value ?? '', ...attrs });
  input.addEventListener('input', () => {
    onInput(type === 'number' ? (input.value === '' ? null : Number(input.value)) : input.value);
    setDirty();
  });
  return h('div', { className: `field${wide ? ' field-wide' : ''}` }, [h('label', { htmlFor: id, textContent: label }), input]);
};

const checkbox = (label, checked, onChange) =>
  h('label', { className: 'check' }, [
    h('input', {
      type: 'checkbox',
      checked: Boolean(checked),
      onchange: (e) => {
        onChange(e.target.checked);
        setDirty();
      },
    }),
    label,
  ]);

const select = (label, value, options, onChange) => {
  const id = `f-${Math.random().toString(36).slice(2, 9)}`;
  const input = h(
    'select',
    {
      id,
      onchange: (e) => {
        onChange(e.target.value);
        setDirty();
      },
    },
    options.map(([v, text]) => h('option', { value: v, textContent: text, selected: v === value })),
  );
  return h('div', { className: 'field' }, [h('label', { htmlFor: id, textContent: label }), input]);
};

const iconBtn = (text, label, onClick, danger = false) =>
  h('button', { type: 'button', className: `mini-btn${danger ? ' is-danger' : ''}`, textContent: text, title: label, 'aria-label': label, onclick: onClick });

const moveIn = (list, index, delta, rerender) => {
  const target = index + delta;
  if (target < 0 || target >= list.length) return;
  [list[index], list[target]] = [list[target], list[index]];
  setDirty();
  rerender();
};

const removeFrom = (list, index, name, rerender) => {
  if (!confirm(`Supprimer « ${name || 'cet élément'} » ?`)) return;
  list.splice(index, 1);
  setDirty();
  rerender();
};

const renderProjects = () => {
  const panel = $('[data-panel="projects"]');
  const list = data.projects;
  panel.replaceChildren(
    h('div', { className: 'panel-head' }, [
      h('h2', { textContent: `Projets (${list.length})` }),
      h('button', {
        type: 'button',
        className: 'btn btn-ghost',
        textContent: '+ Ajouter un projet',
        onclick: () => {
          list.unshift({ id: '', title: 'Nouveau projet', description: '', tags: [], status: 'active', year: new Date().getFullYear(), url: '', repo: '', featured: false });
          setDirty();
          renderProjects();
          panel.querySelector('input')?.select();
        },
      }),
    ]),
    ...list.map((p, i) =>
      h('article', { className: 'card item' }, [
        h('div', { className: 'item-head' }, [
          h('h3', { textContent: p.title || 'Sans titre' }),
          h('div', { className: 'item-actions' }, [
            iconBtn('↑', 'Monter', () => moveIn(list, i, -1, renderProjects)),
            iconBtn('↓', 'Descendre', () => moveIn(list, i, 1, renderProjects)),
            iconBtn('✕', 'Supprimer', () => removeFrom(list, i, p.title, renderProjects), true),
          ]),
        ]),
        h('div', { className: 'grid' }, [
          field('Titre', p.title, (v) => (p.title = v), { required: true, maxLength: 80 }),
          select('Statut', p.status, [['active', 'Actif'], ['inactive', 'Inactif']], (v) => (p.status = v)),
          field('Année', p.year, (v) => (p.year = v), { type: 'number', min: 1990, max: 2100 }),
          field('Tags (séparés par des virgules)', p.tags.join(', '), (v) => (p.tags = v.split(',').map((t) => t.trim()).filter(Boolean))),
          field('Description', p.description, (v) => (p.description = v), { multiline: true, maxLength: 600, wide: true }),
          field('Lien du site', p.url, (v) => (p.url = v), { type: 'url', placeholder: 'https://…' }),
          field('Dépôt de code', p.repo, (v) => (p.repo = v), { type: 'url', placeholder: 'https://github.com/…' }),
        ]),
        checkbox('Mettre en avant', p.featured, (v) => (p.featured = v)),
      ]),
    ),
  );
};

const renderSkills = () => {
  const panel = $('[data-panel="skills"]');
  const groups = data.skills;
  panel.replaceChildren(
    h('div', { className: 'panel-head' }, [
      h('h2', { textContent: `Compétences (${groups.reduce((n, g) => n + g.items.length, 0)})` }),
      h('button', {
        type: 'button',
        className: 'btn btn-ghost',
        textContent: '+ Ajouter une catégorie',
        onclick: () => {
          groups.push({ category: 'Nouvelle catégorie', items: [] });
          setDirty();
          renderSkills();
        },
      }),
    ]),
    ...groups.map((group, g) =>
      h('article', { className: 'card item' }, [
        h('div', { className: 'item-head' }, [
          field('Catégorie', group.category, (v) => (group.category = v), { required: true, maxLength: 60 }),
          h('div', { className: 'item-actions' }, [
            iconBtn('↑', 'Monter', () => moveIn(groups, g, -1, renderSkills)),
            iconBtn('↓', 'Descendre', () => moveIn(groups, g, 1, renderSkills)),
            iconBtn('✕', 'Supprimer la catégorie', () => removeFrom(groups, g, group.category, renderSkills), true),
          ]),
        ]),
        h(
          'ul',
          { className: 'skill-rows' },
          group.items.map((item, i) => {
            const output = h('output', { textContent: `${item.level} %` });
            return h('li', { className: 'skill-edit' }, [
              field('Compétence', item.name, (v) => (item.name = v), { required: true, maxLength: 60 }),
              h('div', { className: 'field' }, [
                h('label', { textContent: 'Niveau' }),
                h('div', { className: 'range' }, [
                  h('input', {
                    type: 'range',
                    min: 0,
                    max: 100,
                    step: 5,
                    value: item.level,
                    'aria-label': `Niveau de ${item.name}`,
                    oninput: (e) => {
                      item.level = Number(e.target.value);
                      output.textContent = `${item.level} %`;
                      setDirty();
                    },
                  }),
                  output,
                ]),
              ]),
              h('div', { className: 'item-actions' }, [
                iconBtn('↑', 'Monter', () => moveIn(group.items, i, -1, renderSkills)),
                iconBtn('↓', 'Descendre', () => moveIn(group.items, i, 1, renderSkills)),
                iconBtn('✕', 'Supprimer', () => removeFrom(group.items, i, item.name, renderSkills), true),
              ]),
            ]);
          }),
        ),
        h('button', {
          type: 'button',
          className: 'link-btn',
          textContent: '+ Ajouter une compétence',
          onclick: () => {
            group.items.push({ name: '', level: 50 });
            setDirty();
            renderSkills();
          },
        }),
      ]),
    ),
  );
};

const renderProfile = () => {
  const panel = $('[data-panel="profile"]');
  const p = data.profile;
  panel.replaceChildren(
    h('div', { className: 'panel-head' }, [h('h2', { textContent: 'Profil' })]),
    h('article', { className: 'card item' }, [
      h('div', { className: 'grid' }, [
        field('Nom / pseudo', p.name, (v) => (p.name = v), { required: true, maxLength: 60 }),
        field('Rôle', p.role, (v) => (p.role = v), { required: true, maxLength: 120 }),
        field('Accroche', p.tagline, (v) => (p.tagline = v), { multiline: true, rows: 2, maxLength: 240, wide: true }),
        field('Présentation (un paragraphe par ligne vide)', p.about.join('\n\n'), (v) => (p.about = v.split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean)), {
          multiline: true,
          rows: 7,
          wide: true,
        }),
        field('Localisation', p.location, (v) => (p.location = v), { maxLength: 80 }),
        field('E-mail public (optionnel)', p.email, (v) => (p.email = v), { type: 'email' }),
      ]),
      checkbox('Afficher « Disponible pour des missions »', p.available, (v) => (p.available = v)),
    ]),
    h('article', { className: 'card item' }, [
      h('div', { className: 'item-head' }, [h('h3', { textContent: 'Réseaux' })]),
      h(
        'ul',
        { className: 'skill-rows' },
        p.socials.map((s, i) =>
          h('li', { className: 'skill-edit' }, [
            field('Libellé', s.label, (v) => (s.label = v), { required: true, maxLength: 40 }),
            field('URL', s.url, (v) => (s.url = v), { type: 'url' }),
            h('div', { className: 'item-actions' }, [iconBtn('✕', 'Supprimer', () => removeFrom(p.socials, i, s.label, renderProfile), true)]),
          ]),
        ),
      ),
      h('button', {
        type: 'button',
        className: 'link-btn',
        textContent: '+ Ajouter un réseau',
        onclick: () => {
          p.socials.push({ label: '', url: 'https://' });
          setDirty();
          renderProfile();
        },
      }),
    ]),
  );
};

const renderAll = () => {
  renderProjects();
  renderSkills();
  renderProfile();
};

const loadDashboard = async () => {
  data = await request('/admin/api/data');
  setDirty(false);
  renderAll();
  show('authed');
};

const initTabs = () => {
  const tabs = $$('[role="tab"]');
  const select = (tab) => {
    tabs.forEach((t) => {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      $(`#${t.getAttribute('aria-controls')}`).hidden = !on;
    });
  };
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => select(tab));
    tab.addEventListener('keydown', (e) => {
      const delta = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!delta) return;
      const next = tabs[(i + delta + tabs.length) % tabs.length];
      select(next);
      next.focus();
    });
  });
  select(tabs[0]);
};

$('[data-login]').addEventListener('submit', async (e) => {
  e.preventDefault();
  const error = $('[data-login-error]');
  error.textContent = '';
  const input = $('#password');
  try {
    await request('/admin/api/login', { method: 'POST', body: JSON.stringify({ password: input.value }) });
    input.value = '';
    await loadDashboard();
  } catch (err) {
    error.textContent = err.message;
  }
});

$('[data-logout]').addEventListener('click', async () => {
  if (dirty && !confirm('Des modifications ne sont pas enregistrées. Se déconnecter quand même ?')) return;
  await request('/admin/api/logout', { method: 'POST' }).catch(() => {});
  data = null;
  showGuest();
});

$('[data-save]').addEventListener('click', async (e) => {
  const button = e.currentTarget;
  button.disabled = true;
  try {
    const result = await request('/admin/api/data', { method: 'PUT', body: JSON.stringify(data) });
    data = result.data;
    setDirty(false);
    renderAll();
    toast('Enregistré, le site est à jour ✔');
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    button.disabled = false;
  }
});

addEventListener('beforeunload', (e) => {
  if (dirty) e.preventDefault();
});

initTabs();
request('/admin/api/session')
  .then(({ authenticated }) => (authenticated ? loadDashboard() : showGuest()))
  .catch(() => showGuest());
