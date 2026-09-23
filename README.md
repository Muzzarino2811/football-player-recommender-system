# ⚽ ScoutAI — Role-Based Football Player Classification & Ranking System

A web-based scouting assistant that classifies and ranks football player candidates using machine learning. Built with **React** (frontend) and **FastAPI** (backend), powered by an **XGBoost** regression model trained on player statistics from Europe's top five leagues.

> Developed as a final thesis project at Politeknik Negeri Malang (2026) by **Muzzarino Khaira Akbar**.

---

## 📌 Overview

Football recruitment requires a structured screening process, as each playing position demands different performance indicators. ScoutAI automates the initial screening phase by:

1. Grouping players into role-based groups (**GK, DEF, MID, FWD**)
2. Predicting individual player ratings using XGBoost Regressor (**Model A**)
3. Calculating a **Scouting Score** by combining predicted rating and role-based statistical fit
4. Ranking and displaying candidates based on the Scouting Score

The system also provides supporting information such as **Position Familiarity**, **Formation Suitability**, and **Player Archetype** to enrich candidate analysis.

---

## ✨ Features

| Feature | Description |
|---|---|
| 🔍 **Search & Filter** | Search players by name, filter by position, league, club, and more |
| 🏆 **Scouting Score Ranking** | Weighted hybrid score combining ML prediction and statistical fit |
| 📊 **Player Detail** | In-depth stats, archetype label, formation suitability info |
| ⚖️ **Player Comparison** | Side-by-side comparison of two or more candidates |
| 🎯 **Position Familiarity** | Probability score of a player fitting alternative positions |
| 🗂️ **Formation Suitability** | Predicted compatibility with various tactical formations |
| 🧬 **Player Archetype** | K-Means clustering to identify player style/profile |

---

## 🧠 ML Models

| Model | Algorithm | Purpose |
|---|---|---|
| **Model A** | XGBoost Regressor | Predict player rating per role group (main ranking input) |
| **Model B** | XGBoost / Random Forest | Position Familiarity |
| **Model C** | Extra Trees Classifier | Formation Suitability |
| **Clustering** | K-Means | Player Archetype identification |

### Scouting Score Formula

```
Scouting Score = (0.65 × SML + 0.35 × SFit) × 100
```

- **SML** — Normalized predicted rating from Model A
- **SFit** — Role-based statistical suitability score

### Model A Performance (R²)

| Role Group | R² Score |
|---|---|
| FWD (Forwards) | 0.8430 |
| MID (Midfielders) | ~0.75 |
| DEF (Defenders) | ~0.65 |
| GK (Goalkeepers) | 0.1432 |

---

## 📦 Dataset

- **Source**: [Football Player Dataset (Transfermarkt + WhoScored)](https://www.kaggle.com) via Kaggle (Akin, 2024)
- **Coverage**: 1,533 players from Europe's top 5 leagues (Premier League, La Liga, Serie A, Bundesliga, Ligue 1), season 2023/2024
- **Features**: 34 attributes including profile info, position, formation, market value, WhoScored rating, and per-game/per-90-min performance stats

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React |
| Backend | FastAPI (Python) |
| ML / Data | XGBoost, Random Forest, Extra Trees, K-Means, scikit-learn, pandas |
| Dataset | Kaggle (CSV) |

---

## 🚀 Getting Started

### Prerequisites

- Node.js (for frontend)
- Python 3.9+ (for backend)
- pip / virtualenv

### Backend Setup

```bash
cd backend
python -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload
```

### Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

The app will be available at `http://localhost:5173` (or your configured port).

---

## 📡 API Endpoints

The FastAPI backend exposes the following endpoints (see `/docs` for full Swagger UI):

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/players` | Get ranked player list with filters |
| `GET` | `/players/{id}` | Get detailed player info |
| `POST` | `/compare` | Compare selected players |
| `GET` | `/metadata` | Get available leagues, positions, clubs |

---

## 📋 Evaluation Summary

| Evaluation Type | Method | Result |
|---|---|---|
| Regression (Model A) | R², MAE, RMSE | Best on FWD (R²=0.843), lowest on GK |
| Ranking Quality | Precision@K, NDCG@K | High-rated candidates ranked in top positions |
| Functional Testing | Manual scenario testing | All features passed (search, filter, detail, compare, API) |

---

## ⚠️ Limitations

- Data is season-summary level, not per-match or event-level (no VAEP-style analysis)
- GK model performance is significantly lower due to fewer GK-specific features
- Final recruitment decisions **must** still involve scouts, coaches, analysts, and club management — ScoutAI is an initial screening tool, not a replacement for human judgment

---

## 👤 Author

**Muzzarino Khaira Akbar**
NIM. 2241720200
Informatics Engineering — Department of Information Technology
Politeknik Negeri Malang, 2026


---

## 📄 License

This project was developed for academic purposes. Please contact the author for any reuse or collaboration inquiries.
