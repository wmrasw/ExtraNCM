const q = process.argv[2];
const url = "https://api.github.com/search/repositories?q=" + encodeURIComponent(q) + "&sort=stars&order=desc&per_page=12";
const r = await fetch(url, { headers: { "Accept": "application/vnd.github+json", "User-Agent": "ncm-research" } });
const j = await r.json();
console.log("total:", j.total_count, j.message || "");
for (const x of (j.items||[])) console.log(`${x.full_name} | ★${x.stargazers_count} | pushed ${x.pushed_at} | archived=${x.archived} | ${(x.description||"").slice(0,140)}`);
