"""Train the breathing-rate model from the videos, and measure it honestly.

Usage: python -I ml/train_rr.py "<...>/Video Dataset for Respiratory Rate Counting in Chi"
       (the folder with "Video Files" and "Stata File"; the videos are only read)

Data: "Video Dataset for Respiratory Rate Counting in Children" (Mendeley Data, doi:10.17632/72dd3rkttf.2, CC BY 4.0):
332 one-minute chest videos of children 0-59 months from three facility tiers in Bangladesh, one per child, each with
the breaths counted by physicians.

What is learned is only WHICH COUNT TO TRUST (rr_core.py, step 5). Each video is used whole and as two halves (parents
may stop recording after 30 s), fast breathers count double, and three models with different seeds are averaged.

Measured twice (models/rr_model_card.json):
  final test   100 children kept apart from the start (locked_test.json) and opened once, on 2026-12-24, after the design
               was fixed; the model was trained on the other 232. For a NEW design they are no longer unseen.
  cross-check  5-fold cross-validation by child over all 332, repeated 3 times: every answer comes from models that
               never saw the child.
The saved model is then trained on all 332. The first run takes about 25 minutes, 15 of them to read the videos; their
motion is then kept in the temp folder, so later runs take about 7.
Needs scikit-learn and pandas as well (on the PC only; the server needs numpy + PyAV).
"""
import datetime as dt
import glob
import json
import os
import sys
import tempfile
from concurrent.futures import ProcessPoolExecutor

os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")           # before numpy: several processes run at once, one thread each
import numpy as np  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import rr_core as rc  # noqa: E402

CACHE = os.path.join(tempfile.gettempdir(), "bloom21-rr-motion")
SEEDS, REPEATS, FOLDS, SURE_FROM = (0, 1, 2), 3, 5, 0.25
WORKERS = 4


def read(path):
    """One video -> candidate counts for the whole recording and for each half."""
    name = os.path.splitext(os.path.basename(path))[0]
    saved = os.path.join(CACHE, name + ".npz")
    if not os.path.exists(saved):
        V, A, L = rc.read_motion(path)[0].result()
        np.savez(saved + ".tmp.npz", V=V.astype(np.float32), A=A.astype(np.float32), L=L.astype(np.float32))
        os.replace(saved + ".tmp.npz", saved)
    with np.load(saved) as z:
        V, A, L = (z[k].astype(float) for k in "VAL")
    h, T = len(V) // 2, len(V)
    return name, [rc.candidates(V[a:b], A, L[a:b + 1]) for a, b in ((0, T), (0, h), (h, T))]


def fit(C, age, y):
    """C: per child [whole, first half, second half] -> (prior, fitted models)."""
    from sklearn.ensemble import GradientBoostingRegressor
    B = rc.age_terms(age)
    b = np.linalg.lstsq(B, np.log(y), rcond=None)[0]
    prior = np.r_[b, np.std(np.log(y) - B @ b)]
    X, t, w = [], [], []
    for parts, a, v in zip(C, age, y):
        for k, c in enumerate(parts):
            if len(c) >= 3:
                X.append(rc.trust_features(c, a, prior))
                t.append(np.exp(-0.5 * ((c[:, 0] - v) / 2.5) ** 2))   # 1 = this count is right, 0 = far off
                w.append(np.full(len(c), (1.0 if k == 0 else 0.5) * (2.0 if v >= rc.who_threshold(a) else 1.0) / len(c)))
    X, t, w = map(np.concatenate, (X, t, w))
    make = lambda s: GradientBoostingRegressor(n_estimators=150, max_depth=4, learning_rate=0.06, subsample=0.5,  # noqa: E731
                                               min_samples_leaf=45, max_features=0.4, random_state=s)
    return prior, [make(s).fit(X, t, sample_weight=w) for s in SEEDS], X


def as_arrays(prior, models, X):
    """The trees as plain arrays (rr_core.predict_trees), checked against scikit-learn before anything is saved."""
    trees = [e[0].tree_ for g in models for e in g.estimators_]
    width = max(t.node_count for t in trees)
    pad = lambda get, fill, kind: np.array([np.pad(get(t), (0, width - t.node_count), constant_values=fill) for t in trees], dtype=kind)  # noqa: E731
    k = len(models)
    m = dict(prior=prior, sure_from=np.array([SURE_FROM]), init=np.array([np.mean([np.ravel(g.init_.constant_)[0] for g in models])]),
             feature=pad(lambda t: np.maximum(t.feature, 0), 0, np.int16), threshold=pad(lambda t: t.threshold, 0.0, float),
             left=pad(lambda t: t.children_left, -1, np.int16), right=pad(lambda t: t.children_right, -1, np.int16),
             value=pad(lambda t: t.value[:, 0, 0], 0.0, float) * models[0].learning_rate / k)
    rng = np.random.default_rng(0)
    rows = np.concatenate([X[rng.integers(0, len(X), 3000)], X[rng.integers(0, len(X), 3000)] * rng.uniform(0.7, 1.3, (3000, X.shape[1]))])
    diff = np.abs(np.mean([g.predict(rows) for g in models], 0) - rc.predict_trees(m, rows)).max()
    print(f"checked {len(rows)} rows against scikit-learn: largest difference {diff:.1e}")
    if diff > 1e-9:
        sys.exit("MISMATCH: nothing saved")
    return m


