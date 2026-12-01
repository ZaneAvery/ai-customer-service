/**
 * Copyright 2025 Beijing Volcano Engine Technology Co., Ltd. All Rights Reserved.
 * SPDX-license-identifier: BSD-3-Clause
 */

import { useScene } from '@/lib/useCommon';
import style from './index.module.less';
import blinkFrame from '@/assets/img/xiaoding-blink.png';
import sprite from './sprite.module.less';

function AIChangeCard() {
  const { icon } = useScene();

  return (
    <div className={style.card}>
      <div className={`${style.avatar} ${sprite.animated}`}>
        <img className={sprite.openEyes} id="avatar-card" src={icon} alt="小精灵助手" />
        <img className={sprite.closedEyes} src={blinkFrame} alt="" aria-hidden="true" />
      </div>
      <div className={style.title}>您好，我是lumi，启航未来教育的 AI 课程顾问。</div>
    </div>
  );
}

export default AIChangeCard;
