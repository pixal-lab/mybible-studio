import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

const gitDir = path.resolve(process.cwd(), '.git');

if (existsSync(gitDir)) {
  try {
    execFileSync('git', ['config', 'core.hooksPath', '.githooks'], { stdio: 'ignore' });
  } catch {
    // Ignore if git is unavailable in the current environment
  }
}
