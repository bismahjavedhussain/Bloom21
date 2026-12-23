"""Breathing rate from a chest video: the shared core for training (train_rr.py) and for the app (rr_predict.py).

Second version (2026-12-24). It counts breaths the way a person does, over the whole recording:
  1. PICTURE   12.5 small grey copies a second (about 128 x 72, the top 80 % of the frame).
  2. MOTION    how far, and WHICH WAY, each small window moved since the last copy (least squares with a brightness
               offset, so flickering light isn't motion). The first version only measured how MUCH the picture changed,
               which looks the same for breathing in and out, and it read fast breathing about 13 a minute too low.
  3. VIEWS     motion without the camera's own shift, turn and zoom; the raw motion; the brightness of small cells.
  4. WAVES     the main waves of each view in three speed ranges, plus filters aimed at every rhythm that stands out.
               Breaths are COUNTED as waves over the whole recording: babies pause, so the rhythm between pauses is
               faster than the count of the full minute (which is what WHO's limits are for).
  5. TRUST     a small trained model (boosted trees) scores how far to trust each count: is the wave regular, do the
               other views agree, is it plausible for the age? The answer is where the trusted counts agree.

numpy + PyAV only, so a check fits the free server (512 MB). Data: see train_rr.py.
"""
import numpy as np

FS = 12.5                                                    # motion samples a second
GRID_W, GRID_H, KEEP = 128, 72, 58 / 72                      # small copy; the part of its height that is used
CELL, WINDOW_NOISE = 8, 0.1                                  # cell size in pixels; keeps flat (untrackable) windows at rest
BANDS = ((0.27, 2.1), (0.5, 2.3), (0.8, 2.6))                # Hz: all rates; without slow drift; fast breathing only
AIMS = 26                                                    # rhythms the aimed filters look for, up to 2 Hz (120 a minute)
MAX_AGE = 59.0                                               # the training children were 0-59 months old
RATES = np.arange(12, 121, 0.5)                              # answers considered, breaths a minute


def who_threshold(age_months: float) -> float:
    """WHO IMCI fast-breathing thresholds."""
    if age_months < 2:
        return 60.0
    if age_months < 12:
        return 50.0
    return 40.0


# ---- 1-2. video -> signed motion of small windows ----

def _blur(g):
    a = g.copy()
    a[1:-1] = (g[:-2] + 2 * g[1:-1] + g[2:]) / 4
    b = a.copy()
    b[:, 1:-1] = (a[:, :-2] + 2 * a[:, 1:-1] + a[:, 2:]) / 4
    return b


def _cells(a):
    h, w = a.shape[0] // CELL, a.shape[1] // CELL
    return a[:h * CELL, :w * CELL].reshape(h, CELL, w, CELL).sum((1, 3))


def _windows(a):                                             # overlapping windows of 2 x 2 cells
    return a[:-1, :-1] + a[1:, :-1] + a[:-1, 1:] + a[1:, 1:]


