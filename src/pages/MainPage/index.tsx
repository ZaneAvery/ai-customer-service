import { IconSettings } from '@arco-design/web-react/icon';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Alert, Button, Spin, Drawer, Tooltip } from '@arco-design/web-react';
import Header from '@/components/Header';
import VoiceConfigPanel from '@/components/VoiceConfigPanel';
import ResizeWrapper from '@/components/ResizeWrapper';
import Menu from './Menu';
import { useIsMobile } from '@/utils/utils';
import Apis from '@/app/index';
import MainArea from './MainArea';
import { ABORT_VISIBILITY_CHANGE, useLeave } from '@/lib/useCommon';
import {
  RTCConfig,
  SceneConfig,
  updateRTCConfig,
  updateScene,
  updateSceneConfig,
} from '@/store/slices/room';
import styles from './index.module.less';
import store, { RootState } from '@/store';

export default function MainPage() {
  const leaveRoom = useLeave();
  const dispatch = useDispatch();
  const isMobile = useIsMobile();
  const { isJoined, isConnecting, sceneConfigMap, scene } = useSelector(
    (state: RootState) => state.room
  );
  const [configVisible, setConfigVisible] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);
  const leaveRef = useRef(leaveRoom);
  leaveRef.current = leaveRoom;
  const getScenes = useCallback(
    async (preferredScene?: string) => {
      setLoading(true);
      setError('');
      try {
        const result = (await Apis.Basic.getScenes()) as {
          scenes: { rtc: RTCConfig; scene: SceneConfig }[];
          warnings?: string[];
        };
        const scenes = result.scenes || [];
        const currentScene = preferredScene || store.getState().room.scene;
        dispatch(
          updateScene(
            scenes.find((item) => item.scene.id === currentScene)?.scene.id ||
              scenes[0]?.scene.id ||
              ''
          )
        );
        dispatch(
          updateSceneConfig(Object.fromEntries(scenes.map((item) => [item.scene.id, item.scene])))
        );
        dispatch(
          updateRTCConfig(Object.fromEntries(scenes.map((item) => [item.scene.id, item.rtc])))
        );
        setWarnings((result.warnings || []).filter((warning) => typeof warning === 'string'));
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : '无法连接语音服务，请确认服务端已启动。');
      } finally {
        setLoading(false);
      }
    },
    [dispatch]
  );
  useEffect(() => {
    void getScenes();
    document.title = 'Lumi';
    const isOriginalDemo = window.location.host.startsWith('localhost');
    const handler = () => {
      if (document.visibilityState === 'hidden' && !sessionStorage.getItem(ABORT_VISIBILITY_CHANGE))
        void leaveRef.current();
    };
    if (!isOriginalDemo) document.addEventListener('visibilitychange', handler);
    return () => {
      if (!isOriginalDemo) document.removeEventListener('visibilitychange', handler);
    };
  }, [getScenes]);
  return (
    <ResizeWrapper className={styles.container}>
      <Header>
        <Tooltip content="设置与关于">
          <Button
            className={styles.settingsButton}
            shape="circle"
            aria-label="设置与关于"
            aria-expanded={settingsVisible}
            icon={<IconSettings />}
            onClick={() => setSettingsVisible(true)}
          />
        </Tooltip>
      </Header>
      <div className={styles.main} style={{ padding: isMobile ? '' : '24px' }}>
        <div className={`${styles.mainArea} ${isMobile ? styles.isMobile : ''}`}>
          {loading ? (
            <div className={styles.status}>
              <Spin tip="正在读取语音配置…" />
            </div>
          ) : error ? (
            <div className={styles.status}>
              <Alert type="error" title="语音服务连接失败" content={error} />
              <Button type="primary" onClick={() => void getScenes()}>
                重新连接
              </Button>
              <Button onClick={() => setConfigVisible(true)}>查看语音配置</Button>
            </div>
          ) : !Object.keys(sceneConfigMap).length ? (
            <div className={styles.status}>
              <h2>连接你的语音智能体</h2>
              <p>填写火山引擎 RTC 凭证，配置模型、音色和欢迎语后，即可开始通话。</p>
              <Button type="primary" onClick={() => setConfigVisible(true)}>
                配置语音
              </Button>
              {warnings.length > 0 && <Alert type="warning" content={warnings.join('；')} />}
            </div>
          ) : (
            <>
              {!!warnings.length && (
                <Alert className={styles.warning} type="warning" content={warnings.join('；')} />
              )}
              <MainArea />
            </>
          )}
        </div>
      </div>
      <Drawer
        title="设置与关于"
        visible={settingsVisible}
        width={isMobile ? '100%' : 360}
        footer={null}
        onCancel={() => setSettingsVisible(false)}
      >
        <div className={styles.settingsContent}>
          {Object.keys(sceneConfigMap).length > 0 && (
            <label className={styles.assistantSetting}>
              <span>AI 助手</span>
              <select
                aria-label="选择助手"
                value={scene}
                disabled={isJoined || isConnecting}
                onChange={(event) => dispatch(updateScene(event.target.value))}
              >
                {Object.values(sceneConfigMap).map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <Button
            long
            disabled={isJoined || isConnecting}
            onClick={() => {
              setSettingsVisible(false);
              setConfigVisible(true);
            }}
          >
            语音配置
          </Button>
          {(isJoined || isConnecting) && (
            <p className={styles.settingsHint}>结束通话后可修改语音配置</p>
          )}
          <Menu />
          <nav className={styles.settingsLinks} aria-label="帮助与协议">
            <a
              href="https://www.volcengine.com/docs/6348/68916"
              target="_blank"
              rel="noopener noreferrer"
            >
              免责声明 ↗
            </a>
            <a
              href="https://www.volcengine.com/docs/6348/68918"
              target="_blank"
              rel="noopener noreferrer"
            >
              隐私政策 ↗
            </a>
            <a
              href="https://www.volcengine.com/docs/6348/128955"
              target="_blank"
              rel="noopener noreferrer"
            >
              用户协议 ↗
            </a>
            <a
              href="https://www.volcengine.com/product/veRTC/ConversationalAI"
              target="_blank"
              rel="noopener noreferrer"
            >
              官网链接 ↗
            </a>
            <a
              href="https://www.volcengine.com/contact/product?t=%E5%AF%B9%E8%AF%9D%E5%BC%8Fai&source=%E4%BA%A7%E5%93%81%E5%92%A8%E8%AF%A2"
              target="_blank"
              rel="noopener noreferrer"
            >
              联系我们 ↗
            </a>
          </nav>
          <p className={styles.settingsHint}>Powered by 豆包大模型和火山引擎视频云 RTC</p>
        </div>
      </Drawer>
      <VoiceConfigPanel
        visible={configVisible}
        onClose={() => setConfigVisible(false)}
        onSaved={() => getScenes('VoiceAssistant')}
      />
    </ResizeWrapper>
  );
}
