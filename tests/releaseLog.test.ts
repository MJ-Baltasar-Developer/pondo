// @vitest-environment jsdom
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const read = (path: string) => readFileSync(path, 'utf8');
const { version } = JSON.parse(read('package.json')) as { version: string };
const page = new DOMParser().parseFromString(read('landing/index.html'), 'text/html');
const entries = [...page.querySelectorAll('[data-version]')];
const versions = entries.map((e) => e.getAttribute('data-version')!);

it('the version being released is the newest entry in the log, and says what it adds', () => {
  expect(versions[0]).toBe(version);
  expect(entries[0].textContent).toContain(`Version ${version}`);
  expect(entries[0].querySelectorAll('li').length).toBeGreaterThan(0);
  expect(page.querySelector('.ver')?.textContent).toContain(`Version ${version}.`);
});

it('the release has the same name and its own notes', () => {
  const workflow = read('.github/workflows/release-apps.yml');
  expect(workflow).toContain(`name: Pondo ${version}\n`.trimEnd());
  expect(workflow).toContain(`body_path: docs/release-notes-${version}.md`);
  expect(existsSync(`docs/release-notes-${version}.md`)).toBe(true);
  expect(JSON.parse(read('package-lock.json')).version).toBe(version);
});

it('every earlier release is in the log once, newest first', () => {
  const noted = readdirSync('docs').flatMap((name) => /^release-notes-(.+)\.md$/.exec(name)?.[1] ?? []);
  const newestFirst = (a: string, b: string) => b.localeCompare(a, 'en', { numeric: true });
  expect(versions).toEqual([...noted, '1.0'].sort(newestFirst));
  for (const entry of entries) expect(entry.querySelectorAll('li').length, entry.getAttribute('data-version')!).toBeGreaterThan(0);
});

it('links inside the page and pictures lead somewhere', () => {
  for (const a of page.querySelectorAll('a[href^="#"]')) expect(page.querySelector(a.getAttribute('href')!), a.outerHTML).not.toBeNull();
  for (const img of page.querySelectorAll('img')) expect(existsSync(`landing/${img.getAttribute('src')}`), img.outerHTML).toBe(true);
});
