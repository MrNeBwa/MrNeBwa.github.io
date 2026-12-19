#!/usr/bin/env python3
"""Check CoreKV recovery from a process crash. Run on Linux with Python 3.9+.

git clone https://github.com/MrNeBwa/CoreKV.git
git -C CoreKV checkout 918250a38ed4d164ec2d12c41c729877239bcedc
cmake -S CoreKV -B build && cmake --build build --parallel 4
python3 verify_recovery.py ./build/corekv

Needs unshare (util-linux), ip (iproute2) and enabled unprivileged user
namespaces. The server binds to all interfaces, so the script starts it in
a temporary network namespace with loopback only. Data is temporary too.
This tests acknowledged writes after SIGKILL, not power-loss durability.
"""

import argparse
from contextlib import contextmanager
from pathlib import Path
import signal
import socket
import subprocess
import sys
import tempfile
import time

COUNT = 10_000
PORT = 7379


@contextmanager
def serve(binary, data):
    with subprocess.Popen([binary, "--dir", data, "--port", str(PORT)]) as proc:
        try:
            deadline = time.monotonic() + 10
            while proc.poll() is None:
                try:
                    sock = socket.create_connection(("127.0.0.1", PORT), timeout=5)
                    break
                except ConnectionRefusedError:
                    if time.monotonic() >= deadline:
                        raise TimeoutError("CoreKV did not start")
                    time.sleep(0.02)
            else:
                raise RuntimeError(f"CoreKV exited with code {proc.returncode}")
            with sock, sock.makefile("rb") as stream:
                yield proc, sock, stream
        finally:
            if proc.poll() is None:
                proc.terminate()
                try:
                    proc.wait(timeout=3)
                except subprocess.TimeoutExpired:
                    proc.kill()


def check(stream, expected, key):
    reply = stream.readline()
    if reply != expected:
        raise RuntimeError(f"Key {key}: expected {expected!r}, got {reply!r}")


def verify(binary, data):
    with serve(binary, data) as (proc, sock, stream):
        for i in range(COUNT):
            sock.sendall(f"SET item:{i} value:{i}\r\n".encode())
            check(stream, b"+OK\r\n", i)
        print(f"SET acknowledged: {COUNT:,}/{COUNT:,}", flush=True)
        proc.kill()
        if proc.wait(timeout=5) != -signal.SIGKILL:
            raise RuntimeError("Expected the server to be stopped by SIGKILL")
        print("SIGKILL confirmed. Restarting with the same write-ahead log.", flush=True)

    with serve(binary, data) as (_, sock, stream):
        for i in range(COUNT):
            sock.sendall(f"GET item:{i}\r\n".encode())
            value = f"value:{i}".encode()
            check(stream, f"${len(value)}\r\n".encode(), i)
            check(stream, value + b"\r\n", i)
        print(f"GET matched original value: {COUNT:,}/{COUNT:,}", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Check recovery of acknowledged CoreKV writes.")
    parser.add_argument("binary", type=Path, help="path to the corekv executable")
    parser.add_argument("--isolated", action="store_true", help=argparse.SUPPRESS)
    args = parser.parse_args()
    binary = args.binary.resolve(strict=True)
    if not args.isolated:
        # Keep the host's network interfaces untouched. All arguments remain literal.
        command = ["unshare", "-Urn", "sh", "-ec",
                   'ip link set lo up && exec "$@"', "verify",
                   sys.executable, __file__, "--isolated", binary]
        sys.exit(subprocess.run(command).returncode)
    if {name for _, name in socket.if_nameindex()} != {"lo"}:
        sys.exit("This test requires an isolated, loopback-only network.")
    with tempfile.TemporaryDirectory(prefix="corekv-recovery-") as data:
        verify(binary, data)
