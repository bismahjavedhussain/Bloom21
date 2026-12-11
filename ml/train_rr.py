"""Train Umeed's breathing-rate model from the SAANS motion signals.

Usage (from the umeed folder):
  python -I ml/train_rr.py "<...>/Project research/data/rr/motion_signals.npz" \
                           "<...>/Video Dataset for Respiratory Rate Counting in Chi/Stata File/Data Respiratory Rate Counting from Video Recording.dta"

Data: "Video Dataset for Respiratory Rate Counting in Children" (Mendeley Data, doi:10.17632/72dd3rkttf.2,
CC BY 4.0) — 332 one-minute chest videos of children 0–59 months from three facility tiers in Bangladesh,
each labelled with a manually counted respiratory rate. Motion signals were extracted by the SAANS
pipeline (central torso ROI, frame differencing, 8 Hz).

The app records two ~30 s clips, so each 60 s video is split into two halves (664 training clips).
Cross-validation groups both halves of a video together (no leakage), and we report:
  * per-clip MAE, and MAE of the two-clip average (what the app actually uses)
  * an age-only baseline (the number to beat)
  * WHO fast-breathing sensitivity / specificity, and the "close to the limit" rule
"""
import json
import os
import sys
import datetime as dt

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingRegressor
from sklearn.impute import SimpleImputer
from sklearn.model_selection import GroupKFold
from sklearn.pipeline import make_pipeline

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rr_core import features, who_threshold  # noqa: E402

signals_path, meta_path = sys.argv[1], sys.argv[2]
out_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "models")
os.makedirs(out_dir, exist_ok=True)

Z = np.load(signals_path)
meta = pd.read_stata(meta_path)
meta["key"] = meta["filename"].astype(str)
meta = meta.set_index("key")

rows = []
for name in sorted({k.split("|")[0] for k in Z.files}):
    if name not in meta.index:
        continue
    r = meta.loc[name]
    d = Z[name + "|diff"]
    fs = float(Z[name + "|fs"][0])
    if len(d) < 100:
        continue
    half = len(d) // 2
    for part, seg in (("A", d[:half]), ("B", d[half:])):
        f = features(seg, fs)
        f.update(name=name, part=part, y=float(r["respiratory_rate"]), age=float(r["age"]),
                 sex=1.0 if str(r["sex"]) == "Male" else 0.0)
        rows.append(f)
D = pd.DataFrame(rows)
FEAT = [c for c in D.columns if c not in ("name", "part", "y", "age", "sex")] + ["age", "sex"]
y, groups, ages = D["y"].values, D["name"].values, D["age"].values
print(f"clips: {len(D)} from {D['name'].nunique()} videos | RR {y.min():.0f}-{y.max():.0f} | age 0-{ages.max():.0f} months")


def make_model():
    return make_pipeline(SimpleImputer(strategy="median"), GradientBoostingRegressor(random_state=0))


# ---- grouped cross-validation (both halves of a video stay in the same fold) ----
pred = np.zeros(len(D))
for tr, te in GroupKFold(n_splits=5).split(D, y, groups):
    m = make_model().fit(D.iloc[tr][FEAT], y[tr])
    pred[te] = m.predict(D.iloc[te][FEAT])
pred = np.clip(pred, 10, 120)
D["pred"] = pred

# age-only baseline (no video): median label per age band, also cross-validated
bands = pd.cut(D["age"], [-1, 1, 2, 3, 5, 11, 23, 59], labels=False).values
base = np.zeros(len(D))
for tr, te in GroupKFold(n_splits=5).split(D, y, groups):
    med = pd.Series(y[tr]).groupby(bands[tr]).median()
    base[te] = [med.get(b, np.median(y[tr])) for b in bands[te]]

clip_mae = float(np.abs(pred - y).mean())
base_mae = float(np.abs(base - y).mean())
V = D.groupby("name").agg(y=("y", "first"), age=("age", "first"), pred=("pred", "mean"),
                          a=("pred", "first"), b=("pred", "last")).reset_index()
avg_mae = float(np.abs(V["pred"] - V["y"]).mean())
disagree = np.abs(V["a"] - V["b"])


def rule_stats(est, truth, age, margin=0.0):
    thr = np.array([who_threshold(a) for a in age])
    flag, fast = est >= thr - margin, truth >= thr
    tp, fn = int((flag & fast).sum()), int((~flag & fast).sum())
    fp, tn = int((flag & ~fast).sum()), int((~flag & ~fast).sum())
    return dict(sensitivity=round(tp / max(1, tp + fn), 3), specificity=round(tn / max(1, tn + fp), 3),
                fast_cases=tp + fn, flagged=int(flag.sum()))


