import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = path.join(__dirname, "config.json");
const OUT_DIR = path.join(__dirname, "data");
const OUT_PATH = path.join(OUT_DIR, "github.json");

const TOKEN = process.env.GITHUB_TOKEN;

if (!TOKEN) {
  console.log(
    "GITHUB_TOKEN is not set. Skipping GitHub GraphQL fetch (renderer will use sample data if no cached data exists)."
  );
  process.exit(0);
}

const config = JSON.parse(await fs.readFile(CONFIG_PATH, "utf8"));
const login = config.username;

if (!login) {
  console.error("Missing 'username' in profile/config.json");
  process.exit(1);
}

const GRAPHQL_URL = "https://api.github.com/graphql";

async function graphql(query, variables) {
  const res = await fetch(GRAPHQL_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      "Content-Type": "application/json",
      "User-Agent": "giri-profile-cards/1.0",
    },
    body: JSON.stringify({ query, variables }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`GitHub GraphQL HTTP ${res.status}: ${text}`);
  }

  const json = await res.json();
  if (json.errors && json.errors.length > 0) {
    throw new Error(`GitHub GraphQL error: ${JSON.stringify(json.errors)}`);
  }
  return json.data;
}

const MAIN_QUERY = `
  query($login: String!, $after: String) {
    user(login: $login) {
      login
      name
      avatarUrl
      followers { totalCount }
      following { totalCount }
      pullRequests(states: [OPEN, CLOSED, MERGED]) { totalCount }
      issues(states: [OPEN, CLOSED]) { totalCount }
      contributionsCollection {
        totalCommitContributions
        totalPullRequestContributions
        totalIssueContributions
        totalRepositoryContributions
        restrictedContributionsCount
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
              contributionLevel
            }
          }
        }
      }
      repositories(
        first: 100
        after: $after
        ownerAffiliations: OWNER
        isFork: false
        orderBy: { field: STARGAZERS, direction: DESC }
      ) {
        totalCount
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          name
          isPrivate
          stargazerCount
          forkCount
          languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
            edges {
              size
              node {
                name
                color
              }
            }
          }
        }
      }
    }
  }
`;

const REPOS_QUERY = `
  query($login: String!, $after: String) {
    user(login: $login) {
      repositories(
        first: 100
        after: $after
        ownerAffiliations: OWNER
        isFork: false
        orderBy: { field: STARGAZERS, direction: DESC }
      ) {
        totalCount
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          name
          isPrivate
          stargazerCount
          forkCount
          languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
            edges {
              size
              node {
                name
                color
              }
            }
          }
        }
      }
    }
  }
`;

function computeStreaks(days) {
  let longest = 0;
  let longestStart = null;
  let longestEnd = null;
  let run = 0;
  let runStart = null;

  for (const d of days) {
    if (d.count > 0) {
      if (run === 0) runStart = d.date;
      run += 1;
      if (run >= longest) {
        longest = run;
        longestStart = runStart;
        longestEnd = d.date;
      }
    } else {
      run = 0;
      runStart = null;
    }
  }

  let current = 0;
  let currentStart = null;
  let currentEnd = null;
  // Allow today to have 0 contributions without breaking an active streak ending yesterday.
  let i = days.length - 1;
  if (i >= 0 && days[i].count === 0) {
    i -= 1;
  }
  while (i >= 0 && days[i].count > 0) {
    if (current === 0) currentEnd = days[i].date;
    currentStart = days[i].date;
    current += 1;
    i -= 1;
  }

  return {
    longest: {
      length: longest,
      start: longestStart,
      end: longestEnd,
    },
    current: {
      length: current,
      start: currentStart,
      end: currentEnd,
    },
  };
}

function levelToNum(level) {
  switch (level) {
    case "FIRST_QUARTILE":
      return 1;
    case "SECOND_QUARTILE":
      return 2;
    case "THIRD_QUARTILE":
      return 3;
    case "FOURTH_QUARTILE":
      return 4;
    default:
      return 0;
  }
}

async function run() {
  const first = await graphql(MAIN_QUERY, { login, after: null });
  const user = first.user;
  if (!user) {
    throw new Error(`GitHub user '${login}' not found.`);
  }

  const publicRepos = [];
  let totalReposCount = 0;
  let pageInfo = user.repositories.pageInfo;
  totalReposCount = user.repositories.totalCount;
  for (const node of user.repositories.nodes) {
    if (node && !node.isPrivate) publicRepos.push(node);
  }

  while (pageInfo.hasNextPage) {
    const next = await graphql(REPOS_QUERY, {
      login,
      after: pageInfo.endCursor,
    });
    const repos = next.user.repositories;
    for (const node of repos.nodes) {
      if (node && !node.isPrivate) publicRepos.push(node);
    }
    pageInfo = repos.pageInfo;
  }

  let stars = 0;
  const langTotals = new Map();
  for (const repo of publicRepos) {
    stars += repo.stargazerCount || 0;
    for (const edge of repo.languages?.edges || []) {
      const name = edge.node?.name;
      if (!name) continue;
      const prev = langTotals.get(name) || {
        name,
        size: 0,
        color: edge.node.color || "#888888",
      };
      prev.size += edge.size || 0;
      langTotals.set(name, prev);
    }
  }

  const totalLangSize = Array.from(langTotals.values()).reduce(
    (sum, l) => sum + l.size,
    0
  );
  const languages = Array.from(langTotals.values())
    .sort((a, b) => b.size - a.size)
    .map((l) => ({
      name: l.name,
      size: l.size,
      color: l.color,
      pct: totalLangSize > 0 ? (l.size / totalLangSize) * 100 : 0,
    }));

  const cc = user.contributionsCollection;
  const days = [];
  const weeks = cc.contributionCalendar.weeks.map((week) =>
    week.contributionDays.map((day) => {
      const item = {
        date: day.date,
        count: day.contributionCount,
        level: levelToNum(day.contributionLevel),
      };
      days.push(item);
      return item;
    })
  );

  const streaks = computeStreaks(days);

  const payload = {
    source: "github-graphql",
    sample: false,
    fetchedAt: new Date().toISOString(),
    user: {
      login: user.login,
      name: user.name,
      avatarUrl: user.avatarUrl,
      followers: user.followers.totalCount,
      following: user.following.totalCount,
    },
    stats: {
      commits: cc.totalCommitContributions,
      prs: Math.max(
        user.pullRequests.totalCount,
        cc.totalPullRequestContributions
      ),
      issues: Math.max(user.issues.totalCount, cc.totalIssueContributions),
      stars,
      repos: publicRepos.length,
      totalReposIncludingPrivate: totalReposCount,
      followers: user.followers.totalCount,
    },
    languages,
    calendar: {
      totalContributions: cc.contributionCalendar.totalContributions,
      weeks,
      days,
      streaks,
    },
  };

  await fs.mkdir(OUT_DIR, { recursive: true });
  await fs.writeFile(OUT_PATH, JSON.stringify(payload, null, 2) + "\n", "utf8");
  console.log(
    `Saved GitHub data for @${login} to profile/data/github.json (${payload.stats.commits} commits, ${payload.stats.repos} public repos, ${payload.stats.stars} stars).`
  );
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
