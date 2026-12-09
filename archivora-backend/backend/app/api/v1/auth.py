from fastapi import APIRouter, Depends, Request, Response, status

from app.core.rate_limit import limit_auth
from app.dependencies import CurrentUser, DbSession
from app.schemas.auth import LoginRequest, LogoutRequest, RefreshRequest, RegisterRequest, TokenResponse, UserOut
from app.services import auth as service

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED, dependencies=[Depends(limit_auth)])
def register(data: RegisterRequest, request: Request, db: DbSession):
    return service.register(db, data, request)


@router.post("/login", response_model=TokenResponse, dependencies=[Depends(limit_auth)])
def login(data: LoginRequest, request: Request, db: DbSession):
    return service.login(db, data, request)


@router.post("/refresh", response_model=TokenResponse, dependencies=[Depends(limit_auth)])
def refresh(data: RefreshRequest, request: Request, db: DbSession):
    return service.refresh(db, data.refresh_token, request)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(limit_auth)])
def logout(data: LogoutRequest, request: Request, db: DbSession):
    service.logout(db, data.refresh_token, request)
    return Response(status_code=204)


@router.post("/logout-all", status_code=status.HTTP_204_NO_CONTENT)
def logout_all(request: Request, db: DbSession, user: CurrentUser):
    service.logout_all(db, user, request)
    return Response(status_code=204)


@router.get("/me", response_model=UserOut)
def me(user: CurrentUser):
    return user