def answers(C, age, y, train, test):
    """Fit on some children, answer for others -> part (whole, half, half) x (rate, sureness) x test children."""
    prior, models, _ = fit([C[i] for i in train], age[train], y[train])
    out = np.zeros((3, 2, len(test)))
    for j, i in enumerate(test):
        for k, c in enumerate(C[i]):
            t = np.mean([g.predict(rc.trust_features(c, age[i], prior)) for g in models], 0)
            out[k, :, j] = rc.answer(c, t, age[i], prior)[:2]
    return out


def one_repeat(args):
    C, age, y, repeat = args
    order = np.random.default_rng(repeat).permutation(len(y))
    out = np.zeros((3, 2, len(y)))
    for f in range(FOLDS):
        test = order[f::FOLDS]
        out[:, :, test] = answers(C, age, y, np.setdiff1d(order, test), test)
    return out


def measures(est, y, thr):
    d, fast, flag = np.abs(est - y), y >= thr, est >= thr
    return dict(average_error=d.mean(), typical_error=np.median(d), within_3=(d <= 3).mean(), within_5=(d <= 5).mean(),
                sensitivity=flag[fast].mean(), specificity=(~flag[~fast]).mean(), bias_on_fast=(est - y)[fast].mean())


def average(rows):
    return {k: round(float(np.mean([r[k] for r in rows])), 3) for k in rows[0]}


def main():
    import pandas as pd
    root = sys.argv[1]
    files = sorted(glob.glob(os.path.join(root, "Video Files", "**", "*.mp4"), recursive=True))
    meta = pd.read_stata(glob.glob(os.path.join(root, "Stata File", "*.dta"))[0])
    meta["filename"] = meta["filename"].astype(str)
    meta = meta.set_index("filename")
    os.makedirs(CACHE, exist_ok=True)
    with ProcessPoolExecutor(WORKERS) as pool:
        got = {}
        for i, (n, c) in enumerate(pool.map(read, files)):
            got[n] = c
            if (i + 1) % 50 == 0:
                print(f"{i + 1}/{len(files)} videos read", flush=True)
        names = [n for n in sorted(got) if n in meta.index]
        C = [got[n] for n in names]
        age, y = meta.loc[names, "age"].values.astype(float), meta.loc[names, "respiratory_rate"].values.astype(float)
        thr = np.array([rc.who_threshold(a) for a in age])
        with open(os.path.join(HERE, "locked_test.json"), encoding="utf-8") as fh:
            locked = np.isin(names, json.load(fh))
        final = pool.submit(answers, C, age, y, np.flatnonzero(~locked), np.flatnonzero(locked))
        runs = list(pool.map(one_repeat, [(C, age, y, r) for r in range(REPEATS)]))
        final = final.result()
    fast = y >= thr
    whole = [r[0] for r in runs]
    sure = [w[1] >= SURE_FROM for w in whole]
    fy, ft, fsure = y[locked], thr[locked], final[0][1] >= SURE_FROM
    by_age = {}
    for lab, lo, hi in (("0-1 months", 0, 2), ("2-11 months", 2, 12), ("12-59 months", 12, 60)):
        k = (age >= lo) & (age < hi)
        by_age[lab] = {"videos": int(k.sum()), "fast": int((k & fast).sum()), **average([measures(w[0][k], y[k], thr[k]) for w in whole])}
    card = {
        "trained": dt.date.today().isoformat(),
        "data": "Video Dataset for Respiratory Rate Counting in Children, Mendeley Data doi:10.17632/72dd3rkttf.2 (CC BY 4.0)",
        "method": "signed motion of small windows, breaths counted as waves over the whole recording, boosted trees choose the count to trust (rr_core.py)",
        "videos": len(names), "fast_breathing": int(fast.sum()),
        "final_test": {
            "children": int(locked.sum()), "fast_breathing": int((fy >= ft).sum()),
            "how": "kept apart from the start, opened once after the design was fixed; trained on the other children",
            "one_minute": average([measures(final[0][0], fy, ft)]),
            "half_minute": average([measures(final[k][0], fy, ft) for k in (1, 2)]),
            "when_sure": {"share_of_videos": round(float(fsure.mean()), 3), **average([measures(final[0][0][fsure], fy[fsure], ft[fsure])])},
        },
        "cross_check": f"{FOLDS}-fold cross-validation by child, {REPEATS} repeats, all videos (everything below); fast = WHO IMCI limit for the age",
        "one_minute": average([measures(w[0], y, thr) for w in whole]),
        "half_minute": average([measures(r[k][0], y, thr) for r in runs for k in (1, 2)]),
        "sure_from": SURE_FROM,
        "when_sure": {"share_of_videos": round(float(np.mean(sure)), 3), **average([measures(w[0][s], y[s], thr[s]) for w, s in zip(whole, sure)])},
        "when_unsure": average([measures(w[0][~s], y[~s], thr[~s]) for w, s in zip(whole, sure)]),
        "by_age": by_age,
        "limits": "Hospital and clinic videos of a bare chest and tummy from one country; not yet tested on parents' own phone recordings or on children with Down syndrome.",
    }
    print(json.dumps(card, indent=2))
    prior, models, X = fit(C, age, y)
    m = as_arrays(prior, models, X)
    out = os.path.join(HERE, "models")
    os.makedirs(out, exist_ok=True)
    np.savez_compressed(os.path.join(out, "rr_model_trees.npz"), **m)
    with open(os.path.join(out, "rr_model_card.json"), "w", encoding="utf-8", newline="\n") as fh:
        json.dump(card, fh, indent=2)
        fh.write("\n")
    print("saved ml/models/rr_model_trees.npz and rr_model_card.json")


if __name__ == "__main__":
    main()
