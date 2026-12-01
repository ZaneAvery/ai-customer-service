import { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Drawer,
  Input,
  InputNumber,
  Message,
  Select,
  Spin,
  Switch,
  Tabs,
  Tag,
} from '@arco-design/web-react';
import { getVoiceConfig, saveVoiceConfig, VoiceConfig, VoiceConfigState } from '@/app/voiceConfig';
import styles from './index.module.less';

interface Props {
  visible: boolean;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

const missingLabels: Record<string, string> = {
  appId: 'RTC AppId',
  appKey: 'RTC AppKey',
  accessKeyId: '火山引擎 AK',
  secretKey: '火山引擎 SK',
  modelName: 'LLM ModelName',
  llmApiKey: '方舟 API Key',
  asrAppId: 'ASR AppId',
  asrAccessToken: 'ASR Access Token',
  ttsAppId: 'TTS AppId',
  ttsAccessToken: 'TTS Access Token',
  voiceType: 'TTS 合成音色',
  ttsResourceId: 'TTS 资源 ID',
};

export default function VoiceConfigPanel({ visible, onClose, onSaved }: Props) {
  const [state, setState] = useState<VoiceConfigState>();
  const [config, setConfig] = useState<VoiceConfig>();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);
  const [tab, setTab] = useState('basic');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const result = await getVoiceConfig();
      setState(result);
      setConfig(result.config);
      setDirty(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (visible) {
      setConfig(undefined);
      setState(undefined);
      setTab('basic');
      load();
    } else {
      // Credentials entered in the form live only for this editing session.
      setConfig(undefined);
      setState(undefined);
    }
  }, [visible]);

  const update = <K extends keyof VoiceConfig>(key: K, value: VoiceConfig[K]) => {
    setConfig((current) => current && { ...current, [key]: value });
    setDirty(true);
  };

  const save = async () => {
    if (!config) return;
    setSaving(true);
    setError('');
    try {
      const result = await saveVoiceConfig(config);
      setState(result);
      setConfig(result.config);
      setDirty(false);
      await onSaved();
      Message.success(
        result.ready ? '配置已保存，可返回页面开始通话' : '草稿已保存，请补全缺少的配置'
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const text = (
    key: keyof VoiceConfig,
    label: string,
    placeholder = '',
    secret = false,
    hint = ''
  ) => {
    const Control = secret ? Input.Password : Input;
    return (
      <div className={styles.field} key={key}>
        <label htmlFor={`voice-${key}`}>
          {label}
          {secret && state?.secrets[key] && (
            <Tag size="small" color="green">
              已配置
            </Tag>
          )}
        </label>
        <Control
          id={`voice-${key}`}
          value={String(config?.[key] ?? '')}
          onChange={(value) => update(key, value)}
          placeholder={
            secret && state?.secrets[key] ? '已保存，留空保留原值；输入新值可替换' : placeholder
          }
          autoComplete={secret ? 'new-password' : 'off'}
        />
        {hint && <p className={styles.hint}>{hint}</p>}
      </div>
    );
  };

  const toggle = (key: keyof VoiceConfig, label: string, hint?: string) => (
    <div className={styles.toggle}>
      <div>
        <label htmlFor={`voice-${key}`}>{label}</label>
        {hint && <p className={styles.hint}>{hint}</p>}
      </div>
      <Switch
        id={`voice-${key}`}
        checked={Boolean(config?.[key])}
        onChange={(value) => update(key, value)}
      />
    </div>
  );

  const number = (
    key: keyof VoiceConfig,
    label: string,
    min: number,
    max: number,
    step: number
  ) => (
    <div className={styles.field} key={key}>
      <label htmlFor={`voice-${key}`}>{label}</label>
      <InputNumber
        id={`voice-${key}`}
        min={min}
        max={max}
        step={step}
        value={Number(config?.[key] ?? 0)}
        onChange={(value) => update(key, Number(value))}
      />
    </div>
  );

  const mode = (key: 'llmMode' | 'asrMode' | 'ttsMode', label: string) => (
    <div className={styles.field}>
      <label htmlFor={`voice-${key}`}>{label}</label>
      <Select id={`voice-${key}`} value={config?.[key]} onChange={(value) => update(key, value)}>
        <Select.Option value="builtin">使用内置模型</Select.Option>
        <Select.Option value="custom">使用自定义开通的服务</Select.Option>
      </Select>
    </div>
  );

  return (
    <Drawer
      visible={visible}
      width="min(680px, 100vw)"
      title="语音配置"
      onCancel={() => !saving && onClose()}
      maskClosable={false}
      footer={
        <div className={styles.footer}>
          <span>{dirty ? '有未保存的修改' : '保存后在下一次通话生效'}</span>
          <Button disabled={saving} onClick={onClose}>
            关闭
          </Button>
          <Button type="primary" loading={saving} disabled={!config || loading} onClick={save}>
            保存配置
          </Button>
        </div>
      }
    >
      <div className={styles.panel}>
        <p className={styles.intro}>
          将火山引擎的语音识别、方舟大模型和语音合成接入当前项目。ModelName、ASR/TTS
          资源和音色已按你提供的控制台配置预填。
        </p>
        <div className={styles.links}>
          <a href="https://console.volcengine.com/rtc/aigc" target="_blank" rel="noreferrer">
            AI 音视频控制台 ↗
          </a>
          <a
            href="https://console.volcengine.com/rtc/aigc/listRTC"
            target="_blank"
            rel="noreferrer"
          >
            RTC 应用 ↗
          </a>
          <a href="https://console.volcengine.com/iam/keymanage/" target="_blank" rel="noreferrer">
            访问密钥 ↗
          </a>
        </div>
        {error && (
          <Alert
            type="error"
            content={error}
            action={!config ? <Button onClick={load}>重试</Button> : undefined}
          />
        )}
        {loading && (
          <div className={styles.loading}>
            <Spin />
          </div>
        )}
        {config && state && (
          <fieldset disabled={saving} className={styles.form}>
            <Alert
              type={state.ready ? 'success' : 'info'}
              title={state.ready ? '必填配置已齐全' : '尚未完成配置'}
              content={
                state.ready
                  ? '实际可用性将在开始通话时由火山引擎验证。'
                  : `还需填写：${state.missing
                      .map((field) => missingLabels[field] || field)
                      .join('、')}。可先保存草稿。`
              }
            />
            <Tabs activeTab={tab} onChange={setTab}>
              <Tabs.TabPane key="basic" title="基础配置">
                {text('name', '智能体名称', '可爱玩偶')}
                <h3>RTC 与账号</h3>
                <p className={styles.hint}>
                  内置模型也需要 RTC 应用和火山引擎访问密钥，用于启动通话。
                </p>
                {text('appId', 'RTC AppId', '复制 RTC 应用的 AppId')}
                {text('appKey', 'RTC AppKey', '复制同一 RTC 应用的 AppKey', true)}
                {text('accessKeyId', 'Access Key ID（AK）', '火山引擎账号的 Access Key ID', true)}
                {text(
                  'secretKey',
                  'Secret Access Key（SK）',
                  '与 AK 对应的 Secret Access Key',
                  true
                )}
                <h3>角色设定</h3>
                <div className={styles.field}>
                  <label htmlFor="voice-prompt">Prompt</label>
                  <Input.TextArea
                    id="voice-prompt"
                    value={config.prompt}
                    onChange={(value) => update('prompt', value)}
                    autoSize={{ minRows: 7, maxRows: 16 }}
                  />
                </div>
                {text('welcomeMessage', '欢迎语 WelcomeMessage', '你好，lumi')}
                <p className={styles.hint}>
                  密钥保存在当前 Python 服务端，不写入浏览器本地存储；再次打开仅显示是否已配置。
                </p>
              </Tabs.TabPane>
              <Tabs.TabPane key="models" title="模型与语音">
                <h3>大模型（LLM）</h3>
                {mode('llmMode', '方舟接入方式')}
                {text(
                  'modelName',
                  config.llmMode === 'builtin' ? 'ModelName' : 'Model ID / Endpoint ID',
                  '从控制台复制已选择的模型标识',
                  false,
                  config.llmMode === 'builtin'
                    ? '内置模型使用控制台显示的完整 ModelName，请勿填写模型中文简称。'
                    : '填写已开通模型的 Model ID 或 ep- 开头的接入点 ID。'
                )}
                {config.llmMode === 'custom' &&
                  text('llmApiKey', '方舟 API Key', '有权访问此模型的 API Key', true)}
                {toggle('visionEnabled', '视觉理解', '仅对支持视觉的模型开启。')}
                <details className={styles.advanced}>
                  <summary>LLM 高级参数</summary>
                  <div className={styles.field}>
                    <label htmlFor="voice-thinkingType">ThinkingType</label>
                    <Select
                      id="voice-thinkingType"
                      value={config.thinkingType}
                      onChange={(value) => update('thinkingType', value)}
                    >
                      <Select.Option value="disabled">关闭深度思考</Select.Option>
                      <Select.Option value="enabled">开启深度思考</Select.Option>
                    </Select>
                  </div>
                  {toggle('prefill', 'Prefill')}
                  {number('historyLength', 'HistoryLength', 0, 50, 1)}
                  {number('temperature', 'Temperature', 0, 2, 0.1)}
                  {number('topP', 'TopP', 0, 1, 0.1)}
                  {number('maxTokens', 'MaxTokens', 1, 32768, 1)}
                </details>
                <h3>语音识别（ASR）</h3>
                {mode('asrMode', '豆包流式语音识别鉴权')}
                {config.asrMode === 'custom' && (
                  <>
                    {text('asrAppId', 'ASR AppId', '豆包语音应用 AppId')}
                    {text('asrAccessToken', 'ASR Access Token', '豆包语音访问令牌', true)}
                  </>
                )}
                {text('asrResourceId', 'ASR 资源 ID', '使用对应已开通服务的资源 ID')}
                <div className={styles.field}>
                  <label htmlFor="voice-asrStreamMode">语音识别模式</label>
                  <Select
                    id="voice-asrStreamMode"
                    value={config.asrStreamMode}
                    onChange={(value) => update('asrStreamMode', value)}
                  >
                    <Select.Option value={0}>流式输入，流式输出</Select.Option>
                    <Select.Option value={1}>流式输入，非流式输出</Select.Option>
                    <Select.Option value={2}>双向流式优化版</Select.Option>
                  </Select>
                </div>
                {number('vadSilenceTime', 'SilenceTime（毫秒）', 100, 5000, 50)}
                <h3>语音合成（TTS）</h3>
                {mode('ttsMode', '豆包双向流式语音合成鉴权')}
                {config.ttsMode === 'custom' && (
                  <>
                    {text('ttsAppId', 'TTS AppId', '豆包语音应用 AppId')}
                    {text('ttsAccessToken', 'TTS Access Token', '豆包语音访问令牌', true)}
                  </>
                )}
                {text('ttsResourceId', 'TTS 资源 ID', '例如 seed-tts-2.0')}
                {text(
                  'voiceType',
                  '合成音色 ID',
                  '从控制台复制所选音色的 ID',
                  false,
                  '音色需要与所选 TTS 资源匹配；声音复刻请填写已授权的复刻音色 ID。'
                )}
                <details className={styles.advanced}>
                  <summary>TTS 高级参数</summary>
                  {number('speechRate', '语速 speech_rate', -50, 100, 1)}
                  {number('loudnessRate', '音量 loudness_rate', -50, 100, 1)}
                  {number('pitch', '音调 pitch', -12, 12, 1)}
                </details>
              </Tabs.TabPane>
              <Tabs.TabPane key="callbacks" title="字幕与回调">
                {toggle('subtitleEnabled', '客户端字幕', '开启后可在通话中查看对话内容。')}
                {config.subtitleEnabled && (
                  <div className={styles.field}>
                    <label htmlFor="voice-subtitleMode">字幕模式</label>
                    <Select
                      id="voice-subtitleMode"
                      value={config.subtitleMode}
                      onChange={(value) => update('subtitleMode', value)}
                    >
                      <Select.Option value={0}>对齐时间戳（句子级）</Select.Option>
                      <Select.Option value={1}>快速字幕</Select.Option>
                    </Select>
                    <p className={styles.hint}>
                      当前 Web 客户端支持以上两种字幕。音帧级对齐需要额外的播放同步处理。
                    </p>
                  </div>
                )}
                {toggle(
                  'stateCallbackEnabled',
                  '智能体状态回调',
                  '接收聆听中、思考中、说话中等状态。'
                )}
                <h3>服务端回调（可选）</h3>
                <p className={styles.hint}>
                  仅在你已有公网回调接收服务时填写；本项目的客户端字幕不需要这些参数。
                </p>
                {text('callbackUrl', 'ServerMessageURLForRTS', 'https://你的域名/回调路径')}
                {text(
                  'callbackSignature',
                  'ServerMessageSignatureForRTS',
                  '回调接收服务使用的鉴权签名',
                  true
                )}
              </Tabs.TabPane>
            </Tabs>
          </fieldset>
        )}
      </div>
    </Drawer>
  );
}
