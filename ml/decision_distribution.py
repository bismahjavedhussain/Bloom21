"""How often does a video-only breathing check say "fast"? Uses CROSS-VALIDATED predictions (each video is
scored by a model that never saw it), so this estimates what a new upload would get.

Mirrors lib/breathing.ts for the video-only case (no tap count, no danger signs):
  estimate >= WHO threshold  -> "fast" (or "emergency" under 2 months)
  otherwise                  -> "need_tap_count" ("close to the limit" note if within the 11-breath margin)

Usage: python -I ml/decision_distribution.py <motion_signals.npz> <labels.dta>
"""
import os
import sys

import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingRegressor
from sklearn.impute import SimpleImputer
from sklearn.model_selection import GroupKFold
from sklearn.pipeline import make_pipeline

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rr_core import features, who_threshold  # noqa: E402

MARGIN = 11
Z = np.load(sys.argv[1])
meta = pd.read_stata(sys.argv[2])
meta["key"] = meta["filename"].astype(str)
meta = meta.set_index("key")

rows = []
for name in sorted({k.split("|")[0] for k in Z.files}):
    if name not in meta.index:
        continue
    r = meta.loc[name]
    d, fs = Z[name + "|diff"], float(Z[name + "|fs"][0])
    if len(d) < 100:
        continue
    for part, seg in (("A", d[: len(d) // 2]), ("B", d[len(d) // 2:])):
        f = features(seg, fs)
        f.update(name=name, y=float(r["respiratory_rate"]), age=float(r["age"]), sex=1.0 if str(r["sex"]) == "Male" else 0.0)
        rows.append(f)
D = pd.DataFrame(rows)
FEAT = [c for c in D.columns if c not in ("name", "y", "age", "sex")] + ["age", "sex"]
pred = np.zeros(len(D))
for tr, te in GroupKFold(5).split(D, D["y"], D["name"]):
    m = make_pipeline(SimpleImputer(strategy="median"), GradientBoostingRegressor(random_state=0)).fit(D.iloc[tr][FEAT], D["y"].values[tr])
    pred[te] = m.predict(D.iloc[te][FEAT])
D["pred"] = np.clip(pred, 10, 120)
V = D.groupby("name").agg(y=("y", "first"), age=("age", "first"), pred=("pred", "mean")).reset_index()  # two-clip upload


def outcome(est, age):
    thr = who_threshold(age)
    if est >= thr:
        return "EMERGENCY (fast, under 2 months)" if age < 2 else "FAST - see a doctor today"
    return "COUNT BY TAPPING (close to the limit)" if est >= thr - MARGIN else "COUNT BY TAPPING"


V["outcome"] = [outcome(e, a) for e, a in zip(V["pred"], V["age"])]
V["truly_fast"] = V["y"] >= V["age"].map(who_threshold)
V["band"] = pd.cut(V["age"], [-1, 1.99, 11.99, 60], labels=["under 2 months", "2-11 months", "1-5 years"])

print(f"{len(V)} videos (each a 60 s upload = two 30 s halves averaged); {int(V['truly_fast'].sum())} truly fast by the expert count\n")
print("WHAT A VIDEO-ONLY UPLOAD WOULD SAY:")
for o, n in V["outcome"].value_counts().items():
    tf = int(V.loc[V["outcome"] == o, "truly_fast"].sum())
    print(f"  {o:40s} {n:4d} ({100 * n / len(V):4.1f}%)   of which truly fast: {tf}")
print("\nBY AGE (share of uploads that get a 'fast'/'emergency' result):")
for b, g in V.groupby("band", observed=True):
    fast = g["outcome"].str.startswith(("FAST", "EMERGENCY"))
    print(f"  {b:15s} n={len(g):3d}  fast/emergency result: {fast.mean() * 100:4.1f}%   truly fast children: {g['truly_fast'].mean() * 100:4.1f}%")
flagged = V["outcome"].str.startswith(("FAST", "EMERGENCY"))
print(f"\nWhen it says fast, it is right {100 * (flagged & V['truly_fast']).sum() / max(1, flagged.sum()):.0f}% of the time; "
      f"it catches {100 * (flagged & V['truly_fast']).sum() / V['truly_fast'].sum():.0f}% of truly fast children (the rest are told to count by tapping).")
