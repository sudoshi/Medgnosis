"""
Layer 2A: Longitudinal Physiological Velocity, Silent Drift & Z_ref Normalization Engine.
Catches clinically significant trajectories BEFORE values cross static EHR binary cutoffs.
"""

from __future__ import annotations

import math

DEFAULT_TIMEPOINT_YEARS = [-2.5, -2.0, -1.5, -1.0, -0.5, 0.0]


def compute_annual_slope(values: list[float], years: list[float] | None = None) -> float:
    """Ordinary least squares annualized slope (units/year)."""
    n = len(values)
    if n < 2:
        return 0.0
    xs = years if years and len(years) == n else DEFAULT_TIMEPOINT_YEARS[-n:]
    mean_x = sum(xs) / n
    mean_y = sum(values) / n
    num = sum((xs[i] - mean_x) * (values[i] - mean_y) for i in range(n))
    den = sum((xs[i] - mean_x) ** 2 for i in range(n))
    return round(num / den, 2) if den > 0 else 0.0


def compute_z_ref(analyte_key: str, value: float, ref_low: float, ref_high: float) -> float:
    """Physiological Reference-Deviation Score Z_ref mapping [ref_low, ref_high] -> [-1.0, +1.0]."""
    if analyte_key == "uacr":
        if value <= 30.0:
            return round(-0.8 + (value / 30.0) * 1.7, 3)
        return round(min(2.55, 1.0 + math.log10(value / 30.0) * 1.4), 3)
    if analyte_key == "egfr":
        if value >= 60.0:
            return round(-0.95 + min(1.0, (value - 60.0) / 45.0) * 1.8, 3)
        return round(max(-2.55, -1.0 - ((60.0 - value) / 14.0) * 1.0), 3)
    if analyte_key == "hba1c":
        if value <= 5.6:
            return round(-0.8 + ((value - 4.5) / 1.1) * 1.7, 3)
        return round(min(2.55, 1.0 + (value - 5.6) * 0.72), 3)
    if analyte_key == "bnp":
        if value <= 125.0:
            return round(-0.8 + (value / 125.0) * 1.7, 3)
        return round(min(2.5, 1.0 + math.log10(value / 125.0) * 1.6), 3)
    if analyte_key == "tsh":
        if 0.4 <= value <= 4.5:
            return round(-0.9 + ((value - 0.4) / 4.1) * 1.8, 3)
        if value > 4.5:
            return round(min(2.5, 1.0 + (value - 4.5) * 0.22), 3)
        return -1.5

    mid = (ref_low + ref_high) / 2.0
    half_span = max(0.001, (ref_high - ref_low) / 2.0)
    raw = (value - mid) / half_span
    return round(max(-2.55, min(2.55, raw)), 3)


def detect_silent_drifts(series_map: dict[str, list[float]]) -> list[dict[str, str | float]]:
    """Detect clinically critical intra-reference drifts ignored by binary EHR flags."""
    drifts: list[dict[str, str | float]] = []

    if "mcv" in series_map and len(series_map["mcv"]) >= 2:
        mcv_delta = round(series_map["mcv"][-1] - series_map["mcv"][0], 1)
        if mcv_delta <= -5.0:
            drifts.append({
                "analyte": "mcv",
                "code": "SILENT_MICROCYTIC_DRIFT",
                "delta": mcv_delta,
                "detail": f"MCV fell {mcv_delta} fL ({series_map['mcv'][0]} -> {series_map['mcv'][-1]}) inside normal corridor.",
            })

    if "plt" in series_map and len(series_map["plt"]) >= 2 and series_map["plt"][0] > 0:
        pct_drop = round(((series_map["plt"][-1] - series_map["plt"][0]) / series_map["plt"][0]) * 100.0, 1)
        if pct_drop <= -20.0:
            drifts.append({
                "analyte": "plt",
                "code": "SILENT_PLATELET_DECLINE",
                "delta": pct_drop,
                "detail": f"Platelets fell {pct_drop}% ({series_map['plt'][0]} -> {series_map['plt'][-1]}) driving FIB-4 fibrosis risk.",
            })

    if "k" in series_map and len(series_map["k"]) >= 2:
        k_delta = round(series_map["k"][-1] - series_map["k"][0], 2)
        if k_delta >= 0.5 and series_map["k"][-1] >= 4.7:
            drifts.append({
                "analyte": "k",
                "code": "HYPERKALEMIA_UPWARD_DRIFT",
                "delta": k_delta,
                "detail": f"Potassium drifted +{k_delta} mEq/L ({series_map['k'][0]} -> {series_map['k'][-1]}).",
            })

    if "egfr" in series_map and len(series_map["egfr"]) >= 2:
        slope = compute_annual_slope(series_map["egfr"])
        if slope <= -5.0:
            drifts.append({
                "analyte": "egfr",
                "code": "RAPID_CKD_PROGRESSION",
                "delta": slope,
                "detail": f"Annualized eGFR slope {slope} mL/min/yr exceeds KDIGO rapid-progression threshold (<= -5/yr).",
            })

    return drifts
