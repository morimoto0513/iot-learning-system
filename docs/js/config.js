"use strict";

/**
 * IoT体験学習システム 共通設定
 * ※ raspberry-pi/game/main.py の MQTT設定と一致させています
 */
const IOT_APP_CONFIG = Object.freeze({
  mqtt: {
    brokerUrl: "wss://broker.hivemq.com:8884/mqtt",
    topicSensor: "morimoto0513/iot_try/sensor",   // ラズパイ -> Web（照度・進行状態受信）
    topicCommand: "morimoto0513/iot_try/command", // Web -> ラズパイ（開始・リセット送信）
    clientIdPrefix: "morimoto0513_iot_try_web_"
  },

  // 事前・事後アンケートの外部URL（URLが決まったらここを書き換えてください）
  surveys: {
    preSurveyUrl: "",
    postSurveyUrl: ""
  },

  // 学習フロー全9ステップの定義
  steps: [
    { id: "pre-survey",  number: 1, title: "事前アンケート",   file: "pre-survey.html" },
    { id: "basics",      number: 2, title: "IoTとは何か",      file: "basics.html" },
    { id: "mechanism",   number: 3, title: "IoTの仕組み",      file: "mechanism.html" },
    { id: "quiz-before", number: 4, title: "理解度クイズ1",    file: "quiz-before.html" },
    { id: "game-guide",  number: 5, title: "ゲーム説明",       file: "game-guide.html" },
    { id: "game",        number: 6, title: "協力型IoTゲーム",  file: "game.html" },
    { id: "reflection",  number: 7, title: "体験の振り返り",   file: "reflection.html" },
    { id: "quiz-after",  number: 8, title: "理解度クイズ2",    file: "quiz-after.html" },
    { id: "post-survey", number: 9, title: "事後アンケート",   file: "post-survey.html" }
  ]
});
