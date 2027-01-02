'use strict';
const $=id=>document.getElementById(id), txt=(id,value)=>$(id).textContent=value;
const periods={120:'120 s',660:'11 min',1800:'30 min',14400:'4 h',18000:'5 h',21600:'6 h',86400:'24 h'};
const category=r=>r.phase_tag==='phase69'?'budget'+r.duration_secs:r.phase_tag==='phase68'?'novelty'+r.duration_secs:r.phase_tag==='phase67'?'yield'+r.duration_secs:r.phase_tag==='pr2main'?'pr2bench':r.phase_tag==='pr2diag'?'limit40':r.phase_tag==='pr2hk'?'pr2_'+r.duration_secs:r.phase_tag==='phase66hk'?'switch'+r.duration_secs:r.phase_tag==='phase65hk'?'adaptive':r.phase_tag==='phase64hk'?'merge':r.smoke_timing_secs?(r.frontier_queue_cap===2?'hk2':'hk'):String(r.duration_secs);
const rate=r=>r.unique_torrents_per_sec;
const latest=RUNS.filter(r=>r.phase_tag).sort((a,b)=>b.modified_utc.localeCompare(a.modified_utc))[0];
const fmt=(x,n=0)=>x==null?'—':x.toLocaleString('en-US',{maximumFractionDigits:n,minimumFractionDigits:n});
const pct=(x,y)=>x==null||!y?'—':fmt(100*x/y,2)+'%';
const diff=(x,y)=>x==null||y==null?null:x-y;
let en=localStorage.getItem('lang')==='en', run=RUNS.find(r=>r.id===location.hash.slice(1))||RUNS.filter(r=>r.duration_secs===86400&&r.phase_tag).sort((a,b)=>b.modified_utc.localeCompare(a.modified_utc))[0]||RUNS[0];
const t=(zh,eng)=>en?eng:zh, group=()=>RUNS.filter(r=>category(r)===category(run));
let ref=group().find(r=>r!==run),metric='interval_torrents_per_sec',tab=0,chart;
const rows=r=>r.points.map(p=>Object.fromEntries(r.fields.map((k,i)=>[k,p[i]])));
const peak=r=>Math.max(...r.points.map(p=>p[r.fields.indexOf('cpu_percent_approx')]??p[r.fields.indexOf('cpu')]??-1));
const option=(v,label,active)=>'<option value="'+v+'" '+(active?'selected':'')+'>'+label+'</option>';
function choices(id,items,selected,change){
 $(id).innerHTML=items.map(([k,v])=>option(k,v,k===selected)).join('');
 $(id).onchange=e=>change(e.target.value);
}
function buttons(id,items,active,change){
 $(id).replaceChildren(...items.map(([key,label])=>{
  const b=document.createElement('button');b.textContent=label;b.className=active===key?'on':'';
  b.onclick=()=>change(key);return b;
 }));
}
function select(r,scroll=false){
 const old=run;run=r;
 if(old!==r)ref=category(old)===category(r)?old:group().find(a=>a!==r);
 history.replaceState(null,'','#'+run.id);render();
 if(scroll)window.scrollTo({top:0,behavior:'smooth'});
}
function cards(id,list){
 $(id).innerHTML=list.map(([name,value,desc,unit])=>'<div class="card"><span>'+name+'</span><i>'+unit+'</i><b>'+value+'</b><div>'+desc+'</div></div>').join('');
}
// Use the nearest saved boundaries. No interpolation of counters or throughput.
let segmentHours=4;
function dailySegments(r,hours){
 const fields=['elapsed_s','unique_torrents','sample_hashes_new','sample_hashes_ignored','metadata_processed','sample_ok','recovery_trial_verified'];
 const indexes=fields.map(k=>r.fields.indexOf(k));
 if(r.duration_secs!==86400||indexes.slice(0,-1).some(i=>i<0))return [];
 const time=p=>p[indexes[0]];
 let prev=null;
 const result=[];
 for(let end=hours;end<=24;end+=hours){
  const p=end===24?r.points.at(-1):r.points.reduce((a,b)=>Math.abs(time(a)-end*3600)<=Math.abs(time(b)-end*3600)?a:b);
  const values=indexes.map(i=>p[i]==null||(prev&&prev[i]==null)?null:p[i]-(prev?prev[i]:0));
  if(values.slice(0,-1).some(v=>v==null||v<0)||values[0]<=0)return [];
  const [seconds,u,n,ignored,m,ok,recovered]=values;
  result.push({end,seconds,u,n,ignored,m,ok,recovered,rate:u/seconds});
  prev=p;
 }
 return result;
}
function dayPanel(){
 const el=$('daySegments'),segments=dailySegments(run,segmentHours);
 el.hidden=!segments.length;
 if(el.hidden)return;
 const first=segments[0],last=segments.at(-1);
 const peak=Math.max(...segments.map(s=>s.rate));
 const signals=[
  [t('首段去重 /s','First segment /s'),fmt(first.rate,2)],
  [t('末段去重 /s','Last segment /s'),fmt(last.rate,2)],
  [t('末段相对首段','Last / first'),pct(last.rate,first.rate)],
  [t('末段新增占比','Final new share'),pct(last.n,last.n+last.ignored)]
 ];
 const headers=t(['运行小时','去重 /s','成功采样 /s','新哈希 /s','新增占比','元数据任务 /s','任务转化率','恢复验证数','实际秒数'],
                 ['Hours','Unique /s','Sample OK /s','New hashes /s','New share','Metadata tasks /s','Task yield','Recoveries','Seconds']);
 const cells=segments.map(s=>[
  (s.end-segmentHours)+'–'+s.end,
  fmt(s.rate,2)+'<div class="track"><div style="width:'+100*s.rate/(peak||1)+'%"></div></div>',
  fmt(s.ok/s.seconds,2),fmt(s.n/s.seconds,2),pct(s.n,s.n+s.ignored),
  fmt(s.m/s.seconds,2),pct(s.u,s.m),fmt(s.recovered),fmt(s.seconds,1)
 ]);
 el.innerHTML='<div class="row"><h2>'+t('全天衰减从哪里开始？','Where does daily yield fall?')+'</h2><div class="seg" id="segments"></div></div>'+
  '<div class="signals">'+signals.map(([name,v])=>'<div><span>'+name+'</span><b>'+v+'</b></div>').join('')+'</div>'+
  '<div class="scroll">'+table(headers,cells)+'</div>'+
  '<p>'+t('分段取最接近整点的已保存窗口，按实际秒数计算。新增占比为新哈希除以新增和忽略之和，任务转化率为去重产出除以已完成任务。恢复验证数是追加连接直接验证的数量，不能单独说明净增益。',
  'Each segment uses the nearest saved boundaries and actual elapsed seconds. New share divides new hashes by new plus ignored. Task yield divides unique output by finished tasks. Recoveries count direct verifications from extra connections. Net gains require a control group.')+'</p>';
 buttons('segments',[2,4,6,12].map(h=>[h,h+' h']),segmentHours,h=>{segmentHours=h;dayPanel()});
}

