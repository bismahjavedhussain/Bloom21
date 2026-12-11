"""Diagnostic: is low fast-breathing sensitivity caused by 30 s clips, or by shrinkage toward age norms?
Compares, on FULL 60 s signals with 5-fold CV: learned (age+sex), learned (no age), classical peak.
Usage: python -I ml/check_sensitivity.py <motion_signals.npz> <labels.dta>"""
import os
import sys

import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingRegressor
from sklearn.impute import SimpleImputer
from sklearn.model_selection import KFold, cross_val_predict
from sklearn.pipeline import make_pipeline

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rr_core import features, who_threshold  # noqa: E402

Z = np.load(sys.argv[1])
meta = pd.read_stata(sys.argv[2])
meta["key"] = meta["filename"].astype(str)
meta = meta.set_index("key")
rows = []
for name in sorted({k.split("|")[0] for k in Z.files}):
    if name not in meta.index:
        continue
    r = meta.loc[name]
    f = features(Z[name + "|diff"], float(Z[name + "|fs"][0]))
    f.update(y=float(r["respiratory_rate"]), age=float(r["age"]), sex=1.0 if str(r["sex"]) == "Male" else 0.0)
    rows.append(f)
D = pd.DataFrame(rows)
y, ages = D["y"].values, D["age"].values
thr = np.array([who_threshold(a) for a in ages])
fast = y >= thr
SPEC = [c for c in D.columns if c not in ("y", "age", "sex")]
mdl = make_pipeline(SimpleImputer(strategy="median"), GradientBoostingRegressor(random_state=0))
cv = KFold(5, shuffle=True, random_state=0)


def show(name, est):
    flag = est >= thr
    sens = (flag & fast).sum() / fast.sum()
    spec = (~flag & ~fast).sum() / (~fast).sum()
    print(f"{name:34s} MAE={np.nanmean(np.abs(est - y)):5.2f}  sens={sens:.3f}  spec={spec:.3f}  "
          f"mean pred on fast cases={np.nanmean(est[fast]):5.1f} (true {y[fast].mean():.1f})")


print(f"n={len(D)}  fast-breathing cases (WHO, by age) = {fast.sum()}")
show("learned + age + sex (SAANS #5)", cross_val_predict(mdl, D[SPEC + ["age", "sex"]], y, cv=cv))
show("learned, spectral only (#4)", cross_val_predict(mdl, D[SPEC], y, cv=cv))
show("classical spectral peak (#2)", D["bpm_peak"].values)
