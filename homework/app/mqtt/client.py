"""MQTT 客户端模块

该模块定义了 MQTTClient 类，用于处理 MQTT 连接、订阅和发布消息。
"""
import asyncio
import json
import gmqtt
from loguru import logger
from app.config import settings


def _log_handler_exception(task: asyncio.Task) -> None:
    try:
        task.result()
    except asyncio.CancelledError:
        pass
    except Exception as e:
        logger.error(f"Unhandled exception in MQTT handler: {e}", exc_info=e)


class MQTTClient:
    """MQTT 客户端类
    
    负责与 MQTT 服务器建立连接，处理消息订阅和发布。
    """
    def __init__(self):
        """初始化 MQTT 客户端
        
        创建 gmqtt 客户端实例，设置回调函数，并初始化订阅字典。
        """
        self._client = gmqtt.Client(settings.MQTT_CLIENT_ID)  # 创建 MQTT 客户端
        self._subscriptions: dict[str, list] = {}  # 存储订阅主题和对应的处理函数

        # 设置回调函数
        self._client.on_connect = self._on_connect  # 连接成功回调
        self._client.on_message = self._on_message  # 收到消息回调
        self._client.on_disconnect = self._on_disconnect  # 断开连接回调

    def subscribe(self, topic: str, handler):
        """订阅 MQTT 主题
        
        Args:
            topic: 要订阅的主题
            handler: 处理该主题消息的函数
        """
        self._subscriptions.setdefault(topic, []).append(handler)

    async def connect(self):
        """连接到 MQTT 服务器
        
        使用配置中的主机和端口连接到 MQTT 服务器。
        """
        await self._client.connect(settings.MQTT_HOST, settings.MQTT_PORT)

    async def disconnect(self):
        """断开与 MQTT 服务器的连接
        """
        await self._client.disconnect()

    async def publish(self, topic: str, payload: dict):
        """发布 MQTT 消息
        
        Args:
            topic: 消息主题
            payload: 消息内容（字典格式）
        """
        try:
            # 将字典转换为 JSON 字符串并发布
            self._client.publish(topic, json.dumps(payload, ensure_ascii=False))
        except Exception as e:
            logger.warning(f"MQTT publish failed (not connected?), dropping -> {topic}: {e}")

    def _on_connect(self, client, flags, rc, properties):
        """连接成功回调函数
        
        当与 MQTT 服务器连接成功时调用，自动订阅所有注册的主题。
        
        Args:
            client: MQTT 客户端实例
            flags: 连接标志
            rc: 连接返回码
            properties: 连接属性
        """
        logger.info(f"MQTT connected (rc={rc})")
        # 订阅所有已注册的主题
        for topic in self._subscriptions:
            client.subscribe(topic)
            logger.info(f"Subscribed: {topic}")

    def _on_message(self, client, topic, payload, qos, properties):
        try:
            data = json.loads(payload)
        except Exception:
            logger.warning(f"Non-JSON message on {topic}")
            return
        logger.debug(f"MQTT recv <- {topic}: {data}")
        handlers = self._subscriptions.get(topic, [])
        for handler in handlers:
            task = asyncio.ensure_future(handler(topic, data))
            task.add_done_callback(_log_handler_exception)

    def _on_disconnect(self, client, packet, exc=None):
        """断开连接回调函数
        
        当与 MQTT 服务器断开连接时调用。
        
        Args:
            client: MQTT 客户端实例
            packet: 断开连接数据包
            exc: 异常信息
        """
        logger.warning("MQTT disconnected")
