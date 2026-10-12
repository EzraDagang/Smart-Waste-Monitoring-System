from fastapi import FastAPI
from routers import anomaly_ai_router
from services import anomaly_ai_service

app = FastAPI(title="UMZWC AI Service")

# Equivalent to: app.use('/api', anomalyRouter);
app.include_router(anomaly_ai_router.router, prefix="/api/anomaly-detection", tags=["Anomaly Detection"])
@app.get("/")
@app.head("/")
def read_root():
    return {"message": "AI Service Running"}

@app.on_event(  "startup")
def startup_event():
    # Load the model into memory when the server starts
    anomaly_ai_service.load_model()