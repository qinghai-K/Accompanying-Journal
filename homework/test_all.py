#!/usr/bin/env python3
"""
AI Figure - 统一测试脚本

使用方法:
    python test_all.py              # 运行所有测试
    python test_all.py --tts        # 仅测试 TTS
    python test_all.py --asr        # 仅测试 ASR
    python test_all.py --emotion    # 仅测试情绪识别
    python test_all.py --mqtt       # 仅测试 MQTT
    python test_all.py --llm        # 仅测试 LLM
    python test_all.py --interactive # 交互式测试
"""

import argparse
import asyncio
import sys
import os
from pathlib import Path

# 添加项目根目录到 path
sys.path.insert(0, str(Path(__file__).parent))

from app.config import settings
from loguru import logger


def print_header(title: str):
    """打印测试标题"""
    print("\n" + "=" * 60)
    print(f"  {title}")
    print("=" * 60)


def print_result(name: str, success: bool, message: str = ""):
    """打印测试结果"""
    status = "✅ 通过" if success else "❌ 失败"
    print(f"{status} | {name}")
    if message:
        print(f"       {message}")


def check_env():
    """检查环境配置"""
    print_header("环境检查")
    
    issues = []
    
    if not settings.QWEN_API_KEY or settings.QWEN_API_KEY == "your_qwen_api_key_here":
        issues.append("QWEN_API_KEY 未配置")
    
    if not settings.DOUBAO_API_KEY or settings.DOUBAO_API_KEY == "your_doubao_api_key_here":
        issues.append("DOUBAO_API_KEY 未配置")
    
    if not settings.DOUBAO_MODEL or settings.DOUBAO_MODEL == "ep-xxxxxxxx":
        issues.append("DOUBAO_MODEL 未配置")
    
    if issues:
        print_result("环境配置", False, "以下配置缺失:")
        for issue in issues:
            print(f"       - {issue}")
        return False
    else:
        print_result("环境配置", True, "所有 API Key 已配置")
        return True


async def test_tts():
    """测试 TTS 合成"""
    print_header("TTS 合成测试")
    
    try:
        from app.integrations.qwen_tts import synthesize
        
        test_text = "你好，我是明日香！"
        
        logger.info(f"正在合成: {test_text}")
        result = await synthesize(test_text)
        
        if result and result.get("audio_path"):
            print_result("TTS 合成", True, f"音频已保存到 {result['audio_path']}（{result.get('duration_ms', 0)}ms）")
            return True
        else:
            print_result("TTS 合成", False, "未返回音频路径")
            return False
            
    except Exception as e:
        print_result("TTS 合成", False, str(e))
        return False


async def test_asr():
    """测试 ASR 识别"""
    print_header("ASR 识别测试")
    
    try:
        from app.integrations.qwen_asr import recognize
        
        # 检查是否有测试音频
        test_audio = Path("data/audio/test.mp3")
        if not test_audio.exists():
            print_result("ASR 识别", False, "未找到测试音频: data/audio/test.mp3")
            print("       请先准备一个测试音频文件")
            return False
        
        logger.info(f"正在识别: {test_audio}")
        result = await recognize(str(test_audio))
        
        text = result.get("text", "") if isinstance(result, dict) else str(result)
        if text:
            print_result("ASR 识别", True, f"识别结果: {text}")
            return True
        else:
            print_result("ASR 识别", False, "未识别到文字")
            return False
            
    except Exception as e:
        print_result("ASR 识别", False, str(e))
        return False


async def test_emotion():
    """测试情绪识别"""
    print_header("情绪识别测试")
    
    try:
        from app.integrations.qwen_emotion import call_qwen_emotion
        
        test_texts = [
            "今天好开心啊！",
            "我有点难过...",
            "这太让人惊讶了！",
        ]
        
        success = True
        for text in test_texts:
            logger.info(f"正在识别情绪: {text}")
            result = await call_qwen_emotion(text)
            
            if result and result.get("emotion"):
                print_result(f"情绪识别: {text[:10]}...", True,
                             f"情绪: {result['emotion']} (置信度: {result.get('confidence', 0):.2f})")
            else:
                print_result(f"情绪识别: {text[:10]}...", False)
                success = False
        
        return success
            
    except Exception as e:
        print_result("情绪识别", False, str(e))
        return False


async def test_llm():
    """测试 LLM 对话"""
    print_header("LLM 对话测试")
    
    try:
        from app.integrations.doubao_llm import call_doubao_chat
        
        test_question = "你好，请介绍一下你自己"
        figure_id = "figure01"
        
        logger.info(f"正在提问: {test_question}")
        response = await call_doubao_chat(figure_id, test_question, "neutral")
        
        if response and response.get("reply"):
            print_result("LLM 对话", True, f"回复: {response['reply'][:50]}...")
            return True
        else:
            print_result("LLM 对话", False, "未收到回复")
            return False
            
    except Exception as e:
        print_result("LLM 对话", False, str(e))
        return False


