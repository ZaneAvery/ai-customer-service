import { useEffect, useRef } from 'react';
import { useSelector } from 'react-redux';
import { Message } from '@arco-design/web-react';
import { RootState } from '@/store';
import { useDeviceState, useLeave, useScene } from '@/lib/useCommon';
import blink from '@/assets/img/xiaoding-blink.png';
import sprite from '@/components/AiChangeCard/sprite.module.less';
import styles from './voice.module.less';

export default function VoiceRoom() {
  const room = useSelector((state: RootState) => state.room);
  const { icon, botName } = useScene();
  const { isAudioPublished, switchMic } = useDeviceState();
  const leave = useLeave();
  const list = useRef<HTMLDivElement>(null);
  // Use the subtitle sequence as well: custom agents may not send THINKING events.
  const latestMessage = [...room.msgHistory]
    .reverse()
    .find(
      (message) =>
        message.value.trim() &&
        (message.user === room.localUser.userId ||
          message.user === botName ||
          message.user.includes('voiceChat_'))
    );
  const waitingForReply =
    latestMessage?.user === room.localUser.userId && !latestMessage?.isInterrupted;
  const showThinking = Boolean(waitingForReply);

  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [room.msgHistory, showThinking]);
  const status = room.isAITalking
    ? 'lumi正在说话'
    : showThinking
    ? '正在等待回复'
    : !isAudioPublished
    ? '麦克风已关闭'
    : '通话已连接 · 可以说话';
  return (
    <div className={styles.room}>
      <p className={styles.status} role="status">
        <i />
        {status}
      </p>
      <div className={styles.hero}>
        <div className={styles.wanderer}>
          <button
            type="button"
            className={`${styles.avatar} ${sprite.animated}`}
            aria-label="让lumi跳一下"
            onClick={(event) => {
              if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
              event.currentTarget.animate(
                [
                  { transform: 'translateY(0) scale(1)' },
                  { transform: 'translateY(-55px) rotate(-12deg) scale(1.12)', offset: 0.45 },
                  { transform: 'translateY(0) scale(1)' },
                ],
                { duration: 650, easing: 'ease-in-out' }
              );
            }}
          >
            <img className={sprite.openEyes} src={icon} alt="lumi" />
            <img className={sprite.closedEyes} src={blink} alt="" aria-hidden="true" />
          </button>
        </div>
      </div>
      <div
        ref={list}
        className={styles.messages}
        role="log"
        aria-label="对话字幕"
        aria-live="polite"
      >
        {!room.isShowSubtitle ? (
          <p className={styles.empty}>字幕已关闭，可在右上角设置中开启</p>
        ) : !room.msgHistory.length ? (
          <p className={styles.empty}>还没有收到字幕，试着说声“你好”吧。</p>
        ) : (
          room.msgHistory.map((m, i) => {
            const mine = m.user === room.localUser.userId;
            if (!mine && m.user !== botName && !m.user.includes('voiceChat_')) return null;
            return (
              <div key={i} className={`${styles.row} ${mine ? styles.mine : ''}`}>
                {!mine && <img src={icon} alt="" />}
                <div className={styles.bubble}>
                  <p>{m.value}</p>
                  {m.isInterrupted && <small>已打断</small>}
                </div>
              </div>
            );
          })
        )}
        {room.isShowSubtitle && showThinking && (
          <div className={styles.row}>
            <img src={icon} alt="" />
            <div className={`${styles.bubble} ${styles.thinking}`} role="status">
              <span>正在等待回复</span>
              <span className={styles.thinkingDots} aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            </div>
          </div>
        )}
      </div>
      <div className={styles.dock}>
        <button
          onClick={() => void switchMic().catch(() => Message.error('无法切换麦克风，请检查权限'))}
          aria-label={isAudioPublished ? '关闭麦克风' : '开启麦克风'}
          aria-pressed={isAudioPublished}
          title={isAudioPublished ? '关闭麦克风' : '开启麦克风'}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            aria-hidden="true"
          >
            <rect x="9" y="3" width="6" height="12" rx="3" />
            <path d="M6 11v1a6 6 0 0012 0v-1M12 18v3m-3 0h6" />
            {!isAudioPublished && <path d="M3 3l18 18" />}
          </svg>
        </button>
        <button
          className={styles.end}
          onClick={() => void leave()}
          aria-label="结束通话"
          title="结束通话"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden="true"
          >
            <path
              d="M3 14c0-6 18-6 18 0v3h-5v-4M8 13v4H3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>
      <p className={styles.hint}>AI 回答仅供参考</p>
    </div>
  );
}
