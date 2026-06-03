"""
Room presence via MQTT.

Clients publish join/leave; server keeps an in-memory presence map with TTL and
broadcasts snapshots to each room's presence topic.
"""
import asyncio
import time
from loguru import logger

from app.mqtt import topics
from app.models.schemas import RoomJoin, RoomLeave, RoomPresenceSnapshot
from app.services.emotion_broadcast_service import sanitize_room_id


class RoomPresenceService:
    def __init__(self, mqtt, ttl_s: float = 60.0):
        self._mqtt = mqtt
        self._ttl_s = ttl_s
        self._rooms: dict[str, dict[str, dict]] = {}  # room_id -> user_id -> {display_name,last_seen}
        self._lock = asyncio.Lock()
        # 记录每个房间最近一次活跃的 figure_id，供 cleanup_loop 发布快照使用
        self._room_figure: dict[str, str] = {}

        mqtt.subscribe(topics.ROOM_JOIN, self.handle_join)
        mqtt.subscribe(topics.ROOM_LEAVE, self.handle_leave)

        # periodic cleanup
        asyncio.create_task(self._cleanup_loop())

    async def handle_join(self, topic: str, data: dict):
        try:
            msg = RoomJoin(**data)
        except Exception as e:
            logger.warning(f"[RoomPresence] invalid join: {e}")
            return
        room_id = sanitize_room_id(msg.room_id)
        if not room_id:
            return

        async with self._lock:
            members = self._rooms.setdefault(room_id, {})
            members[msg.user_id] = {
                "user_id": msg.user_id,
                "display_name": msg.display_name or "",
                "last_seen_ts": time.time(),
            }
            # 记录该房间最近的 figure_id
            self._room_figure[room_id] = msg.figure_id
        await self._publish_snapshot(msg.figure_id, room_id)

    async def handle_leave(self, topic: str, data: dict):
        try:
            msg = RoomLeave(**data)
        except Exception as e:
            logger.warning(f"[RoomPresence] invalid leave: {e}")
            return
        room_id = sanitize_room_id(msg.room_id)
        if not room_id:
            return

        async with self._lock:
            members = self._rooms.get(room_id, {})
            members.pop(msg.user_id, None)
            if not members and room_id in self._rooms:
                self._rooms.pop(room_id, None)
                self._room_figure.pop(room_id, None)
            else:
                # 保持 figure_id 最新（leave 时也可能带不同 figure_id）
                self._room_figure[room_id] = msg.figure_id
        await self._publish_snapshot(msg.figure_id, room_id)

    async def _publish_snapshot(self, figure_id: str, room_id: str):
        async with self._lock:
            members = list(self._rooms.get(room_id, {}).values())
        payload = RoomPresenceSnapshot(
            figure_id=figure_id,
            room_id=room_id,
            members=members,
            timestamp=time.time(),
        )
        await self._mqtt.publish(topics.room_presence_topic(room_id), payload.model_dump(mode="json"))

    async def _cleanup_loop(self):
        while True:
            try:
                await asyncio.sleep(5.0)
                now = time.time()
                changed: list[tuple[str, str]] = []
                async with self._lock:
                    for room_id, members in list(self._rooms.items()):
                        for user_id, info in list(members.items()):
                            if now - float(info.get("last_seen_ts", 0.0)) > self._ttl_s:
                                members.pop(user_id, None)
                                changed.append((room_id, user_id))
                        if not members:
                            self._rooms.pop(room_id, None)
                # publish snapshots for changed rooms
                for room_id, _ in changed:
                    figure_id = self._room_figure.get(room_id, "figure01")
                    await self._publish_snapshot(figure_id=figure_id, room_id=room_id)
            except Exception as e:
                logger.warning(f"[RoomPresence] cleanup loop error: {e}")

