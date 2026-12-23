import fs from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline';
import { config } from '../src/config.js';
import { hashPassword } from '../src/lib/auth.js';

const ask = (question) =>
  new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (str) => rl.output.write(str.startsWith(question) ? str : '');
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write('\n');
      resolve(answer);
    });
  });

const password = process.env.ADMIN_PASSWORD ?? (await ask('Nouveau mot de passe admin : '));
if (password.length < 12) {
  console.error('✘ 12 caractères minimum.');
  process.exit(1);
}
if (!process.env.ADMIN_PASSWORD && (await ask('Confirmer : ')) !== password) {
  console.error('✘ Les mots de passe ne correspondent pas.');
  process.exit(1);
}

await fs.mkdir(path.dirname(config.paths.admin), { recursive: true });
await fs.writeFile(config.paths.admin, `${JSON.stringify({ passwordHash: await hashPassword(password) }, null, 2)}\n`, { mode: 0o600 });
console.log(`✔ Mot de passe enregistré dans ${path.relative(process.cwd(), config.paths.admin)}`);