function render(){
 document.documentElement.lang=en?'en':'zh-CN';txt('lang',en?'中文':'EN');
 $('nav').innerHTML=['top','detail','archive'].map((k,i)=>'<a href="#'+k+'">'+[t('总览','Overview'),t('运行详情','Diagnostics'),t('历史数据','Archive')][i]+'</a>').join('');
 $('latest').hidden=!latest;
 if(latest){
  txt('latest',t('最新完成','Latest completed')+' · '+latest.label+' / '+periods[latest.duration_secs]+'  ↗');
  $('latest').onclick=()=>select(latest);
 }
 txt('title',t('DHT 爬虫性能档案','DHT crawler benchmarks'));
 txt('sub','1 vCPU   /   512 MiB   /   Debian   ·   '+RUNS.length+t(' 次实测',' runs')+'   ·   '+fmt(RUNS.reduce((n,r)=>n+r.points.length,0))+t(' 个采样窗口',' windows'));
 const groups=Object.entries({...periods,hk:t('HK 短测','HK smoke'),hk2:t('HK 低负载','HK low load'),merge:'HK 6.4',adaptive:'HK 6.5',switch120:'HK 6.6 · 120s',switch660:'HK 6.6 · 660s',switch1800:'HK 6.6 · 30min',pr2_120:'HK PR #2 · 120s',pr2_660:'HK PR #2 · 660s',pr2_1800:'HK PR #2 · 30min',pr2bench:'Bench PR #2 · 30min',limit40:'HK CPU 40%',budget120:'Bench 6.9 · 120s',budget660:'Bench 6.9 · 660s',budget1800:'Bench 6.9 · 30min',budget21600:'Bench 6.9 · 6h',novelty120:'Bench 6.8 · 120s',novelty660:'Bench 6.8 · 660s',novelty1800:'Bench 6.8 · 30min',novelty21600:'Bench 6.8 · 6h',yield120:'Bench 6.7 · 120s',yield660:'Bench 6.7 · 660s',yield1800:'Bench 6.7 · 30min'}).filter(([k])=>RUNS.some(r=>category(r)===k));
 buttons('periods',groups,category(run),k=>select(RUNS.find(r=>category(r)===k)));
 choices('trial',group().map(r=>[r.id,r.label]),run.id,k=>select(RUNS.find(r=>r.id===k)));
 txt('download','↓  '+t('运行数据','Run')+' JSON');
 const s=run.crawl_stats,p=peak(run),u=run.unique_torrents;
 cards('cards',[
 [t('去重均速','Unique rate'),fmt(rate(run),2),run.label+'  /  '+periods[run.duration_secs],'UNIQ/S'],
 [t('唯一种子','Unique torrents'),fmt(u),t('重复产出  ','Duplicates  ')+fmt(run.duplicate_torrents),'TOTAL'],
 [t('平均 CPU','Mean CPU'),fmt(run.cpu_percent_approx,2)+'%',t('窗口峰值  ','Window peak  ')+(p<0?'—':fmt(p,2)+'%'),'CPU'],
 [t('峰值内存','Peak RSS'),fmt(run.peak_rss_mib,1),t('结束时  ','Final  ')+fmt(run.rss_mib,1)+' MiB','MiB']]);
 txt('rankTitle',t('同档均速排名','Rate by run')+'  ·  '+periods[run.duration_secs]);
 $('ranks').innerHTML=group().map((r,i)=>'<button class="rank '+(r===run?'on':'')+'"><span class="row"><span>'+String(i+1).padStart(2,'0')+'　'+r.label+'</span><strong>'+fmt(rate(r),2)+'</strong></span><div class="track"><div style="width:'+100*rate(r)/rate(group()[0])+'%"></div></div></button>').join('');
 [...$('ranks').children].forEach((el,i)=>el.onclick=()=>select(group()[i]));
 txt('chartTitle',t('运行曲线','Run profile'));
 const metrics=[['interval_torrents_per_sec',t('吞吐量','Throughput')+' /s'],['total_torrents',t('累计产出','Cumulative')],['rss_mib','RSS · MiB'],['cpu_percent_approx','CPU · %'],['ktable_nodes','KTable · Nodes'],['ktable_hashes','KTable · Hashes'],['metadata_processed',t('累计处理','Metadata processed')],['metadata_retry_success',t('累计重试成功','Retry successes')]];
 metrics.push(['recovery_blocked',t('失败后被拦截','Blocked after failure')],['recovery_trial_lookups',t('额外查询','Trial lookups')],['recovery_trial_verified',t('额外恢复成功','Verified recoveries')],['recovery_trial_treatment_followed',t('实验组完成随访','Treatment followed')]);
 metrics.push(['merge_live_replies',t('活跃任务重复回复','Live replies')],['merge_fresh',t('失败后有新 Peer','Fresh on failure')],['merge_tcp',t('补试 TCP','Extra TCP')],['merge_verified',t('补试校验成功','Verified rescues')]);
 metrics.push(['adaptive_pairs',t('完整配对','Complete pairs')],['adaptive_treatment_tcp',t('实验 TCP','Scored TCP')],['adaptive_control_tcp',t('原排序 TCP','Original TCP')],
  ['adaptive_reordered',t('重排次数','Reordered picks')],['adaptive_history_hits',t('已选 Peer 有历史','Picks with history')],['adaptive_tail_promoted',t('列表尾部入选','Tail picks')],
  ['adaptive_reply_promoted',t('后续回复入选','Late picks')],['adaptive_prefer_v4',t('偏向 IPv4','Updates favoring IPv4')],['adaptive_prefer_v6',t('偏向 IPv6','Updates favoring IPv6')]);
 const available=metrics.filter(([k])=>run.fields.includes(k)||(k==='cpu_percent_approx'&&run.fields.includes('cpu')));
 if(!available.some(([k])=>k===metric))metric=available[0][0];
 choices('metric',available,metric,k=>{metric=k;plot()});
 choices('compare',[['',t('不对比','No comparison')],...group().filter(r=>r!==run).map(r=>[r.id,t('对比 · ','Compare · ')+r.label])],ref?.id||'',k=>{ref=RUNS.find(r=>r.id===k);plot()});
 plot();
 txt('details',t('运行详情','Diagnostics')+'  /  '+run.label+' · '+periods[run.duration_secs]);
 txt('runId',(run.commit?run.commit+'  /  ':'')+run.file);
 cards('diagnostics',[
 [t('采样成功率','Sample success'),pct(s.sample_ok,s.sample_ok+s.sample_fail),fmt(s.sample_ok)+t(' 次成功',' succeeded'),'BEP 51'],
 [t('新 Hash 占比','New hash share'),pct(s.sample_hashes_new,s.sample_hashes_new+s.sample_hashes_ignored),fmt(s.sample_hashes_new)+t(' 个新 Hash',' new hashes'),'HASH'],
 [t('查询成功率','Query success'),pct(s.get_peers_ok,s.get_peers_ok+s.get_peers_fail),fmt(s.get_peers_ok)+t(' 次成功',' succeeded'),'PEERS'],
 [t('元数据转化率','Metadata yield'),pct(s.metadata_success,s.metadata_processed),fmt(s.metadata_success)+' / '+fmt(s.metadata_processed),'META']]);
 dayPanel();recovery();details();txt('history',t('历史数据','Run archive'));txt('csv',t('↓ 导出筛选结果','↓ Export results')+' CSV');
 $('search').placeholder=t('搜索阶段、提交或文件名','Phase, commit or filename');
 choices('filter',[['',t('全部时长','All durations')],...Object.entries(periods).filter(([k])=>RUNS.some(r=>r.duration_secs===+k))],$('filter').value,archive);
 archive();
 txt('foot',t('数据来自公网 DHT 的独立爬虫测试，未计入模拟实验。各轮网络条件不同，同档按全程去重均速排序。曲线使用各窗口原始产出，窗口峰值取自已保存的 CPU 样本。缺失值用 — 表示。下载文件仅含汇总与数值时序。','Public DHT crawl runs only. Simulations excluded. Network conditions vary. Rankings use unique throughput over the full run. Curves show reported intervals. CPU peaks use saved windows. A dash indicates missing data. Downloads contain aggregate diagnostics and numeric samples.'));
}
function switchbackPanel(el,skip=15){
 const a=run.switchback_analysis,blocks=run.family_switchback, main=run.duration_secs>=660, confirm=run.duration_secs===1800;
 const mark=x=>(x>0?'+':'')+fmt(x,2), seconds=30-skip;
 const count=b=>b.bins.slice(skip/5).reduce((x,y)=>x+y,0);
 const pairs=[];
 for(let i=0;i<blocks.length;i+=2){
  const first=blocks[i].weighted;
  const x=blocks[i+Number(first)],y=blocks[i+Number(!first)];
  pairs.push({order:first?'BA':'AB',control:count(x),weighted:count(y),x,y});
 }
 const sum=k=>pairs.reduce((s,p)=>s+p[k],0);
 const control=sum('control'),weighted=sum('weighted');
 const change=control?mark(100*(weighted-control)/control)+'%':'—';
 const rateOf=v=>fmt(v/(seconds*pairs.length),2)+' /s';
 const box=(title,value,note)=>'<div><span>'+title+'</span><strong>'+value+'</strong><small>'+note+'</small></div>';
 el.hidden=false;
 let html='<div class="row"><h2>'+t('双栈调度能提高整机产出吗？','Does dual-stack scheduling increase output?')+'</h2><small>'+
   (confirm?t('独立复验 · 29 对','Replication · 29 pairs'):main?t('主分析 · 10 对','Primary run · 10 pairs'):t('流程检查 · 单对','Preflight · one pair'))+'</small></div>';
 html+='<p>'+t('预热 60 秒后，每分钟随机选 AB 或 BA 顺序。A 用原权重，B 按来源产出调权。两组保持原 Peer 顺序。切换下方选项可查看忽略每段开头若干秒后，结论如何变化。','After a 60 s warm-up, each minute randomly uses AB or BA. A keeps original weights. B adapts to source yield. Both use original peer order. Change the settling time to compare different parts of each block.')+'</p>';
 html+='<div class="row"><span>'+t('每段开头忽略','Skip per block')+'</span><div class="seg" id="settling"></div></div>';
 const note=!main?t('不参与主检验','Excluded from primary test'):skip===15?t('双侧精确 p ','Exact two-sided p ')+(a.exact_p<.0001?'&lt;0.0001':fmt(a.exact_p,4)):t('敏感性分析','Sensitivity check');
 html+='<div class="arms">'+box(t('B 相对 A','B versus A'),change,note)+box(t('A · 原调度','A · Original'),rateOf(control),fmt(control)+t(' 条去重',' unique'))+
   box(t('B · 自适应','B · Adaptive'),rateOf(weighted),fmt(weighted)+t(' 条去重',' unique'))+'</div>';
 if(confirm&&skip===15)html+='<p>'+t('复验未达到预设门槛。提升超过 5%，但双侧 p 值高于 0.05。保留原调度作为默认策略。','The replication missed the predefined gate. Lift exceeded 5%, but the two-sided p-value exceeded 0.05. The original scheduler remains the default.')+'</p>';
 const width=Math.max(1,...pairs.map(p=>Math.abs(p.weighted-p.control)));
 const rows=pairs.map((p,i)=>{
  const d=p.weighted-p.control;
  const bar='<div class="switch-delta"><i class="'+(d<0?'negative':'positive')+'" style="width:'+49*Math.abs(d)/width+'%"></i></div>';
  return ['#'+(i+1)+' · '+p.order,fmt(p.control/seconds,2),fmt(p.weighted/seconds,2),bar,mark(d/seconds),pct(p.x.ipv6,p.x.samples),pct(p.y.ipv6,p.y.samples)];
 });
 if(main){
  const splits=['AB','BA'].map(order=>{
   const part=pairs.filter(q=>q.order===order);
   const x=part.reduce((n,q)=>n+q.control,0), y=part.reduce((n,q)=>n+q.weighted,0);
   return order+' ('+part.length+') '+(x?mark(100*(y/x-1))+'%':'—');
  });
  html+='<p>'+t('B 领先的分钟对','Pairs favoring B')+' · '+pairs.filter(q=>q.weighted>q.control).length+' / '+pairs.length+' · '+splits.join(' · ')+'</p>';
 }
 html+='<div class="scroll switch-pairs">'+table(t(['分钟对','A /s','B /s','← A 优 · B 优 →','B − A /s','A IPv6','B IPv6'],['Pair','A /s','B /s','← A wins · B wins →','B − A /s','A IPv6','B IPv6']),rows)+'</div>';
 html+='<p>'+t('IPv6 占比按整段采样发起数计算。筛选和复验分开检验，每段只取后 15 秒，队列积压或延迟回报可能跨段。','IPv6 shares cover all sample starts in each block. Screen and replication are tested separately, using the final 15 s per block. Queues and delayed rewards can span blocks.')+'</p>';
 if(main){
  const full=flag=>blocks.filter(b=>b.weighted===flag).reduce((n,b)=>n+b.bins.reduce((i,j)=>i+j,0),0);
  const totalA=full(false),totalB=full(true);
  html+='<p>'+t('含切换等待期，预热后全部产出','All post-warm-up outputs, including settling')+' · A '+fmt(totalA)+' / B '+fmt(totalB)+' · '+mark(100*(totalB/totalA-1))+'%</p>';
  html+='<h3>'+t('要识别多大提升，需要测多久？','How much time for each target lift?')+'</h3>'+
   '<div class="signals">'+[5,10,15].map(p=>'<div><span>'+t('目标提升 ','Target lift ')+p+'%</span><b>'+fmt(a.planned_pairs[p]+1)+t(' 分钟',' min')+'</b></div>').join('')+'</div>'+
   '<p>'+t('规划值含一次预热。用主分析的配对差标准差 ','Planning estimates include one warm-up. The primary paired SD is ')+fmt(a.sd,2)+t(' 条/秒，假设每分钟独立、波动不变，双侧 5% 显著性、80% 功效。真实网络可能需要更长。',' /s. Assumes independent, stationary pairs, two-sided 5% significance and 80% power. Live conditions may require longer.')+'</p>';
 }
 html+='<p><a href="https://dhtrawl.github.io/dhtrawl-core/family-switchback'+(en?'.en':'')+'.html">'+t('查看实验记录和样本量推导 ↗','Design and sample size calculations ↗')+'</a></p>';
 el.innerHTML=html;
 buttons('settling',[[10,'10 s'],[15,t('15 s · 主','15 s · Primary')],[20,'20 s']],skip,k=>switchbackPanel(el,k));
}

