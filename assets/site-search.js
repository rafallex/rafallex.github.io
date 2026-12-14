(() => {
  const bar = document.querySelector(".masthead .bar");
  if (!bar || !window.HTMLDialogElement) return;

  // Resolve links from the script so local previews and nested 404 URLs both work.
  const root = new URL("../", document.currentScript.src);
  const directory = [
    ["Microscopy lab", "Demo", "microscopy.html#microscopy-lab", "computer vision brightfield fluorescence cells training runs distillation"],
    ["Driving-video frame simulator", "Demo", "thesis.html#frame-simulator", "AI Sweden thesis computer vision filter storage budget selection"],
    ["Track review", "Demo", "furhat-internship.html#track-review", "Furhat Robotics internship multi-object tracking computer vision annotation ID switch identities crossing"],
    ["Handwritten digit lab", "Demo", "mnist.html#digit-lab", "MNIST neural network CNN draw classifier digits machine learning"],
    ["Thresholding lab", "Demo", "classical-image-analysis.html#threshold-lab", "image segmentation computer vision rice Otsu iterative lighting histogram mask IoU"],
    ["Football pass danger explorer", "Demo", "football.html#pass-danger-explorer", "soccer player rankings StatsBomb"],
    ["Model debugging challenge", "Demo", "model-debugging.html", "quiz fairness Furhat microscopy diagnosis"],
    ["Secretary problem calculator", "Demo", "secretary-problem.html#stopping-explorer", "optimal stopping probability Markov"],
    ["Furhat confusion matrix", "Demo", "furhat.html#confusion-matrix", "robotics tutor emotion expressions errors precision recall RAF-DB"],

    ["AI Sweden master’s thesis", "Research", "thesis.html", "project closing the loop computer vision driving video self-supervised learning SSL frame selection BDD100K"],
    ["Thesis: research questions", "Section", "thesis.html#questions", "AI Sweden feedback oracle label-free health signals stability"],
    ["Thesis: how I’ll test it", "Section", "thesis.html#method", "AI Sweden method streams filter controller MAE SimSiam Vision Transformer"],
    ["Thesis: time plan", "Section", "thesis.html#plan", "AI Sweden schedule weeks 2027"],
    ["Furhat Robotics internship", "Research", "furhat-internship.html", "social robot attention engagement annotation tracking YOLOX BoT-SORT"],
    ["Multimodal microscopy distillation", "Project", "microscopy.html", "computer vision cells cancer PyTorch EfficientNet Kaggle"],
    ["Microscopy: what didn’t work", "Section", "microscopy.html#checks", "seed noise floor contrastive InfoNCE patient identity shortcut failed experiments"],
    ["Radiology reference segmentation", "Project", "radiology.html", "computer vision medical imaging 3D Slicer Python FastAPI"],
    ["Emotion-aware Furhat tutor", "Project", "furhat.html", "robotics PyTorch ViT FastAPI vision transformer facial expressions RAF-DB"],
    ["Aang on Furhat", "Project", "aang.html", "robotics avatar Python realtime API Groq edge-tts"],
    ["Jules on Furhat", "Project", "content-safety.html", "robotics content safety red team AI Creator Python Flask Groq"],
    ["Furhat wellbeing check-ins", "Project", "furhat-wellbeing.html", "robotics empathy Gemini RoBERTa"],
    ["Football pass danger", "Project", "football.html", "soccer machine learning Python scikit-learn StatsBomb"],
    ["Detecting antibiotic effects", "Project", "time-to-detection.html", "statistics Gaussian processes changepoints hidden Markov models"],
    ["Neural networks from scratch", "Project", "mnist.html", "MNIST digits machine learning deep learning NumPy PyTorch CNN ResNet backpropagation"],
    ["LLM trustworthiness evaluation", "Project", "llm-trustworthiness.html", "machine learning fairness toxicity Gemma DecodingTrust Hugging Face"],
    ["LLM evaluation: where the errors went", "Section", "llm-trustworthiness.html#confusion", "confusion matrix recall yes no income Adult debiasing prompt"],
    ["The Secretary Problem", "Project", "secretary-problem.html", "statistics optimal stopping Python Markov process simulations Monte Carlo"],
    ["Classical image analysis", "Project", "classical-image-analysis.html", "computer vision MATLAB SIFT Landsat segmentation registration Otsu thresholding"],
    ["Greek mythology chatbot", "GitHub", "https://github.com/rafallex/greek-mythology-chatbot", "project machine learning Qwen3 LoRA Gradio"],
    ["Multimodal mushroom chatbot", "GitHub", "https://github.com/rafallex/mushroom-id-chatbot", "project software Python Gradio Gemini Hugging Face"],

    ["Selected work", "Page", "index.html#work", "portfolio featured projects"],
    ["Interactive demos", "Page", "index.html#demos", "gallery"],
    ["Research & education", "Page", "index.html#research", "interests Uppsala University NOVA IMS Lund experience skills"],
    ["Project archive", "Page", "index.html#projects", "all projects filter topics"],
    ["Results at a glance", "Page", "results.html", "all results metrics numbers scores ROC AUC F1 accuracy test sets evaluation caveats comparison table"],
    ["Microscopy scores", "Result", "results.html#microscopy", "results evaluation public private ROC AUC Kaggle leaderboard"],
    ["Furhat tutor scores", "Result", "results.html#furhat", "results evaluation test accuracy macro F1 emotion classification RAF-DB recall"],
    ["Football pass danger scores", "Result", "results.html#football", "results evaluation soccer ROC AUC average precision StatsBomb passes"],
    ["MNIST accuracy", "Result", "results.html#mnist", "results scores evaluation digits CNN PyTorch NumPy neural networks"],
    ["LLM prompt accuracy", "Result", "results.html#llm-trustworthiness", "results evaluation trustworthiness Gemma fairness DecodingTrust debiasing income"],
    ["Furhat wellbeing study", "Result", "results.html#furhat-wellbeing", "results evaluation empathy likability RoPE Mann Whitney"],
    ["Secretary problem probability", "Result", "results.html#secretary-problem", "results evaluation optimal stopping candidate simulation"],
    ["CV", "Page", "cv.html", "résumé curriculum vitae PDF download Rafael Proença"],
    ["Contact", "Page", "index.html#contact", "email LinkedIn GitHub ORCID Stockholm"]
  ];

  const trigger = document.createElement("button");
  trigger.className = "search-open";
  trigger.type = "button";
  trigger.setAttribute("aria-haspopup", "dialog");
  trigger.setAttribute("aria-keyshortcuts", "Control+k Meta+k");
  trigger.innerHTML = '<span class="search-icon" aria-hidden="true"></span>Search<kbd aria-hidden="true"></kbd>';
  trigger.querySelector("kbd").textContent = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ K" : "Ctrl K";
  bar.append(trigger);

  const dialog = document.createElement("dialog");
  dialog.className = "site-search";
  dialog.setAttribute("aria-label", "Search the portfolio");
  dialog.innerHTML = `
    <div class="search-body">
      <div class="search-line">
        <span class="search-icon" aria-hidden="true"></span>
        <input type="search" autofocus autocomplete="off" spellcheck="false"
          aria-label="Search projects, demos and pages" placeholder="Search portfolio">
        <button type="button">Close</button>
      </div>
      <div class="search-results"></div>
      <p class="search-empty" hidden>No matches. Try a topic like robotics or a tool like PyTorch.</p>
      <div class="search-footer">
        <span role="status"></span>
        <span>↑ ↓ to navigate · Enter to open · Esc to close</span>
      </div>
    </div>`;
  document.body.append(dialog);
  const input = dialog.querySelector("input");
  const results = dialog.querySelector(".search-results");
  const empty = dialog.querySelector(".search-empty");
  const status = dialog.querySelector('[role="status"]');

  function normalise(text) {
    return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()
      .replace(/['’]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  }

  // Short terms match the start of a word, so "ai" does not hit "trained".
  const matchTerm = (entry, term) =>
    term.length >= 4 ? entry.text.includes(term) : entry.words.some(word => word.startsWith(term));

  const entries = directory.map(([title, kind, path, keywords]) => {
    const url = new URL(path, root);
    const link = document.createElement("a");
    const label = document.createElement("span");
    label.textContent = kind === "GitHub" ? "GitHub ↗" : kind;
    link.append(title, label);
    const samePage = url.pathname === location.pathname ||
      (path.startsWith("index.html#") && location.pathname === root.pathname);
    link.href = samePage && url.hash ? url.hash : url.href;
    const text = normalise([title, kind, keywords].join(" "));
    return { link, title: normalise(title), text, words: text.split(" ") };
  });

  function search() {
    const query = normalise(input.value).replace(/\bml\b/g, "machine learning");
    const terms = query.split(" ");
    const matches = entries.filter(entry => terms.every(term => matchTerm(entry, term)));
    if (query) {
      function rank(entry) {
        if (entry.title.startsWith(query)) return 0;
        if (entry.title.includes(query)) return 1;
        return 2;
      }
      matches.sort((a, b) => rank(a) - rank(b));
    }
    results.replaceChildren(...matches.map(entry => entry.link));
    results.scrollTop = 0;
    empty.hidden = matches.length > 0;
    status.textContent = `${matches.length} ${matches.length === 1 ? "result" : "results"}`;
  }

  function openSearch() {
    input.value = "";
    search();
    dialog.showModal();
  }

  trigger.addEventListener("click", openSearch);
  input.addEventListener("input", search);
  dialog.querySelector("button").addEventListener("click", () => dialog.close());
  // Close on the backdrop only when the press also started there, so a text
  // selection dragged out of the input does not close the dialog.
  let pressedBackdrop = false;
  dialog.addEventListener("pointerdown", event => {
    pressedBackdrop = event.target === dialog;
  });
  dialog.addEventListener("click", event => {
    if ((event.target === dialog && pressedBackdrop) || event.target.closest("a")) dialog.close();
    pressedBackdrop = false;
  });
  document.addEventListener("keydown", event => {
    if (event.isComposing || event.defaultPrevented) return;
    if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "k") {
      event.preventDefault();
      if (event.repeat) return;
      if (dialog.open) dialog.close();
      else openSearch();
      return;
    }
    if (!dialog.open) return;
    if (event.key === "Escape") {
      event.preventDefault();
      dialog.close();
      return;
    }
    if (event.target === input && event.key === "Enter") {
      event.preventDefault();
      results.firstElementChild?.click();
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const down = event.key === "ArrowDown";
    if (event.target === input) {
      event.preventDefault();
      (down ? results.firstElementChild : results.lastElementChild)?.focus();
    } else if (results.contains(event.target)) {
      event.preventDefault();
      const next = down ? event.target.nextElementSibling : event.target.previousElementSibling;
      (next || input).focus();
    }
  });
})();
