
from datetime import datetime, timezone
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.dependencies import get_db, require_role
from app.models.user import User
from app.models.collection_point import CollectionPoint
from app.models.collection_request import CollectionRequest
from app.models.worker_assignment import WorkerAssignment

from app.schemas.collection_point import CollectionPointResponse
from app.schemas.collection_request import CollectionRequestResponse
from app.schemas.worker_assignment import (
    WorkerAssignmentCreate,
    WorkerAssignmentResponse,
    WorkerTaskResponse,
)

router = APIRouter(
    prefix="/worker-assignments",
    tags=["Worker Assignments"]
)


# 1. Admin assigns a worker to a collection request
@router.post(
    "/",
    response_model=WorkerAssignmentResponse,
    status_code=status.HTTP_201_CREATED
)
def assign_worker(
    assignment_data: WorkerAssignmentCreate,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_role("admin"))
):
    # Lock the collection request to prevent concurrent assignments.
    collection_request = (
        db.query(CollectionRequest)
        .filter(
            CollectionRequest.id == assignment_data.collection_request_id
        )
        .with_for_update()
        .first()
    )

    if collection_request is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Collection request not found."
        )

    if collection_request.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only pending collection requests can be assigned."
        )

    # Verify that the selected user exists and has the worker role.
    worker = (
        db.query(User)
        .filter(User.id == assignment_data.worker_id)
        .first()
    )

    if worker is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Worker not found."
        )

    if worker.role != "worker":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Selected user is not a worker."
        )

    if not worker.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot assign an inactive worker."
        )

    # Prevent duplicate assignments.
    existing_assignment = (
        db.query(WorkerAssignment)
        .filter(
            WorkerAssignment.collection_request_id
            == assignment_data.collection_request_id
        )
        .first()
    )

    if existing_assignment:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This collection request already has an assignment."
        )

    # Create assignment and update request in one transaction.
    new_assignment = WorkerAssignment(
        collection_request_id=assignment_data.collection_request_id,
        worker_id=worker.id,
        assigned_by=current_admin.id
    )

    collection_request.status = "assigned"

    try:
        db.add(new_assignment)
        db.commit()
        db.refresh(new_assignment)

        return new_assignment

    except Exception:
        db.rollback()
        raise


def task_response(
    assignment: WorkerAssignment, request: CollectionRequest, point: CollectionPoint
) -> WorkerTaskResponse:
    return WorkerTaskResponse(
        **WorkerAssignmentResponse.model_validate(assignment).model_dump(),
        collection_request=CollectionRequestResponse.model_validate(request),
        collection_point=CollectionPointResponse.model_validate(point),
    )


@router.get("/my", response_model=list[WorkerTaskResponse])
def get_my_assignments(
    db: Session = Depends(get_db),
    current_worker: User = Depends(require_role("worker")),
):
    """Return assigned requests and point details for the signed-in worker."""
    query = (
        select(WorkerAssignment, CollectionRequest, CollectionPoint)
        .join(CollectionRequest, WorkerAssignment.collection_request_id == CollectionRequest.id)
        .join(CollectionPoint, CollectionRequest.collection_point_id == CollectionPoint.id)
        .where(WorkerAssignment.worker_id == current_worker.id)
        .order_by(WorkerAssignment.assigned_at.desc(), WorkerAssignment.id.desc())
    )
    return [task_response(assignment, request, point) for assignment, request, point in db.execute(query)]


# 3. Admin retrieves all worker assignments
@router.get(
    "/",
    response_model=list[WorkerAssignmentResponse]
)
def get_all_assignments(
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_role("admin"))
):
    assignments = (
        db.query(WorkerAssignment)
        .order_by(WorkerAssignment.assigned_at.desc())
        .all()
    )

    return assignments

AssignmentId = Annotated[int, Path(gt=0, le=2_147_483_647)]


def transition_task(
    db: Session, assignment_id: int, worker_id: int, action: Literal["start", "complete"]
) -> WorkerTaskResponse:
    owned_request = (
        select(WorkerAssignment, CollectionRequest)
        .join(CollectionRequest, WorkerAssignment.collection_request_id == CollectionRequest.id)
        .where(WorkerAssignment.id == assignment_id, WorkerAssignment.worker_id == worker_id)
        .with_for_update(of=CollectionRequest)
    )
    row = db.execute(owned_request).one_or_none()
    if row is None:
        raise HTTPException(status_code=404, detail="Assignment not found.")

    assignment, collection_request = row
    completing = action == "complete"
    if completing and collection_request.status != "in_progress":
        raise HTTPException(status_code=400, detail="Only in-progress tasks can be completed.")
    if not completing and collection_request.status != "assigned":
        raise HTTPException(status_code=400, detail="Only assigned tasks can be started.")

    point = db.get(CollectionPoint, collection_request.collection_point_id, with_for_update=completing)
    if point is None:
        raise HTTPException(status_code=404, detail="Collection point not found.")

    collection_request.status = "completed" if completing else "in_progress"
    if completing:
        collection_request.completed_at = datetime.now(timezone.utc)
        point.current_fill_level = 0

    db.flush()
    response = task_response(assignment, collection_request, point)
    db.commit()
    return response


@router.patch("/{assignment_id}/start", response_model=WorkerTaskResponse)
def start_collection_task(
    assignment_id: AssignmentId,
    db: Session = Depends(get_db),
    current_worker: User = Depends(require_role("worker")),
):
    """Move an owned task from assigned to in progress."""
    return transition_task(db, assignment_id, current_worker.id, "start")


@router.patch("/{assignment_id}/complete", response_model=WorkerTaskResponse)
def complete_collection_task(
    assignment_id: AssignmentId,
    db: Session = Depends(get_db),
    current_worker: User = Depends(require_role("worker")),
):
    """Finish an owned in-progress task and reset its point's estimated fill."""
    return transition_task(db, assignment_id, current_worker.id, "complete")
