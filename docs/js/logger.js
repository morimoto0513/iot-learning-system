"use strict";

/**
 * 参加者ID管理および個人別学習ログ（CSV）出力ユーティリティ
 * 形式例: 1209_5ISATOU
 */
const IoTLogger = (() => {
  const KEY_PARTICIPANT_ID = "iot_learning_participant_id";
  const KEY_LOG_PREFIX = "iot_learning_log_";

  function getTodayPrefix() {
    const now = new Date();
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    return `${mm}${dd}`;
  }

  function sanitizeSuffix(rawText) {
    return String(rawText || "")
      .trim()
      .replace(/[^A-Za-z0-9]/g, "")
      .toUpperCase();
  }

  function buildFullId(suffix) {
    const clean = sanitizeSuffix(suffix);
    if (!clean) {
      return "";
    }
    return `${getTodayPrefix()}_${clean}`;
  }

  function getParticipantId() {
    return localStorage.getItem(KEY_PARTICIPANT_ID) || "";
  }

  function setParticipantId(fullId) {
    const trimmed = String(fullId || "").trim();
    if (!trimmed) {
      return "";
    }
    localStorage.setItem(KEY_PARTICIPANT_ID, trimmed);
    ensureLogRecord(trimmed);
    return trimmed;
  }

  function ensureLogRecord(participantId) {
    const id = participantId || getParticipantId() || `${getTodayPrefix()}_GUEST`;
    const storageKey = `${KEY_LOG_PREFIX}${id}`;
    const existingRaw = localStorage.getItem(storageKey);

    if (existingRaw) {
      try {
        return JSON.parse(existingRaw);
      } catch (_e) {
        // 破損時は初期化
      }
    }

    const initialData = {
      participantId: id,
      createdAt: new Date().toLocaleString("ja-JP"),
      quizBefore: null,
      gameRuns: [],
      quizAfter: null
    };
    localStorage.setItem(storageKey, JSON.stringify(initialData));
    return initialData;
  }

  function saveLogRecord(record) {
    const id = record.participantId || getParticipantId() || `${getTodayPrefix()}_GUEST`;
    localStorage.setItem(`${KEY_LOG_PREFIX}${id}`, JSON.stringify(record));
  }

  // 理解度クイズ1・2の記録用（今後のクイズ実装でそのまま呼び出せます）
  function recordQuizResult(phase, quizPayload) {
    const record = ensureLogRecord();
    const entry = {
      recordedAt: new Date().toLocaleString("ja-JP"),
      score: quizPayload.score ?? "",
      total: quizPayload.total ?? "",
      answers: Array.isArray(quizPayload.answers) ? quizPayload.answers : []
    };
    if (phase === "before") {
      record.quizBefore = entry;
    } else {
      record.quizAfter = entry;
    }
    saveLogRecord(record);
    return record;
  }

  // 協力型IoTゲームのプレイ結果記録用
  function recordGameRun(runPayload) {
    const record = ensureLogRecord();
    const runNumber = record.gameRuns.length + 1;
    record.gameRuns.push({
      runNumber,
      recordedAt: new Date().toLocaleString("ja-JP"),
      mode: runPayload.mode || "",
      role: runPayload.role || "未指定",
      status: runPayload.status || "",
      totalElapsed: runPayload.totalElapsed ?? "",
      missionTimes: Array.isArray(runPayload.missionTimes) ? runPayload.missionTimes : [],
      buttonRoles: Array.isArray(runPayload.buttonRoles) ? runPayload.buttonRoles : []
    });
    saveLogRecord(record);
    return record;
  }

  function escapeCsvCell(value) {
    const str = String(value ?? "");
    if (str.includes(",") || str.includes('"') || str.includes("\n")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  function buildCsvText(participantId) {
    const record = ensureLogRecord(participantId);
    const lines = [];

    lines.push(["項目", "詳細1", "詳細2", "詳細3", "詳細4", "詳細5", "詳細6", "詳細7", "詳細8"].map(escapeCsvCell).join(","));
    lines.push(["参加者ID", record.participantId, "登録日時", record.createdAt].map(escapeCsvCell).join(","));
    lines.push("");

    // クイズ1
    lines.push(["【理解度クイズ1（体験前）】", "正答数", "問題数", "回答日時", "各問回答詳細"].map(escapeCsvCell).join(","));
    if (record.quizBefore) {
      lines.push([
        "クイズ1結果",
        record.quizBefore.score,
        record.quizBefore.total,
        record.quizBefore.recordedAt,
        record.quizBefore.answers.join(" / ")
      ].map(escapeCsvCell).join(","));
    } else {
      lines.push(["クイズ1結果", "未実施"].map(escapeCsvCell).join(","));
    }
    lines.push("");

    // ゲームログ
    lines.push([
      "【協力型IoTゲーム記録】",
      "回数",
      "難易度",
      "担当役割",
      "結果",
      "合計時間(秒)",
      "第1問〜第6問所要時間(秒)",
      "4色ボタン割り当て",
      "記録日時"
    ].map(escapeCsvCell).join(","));

    if (record.gameRuns.length > 0) {
      record.gameRuns.forEach((run) => {
        const timesStr = run.missionTimes
          .map((t, idx) => `第${idx + 1}問:${typeof t === "number" ? t.toFixed(2) : t}s`)
          .join(" / ");
        const rolesStr = run.buttonRoles.join(" / ");
        lines.push([
          "ゲームプレイ",
          `${run.runNumber}回目`,
          run.mode,
          run.role,
          run.status,
          typeof run.totalElapsed === "number" ? run.totalElapsed.toFixed(2) : run.totalElapsed,
          timesStr,
          rolesStr,
          run.recordedAt
        ].map(escapeCsvCell).join(","));
      });
    } else {
      lines.push(["ゲームプレイ", "記録なし"].map(escapeCsvCell).join(","));
    }
    lines.push("");

    // クイズ2
    lines.push(["【理解度クイズ2（体験後）】", "正答数", "問題数", "回答日時", "各問回答詳細"].map(escapeCsvCell).join(","));
    if (record.quizAfter) {
      lines.push([
        "クイズ2結果",
        record.quizAfter.score,
        record.quizAfter.total,
        record.quizAfter.recordedAt,
        record.quizAfter.answers.join(" / ")
      ].map(escapeCsvCell).join(","));
    } else {
      lines.push(["クイズ2結果", "未実施"].map(escapeCsvCell).join(","));
    }

    return `\uFEFF${lines.join("\r\n")}`;
  }

  function downloadCsv(participantId) {
    const id = participantId || getParticipantId() || `${getTodayPrefix()}_GUEST`;
    const csvText = buildCsvText(id);
    const blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = `${id}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  return {
    getTodayPrefix,
    sanitizeSuffix,
    buildFullId,
    getParticipantId,
    setParticipantId,
    ensureLogRecord,
    recordQuizResult,
    recordGameRun,
    downloadCsv
  };
})();
