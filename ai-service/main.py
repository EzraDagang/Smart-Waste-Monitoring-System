import logging
from fastapi import FastAPI
from routers import anomaly_ai_router
from services import anomaly_ai_service

app = FastAPI(title="UMZWC AI Service")

# Filter out health-check endpoints from uvicorn access logs
class HealthCheckFilter(logging.Filter):
    def filter(self, record):
        msg = record.getMessage()
        return "/health" not in msg and "/v1/models" not in msg

logging.getLogger("uvicorn.access").addFilter(HealthCheckFilter())

# Equivalent to: app.use('/api', anomalyRouter);
app.include_router(anomaly_ai_router.router, prefix="/api/anomaly-detection", tags=["Anomaly Detection"])
@app.get("/")
@app.head("/")
def read_root():
    return {"message": "AI Service Running"}
@app.get("/health")
def health_check():
    return {"status": "ok"}

@app.get("/v1/models")
def list_models():
    return {"data": []}

@app.on_event(  "startup")
def startup_event():
    # Load the model into memory when the server starts
    anomaly_ai_service.load_model()