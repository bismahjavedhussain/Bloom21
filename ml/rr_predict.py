"""Estimate breathing rate from one chest video. Prints a single JSON object.
Usage: python -I ml/rr_predict.py <video> <age_months>

quality "low" = the model isn't sure of its own answer (about 1 video in 6: the child or the phone moved, or the
breathing hardly shows). The estimate is EXPERIMENTAL: the app only uses it to raise a warning, never to reassure
(models/rr_model_card.json has the measured errors).
"""
import json
import os
import sys

os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")           # before numpy: less memory, and the server has a share of one CPU
import numpy as np  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from rr_core import FS, estimate, read_motion, who_threshold  # noqa: E402

# numpy + PyAV only: the model runs from models/rr_model_trees.npz (written and checked by train_rr.py).


def main():
    if len(sys.argv) < 3:
        print(json.dumps({"ok": False, "reason": "usage"}))
        return
    path, age = sys.argv[1], float(sys.argv[2])
    with np.load(os.path.join(HERE, "models", "rr_model_trees.npz"), allow_pickle=False) as z:
        model = {k: z[k] for k in z.files}
    try:
        motion, duration = read_motion(path)
        V, A, L = motion.result()
    except Exception as e:  # unreadable / unsupported video
        print(json.dumps({"ok": False, "reason": "unreadable", "detail": type(e).__name__}))
        return
    if duration < 15 or len(V) < 15 * FS * 0.8:
        print(json.dumps({"ok": False, "reason": "too_short", "duration_s": round(duration, 1)}))
        return
    bpm, sure = estimate(V, A, L, age, model)
    if bpm is None:                                          # a still picture: nothing moves like breathing
        print(json.dumps({"ok": False, "reason": "no_breathing_seen", "duration_s": round(duration, 1)}))
        return
    print(json.dumps({
        "ok": True,
        "bpm": round(bpm, 1),
        "sure": round(sure, 2),
        "quality": "good" if sure >= float(model["sure_from"][0]) else "low",
        "duration_s": round(duration, 1),
        "who_threshold": who_threshold(age),
    }))


if __name__ == "__main__":
    main()
