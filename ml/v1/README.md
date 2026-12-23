# The first breathing-rate model (2026-12-09)

Kept so the comparison in the main README can be repeated. **The app doesn't use it**: it runs `ml/rr_predict.py`.

It measured how much the picture changed from moment to moment (8 times a second), which looks the same for breathing in
and out, and it read fast breathing about 13 breaths a minute too low. Its own card is `models/rr_model_card.json`.

```bash
python -I ml/v1/rr_predict.py <video> <age in months> [male|female]
```

In the scripts here, "ml/" in the usage lines and messages now means "ml/v1/".
