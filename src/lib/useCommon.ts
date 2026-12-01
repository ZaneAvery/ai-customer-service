/**
 * Copyright 2025 Beijing Volcano Engine Technology Co., Ltd. All Rights Reserved.
 * SPDX-license-identifier: BSD-3-Clause
 */

import { useEffect, useState, useRef } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import VERTC, { MediaType } from '@volcengine/rtc';
import { Message, Modal } from '@arco-design/web-react';
import RtcClient from '@/lib/RtcClient';
import Apis from '@/app/index';
import {
  clearCurrentMsg,
  clearHistoryMsg,
  localJoinRoom,
  localLeaveRoom,
  updateAIGCState,
  updateLocalUser,
  updateConnecting,
  updateRTCConfig,
  updateSceneConfig,
  RTCConfig,
  SceneConfig,
} from '@/store/slices/room';

import useRtcListeners from '@/lib/listenerHooks';
import store, { RootState } from '@/store';

import {
  updateMediaInputs,
  updateSelectedDevice,
  setDevicePermissions,
} from '@/store/slices/device';
import logger from '@/utils/logger';
import assistantAvatar from '@/assets/img/xiaoding-avatar.png';

export const ABORT_VISIBILITY_CHANGE = 'abortVisibilityChange';
export interface FormProps {
  username: string;
  roomId: string;
  publishAudio: boolean;
}

export const useScene = () => {
  const { scene, sceneConfigMap } = useSelector((state: RootState) => state.room);
  return { ...(sceneConfigMap[scene] || {}), icon: assistantAvatar };
}

export const useRTC = () => {
  const { scene, rtcConfigMap } = useSelector((state: RootState) => state.room);
  return rtcConfigMap[scene] || {};
}

export const useDeviceState = () => {
  const dispatch = useDispatch();
  const room = useSelector((state: RootState) => state.room);
  const localUser = room.localUser;
  const isAudioPublished = localUser.publishAudio;
  const isVideoPublished = localUser.publishVideo;
  const isScreenPublished = localUser.publishScreen;
  const queryDevices = async (type: MediaType) => {
    const mediaDevices = await RtcClient.getDevices({
      audio: type === MediaType.AUDIO,
      video: type === MediaType.VIDEO,
    });
    if (type === MediaType.AUDIO) {
      dispatch(
        updateMediaInputs({
          audioInputs: mediaDevices.audioInputs,
        })
      );
      dispatch(
        updateSelectedDevice({
          selectedMicrophone: mediaDevices.audioInputs[0]?.deviceId,
        })
      );
    } else {
      dispatch(
        updateMediaInputs({
          videoInputs: mediaDevices.videoInputs,
        })
      );
      dispatch(
        updateSelectedDevice({
          selectedCamera: mediaDevices.videoInputs[0]?.deviceId,
        })
      );
    }
    return mediaDevices;
  };

  const switchMic = async (controlPublish = true) => {
    if (controlPublish) {
      await (!isAudioPublished
        ? RtcClient.publishStream(MediaType.AUDIO)
        : RtcClient.unpublishStream(MediaType.AUDIO));
    }
    queryDevices(MediaType.AUDIO);
    await (!isAudioPublished ? RtcClient.startAudioCapture() : RtcClient.stopAudioCapture());
    dispatch(
      updateLocalUser({
        publishAudio: !isAudioPublished,
      })
    );
  };

  const switchCamera = async (controlPublish = true) => {
    if (controlPublish) {
      await (!isVideoPublished
        ? RtcClient.publishStream(MediaType.VIDEO)
        : RtcClient.unpublishStream(MediaType.VIDEO));
    }
    queryDevices(MediaType.VIDEO);
    await (!isVideoPublished ? RtcClient.startVideoCapture() : RtcClient.stopVideoCapture());
    dispatch(
      updateLocalUser({
        publishVideo: !isVideoPublished,
      })
    );
  };

  const switchScreenCapture = async (controlPublish = true) => {
    try {
      !isScreenPublished
        ? sessionStorage.setItem(ABORT_VISIBILITY_CHANGE, 'true')
        : sessionStorage.removeItem(ABORT_VISIBILITY_CHANGE);
      if (controlPublish) {
        await (!isScreenPublished
          ? RtcClient.publishScreenStream(MediaType.VIDEO)
          : RtcClient.unpublishScreenStream(MediaType.VIDEO));
      }
      await (!isScreenPublished ? RtcClient.startScreenCapture() : RtcClient.stopScreenCapture());
      dispatch(
        updateLocalUser({
          publishScreen: !isScreenPublished,
        })
      );
    } catch {
      console.warn('Not Authorized.');
    }
    sessionStorage.removeItem(ABORT_VISIBILITY_CHANGE);
    return false;
  };

  return {
    isAudioPublished,
    isVideoPublished,
    isScreenPublished,
    switchMic,
    switchCamera,
    switchScreenCapture,
  };
};