async def test_mqtt():
    """测试 MQTT 连接"""
    print_header("MQTT 连接测试")
    
    try:
        from app.mqtt.client import MQTTClient
        
        client = MQTTClient()
        
        logger.info("正在连接 MQTT Broker...")
        await client.connect()
        
        print_result("MQTT 连接", True, f"已连接到 {settings.MQTT_HOST}:{settings.MQTT_PORT}")
        
        # 测试发布
        test_topic = f"ai_figure/{settings.FIGURE_ID}/test"
        await client.publish(test_topic, {"msg": "test", "ts": 0})
        print_result("MQTT 发布", True, f"已发布到 {test_topic}")
        
        await client.disconnect()
        print_result("MQTT 断开", True, "连接已断开")
        
        return True
        
    except Exception as e:
        print_result("MQTT 连接", False, str(e))
        return False


async def test_stream_pipeline():
    """测试流式对话 pipeline"""
    print_header("流式对话 Pipeline 测试")
    
    try:
        from app.integrations.doubao_llm import stream_doubao_chat
        
        test_input = "你好，请给我讲个笑话"
        figure_id = "figure01"
        
        logger.info("正在测试流式对话...")
        
        chunks = []
        async for token in stream_doubao_chat(figure_id, test_input, "neutral"):
            chunks.append(token)
            if len(chunks) <= 5:
                print(f"       收到片段: {token!r}")
        
        if chunks:
            full_reply = "".join(chunks)
            print_result("流式 Pipeline", True, f"共收到 {len(chunks)} 个 token，回复: {full_reply[:40]}...")
            return True
        else:
            print_result("流式 Pipeline", False, "未收到任何 token")
            return False
            
    except Exception as e:
        print_result("流式 Pipeline", False, str(e))
        return False


async def interactive_test():
    """交互式测试"""
    print_header("交互式测试")
    print("输入 'quit' 退出测试")
    print("")
    
    while True:
        try:
            user_input = input("你: ").strip()
            
            if user_input.lower() in ['quit', 'exit', 'q']:
                break
            
            if not user_input:
                continue
            
            # 测试情绪识别
            from app.integrations.qwen_emotion import call_qwen_emotion
            result = await call_qwen_emotion(user_input)
            print(f"   情绪: {result.get('emotion', 'unknown')} (置信度: {result.get('confidence', 0):.2f})")
            
        except KeyboardInterrupt:
            break
        except Exception as e:
            print(f"   错误: {e}")
    
    print("\n交互测试已结束")


async def main():
    parser = argparse.ArgumentParser(description="AI Figure 测试脚本")
    parser.add_argument("--tts", action="store_true", help="仅测试 TTS")
    parser.add_argument("--asr", action="store_true", help="仅测试 ASR")
    parser.add_argument("--emotion", action="store_true", help="仅测试情绪识别")
    parser.add_argument("--mqtt", action="store_true", help="仅测试 MQTT")
    parser.add_argument("--llm", action="store_true", help="仅测试 LLM")
    parser.add_argument("--pipeline", action="store_true", help="仅测试流式 Pipeline")
    parser.add_argument("--interactive", action="store_true", help="交互式测试")
    parser.add_argument("--all", action="store_true", help="运行所有测试")
    
    args = parser.parse_args()
    
    # 如果没有指定任何测试，运行所有测试
    run_all = not any([args.tts, args.asr, args.emotion, args.mqtt, args.llm, args.pipeline, args.interactive])
    
    print("\n" + "🎭 " + " AI Figure 测试工具 ".center(56, "─") + " 🎭")
    
    # 环境检查
    env_ok = check_env()
    if not env_ok:
        print("\n⚠️  环境配置不完整，部分测试可能失败")
    
    print()
    
    results = {}
    
    if run_all or args.all or args.tts:
        results['tts'] = await test_tts()
    
    if run_all or args.all or args.asr:
        results['asr'] = await test_asr()
    
    if run_all or args.all or args.emotion:
        results['emotion'] = await test_emotion()
    
    if run_all or args.all or args.llm:
        results['llm'] = await test_llm()
    
    if run_all or args.all or args.mqtt:
        results['mqtt'] = await test_mqtt()
    
    if run_all or args.all or args.pipeline:
        results['pipeline'] = await test_stream_pipeline()
    
    if args.interactive:
        await interactive_test()
    
    # 打印总结
    if results:
        print_header("测试总结")
        passed = sum(1 for v in results.values() if v)
        total = len(results)
        print(f"通过: {passed}/{total}")
        
        for name, success in results.items():
            status = "✅" if success else "❌"
            print(f"  {status} {name}")
    
    print()


if __name__ == "__main__":
    asyncio.run(main())
