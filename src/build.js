import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { config } from './config.js';
import { readData } from './lib/store.js';
import { games } from './games.js';
import { layout, siteStyles } from './templates/layout.js';
import { home } from './templates/home.js';
import { gamesHub, notFound } from './templates/games.js';
import { gameDocument } from './templates/game-page.js';
import { bundleScript, createAssets, precompress } from './lib/assets.js';

const personLd = (ctx) => ({
  '@type': 'Person',
  '@id': `${ctx.siteUrl}/#person`,
  name: ctx.data.profile.name,
  jobTitle: ctx.data.profile.role,
  description: ctx.data.profile.tagline,
  url: `${ctx.siteUrl}/`,
  image: `${ctx.siteUrl}/assets/img/avatar-480.jpg`,
  sameAs: ctx.data.profile.socials.map((s) => s.url),
  knowsAbout: ctx.data.skills.flatMap((g) => g.items.map((i) => i.name)),
  ...(ctx.data.profile.location && { address: { '@type': 'PostalAddress', addressCountry: ctx.data.profile.location } }),
});

const websiteLd = (ctx) => ({
  '@type': 'WebSite',
  '@id': `${ctx.siteUrl}/#website`,
  url: `${ctx.siteUrl}/`,
  name: ctx.data.profile.name,
  inLanguage: 'fr-FR',
  publisher: { '@id': `${ctx.siteUrl}/#person` },
});

const breadcrumbLd = (ctx, items) => ({
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, url], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${ctx.siteUrl}${url}` })),
});

const graph = (...nodes) => ({ '@context': 'https://schema.org', '@graph': nodes });

const pages = (ctx) => {
  const { profile, projects } = ctx.data;
  const list = [
    {
      file: 'index.html',
      path: '/',
      priority: '1.0',
      description: `${profile.name}, ${profile.role.toLowerCase()}. ${profile.tagline}`.slice(0, 160),
      ogType: 'profile',
      boot: true,
      body: home(ctx.data),
      preload: [{ href: '/assets/img/avatar-480.webp', as: 'image', type: 'image/webp' }],
      jsonLd: [
        graph(personLd(ctx), websiteLd(ctx), {
          '@type': 'ProfilePage',
          '@id': `${ctx.siteUrl}/#profile`,
          url: `${ctx.siteUrl}/`,
          name: `${profile.name} · ${profile.role}`,
          dateModified: ctx.data.updatedAt,
          inLanguage: 'fr-FR',
          isPartOf: { '@id': `${ctx.siteUrl}/#website` },
          mainEntity: { '@id': `${ctx.siteUrl}/#person` },
          hasPart: {
            '@type': 'ItemList',
            name: 'Projets',
            itemListElement: projects.map((p, i) => ({
              '@type': 'ListItem',
              position: i + 1,
              item: {
                '@type': 'CreativeWork',
                name: p.title,
                description: p.description,
                ...(p.url || p.repo ? { url: p.url || p.repo } : {}),
                ...(p.year && { dateCreated: String(p.year) }),
                keywords: p.tags.join(', '),
                creator: { '@id': `${ctx.siteUrl}/#person` },
              },
            })),
          },
        }),
      ],
    },
    {
      file: 'jeux/index.html',
      path: '/jeux/',
      priority: '0.7',
      section: 'jeux',
      title: 'Mini-jeux',
      description: `${games.length} mini-jeux gratuits jouables dans le navigateur, sur ordinateur, tablette et mobile : ${games.map((g) => g.name).join(', ')}.`,
      body: gamesHub(),
      jsonLd: [
        graph(
          {
            '@type': 'CollectionPage',
            url: `${ctx.siteUrl}/jeux/`,
            name: 'Mini-jeux',
            inLanguage: 'fr-FR',
            isPartOf: { '@id': `${ctx.siteUrl}/#website` },
            mainEntity: {
              '@type': 'ItemList',
              itemListElement: games.map((g, i) => ({ '@type': 'ListItem', position: i + 1, url: `${ctx.siteUrl}/jeux/${g.slug}/`, name: g.name })),
            },
          },
          breadcrumbLd(ctx, [['Accueil', '/'], ['Mini-jeux', '/jeux/']]),
        ),
      ],
    },
    ...games.map((game) => ({
      file: `jeux/${game.slug}/index.html`,
      path: `/jeux/${game.slug}/`,
      priority: '0.5',
      title: `${game.name}, mini-jeu en ligne`,
      description: `Joue à ${game.name} gratuitement dans ton navigateur. ${game.summary}`.slice(0, 160),
      themeColor: game.theme.bg,
      colorScheme: 'dark',
      preload: [{ href: `/assets/fonts/${game.skin.font}.woff2`, as: 'font', type: 'font/woff2' }],
      render: (c, page) => gameDocument(c, page, game),
      jsonLd: [
        graph(
          {
            '@type': 'VideoGame',
            name: game.name,
            description: game.summary,
            url: `${ctx.siteUrl}/jeux/${game.slug}/`,
            genre: game.genre,
            inLanguage: 'fr-FR',
            gamePlatform: 'Navigateur web',
            applicationCategory: 'Game',
            operatingSystem: 'Tous',
            isAccessibleForFree: true,
            author: { '@id': `${ctx.siteUrl}/#person` },
          },
          breadcrumbLd(ctx, [['Accueil', '/'], ['Mini-jeux', '/jeux/'], [game.name, `/jeux/${game.slug}/`]]),
        ),
      ],
    })),
    {
      file: '404.html',
      path: '/404.html',
      title: 'Page introuvable',
      description: "Cette page n'existe pas ou plus.",
      robots: 'noindex, follow',
      body: notFound(),
      sitemap: false,
    },
  ];
  return list;
};

