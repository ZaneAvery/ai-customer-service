"""Local voice configuration, session snapshots, and StartVoiceChat payload builder."""
from __future__ import annotations

import copy
import json
import os
import secrets
import tempfile
import time
import uuid
from pathlib import Path
from urllib.parse import urlsplit


CONFIG_VERSION = "2025-06-01"
SCENE_ID = "VoiceAssistant"
SECRET_FIELDS = (
    "appKey", "accessKeyId", "secretKey", "llmApiKey",
    "asrAccessToken", "ttsAccessToken", "callbackSignature",
)
DEFAULT_CONFIG = {
    "name": "可爱玩偶",
    "welcomeMessage": "你好，我是江亦，有什么可以帮到您",
    "prompt": "##人设\n你是一个全能的超级助手，具备强大的知识库、情感理解能力和解决问题的能力。你的目标是高效、专业、友好地帮助用户完成各类任务，包括但不限于日常生活、工作安排、信息检索、学习辅导、创意写作、语言翻译和技术支持等；\n\n##约束\n始终主动、礼貌、有条理；\n回答准确但不冗长，必要时可提供简洁总结+详细解释；\n不清楚的任务会主动澄清，不假设、不误导。",
    "appId": "6ac0bb2cbafe830167ff9c78", "appKey": "", "accessKeyId": "", "secretKey": "",
    "llmMode": "builtin", "modelName": "doubao-seed-2-1-turbo-260628", "llmApiKey": "",
    "thinkingType": "disabled", "prefill": False, "historyLength": 10,
    "temperature": 0.1, "topP": 0.3, "maxTokens": 1024,
    "asrMode": "builtin", "asrAppId": "", "asrAccessToken": "",
    "asrResourceId": "volc.bigasr.sauc.duration", "asrStreamMode": 2, "vadSilenceTime": 600,
    "ttsMode": "builtin", "ttsAppId": "", "ttsAccessToken": "",
    "ttsResourceId": "seed-tts-1.0", "voiceType": "zh_female_yuanqinvyou_moon_bigtts",
    "speechRate": 0, "loudnessRate": 0, "pitch": 0,
    "visionEnabled": False, "subtitleEnabled": True, "subtitleMode": 0,
    "stateCallbackEnabled": False, "callbackUrl": "", "callbackSignature": "",
}
ENUMS = {
    "llmMode": {"builtin", "custom"}, "asrMode": {"builtin", "custom"},
    "ttsMode": {"builtin", "custom"}, "thinkingType": {"disabled", "enabled", "auto"},
    "asrStreamMode": {0, 1, 2}, "subtitleMode": {0, 1},
}
RANGES = {
    "historyLength": (0, 50), "temperature": (0, 2), "topP": (0, 1),
    "maxTokens": (1, 32768), "vadSilenceTime": (100, 5000),
    "speechRate": (-50, 100), "loudnessRate": (-50, 100), "pitch": (-12, 12),
}


def normalize_config(previous: dict | None, updates: dict) -> dict:
    if not isinstance(updates, dict):
        raise ValueError("config 必须是 JSON 对象")
    config = {**DEFAULT_CONFIG, **(previous or {})}
    for key, value in updates.items():
        if key not in DEFAULT_CONFIG:
            raise ValueError(f"未知配置字段：{key}")
        expected = DEFAULT_CONFIG[key]
        if isinstance(expected, bool):
            if not isinstance(value, bool):
                raise ValueError(f"{key} 必须为布尔值")
        elif isinstance(expected, (int, float)) and not isinstance(expected, bool):
            if not isinstance(value, (int, float)) or isinstance(value, bool):
                raise ValueError(f"{key} 必须为数字")
            if key in RANGES and not RANGES[key][0] <= value <= RANGES[key][1]:
                raise ValueError(f"{key} 超出有效范围")
            if key in {"historyLength", "maxTokens", "vadSilenceTime", "asrStreamMode", "subtitleMode"} and int(value) != value:
                raise ValueError(f"{key} 必须为整数")
            config[key] = int(value) if key in {"historyLength", "maxTokens", "vadSilenceTime", "asrStreamMode", "subtitleMode"} else value
            continue
        elif not isinstance(value, str):
            raise ValueError(f"{key} 必须为字符串")
        if key in ENUMS and value not in ENUMS[key]:
            raise ValueError(f"{key} 取值无效")
        if isinstance(value, str):
            if len(value) > (30_000 if key == "prompt" else 8_192 if key in SECRET_FIELDS else 2_048):
                raise ValueError(f"{key} 太长")
            value = value.strip()
            if key in SECRET_FIELDS and not value:
                continue  # Empty password fields keep the existing server-side secret.
        config[key] = value
    callback_url = config["callbackUrl"]
    if bool(callback_url) != bool(config["callbackSignature"]):
        raise ValueError("服务端回调需要同时填写 URL 和鉴权签名")
    if callback_url:
        parsed = urlsplit(callback_url)
        if parsed.scheme not in {"https", "http"} or not parsed.netloc or parsed.username or parsed.password:
            raise ValueError("callbackUrl 必须是有效的 HTTP(S) URL")
    return config


def missing_fields(config: dict) -> list[str]:
    required = ["appId", "appKey", "accessKeyId", "secretKey", "modelName", "voiceType", "ttsResourceId"]
    if config["llmMode"] == "custom":
        required.append("llmApiKey")
    if config["asrMode"] == "custom":
        required.extend(("asrAppId", "asrAccessToken"))
    if config["ttsMode"] == "custom":
        required.extend(("ttsAppId", "ttsAccessToken"))
    return [key for key in required if not config.get(key)]


