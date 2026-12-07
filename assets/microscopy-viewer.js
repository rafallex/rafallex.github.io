(() => {
  const modes = document.getElementById('micro-view-controls');
  const stage = document.getElementById('micro-image-stage');
  if (!modes || !stage) return;

  const wipeControls = document.getElementById('micro-wipe-controls');
  const reveal = document.getElementById('micro-reveal');
  const value = document.getElementById('micro-reveal-value');
  const caption = document.getElementById('micro-view-caption');
  const dragThreshold = 6;
  let drag = null;

  function showReveal() {
    const percent = Number(reveal.value);
    value.value = `${percent}%`;
    stage.style.setProperty('--micro-split', value.value);
    reveal.setAttribute('aria-valuetext', `${value.value} fluorescence visible`);

    let description = 'Fluorescence on the left, brightfield on the right.';
    if (percent === 0) description = 'Brightfield only.';
    if (percent === 100) description = 'Fluorescence only.';
    if (caption.textContent !== description) caption.textContent = description;
  }

  function showMode() {
    const mode = modes.querySelector('input:checked').value;
    stage.dataset.mode = mode;
    wipeControls.hidden = mode !== 'wipe';
    drag = null;
  }

  function moveDivider(clientX) {
    const bounds = stage.getBoundingClientRect();
    const fraction = (clientX - bounds.left) / bounds.width;
    reveal.value = Math.round(Math.max(0, Math.min(1, fraction)) * 100);
    showReveal();
  }

  function cancelDrag(event) {
    if (drag?.id === event.pointerId) drag = null;
  }

  stage.addEventListener('pointerdown', (event) => {
    if (stage.dataset.mode !== 'wipe' || drag || !event.isPrimary || event.button !== 0) return;
    drag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      active: event.pointerType !== 'touch',
    };
    stage.setPointerCapture(event.pointerId);
    if (drag.active) moveDivider(event.clientX);
  });

  stage.addEventListener('pointermove', (event) => {
    if (drag?.id !== event.pointerId) return;
    if (!drag.active) {
      const horizontal = Math.abs(event.clientX - drag.x);
      const vertical = Math.abs(event.clientY - drag.y);
      if (vertical >= dragThreshold && vertical >= horizontal) {
        cancelDrag(event);
        return;
      }
      if (horizontal < dragThreshold) return;
      drag.active = true;
    }
    moveDivider(event.clientX);
  });

  stage.addEventListener('pointerup', (event) => {
    if (drag?.id !== event.pointerId) return;
    if (drag.active || Math.abs(event.clientY - drag.y) < dragThreshold) moveDivider(event.clientX);
    cancelDrag(event);
  });
  stage.addEventListener('pointercancel', cancelDrag);
  stage.addEventListener('lostpointercapture', cancelDrag);
  stage.addEventListener('dragstart', (event) => event.preventDefault());

  value.setAttribute('aria-hidden', 'true');
  reveal.setAttribute('aria-describedby', caption.id);
  modes.addEventListener('change', showMode);
  reveal.addEventListener('input', showReveal);
  showReveal();
  showMode();
  modes.hidden = false;
})();
