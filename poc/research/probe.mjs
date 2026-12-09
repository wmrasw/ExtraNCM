const mode = process.argv[2];
const arg = process.argv[3];
const H = { "Accept": "application/vnd.github+json", "User-Agent": "ncm-research" };
async function get(u){ const r = await fetch(u, { headers: H }); return r.json(); }
function line(r){ return `${r.full_name} ★${r.stargazers_count} pushed ${(r.pushed_at||"").slice(0,10)} archived=${r.archived} | ${(r.description||"").slice(0,110)}`; }
if (mode === "org") {
  const j = await get("https://api.github.com/orgs/BetterNCM/repos?per_page=100&sort=pushed");
  for (const r of j) console.log(line(r));
} else if (mode === "search") {
  const j = await get("https://api.github.com/search/repositories?q=" + encodeURIComponent(arg) + "&sort=updated&order=desc&per_page=20");
  console.log("total:", j.total_count, j.message || "");
  for (const r of (j.items||[])) console.log(line(r));
} else if (mode === "repo") {
  const j = await get("https://api.github.com/repos/" + arg);
  console.log(JSON.stringify({full_name:j.full_name, stars:j.stargazers_count, pushed:j.pushed_at, archived:j.archived, fork:j.fork, parent:j.parent?.full_name, desc:j.description, branches:j.default_branch, homepage:j.homepage}));
}