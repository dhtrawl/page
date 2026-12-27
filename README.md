# dhtrawl · Benchmark Atlas

[GitHub Pages](https://dhtrawl.github.io/page/) · [数据来源 / Sources](https://github.com/dhtrawl/dhtrawl-core/blob/e0ed94a/docs/benchmark.md)

下载根目录的 [index.html](https://github.com/dhtrawl/page/raw/refs/heads/main/index.html) 即可单文件离线浏览。收录 39 次公网 DHT 实测和 7,788 个窗口。其中 34 次来自测试机归档，5 次来自核心仓库的早期记录。排除模拟、空文件及重复压缩副本。Phase 4 的汇总指标来自上方基准文档。CSV 按筛选导出，JSON 包含当前运行的数值时序。重试事件无法识别独立资源的复活情况。

Download the root index.html for offline viewing. The archive contains 39 public DHT runs and 7,788 windows, including 34 host archives and five earlier core records. Simulations, empty files and redundant compact copies are excluded. The linked benchmark table supplies Phase 4 summary fields. Filtered exports are CSV. Run JSON contains numerical samples. Retry events cannot measure distinct resource recoveries.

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
