"use strict";

document.addEventListener("DOMContentLoaded", () => {
  const TYPE_LABELS = {
    hold: "維持ミッション",
    black: "黒ボタン確定ミッション",
    auto_off: "自動消灯ミッション",
    steps_black: "複合（段階変化＋黒ボタン）",
    steps_hold: "複合（段階変化＋維持）"
  };

  // DOM要素
  const mqttBadge = document.getElementById("mqtt-status-badge");
  const modeText = document.getElementById("current-mode-text");
  const elapsedText = document.getElementById("elapsed-time-text");
  const ledOffBtn = document.getElementById("led-off-btn");
  const startEasyBtn = document.getElementById("start-easy-btn");
  const startHardBtn = document.getElementById("start-hard-btn");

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
  const meterScale = document.getElementById("meter-scale");

  // モーダル要素
  const resultModal = document.getElementById("result-modal");
  const resultTotalTime = document.getElementById("result-total-time");
  const resultMissionTimesList = document.getElementById("result-mission-times-list");
  const closeModalBtn = document.getElementById("close-modal-btn");
  const playAgainBtn = document.getElementById("play-again-btn");

  let mqttClient = null;
  let lastStatus = "idle";
  let resultModalShownForRun = false;

  // ==========================================
  // 1. ヒント1・ヒント2表示の切り替え
  // ==========================================
  function updateHint1Content(mode) {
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

  toggleHint1Btn.addEventListener("click", () => {
    const isHidden = hint1Panel.hidden;
    hint1Panel.hidden = !isHidden;
    toggleHint1Btn.setAttribute("aria-expanded", String(isHidden));
  });

  closeHint1Btn.addEventListener("click", () => {
    hint1Panel.hidden = true;
    toggleHint1Btn.setAttribute("aria-expanded", "false");
  });

  toggleHint2Btn.addEventListener("click", () => {
    const isHidden = hint2Panel.hidden;
    hint2Panel.hidden = !isHidden;
    toggleHint2Btn.setAttribute("aria-expanded", String(isHidden));
  });

  closeHint2Btn.addEventListener("click", () => {
    hint2Panel.hidden = true;
    toggleHint2Btn.setAttribute("aria-expanded", "false");
  });

  // ==========================================
  // 2. MQTT接続とコマンド送信
  // ==========================================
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
      reconnectPeriod: 2000
    });

    mqttClient.on("connect", () => {
      setConnectionState("connected", "ブローカー接続済（ラズパイ待機中）");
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
        setConnectionState("connected", "接続完了（ラズパイ通信中）");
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
  // 3. 画面描画
  // ==========================================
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
    const meterMax = mode === "hard" ? 600 : 1200;
    const step = meterMax / 4;
    meterScale.innerHTML = `
      <span>0 lx</span>
      <span>${step} lx</span>
      <span>${step * 2} lx</span>
      <span>${step * 3} lx</span>
      <span>${meterMax} lx</span>
    `;

    if (minLux !== null || maxLux !== null) {
      const effectiveMin = minLux !== null && minLux !== undefined ? Math.max(0, minLux) : 0;
      const effectiveMax = maxLux !== null && maxLux !== undefined ? Math.min(meterMax, maxLux) : meterMax;
      const leftPct = (effectiveMin / meterMax) * 100;
      const widthPct = Math.max(2, ((effectiveMax - effectiveMin) / meterMax) * 100);
      meterTargetZone.style.left = `${leftPct}%`;
      meterTargetZone.style.width = `${widthPct}%`;
    } else {
      meterTargetZone.style.left = "0%";
      meterTargetZone.style.width = "0%";
    }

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

  function renderGameState(data) {
    const status = data.status || "idle";
    const mode = data.mode;
    const lux = typeof data.lux === "number" ? data.lux : null;
    const totalMissions = data.total_missions || 6;
    const mission = data.mission || null;

    if (status === "playing" && lastStatus !== "playing") {
      resultModalShownForRun = false;
      resultModal.hidden = true;
    }
    lastStatus = status;

    updateHint1Content(mode);

    // ヒント2：今押したボタンと効果を更新
    if (data.last_pressed_button && data.last_pressed_effect) {
      hint2ButtonName.textContent = data.last_pressed_button;
      hint2EffectText.textContent = data.last_pressed_effect;
    } else {
      hint2ButtonName.textContent = "まだボタンが押されていません";
      hint2EffectText.textContent = "---";
    }

    // ハードモード選択・プレイ中は蓋カバー案内バナーを表示
    hardCoverBanner.hidden = mode !== "hard";

    if (mode === "easy") {
      modeText.textContent = "イージー（EASY）";
    } else if (mode === "hard") {
      modeText.textContent = "ハード（HARD）";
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
      missionStepBadge.textContent = "STANDBY";
      missionTypeBadge.textContent = "待機中";
      missionTimerBadge.hidden = true;
      compositeStepsBox.hidden = true;
      currentMissionTitle.textContent = "難易度を選択してスタートしてください";
      currentMissionInstruction.textContent =
        "上の「イージーで開始」または「ハードで開始」を押すと、第1問が始まります。";
      progressLabelText.textContent = "達成条件の進捗";
      progressValueText.textContent = "待機中";
      missionProgressFill.style.width = "0%";
      targetRangeLabel.textContent = "現在の目標範囲";
      targetRangeValue.textContent = "--- 〜 --- lx";
      rangeJudgeBadge.className = "range-judge is-waiting";
      rangeJudgeBadge.textContent = "ゲーム開始待ち";
      updateLuxMeter(lux, null, null, mode);
      return;
    }

    missionStepBadge.textContent = `MISSION ${mission.id} / ${totalMissions}`;
    missionTypeBadge.textContent = TYPE_LABELS[mission.type] || "ミッション";
    currentMissionTitle.textContent = mission.title;
    currentMissionInstruction.textContent = mission.instruction;

    if (typeof mission.remaining_sec === "number") {
      missionTimerBadge.hidden = false;
      missionTimerBadge.textContent = `残り ${mission.remaining_sec.toFixed(1)} 秒`;
    } else {
      missionTimerBadge.hidden = true;
    }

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

    const activeMin = mission.min_lux;
    const activeMax = mission.max_lux;
    targetRangeValue.textContent = formatRangeText(activeMin, activeMax);
    updateLuxMeter(lux, activeMin, activeMax, mode);

    if (isInRange(lux, activeMin, activeMax)) {
      rangeJudgeBadge.className = "range-judge is-in-range";
      rangeJudgeBadge.textContent = "目標範囲内！";
    } else {
      rangeJudgeBadge.className = "range-judge is-out-range";
      rangeJudgeBadge.textContent = "目標範囲へ調整しよう";
    }

    const mType = mission.type;
    if (mType === "hold") {
      const reqSec = mission.hold_sec || 3.0;
      const curSec = Math.min(reqSec, mission.hold_elapsed || 0);
      progressLabelText.textContent = "維持時間";
      progressValueText.textContent = `${curSec.toFixed(1)} / ${reqSec.toFixed(1)} 秒`;
      missionProgressFill.style.width = `${(curSec / reqSec) * 100}%`;
    } else if (mType === "black") {
      const reqCnt = mission.required_count || 1;
      const curCnt = Math.min(reqCnt, mission.black_count || 0);
      progressLabelText.textContent = "黒ボタン確定回数";
      progressValueText.textContent = `${curCnt} / ${reqCnt} 回`;
      missionProgressFill.style.width = `${(curCnt / reqCnt) * 100}%`;
    } else if (mType === "auto_off") {
      const inRange = isInRange(lux, activeMin, activeMax);
      progressLabelText.textContent = "自動消灯条件";
      progressValueText.textContent = inRange ? "到達！自動消灯中..." : "範囲到達待ち";
      missionProgressFill.style.width = inRange ? "100%" : "0%";
    } else if (mType === "steps_black") {
      const totalStages = mission.step_items ? mission.step_items.length : 3;
      const doneStages = Math.min(totalStages - 1, mission.sub_step_index || 0);
      const reqCnt = mission.required_count || 1;
      const curCnt = Math.min(reqCnt, mission.black_count || 0);
      progressLabelText.textContent = "複合ミッション進捗（ステップ＋黒ボタン）";
      progressValueText.textContent = `ステップ ${doneStages}/${totalStages - 1} 完了 ｜ 黒ボタン ${curCnt}/${reqCnt} 回`;
      const pct = ((doneStages + curCnt / reqCnt) / totalStages) * 100;
      missionProgressFill.style.width = `${Math.min(100, pct)}%`;
    } else if (mType === "steps_hold") {
      const totalStages = mission.step_items ? mission.step_items.length : 3;
      const doneStages = Math.min(totalStages - 1, mission.sub_step_index || 0);
      const reqSec = mission.hold_sec || 2.0;
      const curSec = Math.min(reqSec, mission.hold_elapsed || 0);
      progressLabelText.textContent = "複合ミッション進捗（ステップ＋維持秒数）";
      progressValueText.textContent = `ステップ ${doneStages}/${totalStages - 1} 完了 ｜ 維持 ${curSec.toFixed(1)}/${reqSec.toFixed(1)} 秒`;
      const pct = ((doneStages + curSec / reqSec) / totalStages) * 100;
      missionProgressFill.style.width = `${Math.min(100, pct)}%`;
    }

    if (status === "cleared" && !resultModalShownForRun) {
      resultModalShownForRun = true;
      openResultModal(data);
    }
  }

  function openResultModal(data) {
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

    resultModal.hidden = false;
  }

  // イベント登録
  startEasyBtn.addEventListener("click", () => {
    hardCoverBanner.hidden = true;
    sendCommand({ action: "start", mode: "easy" });
  });

  startHardBtn.addEventListener("click", () => {
    hardCoverBanner.hidden = false;
    sendCommand({ action: "start", mode: "hard" });
  });

  ledOffBtn.addEventListener("click", () => {
    hardCoverBanner.hidden = true;
    sendCommand({ action: "led_off" });
  });

  closeModalBtn.addEventListener("click", () => {
    resultModal.hidden = true;
  });

  playAgainBtn.addEventListener("click", () => {
    resultModal.hidden = true;
    hardCoverBanner.hidden = true;
    sendCommand({ action: "led_off" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  connectMqtt();
});
