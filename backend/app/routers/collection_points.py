
from fastapi import APIRouter, Depends, HTTPException, Path, Response, status
from sqlalchemy import func, select
from typing import Annotated
from sqlalchemy.orm import Session

from app.dependencies import get_db, require_role
from app.models.collection_point import CollectionPoint
from app.models.user import User
from app.qr import point_code_id, point_qr_svg
from app.schemas.collection_point import (
    CollectionPointCreate,
    CollectionPointUpdate,
    CollectionPointResponse,
    Latitude,
    Longitude,
    NearbyPointResponse,
    QrVerification,
)


router = APIRouter(
    prefix="/collection-points",
    tags=["Collection Points"]
)


PointId = Annotated[int, Path(gt=0, le=2_147_483_647)]


# CREATE COLLECTION POINT (ADMIN ONLY)
@router.post(
    "/",
    response_model=CollectionPointResponse,
    status_code=status.HTTP_201_CREATED
)
def create_collection_point(
    point_data: CollectionPointCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("admin"))
):
    new_point = CollectionPoint(
        name=point_data.name,
        address=point_data.address,
        waste_type=point_data.waste_type,
        capacity=point_data.capacity,
        current_fill_level=point_data.current_fill_level,
        latitude=point_data.latitude,
        longitude=point_data.longitude,
        created_by=current_user.id
    )

    db.add(new_point)
    db.commit()
    db.refresh(new_point)

    return new_point


# GET ALL COLLECTION POINTS
@router.get(
    "/",
    response_model=list[CollectionPointResponse],
    status_code=status.HTTP_200_OK
)
def get_collection_points(
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_role("admin", "citizen", "worker")
    )
):
    query = db.query(CollectionPoint)

    # Citizens and workers can only see active points.
    if current_user.role != "admin":
        query = query.filter(CollectionPoint.is_active.is_(True))

    return query.order_by(CollectionPoint.id.asc()).all()


@router.get("/nearby", response_model=list[NearbyPointResponse])
def get_nearby_points(
    latitude: Latitude,
    longitude: Longitude,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("admin", "citizen", "worker")),
):
    """Return active points with recorded coordinates, nearest first."""
    point_lat = func.radians(CollectionPoint.latitude)
    start_lat = func.radians(latitude)
    delta_lat = point_lat - start_lat
    delta_lon = func.radians(CollectionPoint.longitude - longitude)
    haversine = (
        func.power(func.sin(delta_lat / 2), 2)
        + func.cos(start_lat) * func.cos(point_lat) * func.power(func.sin(delta_lon / 2), 2)
    )
    distance = (
        2 * 6371.0088 * func.asin(func.sqrt(func.least(1.0, func.greatest(0.0, haversine))))
    ).label("distance_km")
    query = (
        select(CollectionPoint, distance)
        .where(CollectionPoint.is_active.is_(True), CollectionPoint.latitude.is_not(None))
        .order_by(distance, CollectionPoint.id)
    )
    return [
        NearbyPointResponse(
            **CollectionPointResponse.model_validate(point).model_dump(), distance_km=km
        )
        for point, km in db.execute(query)
    ]


@router.post("/verify-qr", response_model=CollectionPointResponse)
def verify_point_qr(
    payload: QrVerification,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("citizen")),
):
    """Verify a printed point identifier without creating a waste deposit."""
    point_id = point_code_id(payload.code)
    if point_id is None:
        raise HTTPException(status_code=400, detail="Enter a valid Civora collection point code.")
    point = db.get(CollectionPoint, point_id)
    if point is None:
        raise HTTPException(status_code=404, detail="No collection point matches this code.")
    if not point.is_active:
        raise HTTPException(status_code=409, detail="This collection point is inactive.")
    return point


@router.get(
    "/{point_id}/qr",
    response_class=Response,
    responses={200: {"content": {"image/svg+xml": {}}, "description": "Printable point QR code"}},
)
def get_point_qr(
    point_id: PointId,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("admin")),
):
    if db.get(CollectionPoint, point_id) is None:
        raise HTTPException(status_code=404, detail="Collection point not found.")
    return Response(content=point_qr_svg(point_id), media_type="image/svg+xml")


# GET COLLECTION POINT BY ID
@router.get(
    "/{point_id}",
    response_model=CollectionPointResponse,
    status_code=status.HTTP_200_OK
)
def get_collection_point(
    point_id: PointId,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_role("admin", "citizen", "worker")
    )
):
    query = db.query(CollectionPoint).filter(
        CollectionPoint.id == point_id
    )

    # Non-admin users can only access active collection points.
    if current_user.role != "admin":
        query = query.filter(CollectionPoint.is_active.is_(True))

    collection_point = query.first()

    if collection_point is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Collection point not found."
        )

    return collection_point


# UPDATE COLLECTION POINT (ADMIN ONLY)
@router.patch(
    "/{point_id}",
    response_model=CollectionPointResponse,
    status_code=status.HTTP_200_OK
)
def update_collection_point(
    point_id: PointId,
    point_data: CollectionPointUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("admin"))
):
    collection_point = db.query(CollectionPoint).filter(
        CollectionPoint.id == point_id
    ).with_for_update().first()

    if collection_point is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Collection point not found."
        )

    # Extract only fields explicitly provided by the client.
    update_data = point_data.model_dump(
        exclude_unset=True,
        exclude_none=True
    )

    if "latitude" in point_data.model_fields_set:
        update_data.update(latitude=point_data.latitude, longitude=point_data.longitude)

    # Validate the effective capacity and fill level.
    new_capacity = update_data.get(
        "capacity",
        collection_point.capacity
    )

    new_fill_level = update_data.get(
        "current_fill_level",
        collection_point.current_fill_level
    )

    if new_fill_level > new_capacity:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current fill level cannot exceed capacity."
        )

    # Apply the provided updates.
    for field, value in update_data.items():
        setattr(collection_point, field, value)

    db.commit()
    db.refresh(collection_point)

    return collection_point
