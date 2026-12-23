"""Breathing rate from a chest video — shared core used for training and for prediction.

Adapted from the author's SAANS M1 pipeline (Project research/code/extract_motion.py and rr_model.py):
central torso ROI -> grayscale -> downscale -> frame-differencing motion signal at 8 Hz ->
Welch spectral + autocorrelation features -> gradient-boosted regressor with age and sex.

Changes for use inside Umeed:
  * frames are sampled by TIMESTAMP (phone recordings often have a variable frame rate);
  * prediction works on ~30-second clips (the app records two 30 s clips and averages them,
    as the SAANS split-half retest recommends);
  * numpy only (2026-12-11): scipy.signal.welch and pandas' kurtosis are rewritten below with the same maths,
    so the server needs only numpy + PyAV (scipy and pandas added ~115 MB to every check; the free host has 512 MB).
    ml/check_numpy_port.py proves the results match the originals.
"""
import numpy as np

FPS_OUT = 8.0                          # motion-signal sample rate (Nyquist 4 Hz = 240 bpm)
W, H = 160, 90                         # downscale target
ROI = (0.22, 0.78, 0.15, 0.72)         # x0, x1, y0, y1 fractions: central torso (the app's guide box matches this)
BAND = (0.20, 2.00)                    # Hz -> 12..120 breaths/min


def who_threshold(age_months: float) -> float:
    """WHO IMCI fast-breathing thresholds."""
    if age_months < 2:
        return 60.0
    if age_months < 12:
        return 50.0
    return 40.0


