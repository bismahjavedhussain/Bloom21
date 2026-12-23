"""Proves the numpy-only breathing model gives the same answers as the original scipy / pandas / scikit-learn one.

For every training clip (both halves of each video) and a set of synthetic signals it compares:
  * rr_core.welch with scipy.signal.welch, and rr_core.kurtosis with pandas' kurtosis;
  * all 16 features computed both ways;
  * the final breaths-per-minute: numpy features + numpy trees  vs  scipy/pandas features + the scikit-learn pipeline.
Needs scipy, pandas, scikit-learn and joblib on this PC (the server doesn't).

Usage: python -I ml/check_numpy_port.py "<...>/Project research/data/rr/motion_signals.npz" "<...>/<labels>.dta"
"""
import os
import sys

import joblib
import numpy as np
import pandas as pd
from scipy import signal as sg

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import rr_core  # noqa: E402

signals_path, meta_path = sys.argv[1], sys.argv[2]
bundle = joblib.load(os.path.join(HERE, "models", "rr_model.joblib"))
pipe, names = bundle["model"], bundle["features"]
trees = rr_core.load_trees(os.path.join(HERE, "models", "rr_model_trees.npz"))
assert [str(n) for n in trees["features"]] == list(names), "rr_model_trees.npz is from another model: run ml/export_model.py"

numpy_welch, numpy_kurt = rr_core.welch, rr_core.kurtosis
ref_welch = lambda x, fs, nperseg, noverlap: sg.welch(x, fs, nperseg=nperseg, noverlap=noverlap, detrend="linear")  # noqa: E731
ref_kurt = lambda x: pd.Series(x).kurtosis()  # noqa: E731


def feats(seg, fs, reference):
    rr_core.welch, rr_core.kurtosis = (ref_welch, ref_kurt) if reference else (numpy_welch, numpy_kurt)
    try:
        return rr_core.features(seg, fs)
    finally:
        rr_core.welch, rr_core.kurtosis = numpy_welch, numpy_kurt


Z = np.load(signals_path)
meta = pd.read_stata(meta_path)
meta["key"] = meta["filename"].astype(str)
meta = meta.set_index("key")
clips = []
for name in sorted({k.split("|")[0] for k in Z.files}):
    if name not in meta.index:
        continue
    d, fs = Z[name + "|diff"], float(Z[name + "|fs"][0])
    if len(d) < 100:
        continue
    r = meta.loc[name]
    half = len(d) // 2
    for seg in (d[:half], d[half:], d):  # both halves (what the app sends) and the whole minute
        clips.append((seg, fs, float(r["age"]), 1.0 if str(r["sex"]) == "Male" else 0.0))
rng = np.random.default_rng(1)
for n in (40, 120, 255, 256, 257, 300, 480, 600):  # synthetic: odd/even lengths, around the 256-sample segment
    t = np.arange(n) / 8.0
    for bpm in (20, 45, 70):
        clips.append((np.sin(2 * np.pi * bpm / 60 * t) + 0.3 * rng.standard_normal(n) + 0.01 * t, 8.0, 6.0, 0.0))

worst_psd = worst_kurt = worst_feat = worst_bpm = 0.0
for seg, fs, age, sex in clips:
    x = np.asarray(seg, float)
    for nper in sorted({min(len(x), 256), min(len(x), 64)}):
        f1, P1 = ref_welch(x, fs, nper, nper // 2)
        f2, P2 = numpy_welch(x, fs, nper, nper // 2)
        assert np.array_equal(f1, f2) or np.abs(f1 - f2).max() < 1e-12
        worst_psd = max(worst_psd, np.abs(P1 - P2).max() / (np.abs(P1).max() + 1e-300))
    k1, k2 = ref_kurt(x), numpy_kurt(x)
    worst_kurt = max(worst_kurt, abs(k1 - k2) / (abs(k1) + 1))
    a, b = feats(seg, fs, True), feats(seg, fs, False)
    for k in a:
        if not (np.isnan(a[k]) and np.isnan(b[k])):
            worst_feat = max(worst_feat, abs(a[k] - b[k]) / (abs(a[k]) + 1))
    a["age"], b["age"], a["sex"], b["sex"] = age, age, sex, sex
    want = float(np.clip(pipe.predict(pd.DataFrame([{k: a.get(k, np.nan) for k in names}]))[0], 10, 120))
    got = float(np.clip(rr_core.predict_trees(trees, [b.get(k, np.nan) for k in names]), 10, 120))
    worst_bpm = max(worst_bpm, abs(want - got))

print(f"{len(clips)} signals compared")
print(f"  spectrum (Welch)       largest relative difference {worst_psd:.1e}")
print(f"  kurtosis               largest relative difference {worst_kurt:.1e}")
print(f"  all 16 features        largest relative difference {worst_feat:.1e}")
print(f"  breaths per minute     largest difference {worst_bpm:.2e} bpm")
ok = worst_psd < 1e-9 and worst_kurt < 1e-9 and worst_feat < 1e-9 and worst_bpm < 1e-6
print("SAME RESULTS" if ok else "DIFFERENT RESULTS")
sys.exit(0 if ok else 1)
