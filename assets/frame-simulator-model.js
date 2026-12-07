const frameSimulatorModel = (() => {
  const windowSize = 6;
  const adaptationStep = 0.35;

  // Hand-authored scores illustrate ranking changes under a fixed storage quota.
  const routes = [
    {
      id: 'weather-shift',
      label: 'Rain on the motorway',
      description: 'A clear motorway drive reaches a rain front. In the second half, wet exits and roadworks interrupt the main carriageway.',
      shiftIndex: 12,
      beforeLabel: 'Clear motorway',
      afterLabel: 'Rain front',
      frames: [
        ['Clear carriageway', 'clear', 'motorway', 0.81, 0.14],
        ['Clear carriageway', 'clear', 'motorway', 0.67, 0.09],
        ['Motorway on-ramp', 'clear', 'motorway', 0.72, 0.55],
        ['Clear carriageway', 'clear', 'motorway', 0.89, 0.13],
        ['Clear carriageway', 'clear', 'motorway', 0.76, 0.14],
        ['Urban overpass', 'clear', 'urban', 0.51, 0.58],
        ['Clear carriageway', 'clear', 'motorway', 0.84, 0.13],
        ['Clear carriageway', 'clear', 'motorway', 0.88, 0.11],
        ['Urban overpass', 'clear', 'urban', 0.72, 0.59],
        ['Clear carriageway', 'clear', 'motorway', 0.77, 0.15],
        ['Clear carriageway', 'clear', 'motorway', 0.83, 0.11],
        ['Motorway on-ramp', 'clear', 'motorway', 0.63, 0.46],
        ['Wet carriageway', 'rain', 'motorway', 0.88, 0.47],
        ['Wet carriageway', 'rain', 'motorway', 0.96, 0.39],
        ['Flooded exit', 'rain', 'urban', 0.46, 0.93],
        ['Wet carriageway', 'rain', 'motorway', 0.85, 0.43],
        ['Wet roadworks', 'rain', 'works', 0.51, 0.91],
        ['Wet carriageway', 'rain', 'motorway', 0.81, 0.47],
        ['Wet carriageway', 'rain', 'motorway', 0.93, 0.38],
        ['Wet carriageway', 'rain', 'motorway', 0.89, 0.51],
        ['Flooded exit', 'rain', 'urban', 0.55, 0.87],
        ['Wet carriageway', 'rain', 'motorway', 0.82, 0.45],
        ['Wet roadworks', 'rain', 'works', 0.48, 0.97],
        ['Wet carriageway', 'rain', 'motorway', 0.84, 0.42],
      ],
    },
    {
      id: 'roadworks',
      label: 'Roadworks at dusk',
      description: 'A familiar urban route reaches a work zone at dusk. Lane closures and temporary traffic controls are interleaved with open stretches.',
      shiftIndex: 12,
      beforeLabel: 'Urban route',
      afterLabel: 'Work zone',
      frames: [
        ['Open urban lane', 'dusk', 'urban', 0.87, 0.13],
        ['Open urban lane', 'dusk', 'urban', 0.82, 0.16],
        ['Urban junction', 'dusk', 'urban', 0.76, 0.54],
        ['Open urban lane', 'dusk', 'urban', 0.91, 0.17],
        ['Motorway slip road', 'dusk', 'motorway', 0.66, 0.51],
        ['Open urban lane', 'dusk', 'urban', 0.78, 0.18],
        ['Open urban lane', 'dusk', 'urban', 0.92, 0.17],
        ['Urban junction', 'dusk', 'urban', 0.76, 0.54],
        ['Open urban lane', 'dusk', 'urban', 0.81, 0.17],
        ['Open urban lane', 'dusk', 'urban', 0.84, 0.12],
        ['Motorway slip road', 'dusk', 'motorway', 0.68, 0.46],
        ['Open urban lane', 'dusk', 'urban', 0.85, 0.20],
        ['Open urban lane', 'dusk', 'urban', 0.91, 0.41],
        ['Lane closure', 'dusk', 'works', 0.49, 0.96],
        ['Open urban lane', 'dusk', 'urban', 0.85, 0.47],
        ['Temporary traffic signal', 'dusk', 'works', 0.56, 0.86],
        ['Open urban lane', 'dusk', 'urban', 0.94, 0.35],
        ['Urban junction', 'dusk', 'urban', 0.75, 0.63],
        ['Open urban lane', 'dusk', 'urban', 0.87, 0.42],
        ['Motorway diversion', 'dusk', 'motorway', 0.58, 0.91],
        ['Open urban lane', 'dusk', 'urban', 0.92, 0.35],
        ['Lane closure', 'dusk', 'works', 0.54, 0.92],
        ['Urban junction', 'dusk', 'urban', 0.73, 0.61],
        ['Open urban lane', 'dusk', 'urban', 0.86, 0.38],
      ],
    },
  ];

  const scenarios = routes.map((route) => ({
    ...route,
    frames: route.frames.map(([condition, weather, road, coverage, novelty], id) => ({
      id, condition, weather, road, coverage, novelty,
    })),
  }));

  function rankWindows(scenario, keptPerWindow, coverageWeight, adaptive) {
    const coverageByFrame = scenario.frames.map(({ id }) =>
      adaptive && id >= scenario.shiftIndex ? Math.max(0, coverageWeight - adaptationStep) : coverageWeight
    );
    const scores = scenario.frames.map(({ id, coverage, novelty }) => {
      const weight = coverageByFrame[id];
      const score = weight * coverage + (1 - weight) * novelty;
      // Remove floating-point noise so exact score ties follow stream order.
      return Number(score.toFixed(12));
    });

    const picked = new Set();
    for (let first = 0; first < scenario.frames.length; first += windowSize) {
      const window = scenario.frames.slice(first, first + windowSize);
      window.sort((a, b) => scores[b.id] - scores[a.id] || a.id - b.id);
      for (const frame of window.slice(0, keptPerWindow)) picked.add(frame.id);
    }

    return { picked, scores, coverageByFrame };
  }

  function simulate(scenarioId, budget, coverageWeight) {
    const scenario = scenarios.find(({ id }) => id === scenarioId);
    if (!scenario) throw new RangeError('Unknown frame simulator scenario');

    const windows = scenario.frames.length / windowSize;
    const keptPerWindow = budget / windows;
    if (!Number.isInteger(keptPerWindow) || keptPerWindow < 1 || keptPerWindow > windowSize) {
      throw new RangeError('Storage budget must keep an equal number of frames in each window');
    }
    if (!Number.isFinite(coverageWeight) || coverageWeight < 0 || coverageWeight > 1) {
      throw new RangeError('Coverage weight must be between 0 and 1');
    }

    return {
      fixed: rankWindows(scenario, keptPerWindow, coverageWeight, false),
      adaptive: rankWindows(scenario, keptPerWindow, coverageWeight, true),
    };
  }

  return { scenarios, windowSize, simulate };
})();
