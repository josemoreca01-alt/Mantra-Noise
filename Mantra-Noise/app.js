const ctx = new (window.AudioContext || window.webkitAudioContext)();
let interval = null;

const sequencer = document.getElementById('sequencer');
const modulator = document.getElementById('modulator');
const grid = [];
const modGrid = [];

const volumeSlider = document.getElementById('volumeSlider');
const bpmInput = document.getElementById('bpm');

let binauralOscL, binauralOscR, binauralGainNode;

function startBinauralBase() {
  binauralOscL = ctx.createOscillator();
  binauralOscR = ctx.createOscillator();
  binauralGainNode = ctx.createGain();

  binauralOscL.type = "sine";
  binauralOscR.type = "sine";

  binauralOscL.connect(binauralGainNode);
  binauralOscR.connect(binauralGainNode);
  binauralGainNode.connect(ctx.destination);

  binauralOscL.start();
  binauralOscR.start();

  binauralOscL.frequency.value = 34 - 5;
  binauralOscR.frequency.value = 34 + 5;
  binauralGainNode.gain.value = parseFloat(volumeSlider.value);
}

function modulateBinauralFromModCell(index) {
  const modCell = modGrid[index % 8];
  if (!modCell.active) {
    binauralOscL.frequency.setValueAtTime(34 - 5, ctx.currentTime);
    binauralOscR.frequency.setValueAtTime(34 + 5, ctx.currentTime);
    binauralGainNode.gain.setValueAtTime(parseFloat(volumeSlider.value), ctx.currentTime);
    return;
  }

  const x = modCell.x;
  const y = modCell.y;
  const freq = 34 + x * 200;
  const volume = y;

  binauralOscL.frequency.setValueAtTime(freq - 5, ctx.currentTime);
  binauralOscR.frequency.setValueAtTime(freq + 5, ctx.currentTime);
  binauralGainNode.gain.setValueAtTime(volume, ctx.currentTime);
}

function drawCircle(ctx2d, x, y, colored) {
  ctx2d.clearRect(0, 0, 60, 60);
  ctx2d.beginPath();
  ctx2d.arc(x * 60, y * 60, 8, 0, 2 * Math.PI);
  ctx2d.fillStyle = colored ? `rgb(${x * 255},${y * 255},${(1 - x) * 255})` : "#444";
  ctx2d.fill();
}

function updateCellVisual(step, ctx2d, cell) {
  if (cell.active) {
    step.style.backgroundColor = `rgb(${cell.x * 255},${cell.y * 255},${(1 - cell.x) * 255})`;
    drawCircle(ctx2d, cell.x, cell.y, false);
  } else {
    step.style.backgroundColor = "#222";
    drawCircle(ctx2d, cell.x, cell.y, true);
  }
}

for (let row = 0; row < 2; row++) {
  const rowDiv = document.createElement('div');
  rowDiv.classList.add('row');

  for (let col = 0; col < 16; col++) {
    const index = row * 16 + col;
    const step = document.createElement('div');
    step.classList.add('step');

    const canvas = document.createElement('canvas');
    canvas.width = 60;
    canvas.height = 60;
    step.appendChild(canvas);

    const cell = { active: false, x: 0.5, y: 0.5 };
    grid[index] = cell;

    const ctx2d = canvas.getContext('2d');
    updateCellVisual(step, ctx2d, cell);

    canvas.onclick = (e) => {
      const rect = canvas.getBoundingClientRect();
      cell.x = (e.clientX - rect.left) / canvas.width;
      cell.y = (e.clientY - rect.top) / canvas.height;
      cell.active = !cell.active;
      step.classList.toggle('active', cell.active);
      updateCellVisual(step, ctx2d, cell);
    };

    rowDiv.appendChild(step);
  }

  sequencer.prepend(rowDiv);
}

