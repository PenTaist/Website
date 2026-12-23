const pressGroup = (group, button) =>
  group.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === button)));

export const initProjectFilters = () => {
  const group = document.querySelector('[data-filters]');
  if (!group) return;
  const cards = document.querySelectorAll('[data-track] [data-status]');
  const empty = document.querySelector('[data-empty]');
  group.addEventListener('click', (e) => {
    const button = e.target.closest('[data-filter]');
    if (!button) return;
    pressGroup(group, button);
    let visible = 0;
    cards.forEach((card) => {
      card.hidden = !(button.dataset.filter === 'all' || card.dataset.status === button.dataset.filter);
      if (!card.hidden) visible += 1;
    });
    empty.hidden = visible > 0;
    document.dispatchEvent(new CustomEvent('projectsfiltered'));
  });
};

export const initHtop = () => {
  const htop = document.querySelector('[data-htop]');
  if (!htop) return;
  const group = htop.querySelector('[data-htop-filters]');
  const rows = htop.querySelectorAll('tbody tr');
  const buttons = [...group.querySelectorAll('button')];

  const select = (button) => {
    pressGroup(group, button);
    rows.forEach((row) => (row.hidden = !(button.dataset.cat === 'all' || row.dataset.cat === button.dataset.cat)));
  };
  group.addEventListener('click', (e) => {
    const button = e.target.closest('[data-cat]');
    if (button) select(button);
  });

  addEventListener('keydown', (e) => {
    const n = /^F(\d)$/.exec(e.key)?.[1];
    if (!n || !buttons[n - 1]) return;
    const r = htop.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) return;
    e.preventDefault();
    select(buttons[n - 1]);
  });
};
