# dhtrawl · Benchmark Atlas

[GitHub Pages](https://dhtrawl.github.io/page/) · [Phase 6.2](https://dhtrawl.github.io/page/#phase62-24h) · [Phase 6.1](https://dhtrawl.github.io/page/#phase61-24h) · [数据来源 / Sources](https://github.com/dhtrawl/dhtrawl-core/blob/main/docs/benchmark.md)

下载根目录的 [index.html](https://github.com/dhtrawl/page/raw/refs/heads/main/index.html) 即可离线浏览。归档收录 96 次公网 DHT 实测和 15,346 个窗口，保留原来的 39 次实测。筛选结果可导出 CSV，单次运行可导出包含时序和恢复分组的 JSON。仅发布聚合指标，不收录 Peer 地址、Hash、资源名称或原始网络响应。

Download the root index.html for offline viewing. The archive holds 96 real DHT runs and 15,346 windows, including the original 39 runs. Export filtered summaries as CSV or one run with time series and trial strata as JSON. Only aggregates are published. Peer addresses, hashes, resource names and raw responses are excluded.

Phase 6.1 在去重时对符合条件的未试 Peer 做随机对照。24 小时内，完成 30 分钟随访的实验组恢复 61/957，对照组 0/963。共 913 次额外 TCP 尝试，校验成功 63 次。Phase 6.2 全天完整随访恢复 50/5,454 (0.92%)，对照 0/5,454 (0.00%)。Phase 6.2 在更早的采样去重时分组，入组条件不同，需分开计算组间差异。短测不足 30 分钟随访时，恢复率显示为横线。

Phase 6.1 randomized eligible hashes with untried peers at metadata deduplication. At 24 hours, recovery among fully followed assignments was 61/957 versus 0/963. In total, 913 extra TCP attempts yielded 63 verified results. For Phase 6.2 the corresponding day-long results were 50/5,454 (0.92%) versus 0/5,454 (0.00%). Phase 6.2 enrolls earlier at sample deduplication. Compare the arms within each experiment. A dash indicates missing data or no completed follow-up.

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

## PR #2 · HK

[120 s · ABBA](https://dhtrawl.github.io/page/#pr2hk-120-r2) · [660 s · BA](https://dhtrawl.github.io/page/#pr2hk-660-r1) · [1800 s](https://dhtrawl.github.io/page/#pr2hk-1800) · [PR #2](https://github.com/dhtrawl/dhtrawl-core/pull/2)

A 为主线 `16ec5ef`，B 为修订版 `f9812e5`。同机串行，均为正常抓取。分时长显示实测均速、CPU、内存和丢弃计数。香港机主线 30 分钟复测中断，36 个完整窗口单列在香港机 30 分钟面板，不参与排名。中断原因未确认。

A is main `16ec5ef` and B is the revised patch `f9812e5`. Runs were serial on one host with crawling active throughout. Compare throughput, CPU, memory and drops within each duration. The Hong Kong main run was interrupted. Its 36 complete windows are listed separately in the HK 30-minute panel and excluded from rankings. The cause is unknown.

## 短测与长期表现 / Early versus later rates

用 `python3 -B scripts/horizon.py` 复算。只保留逐窗去重计数完整的长测，取离分界点最近的窗口，用实际秒数计算前段与剩余时段的去重速率。两段无重叠。比较每两次运行的快慢顺序是否保持一致，平局计半。同一轮参与多次比较，配对不能看作独立样本。

Run `python3 -B scripts/horizon.py` to reproduce. Keep long runs with complete per-window unique counters. Use the closest recorded boundary and actual durations to split early output from later output without overlap. Each pair of runs earns one point for keeping the same order and half a point for a tie. Comparisons share runs and are dependent.

| 目标时长 / Horizon | 运行 / Runs | 前段 / Prefix | 与剩余时段同序 / Same order in remainder |
|---|---:|---:|---:|
| 4 h | 12 | 10 min | 38/66 (57.6%) |
| 4 h | 12 | 30 min | 40/66 (60.6%) |
| 4 h | 12 | 60 min | 45/66 (68.2%) |
| 4 h | 12 | 120 min | 39/66 (59.1%) |
| 24 h | 5 | 10 min | 10/10 (100%) |
| 24 h | 5 | 30 min | 8/10 (80%) |
| 24 h | 5 | 4 h | 3/10 (30%) |
| 24 h | 5 | 12 h | 1/10 (10%) |

这组探索性回看没有独立验证集。仅 5 次全天运行，前 10 分钟同序不能证明可用短测代替全天测试。6.2 前半天 49.91 条/秒，后半天 10.84 条/秒，分别排在最前和最后。

This retrospective has no held-out validation set. With only five day runs, perfect ordering at 10 minutes cannot validate a shortcut. Phase 6.2 went from first in the initial 12 hours at 49.91/s to last in the remaining 12 hours at 10.84/s.

[原基准机 30 分钟对照 / Original benchmark host, 30 min](https://dhtrawl.github.io/page/#pr2main-1800-r2)

先运行主线 A，再运行修订版 B。服务全程不暂停。原基准机、香港机、历史 4.3 分别标注，避免混算不同机器和时段的均速。

Main A ran first, then the revised B, with crawling active throughout. The original host, Hong Kong and historical 4.3 results are labeled separately to keep different environments and dates distinct.

### 全天分段 / Daily segments

[6.1 全天记录 / Phase 6.1](https://dhtrawl.github.io/page/#phase61-24h) 支持按 2、4、6、12 小时分段。按最接近分界点的实测窗口取差，再除以实际秒数。末段相对首段描述单轮变化。近期五轮全天数据可逐轮对照，未校正日期和网络差异。

Choose 2, 4, 6 or 12 hours. Differences between the nearest saved counters are divided by actual elapsed seconds. The final-to-first ratio describes one run. Comparisons across the five recent full days are unadjusted for network and date.

### 香港机限额诊断 / Hong Kong quota diagnostic

[40% CPU](https://dhtrawl.github.io/page/#pr2diag-1800) 在单独的测试服务内采集进程、服务和容器指标。运行脚本先核验二进制和 CPU 配额，复测单列。历史中断原因仍待确认。

A dedicated service recorded process, service and container counters after verifying the binary and the quota. The diagnostic has a separate group. The earlier interruption remains unexplained.

```sh
cd /var/tmp/pr2diag-16ec5ef-20270101
systemd-run --unit=dhtrawl-pr2-hk-check --property=Type=exec --property=CPUQuota=40% --property=OOMPolicy=continue --property=MemoryAccounting=yes --property=Restart=no /bin/bash "$PWD/hk-resource-check.sh" 40
```

### Phase 6.7

[120 秒 ABBA / 120s ABBA](https://dhtrawl.github.io/page/#phase67-120-r2) · [实验分支 / Branch](https://github.com/dhtrawl/dhtrawl-core/tree/feat/phase67-adaptive-yield)

A 使用合并 PR #2 后的主线 `11050be`。B 使用 `f591750`，增加 `--allow-ipv6 --adaptive-yield --recovery-trial` 中的后两个开关，两组都允许 IPv6。原始目录中的 `c0b7e19` 是 B 的 Git 树标识。按轮次保留恢复连接数和调度方向。120 秒内尚未到达 300 秒冷却期。

A runs main `11050be` after PR #2. B uses `f591750` and enables `--adaptive-yield --recovery-trial`. Both allow IPv6. The archive directory uses B's Git tree prefix `c0b7e19`. Recovery attempts and scheduling decisions are recorded separately. The 120-second tests end before the 300-second cooldown.

[660 秒同机对照 / 660-second comparison](https://dhtrawl.github.io/page/#phase67-660-r1)

顺序为 B → A，展示整轮均速和约 120 秒前后的分段结果。恢复分组只记录已发生的事件，未满随访的记录不作失败处理。

B ran before A. The comparison separates overall throughput from the intervals before and after the saved boundary nearest 120 seconds. Incomplete recovery follow-up does not count as failure.

### 6.8 六小时离线回放 / Six-hour offline replay

运行 `python3 scripts/novelty_replay.py` 可用归档中的 360 对随机窗口复算。前四小时从主线和九条历史收益规则中选择，最后两小时按已选规则顺序回放。按过去 15 分钟的元数据交付选择策略，后两小时在 120 对中选择实验策略 28 次，相比固定主线的交付代理指标为 −0.48 条/秒。该值来自同一条已发生的轨迹，调度改变后的队列与跨窗口交付需要在线验证。

The selected 15-minute delivery rule lost 0.48 unique deliveries/s against fixed main in the final two hours. Replay uses the historical queue and delivery times. Among admitted requests, fresh versus revisit new hashes per RPC second went from 11.83 versus 7.89 in hour one to 0.84 versus 1.43 in hour six. The previous five-minute winner predicted 16 of 24 late windows correctly. Always predicting revisit scored 19 of 24. The marginal return of adding a revisit is unknown.

已获准发出的重访请求在末小时的每 RPC 秒新增收益较高。前五分钟的优势方向仅预测对末段 24 个窗口中的 16 个，固定预测重访占优则为 19 个。增加一份重访预算的边际产出仍需受控试验。

### Phase 6.9 · 到期重访预算 / Due revisit budget

[运行数据 / Run data](https://dhtrawl.github.io/page/#phase69-120-r2)

前 30 分钟使用主线策略。之后随机安排相邻的 30 秒对照窗口。常规重访配额用尽、有重访到期并且新节点队列非空时，实验组可把批次中的一个位置给重访。对照组标记原本选出的新节点。两组保留主线首次调度评分。比较标记请求的 RPC 秒、新哈希、按发现窗口归因的首次验证，以及全体请求的去重交付。只有已占用全部常规重访名额的批次才可能受影响。

Both arms retain main scoring. After 30 minutes, adjacent randomized 30-second blocks compare one additional due revisit with the ordinary fresh pick when both queues offer work and the usual revisit allowance has been used. Attribution uses the source generation and a bounded lookup table. The archive includes tracking evictions. Late completions and pending work at shutdown can reduce credited totals.

### 持续观测 / Continuous measurements

[无人值守实测与逐小时曲线 / Autonomous runs and hourly curves](https://dhtrawl.github.io/page/continuous/)

自动归档每轮的二进制摘要、配置、时间窗口、实验归因和完成状态。私有原始备份在归档机上校验。小时曲线使用实际秒数和计数差。

Each record preserves the pinned digest, settings, measured windows, experiment attribution and completion status. Private raw backups are verified on the archive host. Hourly curves use observed counter differences and elapsed seconds.
