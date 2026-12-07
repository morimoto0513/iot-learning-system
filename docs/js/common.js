"use strict";

document.addEventListener("DOMContentLoaded", () => {
  const startButtons = [
    document.getElementById("start-button"),
    document.getElementById("bottom-start-button")
  ];

  startButtons.forEach((button) => {
    if (!button) {
      return;
    }

    button.addEventListener("click", () => {
      window.location.href = "./pages/pre-survey.html";
    });
  });
});
