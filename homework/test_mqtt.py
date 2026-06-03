"""MQTT 连接测试脚本

使用项目统一的 gmqtt 库和配置进行 MQTT 连接测试。
支持发布和订阅测试，包含完整的错误处理和日志记录。
"""
import asyncio
import json
from datetime import datetime
from loguru import logger
from app.config import settings
from app.mqtt.client import MQTTClient


async def test_mqtt_connection():
    """测试 MQTT 连接、订阅和发布功能"""
    
    # 创建 MQTT 客户端
    client = MQTTClient()
    
    # 存储接收到的消息
    received_messages = []
    
    # 定义消息处理回调
    async def on_test_message(topic: str, payload: dict):
        """处理接收到的测试消息"""
        received_messages.append({"topic": topic, "payload": payload})
        logger.info(f"[Test] Received message on {topic}: {payload}")
    
    try:
        # 连接到 MQTT Broker
        logger.info(f"Connecting to MQTT broker at {settings.MQTT_HOST}:{settings.MQTT_PORT}...")
        await client.connect()
        logger.info("✓ MQTT connected successfully")
        
        # 订阅测试主题
        test_topic = f"figure/{settings.FIGURE_ID}/test"
        client.subscribe(test_topic, on_test_message)
        logger.info(f"✓ Subscribed to topic: {test_topic}")
        
        # 发布测试消息
        test_message = {
            "figure_id": settings.FIGURE_ID,
            "message": "Hello from AI Figure test",
            "timestamp": datetime.now().isoformat(),
            "test_id": "mqtt_connection_test"
        }
        
        logger.info(f"Publishing test message to {test_topic}...")
        await client.publish(test_topic, test_message)
        logger.info("✓ Test message published")
        
        # 等待接收消息（给自己发送的消息）
        logger.info("Waiting for message reception (2 seconds)...")
        await asyncio.sleep(2)
        
        # 验证是否收到消息
        if received_messages:
            logger.info(f"✓ Successfully received {len(received_messages)} message(s)")
            for msg in received_messages:
                logger.info(f"  - Topic: {msg['topic']}")
                logger.info(f"  - Payload: {json.dumps(msg['payload'], ensure_ascii=False, indent=2)}")
        else:
            logger.warning("⚠ No messages received (this is normal if using external broker)")
        
        # 测试系统状态主题
        system_topic = f"figure/{settings.FIGURE_ID}/system/state"
        system_message = {
            "state": "online",
            "timestamp": datetime.now().isoformat(),
            "source": "test_script"
        }
        
        logger.info(f"Publishing system status to {system_topic}...")
        await client.publish(system_topic, system_message)
        logger.info("✓ System status published")
        
        # 等待一下确保消息发送完成
        await asyncio.sleep(0.5)
        
        logger.info("\n" + "="*50)
        logger.info("MQTT Test Summary:")
        logger.info("="*50)
        logger.info(f"✓ Connection: SUCCESS")
        logger.info(f"✓ Subscription: SUCCESS")
        logger.info(f"✓ Publishing: SUCCESS")
        logger.info(f"✓ Messages received: {len(received_messages)}")
        logger.info("="*50)
        
    except Exception as e:
        logger.error(f"✗ MQTT test failed: {e}")
        raise
    finally:
        # 断开连接
        logger.info("Disconnecting from MQTT broker...")
        await client.disconnect()
        logger.info("✓ Disconnected")


async def test_with_main_app():
    """测试与主应用的 MQTT 通信
    
    此测试会发布消息到主应用监听的主题，验证主应用是否能正常接收。
    需要主应用正在运行才能看到效果。
    """
    from app.mqtt import topics
    
    client = MQTTClient()
    
    try:
        logger.info("Testing communication with main app...")
        await client.connect()
        
        # 发布文本输入消息（模拟用户输入）
        test_input = {
            "figure_id": settings.FIGURE_ID,
            "text": "你好，这是一个测试消息",
            "timestamp": asyncio.get_event_loop().time()
        }
        
        logger.info(f"Publishing test input to {topics.INPUT_TEXT}...")
        await client.publish(topics.INPUT_TEXT, test_input)
        logger.info("✓ Test input published. Check main app logs for processing.")
        
        await asyncio.sleep(1)
        
    except Exception as e:
        logger.error(f"Test with main app failed: {e}")
    finally:
        await client.disconnect()


if __name__ == "__main__":
    """主函数：运行 MQTT 测试"""
    
    # 配置日志
    logger.remove()
    logger.add(
        lambda msg: print(msg, end=""),
        level="INFO",
        format="<green>{time:HH:mm:ss}</green> | <level>{level:<7}</level> | {message}"
    )
    
    print("\n" + "="*60)
    print("AI Figure MQTT Connection Test")
    print("="*60 + "\n")
    
    # 运行基础连接测试
    asyncio.run(test_mqtt_connection())
    
    print("\n" + "-"*60)
    print("MQTT test completed!")
    print("-"*60 + "\n")
