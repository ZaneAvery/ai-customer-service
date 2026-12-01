"""复用第一阶段已保存的语音配置，保留第二阶段的自定义 LLM 回调。"""
import importlib.util
from pathlib import Path


_path = Path(__file__).resolve().parents[2] / "server_python" / "voice_config.py"
_spec = importlib.util.spec_from_file_location("stage1_voice_config", _path)
_module = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_module)
_store = _module.VoiceConfigStore()
if not _store.path.exists():
    raise RuntimeError("请先在第一阶段保存语音配置，再启动第二阶段服务")
voice_config = _store.read()
_missing = _module.missing_fields(voice_config)
if _missing:
    raise RuntimeError("第一阶段语音配置缺少字段：" + ", ".join(_missing))
API_VERSION = _module.CONFIG_VERSION


def build_voice_request(room_id, user_id, task_id, callback_url):
    payload = _module.build_voice_chat({
        "config": voice_config, "AppId": voice_config["appId"],
        "RoomId": room_id, "UserId": user_id, "TaskId": task_id,
        "TargetUserId": user_id,
    })
    payload["AgentConfig"]["UserId"] = "AiAgent"
    payload["AgentConfig"]["WelcomeMessage"] = "您好，我是启航未来教育的 AI 课程顾问lumi，可以为您介绍课程、收费和试听安排。请问孩子目前读几年级？"
    payload["Config"]["LLMConfig"] = {
        "Mode": "CustomLLM", "Url": callback_url,
        "Method": "POST", "ApiType": "https" if callback_url.startswith("https") else "http",
    }
    return payload
