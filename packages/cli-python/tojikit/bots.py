"""Simulated users who sign up, log in, look around, log out and come back.

The Python copy of packages/testing/bot-users/bots.ts: change both together.
"""

import argparse
import hashlib
import base64
import json
import math
import secrets
import socket
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

MAX = {"users": 500, "visits": 20, "concurrency": 50, "think": 60_000}
LOCAL = {"localhost", "127.0.0.1", "::1"}


class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


_OPEN = build_opener(_NoRedirect).open


class _Unexpected(Exception):
    pass


def _random_from(text: str):
    """The same seed and user number always give the same choices."""
    count = 0

    def random() -> float:
        nonlocal count
        digest = hashlib.sha256(f"{text}:{count}".encode()).digest()
        count += 1
        return int.from_bytes(digest[:4], "big") / 2**32

    return random


def _request(url: str, method: str = "GET", body=None, cookie: str = ""):
    headers = {}
    if method == "POST":
        headers["x-csrf-protection"] = "1"
    if body is not None:
        headers["content-type"] = "application/json"
    if cookie:
        headers["cookie"] = cookie
    data = json.dumps(body).encode() if body is not None else (b"" if method == "POST" else None)
    try:
        with _OPEN(Request(url, data=data, headers=headers, method=method), timeout=10) as response:
            return response.status, response.read().decode("utf-8", "replace"), response.headers
    except HTTPError as error:
        return error.code, error.read().decode("utf-8", "replace"), error.headers


def _checked(url: str, allow_remote: bool, numbers: dict[str, int]) -> str:
    parts = urlsplit(url)
    if parts.scheme not in ("http", "https") or not parts.hostname:
        raise ValueError("--url must start with http:// or https://.")
    if parts.hostname not in LOCAL and not allow_remote:
        raise ValueError(f"{parts.hostname} is not this computer. Add --allow-remote only if you may test it.")
    for name, high in MAX.items():
        low = 0 if name == "think" else 1
        if not low <= numbers[name] <= high:
            raise ValueError(f"--{name} must be a whole number from {low} to {high}.")
    return f"{parts.scheme}://{_fast_host(parts)}"


def _fast_host(parts) -> str:
    """"localhost" may be tried as IPv6 first, which costs seconds per request on Windows."""
    if parts.hostname == "localhost":
        port = parts.port or (443 if parts.scheme == "https" else 80)
        if parts.scheme == "http":
            try:
                socket.create_connection(("127.0.0.1", port), timeout=1).close()
                return f"127.0.0.1:{port}"
            except OSError:
                pass
    return parts.netloc


def _timing(values: list[float]) -> dict[str, int]:
    ordered = sorted(values)

    def at(percent: int) -> int:
        return round(ordered[max(0, math.ceil(percent / 100 * len(ordered)) - 1)]) if ordered else 0

    average = round(sum(ordered) / len(ordered)) if ordered else 0
    return {"average": average, "p50": at(50), "p90": at(90), "p95": at(95), "p99": at(99)}


