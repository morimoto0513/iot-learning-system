"use strict";

document.addEventListener("DOMContentLoaded", () => {
  const slides = Array.from(document.querySelectorAll(".slide-panel"));
  const counterEl = document.getElementById("slide-counter");
  const dotsContainer = document.getElementById("slide-dots");
  const prevBtn = document.getElementById("prev-slide-btn");
  const nextBtn = document.getElementById("next-slide-btn");

  if (slides.length === 0) {
    return;
  }

  let currentIndex = 0;

  const dots = slides.map((_, idx) => {
    const dot = document.createElement("button");
    dot.type = "button";
    dot.className = "slide-dot";
    dot.setAttribute("aria-label", `スライド ${idx + 1} を表示`);
    dot.addEventListener("click", () => {
      showSlide(idx);
    });
    if (dotsContainer) {
      dotsContainer.appendChild(dot);
    }
    return dot;
  });

  function showSlide(index) {
    if (index < 0 || index >= slides.length) {
      return;
    }

    currentIndex = index;

    slides.forEach((panel, idx) => {
      panel.classList.toggle("is-active", idx === currentIndex);
    });

    dots.forEach((dot, idx) => {
      dot.classList.toggle("is-active", idx === currentIndex);
    });

    if (counterEl) {
      counterEl.textContent = `SLIDE ${currentIndex + 1} / ${slides.length}`;
    }

    if (prevBtn) {
      prevBtn.disabled = currentIndex === 0;
    }

    if (nextBtn) {
      nextBtn.disabled = currentIndex === slides.length - 1;
    }
  }

  if (prevBtn) {
    prevBtn.addEventListener("click", () => {
      showSlide(currentIndex - 1);
    });
  }

  if (nextBtn) {
    nextBtn.addEventListener("click", () => {
      showSlide(currentIndex + 1);
    });
  }

  document.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft") {
      showSlide(currentIndex - 1);
    } else if (event.key === "ArrowRight") {
      showSlide(currentIndex + 1);
    }
  });

  showSlide(0);
});
