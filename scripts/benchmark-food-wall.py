import argparse
from pathlib import Path
from time import perf_counter

import numpy as np
from ai_edge_litert.interpreter import Interpreter
from PIL import Image, ImageOps


class Classifier:
    def __init__(self, assets):
        self.model = Interpreter(model_path=str(assets / "potatoes.tflite"), num_threads=1)
        self.model.allocate_tensors()
        self.source = self.model.get_input_details()[0]["index"]
        self.target = self.model.get_output_details()[0]["index"]
        self.meal = np.fromfile(assets / "food.weights", "<f")
        self.objects = np.fromfile(assets / "produce.weights", "<f").reshape(10, 1281)
        self.scorer = Interpreter(model_path=str(assets / "stickers.tflite"), num_threads=4)
        self.scorer.allocate_tensors()

    def vector(self, path):
        with Image.open(path) as image:
            image.draft("RGB", (160, 160))
            image = ImageOps.exif_transpose(image)
            if "A" in image.getbands():
                background = Image.new("RGB", image.size, (244, 246, 253))
                background.paste(image, mask=image.getchannel("A"))
                image = background
            tile = image.convert("RGB").resize((160, 160), Image.Resampling.BILINEAR)
        self.model.set_tensor(self.source, np.asarray(tile)[None])
        self.model.invoke()
        x = self.model.get_tensor(self.target)[0].astype("f") + 128
        return x

    def accepts(self, path, sticker):
        if sticker:
            return self.score(path) > 3
        raw = self.vector(path)
        x = raw / max(np.linalg.norm(raw), 1)
        return self.meal[0] + x @ self.meal[1:] > 0 or (self.objects[:, 0] + self.objects[:, 1:] @ x).max() > 0.5

    def score(self, path):
        with Image.open(path) as image:
            picture = image.convert("RGBA")
        background = Image.new("RGB", picture.size, (244, 246, 253))
        background.paste(picture, mask=picture.getchannel("A"))
        tile = background.resize((224, 224), Image.Resampling.BILINEAR)
        turned = [tile.rotate(d, Image.Resampling.BILINEAR, fillcolor=(244, 246, 253)) for d in (10, -10)]
        scores = []
        for view in (tile, ImageOps.mirror(tile), *turned):
            self.scorer.set_tensor(self.scorer.get_input_details()[0]["index"], np.asarray(view, "f")[None])
            self.scorer.invoke()
            scores.append(self.scorer.get_tensor(self.scorer.get_output_details()[0]["index"]).item())
        return np.mean(scores)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Time local image decoding and food classification, not gallery access or segmentation.")
    parser.add_argument("food", type=Path)
    parser.add_argument("other", type=Path)
    parser.add_argument("--stickers", action="store_true")
    parser.add_argument("--runs", type=int, default=3)
    parser.add_argument("--assets", type=Path, default=Path("modules/food-finder/android/src/main/assets"))
    args = parser.parse_args()
    groups = [sorted(p for p in d.rglob("*") if p.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}) for d in (args.food, args.other)]
    if not all(groups):
        parser.error("Both directories must contain images")
    classifier = Classifier(args.assets)
    for _ in range(args.runs):
        start = perf_counter()
        hits, false = [sum(classifier.accepts(p, args.stickers) for p in group) for group in groups]
        elapsed = perf_counter() - start
        print(f"{elapsed:.3f}s: {hits}/{len(groups[0])} food kept, {false}/{len(groups[1])} non-food accepted")
