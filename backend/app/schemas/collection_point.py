from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

WasteType = Literal["wet", "dry", "mixed"]
Latitude = Annotated[float, Field(ge=-90, le=90)]
Longitude = Annotated[float, Field(ge=-180, le=180)]
Capacity = Annotated[float, Field(gt=0, allow_inf_nan=False)]
FillLevel = Annotated[float, Field(ge=0, allow_inf_nan=False)]


class PointCoordinates(BaseModel):
    latitude: Latitude | None = None
    longitude: Longitude | None = None

    @model_validator(mode="after")
    def validate_coordinate_pair(self):
        provided = self.model_fields_set & {"latitude", "longitude"}
        if len(provided) == 1 or (self.latitude is None) != (self.longitude is None):
            raise ValueError("Provide both coordinates, or clear both together.")
        return self


class CollectionPointCreate(PointCoordinates):
    name: str = Field(min_length=2, max_length=150)
    address: str = Field(min_length=5, max_length=500)
    waste_type: WasteType
    capacity: Capacity
    current_fill_level: FillLevel = 0

    model_config = ConfigDict(str_strip_whitespace=True)

    @model_validator(mode="after")
    def validate_fill_level(self):
        if self.current_fill_level > self.capacity:
            raise ValueError("Current fill level cannot exceed capacity.")
        return self


class CollectionPointUpdate(PointCoordinates):
    name: str | None = Field(default=None, min_length=2, max_length=150)
    address: str | None = Field(default=None, min_length=5, max_length=500)
    waste_type: WasteType | None = None
    capacity: Capacity | None = None
    current_fill_level: FillLevel | None = None
    is_active: bool | None = None

    model_config = ConfigDict(str_strip_whitespace=True)

    @model_validator(mode="after")
    def validate_fill_level(self):
        if (
            self.capacity is not None
            and self.current_fill_level is not None
            and self.current_fill_level > self.capacity
        ):
            raise ValueError("Current fill level cannot exceed capacity.")
        return self


class CollectionPointResponse(BaseModel):
    id: int
    name: str
    address: str
    waste_type: WasteType
    capacity: float
    current_fill_level: float
    is_active: bool
    latitude: float | None
    longitude: float | None
    created_by: int
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class NearbyPointResponse(CollectionPointResponse):
    distance_km: float


class QrVerification(BaseModel):
    code: str = Field(min_length=1, max_length=80)

    model_config = ConfigDict(str_strip_whitespace=True)
