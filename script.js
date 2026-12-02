const canvas = document.getElementById('board'), ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status'), modeSelect = document.getElementById('gameMode');
const endTurnBtn = document.getElementById('endTurnBtn'), soundBtn = document.getElementById('soundBtn');
let soundEnabled = true, audioCtx = null;

function playSound(type) {
  if (!soundEnabled) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const osc = audioCtx.createOscillator(), gain = audioCtx.createGain(), now = audioCtx.currentTime;
    osc.connect(gain); gain.connect(audioCtx.destination);
    if (type === 'select') {
      osc.type = 'sine'; osc.frequency.setValueAtTime(520, now);
      gain.gain.setValueAtTime(0.15, now); gain.gain.exponentialRampToValueAtTime(0.01, now + 0.08);
      osc.start(now); osc.stop(now + 0.08);
    } else if (type === 'move') {
      osc.type = 'triangle'; osc.frequency.setValueAtTime(300, now); osc.frequency.exponentialRampToValueAtTime(180, now + 0.12);
      gain.gain.setValueAtTime(0.25, now); gain.gain.exponentialRampToValueAtTime(0.01, now + 0.12);
      osc.start(now); osc.stop(now + 0.12);
    } else if (type === 'capture') {
      osc.type = 'sawtooth'; osc.frequency.setValueAtTime(220, now); osc.frequency.exponentialRampToValueAtTime(580, now + 0.18);
      gain.gain.setValueAtTime(0.3, now); gain.gain.exponentialRampToValueAtTime(0.01, now + 0.18);
      osc.start(now); osc.stop(now + 0.18);
    } else if (type === 'win') {
      osc.type = 'sine'; osc.frequency.setValueAtTime(440, now); osc.frequency.setValueAtTime(659, now + 0.25);
      gain.gain.setValueAtTime(0.3, now); gain.gain.exponentialRampToValueAtTime(0.01, now + 0.5);
      osc.start(now); osc.stop(now + 0.5);
    }
  } catch (e) {}
}

function toggleSound() {
  soundEnabled = !soundEnabled;
  soundBtn.innerText = soundEnabled ? "সাউন্ড: চালু" : "সাউন্ড: বন্ধ";
}

const rawCoords = "150,40;230,40;310,40;190,105;230,105;270,105;" +
  "70,170;150,170;230,170;310,170;390,170;" +
  "70,265;150,265;230,265;310,265;390,265;" +
  "70,360;150,360;230,360;310,360;390,360;" +
  "70,455;150,455;230,455;310,455;390,455;" +
  "70,550;150,550;230,550;310,550;390,550;" +
  "190,615;230,615;270,615;150,680;230,680;310,680";

const nodes = rawCoords.split(";").map(p => {
  const parts = p.split(",");
  return { x: Number(parts.at(0)), y: Number(parts.at(1)) };
});

const rawLines = "0-1-2;3-4-5;6-7-8-9-10;11-12-13-14-15;16-17-18-19-20;21-22-23-24-25;26-27-28-29-30;31-32-33;34-35-36;" +
  "6-11-16-21-26;7-12-17-22-27;1-4-8-13-18-23-28-32-35;9-14-19-24-29;10-15-20-25-30;" +
  "0-3-8-14-20;2-5-8-12-16;6-12-18-24-30;10-14-18-22-26;16-22-28-33-36;20-24-28-31-34";

const lines = rawLines.split(";").map(l => l.split("-").map(Number));
const edgePairs = new Array();
const jumpTriplets = new Array();

lines.forEach(line => {
  for (let i = 0; i < line.length - 1; i++) {
    edgePairs.push({ a: line.at(i), b: line.at(i + 1) });
  }
  for (let i = 0; i < line.length - 2; i++) {
    const p1 = line.at(i), p2 = line.at(i + 1), p3 = line.at(i + 2);
    jumpTriplets.push({ from: p1, mid: p2, to: p3 });
    jumpTriplets.push({ from: p3, mid: p2, to: p1 });
  }
});

