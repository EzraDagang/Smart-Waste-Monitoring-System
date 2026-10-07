from fastapi import APIRouter, BackgroundTasks
from schemas.anomaly import SubmissionPayload
from schemas.error import ErrorResponse
from services import anomaly_ai_service
from fastapi.responses import JSONResponse

router = APIRouter()


@router.post("/train")
def train_endpoint(records: list[dict], background_tasks: BackgroundTasks):
    # 1. Run the synchronous validation method from the service
    is_valid, error_message = anomaly_ai_service.validate_train_input(records)
    if not is_valid:
        error_payload = ErrorResponse(
            code="VALIDATION_ERROR",
            message=error_message
        )
        return JSONResponse(
            status_code=400,
            content=error_payload.model_dump()
        )

    # 3. If valid, safely queue the background training task
    background_tasks.add_task(anomaly_ai_service.train_model, records)

    return {"status": "queued", "message": "Training initiated in background."}

@router.post("/analyze")
def analyze_submission(payload: SubmissionPayload | list[SubmissionPayload]):
    try:
        if isinstance(payload, list):
            result = anomaly_ai_service.analyze_data([p.model_dump() for p in payload])
        else:
            result = anomaly_ai_service.analyze_data(payload.model_dump())
        return result
    except anomaly_ai_service.AnalyzeError as e:
        error_payload = ErrorResponse(code=e.code, message=e.message)
        return JSONResponse(
            status_code=400,
            content=error_payload.model_dump()
        )