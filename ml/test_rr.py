"""Quick self-test of the breathing-rate model on made-up clips whose breathing rate is known. No dataset needed.
Usage: npm run test:rr   (numpy + PyAV; about 15 seconds)

A speckled "tummy" rises and falls at a set rate in front of a still background, with picture noise and a hand that
sways. This only shows that the code and the saved model work together; how well it does on real children is in
models/rr_model_card.json.
"""
import json
import os
import subprocess
import sys
import tempfile

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from rr_core import FS, Motion, estimate, who_threshold  # noqa: E402

W, H = 128, 58
with np.load(os.path.join(HERE, "models", "rr_model_trees.npz"), allow_pickle=False) as z:
    MODEL = {k: z[k] for k in z.files}
passed = failed = 0


def check(name, ok, detail=""):
    global passed, failed
    passed, failed = passed + bool(ok), failed + (not ok)
    print(f"{'OK ' if ok else 'XX '} {name}{': ' + detail if detail else ''}")


def scene(rate, seconds=60.0, fps=FS, scale=1, pauses=False, depth=0.35, noise=0.6, seed=0):
    """Grey pictures (0-255) of a tummy breathing `rate` times a minute; with pauses, it rests 4 s in the middle of every 20."""
    rng = np.random.default_rng(seed)
    f = [(rng.uniform(-0.9, 0.9), rng.uniform(-0.9, 0.9), rng.uniform(0, 6.28), rng.uniform(4, 9)) for _ in range(14)]
    yy, xx = np.mgrid[0:H * scale, 0:W * scale] / scale
    tummy = np.exp(-(((xx - 64) / 34) ** 2 + ((yy - 30) / 20) ** 2) ** 2)
    phase = 0.0
    for i in range(int(seconds * fps)):
        t = i / fps
        resting = pauses and 8 <= t % 20 < 12
        phase += 0 if resting else 2 * np.pi * rate / 60 / fps
        sway = 0.25 * np.sin(2 * np.pi * 0.11 * t), 0.2 * np.sin(2 * np.pi * 0.07 * t + 1)
        dx, dy = xx + sway[0], yy + sway[1] + depth * np.sin(phase) * tummy
        g = 120 + sum(a * np.sin(p * dx + q * dy + r) for p, q, r, a in f)
        yield np.clip(g + rng.normal(0, noise, g.shape), 0, 255)


def rate_of(pictures, age):
    m = Motion()
    for i, g in enumerate(pictures):
        m.add(g, i / FS)
    return estimate(*m.result(), age, MODEL)


for rate, age in ((24, 40), (36, 20), (52, 6), (66, 3), (84, 1)):
    got, sure = rate_of(scene(rate, seed=rate), age)
    check(f"{rate} breaths a minute at {age} months", got is not None and abs(got - rate) <= 2, f"{got:.1f} (sureness {sure:.2f})")
got, _ = rate_of(scene(60, pauses=True, seed=5), 2)          # 60 a minute while breathing, 48 in the full minute
check("a baby who pauses: the full-minute count, not the rhythm between pauses", got is not None and abs(got - 48) <= 3, f"{got:.1f}, really 48")
got, _ = rate_of(scene(44, seconds=30, seed=7), 8)
check("a 30-second recording", got is not None and abs(got - 44) <= 3, f"{got:.1f}, really 44")
got, sure = rate_of((np.full((H, W), 90.0) for _ in range(750)), 6)
check("a covered camera never gives a sure answer", got is None or sure < float(MODEL["sure_from"][0]), f"{got}, sureness {sure:.2f}")
check("WHO limits by age", [who_threshold(a) for a in (0, 1.9, 2, 11.9, 12, 59)] == [60, 60, 50, 50, 40, 40])

# The whole path the app uses: a real video file with uneven frame times -> rr_predict.py -> JSON.
import av  # noqa: E402
import fractions  # noqa: E402
tmp = os.path.join(tempfile.gettempdir(), f"bloom21-test-rr-{os.getpid()}.webm")
run = lambda path, age: json.loads(subprocess.run([sys.executable, "-I", os.path.join(HERE, "rr_predict.py"), path, str(age)],  # noqa: E731
                                                  capture_output=True, text=True, check=True).stdout.strip().splitlines()[-1])
try:
    rng = np.random.default_rng(1)
    with av.open(tmp, "w") as out:
        s = out.add_stream("libvpx", rate=25)
        s.width, s.height, s.pix_fmt, s.bit_rate = W * 2, 72 * 2, "yuv420p", 600_000
        s.time_base = s.codec_context.time_base = fractions.Fraction(1, 1000)
        s.options = {"deadline": "realtime", "cpu-used": "8"}
        last = -1
        for i, g in enumerate(scene(56, seconds=40, fps=25, scale=2, seed=9)):
            if rng.random() < 0.08:                          # a dropped frame
                continue
            y = np.full((72 * 2, W * 2), 110, np.uint8)
            y[:H * 2] = g.astype(np.uint8)
            fr = av.VideoFrame.from_ndarray(np.concatenate([y, np.full((36 * 2, W * 2), 128, np.uint8)]), format="yuv420p")
            fr.pts = last = max(last + 1, int(i * 40 + rng.uniform(-6, 6)))
            fr.time_base = s.time_base
            out.mux(s.encode(fr))
        out.mux(s.encode(None))
    j = run(tmp, 4)
    check("a video file with dropped frames, through rr_predict.py", j.get("ok") and abs(j["bpm"] - 56) <= 3, json.dumps(j))
    with open(tmp, "wb") as fh:
        fh.write(b"this is not a video")
    j = run(tmp, 4)
    check("a broken file is reported, not guessed", j.get("ok") is False and j.get("reason") == "unreadable", json.dumps(j))
finally:
    if os.path.exists(tmp):
        os.remove(tmp)

print(f"\n{passed}/{passed + failed} passed")
sys.exit(1 if failed else 0)