function adaptivePanel(el){
 const a=run.adaptive_analysis,s=run.crawl_stats;
 const label=run.adaptive_peer_trial?t('B · 任务内随机分组','B · Randomized jobs'):t('A · 关闭自适应','A · Adaptive mode disabled');
 const mark=x=>x==null?'—':(x>0?'+':'')+fmt(x,2);
 const box=(title,value,note)=>'<div><span>'+title+'</span><strong>'+value+'</strong><small>'+note+'</small></div>';
 const ratio=(x,y)=>fmt(x)+' / '+fmt(y);
 const p=a.exact_p!=null&&a.exact_p<.0001?'&lt; 0.0001':fmt(a.exact_p,4);
 el.hidden=false;
 let html='<div class="row"><h2>'+t('同样的连接上限，哪种排序更有效？','Which ranking works better under the same cap?')+'</h2><small>'+label+'</small></div>';
 html+='<p>'+t('同机四轮，每轮 120 秒。两轮 B 共用自适应双栈调度，按查询节点地址族配对，随机决定哪个任务按预测分数选 Peer。只统计双方都观察满 20 秒的首次任务。','Four 120 s runs on one host. In both B runs the scheduler adapts to source yield. Within each lookup family one job per pair uses predicted scores at random. Paired outcomes require 20 s of follow-up on both first jobs.')+'</p>';
 html+='<div class="arms">'+box(t('配对成功率差','Paired difference'),mark(a.paired_pp)+' pp',fmt(a.pairs)+t(' 个完整配对 · 双侧 p ',' complete pairs · Two-sided p ')+p)+
 box(t('实验排序 / 原排序','Scored / original'),pct(a.treatment_paired_success,a.pairs)+' / '+pct(a.control_paired_success,a.pairs),ratio(a.treatment_paired_success,a.control_paired_success)+t(' 次成功',' successes'))+
 box(t('整机去重均速变化','Host rate change'),mark(a.relative_percent)+'%',fmt(a.baseline,2)+' → '+fmt(a.test,2)+' /s')+'</div>';
 const denom=Math.max(1,a.treatment_only,a.control_only);
 html+='<div class="pair-bars">'+[[t('仅实验组成功','Treatment only'),a.treatment_only],[t('仅对照组成功','Control only'),a.control_only]].map(([k,v])=>
  '<div><span>'+k+'</span><div><i style="width:'+100*v/denom+'%"></i></div><b>'+fmt(v)+'</b></div>').join('')+'</div>';
 if(a.margin_pp!=null)html+='<p>'+t('配对差的近似 95% 区间（假设配对之间独立）','Approximate 95% interval assuming independent pairs')+' · '+mark(a.paired_pp-a.margin_pp)+' … '+mark(a.paired_pp+a.margin_pp)+' pp</p>';
 html+='<p>'+t('同机均速受时段和网络影响。配对差只衡量共享调度下的排序与替换，无法单独归因于双栈调度。','Host rates vary with network conditions. Pairs compare ranking and replacement under a shared scheduler. The scheduler’s separate effect remains unknown.')+'</p>';
 const labels=t(['轮次','去重 /s','CPU','峰值 MiB','IPv6 采样占比','实验 TCP / 上限','对照 TCP / 上限','完整配对','差值 pp'],['Run','Unique /s','CPU','Peak MiB','IPv6 sample share','Scored TCP / cap','Original TCP / cap','Pairs','Delta pp']);
 html+='<div class="scroll">'+table(labels,group().slice().sort((x,y)=>x.id.localeCompare(y.id)).map(r=>{
   const v=r.crawl_stats;
   return [(run===r?'● ':'')+'R'+r.run.slice(-1)+' · '+(r.adaptive_peer_trial?'B':'A'),fmt(rate(r),2),fmt(r.cpu_percent_approx,1)+'%',fmt(r.peak_rss_mib,1),pct(v.v6_sample_dispatched,v.sample_dispatched_total),ratio(v.adaptive_treatment_tcp,v.adaptive_treatment_budget),ratio(v.adaptive_control_tcp,v.adaptive_control_budget),fmt(v.adaptive_pairs),mark(v.adaptive_pairs?100*(v.adaptive_treatment_only-v.adaptive_control_only)/v.adaptive_pairs:null)];
 }))+'</div>';
 if(run.adaptive_peer_trial){
  const items=[[t('已选 Peer 有历史','Picks with history'),fmt(s.adaptive_history_hits)],[t('重排次数','Reordered picks'),fmt(s.adaptive_reordered)],
    [t('原列表尾部 · 胜出 / 入选','Tail · wins / picks'),ratio(s.adaptive_tail_won,s.adaptive_tail_promoted)],
    [t('后续回复 · 胜出 / 入选','Late replies · wins / picks'),ratio(s.adaptive_reply_won,s.adaptive_reply_promoted)],
    [t('倾向 IPv4 / IPv6 次数','Updates favoring v4 / v6'),ratio(s.adaptive_prefer_v4,s.adaptive_prefer_v6)],
    [t('IPv4 胜出 / 有反馈','IPv4 wins / labels'),ratio(s.adaptive_v4_wins,s.adaptive_v4_labels)],
    [t('IPv6 胜出 / 有反馈','IPv6 wins / labels'),ratio(s.adaptive_v6_wins,s.adaptive_v6_labels)]];
  html+='<p>'+t('当前轮次含随访未满的调度。胜出表示该 Peer 提供了校验通过的元数据，原计划也可能成功。','Selected run, including jobs with short follow-up. Winning peers supplied verified metadata. An original candidate might also have succeeded.')+'</p><div class="signals">'+items.map(([k,v])=>'<div><span>'+k+'</span><b>'+v+'</b></div>').join('')+'</div>';
 }
 html+='<p><a href="https://dhtrawl.github.io/dhtrawl-core/adaptive-peers'+(en?'.en':'')+'.html">'+t('模型、证明和实测边界 ↗','Model, proof and limits ↗')+'</a></p>';
 el.innerHTML=html;
}