class Motion:
    """Feed small grey pictures one by one (so a long video never sits in memory), then call result()."""

    def __init__(self):
        self.prev, self.times, self.v, self.light, self.texture = None, [], [], [], 0.0

    def add(self, grey, t):
        g = _blur(grey.astype(np.float32))
        self.times.append(t)
        self.light.append(_cells(g) / CELL ** 2)
        if self.prev is not None:
            m, d = 0.5 * (g + self.prev), (g - self.prev)[1:-1, 1:-1]
            gx, gy = 0.5 * (m[1:-1, 2:] - m[1:-1, :-2]), 0.5 * (m[2:, 1:-1] - m[:-2, 1:-1])
            s = lambda a: _windows(_cells(a))                # noqa: E731
            n, x, y, l = float(4 * CELL ** 2), s(gx), s(gy), s(d)
            xx, xy, yy = s(gx * gx) - x * x / n, s(gx * gy) - x * y / n, s(gy * gy) - y * y / n
            bx, by = s(gx * d) - x * l / n, s(gy * d) - y * l / n
            a, c = xx + WINDOW_NOISE * n, yy + WINDOW_NOISE * n
            det = a * c - xy * xy
            self.v.append(np.stack([-(c * bx - xy * by) / det, -(a * by - xy * bx) / det], -1))
            self.texture = self.texture + np.stack([xx, xy, yy], -1)
        self.prev = g

    def result(self):
        """-> (V [T, h, w, 2] motion per sample, A [h, w, 3] mean texture, L [T + 1, h, w] cell brightness), evenly
        spaced at FS even when the phone recorded an uneven frame rate."""
        t, V, L = np.asarray(self.times), np.asarray(self.v, float), np.asarray(self.light, float)
        A = np.asarray(self.texture, float) / max(1, len(V))
        if len(V) and np.abs(np.diff(t) - 1 / FS).max() > 2e-3:
            u = np.arange(int(t[-1] * FS + 1e-6) + 1) / FS
            i = np.clip(np.searchsorted(t, u, "right") - 1, 0, len(t) - 2)
            f = ((u - t[i]) / (t[i + 1] - t[i])).reshape(-1, 1, 1)
            P = np.concatenate([np.zeros((1, *V.shape[1:])), np.cumsum(V, 0)])
            V = np.diff(P[i] * (1 - f[..., None]) + P[i + 1] * f[..., None], axis=0)
            L = L[i] * (1 - f) + L[i + 1] * f
        return V, A, L


def small_size(w, h):
    """Size of the small copy: the same number of pixels for every shape of video."""
    k = (GRID_W * GRID_H / (w * h)) ** 0.5
    return max(32, int(round(w * k / 2)) * 2), max(32, int(round(h * k / 2)) * 2)


def read_motion(path, max_seconds=75.0):
    """Decode a video and return (Motion, seconds)."""
    import av
    from av.video.reformatter import VideoReformatter
    container = av.open(path)
    stream = container.streams.video[0]
    stream.thread_type = "AUTO"
    # "AUTO" alone starts one decoder thread per CPU core, each with its own frame buffers (+80 MB peak on 12 cores,
    # and a container sees all the host's cores). Two threads decode a 720p clip as fast here, for +3 MB.
    stream.thread_count = 2
    fallback_fps = float(stream.average_rate) if stream.average_rate else 30.0
    shrink = VideoReformatter()                              # one for the whole video: frame.reformat() sets up a new one each time (+5 s)
    motion, start, due, last, size = Motion(), None, 0.0, -1.0, None
    for k, frame in enumerate(container.decode(stream)):
        ts = frame.time if frame.time is not None else k / fallback_fps
        start = ts if start is None else start
        t = ts - start
        if t > max_seconds:
            break
        if t + 2e-3 < due or t <= last:                      # not yet time for the next sample
            continue
        due += 1.0 / FS
        if due < t:                                          # catch up after dropped frames
            due = t + 1.0 / FS
        last = t
        size = size or small_size(frame.width, frame.height)
        g = shrink.reformat(frame, width=size[0], height=size[1], format="gray16le", interpolation="AREA").to_ndarray()
        motion.add(g[:int(round(size[1] * KEEP))] / 256.0, t)
    container.close()
    return motion, max(last, 0.0)


# ---- 3-4. motion -> waves -> candidate counts ----

def _weighted(V, A):
    """Motion of each window, weighted by how well it can be tracked (square root of its texture matrix)."""
    a, b, c = A[..., 0], A[..., 1], A[..., 2]
    s = np.sqrt(np.maximum(a * c - b * b, 0))
    t = np.sqrt(np.maximum(a + c + 2 * s, 1e-9))
    p, q, r = (a + s) / t, b / t, (c + s) / t
    return np.stack([p * V[..., 0] + q * V[..., 1], q * V[..., 0] + r * V[..., 1]], -1).reshape(len(V), -1)


