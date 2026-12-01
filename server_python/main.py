# Server/main.py
import uuid
from pathlib import Path
from frontend import FrontendFiles
import time
import json
import hmac
import httpx
import uvicorn
from fastapi import FastAPI, Request, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from token_builder import AccessToken, PRIVILEGES
from utils import read_files, assert_val, response_wrapper, Signer
from voice_config import (CONFIG_VERSION, SCENE_ID, VoiceConfigStore,
                          build_voice_chat, create_session, missing_fields, public_config)

app = FastAPI()

# 允许跨域 (替代 koa2-cors)
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"^https?://(?:localhost|127\.0\.0\.1|10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2})(?::\d+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 读取场景配置
SCENES = read_files('./scenes', '.json')
VOICE_CONFIG = VoiceConfigStore()
VOICE_SESSIONS = {}


def check_local_request(request: Request):
    """Allow same-host browser configuration and local development clients only."""
    host = (request.url.hostname or "").lower()
    origin = request.headers.get("origin")
    if not origin:
        if host not in {"localhost", "127.0.0.1", "::1"}:
            raise HTTPException(status_code=403, detail="语音配置只允许从本机页面操作")
        return
    try:
        from urllib.parse import urlsplit
        origin_host = (urlsplit(origin).hostname or "").lower()
    except ValueError:
        origin_host = ""
    if not origin_host or not hmac.compare_digest(origin_host, host):
        raise HTTPException(status_code=403, detail="请求来源与配置服务主机不匹配")


def scene_metadata(config):
    return {
        "id": SCENE_ID, "name": config["name"],
        "botName": "voiceChat_", "isInterruptMode": True,
        "isVision": config["visionEnabled"], "isScreenMode": False,
        "isAvatarScene": False, "avatarBgUrl": "",
        "subtitleEnabled": config["subtitleEnabled"], "subtitleMode": config["subtitleMode"],
        "icon": "https://lf3-rtc-demo.volccdn.com/obj/rtc-aigc-assets/DoubaoAvatar.png",
    }

