import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ensureModerator, type ModeratorInput } from '../moderator.js';

export type { ModeratorInput, EnsureModeratorResult } from '../moderator.js';
export { ensureModerator } from '../moderator.js';

function argValue(flag: string): string | undefined {
  const index = process.argv.indexOf(flag);
  if (index === -1) return undefined;
  const value = process.argv[index + 1];
  if (value === undefined || value.startsWith('--')) return undefined;
  return value;
}

export function readModeratorInput(): { input?: ModeratorInput; missing: string[] } {
  const email = argValue('--email') ?? process.env.MODERATOR_EMAIL;
  const password = argValue('--password') ?? process.env.MODERATOR_PASSWORD;
  const name = argValue('--name') ?? process.env.MODERATOR_NAME;

  const missing: string[] = [];
  if (!email) missing.push('email');
  if (!password) missing.push('password');
  if (!name) missing.push('name');
  if (missing.length > 0) return { missing, input: undefined };

  return { missing, input: { email: email!, password: password!, name: name! } };
}

export function main(): number {
  const { input, missing } = readModeratorInput();
  if (!input) {
    console.error(
      `Missing moderator ${missing.join(', ')}. Use --email/--password/--name or MODERATOR_EMAIL/MODERATOR_PASSWORD/MODERATOR_NAME.`,
    );
    return 1;
  }

  const result = ensureModerator(input);
  if (!result.created) {
    console.log(`Moderator ${input.email} already exists — nothing to do.`);
    return 0;
  }

  console.log(`Moderator ${input.email} created (id ${result.id}).`);
  return 0;
}

const invokedDirectly =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (invokedDirectly) {
  process.exit(main());
}