const sitemap = (ctx, list) => {
  const lastmod = ctx.data.updatedAt.slice(0, 10);
  const urls = list
    .filter((p) => p.sitemap !== false)
    .map((p) => `  <url><loc>${ctx.siteUrl}${p.path}</loc><lastmod>${lastmod}</lastmod><priority>${p.priority}</priority></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
};

const llms = (ctx) => {
  const { profile, skills, projects } = ctx.data;
  return [
    `# ${profile.name}`,
    '',
    `> ${profile.role}. ${profile.tagline}`,
    '',
    ...profile.about,
    '',
    '## Compétences',
    ...skills.map((g) => `- ${g.category} : ${g.items.map((i) => i.name).join(', ')}`),
    '',
    '## Projets',
    ...projects.map((p) => `- [${p.title}](${p.url || p.repo || `${ctx.siteUrl}/#projets`}) (${p.status === 'active' ? 'actif' : 'inactif'}) : ${p.description}`),
    '',
    '## Pages',
    `- [Accueil](${ctx.siteUrl}/)`,
    `- [Mini-jeux](${ctx.siteUrl}/jeux/)`,
    '',
  ].join('\n');
};

const compactHtml = (content) => content.replace(/\n[ \t]+/g, '\n').replace(/\n{2,}/g, '\n');

const write = async (file, content) => {
  const target = path.join(config.paths.public, file);
  await fs.mkdir(path.dirname(target), { recursive: true });
  const tmp = `${target}.tmp`;
  await fs.writeFile(tmp, file.endsWith('.html') ? compactHtml(content) : content);
  await fs.rename(tmp, target);
};

export const build = async (data) => {
  await Promise.all([
    bundleScript(config.paths.public, '/assets/js/site.js', '/assets/js/main.js'),
    ...games.map(({ slug }) => bundleScript(config.paths.public, `/assets/games/${slug}/game.js`, `/assets/games/${slug}/main.js`)),
  ]);
  const assets = await createAssets(config.paths.public);
  await assets.bundle('/assets/css/site.css', siteStyles);
  const ctx = {
    data: data ?? (await readData()),
    siteUrl: config.siteUrl,
    asset: assets.url,
  };
  const list = pages(ctx);
  await Promise.all([
    ...list.map((page) => write(page.file, (page.render ?? layout)(ctx, page))),
    write('sitemap.xml', sitemap(ctx, list)),
    write('llms.txt', llms(ctx)),
  ]);
  await precompress(config.paths.public);
  return list.length;
};

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const count = await build();
  console.log(`✔ ${count} pages générées dans ${config.paths.public}`);
}