let boardState = new Array(37).fill(0);
let turn = 1, selectedNode = null, isMultiJumping = false, gameOver = false;

function resetGame() {
  boardState.fill(0);
  for (let i = 0; i <= 15; i++) boardState.splice(i, 1, 1);
  for (let i = 21; i <= 36; i++) boardState.splice(i, 1, 2);
  turn = 1; selectedNode = null; isMultiJumping = false; gameOver = false;
  endTurnBtn.style.display = "none";
  updateStatus(); drawBoard();
}

function updateStatus() {
  const redCount = boardState.filter(x => x === 1).length;
  const blueCount = boardState.filter(x => x === 2).length;
  if (redCount === 0) { statusEl.innerText = "নীল দল জয়ী হয়েছে!"; gameOver = true; playSound('win'); }
  else if (blueCount === 0) { statusEl.innerText = "লাল দল জয়ী হয়েছে!"; gameOver = true; playSound('win'); }
  else {
    const isAI = modeSelect.value !== "pvp";
    const turnName = (turn === 2 && isAI) ? "কম্পিউটারের (নীল)" : (turn === 1 ? "লাল দলের" : "নীল দলের");
    statusEl.innerText = `${turnName} চাল (লাল: ${redCount}, নীল: ${blueCount})`;
  }
}

function areConnected(a, b) {
  return edgePairs.some(p => (p.a === a && p.b === b) || (p.a === b && p.b === a));
}

function getAvailableJumps(fromNode, player, state = boardState) {
  const jumps = new Array();
  jumpTriplets.forEach(t => {
    if (t.from === fromNode) {
      const midVal = state.at(t.mid), toVal = state.at(t.to);
      if (midVal !== 0 && midVal !== player && toVal === 0) {
        jumps.push({ from: t.from, mid: t.mid, to: t.to });
      }
    }
  });
  return jumps;
}

function endTurn() {
  isMultiJumping = false; selectedNode = null; endTurnBtn.style.display = "none";
  turn = turn === 1 ? 2 : 1;
  updateStatus(); drawBoard();
  if (!gameOver && turn === 2 && modeSelect.value !== "pvp") setTimeout(makeAIMove, 500);
}

canvas.addEventListener('click', (e) => {
  if (gameOver || (turn === 2 && modeSelect.value !== "pvp")) return;
  const rect = canvas.getBoundingClientRect();
  const clickX = (e.clientX - rect.left) * (canvas.width / rect.width);
  const clickY = (e.clientY - rect.top) * (canvas.height / rect.height);
  const clickedNode = nodes.findIndex(n => Math.hypot(n.x - clickX, n.y - clickY) < 23);
  if (clickedNode === -1) return;

  if (!isMultiJumping && boardState.at(clickedNode) === turn) {
    selectedNode = clickedNode; playSound('select'); drawBoard(); return;
  }

  if (selectedNode !== null && boardState.at(clickedNode) === 0) {
    if (!isMultiJumping && areConnected(selectedNode, clickedNode)) {
      boardState.splice(clickedNode, 1, turn); boardState.splice(selectedNode, 1, 0);
      playSound('move'); endTurn(); return;
    }
    const validJump = getAvailableJumps(selectedNode, turn).find(j => j.to === clickedNode);
    if (validJump) {
      boardState.splice(clickedNode, 1, turn); boardState.splice(validJump.mid, 1, 0); boardState.splice(selectedNode, 1, 0);
      selectedNode = clickedNode; playSound('capture');
      if (getAvailableJumps(selectedNode, turn).length > 0) {
        isMultiJumping = true; endTurnBtn.style.display = "inline-block";
        updateStatus(); statusEl.innerText += " - আরও খান বা 'চাল শেষ' চাপুন"; drawBoard();
      } else endTurn();
    }
  }
});

function isSquareDangerous(nodeIdx, state) {
  return jumpTriplets.some(t => t.mid === nodeIdx && state.at(t.from) === 1 && state.at(t.to) === 0);
}

