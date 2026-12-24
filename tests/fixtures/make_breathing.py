"""Makes a video of a made-up tummy that breathes at a set rate, for the heart watch's end-to-end test (no real child).
    python -I tests/fixtures/make_breathing.py out.webm 32 40      32 breaths a minute, 40 seconds
The same picture as in ml/test_rr.py: a speckled shape rises and falls in front of a still background, with noise."""
import fractions
import sys

import av
import numpy as np

out_path, rate, seconds = sys.argv[1], float(sys.argv[2]), float(sys.argv[3])
FPS, W, H = 15, 256, 144
rng = np.random.default_rng(7)
waves = [(rng.uniform(-0.9, 0.9), rng.uniform(-0.9, 0.9), rng.uniform(0, 6.28), rng.uniform(4, 9)) for _ in range(14)]
yy, xx = np.mgrid[0:H, 0:W] / 2
tummy = np.exp(-(((xx - 64) / 34) ** 2 + ((yy - 30) / 20) ** 2) ** 2)
with av.open(out_path, "w") as out:
    s = out.add_stream("libvpx", rate=FPS)
    s.width, s.height, s.pix_fmt, s.bit_rate = W, H, "yuv420p", 600_000
    s.time_base = s.codec_context.time_base = fractions.Fraction(1, 1000)
    s.options = {"deadline": "realtime", "cpu-used": "8"}
    for i in range(int(seconds * FPS)):
        t = i / FPS
        dy = yy + 0.35 * np.sin(2 * np.pi * rate / 60 * t) * tummy
        g = 120 + sum(a * np.sin(p * xx + q * dy + r) for p, q, r, a in waves) + rng.normal(0, 0.6, xx.shape)
        fr = av.VideoFrame.from_ndarray(np.concatenate([np.clip(g, 0, 255).astype(np.uint8), np.full((H // 2, W), 128, np.uint8)]), format="yuv420p")
        fr.pts, fr.time_base = int(t * 1000), s.time_base
        out.mux(s.encode(fr))
    out.mux(s.encode(None))
