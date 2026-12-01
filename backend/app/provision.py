"""Create a staff account from a trusted operator shell."""

import argparse
from getpass import GetPassWarning, getpass
from warnings import catch_warnings, simplefilter

from pydantic import ValidationError
from sqlalchemy.exc import IntegrityError

from app.config import settings
from app.database import SessionLocal
from app.models.user import User
from app.schemas.auth import UserRegister
from app.security import hash_password


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("role", choices=("worker", "admin"))
    parser.add_argument("email")
    parser.add_argument("full_name")
    args = parser.parse_args()
    try:
        with catch_warnings():
            simplefilter("error", GetPassWarning)
            password = getpass("Password: ")
            confirmation = getpass("Confirm password: ")
    except (EOFError, GetPassWarning):
        parser.exit(1, "Use an interactive terminal that can hide password input.\n")

    if password != confirmation:
        parser.exit(1, "Passwords do not match.\n")

    if settings.civora_env == "production":
        domain = args.email.strip().lower().rpartition("@")[2]
        reserved = ("example.com", "example.org", "example.net", "example", "test", "invalid", "localhost")
        if any(domain == name or domain.endswith("." + name) for name in reserved):
            parser.exit(1, "Use an approved staff email address in production.\n")
        if len(password.strip()) < 16:
            parser.exit(1, "Use a production staff password of at least 16 characters.\n")

    try:
        account = UserRegister(full_name=args.full_name, email=args.email, password=password)
    except ValidationError as error:
        fields = ", ".join(str(item["loc"][0]) for item in error.errors())
        parser.exit(1, f"Review the account fields: {fields}.\n")

    with SessionLocal() as db:
        user = User(
            full_name=account.full_name,
            email=account.email,
            password_hash=hash_password(account.password),
            role=args.role,
            is_active=True,
        )
        db.add(user)
        try:
            db.commit()
        except IntegrityError as error:
            if getattr(error.orig, "sqlstate", None) != "23505":
                raise
            parser.exit(1, "An account with that email already exists.\n")
        print(f"Created {args.role} account #{user.id} for {user.email}.")


if __name__ == "__main__":
    main()