def run_bots(url, users=10, visits=2, concurrency=5, think=0, seed=None, allow_remote=False):
    base = _checked(url, allow_remote, {"users": users, "visits": visits, "concurrency": concurrency, "think": think})
    seed = seed or secrets.token_hex(8)
    # Part of every email, so one seed gives the same accounts and other seeds do not collide.
    run = hashlib.sha256(seed.encode()).hexdigest()[:8]
    samples: list[tuple[str, float]] = []
    failures: list[dict] = []
    waits: list[int] = []
    lock = threading.Lock()

    def send(step, method, path, body=None, cookie=""):
        for attempt in range(4):
            started = time.perf_counter()
            status, text, headers = _request(base + path, method, body, cookie)
            # The app is protecting itself: wait as long as it asks, then try again.
            if status == 429 and attempt < 3:
                with lock:
                    waits.append(1)
                retry = headers.get("retry-after", "1")
                time.sleep(min(int(retry) if retry.isdigit() else 1, 60))
                continue
            with lock:
                samples.append((step, (time.perf_counter() - started) * 1000))
            return status, text, headers

    def journey(number: int) -> bool:
        random = _random_from(f"{seed}:{number}")
        email = f"bot-{run}-{number}@example.test"
        digest = hashlib.sha256(f"password:{seed}:{number}".encode()).digest()
        password = base64.urlsafe_b64encode(digest).decode()[:24]
        current = ""

        def fail(step, expected, status, message):
            failures.append({"user": email, "step": step, "expected": expected, "status": status, "message": message})

        def expect(step, expected, method, path, body=None, cookie=""):
            nonlocal current
            current = step
            time.sleep(random() * think / 1000)
            status, text, headers = send(step, method, path, body, cookie)
            if status not in expected:
                fail(step, expected, status, text[:200])
                raise _Unexpected
            return text, headers

        try:
            account = {"email": email, "password": password}
            # 409 means an earlier run with this seed already made the account.
            expect("sign up", [201, 409], "POST", "/auth/register", account)
            for _visit in range(visits):
                _, headers = expect("log in", [200], "POST", "/auth/login", account)
                cookies = headers.get_all("set-cookie") or []
                cookie = next((item.split(";")[0] for item in cookies if item.startswith("session=")), "")
                for _look in range(1 + int(random() * 3)):
                    text, _ = expect("who am I", [200], "GET", "/auth/me", cookie=cookie)
                    if email not in text:
                        fail("who am I", [200], 200, "Answered with another account.")
                        return False
                expect("log out", [204], "POST", "/auth/logout", cookie=cookie)
                # The old session must stop working.
                expect("after log out", [401], "GET", "/auth/me", cookie=cookie)
            return True
        except _Unexpected:
            return False
        except Exception as error:
            fail(current, [], 0, str(error))
            return False

    try:
        healthy = _request(f"{base}/health")[0] == 200
    except Exception:
        healthy = False
    if not healthy:
        raise ValueError(f"Nothing healthy is answering at {base}/health. Start the app first.")

    started = time.perf_counter()
    with ThreadPoolExecutor(max_workers=concurrency) as pool:
        passed = sum(pool.map(journey, range(1, users + 1)))
    seconds = time.perf_counter() - started

    steps = dict.fromkeys(step for step, _ in samples)
    # The seed is left out on purpose: the bots' passwords come from it.
    report = {
        "url": base,
        "users": users,
        "journeys": {"passed": passed, "failed": users - passed},
        "requests": {"total": len(samples), "failed": len(failures), "perSecond": round(len(samples) / seconds, 1)},
        "latencyMs": _timing([ms for _, ms in samples]),
        "steps": {
            step: {"requests": len(times), **_timing(times)}
            for step in steps
            for times in [[ms for name, ms in samples if name == step]]
        },
        "rateLimitWaits": len(waits),
        "seconds": round(seconds, 1),
        "failures": failures[:50],
    }
    return seed, report


def describe(report: dict, seed: str) -> str:
    journeys, requests, ms = report["journeys"], report["requests"], report["latencyMs"]
    lines = [
        "",
        f"Journeys  {journeys['passed']} passed, {journeys['failed']} failed ({report['users']} users)",
        f"Requests  {requests['total']} in {report['seconds']}s ({requests['perSecond']}/s), {requests['failed']} failed",
        f"Latency   average {ms['average']}ms, p50 {ms['p50']}, p90 {ms['p90']}, p95 {ms['p95']}, p99 {ms['p99']}",
        *(f"  {step:<14} {item['requests']:>5} requests, p95 {item['p95']}ms" for step, item in report["steps"].items()),
    ]
    if report["rateLimitWaits"]:
        lines.append(f"Waited for the rate limit {report['rateLimitWaits']} times.")
    for f in report["failures"][:5]:
        expected = " or ".join(map(str, f["expected"])) or "a reply"
        lines.append(f"FAIL {f['step']}: expected {expected}, got {f['status']} {f['message']}")
    lines.append(f"Repeat this run with --seed {seed}. The accounts bot-*@example.test stay in the app's database.")
    return "\n".join(lines)


def main(argv: list[str]) -> None:
    parser = argparse.ArgumentParser(prog="tojikit bots", description="Send simulated users through a running app.")
    parser.add_argument("--url", required=True, help="the running app, for example http://localhost:4000")
    parser.add_argument("--users", type=int, default=10)
    parser.add_argument("--visits", type=int, default=2, help="how often each user comes back and logs in")
    parser.add_argument("--concurrency", type=int, default=5)
    parser.add_argument("--think", type=int, default=0, help="longest pause before a step, in milliseconds")
    parser.add_argument("--seed", help="repeat a run")
    parser.add_argument("--report", default="tojikit-report.json")
    parser.add_argument("--allow-remote", action="store_true", help="test an address that is not this computer")
    args = vars(parser.parse_args(argv))
    path = Path(args.pop("report"))
    try:
        seed, report = run_bots(**args)
    except ValueError as error:
        sys.exit(str(error))
    path.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(f"{describe(report, seed)}\nFull report: {path}")
    if report["journeys"]["failed"]:
        sys.exit(1)