function makeAIMove() {
  if (gameOver || turn !== 2) return;
  const isHard = modeSelect.value === "hard";
  const allJumps = new Array();
  for (let i = 0; i < nodes.length; i++) if (boardState.at(i) === 2) allJumps.push(...getAvailableJumps(i, 2));

  if (allJumps.length > 0) {
    let chosenJump = allJumps.at(0);
    if (isHard) {
      let bestScore = -999;
      allJumps.forEach(j => {
        const simState = boardState.slice();
        simState.splice(j.to, 1, 2); simState.splice(j.mid, 1, 0); simState.splice(j.from, 1, 0);
        let score = 10 + getAvailableJumps(j.to, 2, simState).length * 15 - (isSquareDangerous(j.to, simState) ? 8 : 0);
        if (score > bestScore) { bestScore = score; chosenJump = j; }
      });
    } else chosenJump = allJumps.at(Math.floor(Math.random() * allJumps.length));
    executeAIJumpChain(chosenJump); return;
  }

  const normalMoves = new Array();
  for (let i = 0; i < nodes.length; i++) {
    if (boardState.at(i) === 2) {
      edgePairs.forEach(pair => {
        const neighbor = pair.a === i ? pair.b : (pair.b === i ? pair.a : -1);
        if (neighbor !== -1 && boardState.at(neighbor) === 0) normalMoves.push({ from: i, to: neighbor });
      });
    }
  }

  if (normalMoves.length > 0) {
    let chosenMove = normalMoves.at(0);
    if (isHard) {
      let bestScore = -999;
      normalMoves.forEach(m => {
        let score = isSquareDangerous(m.from, boardState) ? 12 : 0;
        const simState = boardState.slice();
        simState.splice(m.to, 1, 2); simState.splice(m.from, 1, 0);
        if (isSquareDangerous(m.to, simState)) score -= 15;
        if (getAvailableJumps(m.to, 2, simState).length > 0) score += 8;
        score += (720 - nodes.at(m.to).y) * 0.01 + (m.to === 18 ? 4 : 0) + Math.random() * 2;
        if (score > bestScore) { bestScore = score; chosenMove = m; }
      });
    } else chosenMove = normalMoves.at(Math.floor(Math.random() * normalMoves.length));
    boardState.splice(chosenMove.to, 1, 2); boardState.splice(chosenMove.from, 1, 0);
    playSound('move'); endTurn();
  } else { statusEl.innerText = "লাল দল জয়ী! কম্পিউটারের চাল নেই।"; gameOver = true; playSound('win'); }
}

function executeAIJumpChain(jump) {
  boardState.splice(jump.to, 1, 2); boardState.splice(jump.mid, 1, 0); boardState.splice(jump.from, 1, 0);
  selectedNode = jump.to; playSound('capture'); drawBoard();
  const nextJumps = getAvailableJumps(jump.to, 2);
  if (nextJumps.length > 0) setTimeout(() => executeAIJumpChain(nextJumps.at(0)), 450);
  else endTurn();
}

function drawBoard() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "#5c240c"; ctx.lineWidth = 3.5;
  edgePairs.forEach(pair => {
    const nA = nodes.at(pair.a), nB = nodes.at(pair.b);
    ctx.beginPath(); ctx.moveTo(nA.x, nA.y); ctx.lineTo(nB.x, nB.y); ctx.stroke();
  });

  let possibleTargets = new Array();
  if (selectedNode !== null && !(turn === 2 && modeSelect.value !== "pvp")) {
    possibleTargets = getAvailableJumps(selectedNode, turn).map(j => j.to);
  }

  nodes.forEach((n, idx) => {
    if (possibleTargets.includes(idx)) {
      ctx.beginPath(); ctx.arc(n.x, n.y, 11, 0, Math.PI * 2);
      ctx.fillStyle = "#2e7d32"; ctx.fill();
    }
    const piece = boardState.at(idx);
    if (piece !== 0) {