export const useGetDevicePermission = () => {
  const [permission, setPermission] = useState<{
    audio: boolean;
  }>();

  const dispatch = useDispatch();

  useEffect(() => {
    (async () => {
      const permission = await RtcClient.checkPermission();
      dispatch(setDevicePermissions(permission));
      setPermission(permission);
    })();
  }, [dispatch]);
  return permission;
};

export const useJoin = (): [
  boolean,
  () => Promise<void | boolean>
] => {
  const devicePermissions = useSelector((state: RootState) => state.device.devicePermissions);
  const room = useSelector((state: RootState) => state.room);

  const dispatch = useDispatch();

  const { id } = useScene();
  const { switchMic } = useDeviceState();
  const joining = room.isConnecting;
  const joinLock = useRef(false);
  const listeners = useRtcListeners();

  async function disPatchJoin(): Promise<boolean | undefined> {
    if (joinLock.current || store.getState().room.isConnecting || store.getState().room.isJoined) {
      return;
    }
    if (!id) {
      Message.warning('请先完成语音配置，再开始通话。');
      return false;
    }
    joinLock.current = true;
    dispatch(updateConnecting(true));

    try {
      if (!(await VERTC.isSupported())) {
        Modal.error({
          title: '不支持 RTC',
          content: '您的浏览器可能不支持 RTC 功能，请尝试更换浏览器或升级浏览器后再重试。',
        });
        return false;
      }
      // Each call receives a new server session, room and short-lived RTC token.
      const { scenes } = await Apis.Basic.getScenes() as {
        scenes: { rtc: RTCConfig; scene: SceneConfig }[];
      };
      const selected = scenes?.find((item) => item.scene.id === id);
      if (!selected?.rtc?.AppId || !selected.rtc.Token) {
        throw new Error('当前语音配置不可用，请打开“语音配置”补全信息并保存。');
      }
      dispatch(updateSceneConfig(Object.fromEntries(scenes.map((item) => [item.scene.id, item.scene]))));
      dispatch(updateRTCConfig(Object.fromEntries(scenes.map((item) => [item.scene.id, item.rtc]))));
      RtcClient.basicInfo = {
        app_id: selected.rtc.AppId,
        room_id: selected.rtc.RoomId,
        user_id: selected.rtc.UserId,
        token: selected.rtc.Token,
        session_id: selected.rtc.SessionId,
      };
      await RtcClient.createEngine();
      RtcClient.addEventListeners(listeners);
      await RtcClient.joinRoom();
      const mediaDevices = await RtcClient.getDevices({ audio: true, video: false });
      dispatch(updateSelectedDevice({ selectedMicrophone: mediaDevices.audioInputs[0]?.deviceId }));
      dispatch(updateMediaInputs(mediaDevices));
      if (devicePermissions.audio) {
        try {
          await switchMic();
        } catch {
          Message.warning('麦克风未开启，可在通话中授权后手动开启。');
        }
      }
      await RtcClient.startAgent(id);
      dispatch(updateAIGCState({ isAIGCEnable: true }));
      dispatch(localJoinRoom({
        roomId: selected.rtc.RoomId,
        user: { username: selected.rtc.UserId, userId: selected.rtc.UserId },
      }));
      return true;
    } catch (error) {
      await Promise.allSettled([RtcClient.stopAgent(id), RtcClient.leaveRoom()]);
      dispatch(localLeaveRoom());
      dispatch(clearCurrentMsg());
      dispatch(updateAIGCState({ isAIGCEnable: false }));
      Message.error(error instanceof Error ? error.message : '连接失败，请检查语音配置后重试。');
      return false;
    } finally {
      joinLock.current = false;
      dispatch(updateConnecting(false));
    }
  }

  return [joining, disPatchJoin];
};

export const useLeave = () => {
  const dispatch = useDispatch();
  const { id } = useScene();
  const idRef = useRef(id);
  idRef.current = id;

  return async function () {
    // Do not tear down the engine while the initial connection is in flight.
    if (store.getState().room.isConnecting) return;
    if (RtcClient.engine) {
      await Promise.allSettled([
        RtcClient.stopAudioCapture(),
        RtcClient.stopScreenCapture(),
        RtcClient.stopVideoCapture(),
      ]);
    }
    try {
      await RtcClient.stopAgent(idRef.current);
    } catch {
      Message.warning('云端通话结束请求失败，请检查网络；本地麦克风已关闭。');
    } finally {
      try {
        await RtcClient.leaveRoom();
      } catch {
        logger.debug('RTC room cleanup completed after a leave error');
      }
      dispatch(clearHistoryMsg());
      dispatch(clearCurrentMsg());
      dispatch(localLeaveRoom());
      dispatch(updateAIGCState({ isAIGCEnable: false }));
    }
  };
};
