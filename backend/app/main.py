
from fastapi import FastAPI, HTTPException, Response
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.exc import SQLAlchemyError

from app.config import settings
from app.database import test_database_connection
from app.routers.collection_points import router as collection_points_router
from app.routers.auth import router as auth_router
from app.routers.waste_deposits import router as waste_deposits_router
from app.routers.collection_requests import router as collection_requests_router
from app.routers.worker_assignments import router as worker_assignments_router
from app.routers import dumping_reports

app = FastAPI(
    title="Civora API",
    description="Digital Waste Management & Accountability Platform",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register routers
app.include_router(auth_router)
app.include_router(collection_points_router)
app.include_router(waste_deposits_router)
app.include_router(collection_requests_router)
app.include_router(worker_assignments_router)
app.include_router(dumping_reports.router)


@app.get("/")
def root():
    return {
        "message": "Welcome to Civora API",
        "status": "running"
    }


@app.get("/health")
def health_check(response: Response):
    if settings.civora_env == "test":
        response.headers["X-Civora-Environment"] = "test"
    response.headers["Cache-Control"] = "no-store"
    return {
        "status": "healthy",
        "application": "Civora"
    }


@app.get("/ready")
def readiness_check():
    try:
        test_database_connection()
    except SQLAlchemyError as error:
        raise HTTPException(status_code=503, detail="Database temporarily unavailable.") from error
    return {"status": "ready"}
