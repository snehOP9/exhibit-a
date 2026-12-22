import numpy as np

from .schema import cats, names


class Preprocess:
    def __init__(self, train, aware):
        self.keys = names if aware else names[3:]
        self.bounds = {
            k: tuple(train[k].quantile([0.01, 0.99])) for k in self.keys if k not in cats
        }
        self.median = self.encode(train).median()

    def encode(self, x):
        x = x[self.keys].copy()
        for k in self.keys:
            if k in cats:
                x[k] = x[k].map({v: i for i, v in enumerate(cats[k])})
            else:
                x[k] = x[k].clip(*self.bounds[k])
        return x

    def transform(self, x):
        y = self.encode(x)
        return np.column_stack([y.fillna(self.median), y.isna()]).astype(float)


def calibrated(cal, x):
    return cal.predict_proba(x[:, None])[:, 1] if hasattr(cal, "predict_proba") else cal.predict(x)
