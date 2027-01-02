import pandas as pd
from sklearn.ensemble import IsolationForest
import joblib
import threading
import os

MODEL_FILE = "waste_anomaly_model.pkl"

model = None
monthly_stats = {}
model_lock = threading.Lock()

# Define the expected baseline columns to guarantee structure
EXPECTED_COLUMNS = [
    "wet_waste_mix", "dry_waste_landscape", "food_waste_compost_open_air",
    "food_waste_anaerobic_digestion", "green_waste_compost_open_air",
    "textile_waste_recycled_reused", "waste_separated_collected",
    "used_cooking_oil", "aerobic_composting", "anaerobic_composting",
    "waste_composted", "waste_to_landfill", "collection_point_id", "date"
]

# Minimum data required to form a statistically significant baseline
MIN_TRAINING_RECORDS = 100


def load_model():
    global model, monthly_stats
    if os.path.exists(MODEL_FILE):
        try:
            saved_data = joblib.load(MODEL_FILE)
            model = saved_data["model"]
            monthly_stats = saved_data["monthly_stats"]
            print("Successfully loaded existing model from disk.")
        except Exception as e:
            print(f"Error loading model: {e}")


def extract_features(df: pd.DataFrame) -> pd.DataFrame:
    df_copy = df.copy()

    if 'main_disposal_method' in df_copy.columns:
        df_copy = df_copy.drop(columns=['main_disposal_method'])

    # IDs are labels, not quantities: encode them as categories. 0 means no collection point.
    if 'collection_point_id' in df_copy.columns:
        point_ids = pd.to_numeric(df_copy['collection_point_id'], errors='coerce')
        df_copy['collection_point_id'] = point_ids.fillna(0).astype(int).astype(str)

    if 'date' in df_copy.columns:
        dates = pd.to_datetime(df_copy['date'], errors='coerce')
        df_copy['month'] = dates.dt.month.fillna(0)
        df_copy['day_of_week'] = dates.dt.dayofweek.fillna(0)
        df_copy = df_copy.drop(columns=['date'])

    df_encoded = pd.get_dummies(df_copy, drop_first=False)

    for col in df_encoded.columns:
        df_encoded[col] = pd.to_numeric(df_encoded[col], errors='coerce')

    return df_encoded.fillna(0.0)


def validate_train_input(records: list[dict]) -> tuple[bool, str]:
    """
    Validates the input dataset before allowing it into the training queue.
    Returns a tuple of (is_valid, error_message).
    """
    if not records:
        return False, "No data provided for training."

    if len(records) < MIN_TRAINING_RECORDS:
        return False, f"Insufficient data. At least {MIN_TRAINING_RECORDS} records are required to establish a reliable anomaly detection baseline, but only received {len(records)}."

    # Check that all expected columns exist in every record
    for index, record in enumerate(records):
        for col in EXPECTED_COLUMNS:
            if col not in record:
                return False, f"Missing required column '{col}' in training data record at index {index}."

    return True, ""


def train_model(records: list[dict]):
    global model, monthly_stats

    # Validation is now handled synchronously by validateTrainInput before reaching here
    raw_df = pd.DataFrame(records)

    # Handle missing non-critical expected columns
    for col in EXPECTED_COLUMNS:
        if col not in raw_df.columns:
            raw_df[col] = 0.0

    raw_df = raw_df.fillna(0)
    new_monthly_stats = {}

    raw_df['month'] = pd.to_datetime(raw_df['date'], errors='coerce').dt.month.fillna(0)

    non_numeric_cols = ['date', 'month', 'main_disposal_method', 'collection_point_id']
    numeric_cols = [c for c in raw_df.columns if c not in non_numeric_cols]

    for month_num in range(1, 13):
        month_data = raw_df[raw_df['month'] == month_num]
        new_monthly_stats[month_num] = {}

        for col in numeric_cols:
            if not month_data.empty and col in month_data:
                series = pd.to_numeric(month_data[col], errors='coerce').dropna()

                if not series.empty:
                    q25 = float(series.quantile(0.25))
                    q75 = float(series.quantile(0.75))
                    iqr = q75 - q25

                    variance_allowance = max(3.0 * iqr, 5.0)
                    new_monthly_stats[month_num][col] = {
                        "q75": q75,
                        "iqr": iqr,
                        "upper_bound": q75 + variance_allowance
                    }

    feature_df = extract_features(raw_df)

    new_model = IsolationForest(contamination='auto', random_state=42)
    new_model.fit(feature_df)

    joblib.dump({"model": new_model, "monthly_stats": new_monthly_stats}, MODEL_FILE)

    with model_lock:
        model = new_model
        monthly_stats = new_monthly_stats


class AnalyzeError(Exception):
    def __init__(self, code: str, message: str):
        self.code = code
        self.message = message
        super().__init__(message)


def analyze_data(payload: dict | list[dict]) -> dict | list[dict]:
    if model is None:
        raise AnalyzeError("MODEL_NOT_TRAINED", "AI model is not trained yet.")

    if not payload:
        raise AnalyzeError("VALIDATION_ERROR", "No data provided.")

    if isinstance(payload, dict):
        payload = [payload]
    for index, row in enumerate(payload):
        for col in EXPECTED_COLUMNS:
            if col not in row:
                raise AnalyzeError("VALIDATION_ERROR", f"Missing required column '{col}' in record at index {index}.")

    input_data = {col: [row.get(col, 0.0) for row in payload] for col in EXPECTED_COLUMNS}
    df_input = pd.DataFrame(input_data).fillna(0)

    try:
        month_nums = pd.to_datetime(df_input['date'], errors='coerce').dt.month.fillna(0).astype(int)
    except Exception:
        month_nums = pd.Series([0] * len(payload))

    df_features = extract_features(df_input)
    df_features = df_features.reindex(columns=model.feature_names_in_, fill_value=0.0)

    with model_lock:
        predictions = model.predict(df_features)

    results = []
    for i, row in enumerate(payload):
        month_num = int(month_nums.iloc[i])
        is_anomaly = True if predictions[i] == -1 else False
        anomalies = []

        for col, val in row.items():
            if month_num in monthly_stats and col in monthly_stats[month_num]:
                try:
                    num_val = float(val)
                    upper = monthly_stats[month_num][col]["upper_bound"]
                    if num_val > upper:
                        is_anomaly = True
                        anomalies.append({
                            "column": col,
                            "reason": f"value ({num_val} kg) is unusually high for Month {month_num} (typical upper limit is {upper:.1f} kg)."
                        })
                except (ValueError, TypeError):
                    continue

        if is_anomaly and not anomalies:
            anomalies.append({
                "column": None,
                "reason": "The overall combination of waste values and collection point is unusual for this time of year."
            })

        results.append({
            "id": row.get("id", i),
            "is_anomaly": is_anomaly,
            "anomalies": anomalies
        })

    return results