def _without_camera(V, A):
    """Take away the shift, turn and zoom that fit the whole picture best (the hand holding the phone)."""
    T, H, W, _ = V.shape
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    k = max(H, W) / 2
    yy, xx = (yy - yy.mean()) / k, (xx - xx.mean()) / k
    o, l = np.zeros((H, W)), np.ones((H, W))
    B = np.stack([np.stack([l, o, xx, -yy], -1), np.stack([o, l, yy, xx], -1)], -2)
    tex = np.stack([np.stack([A[..., 0], A[..., 1]], -1), np.stack([A[..., 1], A[..., 2]], -1)], -2)
    tB = np.einsum("hwij,hwjq->hwiq", tex, B).reshape(-1, 4)
    B = B.reshape(-1, 4)
    G = B.T @ tB
    G += 1e-3 * np.trace(G) / 4 * np.eye(4)
    c = np.linalg.solve(G, tB.T @ V.reshape(T, -1).T).T
    return V - (c @ B.T).reshape(V.shape)


def _clip(X, k=5.0):                                         # sudden jumps count for no more than k x the usual size
    s = 1.4826 * np.median(np.abs(X - np.median(X, 0)), 0) + 1e-6 * X.std() + 1e-12
    return np.clip(X, -k * s, k * s)


class _Filter:
    """Band-pass (Hz), with the ends mirrored; integrate=True turns speed into position."""

    def __init__(self, X):
        self.T = len(X)
        self.pad = p = min(32, self.T - 1)
        Y = np.concatenate([X[p:0:-1], X, X[-2:-p - 2:-1]])
        self.n = len(Y)
        self.f = np.fft.rfftfreq(self.n, 1 / FS)
        self.F = np.fft.rfft(Y - Y.mean(0), axis=0)

    def __call__(self, lo, hi, integrate=False, order=8):
        g = 1 / (1 + (lo / np.maximum(self.f, 1e-9)) ** order) / (1 + (self.f / hi) ** order)
        if integrate:
            g = -1j * g / np.maximum(self.f, lo / 2)
        return np.fft.irfft(self.F * g[:, None], self.n, axis=0)[self.pad:self.pad + self.T]