function mergePanel(el){
 const a=run.pair_analysis, s=run.crawl_stats;
 const label=run.peer_merge_trial?t('B · 同时段随机分组','B · Randomized within run'):t('A · 关闭合并','A · Merge disabled');
 const mark=x=>x==null?'—':(x>0?'+':'')+fmt(x,2);
 el.hidden=false;
 let html='<div class="row"><h2>'+t('第二份回复能补回多少资源？','Can a second reply recover a failed job?')+'</h2><small>'+label+'</small></div>';
 html+='<p>'+t('同一台机器依次运行 A、B、B、A。以下为四轮汇总，配对统计只包括中间两轮各自完成 30 秒随访的完整配对。','Same host, A B B A sequence. Host rates use all four runs. Paired outcomes use fully observed 30-second pairs from the two B runs.')+'</p>';
 const box=(title,value,note)=>'<div><span>'+title+'</span><strong>'+value+'</strong><small>'+note+'</small></div>';
 html+='<div class="arms">'+box(t('配对恢复率差','Paired difference'),mark(a.paired_pp)+' pp',fmt(a.pairs)+t(' 对 · 双侧 p ',' pairs · Two-sided p ')+(a.exact_p!=null&&a.exact_p<.0001?'&lt; 0.0001':fmt(a.exact_p,4)))+
 box(t('整机去重均速变化','Host rate change'),mark(a.relative_percent)+'%',fmt(a.baseline,2)+' → '+fmt(a.test,2)+' /s')+
 box(t('补试直接校验成功','Verified on extra attempt'),fmt(a.verified),fmt(a.tcp)+t(' 次 TCP · 含未完成随访',' TCP starts · includes short follow-up'))+'</div>';
 const denom=Math.max(1,a.treatment_only,a.control_only);
 html+='<div class="pair-bars">'+[[t('仅实验组成功','Treatment only'),a.treatment_only],[t('仅对照组成功','Control only'),a.control_only]].map(([k,v])=>
  '<div><span>'+k+'</span><div><i style="width:'+100*v/denom+'%"></i></div><b>'+fmt(v)+'</b></div>').join('')+'</div>';
 html+='<p>'+t('配对比较包含常规重试成功。整机差异还会受到网络变化影响，120 秒结果不能证明全天收益。','Paired outcomes include ordinary retry successes. Network conditions can affect host rates. The 120 s checks cannot establish daily gains.')+'</p>';
 const labels=t(['轮次','去重 /s','CPU','峰值 MiB','去重跳过','补试 TCP','直接成功','完整配对'],['Run','Unique /s','CPU','Peak MiB','Duplicate skips','Extra TCP','Verified','Pairs']);
 html+='<div class="scroll">'+table(labels,group().slice().sort((x,y)=>x.id.localeCompare(y.id)).map(r=>{
   const v=r.crawl_stats;
   return [(run===r?'● ':'')+'R'+r.run.slice(-1)+' · '+(r.peer_merge_trial?'B':'A'),fmt(rate(r),2),fmt(r.cpu_percent_approx,1)+'%',fmt(r.peak_rss_mib,1),fmt(v.metadata_duplicate_skipped),fmt(v.merge_tcp),fmt(v.merge_verified),fmt(v.merge_pairs)];
 }))+'</div>';
 if(run.peer_merge_trial){
  const items=[[t('活跃任务收到回复','Live replies'),s.merge_live_replies],[t('失败后有新 Peer','Fresh on failure'),s.merge_fresh],
    [t('已到尝试上限','At attempt limit'),s.merge_capped],[t('分入实验组','Treatment assigned'),s.merge_treatment],[t('许可不足','Denied'),s.merge_denied],
    [t('补试 TCP','Extra TCP'),s.merge_tcp],[t('直接成功','Verified'),s.merge_verified]];
  html+='<p>'+t('当前轮次 · 成功以元数据校验为准','Selected run · Success requires verified metadata')+'</p><div class="signals">'+items.map(([k,v])=>'<div><span>'+k+'</span><b>'+fmt(v)+'</b></div>').join('')+'</div>';
 }
 html+='<p><a href="https://dhtrawl.github.io/dhtrawl-core/peer-merge'+(en?'.en':'')+'.html">'+t('实验设计、证明及适用边界 ↗','Design, proof and limits ↗')+'</a></p>';
 el.innerHTML=html;
}

