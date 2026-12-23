import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config.js';

const MAX_BACKUPS = 20;

export class ValidationError extends Error {}

const fail = (message) => {
  throw new ValidationError(message);
};

const text = (value, field, max, { required = false } = {}) => {
  const str = typeof value === 'string' ? value.trim() : '';
  if (required && !str) fail(`Le champ « ${field} » est requis.`);
  if (str.length > max) fail(`Le champ « ${field} » dépasse ${max} caractères.`);
  return str;
};

const url = (value, field) => {
  const str = text(value, field, 500);
  if (!str) return '';
  let parsed;
  try {
    parsed = new URL(str);
  } catch {
    fail(`L'URL « ${field} » est invalide.`);
  }
  if (!['https:', 'http:', 'mailto:'].includes(parsed.protocol)) fail(`L'URL « ${field} » doit être en http(s).`);
  return parsed.href;
};

const list = (value, field, max) => {
  if (!Array.isArray(value)) fail(`« ${field} » doit être une liste.`);
  if (value.length > max) fail(`« ${field} » contient trop d'éléments (max ${max}).`);
  return value;
};

const slugify = (str) =>
  str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);

export const validate = (input) => {
  if (!input || typeof input !== 'object') fail('Données invalides.');
  const p = input.profile ?? {};

  const profile = {
    name: text(p.name, 'Nom', 60, { required: true }),
    role: text(p.role, 'Rôle', 120, { required: true }),
    tagline: text(p.tagline, 'Accroche', 240),
    about: list(p.about ?? [], 'Présentation', 10).map((s, i) => text(s, `Paragraphe ${i + 1}`, 800)).filter(Boolean),
    location: text(p.location, 'Localisation', 80),
    available: Boolean(p.available),
    email: text(p.email, 'E-mail', 120),
    socials: list(p.socials ?? [], 'Réseaux', 12).map((s, i) => ({
      label: text(s?.label, `Réseau ${i + 1}`, 40, { required: true }),
      url: url(s?.url, `Réseau ${i + 1}`),
    })),
  };
  if (profile.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email)) fail("L'e-mail est invalide.");

  const skills = list(input.skills ?? [], 'Compétences', 20).map((group, g) => ({
    category: text(group?.category, `Catégorie ${g + 1}`, 60, { required: true }),
    items: list(group?.items ?? [], `Catégorie ${g + 1}`, 40).map((item, i) => {
      const level = Math.round(Number(item?.level));
      if (!Number.isFinite(level) || level < 0 || level > 100) fail(`Niveau invalide (catégorie ${g + 1}, ligne ${i + 1}).`);
      return { name: text(item?.name, `Compétence ${i + 1}`, 60, { required: true }), level };
    }),
  }));

  const ids = new Set();
  const projects = list(input.projects ?? [], 'Projets', 100).map((proj, i) => {
    const title = text(proj?.title, `Titre du projet ${i + 1}`, 80, { required: true });
    let id = slugify(text(proj?.id, 'Identifiant', 60) || title) || `projet-${i + 1}`;
    while (ids.has(id)) id = `${id}-${i + 1}`;
    ids.add(id);
    const year = proj?.year === '' || proj?.year == null ? null : Number(proj.year);
    if (year !== null && (!Number.isInteger(year) || year < 1990 || year > 2100)) fail(`Année invalide (projet ${title}).`);
    return {
      id,
      title,
      description: text(proj?.description, `Description (${title})`, 600),
      tags: list(proj?.tags ?? [], `Tags (${title})`, 10).map((t) => text(t, 'Tag', 30)).filter(Boolean),
      status: proj?.status === 'inactive' ? 'inactive' : 'active',
      year,
      url: url(proj?.url, `Lien (${title})`),
      repo: url(proj?.repo, `Dépôt (${title})`),
      featured: Boolean(proj?.featured),
    };
  });

  return { profile, skills, projects, updatedAt: new Date().toISOString() };
};

export const readData = async () => JSON.parse(await fs.readFile(config.paths.data, 'utf8'));

export const writeData = async (input) => {
  const data = validate(input);
  await fs.mkdir(config.paths.backups, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  await fs.copyFile(config.paths.data, path.join(config.paths.backups, `portfolio-${stamp}.json`)).catch(() => {});

  const backups = (await fs.readdir(config.paths.backups)).filter((f) => f.endsWith('.json')).sort();
  await Promise.all(backups.slice(0, -MAX_BACKUPS).map((f) => fs.unlink(path.join(config.paths.backups, f))));

  const tmp = `${config.paths.data}.${process.pid}.tmp`;
  await fs.writeFile(tmp, `${JSON.stringify(data, null, 2)}\n`, { mode: 0o640 });
  await fs.rename(tmp, config.paths.data);
  return data;
};
