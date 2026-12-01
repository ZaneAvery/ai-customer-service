import { AIGC_PROXY_HOST } from '@/config';

export interface VoiceConfig {
  name: string;
  welcomeMessage: string;
  prompt: string;
  appId: string;
  appKey: string;
  accessKeyId: string;
  secretKey: string;
  llmMode: 'builtin' | 'custom';
  modelName: string;
  llmApiKey: string;
  thinkingType: string;
  prefill: boolean;
  historyLength: number;
  temperature: number;
  topP: number;
  maxTokens: number;
  asrMode: 'builtin' | 'custom';
  asrAppId: string;
  asrAccessToken: string;
  asrResourceId: string;
  asrStreamMode: number;
  vadSilenceTime: number;
  ttsMode: 'builtin' | 'custom';
  ttsAppId: string;
  ttsAccessToken: string;
  ttsResourceId: string;
  voiceType: string;
  speechRate: number;
  loudnessRate: number;
  pitch: number;
  visionEnabled: boolean;
  subtitleEnabled: boolean;
  subtitleMode: number;
  stateCallbackEnabled: boolean;
  callbackUrl: string;
  callbackSignature: string;
}

export interface VoiceConfigState {
  config: VoiceConfig;
  secrets: Partial<Record<keyof VoiceConfig, boolean>>;
  ready: boolean;
  missing: string[];
}

async function request(action: string, body: object): Promise<VoiceConfigState> {
  let response: Response;
  try {
    response = await fetch(`${AIGC_PROXY_HOST}/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('无法连接语音配置服务。启动 Python 版服务后再试：cd server_python，再执行 uvicorn main:app --host 0.0.0.0 --port 3001。');
  }
  const result = await response.json().catch(() => null);
  if (!response.ok || result?.ResponseMetadata?.Error || !result?.Result) {
    throw new Error(result?.ResponseMetadata?.Error?.Message || result?.detail || '语音配置请求失败，请检查 Python 服务是否已启动。');
  }
  return result.Result;
}

export const getVoiceConfig = () => request('getVoiceConfig', {});
export const saveVoiceConfig = (config: VoiceConfig) => request('saveVoiceConfig', { config });
