# dhtrawl · Benchmark Atlas

[GitHub Pages](https://dhtrawl.github.io/page/) · [Phase 6.1](https://dhtrawl.github.io/page/#phase61-24h) · [数据来源 / Sources](https://github.com/dhtrawl/dhtrawl-core/blob/main/docs/benchmark.md)

下载根目录的 [index.html](https://github.com/dhtrawl/page/raw/refs/heads/main/index.html) 即可离线浏览。归档收录 69 次公网 DHT 实测和 12,691 个窗口，保留原来的 39 次实测。筛选结果可导出 CSV，单次运行可导出包含时序和恢复分组的 JSON。仅发布聚合指标，不收录 Peer 地址、Hash、资源名称或原始网络响应。

Download the root index.html for offline viewing. The archive holds 69 real DHT runs and 12,691 windows, including the original 39 runs. Export filtered summaries as CSV or one run with time series and trial strata as JSON. Only aggregates are published. Peer addresses, hashes, resource names and raw responses are excluded.

Phase 6.1 在去重时对符合条件的未试 Peer 做随机对照。24 小时内，完成 30 分钟随访的实验组恢复 61/957，对照组 0/963。共 913 次额外 TCP 尝试，校验成功 63 次。Phase 6.2 在更早的采样去重时分组，入组条件不同，需分开计算组间差异。短测不足 30 分钟随访时，恢复率显示为横线。

Phase 6.1 randomized eligible hashes with untried peers at metadata deduplication. At 24 hours, recovery among fully followed assignments was 61/957 versus 0/963. In total, 913 extra TCP attempts yielded 63 verified results. Phase 6.2 enrolls earlier at sample deduplication. Compare the arms within each experiment. A dash indicates missing data or no completed follow-up.

按时长分组，均速按全程唯一种子数和实际时间计算。早期采样可能早于终点。缺失指标显示为横线。文件修改时间仅作溯源。版本、协议栈、运行时间与网络环境均可能影响对比。

Runs are grouped by duration. Rankings use reported unique throughput over elapsed time. Older samples can stop before the final summary. Dashes mark unavailable metrics. File modification timestamps are for provenance only. Versions, IP modes, start times and network conditions vary.

## 更新 / Refresh

在归档主机只读运行提取脚本，输出到本地。只发布 public 目录。GitHub Pages 来源选择 GitHub Actions。

Run the read-only extractor against the archives, saving output locally. Only public is published. Set the Pages source to GitHub Actions.

```sh
ssh "$ARCHIVE_HOST" 'nice -n 19 python3 -' < scripts/extract.py > /tmp/host.jsonl
python3 scripts/extract.py "$CORE"/docs/data/{long24h,phase2-24h,phase2-4h,phase25-4h,step1-v6-4h}.json > /tmp/early.jsonl
python3 scripts/build.py /tmp/host.jsonl /tmp/early.jsonl
python3 scripts/bundle.py
node scripts/check.js
```

Chart.js 4.4.9 · [MIT](public/chart-license.txt)

### 分阶段同步 / Incremental sync

在每个阶段结束后，用 `scripts/extract.py` 读取该阶段已完成的 `.summary.json` 及对应的 `.jsonl`，再合并到既有归档。新版本需登记提交号和来源目录。运行中的空文件不入榜。长测归档的批量提取安排在机器空闲时。

After a stage finishes, extract its completed summary and matching windows. Register any new version and source directory before merging. Empty reports from active runs are skipped. Batch extraction of long archives is reserved for idle periods.

```sh
ssh "$ARCHIVE_HOST" "nice -n 19 python3 - '$COMPLETED_SUMMARY'" < scripts/extract.py > /tmp/completed.jsonl
python3 scripts/build.py --merge /tmp/completed.jsonl
python3 scripts/bundle.py
node scripts/check.js
```

## Phase 6.3 · HK

[默认负载 / Default](https://dhtrawl.github.io/page/#phase63hk-120-r1) · [低负载 / Reduced load](https://dhtrawl.github.io/page/#phase63hk-120-r4)

原测试机四轮加速验证使用 10 秒冷却、20 和 40 秒复查、60 秒随访。前两轮使用默认队列，后两轮将节点队列容量降到 2。每种配置单独排名。短测仅用于验证复查流程。

Four accelerated checks on the original host used a 10 s cooldown, 20 and 40 s checks and 60 s follow-up. The first pair used the default frontier. The second pair limited it to two entries. Each profile has its own ranking. These checks only validate the recovery workflow.

## Phase 6.4 · HK ABBA

[配对恢复与整机比较 / Paired recovery and host rates](https://dhtrawl.github.io/page/#phase64hk-120-r2) · [模型和证明](https://dhtrawl.github.io/dhtrawl-core/peer-merge.html) · [Analysis and proof](https://dhtrawl.github.io/dhtrawl-core/peer-merge.en.html)

同一二进制按 A、B、B、A 顺序串行运行。A 关闭合并，B 只在首批候选全部失败、仍有尝试预算且存在新 Peer 时随机补试。30 秒内完整配对、直接校验和整机产出分开统计。这批数据独立于加速短测。四轮一起合并以保留预先确定的对比顺序。

One binary runs sequentially in A, B, B, A order. A disables merging. B randomizes a single fresh endpoint after primary failure when the attempt budget allows. Complete 30 s pairs, direct verifications and host output are reported separately. This group is independent of accelerated checks. Merge all four runs together to preserve the planned comparison.

```sh
python3 -B scripts/peer_merge.py
python3 -B -m unittest discover -s scripts -p test_peer_merge.py
```

## Phase 6.5 · HK ABBA

[配对成功率与双栈调度 / Outcomes and dual-stack scheduling](https://dhtrawl.github.io/page/#phase65hk-120-r2) · [推导和边界](https://dhtrawl.github.io/dhtrawl-core/adaptive-peers.html) · [Proof and limits](https://dhtrawl.github.io/dhtrawl-core/adaptive-peers.en.html)

A 使用默认策略。两轮 B 按来源产出调整双栈调度，任务按查询节点地址族配对，随机对其中一个任务启用在线排序和候选替换。双方随访满 20 秒才计入成功率差。TCP 和替换计数覆盖全部入组任务。

A uses the default policy. Both B runs adapt scheduling to source yield. Within each lookup family one job per pair is randomized to online scoring and candidate replacement. Both jobs need 20 seconds of follow-up for the paired comparison. TCP and replacement counts include all enrolled jobs.

```sh
python3 -B scripts/adaptive_peers.py
python3 -B -m unittest discover -s scripts -p 'test*.py'
```

## Phase 6.6 · HK switchback

[独立复验 / Replication](https://dhtrawl.github.io/page/#phase66hk-1800) · [双栈调度实验 / Scheduler experiment](https://dhtrawl.github.io/page/#phase66hk-660) · [时长模型](https://dhtrawl.github.io/dhtrawl-core/family-switchback.html) · [Duration model](https://dhtrawl.github.io/dhtrawl-core/family-switchback.en.html)

两轮 120 秒用于流程检查。660 秒主实验预热 60 秒，十个分钟内分别随机选择 AB 或 BA，每段 30 秒。独立的 1,800 秒复验包含 29 对，不合并筛选数据。只改变采样来源权重。主比较使用后 15 秒的去重产出。公开每段六个 5 秒计数，支持复算和敏感性分析。

Two 120 s checks precede the 660 s primary run. After 60 s of warm-up, each of ten minutes independently randomizes two 30 s blocks to AB or BA. The independent 1,800 s replication tests 29 pairs separately. Only sample-source weights change. Primary outcomes use distinct outputs in the final 15 s. Six five-second counts per block support sensitivity checks.

```sh
python3 -B scripts/switchback.py
python3 -B -m unittest discover -s scripts -p 'test*.py'
```
