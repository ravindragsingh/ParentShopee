from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from database import get_db
from deps import require_auth, require_full_admin
from models import DBAppSetting, DBUser
from responses import ok
from schemas import AppVersionUpdate

router = APIRouter()

# Compared against the native app's own `versionName` (Android) /
# `MARKETING_VERSION` (iOS) -- a plain "X.Y.Z" string, not the numeric
# versionCode/CURRENT_PROJECT_VERSION build number, since that's what both
# platforms already show users and keep in sync (see android/app/build.gradle's
# versionCode/versionName comment). Admin sets these right after a Play
# Store/App Store release is approved; left unset (None) means "no update
# banner for this platform yet".
ANDROID_KEY = "android_latest_version"
IOS_KEY = "ios_latest_version"


def _get(db: Session, key: str) -> str | None:
    row = db.query(DBAppSetting).get(key)
    return row.value if row else None


def _set(db: Session, key: str, value: str | None) -> None:
    row = db.query(DBAppSetting).get(key)
    if row:
        row.value = value
    else:
        db.add(DBAppSetting(key=key, value=value))


@router.get("/api/app-version")
def get_app_version(db: Session = Depends(get_db), user: DBUser = Depends(require_auth)):
    """Every signed-in user (guardian, kid, or admin) can read this -- same
    as every other endpoint in this app, nothing here is sensitive, it's
    just the simplest way to reuse the existing auth dependency instead of
    adding this backend's only unauthenticated route."""
    return ok({"androidLatestVersion": _get(db, ANDROID_KEY), "iosLatestVersion": _get(db, IOS_KEY)})


@router.get("/api/admin/app-version")
def admin_get_app_version(db: Session = Depends(get_db), user: DBUser = Depends(require_full_admin)):
    return ok({"androidLatestVersion": _get(db, ANDROID_KEY), "iosLatestVersion": _get(db, IOS_KEY)})


@router.put("/api/admin/app-version")
def admin_set_app_version(body: AppVersionUpdate, db: Session = Depends(get_db), user: DBUser = Depends(require_full_admin)):
    if body.androidLatestVersion is not None:
        _set(db, ANDROID_KEY, body.androidLatestVersion.strip() or None)
    if body.iosLatestVersion is not None:
        _set(db, IOS_KEY, body.iosLatestVersion.strip() or None)
    db.commit()
    return ok({"androidLatestVersion": _get(db, ANDROID_KEY), "iosLatestVersion": _get(db, IOS_KEY)})