function pausePanel(el){
 const runs=group().slice().sort((a,b)=>a.run.localeCompare(b.run));
 const arm=flag=>{
  const subset=runs.filter(r=>r.candidate===flag);
  const seconds=subset.reduce((s,r)=>s+r.actual_duration_secs,0);
  const total=subset.reduce((s,r)=>s+r.unique_torrents,0);
  const cpu=subset.reduce((s,r)=>s+r.cpu_percent_approx*r.actual_duration_secs/100,0);
  return {rate:total/seconds,cpu:cpu*100/seconds,efficiency:total/cpu};
 };
 const limited=run.phase_tag==='pr2diag';
 const short=run.duration_secs===120,gate=run.duration_secs===1800,bench=run.phase_tag==='pr2main';
 const signed=x=>(x>0?'+':'')+fmt(x,2);
 const card=(title,change,before,after,unit)=>'<div><span>'+title+'</span><strong>'+change+'</strong><small>'+fmt(before,2)+' → '+fmt(after,2)+' '+unit+'</small></div>';
 el.hidden=false;
 let html='<div class="row"><h2>'+t('正常抓取时，暂停功能有多少开销？','How much does pause support cost during crawling?')+'</h2><small>PR #2 · '+(bench?'Bench':'HK')+' · '+(short?'ABBA':gate?'1800 s':'BA')+'</small></div>';
 if(limited){
  html='<div class="row"><h2>'+t('香港机 · 资源诊断','Hong Kong · Resource diagnostics')+'</h2><small>main · CPU 40%</small></div>';
  html+='<p>'+t('仅测试主线。测试服务限制为单核的 40%，采集进程、服务和容器三层数据。单独记录，排除在正常速度对照之外。','Main only. A 40% single-core service quota was enforced. Process, service and container metrics are shown separately. Excluded from normal throughput comparisons.')+'</p>';
 }
 if(gate&&!bench&&!limited){
  const windows=INTERRUPTED.samples,last=windows.at(-1);
  html+='<p>'+t('修订版完成 30 分钟，项目验收门槛为 22.12 条/秒。主线测试中断，未产生最终报告，已排除在排名和相对变化计算之外。','The revised build completed 30 minutes against an absolute rate floor of 22.12/s. Main was interrupted without a final report and is excluded from rankings and relative changes.')+'</p>';
  html+='<details><summary>'+t('主线中断记录','Interrupted main run')+' · '+fmt(windows.length)+t(' 个完整窗口',' complete windows')+' · '+fmt(last.elapsed_s,1)+' s</summary>';
  html+='<p>'+t('最后落盘于 15:50:07，容器 16:18 重启。中断原因未确认，容器内没有找到 OOM 记录。','Last write at 15:50:07, container restarted at 16:18 UTC+8. Cause unknown. No OOM record was available inside the container.')+'</p>';
  html+='<button id="partialDownload">'+t('下载中断记录','Download partial run')+' JSON</button>';
  html+='<div class="scroll">'+table(t(['秒','累计去重','累计 /s','窗口 /s','CPU','RSS MiB','峰值 MiB','丢弃'],['Seconds','Unique','Mean /s','Interval /s','CPU','RSS MiB','Peak MiB','Drops']),windows.map(w=>[fmt(w.elapsed_s,1),fmt(w.unique_torrents),fmt(w.unique_torrents/w.elapsed_s,2),fmt(w.interval_torrents_per_sec,2),fmt(w.cpu_percent_approx,1)+'%',fmt(w.rss_mib,1),fmt(w.peak_rss_mib,1),fmt(w.crawl_stats.hash_queue_dropped)]))+'</div></details>';
 }
 if(runs.length>=2){
 const a=arm(false),b=arm(true);
 if(bench)html+='<p>'+t('原基准机，同一时段先后运行主线 A、修订版 B 各 30 分钟。两轮都自动启动并持续抓取，未主动暂停。单次顺序对照受公网和时段差异影响。','On the original benchmark host, main A ran first and the revised build B followed for 30 minutes each. Both started automatically and ran without a pause. Network and time variation affect a single sequential comparison.')+'</p>';
 if(gate&&!bench)html+='<p>'+t('同机各 30 分钟，B 为重启前修订版，A 为重启后带内存监测的主线复测。系统状态与时段不同，仅作描述性比较。','Same-host 30-minute runs. Revised build B ran first, followed by main A. Both started automatically with no pauses. Time variation can affect this single comparison. The absolute rate floor is 22.12/s.')+'</p>';
 if(!short&&!gate)html+='<p>'+t('修订版 B 与主线 A 各运行 660 秒，先 B 后 A。每个版本只有一轮，时段变化可能造成差异。','The revised build B ran first, followed by main A. Each ran once for 660 s. Time variation can influence the comparison.')+'</p>';
 if(short)html+='<p>'+t('A 为合并前主线，B 为修订版。四轮独立启动，每轮 120 秒，均未触发暂停。两组均速按实际运行时间加权。公网波动和冷启动都会影响对比，短测无法证明零开销。','A is main before the merge. B includes the revised patch. Four fresh 120 s runs with no pauses. Rates use total elapsed time per version. Network noise and cold starts limit the comparison. Short runs cannot prove zero overhead.')+'</p>';
 html+='<div class="arms">'+card(t('去重速率变化','Unique rate change'),signed(100*(b.rate/a.rate-1))+'%',a.rate,b.rate,'/s')+
  card(t('平均 CPU 差值','Mean CPU difference'),signed(b.cpu-a.cpu)+' pp',a.cpu,b.cpu,'%')+
  card(t('每 CPU 秒产出变化','Yield per CPU second'),signed(100*(b.efficiency/a.efficiency-1))+'%',a.efficiency,b.efficiency,'/CPU s')+'</div>';
 }
 const labels=t(['轮次','提交','去重 /s','唯一种子','CPU','峰值 MiB','哈希队列丢弃','UDP 缓冲错误'],['Run','Commit','Unique /s','Unique','CPU','Peak MiB','Hash drops','UDP buffer errors']);
 html+='<div class="scroll">'+table(labels,runs.map(r=>[(r===run?'● ':'')+(gate?'1800 s':'R'+r.run.slice(-1))+' · '+(r.candidate?'B':'A'),r.commit,fmt(rate(r),2),fmt(r.unique_torrents),fmt(r.cpu_percent_approx,2)+'%',fmt(r.peak_rss_mib,1),fmt(r.crawl_stats.hash_queue_dropped),fmt(r.udp_rcvbuf_errors_delta)]))+'</div>';
 const diagnostic=runs.find(r=>r.resource_samples);
 if(diagnostic){
  const samples=diagnostic.resource_samples;
  const min=k=>Math.min(...samples.map(r=>r[k])),max=k=>Math.max(...samples.map(r=>r[k]));
  const change=k=>samples.at(-1)[k]-samples[0][k];
  html+='<h3>'+t('主线复测 · 容器内存','Main retest · Container memory')+'</h3>';
  html+='<div class="signals">'+[
   [t('服务 CPU 均值','Mean service CPU'),fmt(change('service_cpu_usec')/change('epoch')/10000,2)+'%'],
   [t('服务限流周期','Throttled periods'),fmt(change('service_throttled'))+' / '+fmt(change('service_periods'))],
   [t('服务限流累计','Service throttling'),fmt(change('service_throttled_usec')/1e6,1)+' s'],
   [t('可用内存最低','Min available'),fmt(min('available_kib')/1024,1)+' MiB'],
   [t('Swap 最大占用','Max swap used'),fmt(512-min('swap_free_kib')/1024,1)+' MiB'],
   [t('进程 RSS 采样峰值','Peak sampled RSS'),fmt(max('hwm_kib')/1024,1)+' MiB'],
   [t('内存完全阻塞时长','Full memory stalls'),fmt(change('psi_full_us')/1e6,3)+' s'],
   ['OOM kills · cgroup',fmt(change('oom_kill'))],['OOM kills · service',fmt(change('service_kill'))]
  ].map(([k,v])=>'<div><span>'+k+'</span><b>'+v+'</b></div>').join('')+'</div>';
  html+='<p>'+t('主动设置的 CPU 配额会触发服务限流。只有宿主机事件记录才能确认服务商是否曾限制或终止容器。','The configured quota can throttle this service. Confirming a provider-side limit or termination requires host records.')+'</p>';
  html+='<p>'+fmt(samples.length)+t(' 次采样。计数仅覆盖本轮，无法据此判定上次中断的原因。',' observations. Counters cover the retest only and cannot establish the cause of the earlier interruption.')+'</p>';
 }
 if(bench){
  const history=RUNS.find(r=>r.id==='bench_rm9_p43_1800');
  const stages=t(['版本','新 Hash/s','get_peers 成功/s','元数据完成/s','转化率','去重/s'],['Version','New hashes/s','get_peers OK/s','Tasks/s','Conversion','Unique/s']);
  html+='<h3>'+t('抓取过程与历史记录','Pipeline and historical results')+'</h3><div class="scroll">'+table(stages,[history,...runs].filter(Boolean).map(r=>{
   const s=r.crawl_stats,sec=r.actual_duration_secs||r.duration_secs;
   return [r===history?'4.3':r.candidate?'B · PR #2':'A · main',fmt(s.sample_hashes_new/sec,2),fmt(s.get_peers_ok/sec,2),fmt(s.metadata_processed/sec,2),pct(r.unique_torrents,s.metadata_processed),fmt(rate(r),2)];
  }))+'</div><p>'+t('历史 4.3 来自较早日期。转化率为去重产出除以完成的元数据任务。','The 4.3 record is from an earlier date. Conversion divides unique output by completed metadata tasks.')+'</p>';
 }
 el.innerHTML=html+'<p><a href="https://github.com/dhtrawl/dhtrawl-core/pull/2">'+t('查看暂停功能的修改和测试 ↗','Review changes and tests ↗')+'</a></p>';
 if($('partialDownload'))$('partialDownload').onclick=()=>save(JSON.stringify(INTERRUPTED),INTERRUPTED.id+'-partial.json','application/json');
}

