"use strict";

document.addEventListener("DOMContentLoaded", () => {
  const TYPE_LABELS = {
    hold: "維持ミッション",
    black: "黒ボタン確定ミッション",
    auto_off: "自動消灯ミッション",
    steps_black: "複合（段階変化＋黒ボタン）",
    steps_hold: "複合（段階変化＋維持）",
    steps: "3段階連続ミッション"
  };

  // DOM要素
  const mqttBadge = document.getElementById("mqtt-status-badge");
  const modeText = document.getElementById("current-mode-text");
  const elapsedText = document.getElementById("elapsed-time-text");
  const gameLogBadge = document.getElementById("game-log-badge");
  const ledOffBtn = document.getElementById("led-off-btn");
  const resetBtn = document.getElementById("reset-game-btn");
  const startEasyBtn = document.getElementById("start-easy-btn");
  const startHardBtn = document.getElementById("start-hard-btn");
  const gamePlaySection = document.getElementById("game-play-section");

  // ハードモード蓋カバー案内バナー
  const hardCoverBanner = document.getElementById("hard-cover-banner");

  // ヒント1・ヒント2要素
  const toggleHint1Btn = document.getElementById("toggle-hint1-btn");
  const closeHint1Btn = document.getElementById("close-hint1-btn");
  const hint1Panel = document.getElementById("hint1-panel");
  const hint1ModeLead = document.getElementById("hint1-mode-lead");
  const hint1RolesList = document.getElementById("hint1-roles-list");
  const hint1TipText = document.getElementById("hint1-tip-text");

  const toggleHint2Btn = document.getElementById("toggle-hint2-btn");
  const closeHint2Btn = document.getElementById("close-hint2-btn");
  const hint2Panel = document.getElementById("hint2-panel");
  const hint2ButtonName = document.getElementById("hint2-button-name");
  const hint2EffectText = document.getElementById("hint2-effect-text");

  // ミッション表示要素
  const missionStepBadge = document.getElementById("mission-step-badge");
  const missionTypeBadge = document.getElementById("mission-type-badge");
  const missionTimerBadge = document.getElementById("mission-timer-badge");
  const currentMissionTitle = document.getElementById("current-mission-title");
  const currentMissionInstruction = document.getElementById("current-mission-instruction");
  const compositeStepsBox = document.getElementById("composite-steps-box");
  const progressLabelText = document.getElementById("progress-label-text");
  const progressValueText = document.getElementById("progress-value-text");
  const missionProgressFill = document.getElementById("mission-progress-fill");

  // 照度・メーター要素
  const currentLuxValue = document.getElementById("current-lux-value");
  const rangeJudgeBadge = document.getElementById("range-judge-badge");
  const targetRangeLabel = document.getElementById("target-range-label");
  const targetRangeValue = document.getElementById("target-range-value");
  const systemFeedbackText = document.getElementById("system-feedback-text");
  const meterTargetZone = document.getElementById("meter-target-zone");
  const meterCurrentMarker = document.getElementById("meter-current-marker");
  const meterMarkerTooltip = document.getElementById("meter-marker-tooltip");
  const meterScale =
    document.getElementById("meter-scale") ||
    document.querySelector(".meter-scale");

  // モーダル要素
  const resultModal = document.getElementById("result-modal");
  const resultTotalTime = document.getElementById("result-total-time");
  const resultMissionTimesList = document.getElementById("result-mission-times-list");
  const resultLogSavedNote = document.getElementById("result-log-saved-note");
  const closeModalBtn = document.getElementById("close-modal-btn");
  const playAgainBtn = document.getElementById("play-again-btn");

  let mqttClient = null;
  let lastStatus = "idle";
  let resultModalShownForRun = false;

  // ==========================================
  // 0. 学習ログバッジ更新（IoTLogger連携時）
  // ==========================================
  function refreshLogBadge() {
    if (!gameLogBadge || typeof IoTLogger === "undefined") {
      return;
    }
    const id = IoTLogger.getParticipantId() || "未登録";
    const rec = IoTLogger.ensureLogRecord();
    gameLogBadge.textContent = `ID: ${id} / 記録 ${rec.gameRuns.length}件`;
  }

  // ==========================================
  // 1. ミッション・照度・メーター位置へ自動スクロール
  // ==========================================
  function scrollToGamePlay() {
    if (!gamePlaySection) {
      return;
    }
    window.requestAnimationFrame(() => {
      gamePlaySection.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  // ==========================================
  // 2. ヒント1・ヒント2表示の切り替え
  // ==========================================
  function updateHint1Content(mode) {
    if (!hint1ModeLead || !hint1RolesList || !hint1TipText) {
      return;
    }

    if (mode === "hard") {
      hint1ModeLead.textContent =
        "【HARDモード】青・赤・黄・緑の4色ボタンには、以下の4つの効果がランダムに入っています（※黒ボタンは常に「目標達成の確定」です）。";
      hint1RolesList.innerHTML = `
        <li><strong>実行：</strong>現在の「向き」と「変化幅」で明るさを変える</li>
        <li><strong>向き反転：</strong>変化する方向を「上げ(+)」と「下げ(-)」で切り替える（押しただけでは照度は変わりません）</li>
        <li><strong>変化幅切替：</strong>1回あたりの変化量を「5%」と「10%」で切り替える（押しただけでは照度は変わりません）</li>
        <li><strong>明るさ反転：</strong>明るさを「100% - 現在の明るさ」に反転させる（暗いときは一気に明るくなります）</li>
      `;
      hint1TipText.textContent =
        "コツ：押しても照度が変わらないボタンが2つあります！それを押した後に「実行ボタン」を押して変化を確かめましょう。";
    } else {
      hint1ModeLead.textContent =
        "【EASYモード】青・赤・黄・緑の4色ボタンには、以下の4つの効果がランダムに入っています（※黒ボタンは常に「目標達成の確定」です）。";
      hint1RolesList.innerHTML = `
        <li><strong>上げる：</strong>明るさを +5% または +10% 上げる</li>
        <li><strong>下げる：</strong>明るさを -5% または -10% 下げる</li>
        <li><strong>変化幅切替：</strong>1回あたりの変化量を「5%」と「10%」で切り替える（押しただけでは照度は変わりません）</li>
        <li><strong>LED全消灯：</strong>明るさを一気に 0%（消灯）にする</li>
      `;
      hint1TipText.textContent =
        "コツ：まずは1回ずつボタンを押し、「上がるボタン」「下がるボタン」「全消灯ボタン」を声に出して共有しましょう！";
    }
  }

  if (toggleHint1Btn && hint1Panel) {
    toggleHint1Btn.addEventListener("click", () => {
      const isHidden = hint1Panel.hidden;
      hint1Panel.hidden = !isHidden;
      toggleHint1Btn.setAttribute("aria-expanded", String(isHidden));
    });
  }

  if (closeHint1Btn && hint1Panel && toggleHint1Btn) {
    closeHint1Btn.addEventListener("click", () => {
      hint1Panel.hidden = true;
      toggleHint1Btn.setAttribute("aria-expanded", "false");
    });
  }

  if (toggleHint2Btn && hint2Panel) {
    toggleHint2Btn.addEventListener("click", () => {
      const isHidden = hint2Panel.hidden;
      hint2Panel.hidden = !isHidden;
      toggleHint2Btn.setAttribute("aria-expanded", String(isHidden));
    });
  }

  if (closeHint2Btn && hint2Panel && toggleHint2Btn) {
    closeHint2Btn.addEventListener("click", () => {
      hint2Panel.hidden = true;
      toggleHint2Btn.setAttribute("aria-expanded", "false");
    });
  }

  // ==========================================
  // 3. MQTT接続とコマンド送信
  // ==========================================
  function setConnectionState(state, text) {
    if (!mqttBadge) {
      return;
    }
    mqttBadge.classList.remove("is-connecting", "is-connected", "is-disconnected");
    mqttBadge.classList.add(`is-${state}`);
    mqttBadge.textContent = text;
  }

  function connectMqtt() {
    if (typeof mqtt === "undefined" || typeof IOT_APP_CONFIG === "undefined") {
      setConnectionState("disconnected", "ライブラリ未読込");
      return;
    }

    const clientId =
      IOT_APP_CONFIG.mqtt.clientIdPrefix + Math.random().toString(16).slice(2, 10);

    setConnectionState("connecting", "MQTT接続中...");

    mqttClient = mqtt.connect(IOT_APP_CONFIG.mqtt.brokerUrl, {
      clientId,
      clean: true,
      connectTimeout: 8000,
      reconnectPeriod: 2000
    });

    mqttClient.on("connect", () => {
      setConnectionState("connected", "接続完了（Raspberry Pi待機）");
      mqttClient.subscribe(IOT_APP_CONFIG.mqtt.topicSensor);
    });

    mqttClient.on("reconnect", () => {
      setConnectionState("connecting", "再接続中...");
    });

    mqttClient.on("offline", () => {
      setConnectionState("disconnected", "オフライン");
    });

    mqttClient.on("error", () => {
      setConnectionState("disconnected", "通信エラー");
    });

    mqttClient.on("message", (_topic, payloadBuffer) => {
      try {
        const data = JSON.parse(payloadBuffer.toString("utf-8"));
        renderGameState(data);
      } catch (err) {
        console.error("JSON解析エラー:", err);
      }
    });
  }

  function sendCommand(payloadObj) {
    if (!mqttClient || !mqttClient.connected) {
      alert("まだMQTTブローカーに接続できていません。数秒待ってからもう一度押してください。");
      return;
    }
    mqttClient.publish(
      IOT_APP_CONFIG.mqtt.topicCommand,
      JSON.stringify(payloadObj)
    );
  }

  // ==========================================
  // 4. 照度メーター描画（モード別に最大値を自動切替）
  // ==========================================
  function getMeterMax(mode) {
    return mode === "hard" ? 600 : 1200;
  }

  function isInRange(lux, minLux, maxLux) {
    if (lux === null || lux === undefined || Number.isNaN(lux)) {
      return false;
    }
    if (minLux !== null && minLux !== undefined && lux < minLux) {
      return false;
    }
    if (maxLux !== null && maxLux !== undefined && lux > maxLux) {
      return false;
    }
    return true;
  }

  function formatRangeText(minLux, maxLux) {
    if (minLux !== null && minLux !== undefined && maxLux !== null && maxLux !== undefined) {
      return `${minLux} 〜 ${maxLux} lx`;
    }
    if (minLux !== null && minLux !== undefined) {
      return `${minLux} lx 以上`;
    }
    if (maxLux !== null && maxLux !== undefined) {
      return `${maxLux} lx 以下`;
    }
    return "--- 〜 --- lx";
  }

  function updateLuxMeter(lux, minLux, maxLux, mode) {
    const meterMax = getMeterMax(mode);

    if (meterScale) {
      const step = meterMax / 4;
      meterScale.innerHTML = `
        <span>0 lx</span>
        <span>${step} lx</span>
        <span>${step * 2} lx</span>
        <span>${step * 3} lx</span>
        <span>${meterMax} lx</span>
      `;
    }

    if (meterTargetZone) {
      if (minLux !== null || maxLux !== null) {
        const rawMin = minLux !== null && minLux !== undefined ? minLux : 0;
        const rawMax = maxLux !== null && maxLux !== undefined ? maxLux : meterMax;
        const effectiveMin = Math.max(0, Math.min(meterMax, rawMin));
        const effectiveMax = Math.max(effectiveMin, Math.min(meterMax, rawMax));

        const leftPct = (effectiveMin / meterMax) * 100;
        const widthPct = Math.max(2, ((effectiveMax - effectiveMin) / meterMax) * 100);
        meterTargetZone.style.left = `${leftPct}%`;
        meterTargetZone.style.width = `${Math.min(100 - leftPct, widthPct)}%`;
      } else {
        meterTargetZone.style.left = "0%";
        meterTargetZone.style.width = "0%";
      }
    }

    if (meterCurrentMarker && meterMarkerTooltip) {
      if (lux !== null && lux !== undefined) {
        const clamped = Math.max(0, Math.min(meterMax, lux));
        const posPct = (clamped / meterMax) * 100;
        meterCurrentMarker.style.left = `${posPct}%`;
        meterMarkerTooltip.textContent = `${lux.toFixed(1)} lx`;
      } else {
        meterCurrentMarker.style.left = "0%";
        meterMarkerTooltip.textContent = "--- lx";
      }
    }
  }

  // ==========================================
  // 5. ゲーム状態の画面反映
  // ==========================================
  function renderGameState(data) {
    const status = data.status || "idle";
    const mode = data.mode || null;
    const lux = typeof data.lux === "number" ? data.lux : null;
    const totalMissions = data.total_missions || 6;
    const mission = data.mission || null;

    if (status === "playing" && lastStatus !== "playing") {
      resultModalShownForRun = false;
      if (resultModal) {
        resultModal.hidden = true;
      }
    }
    lastStatus = status;

    updateHint1Content(mode);

    // ヒント2：直前に押したボタンと効果を表示
    if (hint2ButtonName && hint2EffectText) {
      if (data.last_pressed_button && data.last_pressed_effect) {
        hint2ButtonName.textContent = data.last_pressed_button;
        hint2EffectText.textContent = data.last_pressed_effect;
      } else {
        hint2ButtonName.textContent = "まだボタンが押されていません";
        hint2EffectText.textContent = "---";
      }
    }

    // ハードモード選択・プレイ中は星蓋カバー案内バナーを表示
    if (hardCoverBanner) {
      hardCoverBanner.hidden = mode !== "hard";
    }

    if (modeText) {
      if (mode === "easy") {
        modeText.textContent = "イージー（EASY）";
      } else if (mode === "hard") {
        modeText.textContent = "ハード（HARD）";
      } else {
        modeText.textContent = "未選択（待機中）";
      }
    }

    const elapsed = typeof data.total_elapsed === "number" ? data.total_elapsed : 0;
    if (elapsedText) {
      elapsedText.textContent = `${elapsed.toFixed(1)} 秒`;
    }
    if (currentLuxValue) {
      currentLuxValue.textContent = lux !== null ? lux.toFixed(1) : "---";
    }
    if (systemFeedbackText && data.feedback) {
      systemFeedbackText.textContent = data.feedback;
    }

    if (status === "idle" || !mission) {
      if (missionStepBadge) missionStepBadge.textContent = "STANDBY";
      if (missionTypeBadge) missionTypeBadge.textContent = "待機中";
      if (missionTimerBadge) missionTimerBadge.hidden = true;
      if (compositeStepsBox) compositeStepsBox.hidden = true;
      if (currentMissionTitle) {
        currentMissionTitle.textContent = "難易度を選択してスタートしてください";
      }
      if (currentMissionInstruction) {
        currentMissionInstruction.textContent =
          "上の「イージーで開始」または「ハードで開始」を押すと、第1問が始まります。";
      }
      if (progressLabelText) progressLabelText.textContent = "達成条件の進捗";
      if (progressValueText) progressValueText.textContent = "待機中";
      if (missionProgressFill) missionProgressFill.style.width = "0%";
      if (targetRangeLabel) targetRangeLabel.textContent = "現在の目標範囲";
      if (targetRangeValue) targetRangeValue.textContent = "--- 〜 --- lx";
      if (rangeJudgeBadge) {
        rangeJudgeBadge.className = "range-judge is-waiting";
        rangeJudgeBadge.textContent = "ゲーム開始待ち";
      }
      updateLuxMeter(lux, null, null, mode);
      return;
    }

    if (missionStepBadge) {
      missionStepBadge.textContent = `MISSION ${mission.id} / ${totalMissions}`;
    }
    if (missionTypeBadge) {
      missionTypeBadge.textContent = TYPE_LABELS[mission.type] || "ミッション";
    }
    if (currentMissionTitle) {
      currentMissionTitle.textContent = mission.title;
    }
    if (currentMissionInstruction) {
      currentMissionInstruction.textContent = mission.instruction;
    }

    if (missionTimerBadge) {
      if (typeof mission.remaining_sec === "number") {
        missionTimerBadge.hidden = false;
        missionTimerBadge.textContent = `⏱ 残り ${mission.remaining_sec.toFixed(1)} 秒`;
      } else {
        missionTimerBadge.hidden = true;
      }
    }

    if (compositeStepsBox && targetRangeLabel) {
      if (Array.isArray(mission.step_items) && mission.step_items.length > 0) {
        compositeStepsBox.hidden = false;
        compositeStepsBox.innerHTML = mission.step_items
          .map((item) => {
            if (item.done) {
              return `<span class="step-chip is-done">✓ ${item.label}</span>`;
            }
            if (item.active) {
              return `<span class="step-chip is-active">▶ ${item.label}</span>`;
            }
            return `<span class="step-chip">${item.label}</span>`;
          })
          .join("<span>→</span>");
        targetRangeLabel.textContent = "今達成すべき目標範囲";
      } else {
        compositeStepsBox.hidden = true;
        targetRangeLabel.textContent = "現在の目標範囲";
      }
    }

    const activeMin = mission.min_lux;
    const activeMax = mission.max_lux;
    if (targetRangeValue) {
      targetRangeValue.textContent = formatRangeText(activeMin, activeMax);
    }
    updateLuxMeter(lux, activeMin, activeMax, mode);

    if (rangeJudgeBadge) {
      if (isInRange(lux, activeMin, activeMax)) {
        rangeJudgeBadge.className = "range-judge is-in-range";
        rangeJudgeBadge.textContent = "✓ 目標範囲内！";
      } else {
        rangeJudgeBadge.className = "range-judge is-out-range";
        rangeJudgeBadge.textContent = "目標範囲へ調整しよう";
      }
    }

    const mType = mission.type;
    if (mType === "hold") {
      const reqSec = mission.hold_sec || 3.0;
      const curSec = Math.min(reqSec, mission.hold_elapsed || 0);
      if (progressLabelText) progressLabelText.textContent = "維持時間";
      if (progressValueText) {
        progressValueText.textContent = `${curSec.toFixed(1)} / ${reqSec.toFixed(1)} 秒`;
      }
      if (missionProgressFill) {
        missionProgressFill.style.width = `${(curSec / reqSec) * 100}%`;
      }
    } else if (mType === "black") {
      const reqCnt = mission.required_count || 1;
      const curCnt = Math.min(reqCnt, mission.black_count || 0);
      if (progressLabelText) progressLabelText.textContent = "黒ボタン確定回数";
      if (progressValueText) {
        progressValueText.textContent = `${curCnt} / ${reqCnt} 回`;
      }
      if (missionProgressFill) {
        missionProgressFill.style.width = `${(curCnt / reqCnt) * 100}%`;
      }
    } else if (mType === "auto_off") {
      const inRange = isInRange(lux, activeMin, activeMax);
      if (progressLabelText) progressLabelText.textContent = "自動消灯条件";
      if (progressValueText) {
        progressValueText.textContent = inRange ? "到達！自動消灯中..." : "範囲到達待ち";
      }
      if (missionProgressFill) {
        missionProgressFill.style.width = inRange ? "100%" : "0%";
      }
    } else if (mType === "steps_black") {
      const totalStages = mission.step_items ? mission.step_items.length : 3;
      const doneStages = Math.min(totalStages - 1, mission.sub_step_index || 0);
      const reqCnt = mission.required_count || 1;
      const curCnt = Math.min(reqCnt, mission.black_count || 0);
      if (progressLabelText) {
        progressLabelText.textContent = "複合ミッション進捗（ステップ＋黒ボタン）";
      }
      if (progressValueText) {
        progressValueText.textContent = `ステップ ${doneStages}/${totalStages - 1} 完了 ｜ 黒ボタン ${curCnt}/${reqCnt} 回`;
      }
      if (missionProgressFill) {
        const pct = ((doneStages + curCnt / reqCnt) / totalStages) * 100;
        missionProgressFill.style.width = `${Math.min(100, pct)}%`;
      }
    } else if (mType === "steps_hold") {
      const totalStages = mission.step_items ? mission.step_items.length : 3;
      const doneStages = Math.min(totalStages - 1, mission.sub_step_index || 0);
      const reqSec = mission.hold_sec || 2.0;
      const curSec = Math.min(reqSec, mission.hold_elapsed || 0);
      if (progressLabelText) {
        progressLabelText.textContent = "複合ミッション進捗（ステップ＋維持秒数）";
      }
      if (progressValueText) {
        progressValueText.textContent = `ステップ ${doneStages}/${totalStages - 1} 完了 ｜ 維持 ${curSec.toFixed(1)}/${reqSec.toFixed(1)} 秒`;
      }
      if (missionProgressFill) {
        const pct = ((doneStages + curSec / reqSec) / totalStages) * 100;
        missionProgressFill.style.width = `${Math.min(100, pct)}%`;
      }
    }

    if (status === "cleared" && !resultModalShownForRun) {
      resultModalShownForRun = true;
      openResultModal(data);
    }
  }

  function openResultModal(data) {
    if (!resultModal) {
      return;
    }

    const totalSec = typeof data.total_elapsed === "number" ? data.total_elapsed : 0;
    if (resultTotalTime) {
      resultTotalTime.textContent = `${totalSec.toFixed(2)} 秒`;
    }

    const times = Array.isArray(data.mission_times) ? data.mission_times : [];
    if (resultMissionTimesList) {
      resultMissionTimesList.innerHTML = "";
      for (let i = 0; i < 6; i += 1) {
        const li = document.createElement("li");
        const secText = typeof times[i] === "number" ? `${times[i].toFixed(2)} 秒` : "未達成";
        li.textContent = `第${i + 1}問：${secText}`;
        resultMissionTimesList.appendChild(li);
      }
    }

    if (typeof IoTLogger !== "undefined") {
      const modeLabel = data.mode === "hard" ? "ハード" : "イージー";
      const rec = IoTLogger.recordGameRun({
        mode: modeLabel,
        role: modeLabel === "イージー" ? "1回目（イージー）" : "2回目（ハード）",
        status: "CLEAR",
        totalElapsed: totalSec,
        missionTimes: times,
        buttonRoles: Array.isArray(data.button_roles) ? data.button_roles : []
      });
      refreshLogBadge();
      if (resultLogSavedNote) {
        resultLogSavedNote.textContent = `✓ ID「${rec.participantId}」の学習ログに自動記録しました（計 ${rec.gameRuns.length} 回目）`;
      }
    }

    resultModal.hidden = false;
  }

  // ==========================================
  // 6. ボタン操作イベント登録
  // ==========================================
  if (startEasyBtn) {
    startEasyBtn.addEventListener("click", () => {
      if (hardCoverBanner) hardCoverBanner.hidden = true;
      sendCommand({ action: "start", mode: "easy" });
      scrollToGamePlay();
    });
  }

  if (startHardBtn) {
    startHardBtn.addEventListener("click", () => {
      if (hardCoverBanner) hardCoverBanner.hidden = false;
      sendCommand({ action: "start", mode: "hard" });
      scrollToGamePlay();
    });
  }

  if (ledOffBtn) {
    ledOffBtn.addEventListener("click", () => {
      if (hardCoverBanner) hardCoverBanner.hidden = true;
      sendCommand({ action: "led_off" });
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      if (hardCoverBanner) hardCoverBanner.hidden = true;
      sendCommand({ action: "reset" });
    });
  }

  if (closeModalBtn && resultModal) {
    closeModalBtn.addEventListener("click", () => {
      resultModal.hidden = true;
    });
  }

  if (playAgainBtn && resultModal) {
    playAgainBtn.addEventListener("click", () => {
      resultModal.hidden = true;
      if (hardCoverBanner) hardCoverBanner.hidden = true;
      sendCommand({ action: "led_off" });
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  refreshLogBadge();
  updateLuxMeter(null, null, null, null);
  connectMqtt();
});
