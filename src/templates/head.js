import { html, jsonLd } from '../lib/html.js';

export const pageTitle = (ctx, page) =>
  page.title ? `${page.title} · ${ctx.data.profile.name}` : `${ctx.data.profile.name} · ${ctx.data.profile.role}`;

export const head = (ctx, page) => {
  const url = `${ctx.siteUrl}${page.path}`;
  const title = pageTitle(ctx, page);
  const image = `${ctx.siteUrl}${page.image ?? '/assets/img/og-image.jpg'}`;
  const theme = page.themeColor ?? '#0e0b0a';

  return html`
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>${title}</title>
  <meta name="description" content="${page.description}">
  <meta name="author" content="${ctx.data.profile.name}">
  <meta name="robots" content="${page.robots ?? 'index, follow, max-image-preview:large, max-snippet:-1'}">
  <link rel="canonical" href="${url}">
  <link rel="alternate" hreflang="fr" href="${url}">
  <meta name="color-scheme" content="${page.colorScheme ?? 'dark light'}">
  <meta name="theme-color" content="${theme}">
  <meta property="og:type" content="${page.ogType ?? 'website'}">
  <meta property="og:site_name" content="${ctx.data.profile.name}">
  <meta property="og:locale" content="fr_FR">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${page.description}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${image}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${ctx.data.profile.name}, ${ctx.data.profile.role}">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48">
  <link rel="icon" href="/assets/img/favicon-96.png" type="image/png" sizes="96x96">
  <link rel="apple-touch-icon" href="/assets/img/apple-touch-icon.png">
  <link rel="manifest" href="/manifest.webmanifest">
  ${page.render ? '' : html`<link rel="preload" href="/assets/fonts/space-grotesk.woff2" as="font" type="font/woff2" crossorigin>`}
  ${(page.preload ?? []).map((p) => (p.as === 'font' ? html`<link rel="preload" href="${p.href}" as="font" type="${p.type}" crossorigin>` : html`<link rel="preload" href="${p.href}" as="${p.as}" type="${p.type}" fetchpriority="high">`))}
  ${(page.jsonLd ?? []).map(jsonLd)}`;
};
