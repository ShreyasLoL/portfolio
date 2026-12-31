// Fetches the past year's GitHub contribution calendar via GraphQL,
// writes data/contributions.json in the exact shape contributions.js expects,
// and updates the static fallback total in index.html.
//
// Usage:
//   GITHUB_TOKEN=<token> node scripts/fetch-contributions.mjs
// Optional:
//   GITHUB_USERNAME=ShreyasLoL

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const username = process.env.GITHUB_USERNAME || 'ShreyasLoL';
const token = process.env.GITHUB_TOKEN;

if (!token) {
  console.error('Error: GITHUB_TOKEN environment variable is required.');
  process.exit(1);
}

const query = `
  query($login: String!) {
    user(login: $login) {
      contributionsCollection {
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
              contributionLevel
              weekday
            }
          }
        }
      }
    }
  }
`;

const LEVEL_MAP = {
  NONE: 0,
  FIRST_QUARTILE: 1,
  SECOND_QUARTILE: 2,
  THIRD_QUARTILE: 3,
  FOURTH_QUARTILE: 4,
};

const res = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    'User-Agent': 'portfolio-contributions-updater',
  },
  body: JSON.stringify({ query, variables: { login: username } }),
});

if (!res.ok) {
  const body = await res.text();
  console.error(`GitHub GraphQL request failed (${res.status}): ${body}`);
  process.exit(1);
}

const json = await res.json();
if (json.errors?.length) {
  console.error('GitHub GraphQL errors:', JSON.stringify(json.errors, null, 2));
  process.exit(1);
}

const calendar = json?.data?.user?.contributionsCollection?.contributionCalendar;
if (!calendar || !Array.isArray(calendar.weeks) || !calendar.weeks.length) {
  console.error('Unexpected GraphQL response shape.');
  process.exit(1);
}

const weeks = calendar.weeks.map((week) => ({
  contributionDays: (week.contributionDays || []).map((day) => ({
    date: day.date,
    contributionCount: Number(day.contributionCount) || 0,
    weekday: Number(day.weekday),
    level: LEVEL_MAP[day.contributionLevel] ?? 0,
  })),
}));

const lastWeek = weeks[weeks.length - 1];
const lastDay = lastWeek?.contributionDays?.[lastWeek.contributionDays.length - 1];
const snapshotDate = lastDay?.date || new Date().toISOString().slice(0, 10);
const totalContributions = Number(calendar.totalContributions) || 0;

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outPath = join(root, 'data', 'contributions.json');
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(
  outPath,
  JSON.stringify({ totalContributions, snapshotDate, weeks }, null, 2) + '\n',
  'utf8'
);

const indexPath = join(root, 'index.html');
const indexHtml = readFileSync(indexPath, 'utf8');
const formattedTotal = totalContributions.toLocaleString('en-US');
const unit = totalContributions === 1 ? 'contribution' : 'contributions';
const updatedHtml = indexHtml.replace(
  /<span class="contrib-total">(?:<span class="contrib-total-num">[^<]*<\/span>[^<]*|[^<]*)<\/span>/,
  `<span class="contrib-total"><span class="contrib-total-num">${formattedTotal}</span> ${unit} in the last year</span>`
);
if (updatedHtml !== indexHtml) {
  writeFileSync(indexPath, updatedHtml, 'utf8');
}

console.log(`Updated ${outPath}: ${weeks.length} weeks, ${totalContributions} contributions (snapshot ${snapshotDate}).`);
