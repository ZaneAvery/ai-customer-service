# Lumi · AI 智能客服

面向教育咨询场景的实时语音客服，结合 RTC、RAG 知识库与大模型，支持课程介绍、收费咨询和多轮对话。

**技术栈：** React · TypeScript · FastAPI · 火山引擎 RTC · Ark · RAG

## 界面预览

### 语音入口

![Lumi 语音客服首页](docs/images/01-home.png)

### 课程与收费咨询

![课程与收费咨询对话](docs/images/02-conversation.png)

### 业务范围与上下文对话

![业务范围与多轮对话](docs/images/03-context.png)

## 运行第二版（RAG）

安装前端依赖后，在项目根目录启动前端：

```bash
npm install
npm start
```

另开终端启动后台（Python 3.13+）：

```bash
cd rag_llm_server
python -m pip install -r requirements.txt
python -X utf8 -m uvicorn main:app --host 127.0.0.1 --port 3001
```

将 `.env.example` 复制为 `.env` 并填入配置。语音凭据需先通过[语音配置服务](server_python/README.md)保存，切换第二版前停止该服务；RTC 公网回调地址配置在 `SERVER_URL`，本地联调可用 `ngrok http 3001`。

打开 <http://localhost:3000> 开始使用。

## License

基于火山引擎 AIGC Demo，遵循 [BSD-3-Clause](LICENSE)。