def _size(s, seconds=5.0):
    """Local size of a wave (75th percentile of |s| around each moment, not below a third of the usual size)."""
    n = min(int(seconds * FS), len(s) - 2) | 1
    c = np.lib.stride_tricks.sliding_window_view(np.pad(np.abs(s), n // 2, mode="reflect"), n)[:, ::3]
    e = np.percentile(c, 75, axis=1) + 1e-9
    return np.maximum(e, 0.35 * np.median(e))


def _peaks(s, e, depth):
    """Tops of waves that rise and fall by at least depth x the local size."""
    up, lo, hi, top, out = True, s[0], s[0], 0, []
    for i, (v, q) in enumerate(zip(s.tolist(), (depth * e).tolist())):
        if up:
            if v > hi:
                hi, top = v, i
            elif hi - v > q:
                if hi - lo > depth * e[top]:
                    out.append(top)
                up, lo = False, v
        elif v < lo:
            lo = v
        elif v - lo > q:
            up, hi, top = True, v, i
    return np.array(out)


def _exact(s, t):
    """Tops to a fraction of a sample (parabola through 3 points): 1/12.5 s is coarse for fast breathing."""
    i = t[(t > 0) & (t < len(s) - 1)]
    a, b, c = s[i - 1], s[i], s[i + 1]
    d = np.minimum(a - 2 * b + c, -1e-12)
    out = t.astype(float)
    out[(t > 0) & (t < len(s) - 1)] += np.clip(0.5 * (a - c) / d, -0.5, 0.5)
    return out


def _count(t, T):
    """Tops -> breaths a minute over the recording."""
    return min((len(t) - 1) / ((t[-1] - t[0]) / FS) * 60, len(t) / (T / FS) * 60 + 1.5)


COLUMNS = ("count", "count_all", "gap_rate", "irregular", "regular", "share", "focus", "focus_gap", "steady", "uneven",
           "kind", "band", "rank")


def _describe(s, share, kind, band, rank):
    """One wave -> its count and the signs that say how far to trust it (COLUMNS)."""
    T, e = len(s), _size(s)
    t1, t0 = _peaks(s, e, 1.0), _peaks(s, e, 0.5)
    if len(t1) < 5:
        return None
    x1 = _exact(s, t1)
    count, gaps = _count(x1, T), np.log(np.diff(x1) / FS)
    mid = np.median(gaps)
    F = np.abs(np.fft.rfft((s - s.mean()) / e * np.hanning(T), 2048)) ** 2
    f = np.fft.rfftfreq(2048, 1 / FS) * 60
    total = F[(f > 8) & (f < 200)].sum() + 1e-12
    near = lambda r: float(F[(f > r * 0.85) & (f < r * 1.15)].sum() / total)  # noqa: E731
    tops = np.abs(s[t1])
    return (count, _count(_exact(s, t0), T), 60 / np.exp(mid), float(np.std(gaps)), float((np.abs(gaps - mid) < 0.3).mean()), share,
            near(count), near(60 / np.exp(mid)), float(1 - np.clip(np.std(np.log(e)), 0, 1)),
            float(np.std(tops) / (np.mean(tops) + 1e-9)), kind, band, rank)


def candidates(V, A, L):
    """Every wave worth counting -> one row of COLUMNS each. kind: 0-2 main waves of the three views, 3-5 aimed filters."""
    T = len(V)
    if not A.any():                                          # an even picture (a covered camera): nothing to follow
        return np.zeros((0, len(COLUMNS)))
    views = (_weighted(_without_camera(V, A), A), _weighted(V, A), np.diff(L - L.mean((1, 2), keepdims=True), axis=0).reshape(T, -1))
    out = []
    for k, X in enumerate(views):
        whole = _Filter(_clip(X))
        for b, (lo, hi) in enumerate(BANDS):
            x = whole(lo, hi, integrate=True)
            e = np.sqrt((x ** 2).mean(1))
            x = x / np.maximum(e, np.median(e))[:, None]     # a big movement doesn't decide the main wave
            w, U = np.linalg.eigh(x.T @ x)
            w = np.maximum(w[::-1], 0)
            P = x @ U[:, ::-1][:, :15]
            out += [_describe(P[:, j], w[j] / w.sum(), k, b, j) for j in range(3)]
            if b == 2:
                continue
            Z = P / (P.std(0) + 1e-9 * P.std() + 1e-12)      # aimed filters: the mix with the most energy near a rhythm
            zf = _Filter(Z)
            aims = np.exp(np.linspace(np.log(max(lo, 0.3) * 1.05), np.log(2.0), AIMS))
            power, mix = [], []
            for f0 in aims:
                n = zf(f0 * 0.86, f0 * 1.16, order=12)
                w2, U2 = np.linalg.eigh(n.T @ n / T)
                power.append(w2[-1] / f0 ** 0.5)
                mix.append(U2[:, -1])
            power, last = np.array(power), AIMS - 1
            tops = [i for i in range(AIMS) if power[i] >= power[max(i - 1, 0)] and power[i] >= power[min(i + 1, last)]]
            for r, i in enumerate(sorted(tops, key=lambda i: -power[i])[:4]):
                s = _Filter((Z @ mix[i])[:, None])(aims[i] * 0.55, aims[i] * 1.8)[:, 0]
                out.append(_describe(s, power[i] / power.sum(), k + 3, b, r))
    return np.array([o for o in out if o is not None], float).reshape(-1, len(COLUMNS))


# ---- 5. which counts to trust ----

def age_terms(age_months):
    a = np.log1p(np.clip(np.asarray(age_months, float), 0, MAX_AGE))
    return np.stack([np.ones_like(a), a, a * a], -1)


def age_z(rate, age_months, prior):
    """How unusual a rate is for the age (prior: 3 coefficients of the usual log rate, and its spread)."""
    return (np.log(rate) - age_terms(age_months) @ prior[:3]) / prior[3]


def trust_features(C, age_months, prior):
    """One row per candidate count: its own signs, how well the other waves agree with it, and how it compares."""
    count, count_all, gap_rate, irr, reg, share, focus, focus_gap, steady, uneven, kind, band, rank = C.T
    n, lc, view = len(C), np.log(count), kind.astype(int) % 3
    w = np.exp(-irr / 0.15)                                  # regular waves have more say
    near = np.exp(-0.5 * ((lc[:, None] - lc[None]) / 0.05) ** 2) * (1 - np.eye(n)) * w
    double = np.exp(-0.5 * ((lc[:, None] - lc[None] - np.log(2)) / 0.06) ** 2)
    agree = near.sum(1) / (w.sum() + 1e-9)
    by_view = np.stack([np.where(view[None] == g, near, 0).max(1) for g in range(3)], 1)
    order = lambda v: np.argsort(np.argsort(v, kind="stable"), kind="stable") / n  # noqa: E731
    z, same = age_z(count, age_months, prior), np.ones(n)
    return np.column_stack([
        irr, reg, share, focus, focus_gap, steady, uneven, *[kind == k for k in range(6)], band, rank,
        np.log(count / count_all), np.log(count / gap_rate), lc, z, np.abs(z), same * np.log1p(min(age_months, MAX_AGE)),
        agree, by_view, by_view.max(1), (double * w).max(1), (double.T * w).max(1),
        irr - irr.min(), focus - focus.max(), order(irr), order(-agree),
        same * np.median(irr), same * irr.min(), same * focus.max(), same * agree.max()])


def answer(C, trust, age_months, prior):
    """Where the trusted counts agree -> (breaths a minute, sureness 0-1, spread over RATES)."""
    p = np.clip(trust, 0, 1) ** 2
    usual = np.exp(-0.5 * age_z(RATES, np.full(len(RATES), float(age_months)), prior) ** 2)
    d = np.exp(-0.5 * ((RATES[:, None] - C[:, 0][None]) / 1.6) ** 2) @ p + 0.03 * usual
    top = RATES[int(np.argmax(d))]
    m = np.abs(C[:, 0] - top) <= 3.5
    if not m.any() or p[m].sum() < 1e-6:
        return float(top), 0.0, d / d.sum()
    return float((C[m, 0] * p[m]).sum() / p[m].sum()), float(p[m].max() * p[m].sum() / (p.sum() + 0.05)), d / d.sum()


# ---- the trained trees without scikit-learn (train_rr.py writes models/rr_model_trees.npz) ----

def predict_trees(m, X):
    """X: rows of trust_features. Same as scikit-learn's GradientBoostingRegressor (its trees compare float32 inputs)."""
    X = np.asarray(X, float).astype(np.float32).astype(float)
    rows, total = np.arange(len(X)), np.zeros(len(X))
    for f, thr, left, right, val in zip(m["feature"], m["threshold"], m["left"], m["right"], m["value"]):
        node = np.zeros(len(X), int)
        while True:
            inner = left[node] != -1
            if not inner.any():
                break
            node = np.where(inner, np.where(X[rows, f[node]] <= thr[node], left[node], right[node]), node)
        total += val[node]
    return m["init"][0] + total


def estimate(V, A, L, age_months, m):
    """Motion of a recording -> (breaths a minute, sureness 0-1), or (None, 0) when nothing in it moves like breathing."""
    C = candidates(V, A, L)
    if len(C) < 3:
        return None, 0.0
    rate, sure, _ = answer(C, predict_trees(m, trust_features(C, age_months, m["prior"])), age_months, m["prior"])
    return rate, sure
