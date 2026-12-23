"""Writes the trained breathing model as plain numpy arrays (models/rr_model_trees.npz), so the server can run it
with numpy alone (rr_core.predict_trees): no scikit-learn, scipy, pandas or joblib, about 200 MB less memory per
check. Run it after every training (npm run train:rr does). It refuses to write a file that doesn't match.

Usage: python -I ml/export_model.py
"""
import os
import sys

import joblib
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from rr_core import predict_trees  # noqa: E402

bundle = joblib.load(os.path.join(HERE, "models", "rr_model.joblib"))
pipe, names = bundle["model"], bundle["features"]
steps = dict(pipe.steps)
imp, gbr = steps["simpleimputer"], steps["gradientboostingregressor"]
assert imp.strategy == "median" and not np.isnan(imp.statistics_).any(), "imputer must be median with no empty columns"
assert gbr.loss == "squared_error" and gbr.init_.strategy == "mean", "only the squared-error / mean-init model is supported"
assert len(imp.statistics_) == len(names) == gbr.n_features_in_

trees = [e[0].tree_ for e in gbr.estimators_]
width = max(t.node_count for t in trees)
pad = lambda get, fill, dtype: np.array([np.pad(get(t), (0, width - t.node_count), constant_values=fill) for t in trees], dtype=dtype)  # noqa: E731
m = {
    "features": np.array(names),
    "medians": imp.statistics_.astype(float),
    "init": np.array([float(np.ravel(gbr.init_.constant_)[0])]),
    "learning_rate": np.array([float(gbr.learning_rate)]),
    "feature": pad(lambda t: np.maximum(t.feature, 0), 0, np.int32),  # leaves have feature -2; never read
    "threshold": pad(lambda t: t.threshold, 0.0, float),
    "left": pad(lambda t: t.children_left, -1, np.int32),
    "right": pad(lambda t: t.children_right, -1, np.int32),
    "value": pad(lambda t: t.value[:, 0, 0], 0.0, float),
}

# Check against scikit-learn on varied rows: medians, random spreads, every tree threshold +-, and missing values.
rng = np.random.default_rng(0)
lo, hi = m["medians"] * 0.2 - 5, m["medians"] * 2.5 + 5
rows = [m["medians"], *(rng.uniform(lo, hi) for _ in range(3000))]
for t in range(m["feature"].shape[0]):
    for node in range(width):
        if m["left"][t, node] != -1:
            for eps in (-1e-6, 0.0, 1e-6):
                r = m["medians"].copy()
                r[m["feature"][t, node]] = m["threshold"][t, node] + eps
                rows.append(r)
for _ in range(500):
    r = rng.uniform(lo, hi)
    r[rng.random(len(r)) < 0.3] = np.nan
    rows.append(r)
X = np.array(rows)
import pandas as pd  # noqa: E402  (only here, for the check: the model was fitted on a DataFrame)
want = pipe.predict(pd.DataFrame(X, columns=names))
got = np.array([predict_trees(m, r) for r in X])
diff = np.abs(want - got).max()
print(f"checked {len(X)} rows against scikit-learn: largest difference {diff:.2e}")
if diff > 1e-9:
    sys.exit("MISMATCH: not writing models/rr_model_trees.npz")
np.savez(os.path.join(HERE, "models", "rr_model_trees.npz"), **m)
print(f"saved ml/models/rr_model_trees.npz ({len(trees)} trees, up to {width} nodes each)")
