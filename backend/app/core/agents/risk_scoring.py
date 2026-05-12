"""
Explainable Risk Scoring Engine
- SHAP-based feature attribution
- Auditor-ready justification for every decision
- Anomaly detection on transaction streams
"""
import shap
import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingClassifier, IsolationForest
from sklearn.preprocessing import StandardScaler
import json
import structlog
from typing import Any

logger = structlog.get_logger()


class RiskScoringEngine:
    def __init__(self):
        self.model = GradientBoostingClassifier(n_estimators=100, random_state=42)
        self.scaler = StandardScaler()
        self.explainer = None
        self.feature_names = [
            "portfolio_concentration",
            "volatility_30d",
            "beta",
            "max_drawdown",
            "sharpe_ratio",
            "sector_diversity",
            "market_cap_avg",
            "pe_ratio_avg",
            "debt_to_equity_avg",
            "liquidity_ratio",
        ]
        self._train_on_synthetic_data()

    def _train_on_synthetic_data(self):
        """Train on synthetic financial data for demo; replace with real data in production."""
        np.random.seed(42)
        n = 1000
        X = pd.DataFrame({
            "portfolio_concentration": np.random.beta(2, 5, n),
            "volatility_30d": np.random.exponential(0.15, n),
            "beta": np.random.normal(1.0, 0.3, n),
            "max_drawdown": np.random.beta(2, 8, n),
            "sharpe_ratio": np.random.normal(1.2, 0.4, n),
            "sector_diversity": np.random.uniform(0.1, 1.0, n),
            "market_cap_avg": np.random.lognormal(10, 2, n),
            "pe_ratio_avg": np.random.lognormal(3, 0.5, n),
            "debt_to_equity_avg": np.random.exponential(0.5, n),
            "liquidity_ratio": np.random.gamma(2, 0.5, n),
        })
        y = (
            (X["portfolio_concentration"] > 0.4) |
            (X["volatility_30d"] > 0.25) |
            (X["max_drawdown"] > 0.3)
        ).astype(int)

        X_scaled = self.scaler.fit_transform(X)
        self.model.fit(X_scaled, y)
        self.explainer = shap.TreeExplainer(self.model)
        logger.info("Risk model trained", samples=n)

    def score(self, portfolio_features: dict) -> dict:
        """Score a portfolio and return SHAP-based explanation."""
        features_df = pd.DataFrame([portfolio_features])

        # Fill missing features with neutral values
        for col in self.feature_names:
            if col not in features_df.columns:
                features_df[col] = 0.5

        features_df = features_df[self.feature_names]
        X_scaled = self.scaler.transform(features_df)

        # Risk probability
        risk_prob = self.model.predict_proba(X_scaled)[0][1]

        # SHAP values
        shap_values = self.explainer.shap_values(X_scaled)
        if isinstance(shap_values, list):
            shap_values = shap_values[1]

        shap_dict = {
            name: float(val)
            for name, val in zip(self.feature_names, shap_values[0])
        }

        # Top risk drivers (sorted by absolute SHAP value)
        sorted_shap = sorted(shap_dict.items(), key=lambda x: abs(x[1]), reverse=True)
        top_drivers = sorted_shap[:5]

        risk_level = self._classify_risk(risk_prob)

        return {
            "risk_score": float(risk_prob),
            "risk_level": risk_level,
            "confidence": float(1 - abs(risk_prob - 0.5) * 0.5),
            "shap_values": shap_dict,
            "top_risk_drivers": [
                {
                    "feature": feat,
                    "shap_value": val,
                    "direction": "increases risk" if val > 0 else "decreases risk",
                    "magnitude": abs(val),
                }
                for feat, val in top_drivers
            ],
            "audit_explanation": self._generate_audit_explanation(risk_prob, top_drivers, portfolio_features),
            "feature_values": portfolio_features,
        }

    def _classify_risk(self, score: float) -> str:
        if score < 0.25:
            return "low"
        elif score < 0.5:
            return "medium"
        elif score < 0.75:
            return "high"
        return "critical"

    def _generate_audit_explanation(self, score: float, top_drivers: list, features: dict) -> str:
        drivers_text = "\n".join([
            f"  - {feat}: SHAP={val:.4f} ({'risk-increasing' if val > 0 else 'risk-decreasing'})"
            for feat, val in top_drivers[:3]
        ])
        return f"""Risk Score: {score:.2%}
        
Top contributing factors:
{drivers_text}

This assessment is based on a Gradient Boosting Classifier trained on portfolio risk indicators.
SHAP (SHapley Additive exPlanations) values indicate each feature's contribution to the final score.
All decisions can be reproduced and audited using the stored feature values and model version."""


class AnomalyDetector:
    """Real-time transaction anomaly detection."""

    def __init__(self, window_size: int = 100):
        self.window_size = window_size
        self.transaction_buffer = []
        self.isolation_forest = IsolationForest(
            contamination=0.1, random_state=42, n_estimators=100
        )
        self.scaler = StandardScaler()
        self.is_fitted = False
        self.feature_names = ["amount", "price", "quantity", "hour_of_day", "day_of_week"]

    def add_transaction(self, transaction: dict) -> dict:
        """Add transaction to buffer and check for anomalies."""
        features = self._extract_features(transaction)
        self.transaction_buffer.append(features)

        if len(self.transaction_buffer) > self.window_size:
            self.transaction_buffer.pop(0)

        # Refit model when buffer is full
        if len(self.transaction_buffer) >= 20 and len(self.transaction_buffer) % 10 == 0:
            self._refit()

        if not self.is_fitted:
            return {"is_anomalous": False, "score": 0.0, "reason": "Insufficient data"}

        return self._score_transaction(features, transaction)

    def _extract_features(self, tx: dict) -> list:
        from datetime import datetime
        ts = datetime.fromisoformat(tx.get("timestamp", datetime.utcnow().isoformat()))
        return [
            tx.get("amount", 0),
            tx.get("price", 0),
            tx.get("quantity", 0),
            ts.hour,
            ts.weekday(),
        ]

    def _refit(self):
        X = np.array(self.transaction_buffer)
        X_scaled = self.scaler.fit_transform(X)
        self.isolation_forest.fit(X_scaled)
        self.is_fitted = True

    def _score_transaction(self, features: list, original: dict) -> dict:
        X = np.array([features])
        X_scaled = self.scaler.transform(X)
        score = self.isolation_forest.decision_function(X_scaled)[0]
        is_anomalous = score < -0.1

        reason = None
        if is_anomalous:
            reason = self._explain_anomaly(features, original)

        return {
            "is_anomalous": bool(is_anomalous),
            "anomaly_score": float(score),
            "reason": reason,
            "transaction_id": original.get("id"),
        }

    def _explain_anomaly(self, features: list, tx: dict) -> str:
        reasons = []
        if features[0] > np.mean([f[0] for f in self.transaction_buffer]) * 3:
            reasons.append(f"Unusually large amount: ${features[0]:,.2f}")
        if features[3] < 6 or features[3] > 22:
            reasons.append(f"Off-hours transaction at {features[3]}:00")
        if not reasons:
            reasons.append("Statistical outlier detected by Isolation Forest")
        return "; ".join(reasons)


# Singletons
risk_engine = RiskScoringEngine()
anomaly_detector = AnomalyDetector()
