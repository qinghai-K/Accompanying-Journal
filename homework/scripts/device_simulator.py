import asyncio
import json
import time
import gmqtt
from loguru import logger

MQTT_HOST = "localhost"
MQTT_PORT = 1883
FIGURE_ID = "figure01"
TOPIC = f"figure/{FIGURE_ID}/input/text"
COMFORT_SEND_TOPIC = f"figure/{FIGURE_ID}/comfort/send"
EMO_HIST_GET_TOPIC = f"figure/{FIGURE_ID}/emotion/history/get"


async def main():
    client = gmqtt.Client("ai_figure_simulator")

    received_topics = [
        f"figure/{FIGURE_ID}/emotion/user",
        f"figure/{FIGURE_ID}/room/+/emotion/broadcast",
        f"figure/{FIGURE_ID}/room/+/presence",
        f"figure/{FIGURE_ID}/room/+/comfort/message",
        f"figure/{FIGURE_ID}/emotion/history/response",
        f"figure/{FIGURE_ID}/dialog/final",
        f"figure/{FIGURE_ID}/tts/final",
        f"figure/{FIGURE_ID}/expression/state",
        f"figure/{FIGURE_ID}/system/state",
    ]

    def on_connect(client, flags, rc, properties):
        for t in received_topics:
            client.subscribe(t)
        logger.info(f"Simulator connected. Subscribed to {len(received_topics)} topics.")

    def on_message(client, topic, payload, qos, properties):
        try:
            data = json.loads(payload)
            logger.info(f"  <- [{topic}] {data}")
        except Exception:
            logger.warning(f"  <- [{topic}] (non-JSON)")

    client.on_connect = on_connect
    client.on_message = on_message

    await client.connect(MQTT_HOST, MQTT_PORT)
    logger.info("Device Simulator ready.")
    logger.info("Commands:")
    logger.info("  /user <user_id>            set user_id")
    logger.info("  /session <session_id>      set session_id")
    logger.info("  /room <room_id>            set room_id (used for emotion broadcast)")
    logger.info("  /share on|off              set share_emotion (persisted by server)")
    logger.info("  /anon on|off               set share_anonymous (persisted by server)")
    logger.info("  /join                       publish room join (presence)")
    logger.info("  /leave                      publish room leave (presence)")
    logger.info("  /comfort <text>             send comfort to room (broadcast)")
    logger.info("  /history [n]                request room emotion history (default 20)")
    logger.info("  /show                       print current settings")
    logger.info("Then type any normal text to publish input/text. (Ctrl+C to quit)")

    loop = asyncio.get_event_loop()
    user_id = "user1"
    session_id = "sess-1"
    room_id = "demo"
    share_emotion = False
    share_anonymous = False
    try:
        while True:
            raw = await loop.run_in_executor(None, input, "\n[You] > ")
            raw = (raw or "").strip()
            if not raw:
                continue

            if raw.startswith("/"):
                parts = raw.split(maxsplit=1)
                cmd = parts[0].lower()
                arg = parts[1].strip() if len(parts) > 1 else ""

                if cmd == "/user" and arg:
                    user_id = arg
                    logger.info(f"set user_id={user_id!r}")
                    continue
                if cmd == "/session" and arg:
                    session_id = arg
                    logger.info(f"set session_id={session_id!r}")
                    continue
                if cmd == "/room":
                    room_id = arg
                    logger.info(f"set room_id={room_id!r}")
                    continue
                if cmd == "/share" and arg.lower() in ("on", "off"):
                    share_emotion = arg.lower() == "on"
                    logger.info(f"set share_emotion={share_emotion}")
                    continue
                if cmd == "/anon" and arg.lower() in ("on", "off"):
                    share_anonymous = arg.lower() == "on"
                    logger.info(f"set share_anonymous={share_anonymous}")
                    continue
                if cmd == "/show":
                    logger.info(
                        f"settings | user_id={user_id!r} session_id={session_id!r} "
                        f"room_id={room_id!r} share_emotion={share_emotion} share_anonymous={share_anonymous}"
                    )
                    continue
                if cmd == "/join":
                    payload = json.dumps(
                        {
                            "figure_id": FIGURE_ID,
                            "room_id": room_id,
                            "user_id": user_id,
                            "display_name": user_id,
                            "timestamp": time.time(),
                        },
                        ensure_ascii=False,
                    )
                    client.publish(f"figure/{FIGURE_ID}/room/join", payload)
                    logger.info("  -> [room/join] sent")
                    continue
                if cmd == "/leave":
                    payload = json.dumps(
                        {
                            "figure_id": FIGURE_ID,
                            "room_id": room_id,
                            "user_id": user_id,
                            "timestamp": time.time(),
                        },
                        ensure_ascii=False,
                    )
                    client.publish(f"figure/{FIGURE_ID}/room/leave", payload)
                    logger.info("  -> [room/leave] sent")
                    continue
                if cmd == "/comfort" and arg:
                    payload = json.dumps(
                        {
                            "figure_id": FIGURE_ID,
                            "room_id": room_id,
                            "from_user_id": user_id,
                            "to_user_id": None,
                            "text": arg,
                            "timestamp": time.time(),
                        },
                        ensure_ascii=False,
                    )
                    client.publish(COMFORT_SEND_TOPIC, payload)
                    logger.info(f"  -> [{COMFORT_SEND_TOPIC}] sent")
                    continue
                if cmd == "/history":
                    limit = 20
                    if arg.strip().isdigit():
                        limit = int(arg.strip())
                    payload = json.dumps(
                        {
                            "figure_id": FIGURE_ID,
                            "room_id": room_id,
                            "request_id": f"req_{int(time.time()*1000)}",
                            "limit": limit,
                            "timestamp": time.time(),
                        },
                        ensure_ascii=False,
                    )
                    client.publish(EMO_HIST_GET_TOPIC, payload)
                    logger.info(f"  -> [{EMO_HIST_GET_TOPIC}] sent")
                    continue

                logger.warning("Unknown command. Use /show to see current settings.")
                continue

            text = raw
            payload = json.dumps({
                "figure_id": FIGURE_ID,
                "user_id": user_id,
                "session_id": session_id,
                "room_id": room_id,
                "share_emotion": share_emotion,
                "share_anonymous": share_anonymous,
                "text": text,
                "timestamp": time.time(),
            }, ensure_ascii=False)
            client.publish(TOPIC, payload)
            logger.info(f"  -> [{TOPIC}] sent")
    except (KeyboardInterrupt, EOFError):
        logger.info("Simulator exiting.")
    finally:
        await client.disconnect()


if __name__ == "__main__":
    asyncio.run(main())
