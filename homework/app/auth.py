from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from datetime import datetime, timedelta
from jose import jwt
from app.config import settings

router = APIRouter()

SECRET_KEY = getattr(settings, "SECRET_KEY", "your-default-secret-key")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 1440


class LoginRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    userId: str
    passphrase: str | None = Field(default=None, validation_alias="pass")
    roomId: str | None = None


def create_access_token(data: dict):
    to_encode = data.copy()
    expire = datetime.utcnow() + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)


@router.post("/api/login")
async def login(data: LoginRequest):
    expected_pass = getattr(settings, "TEAM_PASSPHRASE", "")

    if expected_pass and data.passphrase != expected_pass:
        raise HTTPException(status_code=401, detail="Invalid team passphrase")

    token = create_access_token({"sub": data.userId, "room": data.roomId})

    return {
        "token": token,
        "user_id": data.userId,
        "status": "success",
    }
