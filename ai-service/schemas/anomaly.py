from pydantic import BaseModel

class SubmissionPayload(BaseModel):
    id: str | int | None = None
    wet_waste_mix: float
    dry_waste_landscape: float
    food_waste_compost_open_air: float
    food_waste_anaerobic_digestion: float
    green_waste_compost_open_air: float
    textile_waste_recycled_reused: float
    waste_separated_collected: float
    used_cooking_oil: float
    aerobic_composting: float
    anaerobic_composting: float
    waste_composted: float
    waste_to_landfill: float
    collection_point_id: int | None = None
    date: str

