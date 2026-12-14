"use strict";

(() => {
  const get = id => document.getElementById("review-" + id);
  const scene = document.querySelector(".review-scene");
  const slider = get("frame");
  const last = Number(slider.max);
  const switchAt = 15;
  const timeline = get("timeline");
  const cells = Array.from({ length: last }, () => {
    const cell = document.createElement("span");
    timeline.querySelector("div").append(cell);
    return cell;
  });
  let edit = null;
  let original = false;
  let timer;

  function stop() {
    clearInterval(timer);
    timer = null;
    get("play").textContent = "Play";
  }

  function place(person, x, y, id) {
    const transform = "translate(" + x + " " + y + ")";
    const box = scene.querySelector("#" + person + "-box");
    scene.querySelector("#" + person + "-person").setAttribute("transform", transform);
    box.setAttribute("transform", transform);
    box.querySelector("text").textContent = id;
    document.getElementById(person + "-id").textContent = "ID " + id;
  }

  // One switch in the synthetic sequence, then a possible reversal by the reviewer.
  function misplaced(frame) {
    const corrected = edit !== null && !original && frame >= edit;
    return (frame >= switchAt) !== corrected;
  }

  function show(frame) {
    slider.value = frame;
    const t = (frame - 1) / (last - 1);
    const x = 190 + 420 * t;
    const step = Math.sin(t * Math.PI * 6);
    const wrong = misplaced(frame);
    cells.forEach((cell, i) => cell.classList.toggle("current", i + 1 === frame));
    const orange = wrong ? "12" : "07";
    const blue = wrong ? "07" : "12";
    place("orange", x, 96 + 5 * step, orange);
    place("blue", 800 - x, 65 - 4 * step, blue);
    const position = Math.abs(x - 400) < 70 ? "in front of" : x < 400 ? "left of" : "right of";
    document.getElementById("frame-description").textContent =
      "Orange jumper, ID " + orange + ", " + position + " the blue jacket, ID " + blue + ".";
    slider.setAttribute("aria-valuetext", "Frame " + frame + " of " + last + ". Orange " + orange + ", blue " + blue);
    get("count").textContent = frame + " / " + last;
    get("back").disabled = frame === 1;
    get("next").disabled = frame === last;
    get("swap").disabled = original || frame === edit;
    get("swap").textContent = original ? "Viewing original" : frame === edit ? "IDs swapped here" :
      (edit ? "Move swap to frame " : "Swap IDs from frame ") + frame;
    if (frame === last) {
      stop();
      get("play").textContent = "Replay";
    }
  }

  function seek(frame) {
    stop();
    show(frame);
  }

  function review() {
    let missed = 0;
    cells.forEach((cell, i) => {
      const wrong = misplaced(i + 1);
      cell.classList.toggle("wrong", wrong);
      if (wrong) missed++;
    });
    timeline.hidden = edit === null;
    timeline.querySelector("p").textContent = (last - missed) + " of " + last + " frames correct";
    const status = document.querySelector(".review-feedback");
    if (original) {
      status.textContent = "Original sequence. ID 07 follows the wrong person for " + missed + " frames.";
    } else if (edit === null) {
      status.textContent = "Play the crossing, then step through one frame at a time. ID 07 should stay with the orange jumper.";
    } else if (!missed) {
      status.textContent = "Correct. The swap at frame " + edit + " keeps ID 07 on the orange jumper for all " + last + " frames. Compare the original to see where the label went.";
    } else {
      status.textContent = "Your swap at frame " + edit + " is too " + (edit < switchAt ? "early" : "late") +
        ". ID 07 follows the wrong person for " + missed + (missed === 1 ? " frame." : " frames.") +
        " Choose another frame to move the swap.";
    }
    get("compare").hidden = !edit;
    get("compare").textContent = original ? "View my edit" : "View original";
    get("hint").hidden = original || !missed;
    seek(slider.valueAsNumber);
  }

  get("play").onclick = () => {
    if (timer) return stop();
    if (slider.valueAsNumber === last) show(1);
    get("play").textContent = "Pause";
    timer = setInterval(() => show(slider.valueAsNumber + 1), 250);
  };
  slider.oninput = () => seek(slider.valueAsNumber);
  get("back").onclick = () => seek(slider.valueAsNumber - 1);
  get("next").onclick = () => seek(slider.valueAsNumber + 1);
  get("swap").onclick = () => {
    edit = slider.valueAsNumber;
    review();
    slider.focus({ preventScroll: true });
  };
  get("hint").onclick = () => {
    seek(switchAt);
    slider.focus({ preventScroll: true });
  };
  get("compare").onclick = () => {
    original = !original;
    review();
  };
  get("reset").onclick = () => {
    edit = null;
    original = false;
    slider.value = 1;
    review();
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && timer) stop();
  });
  review();
  get("fallback").hidden = true;
  document.querySelectorAll(".review-controls, .review-steps, .review-panel").forEach(el => el.hidden = false);
})();
