import hmac
import os

from fastapi import Header, HTTPException, status


async def require_service_token(
    x_service_token: str | None = Header(default=None),
) -> None:
    expected_token = os.getenv("ANALYTICS_SERVICE_TOKEN")

    if not expected_token:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Analytics service token is not configured",
        )

    if not x_service_token or not hmac.compare_digest(
        x_service_token, expected_token
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing service token",
        )
