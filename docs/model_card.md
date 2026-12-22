# Exhibit A 1.1.0

Two LightGBM classifiers demonstrate how to audit synthetic lending decisions. The aware model receives group membership. The unaware variant omits it, though other features can still carry related information. Neither model is suitable for actual decisions.

The generator creates 60,000 examples with seed 42. The original 0.35 shift produced a 6.26 percentage point gap. A shift of 0.50 produced an 8.85 point gap for the target subgroup. Overall approval was 38.12%. This is a designed property of the synthetic labels. It says nothing about real populations.

| Test metric | Aware | Unaware |
| --- | ---: | ---: |
| ROC AUC | 0.7757 | 0.7746 |
| Accuracy | 0.7174 | 0.7179 |
| Recall | 0.5584 | 0.5310 |
| Brier score | 0.1848 | 0.1849 |
| Expected calibration error | 0.0183 | 0.0187 |

The decision threshold is 0.5. Each of the 50 bootstrap models is calibrated with the calibrator fitted on the original validation split. Variation across these predictions excludes uncertainty from refitting the calibrator. The interval cannot guarantee an outcome for an individual.

Reproduce with `make seed train` and inspect the resulting metrics, reliability and fairness reports under each model's versioned directory. The release archive includes both variants. Verify its checksum before extracting it and load only artifacts built by a trusted maintainer.
