const assert=require('node:assert/strict');
const fs=require('node:fs');
const runs=require('node:vm').runInNewContext(fs.readFileSync('public/data/runs.js','utf8')+'RUNS');
assert.equal(new Set(runs.map(r=>r.id)).size,runs.length);
for(const r of runs){
 assert.ok([120,660,1800,14400,18000,21600,86400].includes(r.duration_secs));
 assert.match(r.file,/^[a-zA-Z0-9_.-]+$/);
 const idx=k=>r.fields.indexOf(k);
 let previous=0;
 for(const p of r.points){
  assert.equal(p.length,r.fields.length);
  assert.ok(p.every(x=>x===null||typeof x==='boolean'||Number.isFinite(x)));
  assert.ok(p[idx('elapsed_s')]>previous);
  previous=p[idx('elapsed_s')];
 }
 if(r.phase_tag||r.id.startsWith('bench_rm')){
  assert.equal(r.points.at(-1)[idx('unique_torrents')],r.unique_torrents);
  assert.equal(r.points.at(-1)[idx('metadata_success')],r.crawl_stats.metadata_success);
 }
 if(r.recovery_trial){
  for(const arm of ['control','treatment']){
   for(const field of ['assigned','followed','successful']){
    const k=arm+({assigned:'',followed:'_followed',successful:'_success'})[field];
    assert.equal(r.strata.reduce((n,a)=>n+a[arm][field],0),r.crawl_stats['recovery_trial_'+k]);
   }
  }
  const n=k=>r.crawl_stats['recovery_trial_'+k];
  assert.ok(n('verified')<=n('tcp_starts')&&n('tcp_starts')<=n('started'));
  if(r.scheduled_recovery_trial){
   const windows=r.smoke_timing_secs?['after_20s','after_40s']:['after_10m','after_20m'];
   for(const key of ['lookups','tcp_starts','verified']){
    assert.equal(['control','reactive',...windows].reduce((sum,k)=>sum+r.crawl_stats['schedule_'+k+'_'+key],0),n(key));
   }
   assert.equal(!!r.smoke_timing_secs,r.phase_tag==='phase63hk');
  }
  if(r.early_recovery_trial||r.scheduled_recovery_trial)assert.ok(n('started')<=n('lookup_untried')&&n('lookup_untried')<=n('lookup_values')&&n('lookup_values')<=n('lookup_ok')&&n('lookup_ok')<=n('lookups'));
 }
 assert.ok(!/real_sample_torrents|info_hash|listen_v4|listen_v6|bootstrap_nodes/.test(JSON.stringify(r)));
}
const day=runs.find(r=>r.id==='bench_rm9_p43_24h');
assert.equal(day.unique_torrents,2692946);
assert.equal(day.points.length,1427);
console.log(runs.length,'runs,',runs.reduce((n,r)=>n+r.points.length,0),'windows');
const trial=runs.find(r=>r.id==='phase61-24h');
if(trial){
 assert.equal(trial.unique_torrents,2693832);
 assert.equal(trial.crawl_stats.recovery_trial_control_success,0);
 assert.equal(trial.crawl_stats.recovery_trial_control_followed,963);
 assert.equal(trial.crawl_stats.recovery_trial_treatment_success,61);
 assert.equal(trial.crawl_stats.recovery_trial_treatment_followed,957);
 assert.equal(trial.crawl_stats.recovery_trial_verified,63);
}
const css=fs.readFileSync('public/style.css','utf8');
assert.ok(css.includes(':root{')&&css.includes('#recovery{')&&!css.includes('function render()'));
const abba = runs.filter(r=>r.phase_tag==='phase64hk').sort((a,b)=>a.id.localeCompare(b.id));
if(abba.length){
 assert.equal(abba.length,4);
 assert.equal(abba.map(r=>r.peer_merge_trial?'B':'A').join(''),'ABBA');
 const b=abba.slice(1,3);
 for(const r of abba){
  assert.equal(r.frontier_queue_cap,4096);
  for(const key of ['pairs','treatment_only','control_only','tcp','verified']){
   assert.equal(r.pair_analysis[key],b.reduce((n,x)=>n+x.crawl_stats['merge_'+key],0));
  }
  if(r.peer_merge_trial){
   for(const [k,v] of Object.entries(r.crawl_stats).filter(([k])=>k.startsWith('merge_'))){
    assert.equal(r.points.at(-1)[r.fields.indexOf(k)],v);
   }
  }
 }
}