function yieldPanel(el){
 el.hidden=false;
 const runs=group().slice().sort((a,b)=>a.run.localeCompare(b.run));
 const pooled=flag=>{
  const rr=runs.filter(r=>r.candidate===flag);
  const sum=f=>rr.reduce((n,r)=>n+f(r),0);
  const seconds=sum(r=>r.actual_duration_secs),cpu=sum(r=>r.actual_duration_secs*r.cpu_percent_approx/100);
  const unique=sum(r=>r.unique_torrents);
  return {rate:unique/seconds,efficiency:unique/cpu,cpu:100*cpu/seconds};
 };
 const a=pooled(false),b=pooled(true);
 const card=(k,av,bv,delta,unit)=>'<div><span>'+k+'</span><strong>'+(delta>0?'+':'')+fmt(delta,2)+unit+'</strong><small>'+fmt(av,2)+' → '+fmt(bv,2)+'</small></div>';
 const order=runs.map(r=>r.candidate?'B':'A').join('');
 const headings=t(['轮次','去重 /s','新哈希 /s','CPU','峰值 MiB','来源验证 v4 / v6','偏向 v4 / v6 / 等权','恢复 TCP / 验证','队列丢弃'],
                  ['Run','Unique /s','New hashes /s','CPU','Peak MiB','Credits v4 / v6','Favor v4 / v6 / neutral','Recovery TCP / verified','Drops']);
 const cells=runs.map(r=>{
  const s=r.crawl_stats;
  const diag=(...keys)=>r.candidate?keys.map(k=>fmt(s[k])).join(' / '):'—';
  return [(r.id===run.id?'● ':'')+'R'+r.run.slice(-1)+' · '+(r.candidate?'B':'A'),fmt(rate(r),2),fmt(s.sample_hashes_new/r.actual_duration_secs,2),
   fmt(r.cpu_percent_approx,2)+'%',fmt(r.peak_rss_mib,1),diag('yield_credit_v4','yield_credit_v6'),
   diag('yield_favor_v4','yield_favor_v6','yield_neutral'),diag('recovery_trial_tcp_starts','recovery_trial_verified'),fmt(s.hash_queue_dropped)];
 });
 el.innerHTML='<div class="row"><h2>'+t('双栈调度与定向恢复','Dual-stack scheduling and targeted recovery')+'</h2><small>6.7 · '+order+'</small></div>'+
  '<p>'+t('A 为合并 PR #2 后的主线，B 同时打开调度与恢复试验。每组按实际时长合并，单轮依次运行，网络波动仍可能影响结果。',
           'A is main after PR #2. B enables both experiments. Rates use total counts and elapsed seconds per arm. These serial runs remain sensitive to network variation.')+'</p>'+
  '<div class="arms">'+card(t('去重 /s','Unique /s'),a.rate,b.rate,100*(b.rate/a.rate-1),'%')+
   card(t('平均 CPU','Mean CPU'),a.cpu,b.cpu,b.cpu-a.cpu,' pp')+
   card(t('每 CPU 秒产出','Unique per CPU second'),a.efficiency,b.efficiency,100*(b.efficiency/a.efficiency-1),'%')+'</div>'+
  '<div class="scroll">'+table(headings,cells)+'</div>'+
  '<p>'+t('来源验证按最初发现哈希的网络计数。每 15 秒重新评估权重，队列积压时提前恢复等权。120 秒短测早于恢复冷却期，不能说明长时表现。',
   'Credits follow the original discovery network. Weights update every 15 seconds and return to neutral early on queue pressure. A 120-second test ends before recovery eligibility and cannot establish long-run yield.')+'</p>';
 if(run.duration_secs>=660){
  const columns=t(['轮次','分界秒数','前段去重 /s','后段去重 /s','新哈希','元数据任务','恢复对照 / 处理','预算拒绝'],
                  ['Run','Boundary (s)','Early unique /s','Later unique /s','New hashes','Metadata tasks','Control / treatment','Budget denied']);
  const byTime=runs.map(r=>{
   const s=r.crawl_stats;
   const p=rows(r).reduce((x,y)=>Math.abs(x.elapsed_s-120)<=Math.abs(y.elapsed_s-120)?x:y);
   return [r.candidate?'B':'A',fmt(p.elapsed_s,1),fmt(p.unique_torrents/p.elapsed_s,2),
    fmt((r.unique_torrents-p.unique_torrents)/(r.actual_duration_secs-p.elapsed_s),2),
    fmt(s.sample_hashes_new),fmt(s.metadata_processed),
    r.candidate?fmt(s.recovery_trial_control)+' / '+fmt(s.recovery_trial_treatment):'—',fmt(s.recovery_trial_budget_denied)];
  });
  el.innerHTML+='<h3>'+t('前 120 秒与后续产出','First 120 seconds and subsequent yield')+'</h3><div class="scroll">'+table(columns,byTime)+'</div>'+
   '<p>'+t('分界取最接近 120 秒的实测窗口。恢复实验在首次失败至少 300 秒后才允许入组，处理组还需通过资源检查。净增益需要入组后完整的 30 分钟随访。',
           'The split uses the nearest saved boundary to 120 seconds. Eligibility starts at least 300 seconds after a first failure. Treatment also needs spare capacity. Net benefit requires 30 minutes of follow-up after assignment.')+'</p>';
 }
}