margin = round(avg_mae)

# The model reads LOW on fast breathers (it shrinks toward age norms), so the video can only be used to
# ESCALATE. Choose the smallest safety margin (flag when estimate >= WHO threshold - margin) that catches
# at least 90% of fast-breathing children on the two-clip average. (Chosen on CV predictions of this same
# dataset, so the true field sensitivity will be somewhat lower — stated in the model card.)
sweep = []
for m_ in range(0, 21):
    s_ = rule_stats(V["pred"].values, V["y"].values, V["age"].values, m_)
    sweep.append({"margin_bpm": m_, **s_})
chosen = next((s_ for s_ in sweep if s_["sensitivity"] >= 0.90), sweep[-1])
strata = {}
for lab, lo, hi in (("0-1 mo", -1, 1), ("2-4 mo", 1, 4), ("5-11 mo", 4, 11), ("12-59 mo", 11, 60)):
    msk = (V["age"] > lo) & (V["age"] <= hi)
    if msk.sum():
        strata[lab] = dict(n=int(msk.sum()), mae=round(float(np.abs(V.loc[msk, "pred"] - V.loc[msk, "y"]).mean()), 2))

conf_low = float(np.percentile(D["conf"], 10))
rms_lo, rms_hi = float(np.percentile(D["rms"], 1)), float(np.percentile(D["rms"], 99))
low = D["conf"] < conf_low
card = {
    "trained": dt.date.today().isoformat(),
    "data": "Video Dataset for Respiratory Rate Counting in Children — Mendeley Data doi:10.17632/72dd3rkttf.2 (CC BY 4.0)",
    "pipeline": "SAANS M1 (motion signal + spectral features + gradient boosting with age & sex)",
    "videos": int(D["name"].nunique()), "clips": int(len(D)),
    "cv": "5-fold GroupKFold by video",
    "mae_single_clip": round(clip_mae, 2),
    "mae_two_clip_average": round(avg_mae, 2),
    "mae_age_only_baseline": round(base_mae, 2),
    "two_clip_disagreement_median": round(float(np.median(disagree)), 1),
    "two_clip_disagreement_p90": round(float(np.percentile(disagree, 90)), 1),
    "mae_by_age_two_clip": strata,
    "who_fast_breathing_two_clip": rule_stats(V["pred"].values, V["y"].values, V["age"].values),
    "who_fast_or_near_limit_two_clip": {"margin_bpm": margin, **rule_stats(V["pred"].values, V["y"].values, V["age"].values, margin)},
    "who_fast_breathing_single_clip": rule_stats(D["pred"].values, y, ages),
    "mean_prediction_on_fast_cases": round(float(V.loc[V["y"] >= V["age"].map(who_threshold), "pred"].mean()), 1),
    "mean_true_rate_on_fast_cases": round(float(V.loc[V["y"] >= V["age"].map(who_threshold), "y"].mean()), 1),
    "escalation_rule": {**chosen, "note": "flag if two-clip estimate >= WHO threshold - margin; margin chosen for >=90% sensitivity on CV predictions (optimistic)", "flagged_fraction": round(chosen["flagged"] / len(V), 3)},
    "margin_sweep": [s_ for s_ in sweep if s_["margin_bpm"] in (0, 4, 8, 10, 12, 15, 20)],
    "quality_thresholds": {"conf_low": round(conf_low, 4), "rms_low": round(rms_lo, 4), "rms_high": round(rms_hi, 4)},
    "mae_low_conf_clips": round(float(np.abs(pred[low] - y[low]).mean()), 2),
    "mae_other_clips": round(float(np.abs(pred[~low] - y[~low]).mean()), 2),
}
print(json.dumps(card, indent=2))

final = make_model().fit(D[FEAT], y)
joblib.dump({"model": final, "features": FEAT, "card": card}, os.path.join(out_dir, "rr_model.joblib"))
with open(os.path.join(out_dir, "rr_model_card.json"), "w", encoding="utf-8") as fh:
    json.dump(card, fh, indent=2)
print("saved ml/models/rr_model.joblib and rr_model_card.json")

# The server runs the model from plain numpy arrays (no scikit-learn); write and check them now, or it keeps
# using the previous model.
import subprocess  # noqa: E402
subprocess.run([sys.executable, "-I", os.path.join(os.path.dirname(os.path.abspath(__file__)), "export_model.py")], check=True)
