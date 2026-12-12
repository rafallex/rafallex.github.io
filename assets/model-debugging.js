(() => {
  const element = (id) => document.getElementById(`debug-${id}`);
  const app = element('app');
  if (!app || typeof debuggingCases === 'undefined') return;

  const cases = debuggingCases;
  const storageKey = 'model-debugging-v1';
  const drafts = new Map();
  const answers = readAnswers();
  let current = cases[0];
  let destination = '';

  function readAnswers() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey));
      return new Map(cases.flatMap(({ id, choices }) => {
        const answer = saved?.[id];
        return Number.isInteger(answer) && answer >= 0 && answer < choices.length ? [[id, answer]] : [];
      }));
    } catch {
      return new Map();
    }
  }

  function saveAnswers() {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(Object.fromEntries(answers)));
    } catch {
      // Session storage is optional when the site is opened as a local preview.
    }
  }

  function node(tag, className, value) {
    const item = document.createElement(tag);
    if (className) item.className = className;
    if (value !== undefined) item.textContent = value;
    return item;
  }

  function caseButton(item, className) {
    const button = node('button', className);
    button.type = 'button';
    button.dataset.case = item.id;
    return button;
  }

  function renderSteps() {
    const steps = cases.map((item, index) => {
      const button = caseButton(item, 'debug-step');
      const answered = answers.has(item.id);
      if (item === current) button.setAttribute('aria-current', 'step');
      button.classList.toggle('is-answered', answered);
      button.append(
        node('span', 'debug-step-number', index + 1),
        node('span', 'debug-step-label', item.label),
        node('span', 'debug-step-status', answered ? 'Answered' : ''),
      );
      const step = document.createElement('li');
      step.append(button);
      return step;
    });
    element('steps').replaceChildren(...steps);
    element('progress').textContent = `${answers.size} of ${cases.length} answered`;
    element('restart').hidden = answers.size === 0;
  }

  function renderChoices() {
    const answered = answers.has(current.id);
    const selected = answers.get(current.id) ?? drafts.get(current.id);
    const options = current.choices.map((choice, index) => {
      const label = node('label', 'debug-choice');
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'diagnosis';
      radio.value = index;
      radio.checked = index === selected;

      const correct = answered && index === current.correct;
      const incorrect = answered && radio.checked && !correct;
      const mark = correct ? 'Correct diagnosis' : incorrect ? 'Your answer' : '';
      label.classList.toggle('is-correct', correct);
      label.classList.toggle('is-incorrect', incorrect);
      label.append(radio, node('span', 'debug-choice-text', choice), node('span', 'debug-choice-status', mark));
      return label;
    });
    element('choices').replaceChildren(...options);
    element('fieldset').disabled = answered;
    element('submit').hidden = answered;
    element('submit').disabled = selected === undefined || answered;
  }

  function renderFeedback() {
    const answered = answers.has(current.id);
    const feedback = element('feedback');
    feedback.hidden = !answered;
    if (!answered) return;

    const correct = answers.get(current.id) === current.correct;
    feedback.classList.toggle('is-correct', correct);
    feedback.classList.toggle('is-incorrect', !correct);
    element('feedback-title').replaceChildren(
      node('span', 'debug-verdict', correct ? 'Correct. ' : 'Not this one. The correct diagnosis is marked above. '),
      current.finding,
    );
    element('explanation').textContent = current.explanation;
    element('next-check').textContent = current.nextCheck;
    element('source').href = current.source.url;
    element('source').textContent = current.source.label;
    element('project').href = current.project.url;
    element('project').textContent = current.project.label;
    element('next').textContent = answers.size === cases.length ? 'See results' : 'Next challenge';

    const evidence = current.evidence;
    element('evidence-title').textContent = evidence.title;
    element('evidence-head').replaceChildren(...evidence.headings.map((value) => {
      const cell = node('th', '', value);
      cell.scope = 'col';
      return cell;
    }));
    element('evidence-body').replaceChildren(...evidence.rows.map((values, index) => {
      const row = node('tr', index === evidence.highlight ? 'is-key-row' : '');
      const heading = node('th', '', values[0]);
      heading.scope = 'row';
      if (index === evidence.highlight) heading.append(node('span', 'visually-hidden', ' (key evidence)'));
      row.append(heading, ...values.slice(1).map((value) => node('td', '', value)));
      return row;
    }));
  }

  function renderQuestion() {
    element('question').textContent = current.title;
    element('context').textContent = current.prompt;
    element('signals').replaceChildren(...current.signals.map(({ label, value }) => {
      const signal = document.createElement('div');
      signal.append(node('dt', '', label), node('dd', '', value));
      return signal;
    }));
    renderSteps();
    renderChoices();
    renderFeedback();
  }

  function renderResults() {
    const correctCount = cases.filter(({ id, correct }) => answers.get(id) === correct).length;
    element('score').textContent = `You diagnosed ${correctCount} of ${cases.length} results correctly.`;
    element('review').replaceChildren(...cases.map((item) => {
      const correct = answers.get(item.id) === item.correct;
      const button = caseButton(item, `debug-review-button ${correct ? 'is-correct' : 'is-incorrect'}`);
      button.append(
        node('span', 'debug-review-label', item.label),
        node('span', 'debug-review-status', correct ? 'Correct' : 'Review diagnosis'),
      );
      const row = document.createElement('li');
      row.append(button);
      return row;
    }));
  }

  function navigate(id, focus = true, updateHash = true) {
    const showResults = id === 'results' && answers.size === cases.length;
    const item = cases.find((entry) => entry.id === id);
    if (!showResults) current = item || cases[0];
    destination = showResults ? 'results' : current.id;
    element('workspace').hidden = showResults;
    element('results').hidden = !showResults;

    if (showResults) renderResults();
    else renderQuestion();
    if (id === 'results' && !showResults) location.replace(`#${destination}`);
    else if (updateHash && location.hash !== `#${destination}`) location.hash = destination;
    if (focus) element(showResults ? 'results-title' : 'question').focus();
  }

  element('choices').addEventListener('change', (event) => {
    drafts.set(current.id, Number(event.target.value));
    element('submit').disabled = false;
  });
  element('form').addEventListener('submit', (event) => {
    event.preventDefault();
    const choice = drafts.get(current.id);
    if (choice === undefined || answers.has(current.id)) return;
    answers.set(current.id, choice);
    drafts.delete(current.id);
    saveAnswers();
    renderSteps();
    renderChoices();
    renderFeedback();
    element('feedback-title').focus();
  });
  element('next').addEventListener('click', () => {
    if (answers.size === cases.length) {
      navigate('results');
      return;
    }
    const after = cases.indexOf(current) + 1;
    const next = [...cases.slice(after), ...cases.slice(0, after)].find(({ id }) => !answers.has(id));
    navigate(next.id);
  });
  function resetAll() {
    answers.clear();
    drafts.clear();
    saveAnswers();
    navigate(cases[0].id);
  }
  element('reset').addEventListener('click', resetAll);
  element('restart').addEventListener('click', () => {
    resetAll();
    element('question').focus();
  });
  for (const id of ['steps', 'review']) {
    element(id).addEventListener('click', (event) => {
      const button = event.target.closest('button[data-case]');
      if (button) navigate(button.dataset.case);
    });
  }
  window.addEventListener('hashchange', () => {
    const id = location.hash.slice(1);
    if (id !== destination && (id === '' || id === 'results' || cases.some((item) => item.id === id))) {
      navigate(id, true, false);
    }
  });

  navigate(location.hash.slice(1), false, false);
  element('fallback').hidden = true;
  app.hidden = false;
})();
