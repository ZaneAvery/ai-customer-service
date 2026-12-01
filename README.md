# Lumi · AI 智能客服

基于 React、FastAPI 和火山引擎 RTC 的实时语音客服，结合 RAG 知识库与大语言模型，为教育咨询场景提供课程介绍、收费说明和试听流程解答。

项目以 **Lumi AI 课程顾问**为示例，支持语音交流、多轮上下文、流式回答和对话字幕。

## 功能特性

- **实时语音对话**：通过 RTC 接入语音识别与语音合成，支持通话、麦克风控制和打断。
- **知识库问答**：检索课程与服务资料，将相关内容作为模型回答依据。
- **多轮咨询**：结合对话历史理解年级、科目与班型等上下文。
- **流式回复**：通过 SSE 将模型输出交给 RTC 云端进行语音播报。
- **角色与业务约束**：配置客服人设、回答依据与业务范围，缺少资料时明确说明。
- **调试与观测**：提供独立的 RAG、LLM 调试接口，记录检索耗时、模型响应时间和 Token 用量。

## 界面预览

### 语音入口

![Lumi 语音客服首页](docs/images/01-home.png)

### 课程与收费咨询

![课程与收费咨询对话](docs/images/02-conversation.png)

### 业务范围与多轮对话

![业务范围与多轮对话](docs/images/03-context.png)

## 技术选型

| 层级 | 技术 | 用途 |
|---|---|---|
| 前端 | React 18、TypeScript | 客服界面与通话交互 |
| UI 与样式 | Arco Design、Less | 配置面板与界面样式 |
| 状态管理 | Redux Toolkit | 房间、设备与对话状态 |
| 实时通信 | 火山引擎 RTC Web SDK | 音频传输与通话控制 |
| 语音能力 | 火山引擎 ASR、TTS | 语音识别与语音合成 |
| 后端 | FastAPI、Uvicorn、Pydantic | API、请求校验与流式响应 |
| 大模型 | 火山方舟 Ark SDK、豆包模型 | 结合知识库与历史生成回答 |
| 知识检索 | 火山引擎知识库 API、HTTPX | 业务资料检索与异步请求 |
| 本地联调 | Ngrok | 将 RTC 回调转发到本地后台 |

## 系统架构

```mermaid
flowchart LR
    User[用户] <-->|实时音频| RTC[RTC 云端 · ASR / TTS]
    RTC -->|识别文本与对话历史| API[FastAPI 回调服务]
    API -->|检索问题| KB[业务知识库]
    KB -->|相关资料| API
    API -->|系统提示词 + 资料 + 历史| LLM[Ark 大模型]
    LLM -->|流式生成| API
    API -->|SSE 回答| RTC
```

## 项目结构

```text
ai-customer-service/
├── src/                    # React 前端与 RTC 交互
├── public/                 # 前端静态资源
├── rag_llm_server/         # 第二版：RAG + LLM 回调服务
│   ├── main.py             # 语音回调、代理与调试接口
│   ├── config.py           # 环境变量配置
│   ├── .env.example        # 配置示例
│   └── services/           # 知识检索、模型调用与语音配置
├── server_python/          # 基础语音服务与本地配置管理
├── Server/                 # 原始 Node.js 示例服务
└── docs/images/            # 项目截图
```

## 快速开始

以下以 **第二版 RAG 客服**为主。需要 Node.js、Python 3.13+，以及已开通的 RTC、语音、方舟模型和知识库服务。

### 1. 获取项目

```bash
git clone https://github.com/ZaneAvery/ai-customer-service.git
cd ai-customer-service
npm install
```

### 2. 保存语音配置

首次运行时，按[基础语音服务说明](server_python/README.md)启动配置服务，在页面的「语音配置」中填写 RTC 和语音服务参数并保存。

配置保存在本机 `server_python/.local/voice-config.json`。保存后停止基础语音服务，再启动下面的 RAG 后台；两者都使用 `3001` 端口。

### 3. 配置 RAG 后台

在 `rag_llm_server` 中将 `.env.example` 复制为 `.env`，填写以下参数：

| 参数 | 说明 |
|---|---|
| `VOLC_ACCESS_KEY` / `VOLC_SECRET_KEY` | 知识库请求的访问密钥 |
| `ARK_API_KEY` / `ARK_ENDPOINT_ID` | 方舟 API Key 与模型接入点 |
| `KB_COLLECTION_NAME` / `KB_PROJECT_NAME` | 知识库集合与项目名称 |
| `VOLC_ACCOUNT_ID` | 知识库请求的 V-Account-Id |
| `SERVER_URL` | RTC 可访问的公网回调根地址，不带 `/api/chat_callback` |

知识库内容需在云端准备。语音凭据由上一步保存的本地配置提供；密钥与本地配置不纳入版本控制。

### 4. 启动前端与后台

在项目根目录启动前端：

```bash
npm start
```

另开终端，安装依赖并启动 RAG 后台（可使用 Python 虚拟环境）：

```bash
cd rag_llm_server
python -m pip install -r requirements.txt
python -X utf8 -m uvicorn main:app --host 127.0.0.1 --port 3001
```

本地语音联调时，另开终端启动公网转发：

```bash
ngrok http 3001
```

将 Ngrok 的 HTTPS 地址填入 `.env` 的 `SERVER_URL`，重启 RAG 后台。打开 **<http://localhost:3000>** 开始通话。

## 调试接口

后台启动后访问 <http://127.0.0.1:3001/docs>，可独立验证检索与模型回答。

| 接口 | 作用 |
|---|---|
| `GET /debug/rag?query=问题` | 查看知识库检索结果 |
| `POST /debug/chat` | 调试 RAG + LLM 流式回答 |
| `POST /api/chat_callback` | 接收 RTC 云端回调并返回 SSE |

当前项目用于本地学习与功能演示；公网部署需补充用户鉴权、访问控制与回调鉴权。

## License

基于火山引擎 AIGC Demo，保留原项目版权声明，遵循 [BSD-3-Clause](LICENSE)。
