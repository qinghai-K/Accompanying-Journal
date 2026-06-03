"""日志配置模块

该模块使用 loguru 库配置应用的日志系统，支持控制台输出和文件记录。
"""
import sys
from loguru import logger
from app.config import settings


def setup_logger():
    """配置日志记录器
    
    移除默认的日志处理器，添加两个新的处理器：
    1. 控制台输出：根据配置的日志级别显示彩色日志
    2. 文件输出：将所有 DEBUG 及以上级别的日志写入文件，支持日志轮转
    """
    # 移除默认的日志处理器
    logger.remove()
    
    # 添加控制台日志处理器
    logger.add(
        sys.stdout,  # 输出到标准输出
        level=settings.LOG_LEVEL,  # 日志级别
        colorize=True,  # 启用彩色输出
        format="<green>{time:HH:mm:ss}</green> | <level>{level:<7}</level> | {message}"  # 日志格式
    )
    
    # 添加文件日志处理器
    logger.add(
        "data/logs/app.log",  # 日志文件路径
        level="DEBUG",  # 日志级别（文件记录所有 DEBUG 及以上日志）
        rotation="10 MB",  # 日志文件大小达到 10MB 时轮转
        retention="7 days",  # 保留 7 天的日志
        encoding="utf-8",  # 文件编码
    )
