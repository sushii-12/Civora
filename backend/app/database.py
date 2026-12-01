
from sqlalchemy import create_engine, event, text
from sqlalchemy.exc import InvalidRequestError
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from app.config import check_database_environment, settings


engine = create_engine(
    settings.database_url.get_secret_value(),
    pool_pre_ping=True,
)


def verify_database_identity(dbapi_connection, _connection_record=None) -> None:
    if settings.civora_env == "development":
        return
    try:
        with dbapi_connection.cursor() as cursor:
            cursor.execute("SELECT current_database()")
            database_name = cursor.fetchone()[0]
        check_database_environment(settings.civora_env, database_name)
    except ValueError as error:
        raise InvalidRequestError(str(error)) from error
    finally:
        dbapi_connection.rollback()


event.listen(engine, "connect", verify_database_identity)


SessionLocal = sessionmaker(
    bind=engine,
    autoflush=False,
    autocommit=False,
)


class Base(DeclarativeBase):
    pass


def test_database_connection() -> bool:
    with engine.connect() as connection:
        connection.execute(text("SELECT 1"))
    return True
