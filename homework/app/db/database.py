"""数据库连接与初始化模块

该模块负责数据库连接的创建和数据库表的初始化。
使用同步 SQLAlchemy，通过 asyncio.to_thread 在异步环境中调用。
"""
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, DeclarativeBase
from app.config import settings

# 创建数据库引擎
engine = create_engine(
    settings.DB_URL,  # 数据库连接 URL
    connect_args={"check_same_thread": False}  # SQLite 特定参数，允许在不同线程中使用
)

# 创建会话工厂
SessionLocal = sessionmaker(
    bind=engine,  # 绑定数据库引擎
    autocommit=False,  # 不自动提交
    autoflush=False  # 不自动刷新
)


class Base(DeclarativeBase):
    """数据库表基类
    
    所有数据库表模型都继承自此类，提供统一的表结构管理。
    """
    pass


def init_db():
    """初始化数据库
    
    导入所有表模型并创建数据库表结构。
    注意：导入语句使用 noqa: F401 注释，确保表类被注册但不会产生未使用导入的警告。
    """
    from app.db import tables  # noqa: F401 — 确保 table 类被注册
    Base.metadata.create_all(bind=engine)  # 创建所有表结构
