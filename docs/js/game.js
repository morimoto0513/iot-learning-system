"use strict";

document.addEventListener("DOMContentLoaded", () => {
  const METER_MAX_LUX = 600;

  const MISSION_TITLES = {
    easy: [
      "第1問：明るさを維持しよう",
      "第2問：黒ボタンで確定しよう",
      "第3問：自動消灯を体験しよう",
      "第4問：狙った明るさで連打",
      "第5問：高い明るさをキープ",
      "第6問：3段階連続チャレンジ"
    ],
    hard: [
      "第1問：声の指示で維持しよう",
      "第2問：連携して黒ボタン3回",
      "第3問：暗闇への変化を体験",
      "第4問：ピンポイント確定",
      "第5問：微調整でキープ",
      "第6問：総動員3段階ミッション"
    ]
  };

  const BUTTON_COLORS = ["青ボタン", "赤ボタン", "黄ボタン", "緑ボタン"];
  const ROLE_LABELS = {
    up: "明るさを上げる（+5% / +10%）",
    down: "明るさを下げる（-5% / -10%）",
    toggle_step: "変化幅の切替（5% ⇔ 10%）",
    turn_off: "LED全消灯（0%）",
    execute: "実行（現在の向き・幅で変更）",
    toggle_dir: "向き反転（上げ ⇔ 下げ）",
    invert_brightness: "明るさ反転（100% - 現在値）"
  };

  const TYPE_LABELS = {
    hold: "維持ミッション",
    black: "黒ボタン確定ミッション",
    auto_off: "自動消灯ミッション",
    steps: "3段階連続ミッション"
  };

  const mqttBadge = document.getElementById("mqtt-status-badge");
  const modeText = document.getElementById("current-mode-text");
  const elapsedText = document.getElementById("elapsed-time-text");
  const gameLogBadge = document.getElementById("game-log-badge");
  const resetBtn = document.getElementById("reset-game-btn");
  const startEasyBtn = document.getElementById("start-easy-btn");
  const startHardBtn = document.getElementById("start-hard-btn");

  const prevMissionTitle = document.getElementById("prev-mission-title");
  const nextMissionTitle = document.getElementById("next-mission-title");
  const missionStepBadge = document.getElementById("mission-step-badge");
  const missionTypeBadge = document.getElementById("mission-type-badge");
  const currentMissionTitle = document.getElementById("current-mission-title");
  const currentMissionInstruction = document.getElementById("current-mission-instruction");
  const progressLabelText = document.getElementById("progress-label-text");
  const progressValueText = document.getElementById("progress-value-text");
  const missionProgressFill = document.getElementById("mission-progress-fill");

  const currentLuxValue = document.getElementById("current-lux-value");
  const rangeJudgeBadge = document.getElementById("range-judge-badge");
  const targetRangeValue = document.getElementById("target-range-value");
  const systemFeedbackText = document.getElementById("system-feedback-text");

  const meterTargetZone = document.getElementById("meter-target-zone");
  const meterCurrentMarker = document.getElementById("meter-current-marker");
  const meterMarkerTooltip = document.getElementById("meter-marker-tooltip");

  const resultModal = document.getElementById("result-modal");
  const resultStatusTag = document.getElementById("result-status-tag");
  const resultModalTitle = document.getElementById("result-modal-title");
  const resultModalSubtitle = document.getElementById("result-modal-subtitle");
  const resultTotalTime = document.getElementById("result-total-time");
  const resultMissionTimesList = document.getElementById("result-mission-times-list");
  const resultRolesArea = document.getElementById("result-roles-area");
  const resultRolesList = document.getElementById("result-roles-list");
  const resultLogSavedNote = document.getElementById("result-log-saved-note");
  const closeModalBtn = document.getElementById("close-modal-btn");
  const playAgainBtn = document.getElementById("play-again-btn");

  const mockEnableBtn = document.getElementById("mock-enable-btn");
  const mockLuxSlider = document.getElementById("mock-lux-slider");
  const mockLuxLabel = document.getElementById("mock-lux-label");
  const mockBlackBtn = document.getElementById("mock-black-btn");

  let mqttClient = null;
  let lastStatus = "idle";
  let resultModalShownForRun = false;

  let mockEnabled = false;
  let mockState = {
    status: "idle",
    mode: "easy",
    lux: 100,
    missionIndex: 0,
    holdElapsed: 0,
    blackCount: 0,
    subStepIndex: 0,
    startTime: 0,
    missionStartTime: 0,
    missionTimes: []
  };
  let mockTimer = null;

  function refreshLogBadge() {
    if (!gameLogBadge || typeof IoTLogger === "undefined") {
      return;
    }
    const id = IoTLogger.getParticipantId() || "未登録";
    const rec = IoTLogger.ensureLogRecord();
    gameLogBadge.textContent = `ID: ${id} / 記録 ${rec.gameRuns.length}件`;
  }

  function setConnectionState(state, text) {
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
      reconnectPeriod: 3000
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
      if (mockEnabled) {
        return;
      }
      try {
        const data = JSON.parse(payloadBuffer.toString("utf-8"));
        renderGameState(data);
      } catch (err) {
        console.error("JSON解析エラー:", err);
      }
    });
  }

  function sendCommand(payloadObj) {
    if (mockEnabled) {
      handleMockCommand(payloadObj);
      return;
    }

    if (!mqttClient || !mqttClient.connected) {
      alert("まだMQTTブローカーに接続できていません。数秒待つか、実機なし動作確認ツールをお試しください。");
      return;
    }

    mqttClient.publish(
      IOT_APP_CONFIG.mqtt.topicCommand,
      JSON.stringify(payloadObj)
    );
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

  function updateLuxMeter(lux, minLux, maxLux) {
    if (minLux !== null || maxLux !== null) {
      const effectiveMin = minLux !== null && minLux !== undefined ? Math.max(0, minLux) : 0;
      const effectiveMax = maxLux !== null && maxLux !== undefined ? Math.min(METER_MAX_LUX, maxLux) : METER_MAX_LUX;
      const leftPct = (effectiveMin / METER_MAX_LUX) * 100;
      const widthPct = Math.max(2, ((effectiveMax - effectiveMin) / METER_MAX_LUX) * 100);
      meterTargetZone.style.left = `${leftPct}%`;
      meterTargetZone.style.width = `${widthPct}%`;
    } else {
      meterTargetZone.style.left = "0%";
      meterTargetZone.style.width = "0%";
    }

    if (lux !== null && lux !== undefined) {
      const clamped = Math.max(0, Math.min(METER_MAX_LUX, lux));
      const posPct = (clamped / METER_MAX_LUX) * 100;
      meterCurrentMarker.style.left = `${posPct}%`;
      meterMarkerTooltip.textContent = `${lux.toFixed(1)} lx`;
    } else {
      meterCurrentMarker.style.left = "0%";
      meterMarkerTooltip.textContent = "--- lx";
    }
  }

  function renderGameState(data) {
    const status = data.status || "idle";
    const mode = data.mode;
    const lux = typeof data.lux === "number" ? data.lux : null;
    const mIdx = typeof data.mission_index === "number" ? data.mission_index : 0;
    const totalMissions = data.total_missions || 6;
    const mission = data.mission || null;

    if (status === "playing" && lastStatus !== "playing") {
      resultModalShownForRun = false;
      closeResultModal();
    }
    lastStatus = status;

    if (mode === "easy") {
      modeText.textContent = "イージー";
    } else if (mode === "hard") {
      modeText.textContent = "ハード";
    } else {
      modeText.textContent = "未選択（待機中）";
    }

    const elapsed = typeof data.total_elapsed === "number" ? data.total_elapsed : 0;
    elapsedText.textContent = `${elapsed.toFixed(1)} 秒`;
    currentLuxValue.textContent = lux !== null ? lux.toFixed(1) : "---";

    if (data.feedback) {
      systemFeedbackText.textContent = data.feedback;
    }

    if (status === "idle" || !mission) {
      prevMissionTitle.textContent = "なし";
      nextMissionTitle.textContent = "難易度を選択すると開始します";
      missionStepBadge.textContent = "STANDBY";
      missionTypeBadge.textContent = "待機中";
      currentMissionTitle.textContent = "難易度を選択してスタートしてください";
      currentMissionInstruction.textContent =
        "上の「イージーで開始」または「ハードで開始」を押すと、第1問が始まります。";
      progressLabelText.textContent = "達成条件の進捗";
      progressValueText.textContent = "待機中";
      missionProgressFill.style.width = "0%";
      targetRangeValue.textContent = "--- 〜 --- lx";
      rangeJudgeBadge.className = "range-judge is-waiting";
      rangeJudgeBadge.textContent = "ゲーム開始待ち";
      updateLuxMeter(lux, null, null);
      return;
    }

    const titleList = MISSION_TITLES[mode] || [];
    prevMissionTitle.textContent =
      mIdx > 0 ? titleList[mIdx - 1] || `第${mIdx}問` : "なし（最初の問題です）";
    nextMissionTitle.textContent =
      mIdx + 1 < totalMissions
        ? titleList[mIdx + 1] || `第${mIdx + 2}問`
        : "なし（これが最終問題です！）";

    missionStepBadge.textContent = `MISSION ${mission.id} / ${totalMissions}`;
    missionTypeBadge.textContent = TYPE_LABELS[mission.type] || "ミッション";
    currentMissionTitle.textContent = mission.title;
    currentMissionInstruction.textContent = mission.instruction;

    let activeMin = mission.min_lux;
    let activeMax = mission.max_lux;
    if (mission.type === "steps" && Array.isArray(mission.steps)) {
      const subIdx = Math.min(mission.sub_step_index || 0, mission.steps.length - 1);
      const currentStep = mission.steps[subIdx];
      activeMin = currentStep.min_lux;
      activeMax = currentStep.max_lux;
    }

    targetRangeValue.textContent = formatRangeText(activeMin, activeMax);
    updateLuxMeter(lux, activeMin, activeMax);

    if (isInRange(lux, activeMin, activeMax)) {
      rangeJudgeBadge.className = "range-judge is-in-range";
      rangeJudgeBadge.textContent = "✓ 目標範囲内！";
    } else {
      rangeJudgeBadge.className = "range-judge is-out-range";
      rangeJudgeBadge.textContent = "目標範囲へ調整しよう";
    }

    if (mission.type === "hold") {
      const reqSec = mission.hold_sec || 3.0;
      const curSec = Math.min(reqSec, mission.hold_elapsed || 0);
      const pct = (curSec / reqSec) * 100;
      progressLabelText.textContent = "維持時間";
      progressValueText.textContent = `${curSec.toFixed(1)} / ${reqSec.toFixed(1)} 秒`;
      missionProgressFill.style.width = `${pct}%`;
    } else if (mission.type === "black") {
      const reqCnt = mission.required_count || 1;
      const curCnt = Math.min(reqCnt, mission.black_count || 0);
      const pct = (curCnt / reqCnt) * 100;
      progressLabelText.textContent = "黒ボタン確定回数";
      progressValueText.textContent = `${curCnt} / ${reqCnt} 回`;
      missionProgressFill.style.width = `${pct}%`;
    } else if (mission.type === "auto_off") {
      const inRange = isInRange(lux, activeMin, activeMax);
      progressLabelText.textContent = "自動消灯条件";
      progressValueText.textContent = inRange ? "到達！自動消灯中..." : "範囲到達待ち";
      missionProgressFill.style.width = inRange ? "100%" : "0%";
    } else if (mission.type === "steps" && Array.isArray(mission.steps)) {
      const totalSteps = mission.steps.length;
      const curStep = Math.min(totalSteps, mission.sub_step_index || 0);
      const pct = (curStep / totalSteps) * 100;
      progressLabelText.textContent = "連続ステップ進捗";
      progressValueText.textContent = `${curStep} / ${totalSteps} 段階達成`;
      missionProgressFill.style.width = `${pct}%`;
    }

    if ((status === "cleared" || status === "timeout") && !resultModalShownForRun) {
      resultModalShownForRun = true;
      openResultModal(data);
    }
  }

  function openResultModal(data) {
    const isTimeout = data.status === "timeout";
    const modeLabel = data.mode === "hard" ? "ハード" : "イージー";

    resultStatusTag.textContent = isTimeout ? "TIME LIMIT" : "ALL MISSIONS CLEARED";
    resultStatusTag.classList.toggle("is-timeout", isTimeout);
    resultModalTitle.textContent = isTimeout ? "TIME UP" : "CLEAR!";
    resultModalSubtitle.textContent = isTimeout
      ? "制限時間に達しました。もう一度挑戦してみましょう！"
      : "おめでとうございます！全6問のミッションを達成しました！";

    const totalSec = typeof data.total_elapsed === "number" ? data.total_elapsed : 0;
    resultTotalTime.textContent = `${totalSec.toFixed(2)} 秒`;

    resultMissionTimesList.innerHTML = "";
    const times = Array.isArray(data.mission_times) ? data.mission_times : [];
    for (let i = 0; i < 6; i += 1) {
      const li = document.createElement("li");
      const secText = typeof times[i] === "number" ? `${times[i].toFixed(2)} 秒` : "未達成";
      li.textContent = `第${i + 1}問：${secText}`;
      resultMissionTimesList.appendChild(li);
    }

    resultRolesList.innerHTML = "";
    const roles = Array.isArray(data.button_roles) ? data.button_roles : [];
    const roleDescriptions = [];
    if (roles.length === 4) {
      resultRolesArea.hidden = false;
      roles.forEach((roleKey, idx) => {
        const li = document.createElement("li");
        const colorName = BUTTON_COLORS[idx] || `ボタン${idx + 1}`;
        const roleName = ROLE_LABELS[roleKey] || roleKey;
        const label = `${colorName}：${roleName}`;
        li.textContent = label;
        roleDescriptions.push(label);
        resultRolesList.appendChild(li);
      });
    } else {
      resultRolesArea.hidden = true;
    }

    // 学習ログへ自動保存
    if (typeof IoTLogger !== "undefined") {
      const rec = IoTLogger.recordGameRun({
        mode: modeLabel,
        role: modeLabel === "イージー" ? "1回目（イージー）" : "2回目（ハード）",
        status: isTimeout ? "TIME UP" : "CLEAR",
        totalElapsed: totalSec,
        missionTimes: times,
        buttonRoles: roleDescriptions
      });
      refreshLogBadge();
      if (resultLogSavedNote) {
        resultLogSavedNote.textContent = `✓ ID「${rec.participantId}」の学習ログに自動記録しました（計 ${rec.gameRuns.length} 回目）`;
      }
    }

    resultModal.hidden = false;
  }

  function closeResultModal() {
    resultModal.hidden = true;
  }

  startEasyBtn.addEventListener("click", () => {
    sendCommand({ action: "start", mode: "easy" });
  });

  startHardBtn.addEventListener("click", () => {
    sendCommand({ action: "start", mode: "hard" });
  });

  resetBtn.addEventListener("click", () => {
    sendCommand({ action: "reset" });
  });

  closeModalBtn.addEventListener("click", () => {
    closeResultModal();
  });

  playAgainBtn.addEventListener("click", () => {
    closeResultModal();
    sendCommand({ action: "reset" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  // シミュレーター（そのまま維持）
  const MOCK_MISSIONS = {
    easy: [
      { id: 1, type: "hold", title: "第1問：明るさを維持しよう", instruction: "150 〜 250 lx の範囲にして 3秒間 維持しよう", min_lux: 150, max_lux: 250, hold_sec: 3.0 },
      { id: 2, type: "black", title: "第2問：黒ボタンで確定しよう", instruction: "300 〜 420 lx の範囲にして 黒ボタンを1回 押そう", min_lux: 300, max_lux: 420, required_count: 1 },
      { id: 3, type: "auto_off", title: "第3問：自動消灯を体験しよう", instruction: "80 〜 140 lx の範囲にすると自動でLEDが消灯します", min_lux: 80, max_lux: 140 },
      { id: 4, type: "black", title: "第4問：狙った明るさで連打", instruction: "220 〜 320 lx の範囲にして 黒ボタンを3回 押そう", min_lux: 220, max_lux: 320, required_count: 3 },
      { id: 5, type: "hold", title: "第5問：高い明るさをキープ", instruction: "400 〜 520 lx の範囲にして 3秒間 維持しよう", min_lux: 400, max_lux: 520, hold_sec: 3.0 },
      { id: 6, type: "steps", title: "第6問：3段階連続チャレンジ", instruction: "① 350 lx以上 → ② 120 lx以下 → ③ 250 lx以上 の順に達成しよう", steps: [{ min_lux: 350, max_lux: null }, { min_lux: null, max_lux: 120 }, { min_lux: 250, max_lux: null }] }
    ],
    hard: [
      { id: 1, type: "hold", title: "第1問：声の指示で維持しよう", instruction: "220 〜 320 lx の範囲にして 3秒間 維持しよう", min_lux: 220, max_lux: 320, hold_sec: 3.0 },
      { id: 2, type: "black", title: "第2問：連携して黒ボタン3回", instruction: "430 〜 530 lx の範囲にして 黒ボタンを3回 押そう", min_lux: 430, max_lux: 530, required_count: 3 },
      { id: 3, type: "auto_off", title: "第3問：暗闇への変化を体験", instruction: "100 〜 180 lx の範囲にするとLEDが自動消灯します", min_lux: 100, max_lux: 180 },
      { id: 4, type: "black", title: "第4問：ピンポイント確定", instruction: "330 〜 410 lx の範囲にして 黒ボタンを1回 押そう", min_lux: 330, max_lux: 410, required_count: 1 },
      { id: 5, type: "hold", title: "第5問：微調整でキープ", instruction: "60 〜 130 lx の範囲にして 3秒間 維持しよう", min_lux: 60, max_lux: 130, hold_sec: 3.0 },
      { id: 6, type: "steps", title: "第6問：総動員3段階ミッション", instruction: "① 400 lx以上 → ② 150 lx以下 → ③ 300 lx以上 の順に達成しよう", steps: [{ min_lux: 400, max_lux: null }, { min_lux: null, max_lux: 150 }, { min_lux: 300, max_lux: null }] }
    ]
  };

  function advanceMockMission() {
    const now = performance.now();
    const sec = Number(((now - mockState.missionStartTime) / 1000).toFixed(2));
    mockState.missionTimes.push(sec);
    mockState.missionIndex += 1;
    mockState.holdElapsed = 0;
    mockState.blackCount = 0;
    mockState.subStepIndex = 0;
    mockState.missionStartTime = now;

    if (mockState.missionIndex >= 6) {
      mockState.status = "cleared";
    }
  }

  function handleMockCommand(cmd) {
    if (cmd.action === "start") {
      const now = performance.now();
      mockState = {
        status: "playing",
        mode: cmd.mode || "easy",
        lux: Number(mockLuxSlider.value),
        missionIndex: 0,
        holdElapsed: 0,
        blackCount: 0,
        subStepIndex: 0,
        startTime: now,
        missionStartTime: now,
        missionTimes: []
      };
    } else if (cmd.action === "reset") {
      mockState.status = "idle";
      mockState.mode = null;
    }
    emitMockPayload();
  }

  function emitMockPayload() {
    if (!mockEnabled) {
      return;
    }

    const now = performance.now();
    const missions = MOCK_MISSIONS[mockState.mode] || [];
    const m = missions[mockState.missionIndex] || null;
    const lux = Number(mockLuxSlider.value);

    if (mockState.status === "playing" && m) {
      if (m.type === "hold") {
        if (isInRange(lux, m.min_lux, m.max_lux)) {
          mockState.holdElapsed = Number((mockState.holdElapsed + 0.2).toFixed(2));
          if (mockState.holdElapsed >= m.hold_sec) {
            advanceMockMission();
          }
        } else {
          mockState.holdElapsed = 0;
        }
      } else if (m.type === "auto_off") {
        if (isInRange(lux, m.min_lux, m.max_lux)) {
          mockLuxSlider.value = "5";
          mockLuxLabel.textContent = "5";
          advanceMockMission();
        }
      } else if (m.type === "steps") {
        const st = m.steps[mockState.subStepIndex];
        if (st && isInRange(lux, st.min_lux, st.max_lux)) {
          mockState.subStepIndex += 1;
          if (mockState.subStepIndex >= m.steps.length) {
            advanceMockMission();
          }
        }
      }
    }

    const totalElapsed =
      mockState.status === "idle"
        ? 0
        : Number(((now - mockState.startTime) / 1000).toFixed(2));

    const curM = (MOCK_MISSIONS[mockState.mode] || [])[mockState.missionIndex] || null;

    renderGameState({
      status: mockState.status,
      mode: mockState.mode,
      lux: Number(mockLuxSlider.value),
      mission_index: mockState.missionIndex,
      total_missions: 6,
      mission: curM
        ? {
            ...curM,
            hold_elapsed: mockState.holdElapsed,
            black_count: mockState.blackCount,
            sub_step_index: mockState.subStepIndex
          }
        : null,
      total_elapsed: totalElapsed,
      mission_times: mockState.missionTimes,
      feedback: mockState.status === "playing" ? "シミュレーション動作中" : "待機中",
      button_roles:
        mockState.status === "cleared"
          ? mockState.mode === "hard"
            ? ["execute", "toggle_dir", "toggle_step", "invert_brightness"]
            : ["up", "down", "toggle_step", "turn_off"]
          : []
    });
  }

  mockEnableBtn.addEventListener("click", () => {
    mockEnabled = !mockEnabled;
    mockLuxSlider.disabled = !mockEnabled;
    mockBlackBtn.disabled = !mockEnabled;

    if (mockEnabled) {
      mockEnableBtn.textContent = "シミュレーションモードOFF";
      setConnectionState("connected", "シミュレーション動作中");
      mockTimer = window.setInterval(emitMockPayload, 200);
      emitMockPayload();
    } else {
      mockEnableBtn.textContent = "シミュレーションモードON";
      if (mockTimer) {
        window.clearInterval(mockTimer);
      }
      connectMqtt();
    }
  });

  mockLuxSlider.addEventListener("input", () => {
    mockLuxLabel.textContent = mockLuxSlider.value;
    emitMockPayload();
  });

  mockBlackBtn.addEventListener("click", () => {
    if (!mockEnabled || mockState.status !== "playing") {
      return;
    }
    const m = (MOCK_MISSIONS[mockState.mode] || [])[mockState.missionIndex];
    const lux = Number(mockLuxSlider.value);
    if (m && m.type === "black" && isInRange(lux, m.min_lux, m.max_lux)) {
      mockState.blackCount += 1;
      if (mockState.blackCount >= m.required_count) {
        advanceMockMission();
      }
      emitMockPayload();
    }
  });

  refreshLogBadge();
  connectMqtt();
});
