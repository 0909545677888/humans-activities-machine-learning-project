# Human's Activities — Machine Learning Project

Semi-supervised human activity recognition on the [UCI HAR smartphone dataset](https://archive.ics.uci.edu/dataset/240/human+activity+recognition+using+smartphones), plus **Trace**, a local web app that plays back predictions from a sensor-window CSV.

Thirty volunteers wore a waist-mounted phone and performed six activities: walking, walking upstairs, walking downstairs, sitting, standing, and laying. Each row is one 2.56-second window (50% overlap) described by 561 time- and frequency-domain features from the accelerometer and gyroscope.

The training set keeps labels for only 20% of windows. The other 80% are treated as unlabeled. Models are chosen on subjects who never appear in training, then scored once on a held-out subject group.

## Results

Validation Macro-F1 selects the model. Test subjects are not used for that choice.

| Model | Validation Macro-F1 | Test accuracy | Test Macro-F1 |
| --- | ---: | ---: | ---: |
| Co-Training (time + frequency) | 0.941 | 0.962 | 0.962 |
| Self-training (RBF SVC) | 0.914 | 0.931 | 0.930 |
| Self-training (logistic regression) | 0.903 | 0.903 | 0.903 |
| Label spreading | 0.864 | 0.877 | 0.875 |
| Label propagation | 0.849 | 0.869 | 0.867 |

Co-Training is the default model in Trace. Full tables and plots are in `results/semi_supervised/`.

## Layout

```
notebooks/          exploration, preprocessing, and model training
data/raw/           UCI HAR files
data/processed/     tables written by the notebooks
models/             preprocessing bundle and saved classifiers
results/            metrics and figures
trace_app/          Trace web app (FastAPI + static pages)
```

## Setup

Python 3.13 is what this project was run with. The saved `.joblib` files need the same scikit-learn major version as `requirements.txt`.

From this folder:

```bash
python -m venv .venv
```

Windows:

```bash
.venv\Scripts\activate
pip install -r requirements.txt
```

macOS or Linux:

```bash
source .venv/bin/activate
pip install -r requirements.txt
```

## Notebooks

Run these from `notebooks/`, in order. Each notebook reads the files written by the one before it.

1. `01_data_exploration.ipynb` — load the raw UCI files and write `data/processed/HAR_train.csv` and `HAR_test.csv`.
2. `02_data_preprocessing.ipynb` — drop duplicate columns (561 → 540), scale, and save the preprocessing bundle.
3. `03_semi_supervised_training.ipynb` — train the five semi-supervised models and write `models/semi_supervised/`.

```bash
cd notebooks
jupyter notebook
```

## Trace

Trace serves the UI and the analysis API on port 8050. Start it from this folder (the one that contains `trace_app/`):

```bash
python -m uvicorn server:app --app-dir trace_app --host 127.0.0.1 --port 8050
```

Open [http://127.0.0.1:8050](http://127.0.0.1:8050).

On **Get started**, upload a CSV of sensor windows:

- 561 raw UCI HAR features, or
- 540 cleaned features (the columns kept after preprocessing)

A header row is optional. Columns named `subject_id`, `activity`, `activity_id`, `y`, `timestamp`, `t`, or `time` are ignored as features. A sample file is in `data/live tests/`.

The 3D label-propagation view is shown only when **LabelPropagation** is selected and the file has fewer than 20 windows. Co-Training uploads show the dual-view (time vs frequency) playback instead.

## Dataset

Anguita, D., Ghio, A., Oneto, L., Parra, X., and Reyes-Ortiz, J. L. *A Public Domain Dataset for Human Activity Recognition Using Smartphones*. European Symposium on Artificial Neural Networks, 2013.

The copy used here is under `data/raw/UCI HAR Dataset/`, including the original `README.txt`.
