# Python 版语音服务

## 启动（网页和接口共用 3001）

先在项目根目录编译前端。首次安装依赖后执行一次；以后修改前端代码也需要重新编译：

```powershell
cd D:\400-Code\ai-customer-service
npm run build
```

然后只启动 Python 服务：

```powershell
cd D:\400-Code\ai-customer-service\server_python
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 3001
```

打开 <http://127.0.0.1:3001/> 使用客服网页；<http://127.0.0.1:3001/docs> 仍是接口文档。
Python 同时提供 `build` 里的网页和原有 API，不需要再运行 `npm start`。
首次准备 Python 环境时，执行 `python -m venv .venv`，再执行 `.\.venv\Scripts\python.exe -m pip install -r requirements.txt`。
如果访问首页提示“网页尚未编译”，执行上面的 `npm run build` 后刷新即可。

## 前端开发模式（需要自动刷新时）

修改 React 代码时，也可以继续使用原来的两个终端：根目录 `npm start` 启动 3000 网页，Python 仍使用 3001。
两个独立进程不能同时监听同一地址的 3001 端口。`npm start` 的自动刷新仅用于开发；统一 3001 时提供的是上次编译后的网页。

打开前端，点击「语音配置」。页面预填了用户提供的 AppId、模型名、ASR 资源 ID、TTS 资源 ID、音色和大模型参数，填写 RTC AppKey 及火山引擎访问密钥即可；密钥不会返回浏览器。语音配置保存在 `server_python/.local/voice-config.json`，该文件不纳入版本控制。

项目通过 `2025-06-01` 版 StartVoiceChat 接入。每次通话都会生成新的 RTC RoomId、客户端 UserId、TaskId 和匹配的 RTC Token，启动和停止均由同一个服务端会话处理。
