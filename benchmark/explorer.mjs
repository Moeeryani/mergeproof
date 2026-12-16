import { readFileSync, writeFileSync } from "node:fs";
const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");
const lines = (file) => read(file).trim().split("\n").map(JSON.parse);
const rows = [];
for (const { project, rows: entries } of lines("bench/history.jsonl")) {
  for (const [id, verdict, conflicts, gaps, skip, rules] of entries)
    rows.push([
      "History · α1",
      project,
      id,
      verdict === "error" ? "Unsupported" : verdict,
      verdict === "error" ? conflicts : rules.join(", ") || "—",
      gaps ?? 1,
    ]);
}
const pins = JSON.parse(read("registry/cases.json"));
for (const row of lines("registry/replay.jsonl")) {
  const p = pins[row.i];
  rows.push([
    "Registry · α2",
    "ethereum-lists/chains",
    p.source,
    p.expected.length ? "Duplicate" : "Control",
    "vs " + p.target.slice(0, 10) + " · " + p.expected.length + " field pairs",
    row.gaps,
  ]);
}
for (const r of lines("frameworks/results.jsonl"))
  rows.push([
    "Frameworks · α3",
    r.project,
    r.commit,
    r.kind,
    r.findings.map((x) => x[0]).join(", ") || "—",
    r.gaps.length,
  ]);
const fixes = JSON.parse(read("frameworks/repairs.json"));
for (const r of lines("frameworks/repair-results.jsonl")) {
  const p = fixes.find((x) => x.broken === r.commit);
  rows.push([
    "Repairs · α3",
    p.project,
    p.broken,
    "Fixed",
    p.rule + " → " + p.fix.slice(0, 10),
    r.gaps.length,
  ]);
}
const data = JSON.stringify(rows).replaceAll("<", "\\u003c");
const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MergeProof • Evidence explorer</title>
<style>*{box-sizing:border-box}body{margin:auto;max-width:1180px;padding:5vw 4vw;background:#091a22;color:#e7f5f7;font:16px/1.55 system-ui}header,a,strong{color:#79e7c7}h1{font-size:clamp(34px,5vw,58px);line-height:1.1;letter-spacing:-.04em;margin:.5em 0}p{color:#b2cbd1;max-width:80ch}nav,footer{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin:26px 0}input,select,button{font:inherit;background:#142e39;color:inherit;padding:9px 14px;border:1px solid #3b636a;border-radius:6px;max-width:100%}input{flex:1}button{cursor:pointer}button:disabled{opacity:.4}div{overflow:auto}table{border-collapse:collapse;width:100%;font-size:14px;text-align:left}th,td{padding:12px;border-bottom:1px solid #26414a}th{color:#abc9d3}td:nth-child(5){max-width:290px;overflow-wrap:anywhere}td:nth-child(4){color:#ffbd80}output{margin-left:auto}tr:hover{background:#132c34}</style>
<header>⑂ &nbsp; MERGEPROOF &nbsp; / &nbsp; 0.3</header><h1>Evidence explorer</h1>
<p>Search pinned Git comparisons by project, revision or rule. Each dataset has its own scope. A history verdict still needs review. Registry controls test name uniqueness only. Repair rows link recorded failures to verified fixes.</p>
<nav><select aria-label="Dataset"><option value="">All datasets</option></select><input type="search" aria-label="Search" placeholder="Project, SHA or rule"><label><input type="checkbox"> Evidence gaps</label></nav>
<div><table><thead><tr><th>Dataset</th><th>Project</th><th>Revision</th><th>Result</th><th>Evidence</th><th>Gaps</th></tr></thead><tbody></tbody></table></div>
<footer><button id="prev">Previous</button><button id="next">Next</button><output aria-live="polite"></output></footer>
<script type="application/json" id="rows">${data}</script>
<script>
const rows=JSON.parse(document.getElementById('rows').textContent),q=s=>document.querySelector(s),set=q('select'),term=q('[type=search]'),gaps=q('[type=checkbox]'),body=q('tbody')
for(const name of new Set(rows.map(x=>x[0])))set.add(new Option(name,name))
let page=0
function draw(){
 const selected=rows.filter(r=>(!set.value||set.value===r[0])&&(!gaps.checked||r[5])&&r.join(' ').toLowerCase().includes(term.value.toLowerCase().trim()))
 body.replaceChildren()
 const start=page*25
 for(const row of selected.slice(start,start+25)){
 const tr=body.insertRow()
 row.forEach((text,i)=>{
 const cell=tr.insertCell()
 if(i!==2)cell.textContent=text
 else{const a=document.createElement('a');a.href='https://github.com/'+row[1]+'/commit/'+text;a.textContent=text.slice(0,10);cell.append(a)}
 })
 }
 q('#prev').disabled=page===0;q('#next').disabled=start+25>=selected.length
 q('output').textContent=(selected.length?start+1:0)+'–'+Math.min(start+25,selected.length)+' of '+selected.length
}
for(const el of [set,term,gaps])el.oninput=()=>{page=0;draw()}
q('#prev').onclick=()=>{page--;draw()};q('#next').onclick=()=>{page++;draw()};draw()
</script></html>`;
writeFileSync(new URL("./explorer.html", import.meta.url), html);