const adaptive = runs.filter(r=>r.phase_tag==='phase65hk').sort((a,b)=>a.id.localeCompare(b.id));
if(adaptive.length){
 assert.equal(adaptive.length,4);
 assert.equal(adaptive.map(r=>r.adaptive_peer_trial?'B':'A').join(''),'ABBA');
 const b=adaptive.slice(1,3);
 for(const r of adaptive){
  assert.equal(r.frontier_queue_cap,4096);
  for(const key of ['pairs','treatment_only','control_only','treatment_tcp','control_tcp','tail_won','reply_won']){
   assert.equal(r.adaptive_analysis[key],b.reduce((n,x)=>n+x.crawl_stats['adaptive_'+key],0));
  }
  if(r.adaptive_peer_trial){
   for(const [k,v] of Object.entries(r.crawl_stats).filter(([k])=>k.startsWith('adaptive_'))){
    assert.equal(r.points.at(-1)[r.fields.indexOf(k)],v);
   }
  }
 }
}

const switchbacks = runs.filter(r=>r.phase_tag==='phase66hk');
if(switchbacks.length){
 assert.equal(switchbacks.length,4);
 for(const r of switchbacks){
  const a=r.switchback_analysis, b=r.family_switchback;
  assert.equal(b.length*30+60,r.duration_secs);
  assert.equal(a.differences.length,b.length/2);
  assert.equal(a.seconds,15);
  for(let i=0;i<b.length;i+=2){
   assert.notEqual(b[i].weighted,b[i+1].weighted);
   const count=row=>row.bins.slice(3).reduce((sum,n)=>sum+n,0);
   assert.equal(a.differences[i/2],(count(b[i])-count(b[i+1]))*(b[i].weighted?1:-1)||0);
  }
  assert.equal(a.exact_p==null,r.duration_secs===120);
 }
}

const pauseRuns=runs.filter(r=>r.phase_tag==='pr2hk').sort((a,b)=>a.id.localeCompare(b.id));
if(pauseRuns.length){
 assert.equal(pauseRuns.map(r=>r.candidate?'B':'A').join(''),pauseRuns.length===7?'ABBABBA':'ABBABABA');
 for(const r of pauseRuns){
  assert.equal(r.frontier_queue_cap,4096);
  assert.equal(r.duration_secs,Number(r.run.split('-')[0]));
  assert.equal(r.commit,r.candidate?'f9812e5':'16ec5ef');
  assert.equal(r.duplicate_torrents,0);
  assert.equal(r.allow_ipv6,true);
  assert.equal(r.get_peers_timeout_ms,2000);
 }
}

const primary=runs.filter(r=>r.phase_tag==='pr2main').sort((a,b)=>a.id.localeCompare(b.id));
if(primary.length){
 assert.equal(primary.map(r=>r.candidate?'B':'A').join(''),'AB');
 for(const r of primary){
  assert.equal(r.duration_secs,1800);
  assert.equal(r.commit,r.candidate?'f9812e5':'16ec5ef');
  assert.equal(r.frontier_queue_cap,4096);
  assert.equal(r.duplicate_torrents,0);
  assert.equal(r.allow_ipv6,true);
  assert.equal(r.get_peers_timeout_ms,2000);
 }
}

const interrupted=require('node:vm').runInNewContext(fs.readFileSync('public/data/interrupted.js','utf8')+'INTERRUPTED');
assert.equal(interrupted.status,'interrupted');
assert.equal(interrupted.final_record,false);
assert.equal(interrupted.samples.length,36);
assert.equal(interrupted.samples.at(-1).unique_torrents,63957);
assert.ok(interrupted.samples.at(-1).elapsed_s<interrupted.planned_secs);
assert.ok(!runs.some(r=>r.id===interrupted.id));
assert.ok(!/real_sample_torrents|info_hash|listen_v4|listen_v6|bootstrap_nodes/.test(JSON.stringify(interrupted)));

