import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const CARDS_DIR = path.join(__dirname, "cards");
const PORT = Number(process.env.PORT || 4173);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".svg": "image/svg+xml; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
};

function buildPage(config, mode) {
  const isDark = mode === "dark";
  const suffix = isDark ? "dark" : "light";
  const pageBg = isDark ? "#0d1117" : "#ffffff";
  const chromeBg = isDark ? "#161b22" : "#f6f8fa";
  const chromeBorder = isDark ? "#30363d" : "#d0d7de";
  const text = isDark ? "#e6edf3" : "#1f2328";
  const muted = isDark ? "#8b949e" : "#656d76";

  const cards = (theme) => `
    <div class="stack">
      <div class="row">
        <img src="/profile/cards/header-${theme}.svg" alt="${config.fullName} header" width="100%" />
      </div>
      <div class="row">
        <img src="/profile/cards/about-${theme}.svg" alt="About git log" width="100%" />
      </div>
      <div class="row">
        <img src="/profile/cards/stack-${theme}.svg" alt="Tech stack" width="100%" />
      </div>
      <div class="row pair">
        <img src="/profile/cards/stats-${theme}.svg" alt="GitHub stats" width="49%" />
        <img src="/profile/cards/languages-${theme}.svg" alt="Languages" width="49%" />
      </div>
      <div class="row">
        <img src="/profile/cards/streak-${theme}.svg" alt="Contribution streak" width="100%" />
      </div>
      <div class="row">
        <img src="/profile/cards/projects-heading-${theme}.svg" alt="Projects" width="100%" />
      </div>
      <div class="row pair">
        <a href="${config.projects[0]?.url || "#"}" target="_blank" rel="noopener"><img src="/profile/cards/project-1-${theme}.svg" alt="${config.projects[0]?.name || "Project 1"}" width="100%" /></a>
        <a href="${config.projects[1]?.url || "#"}" target="_blank" rel="noopener"><img src="/profile/cards/project-2-${theme}.svg" alt="${config.projects[1]?.name || "Project 2"}" width="100%" /></a>
      </div>
      <div class="row pair">
        <a href="${config.projects[2]?.url || "#"}" target="_blank" rel="noopener"><img src="/profile/cards/project-3-${theme}.svg" alt="${config.projects[2]?.name || "Project 3"}" width="100%" /></a>
        <a href="${config.projects[3]?.url || "#"}" target="_blank" rel="noopener"><img src="/profile/cards/project-4-${theme}.svg" alt="${config.projects[3]?.name || "Project 4"}" width="100%" /></a>
      </div>
      <div class="row quad">
        ${config.links
          .slice(0, 4)
          .map(
            (link, idx) =>
              `<a href="${link.url}" target="_blank" rel="noopener"><img src="/profile/cards/link-${idx + 1}-${theme}.svg" alt="${link.label}" width="100%" /></a>`
          )
          .join("\n        ")}
      </div>
      <div class="row">
        <img src="/profile/cards/footer-${theme}.svg" alt="git push footer" width="100%" />
      </div>
    </div>
  `;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${config.username} — Profile Cards Preview</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px 16px 64px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
      background: ${pageBg};
      color: ${text};
    }
    .bar {
      max-width: 1840px;
      margin: 0 auto 20px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 12px 16px;
      border-radius: 8px;
      background: ${chromeBg};
      border: 1px solid ${chromeBorder};
    }
    .bar h1 { font-size: 15px; margin: 0; font-weight: 600; }
    .bar .meta { font-size: 12px; color: ${muted}; }
    .tabs { display: flex; gap: 8px; }
    .tabs a {
      text-decoration: none;
      font-size: 12px;
      font-weight: 600;
      color: ${text};
      padding: 6px 12px;
      border-radius: 6px;
      border: 1px solid ${chromeBorder};
      background: ${pageBg};
    }
    .tabs a.active {
      border-color: #E1141A;
      color: #E1141A;
    }
    .grid {
      max-width: ${mode === "both" ? "1840px" : "930px"};
      margin: 0 auto;
      display: grid;
      grid-template-columns: ${mode === "both" ? "repeat(auto-fit, minmax(760px, 1fr))" : "1fr"};
      gap: 24px;
    }
    .panel {
      border: 1px solid var(--border);
      border-radius: 6px;
      overflow: hidden;
      background: var(--bg);
    }
    .panel-head {
      padding: 10px 16px;
      font-size: 12px;
      font-weight: 600;
      color: var(--muted);
      border-bottom: 1px solid var(--border);
      background: var(--head);
      display: flex;
      justify-content: space-between;
    }
    .readme {
      max-width: 896px;
      margin: 0 auto;
      padding: 24px;
    }
    .stack {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .row { width: 100%; }
    .row img { display: block; height: auto; }
    .row.pair {
      display: flex;
      justify-content: space-between;
      align-items: stretch;
      gap: 2%;
    }
    .row.pair > a { width: 49%; display: block; }
    .row.pair > img { width: 49%; }
    .row.quad {
      display: flex;
      justify-content: space-between;
      align-items: stretch;
      gap: 2.66%;
    }
    .row.quad > a { width: 23%; display: block; }
    .light-panel {
      --bg: #ffffff;
      --head: #f6f8fa;
      --border: #d0d7de;
      --muted: #656d76;
    }
    .dark-panel {
      --bg: #0d1117;
      --head: #161b22;
      --border: #30363d;
      --muted: #8b949e;
    }
  </style>
</head>
<body>
  <div class="bar">
    <div>
      <h1>${config.username}/${config.username} — Profile README Preview</h1>
      <div class="meta">GitHub README width (~896px) · pure SVG + CSS keyframes · embedded JetBrains Mono subsets</div>
    </div>
    <div class="tabs">
      <a href="/?mode=both" class="${mode === "both" ? "active" : ""}">Side by side</a>
      <a href="/?mode=light" class="${mode === "light" ? "active" : ""}">Light</a>
      <a href="/?mode=dark" class="${mode === "dark" ? "active" : ""}">Dark</a>
    </div>
  </div>
  <div class="grid">
    ${
      mode !== "dark"
        ? `<section class="panel light-panel">
            <div class="panel-head"><span>README.md — Light mode</span><span>${config.username}</span></div>
            <div class="readme">${cards("light")}</div>
          </section>`
        : ""
    }
    ${
      mode !== "light"
        ? `<section class="panel dark-panel">
            <div class="panel-head"><span>README.md — Dark mode</span><span>${config.username}</span></div>
            <div class="readme">${cards("dark")}</div>
          </section>`
        : ""
    }
  </div>
</body>
</html>`;
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://127.0.0.1:${PORT}`);
    if (url.pathname === "/" || url.pathname === "/index.html") {
      const config = JSON.parse(
        await fs.readFile(path.join(__dirname, "config.json"), "utf8")
      );
      const mode = ["light", "dark", "both"].includes(url.searchParams.get("mode"))
        ? url.searchParams.get("mode")
        : "both";
      const html = buildPage(config, mode);
      res.writeHead(200, { "Content-Type": MIME[".html"] });
      res.end(html);
      return;
    }

    if (url.pathname.startsWith("/profile/cards/")) {
      const fileName = path.basename(url.pathname);
      const filePath = path.join(CARDS_DIR, fileName);
      const data = await fs.readFile(filePath);
      const ext = path.extname(fileName);
      res.writeHead(200, {
        "Content-Type": MIME[ext] || "application/octet-stream",
        "Cache-Control": "no-cache",
      });
      res.end(data);
      return;
    }

    res.writeHead(404);
    res.end("Not found");
  } catch (err) {
    res.writeHead(500);
    res.end(String(err));
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Preview server running at http://127.0.0.1:${PORT}`);
});
