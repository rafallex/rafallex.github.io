// Original vector-style scenes painted at a shared size for the viewer and filmstrip.
const drawSimulatorFrame = (() => {
  const width = 640;
  const height = 352;
  const styles = {
    clear: {
      sky: '#396a6a', haze: '#d3b88a', sun: '#ffde9a', far: '#77948a',
      hill: '#54756a', ground: '#294e43', verge: '#6e8475',
      asphalt: '#263c3d', paint: '#cdd2b6', trees: '#1d403b', lights: '#ffbd94',
    },
    rain: {
      sky: '#1d3644', haze: '#819993', sun: null, far: '#637b82',
      hill: '#415e69', ground: '#203e46', verge: '#527179',
      asphalt: '#172c37', paint: '#aabebf', trees: '#173945', lights: '#ff8b79',
    },
    dusk: {
      sky: '#273048', haze: '#bf877b', sun: '#ffd0a6', far: '#827a87',
      hill: '#55546b', ground: '#2c3b4a', verge: '#636b77',
      asphalt: '#252e3d', paint: '#c8b7b0', trees: '#26354a', lights: '#ff9b80',
    },
  };

  function polygon(context, points, fill) {
    context.beginPath();
    points.forEach(([x, y], i) => {
      if (i === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
    context.closePath();
    context.fillStyle = fill;
    context.fill();
  }

  function line(context, points, stroke, weight) {
    context.beginPath();
    points.forEach(([x, y], i) => {
      if (i === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
    context.strokeStyle = stroke;
    context.lineWidth = weight;
    context.stroke();
  }

  function gradient(context, top, bottom, start, end) {
    const fill = context.createLinearGradient(0, top, 0, bottom);
    fill.addColorStop(0, start);
    fill.addColorStop(1, end);
    return fill;
  }

  function randomFrom(seed) {
    let number = seed + 1;
    return () => {
      number = (Math.imul(number, 1664525) + 1013904223) >>> 0;
      return number / 4294967296;
    };
  }

  function paintSky(context, theme, weather, horizon, random) {
    context.fillStyle = gradient(context, 0, horizon + 16, theme.sky, theme.haze);
    context.fillRect(0, 0, width, height);

    if (theme.sun) {
      const x = weather === 'dusk' ? 485 : 140;
      const y = horizon - (weather === 'dusk' ? 25 : 62);
      const radius = weather === 'dusk' ? 20 : 16;
      const halo = context.createRadialGradient(x, y, radius, x, y, radius * 2.8);
      halo.addColorStop(0, theme.sun + '88');
      halo.addColorStop(1, theme.sun + '00');
      context.fillStyle = halo;
      context.fillRect(x - radius * 3, y - radius * 3, radius * 6, radius * 6);
      context.beginPath();
      context.arc(x, y, radius, 0, Math.PI * 2);
      context.fillStyle = theme.sun;
      context.fill();
    }

    context.save();
    context.globalAlpha = weather === 'rain' ? 0.21 : 0.15;
    for (let i = 0; i < 10; i += 1) {
      const x = random() * width;
      const y = 16 + random() * (horizon - 25);
      const halfLength = 12 + random() * 95;
      line(context, [[x - halfLength, y + 3], [x, y], [x + halfLength, y + 2]], theme.haze, 1 + random() * 2);
    }
    context.restore();

    const farRidge = [[0, horizon + 5], [0, horizon - 15], [56, horizon - 23], [119, horizon - 29],
      [167, horizon - 14], [214, horizon - 20], [276, horizon + 2], [344, horizon - 11],
      [401, horizon - 12], [464, horizon - 33], [538, horizon - 15], [591, horizon - 28],
      [width, horizon - 12], [width, horizon + 15]];
    const nearRidge = [[0, horizon + 27], [0, horizon - 1], [43, horizon - 10], [108, horizon + 2],
      [145, horizon - 3], [209, horizon + 12], [283, horizon + 10], [388, horizon + 9],
      [441, horizon + 2], [496, horizon - 4], [574, horizon + 4], [width, horizon - 7], [width, horizon + 26]];
    polygon(context, farRidge, theme.far);
    polygon(context, nearRidge, theme.hill);
    context.fillStyle = gradient(context, horizon + 6, height, theme.hill, theme.ground);
    context.fillRect(0, horizon + 6, width, height - horizon - 6);
  }

  function perspective(frame, horizon) {
    const bend = Math.sin(frame.id * 0.31) * 44;
    const vanishingPoint = width / 2 + bend * 0.6;
    const edge = frame.road === 'urban' ? 340 : 414;
    return (depth, offset) => {
      const center = vanishingPoint - bend * 0.6 * depth + Math.sin(Math.PI * depth) * bend * 0.7;
      const span = 5 + edge * depth ** 1.16;
      return [center + offset * span, horizon + depth * (height + 22 - horizon)];
    };
  }

  function roadStrip(context, project, start, end, left, right, fill) {
    const leftEdge = [];
    const rightEdge = [];
    for (let i = 0; i <= 12; i += 1) {
      const depth = start + (end - start) * i / 12;
      leftEdge.push(project(depth, left));
      rightEdge.unshift(project(depth, right));
    }
    polygon(context, leftEdge.concat(rightEdge), fill);
  }

  function paintRoad(context, theme, frame, horizon, project, random) {
    roadStrip(context, project, 0, 1, -1.12, 1.12, theme.verge);
    roadStrip(context, project, 0, 1, -1, 1, gradient(context, horizon, height, theme.hill, theme.asphalt));
    for (const edge of [-0.93, 0.93]) {
      roadStrip(context, project, 0.018, 1, edge - 0.011, edge + 0.011, theme.paint);
    }

    const separators = frame.road === 'urban' ? [0] : [-0.31, 0.31];
    for (const separator of separators) {
      const phase = frame.id % 7 / 30;
      for (let i = -1; i < 10; i += 1) {
        const start = Math.max(0, (i + phase) / 9) ** 2.35;
        const end = Math.min(1, Math.max(0, (i + 0.54 + phase) / 9) ** 2.35);
        if (start < end) roadStrip(context, project, start, end, separator - 0.012, separator + 0.012, theme.paint);
      }
    }

    context.save();
    context.globalAlpha = 0.27;
    for (let i = 0; i < 54; i += 1) {
      const depth = 0.09 + 0.91 * random();
      const offset = (random() - 0.5) * 1.76;
      const [x, y] = project(depth, offset);
      const length = (1 + random() * 9) * depth;
      line(context, [[x, y], [x + length, y]], theme.verge, 0.45);
    }
    context.restore();
  }

  function pine(context, x, y, size, color) {
    const stem = size * 0.08;
    context.fillStyle = color;
    context.fillRect(x - stem / 2, y - size * 0.23, stem, size * 0.23);
    for (let i = 0; i < 3; i += 1) {
      const level = i / 3;
      const tip = y - size * (1 - level * 0.55);
      const half = size * (0.17 + level * 0.1);
      polygon(context, [[x, tip], [x + half, tip + size * 0.53], [x - half, tip + size * 0.53]], color);
    }
  }

  function building(context, x, y, size, weather, theme, random) {
    const breadth = size * (0.48 + random() * 0.38);
    const roof = y - size;
    const side = size * 0.18;
    polygon(context, [[x, roof], [x + side, roof - side * 0.55],
      [x + breadth + side, roof - side * 0.55], [x + breadth, roof]], theme.verge);
    polygon(context, [[x + breadth, roof], [x + breadth + side, roof - side * 0.55],
      [x + breadth + side, y - side * 0.55], [x + breadth, y]], theme.trees);
    context.fillStyle = theme.hill;
    context.fillRect(x, roof, breadth, size);
    for (let row = 1; row < 5; row += 1) {
      for (let column = 1; column < 4; column += 1) {
        const lit = weather === 'dusk' && random() > 0.6;
        context.fillStyle = lit ? '#dcb788' : theme.trees;
        context.fillRect(x + breadth * column / 4.5, roof + size * row / 5.2, breadth * 0.1, size * 0.095);
      }
    }
  }

  function paintRoadside(context, theme, frame, project, random) {
    for (let i = 1; i < 11; i += 1) {
      const depth = (i / 11) ** 1.9;
      for (const side of [-1, 1]) {
        const [x, y] = project(depth, side * (1.35 + random() * 0.42));
        if (frame.road === 'urban') {
          const buildingX = side < 0 ? x - depth * 65 : x;
          building(context, buildingX, y, 14 + depth * (35 + random() * 73), frame.weather, theme, random);
        } else {
          const size = 8 + depth * (31 + random() * 108);
          pine(context, x, y, size, theme.trees);
        }
      }
    }

    if (frame.road === 'urban') {
      for (let i = 1; i <= 7; i += 1) {
        const depth = (i / 7) ** 2 * 0.77;
        const [x, y] = project(depth, 1.05);
        const size = 3 + depth * 59;
        line(context, [[x, y], [x, y - size], [x - size * 0.31, y - size]], theme.trees, 0.7 + depth * 2.3);
        if (frame.weather !== 'clear') {
          line(context, [[x - size * 0.35, y - size], [x - size * 0.2, y - size]], '#e4b481', 1 + depth);
        }
      }
    }

    if (frame.road === 'motorway') {
      for (const side of [-1, 1]) {
        roadStrip(context, project, 0.02, 0.97, side * 1.04 - 0.01, side * 1.04 + 0.01, theme.paint);
        for (let i = 1; i <= 9; i += 1) {
          const depth = (i / 10) ** 2;
          const [x, y] = project(depth, side * 1.045);
          line(context, [[x, y - 2 - depth * 6], [x, y + 2 + depth * 8]], theme.verge, 1 + depth * 2);
        }
      }
    }
  }

  function paintWorks(context, frame, project) {
    for (let i = 1; i < 11; i += 1) {
      const depth = ((i + (frame.id % 4) * 0.21) / 12) ** 1.92;
      const [x, y] = project(depth, 0.48 + depth * 0.26);
      const size = 1.5 + depth * 20;
      polygon(context, [[x, y - size * 1.3], [x + size * 0.45, y], [x - size * 0.45, y]], '#ed8e59');
      line(context, [[x - size * 0.2, y - size * 0.46], [x + size * 0.2, y - size * 0.46]], '#fde0b7', 0.6 + size * 0.12);
      line(context, [[x - size * 0.52, y], [x + size * 0.52, y]], '#673f36', 0.7 + depth);
    }
    const [x, y] = project(0.52, 1.12);
    line(context, [[x, y], [x, y - 30]], '#514c42', 2);
    polygon(context, [[x, y - 46], [x + 14, y - 33], [x, y - 20], [x - 14, y - 33]], '#eda05f');
    line(context, [[x, y - 39], [x, y - 31]], '#5a473e', 2);
    line(context, [[x, y - 28], [x, y - 27]], '#5a473e', 2);
  }

  function paintTraffic(context, theme, frame, project) {
    const cars = [
      [0.13 + (frame.id % 4) * 0.027, -0.56, '#77949b'],
      [0.27 + (frame.id % 6) * 0.031, 0.12, '#557981'],
      [0.57 - (frame.id % 5) * 0.024, frame.road === 'works' ? -0.42 : 0.57, '#8aada0'],
    ];
    for (const [depth, lane, color] of cars) {
      const [x, y] = project(depth, lane);
      const size = 4 + depth * 44;
      context.fillStyle = '#0c252f55';
      context.beginPath();
      context.ellipse(x, y, size * 0.61, size * 0.18, 0, 0, Math.PI * 2);
      context.fill();
      polygon(context, [[x - size * 0.51, y], [x - size * 0.51, y - size * 0.27],
        [x - size * 0.31, y - size * 0.62], [x + size * 0.29, y - size * 0.62],
        [x + size * 0.49, y - size * 0.27], [x + size * 0.49, y]], color);
      polygon(context, [[x - size * 0.35, y - size * 0.25], [x - size * 0.24, y - size * 0.52],
        [x + size * 0.24, y - size * 0.52], [x + size * 0.35, y - size * 0.25]], theme.asphalt);
      for (const side of [-1, 1]) {
        const lampX = x + size * side * 0.34;
        if (frame.weather !== 'clear') {
          context.fillStyle = theme.lights + '35';
          context.fillRect(lampX - size * 0.12, y, size * 0.24, size * 0.25);
        }
        line(context, [[lampX - size * 0.08, y - size * 0.14], [lampX + size * 0.08, y - size * 0.14]], theme.lights, 0.7 + depth * 2);
      }
    }
  }

  function paintRain(context, random, horizon) {
    const veil = gradient(context, horizon - 42, horizon + 127, '#afced000', '#afced022');
    context.fillStyle = veil;
    context.fillRect(0, horizon - 42, width, 169);
    for (let i = 0; i < 86; i += 1) {
      const x = random() * width;
      const y = 8 + random() * (height - 10);
      const length = 4 + random() * 15;
      const color = i % 4 ? '#c8e5e624' : '#c8e5e65c';
      line(context, [[x, y], [x - length * 0.29, y + length]], color, 0.7 + random() * 0.7);
    }
  }

  function paintWindshield(context) {
    const shade = context.createRadialGradient(width / 2, height * 0.43, height * 0.4,
      width / 2, height * 0.46, width * 0.59);
    shade.addColorStop(0, '#08161b00');
    shade.addColorStop(1, '#08161b8c');
    context.fillStyle = shade;
    context.fillRect(0, 0, width, height);

    context.beginPath();
    context.moveTo(0, height);
    context.lineTo(0, height - 33);
    context.bezierCurveTo(128, height - 4, width - 113, height - 18, width, height - 34);
    context.lineTo(width, height);
    context.closePath();
    context.fillStyle = '#0c1e26';
    context.fill();
  }

  return (canvas, frame) => {
    const context = canvas.getContext('2d');
    if (!context) return;

    const random = randomFrom(frame.id * 317 + (frame.road === 'motorway' ? 19 : 53));
    const theme = styles[frame.weather];
    const horizon = 127 + Math.cos(frame.id * 0.47) * 7;
    const project = perspective(frame, horizon);
    context.save();
    context.scale(canvas.width / width, canvas.height / height);
    paintSky(context, theme, frame.weather, horizon, random);
    paintRoad(context, theme, frame, horizon, project, random);
    paintRoadside(context, theme, frame, project, random);
    if (frame.road === 'works') paintWorks(context, frame, project);
    paintTraffic(context, theme, frame, project);
    if (frame.weather === 'rain') paintRain(context, random, horizon);
    paintWindshield(context);
    context.restore();
  };
})();