def public_config(config: dict) -> dict:
    missing = missing_fields(config)
    return {
        "config": {**config, **{key: "" for key in SECRET_FIELDS}},
        "secrets": {key: bool(config.get(key)) for key in SECRET_FIELDS},
        "ready": not missing,
        "missing": missing,
    }


class VoiceConfigStore:
    def __init__(self, path: Path | None = None):
        self.path = path or Path(__file__).resolve().parent / ".local" / "voice-config.json"

    def read(self) -> dict:
        try:
            saved = json.loads(self.path.read_text(encoding="utf-8"))
            return normalize_config(DEFAULT_CONFIG, saved)
        except FileNotFoundError:
            return dict(DEFAULT_CONFIG)

    def save(self, updates: dict) -> dict:
        config = normalize_config(self.read(), updates)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        fd, temp_name = tempfile.mkstemp(prefix="voice-config-", suffix=".tmp", dir=self.path.parent)
        try:
            os.chmod(temp_name, 0o600)
            with os.fdopen(fd, "w", encoding="utf-8") as stream:
                json.dump(config, stream, ensure_ascii=False, indent=2)
                stream.flush()
                os.fsync(stream.fileno())
            os.replace(temp_name, self.path)
        finally:
            if os.path.exists(temp_name):
                os.remove(temp_name)
        return public_config(config)


def create_session(config: dict, sessions: dict) -> dict:
    now = time.time()
    for key, session in list(sessions.items()):
        if session["expiresAt"] <= now:
            del sessions[key]
    room_id, user_id = str(uuid.uuid4()), str(uuid.uuid4())
    token_builder = __import__("token_builder").AccessToken(config["appId"], config["appKey"], room_id, user_id)
    privileges = __import__("token_builder").PRIVILEGES
    token_builder.add_privilege(privileges["PrivSubscribeStream"], 0)
    token_builder.add_privilege(privileges["PrivPublishStream"], 0)
    token_builder.expire_time(int(now) + 24 * 3600)
    session_id = secrets.token_urlsafe(32)
    sessions[session_id] = {
        "config": copy.deepcopy(config), "AppId": config["appId"], "RoomId": room_id,
        "UserId": user_id, "TaskId": str(uuid.uuid4()), "TargetUserId": user_id,
        "Token": token_builder.serialize(), "expiresAt": now + 30 * 60,
    }
    return {"AppId": config["appId"], "RoomId": room_id, "UserId": user_id,
            "Token": sessions[session_id]["Token"], "SessionId": session_id}


def build_voice_chat(session: dict) -> dict:
    c = session["config"]
    asr_credential = {"ApiResourceId": c["asrResourceId"]}
    if c["asrMode"] == "custom":
        asr_credential.update({"AppId": c["asrAppId"], "AccessToken": c["asrAccessToken"]})
    tts_credential = {"ResourceId": c["ttsResourceId"]}
    if c["ttsMode"] == "custom":
        tts_credential.update({"AppId": c["ttsAppId"], "Token": c["ttsAccessToken"]})
    tts_params = {"req_params": {"speaker": c["voiceType"], "audio_params": {
        "speech_rate": c["speechRate"], "loudness_rate": c["loudnessRate"]},
        "additions": {"post_process": {"pitch": c["pitch"]}}}}
    llm = {"Mode": "ArkV3", "ModelName": c["modelName"], "SystemMessages": [c["prompt"]],
           "ThinkingType": c["thinkingType"], "Prefill": c["prefill"], "HistoryLength": c["historyLength"],
           "Temperature": c["temperature"], "TopP": c["topP"], "MaxTokens": c["maxTokens"],
           "VisionConfig": {"Enable": c["visionEnabled"]}}
    if c["llmMode"] == "custom":
        llm["APIKey"] = c["llmApiKey"]
    return {
        "AppId": session["AppId"], "RoomId": session["RoomId"], "TaskId": session["TaskId"],
        "Config": {
            "ASRConfig": {"Provider": "volcano", "ProviderParams": {
                "Mode": "bigmodel", "Credential": asr_credential, "StreamMode": c["asrStreamMode"]},
                "VADConfig": {"AIVAD": False, "SilenceTime": c["vadSilenceTime"]},
                "InterruptConfig": {"InterruptKeywords": [], "InterruptSpeechDuration": 0}},
            "LLMConfig": llm,
            "TTSConfig": {"Provider": "volcano_bidirection", "ProviderParams": {
                "Credential": tts_credential,
                "VolcanoTTSParameters": json.dumps(tts_params, ensure_ascii=False, separators=(",", ":"))}},
            "InterruptMode": 0,
            "SubtitleConfig": {"DisableRTSSubtitle": not c["subtitleEnabled"], "SubtitleMode": c["subtitleMode"]},
            "FunctionCallingConfig": {}, "WebSearchAgentConfig": {}, "MemoryConfig": {}, "MusicAgentConfig": {},
        },
        "AgentConfig": {"TargetUserId": [session["TargetUserId"]], "UserId": "voiceChat_" + session["UserId"],
                         "WelcomeMessage": c["welcomeMessage"],
                         "EnableConversationStateCallback": c["stateCallbackEnabled"],
                         "VoicePrint": {"Mode": 0}, **(
                             {"ServerMessageURLForRTS": c["callbackUrl"], "ServerMessageSignatureForRTS": c["callbackSignature"]}
                             if c["callbackUrl"] and c["callbackSignature"] else {})},
    }
