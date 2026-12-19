"""Reproduce the CppPerfTrack sorting report on Linux with Python 3.

From a checkout of https://github.com/MrNeBwa/CppPerfTest run:

    cmake -B build -DCMAKE_BUILD_TYPE=Release
    cmake --build build
    python3 -m pip install -r scripts/requirements.txt
    python3 /path/to/benchmark.py

The timings include shell and Python startup, generating the seeded list,
and sorting. Each plotted pair comes from a single run, selected by median
elapsed time for its input size. Results depend on the machine and its load.
"""

import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile


ROOT = Path.cwd()
SIZES = (250_000, 500_000, 750_000, 1_000_000)
STYLE = """figure.facecolor: 111121
axes.facecolor: 111121
axes.titlecolor: F2F2FF
axes.titleweight: bold
axes.titlepad: 17
axes.axisbelow: True
axes.spines.top: False
axes.spines.left: False
axes.spines.right: False
axes.spines.bottom: False
axes.labelcolor: b7b7cd
axes.grid: True
axes.grid.axis: y
axes.ymargin: 0.1
axes.xmargin: 0.07
grid.color: 32324a
xtick.color: b7b7cd
ytick.color: b7b7cd
xtick.major.size: 0
xtick.major.pad: 10
ytick.major.size: 0
ytick.major.pad: 5
font.sans-serif: Fira Sans, DejaVu Sans
font.size: 12.5
savefig.dpi: 144
"""


def measure(size, directory):
    task = f"{size:,}"
    command = (
        "python3 -c 'from random import Random; r=Random(42); "
        f"values=[r.random() for _ in range({size})]; "
        "values.sort(); print(len(values), flush=True)'"
    )
    # The CLI writes one metrics.json per invocation. Discard stale output
    # and check the child command independently of the profiler exit code.
    metrics_file = directory / "metrics.json"
    metrics_file.unlink(missing_ok=True)
    execution = subprocess.run(
        [ROOT / "build" / "CppPerfTrack", task, command],
        cwd=directory, capture_output=True, check=True, text=True,
    )
    if str(size) not in execution.stdout.splitlines():
        raise RuntimeError(f"Workload failed: {execution.stderr}")
    row, = json.loads(metrics_file.read_text())
    if row["name"] != task or not all(
        row[key] > 0 for key in ("cpu_time_ms", "duration_ms", "memory_kb")
    ):
        raise ValueError(f"Invalid metrics: {row}")
    return row


def main():
    runs = {size: [] for size in SIZES}
    with tempfile.TemporaryDirectory() as tmp:
        for _ in range(5):
            for size in SIZES:
                runs[size].append(measure(size, Path(tmp)))

    selected = [
        sorted(rows, key=lambda row: row["duration_ms"])[len(rows) // 2]
        for rows in runs.values()
    ]
    output = Path(tempfile.mkdtemp(prefix="sorting-report-", dir=ROOT))
    (output / "trials.json").write_text(json.dumps(runs, indent=2) + "\n")
    (output / "median-runs.json").write_text(json.dumps(selected, indent=2) + "\n")
    (output / "matplotlibrc").write_text(STYLE)
    subprocess.run(
        [sys.executable, ROOT / "scripts" / "dashboard.py", "--input", "median-runs.json"],
        cwd=output, check=True, env=dict(os.environ, MPLBACKEND="Agg"),
    )
    print(f"Results saved in {output}")


if __name__ == "__main__":
    main()