function recovery(){
 const s=run.crawl_stats, el=$('recovery');
 if(run.phase_tag==='phase69'){
  el.hidden=false;
  const blocks=run.novelty_blocks;
  const body=[false,true].map(candidate=>{
   const active=blocks.slice(60,Math.floor(run.duration_secs/60)*2).filter(b=>b.candidate===candidate);
   const sum=k=>active.reduce((n,b)=>n+b[k],0);
   return [candidate?t('多一个重访名额','One extra revisit'):t('主线','Main'),fmt(active.length),fmt(sum('marginal_dispatched')),fmt(sum('marginal_new')),fmt(sum('marginal_rpc_micros')/1e6,2),fmt(sum('marginal_verified')),fmt(sum('marginal_tracking_evictions')),active.length?fmt(sum('unique_at_delivery')/(30*active.length),2):'—'];
  });
  el.innerHTML='<h2>'+t('到期重访的额外名额','Extra slot for due revisits')+'</h2><p>'+t('前 30 分钟使用主线策略。表内只计此后完整窗口对。来源记录被替换会使可归因验证数偏低。','Main policy for the first 30 minutes. Only subsequent complete pairs are shown. Attribution evictions can reduce credited verifications.')+'</p><div class="scroll">'+table(t(['策略','窗口','标记请求','新哈希','RPC 秒','归因验证','归因记录替换','交付 /s'],['Policy','Blocks','Marked requests','New hashes','RPC s','Attributed verifications','Attribution evictions','Delivered /s']),body)+'</div>';
  return;
 }
 if(run.novelty_blocks){
  el.hidden=false;
  const headings=t(['秒','策略','首次调度新哈希 / RPC秒','重访新哈希 / RPC秒','交付去重数'],['Seconds','Policy','Fresh new / RPC s','Revisit new / RPC s','Unique delivered']);
  const yieldOf=s=>s.rpc_micros?fmt(s.new_hashes*1e6/s.rpc_micros,2):'—';
  const body=run.novelty_blocks.map((b,i)=>[String(i*30)+'–'+fmt(Math.min((i+1)*30,run.actual_duration_secs),1),
   b.candidate?t('实验','Candidate'):t('主线','Control'),yieldOf(b.fresh),yieldOf(b.revisit),fmt(b.unique_at_delivery)]);
  el.innerHTML='<h2>'+t('首次调度节点的采样收益','Sampling yield of fresh nodes')+'</h2><div class="scroll">'+table(headings,body)+'</div><p>'+
   t('采样按发起窗口归组，元数据按交付窗口计数，可能含前一窗口发起的工作。','Samples follow their dispatch block. Deliveries may come from work started in an earlier block.')+'</p>';
  return;
 }
 if(run.phase_tag==='phase67')return yieldPanel(el);
 if(['pr2hk','pr2main','pr2diag'].includes(run.phase_tag))return pausePanel(el);
 if(run.switchback_analysis)return switchbackPanel(el);
 if(run.adaptive_analysis)return adaptivePanel(el);
 if(run.pair_analysis)return mergePanel(el);
 el.hidden=s.recovery_first_failed==null;
 if(el.hidden)return;
 const early=run.early_recovery_trial, trial=run.recovery_trial;
 const smoke=!!run.smoke_timing_secs, scheduled=run.scheduled_recovery_trial;
 const title=scheduled?t('首次失败后主动复查','Proactive checks after a first failure'):early?t('采样去重后提前查询','Early lookup at sample deduplication'):
   trial?t('未尝试 Peer 的单次恢复','One attempt on an untried peer'):t('失败后重新出现','Reappearance after failure');
 const count=k=>s['recovery_trial_'+k];
 const arm=(id,name)=>{
  const y=count(id+'_success'), n=count(id+'_followed');
  return '<div><span>'+name+'</span><strong>'+pct(y,n)+'</strong><small>'+fmt(y)+' / '+fmt(n)+t(' 完成随访',' followed')+'</small></div>';
 };
 const items=(early||scheduled)?[
  [t('额外查询','Extra lookups'),count('lookups')],[t('有效回复','Replies'),count('lookup_ok')],
  [t('含可用 Peer','With peers'),count('lookup_values')],[t('含未试 Peer','Untried peers'),count('lookup_untried')]
 ]:[
  [t('首次获取失败','First failures'),s.recovery_first_failed],
  [t('再次出现被拦截','Blocked again'),s.recovery_blocked],
  [t('未试 Peer · 查询','Untried · query'),s.recovery_untried_values],
  [t('未试 Peer · 宣告','Untried · announce'),s.recovery_untried_announce]];
 if(trial)items.push([t('额外 TCP','Extra TCP'),count('tcp_starts')],[t('校验成功','Verified'),count('verified')]);
 let html='<div class="row"><h2>'+title+'</h2><small>'+t('抽样','SAMPLE')+' · 1/1024</small></div>';
 if(trial){
  const n=count('treatment_followed'),m=count('control_followed');
  const delta=n&&m?100*(count('treatment_success')/n-count('control_success')/m):null;
  html+='<div class="arms">'+arm('treatment',smoke?t('实验组 · 60 秒','Treatment · 60 s'):t('实验组 · 30 分钟','Treatment · 30 min'))+arm('control',smoke?t('对照组 · 60 秒','Control · 60 s'):t('对照组 · 30 分钟','Control · 30 min'))+
   '<div><span>'+t('恢复率差 · 百分点','Difference · pp')+'</span><strong>'+(delta>0?'+':'')+fmt(delta,2)+'</strong><small>'+fmt(count('treatment')+count('control')-n-m)+t(' 个随访不足',' incomplete')+'</small></div></div>';
 }
 html+='<div class="signals">'+items.map(([k,v])=>'<div><span>'+k+'</span><b>'+fmt(v)+'</b></div>').join('')+'</div>';
 if(trial){
  html+='<p>'+t('实验组 / 对照组已分配 ','Assigned to treatment / control ')+fmt(count('treatment'))+' / '+fmt(count('control'))+
   t('，预算拒绝 ',' · Budget denials ')+fmt(count('budget_denied'))+t('。组间差值按完整随访样本计算，保留预算拒绝。校验成功数包含随访不足的尝试。',' · The unadjusted difference includes budget denials with complete follow-up. Verified attempts include incomplete follow-up.')+'</p>';
  if(early && !count('treatment_followed') && !count('control_followed'))html+='<p>'+t('本次运行没有完成 30 分钟随访的样本，恢复率暂不可计算。','No assignment completed 30 minutes of follow-up. Recovery rates are unavailable.')+'</p>';
  if(scheduled){
   const names=smoke?['after_20s','after_40s']:['after_10m','after_20m'];
   const labels=[t('对照组 · 再次出现','Control · reactive'),t('实验组 · 再次出现','Treatment · reactive'),...(smoke?['+20 s','+40 s']:['+10 min','+20 min'])];
   html+='<p>'+(smoke?t('HK 原测试机使用加速时间。冷却 10 秒，随访 60 秒，仅用于验证流程。','Accelerated HK check with a 10 s cooldown and 60 s follow-up. Use for functional validation only.'):t('两组均保留一次再次出现时的查询，实验组还会在首次失败后 10 和 20 分钟复查。','Both arms keep one reactive lookup. Treatment adds checks 10 and 20 minutes after failure.'))+'</p>';
   if(smoke)html+='<p>'+t('待采样节点队列容量','Frontier capacity')+' · '+fmt(run.frontier_queue_cap)+'</p>';
   html+='<div class="scroll">'+table(t(['轮次','查询','TCP','校验成功','未触发补抓前查询','其中成功'],['Round','Lookups','TCP','Verified','Before reactive lookup','Verified subset']),
    ['control','reactive',...names].map((k,i)=>[labels[i],...['lookups','tcp_starts','verified','lookups_without_signal','verified_without_signal'].map(f=>fmt(s['schedule_'+k+'_'+f]))]))+'</div>';
  }
  if(run.strata.length){
   const label={scheduled_failure:t('首次失败','First failure'),values:'get_peers',announce:'announce_peer',ignored_sample:t('采样去重','Sample dedup')};
   html+='<details><summary>'+t('按入组时间与来源查看','By enrollment time and source')+'</summary><div class="scroll">'+table(
    t(['时段','来源','实验组成功 / 随访','实验组','对照组成功 / 随访','对照组'],['Hour','Source','Treatment successes / followed','Treatment','Control successes / followed','Control']),
    run.strata.filter(a=>a.control.assigned+a.treatment.assigned).map(a=>[a.from_hour+'–'+(a.from_hour+4)+'h',label[a.source],
     ...[a.treatment,a.control].flatMap(b=>[fmt(b.successful)+' / '+fmt(b.followed),pct(b.successful,b.followed)])]))+'</div></details>';
  }
 } else html+='<p>'+t('仅被动观测。再次出现不保证能取回元数据。','Passive observation only. A new signal does not guarantee recovery.')+'</p>';
 el.innerHTML=html;
}