function animateModCell(cell) {
  if (!cell.active) return;
  const ctx2d = cell.ctx2d;
  const t = Date.now() * 0.002;
  ctx2d.clearRect(0, 0, 100, 100);
  ctx2d.beginPath();
  for (let x = 0; x < 100; x++) {
    const y = 50 + Math.sin((x + t * 50) * cell.x * 0.1) * 30 * cell.y;
    ctx2d.lineTo(x, y);
  }
  const r = Math.floor(cell.x * 255);
  const g = Math.floor(cell.y * 255);
  const b = Math.floor((1 - cell.x) * 255);
  ctx2d.strokeStyle = `rgb(${r},${g},${b})`;
  ctx2d.lineWidth = 2;
  ctx2d.stroke();
}

function animateModCells() {
  modGrid.forEach(animateModCell);
  requestAnimationFrame(animateModCells);
}
animateModCells();

for (let i = 0; i < 8; i++) {
  const cellDiv = document.createElement('div');
  cellDiv.classList.add('mod-cell');

  const canvas = document.createElement('canvas');
  canvas.width = 100;
  canvas.height = 100;
  cellDiv.appendChild(canvas);

  const cell = { active: false, x: 0.5, y: 0.5, ctx2d: canvas.getContext('2d') };
  modGrid.push(cell);

  canvas.onclick = (e) => {
    const rect = canvas.getBoundingClientRect();
    cell.x = (e.clientX - rect.left) / canvas.width;
    cell.y = (e.clientY - rect.top) / canvas.height;
    cell.active = !cell.active;
  };

  modulator.appendChild(cellDiv);
}

function playStep(stepIndex) {
  const cell = grid[stepIndex];
  if (cell.active) {
    const x = cell.x;
    const y = cell.y;

    const duration = 0.2 * (1 - x); // duración fija, ya no usa slider
    const freq = 34 + x * 200;
    const volume = parseFloat(volumeSlider.value) * y;

    const bufferSize = ctx.sampleRate * duration;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.sin(i * x * 0.1) * Math.cos(i * y * 0.1) * (Math.random() * 2 - 1);
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gainNode = ctx.createGain();
    gainNode.gain.value = volume;
    source.connect(gainNode).connect(ctx.destination);
    source.start();
  }

  modulateBinauralFromModCell(stepIndex);
}

document.getElementById('start').onclick = () => {
  ctx.resume().then(() => {
    startBinauralBase();
    let step = 0;
    interval = setInterval(() => {
      playStep(step);
      step = (step + 1) % 32;
    }, 60000 / parseInt(bpmInput.value));
  });
};

document.getElementById('stop').onclick = () => {
  clearInterval(interval);
  if (binauralOscL) binauralOscL.stop();
  if (binauralOscR) binauralOscR.stop();
};

document.getElementById('save').onclick = () => {
  const preset = {
    bpm: bpmInput.value,
    volume: volumeSlider.value,
    cells: grid.map(cell => ({
      active: cell.active,
      x: cell.x,
      y: cell.y
    })),
    modCells: modGrid.map(cell => ({
      active: cell.active,
      x: cell.x,
      y: cell.y
    }))
  };
  localStorage.setItem('mantraPresetAlpha4', JSON.stringify(preset));
};

document.getElementById('load').onclick = () => {
  const preset = JSON.parse(localStorage.getItem('mantraPresetAlpha4'));
  if (!preset) return;

  bpmInput.value = preset.bpm;
  volumeSlider.value = preset.volume;

  preset.cells.forEach((cellData, i) => {
    const cell = grid[i];
    cell.active = cellData.active;
    cell.x = cellData.x;
    cell.y = cellData.y;

    const row = Math.floor(i / 16);
    const col = i % 16;
    const stepDiv = sequencer.children[1 - row].children[col];
    const canvas = stepDiv.querySelector('canvas');
    const ctx2d = canvas.getContext('2d');
    stepDiv.classList.toggle('active', cell.active);
    updateCellVisual(stepDiv, ctx2d, cell);
  });

  preset.modCells.forEach((cellData, i) => {
    const cell = modGrid[i];
    cell.active = cellData.active;
    cell.x = cellData.x;
    cell.y = cellData.y;
    drawModCell(cell);
  });
};
