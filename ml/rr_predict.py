"""Estimate breathing rate from one chest video. Prints a single JSON object.
Usage: python -I ml/rr_predict.py <video> <age_months> [male|female]

A clip of 50 s or more is split into two halves and averaged (the app normally sends one ~30 s clip per
call and averages two calls itself). The estimate is EXPERIMENTAL and tends to read LOW on fast breathing
(see models/rr_model_card.json) — the app only uses it to escalate, never to reassure.
"""
import json
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from rr_core import features, load_trees, motion_signal, predict_trees, who_threshold  # noqa: E402

# numpy + PyAV only: the model runs from models/rr_model_trees.npz (ml/export_model.py, checked against
# scikit-learn), so a check needs about 60 MB instead of about 270 MB.


def main():
    if len(sys.argv) < 3:
        print(json.dumps({"ok": False, "reason": "usage"}))
        return
    path, age = sys.argv[1], float(sys.argv[2])
    sex = 1.0 if (len(sys.argv) > 3 and sys.argv[3].lower().startswith("m")) else 0.0
    model = load_trees(os.path.join(HERE, "models", "rr_model_trees.npz"))
    feat_names = [str(n) for n in model["features"]]
    with open(os.path.join(HERE, "models", "rr_model_card.json"), encoding="utf-8") as fh:
        card = json.load(fh)
    q = card["quality_thresholds"]

    try:
        diff, fs, duration = motion_signal(path)
    except Exception as e:  # unreadable / unsupported video
        print(json.dumps({"ok": False, "reason": "unreadable", "detail": type(e).__name__}))
        return
    if duration < 15 or len(diff) < 15 * fs * 0.8:
        print(json.dumps({"ok": False, "reason": "too_short", "duration_s": round(duration, 1)}))
        return

    half = len(diff) // 2
    segments = [diff[:half], diff[half:]] if duration >= 50 else [diff]
    parts = []
    for seg in segments:
        f = features(seg, fs)
        f["age"], f["sex"] = age, sex
        bpm = float(np.clip(predict_trees(model, [f.get(k, np.nan) for k in feat_names]), 10, 120))
        issues = []
        if f["conf"] < q["conf_low"]:
            issues.append("no_clear_rhythm")
        if f["rms"] < q["rms_low"]:
            issues.append("too_little_motion")
        if f["rms"] > q["rms_high"]:
            issues.append("too_much_movement")
        parts.append({"bpm": round(bpm, 1), "conf": round(float(f["conf"]), 4), "issues": issues})

    est = float(np.mean([p["bpm"] for p in parts]))
    print(json.dumps({
        "ok": True,
        "bpm": round(est, 1),
        "parts": parts,
        "duration_s": round(duration, 1),
        "quality": "low" if any(p["issues"] for p in parts) else "good",
        "who_threshold": who_threshold(age),
        "model": {
            "mae_single_clip": card["mae_single_clip"],
            "mae_two_clip_average": card["mae_two_clip_average"],
            "escalation_margin_bpm": card["escalation_rule"]["margin_bpm"],
            "reads_low_on_fast_breathing": True,
        },
    }))


if __name__ == "__main__":
    main()