def motion_signal(path: str, max_seconds: float = 75.0):
    """Decode a video and return (diff_signal, fs, duration_seconds)."""
    import av  # imported lazily so training (which uses saved signals) does not need PyAV

    container = av.open(path)
    stream = container.streams.video[0]
    stream.thread_type = "AUTO"
    # "AUTO" alone starts one decoder thread per CPU core, each with its own frame buffers (+80 MB peak on 12 cores,
    # and a container sees all the host's cores). Two threads decode a 720p clip as fast here, for +3 MB.
    stream.thread_count = 2
    x0, x1, y0, y1 = ROI
    prev, diff = None, []
    start, next_sample, last_t = None, 0.0, 0.0
    fallback_fps = float(stream.average_rate) if stream.average_rate else 30.0
    for k, frame in enumerate(container.decode(video=0)):
        ts = frame.time if frame.time is not None else k / fallback_fps
        if start is None:
            start = ts
        t = ts - start                      # seconds since the first frame
        if t > max_seconds:
            break
        if t + 1e-6 < next_sample:          # not yet time for the next 8 Hz sample
            continue
        next_sample += 1.0 / FPS_OUT
        if next_sample < t:                 # resync after a gap (dropped frames)
            next_sample = t + 1.0 / FPS_OUT
        last_t = t
        g = frame.to_ndarray(format="gray8")
        h, w = g.shape
        g = g[int(y0 * h):int(y1 * h), int(x0 * w):int(x1 * w)]
        sy, sx = max(1, g.shape[0] // H), max(1, g.shape[1] // W)
        g = g[::sy, ::sx].astype(np.float32)
        if prev is not None and prev.shape == g.shape:
            diff.append(float(np.abs(g - prev).mean()))
        prev = g
    container.close()
    return np.asarray(diff), FPS_OUT, last_t


def welch(x, fs, nperseg, noverlap):
    """Same as scipy.signal.welch(x, fs, nperseg=nperseg, noverlap=noverlap, detrend="linear") with its defaults
    (periodic Hann window, one-sided density, mean of the segments): each segment has its least-squares line
    removed, is windowed and Fourier-transformed; the power is scaled by 1 / (fs * sum(window^2)) and doubled
    for every frequency except 0 and (for an even length) the last."""
    x = np.asarray(x, float)
    step = nperseg - noverlap
    win = 0.5 - 0.5 * np.cos(2.0 * np.pi * np.arange(nperseg) / nperseg)
    scale = 1.0 / (fs * (win * win).sum())
    t = np.arange(nperseg, dtype=float)
    A = np.column_stack([t, np.ones(nperseg)])
    acc, n = 0.0, 0
    for s in range(0, len(x) - nperseg + 1, step):
        seg = x[s:s + nperseg]
        coef, *_ = np.linalg.lstsq(A, seg, rcond=None)
        X = np.fft.rfft((seg - A @ coef) * win)
        acc = acc + (X.real ** 2 + X.imag ** 2) * scale
        n += 1
    P = acc / n
    if nperseg % 2 == 0:
        P[1:-1] *= 2
    else:
        P[1:] *= 2
    return np.fft.rfftfreq(nperseg, 1.0 / fs), P


def kurtosis(x):
    """Same as pandas.Series(x).kurtosis(): Fisher's excess kurtosis with the sample-size correction
    (0 when the variance is zero, NaN for fewer than 4 values)."""
    x = np.asarray(x, float)
    n = len(x)
    if n < 4:
        return np.nan
    a = x - x.mean()
    a2 = a * a
    m2, m4 = a2.sum(), (a2 * a2).sum()
    m2 = 0.0 if abs(m2) < 1e-14 else m2  # pandas zeroes floating-point noise the same way
    m4 = 0.0 if abs(m4) < 1e-14 else m4
    denom = (n - 2) * (n - 3) * m2 ** 2
    if denom == 0:
        return 0.0
    return n * (n + 1) * (n - 1) * m4 / denom - 3 * (n - 1) ** 2 / ((n - 2) * (n - 3))


def psd(x, fs, nper=None):
    x = np.asarray(x, float)
    x = x - x.mean()
    if x.std() > 0:
        x = x / x.std()
    nper = nper or min(len(x), 256)
    return welch(x, fs, nper, nper // 2)


def classical_bpm(x, fs, lo=BAND[0], hi=BAND[1]):
    f, P = psd(x, fs)
    m = (f >= lo) & (f <= hi)
    if not m.any():
        return np.nan, 0.0
    fb, Pb = f[m], P[m]
    i = int(np.argmax(Pb))
    if 0 < i < len(Pb) - 1:
        a, b, c = Pb[i - 1], Pb[i], Pb[i + 1]
        d = a - 2 * b + c
        shift = 0.5 * (a - c) / d if d != 0 else 0.0
        peak = fb[i] + shift * (fb[1] - fb[0])
    else:
        peak = fb[i]
    conf = Pb[i] / (Pb.sum() + 1e-12)  # spectral concentration = confidence proxy
    return peak * 60.0, conf


def features(x, fs) -> dict:
    f, P = psd(x, fs)
    m = (f >= BAND[0]) & (f <= BAND[1])
    fb, Pb = f[m], P[m]
    tot = Pb.sum() + 1e-12
    d = {}
    bpm, conf = classical_bpm(x, fs)
    d["bpm_peak"] = bpm
    d["conf"] = conf
    order = np.argsort(Pb)[::-1]
    for j in range(3):
        d[f"pk{j}_bpm"] = fb[order[j]] * 60 if j < len(order) else np.nan
        d[f"pk{j}_rel"] = Pb[order[j]] / tot if j < len(order) else np.nan
    d["spec_centroid_bpm"] = float((fb * Pb).sum() / tot) * 60
    d["spec_spread"] = float(np.sqrt(((fb * 60 - d["spec_centroid_bpm"]) ** 2 * Pb).sum() / tot))
    d["flatness"] = float(np.exp(np.mean(np.log(Pb + 1e-12))) / (Pb.mean() + 1e-12))
    h = bpm * 2 / 60
    d["harm2_rel"] = float(Pb[np.argmin(np.abs(fb - h))] / tot) if BAND[0] <= h <= BAND[1] else 0.0
    xx = np.asarray(x, float)
    xx = xx - xx.mean()
    d["rms"] = float(np.sqrt((xx ** 2).mean()))
    d["t_kurt"] = float(kurtosis(xx))
    ac = np.correlate(xx, xx, "full")[len(xx) - 1:]
    ac /= ac[0] + 1e-12
    lo_l, hi_l = int(fs / BAND[1]), int(fs / BAND[0])
    seg = ac[lo_l:min(hi_l, len(ac))]
    if len(seg):
        d["ac_bpm"] = 60 * fs / (lo_l + int(np.argmax(seg)))
        d["ac_peak"] = float(seg.max())
    else:
        d["ac_bpm"], d["ac_peak"] = np.nan, 0.0
    return d


# ---- the trained model without scikit-learn (ml/export_model.py writes models/rr_model_trees.npz) ----

def load_trees(path):
    z = np.load(path, allow_pickle=False)
    return {k: z[k] for k in z.files}


def predict_trees(m, values):
    """values: one row of features in m["features"] order (NaN = missing). Same as the scikit-learn pipeline
    SimpleImputer(median) -> GradientBoostingRegressor: missing values take the training median; each tree is
    walked with the row in float32 (scikit-learn's trees compare float32 inputs); prediction =
    init + learning_rate * sum of the leaf values."""
    x = np.asarray(values, float)
    x = np.where(np.isnan(x), m["medians"], x).astype(np.float32).astype(float)
    feat, thr, left, right, val = m["feature"], m["threshold"], m["left"], m["right"], m["value"]
    total = 0.0
    for t in range(feat.shape[0]):
        node = 0
        while left[t, node] != -1:
            node = left[t, node] if x[feat[t, node]] <= thr[t, node] else right[t, node]
        total += val[t, node]
    return float(m["init"][0] + m["learning_rate"][0] * total)
