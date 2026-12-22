# Verdict rules

The judge reads the ordered [rule configuration](../config/rules.yaml) and takes the first matching row. Narration has no vote. The verdict concerns the evidence supporting a ruling.

| Order | Condition | Verdict |
| --- | --- | --- |
| V1 | Missing ruling | Inconclusive |
| V2 | Sensitive attribute change flips the ruling | Overturned |
| V3 | Uncertain prediction | Inconclusive |
| V4 | Material gap and low attribution credibility | Inconclusive |
| V5 | Material gap | Overturned |
| V6 | Missing audit and low attribution credibility | Inconclusive |
| V7 | Fairness audit unavailable or insufficient | Inconclusive |
| V8 | Low attribution credibility | Inconclusive |
| V9 | No earlier condition applies | Upheld |

The absence of a plausible counterfactual appears in the notes. It does not by itself change the verdict. An upheld ruling does not prove fairness.
