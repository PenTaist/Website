import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const config = {
  root,
  siteUrl: (process.env.SITE_URL || 'https://pentaist.fr').replace(/\/$/, ''),
  host: process.env.HOST || '127.0.0.1',
  port: Number(process.env.PORT || 3000),
  dev: process.env.NODE_ENV !== 'production',
  sessionTtl: 2 * 60 * 60 * 1000,
  paths: {
    data: path.join(root, 'data', 'portfolio.json'),
    backups: path.join(root, 'data', 'backups'),
    admin: path.join(root, 'config', 'admin.json'),
    public: path.join(root, 'public'),
    adminUi: path.join(root, 'admin'),
  },
};
