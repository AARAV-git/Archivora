from fastapi import APIRouter, Depends, Request, Response, status
from pydantic import BaseModel

from app.core.rate_limit import limit_auth, limit_default
from app.dependencies import CurrentUser, DbSession
from app.schemas.auth import UserOut
from app.schemas.settings import AccountDelete, PasswordChange, Preferences, ProfileUpdate, UsageStats
from app.services import settings as service

router = APIRouter(prefix="/settings", tags=["settings"], dependencies=[Depends(limit_default)])


class Profile(BaseModel):
    user: UserOut
    preferences: Preferences


@router.get("/profile", response_model=Profile)
def get_profile(user: CurrentUser):
    return Profile(user=UserOut.model_validate(user), preferences=service.get_preferences(user))


@router.patch("/profile", response_model=Profile)
def update_profile(data: ProfileUpdate, request: Request, db: DbSession, user: CurrentUser):
    user = service.update_profile(db, user, data, request)
    return Profile(user=UserOut.model_validate(user), preferences=service.get_preferences(user))


@router.post("/password", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(limit_auth)])
def change_password(data: PasswordChange, request: Request, db: DbSession, user: CurrentUser):
    service.change_password(db, user, data, request)
    return Response(status_code=204)


@router.get("/usage", response_model=UsageStats)
def usage(db: DbSession, user: CurrentUser):
    return service.usage(db, user)


@router.delete("/account", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(limit_auth)])
def delete_account(data: AccountDelete, request: Request, db: DbSession, user: CurrentUser):
    service.delete_account(db, user, data, request)
    return Response(status_code=204)