@app.post("/proxy")
async def proxy(request: Request):
    """
    代理 AIGC 的 OpenAPI 请求
    """
    # 获取 query 参数

    
    action = request.query_params.get("Action")
    requested_version = request.query_params.get("Version")
    
    # 获取 body
    try:
        body_data = await request.json()
    except:
        body_data = {}
    # 发送请求
    async def logic():
        assert_val(action, 'Action 不能为空')
        assert_val(requested_version, 'Version 不能为空')

        scene_id = body_data.get("SceneID")
        assert_val(scene_id, 'SceneID 不能为空, SceneID 用于指定场景的 JSON')

        if action not in {"StartVoiceChat", "StopVoiceChat"}:
            raise ValueError("仅支持 StartVoiceChat 和 StopVoiceChat")
        session_id = body_data.get("SessionId")
        session = VOICE_SESSIONS.get(session_id)
        if not session or session["expiresAt"] <= time.time():
            raise ValueError("语音会话已过期，请返回首页重新开始")

        config = session["config"]
        account_config = {"accessKeyId": config["accessKeyId"], "secretKey": config["secretKey"]}
        if action == "StartVoiceChat":
            if scene_id != SCENE_ID:
                raise ValueError("语音场景不匹配，请重新开始通话")
            request_body = build_voice_chat(session)
            version = CONFIG_VERSION
        else:
            request_body = {"AppId": session["AppId"], "RoomId": session["RoomId"], "TaskId": session["TaskId"]}
            version = CONFIG_VERSION

        # 构造并签名请求
        host = "rtc.volcengineapi.com"
        open_api_request_data = {
            "method": "POST",
            "path": "/",
            "params": {"Action": action, "Version": version},
            "headers": {
                "Host": host,
                "Content-Type": "application/json"
            },
            "body": request_body
        }

        # 发起真实请求
        url = f"https://{host}?Action={action}&Version={version}"
        body_bytes = json.dumps(request_body, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        open_api_request_data["body"] = request_body
        signer = Signer(open_api_request_data, "rtc")
        signer.add_authorization(account_config)
        async with httpx.AsyncClient() as client:
            resp = await client.post(
                url, 
                headers=open_api_request_data['headers'], 
                content=body_bytes,
                timeout=30.0
            )
            return resp.json()

    return await response_wrapper('proxy', logic, contain_metadata=False)

# 返回值示意
# {
#   "ResponseMetadata": {
#     "Action": "getScenes"
#   },
#   "Result": {
#     "scenes": [
#       {
#         "scene": {
#           "id": "Custom", 
#           "botName": "vc_user_12345",
#           "isInterruptMode": true,
#           "isVision": false,
#           "isScreenMode": false,
#           "isAvatarScene": true,
#           "avatarBgUrl": "https://example.com/bg.jpg"
#         },
#         "rtc": {
#           "AppId": "your_rtc_app_id",
#           "RoomId": "550e8400-e29b-41d4-a716-446655440000",
#           "UserId": "63f10842-1463-488b-967b-123456789abc",
#           "Token": "001your_rtc_app_idBASE64_ENCODED_TOKEN_STRING..."
#         }
#       }
#     ]
#   }
# }

# 字段详细说明：
# scene (前端 UI 配置):

# id: 对应 Server/scenes/ 目录下 JSON 文件的文件名（如 Custom）。

# botName: 智能体的 ID（从 VoiceChat.AgentConfig.UserId 获取）。

# isInterruptMode: 是否支持打断（InterruptMode == 0 为支持）。

# isVision: 是否开启视觉/多模态功能。

# isAvatarScene: 是否是数字人场景。

# rtc (加入房间参数):

# AppId: 火山引擎 RTC 应用 ID。

# RoomId: 房间 ID。如果你在 JSON 里没写，程序会自动生成一个 UUID。

# UserId: 用户的唯一 ID。同上，没写则自动生成。

# Token: 最重要的部分。这是后台利用 AppKey 算出来的鉴权字符串，前端拿到后才能进入 RTC 房间。


@app.post("/getScenes")
async def get_scenes(request: Request):
    """
    获取场景列表并自动生成 Token
    """
    async def logic():
        result_scenes = []
        warnings = []
        config = VOICE_CONFIG.read()
        missing = missing_fields(config)
        if not missing:
            rtc = create_session(config, VOICE_SESSIONS)
            result_scenes.append({"scene": scene_metadata(config), "rtc": rtc})
        else:
            warnings.append("语音配置未完成：" + "、".join(missing))
        for key, data in SCENES.items():
            scene_config = data.get("SceneConfig", {})
            rtc_config = data.get("RTCConfig", {})
            voice_chat = data.get("VoiceChat", {})
            
            app_id = rtc_config.get("AppId")
            room_id = rtc_config.get("RoomId")
            user_id = rtc_config.get("UserId")
            token = rtc_config.get("Token")
            app_key = rtc_config.get("AppKey")

            if not app_id or key == SCENE_ID:
                continue

            # 自动生成 Token 逻辑
            if app_id and (not token or not user_id or not room_id):
                # 如果没有配置，自动生成并回填
                new_room_id = room_id or str(uuid.uuid4())
                new_user_id = user_id or str(uuid.uuid4())
                
                rtc_config["RoomId"] = new_room_id
                # 注意：Node 代码中是 VoiceChat.RoomId = ...，此处同步修改
                voice_chat["RoomId"] = new_room_id
                
                rtc_config["UserId"] = new_user_id
                # 同步修改 VoiceChat.AgentConfig.TargetUserId[0]
                if voice_chat.get("AgentConfig") and isinstance(voice_chat["AgentConfig"].get("TargetUserId"), list):
                    voice_chat["AgentConfig"]["TargetUserId"][0] = new_user_id

                if not app_key:
                    warnings.append(f"{key} 场景未配置 RTC AppKey")
                    continue
                
                # 生成 Token
                token_builder = AccessToken(app_id, app_key, new_room_id, new_user_id)
                token_builder.add_privilege(PRIVILEGES["PrivSubscribeStream"], 0)
                token_builder.add_privilege(PRIVILEGES["PrivPublishStream"], 0)
                token_builder.expire_time(int(time.time()) + (24 * 3600))
                
                rtc_config["Token"] = token_builder.serialize()

            # 构造前端所需的 SceneConfig
            scene_config["id"] = key
            scene_config["botName"] = voice_chat.get("AgentConfig", {}).get("UserId")
            
            interrupt_mode = voice_chat.get("Config", {}).get("InterruptMode")
            scene_config["isInterruptMode"] = (interrupt_mode == 0)

            llm_config = voice_chat.get("Config", {}).get("LLMConfig", {})
            vision_config = llm_config.get("VisionConfig", {})
            scene_config["isVision"] = vision_config.get("Enable")

            snapshot_config = vision_config.get("SnapshotConfig", {})
            scene_config["isScreenMode"] = (snapshot_config.get("StreamType") == 1)

            avatar_config = voice_chat.get("Config", {}).get("AvatarConfig", {})
            scene_config["isAvatarScene"] = avatar_config.get("Enabled")
            scene_config["avatarBgUrl"] = avatar_config.get("BackgroundUrl")

            # 移除敏感的 AppKey
            rtc_config_safe = rtc_config.copy()
            if "AppKey" in rtc_config_safe:
                del rtc_config_safe["AppKey"]

            result_scenes.append({
                "scene": scene_config,
                "rtc": rtc_config_safe
            })
            
        return {"scenes": result_scenes, "warnings": warnings}

    return await response_wrapper('getScenes', logic)


@app.post("/getVoiceConfig")
async def get_voice_config(request: Request):
    check_local_request(request)
    return {"ResponseMetadata": {"Action": "getVoiceConfig"}, "Result": public_config(VOICE_CONFIG.read())}


@app.post("/saveVoiceConfig")
async def save_voice_config(request: Request):
    check_local_request(request)
    try:
        body = await request.json()
        config = body.get("config") if isinstance(body, dict) else None
        result = VOICE_CONFIG.save(config)
        return {"ResponseMetadata": {"Action": "saveVoiceConfig"}, "Result": result}
    except (ValueError, TypeError) as error:
        raise HTTPException(status_code=400, detail=str(error)) from error

# Register the website last so API and documentation routes keep priority.
app.mount("/", FrontendFiles(Path(__file__).resolve().parent.parent / "build"), name="frontend")

if __name__ == "__main__":
    print("AIGC Server is running at http://0.0.0.0:3001")
    # 启用 reload 模式，监听文件变动 (类似 nodemon)
    uvicorn.run("main:app", host="0.0.0.0", port=3001, reload=True)
