'use strict';
const byId = id => document.getElementById(id);
let chart, selected;
async function loadJson(path) {
  const response = await fetch(path, {cache: 'no-cache'});
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}
async function selectRun(id) {
  selected = id;
  const run = await loadJson(id + '.json');
  if (selected !== id) return;
  byId('detail').hidden = false;
  byId('name').textContent = run.profile + ' · ' + run.started;
  byId('download').href = id + '.json';
  const hours = run.hourly;
  byId('hours').textContent = hours.length ? '按最接近整点的实测窗口，用计数差除以实际秒数。' : '本轮完整小时数为 0。JSON 中可查看已采集的窗口。';
  byId('curve').hidden = !hours.length;
  if (chart) chart.destroy();
  if (hours.length) chart = new Chart(byId('curve'), {
    type:'line',data:{labels:hours.map(h=>h.hour+' h'),datasets:[
      {label:'去重/s',data:hours.map(h=>h.unique_per_s),borderColor:'#137e75'},
      {label:'新哈希/s',data:hours.map(h=>h.new_per_s),borderColor:'#b86a16'}]},
    options:{responsive:true,maintainAspectRatio:false,scales:{y:{beginAtZero:true}}}
  });
}
function showError(error) { byId('state').textContent = '读取失败 / Read failed · ' + error.message; }
async function render() {
  const index = await loadJson('index.json');
  const ids = Object.keys(index).sort().reverse();
  byId('state').textContent = ids.length ? ids.length + ' 轮已归档 / archived' : '等待首轮完成并归档 / Awaiting the first archived run';
  for (const id of ids) {
    const r=index[id], tr=document.createElement('tr');
    const link=document.createElement('a');
    link.href='#'+id;link.textContent=r.started;
    link.onclick=()=>selectRun(id).catch(showError);
    tr.insertCell().append(link);
    for (const v of [r.profile,r.phase,r.commit,r.duration+' s',r.status,r.summary.unique_torrents_per_sec?.toFixed(2)??'—']) tr.insertCell().textContent=v;
    byId('runs').append(tr);
  }
  if (ids.length) await selectRun(ids.includes(location.hash.slice(1))?location.hash.slice(1):ids[0]);
}
render().catch(showError);

async function readExperimentArchive() {
  const manifest = await loadJson('phase69-file.json');
  if (!['phase69.json','phase69.json.gz'].includes(manifest.file)) throw new Error('归档文件名无效');
  const file = await fetch(manifest.file, {cache:'no-cache'});
  if (!file.ok) throw new Error(String(file.status));
  const blob = await file.blob();
  const magic = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  const body = magic[0] === 31 && magic[1] === 139
    ? blob.stream().pipeThrough(new DecompressionStream('gzip')) : blob.stream();
  const bytes = await new Response(body).arrayBuffer();
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const hash = Array.from(digest, b=>b.toString(16).padStart(2,'0')).join('');
  if (bytes.byteLength !== manifest.bytes || hash !== manifest.sha256) throw new Error('指标文件校验失败');
  byId('phaseDownload').href = manifest.file;
  return JSON.parse(new TextDecoder().decode(bytes));
}

async function showExperiment() {
  const [plan, archive] = await Promise.all([loadJson('config.json'), readExperimentArchive()]);
  if (plan.experiment !== archive.experiment) throw new Error('实验配置与归档不匹配');
  const observed = [];
  for (const id of plan.runs) {
    const stage = archive.runs[id];
    const row = byId('experiment').insertRow();
    const state = stage.sha256 ? '已校验' : stage.complete ? '已结束，待归档' : stage.start ? '已记录开始' : '待观测';
    if (stage.complete || stage.start) observed.push(stage.complete || stage.start);
    for (const value of [id, state, stage.summary?.unique_torrents?.toLocaleString() ?? '—',
      stage.summary?.unique_torrents_per_sec?.toFixed(2) ?? '—', stage.windows?.length ?? '—']) {
      row.insertCell().textContent = value;
    }
  }
  byId('experimentStatus').textContent = observed.length ? '最近远端事件 ' + observed.sort().at(-1) : '等待首条远端记录';
}
showExperiment().catch(error => { byId('experimentStatus').textContent = '加载失败 · ' + error.message; });