function plot(){
 chart?.destroy();
 const delta=ref?100*(rate(run)/rate(ref)-1):0;
 $('delta').innerHTML=ref?'<div class="delta"><span>'+t('去重均速对比','Unique rate vs')+' · '+ref.label+'</span><b>'+(delta>=0?'+':'')+fmt(delta,2)+'%</b><span>'+t('唯一种子差额 ','Unique difference ')+(run.unique_torrents>ref.unique_torrents?'+':'')+fmt(run.unique_torrents-ref.unique_torrents)+'</span></div>':'';

 const scale=run.duration_secs>=3600?3600:run.duration_secs>=1800?60:1,unit=scale===3600?'h':scale===60?'m':'s';
 const colors=['#51e0be','#81acff'];
 const lines=[run,ref].filter(Boolean).map((r,i)=>{
  const key=metric==='cpu_percent_approx'&&!r.fields.includes(metric)?'cpu':metric;
  const raw=rows(r).filter(x=>x[key]!=null);
  return {label:r.label,data:raw.map(x=>({x:x.elapsed_s/scale,y:x[key]})),borderColor:colors[i],pointRadius:raw.length<10?3:0,pointHoverRadius:4,borderWidth:i?1.5:2,fill:!i,backgroundColor:ctx=>{
   const g=ctx.chart.ctx.createLinearGradient(0,0,0,280);g.addColorStop(0,colors[i]+'42');g.addColorStop(1,colors[i]+'00');return g;
  }};
 });
 $('legend').innerHTML=lines.map(l=>'<span style="color:'+l.borderColor+'">'+l.label+(l.data.length?'':t(' · 无记录',' · unavailable'))+'</span>').join('');
 txt('resolution',run.points.length+t(' 个窗口 · 横轴为运行时间',' windows · elapsed time')+' ('+unit+')');
 const axis={grid:{color:'#20313e'},ticks:{color:'#9daebe',maxTicksLimit:8}};
 chart=new Chart($('chart'),{type:'line',data:{datasets:lines.reverse()},options:{animation:false,maintainAspectRatio:false,interaction:{intersect:false,mode:'nearest',axis:'x'},plugins:{legend:{display:false},tooltip:{callbacks:{title:items=>fmt(items[0].parsed.x,3)+' '+unit,label:item=>item.dataset.label+'  '+fmt(item.parsed.y,2)}}},scales:{x:{...axis,type:'linear',min:0,max:Math.max(run.duration_secs,...[run,ref].filter(Boolean).map(r=>r.points.at(-1)[r.fields.indexOf('elapsed_s')]))/scale,ticks:{...axis.ticks,callback:x=>fmt(x)+unit}},y:{...axis,beginAtZero:true}}}});
}
function table(headers,body){
 return '<table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+body.map(row=>'<tr>'+row.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
}
function details(){
 buttons('tabs',[[0,t('失败与重试','Retries')],[1,t('采样窗口','Windows')],[2,t('全部指标','Counters')]],tab,k=>{tab=k;details()});
 const s=run.crawl_stats;
 let note='',html='';
 if(tab===0){
  note=t('这里统计的是处理事件。同一个 Hash 可以多次失败，重试派发后也可能没有获得 Peer。现有日志无法计算失败后重新活跃的独立资源数。','Events can repeat for one hash. Dispatched retries may return no peers. These counters cannot identify how many distinct failed resources later became active.');
  if(run.phase_tag)note=t('这里按事件统计，同一资源可以重复计数。按 Hash 抽样的统计见上方恢复面板。','Events can repeat for one resource. The recovery panel tracks sampled hashes.');
  const keys=['metadata_failed','metadata_all_peers_failed','metadata_no_peers','metadata_retries_sent','metadata_retry_success','metadata_duplicate_skipped','peer_timeout','inbound_get_peers_enqueued','inbound_direct_peer_success','ignore_hashes_rotations','metadata_seen_rotations'];
  const names=t(['元数据获取失败','所有 Peer 失败','无 Peer','重试派发','重试成功','元数据去重跳过','Peer 超时','被动查询入队','入站直连成功','Hash 过滤器轮换','元数据过滤器轮换'],['Metadata failures','All peers failed','No peers','Retries sent','Retry successes','Duplicates skipped','Peer timeouts','Inbound queries queued','Direct successes','Hash rotations','Metadata rotations']);
  html=table([t('事件','Event'),run.label,...(ref?[ref.label]:[]),t('计数器','Counter')],keys.map((k,i)=>[names[i],fmt(s[k]),...(ref?[fmt(ref.crawl_stats[k])]:[]),'<code>'+k+'</code>']));
 }else if(tab===1){
  note=t('每行对应一个实际采样窗口。新增、处理、成功与重试列由累计计数差分得到。旧版最后一个窗口可能早于运行终点。','Each row represents a recorded interval. New hashes, processed, successful and retry counts are differences of cumulative values. Older series can end before the run summary.');
  html=table(t(['已运行 (s)','产出/s','累计产出','CPU %','RSS MiB','新增 Hash','元数据处理','成功','重试派发','重试成功','节点'],['Elapsed (s)','Rate /s','Total','CPU %','RSS MiB','New hashes','Processed','Success','Retries','Retry OK','Nodes']),rows(run).map((x,i,a)=>[fmt(x.elapsed_s,2),fmt(x.interval_torrents_per_sec,2),fmt(x.total_torrents),fmt(x.cpu_percent_approx??x.cpu,2),fmt(x.rss_mib,1),...['sample_hashes_new','metadata_processed','metadata_success','metadata_retries_sent','metadata_retry_success'].map(k=>fmt(diff(x[k],i?a[i-1][k]:0))),fmt(x.ktable_nodes)]));
 }else{
  const items=[];
  for(const [k,v] of Object.entries(run)){
   if(typeof v==='number'||typeof v==='boolean')items.push(['run',k,v]);
   else if(v&&!Array.isArray(v)&&typeof v==='object')for(const [key,value] of Object.entries(v))items.push([k,key,value]);
  }
  note='Version '+run.version+' · '+run.file+(run.modified_utc?' · '+t('文件修改时间 ','File modified ')+run.modified_utc:'');
  html=table([t('指标','Metric'),t('分组','Group'),t('原始值','Value')],items.map(([g,k,v])=>['<code>'+k+'</code>',g,v]));
 }
 $('data').innerHTML='<p>'+note+'</p><div class="scroll">'+html+'</div>';
}
function save(content,name,type){
 const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([content],{type}));link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}
function archive(){
 const query=$('search').value.trim().toLowerCase();
 const list=RUNS.filter(r=>(!$('filter').value||r.duration_secs===+$('filter').value)&&[r.file,r.label,r.commit].join(' ').toLowerCase().includes(query));
 txt('count',list.length+' / '+RUNS.length);
 $('table').innerHTML=table(t(['运行','时长','均速 /s','唯一种子','CPU %','峰值 MiB','元数据成功率','UDP 接收错误','窗口','提交'],['Run','Duration','Rate /s','Unique','CPU %','Peak MiB','Meta yield','UDP buffer errors','Windows','Commit']),list.map(r=>['<button>'+r.label+' ↗</button>',periods[r.duration_secs],fmt(rate(r),2),fmt(r.unique_torrents),fmt(r.cpu_percent_approx,2),fmt(r.peak_rss_mib,1),pct(r.crawl_stats.metadata_success,r.crawl_stats.metadata_processed),fmt(r.udp_rcvbuf_errors_delta),r.points.length,r.commit||'—']));
 [...$('table').querySelectorAll('button')].forEach((b,i)=>{b.onclick=()=>select(list[i],true);if(list[i]===run)b.closest('tr').className='selected'});
 $('csv').onclick=()=>{
  const records=list.map(r=>({...Object.fromEntries(Object.entries(r).filter(([,v])=>typeof v!=='object')),...r.crawl_stats}));
  const keys=Array.from(new Set(records.flatMap(Object.keys)));
  save([keys.join(','),...records.map(r=>keys.map(k=>r[k]??'').join(','))].join('\r\n'),'dhtrawl.csv','text/csv');
 };
 $('csv').disabled=!list.length;
}
function mesh(){
 const c=$('mesh'),w=c.clientWidth,h=c.clientHeight;
 c.width=w*2;c.height=h*2;
 const g=c.getContext('2d');g.scale(2,2);
 for(let j=0;j<23;j++){
  g.beginPath();g.strokeStyle='rgba(76,218,193,'+(.08+j*.008)+')';
  for(let i=0;i<=92;i++){
   const x=w*i/92,y=h*(.49+.18*Math.sin(i*.115+j*.062)+.085*Math.sin(i*.19-j*.06)+(j-11)*.017);
   g.lineTo(x,y);
   if((i*13+j*7)%53===0){g.fillStyle='#74edd5';g.fillRect(x-1,y-1,2.5,2.5)}
  }g.stroke();
 }
}
$('search').oninput=archive;
$('lang').onclick=()=>{en=!en;localStorage.setItem('lang',en?'en':'zh');render()};
$('download').onclick=()=>{const {fields,points,...meta}=run;save(JSON.stringify({...meta,samples:rows(run)}),run.id+'.json','application/json')};
window.addEventListener('resize',mesh);
render();mesh();