for(const run of runs.filter(r=>r.phase_tag==='pr2diag')){
 const series=run.resource_samples;
 assert.equal(run.cpu_quota_percent,40);
 assert.equal(run.duration_secs,1800);
 assert.ok(series.length>300&&series.at(-1).epoch-series[0].epoch>=1800);
 for(const [i,s] of series.entries()){
  assert.ok(Object.values(s).every(Number.isSafeInteger));
  if(i)for(const key of ['epoch','oom','oom_kill','service_oom','service_kill','service_cpu_usec','service_throttled','service_periods']){
   assert.ok(s[key]>=series[i-1][key]);
  }
 }
}

for(const dur of [120,660,1800]){
 const group=runs.filter(r=>r.phase_tag==='phase67'&&r.duration_secs===dur).sort((a,b)=>a.id.localeCompare(b.id));
 if(!group.length)continue;
 assert.equal(group.map(r=>r.candidate?'B':'A').join(''),{120:'ABBA',660:'BA',1800:'AB'}[dur]);
 for(const r of group){
  assert.equal(r.commit,r.candidate?'f591750':'11050be');
  assert.equal(r.frontier_queue_cap,4096);
  assert.equal(r.duplicate_torrents,0);
  assert.equal(!!r.adaptive_yield,r.candidate);
  assert.equal(!!r.recovery_trial,r.candidate);
  if(r.candidate){
   const s=r.crawl_stats;
   assert.ok(s.yield_favor_v4+s.yield_favor_v6+s.yield_neutral>0);
   assert.ok(s.yield_credit_v4+s.yield_credit_v6<=s.metadata_success);
   if(dur===120)assert.equal(s.recovery_trial_started,0);
  }
 }
}

for(const r of runs.filter(r=>r.phase_tag==='phase69')){
 const blocks=r.novelty_blocks;
 assert.ok(r.revisit_budget_trial);
 assert.equal(blocks.reduce((total,b)=>total+b.unique_at_delivery,0),r.unique_torrents);
 for(const [i,b] of blocks.entries()){
  if(i%2===1)assert.notEqual(b.candidate,blocks[i-1].candidate);
  for(const k of ['marginal_dispatched','marginal_rpc_micros','marginal_new','marginal_verified','marginal_tracking_evictions']){
   assert.ok(Number.isSafeInteger(b[k])&&b[k]>=0);
   if(i<60)assert.equal(b[k],0);
  }
  assert.ok(b.marginal_verified<=b.marginal_new);
 }
}

const plan69 = require('../public/continuous/config.json');
const plain69 = 'public/continuous/phase69.json';
const gzip69 = plain69 + '.gz';
assert.notEqual(fs.existsSync(plain69), fs.existsSync(gzip69));
const bytes69 = fs.existsSync(plain69) ? fs.readFileSync(plain69)
  : require('node:zlib').gunzipSync(fs.readFileSync(gzip69));
assert.equal(bytes69.length > plan69.gzip_above_bytes, fs.existsSync(gzip69));
const manifest69 = require('../public/continuous/phase69-file.json');
assert.equal(manifest69.file, fs.existsSync(plain69) ? 'phase69.json' : 'phase69.json.gz');
assert.equal(manifest69.bytes, bytes69.length);
assert.equal(manifest69.sha256, require('node:crypto').createHash('sha256').update(bytes69).digest('hex'));
const archive69 = JSON.parse(bytes69);
assert.equal(plan69.experiment, archive69.experiment);
assert.deepEqual(Object.keys(archive69.runs).sort(), [...plan69.runs].sort());
for (const [id, stage] of Object.entries(archive69.runs)) {
  if (!stage.sha256) { assert.ok(!stage.summary && !stage.windows); continue; }
  assert.ok(Date.parse(stage.start) <= Date.parse(stage.complete));
  assert.deepEqual(Object.keys(stage.sha256).sort(), ['.err','.jsonl','.summary.json'].map(ext=>id+ext));
  assert.ok(Object.values(stage.sha256).every(hash=>/^[a-f0-9]{64}$/.test(hash)));
  assert.equal(stage.windows.at(-1).unique_torrents,stage.summary.unique_torrents);
  assert.equal(stage.blocks.reduce((sum,b)=>sum+b.unique_at_delivery,0),stage.summary.unique_torrents);
  assert.ok(stage.windows.at(-1).elapsed_s >= parseInt(id,10));
}
