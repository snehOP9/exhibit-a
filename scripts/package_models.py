"""Bundle only the trusted synthetic data and the two verified model versions."""

import hashlib
import tarfile

from exhibit_ml.loader import get, verify
from exhibit_ml.schema import ART, DATA, ROOT, digest, read

manifest = get(DATA / "generator_manifest.json")
if manifest["config_hash"] != digest(read("generator")) or manifest["injected_gap"] < 0.08:
    raise ValueError("Dataset does not meet the generator contract")
release = ROOT / "release"
release.mkdir(exist_ok=True)
bundle = release / "models.tar.gz"
with tarfile.open(bundle, "w:gz") as archive:
    for filename in ["loans.parquet", "generator_manifest.json"]:
        archive.add(DATA / filename, arcname="data/synthetic/" + filename)
    for name in ("exhibit-a-aware", "exhibit-a-unaware"):
        path = ART / name / read("model")["version"]
        if verify(path)["training_data"] != manifest:
            raise ValueError("Mismatched training data")
        files = list(get(path / "checksums.json")) + [
            "checksums.json",
            "card.json",
            "metrics.json",
            "fairness_report.json",
            "global_shap.json",
            "reliability.json",
        ]
        for filename in files:
            source = path / filename
            if not source.resolve().is_relative_to(path.resolve()) or source.is_symlink():
                raise ValueError("Invalid model file")
            archive.add(source, arcname="artifacts/" + source.relative_to(ART).as_posix())
checksum = hashlib.sha256(bundle.read_bytes()).hexdigest()
(release / "models.sha256").write_bytes(f"{checksum}  models.tar.gz\n".encode())
print(bundle.name, bundle.stat().st_size, checksum)
