"""记忆服务模块

该模块提供了应用的记忆管理功能，包括：
- 短期记忆：保存和读取对话历史
- 长期记忆：保存和读取用户相关的事实信息
- 记忆抽取：从用户输入中提取长期记忆（规则实现，可替换为 LLM）
"""
import asyncio
import re
from loguru import logger
from app.db.database import SessionLocal
from app.db import crud

# ── 长期记忆抽取规则 ──────────────────────────────────────
# 格式：(正则表达式, 记忆键模板, 记忆类型, 置信度)
_EXTRACT_RULES: list[tuple] = [
    (r"我叫(.{2,6})", "用户姓名", "fact", 0.95),      # 提取用户姓名
    (r"我是(.{2,10})", "用户身份", "fact", 0.85),      # 提取用户身份
    (r"我喜欢(.{2,20})", "用户喜好", "preference", 0.85),  # 提取用户喜好
    (r"我不喜欢(.{2,20})", "用户厌恶", "preference", 0.85),  # 提取用户厌恶的事物
    (r"我住在(.{2,20})", "用户位置", "fact", 0.9),      # 提取用户居住位置
    (r"我的工作是(.{2,20})", "用户职业", "fact", 0.9),    # 提取用户职业
    (r"我今年(\d+)岁", "用户年龄", "fact", 0.95),      # 提取用户年龄
    (r"我生日是(.{4,12})", "用户生日", "fact", 0.9),    # 提取用户生日
]


def _extract_facts(text: str) -> list[dict]:
    """从文本中提取结构化事实
    
    Args:
        text: 输入文本
    
    Returns:
        提取的事实列表，每个元素为包含 key、value、type 和 confidence 的字典
    """
    results = []
    for pattern, key, ftype, conf in _EXTRACT_RULES:
        m = re.search(pattern, text)
        if m:
            results.append({"key": key, "value": m.group(1).strip(), "type": ftype, "confidence": conf})
    return results


# ── 异步包装 ──────────────────────────────────────────────

async def save_turn(session_id: str, role: str, text: str, emotion: str = "neutral"):
    """保存一轮对话到短期记忆
    
    Args:
        session_id: 会话 ID
        role: 角色，"user" 或 "assistant"
        text: 对话内容
        emotion: 情绪标签，默认为 "neutral"
    """
    def _run():
        with SessionLocal() as db:
            crud.add_short_term(db, session_id, role, text, emotion)
    await asyncio.to_thread(_run)


async def get_context(session_id: str, n: int = 4) -> list[dict]:
    """获取今天最近 N 轮对话
    
    Args:
        session_id: 会话 ID
        n: 返回的最大轮数，默认为 4
    
    Returns:
        对话历史列表，每个元素为包含 role、content 和 emotion 的字典
    """
    def _run():
        with SessionLocal() as db:
            rows = crud.get_recent_turns(db, session_id, n)
            return [{"role": r.role, "content": r.text, "emotion": r.emotion} for r in rows]
    result = await asyncio.to_thread(_run)
    return result


async def clear_context(session_id: str) -> int:
    """清空指定会话的短期记忆
    
    Args:
        session_id: 会话 ID
    
    Returns:
        删除的记录条数
    """
    def _run():
        with SessionLocal() as db:
            return crud.clear_short_term(db, session_id)
    count = await asyncio.to_thread(_run)
    logger.info(f"[MemoryService] cleared {count} turns for session={session_id}")
    return count


async def extract_and_save_long_term(user_id: str, text: str):
    """从用户输入中抽取事实并存入长期记忆
    
    Args:
        user_id: 用户 ID
        text: 用户输入文本
    """
    facts = _extract_facts(text)
    if not facts:
        return
    def _run():
        with SessionLocal() as db:
            for f in facts:
                crud.upsert_long_term(db, user_id, f["key"], f["value"], f["type"], f["confidence"])
    await asyncio.to_thread(_run)
    logger.info(f"[MemoryService] extracted {len(facts)} facts for user={user_id}: {facts}")


async def get_long_term_summary(user_id: str) -> str:
    """获取长期记忆摘要字符串
    
    Args:
        user_id: 用户 ID
    
    Returns:
        长期记忆摘要字符串，用于 prompt 注入
    """
    def _run():
        with SessionLocal() as db:
            rows = crud.get_long_term(db, user_id)
            return rows
    rows = await asyncio.to_thread(_run)
    if not rows:
        return ""
    lines = [f"{r.key}：{r.value}" for r in rows]
    summary = "；".join(lines)
    return summary
