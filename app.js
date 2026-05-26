const topics = [
  {
    title: "一次勇敢的嘗試",
    prompts: ["事情發生在什麼時候？", "你原本擔心什麼？", "最後學到了什麼？"],
    example: "大家好，今天我要分享一次勇敢的嘗試。以前我很害怕站在大家面前說話，直到有一天，我決定勇敢舉起手。"
  },
  {
    title: "我最敬佩的人",
    prompts: ["他是誰？", "哪件事情讓你敬佩？", "你想向他學習什麼？"],
    example: "大家好，我最敬佩的人是我的奶奶。她總是用笑容照顧全家，也教我遇到困難不要輕易放棄。"
  },
  {
    title: "如果我是校長",
    prompts: ["你想改變學校哪件事？", "同學會得到什麼幫助？", "你會怎麼完成？"],
    example: "大家好，如果我是校長，我想在學校設置一座閱讀花園，讓每個孩子都能找到喜歡的書。"
  },
  {
    title: "難忘的一天",
    prompts: ["那天發生了什麼？", "你的心情如何改變？", "為什麼到現在還記得？"],
    example: "大家好，在我的記憶裡，有一天像一張亮晶晶的照片，因為我第一次靠自己完成困難的事情。"
  },
  {
    title: "手機帶來的方便與煩惱",
    prompts: ["它幫助了你什麼？", "可能造成什麼問題？", "你建議怎麼使用？"],
    example: "大家好，手機就像一位快速的幫手，可以讓我們找到資料，但一直看螢幕也可能錯過身旁美好的事情。"
  },
  {
    title: "保護地球，我能做到的事",
    prompts: ["你看到什麼環境問題？", "你已經做了什麼？", "邀請大家一起做什麼？"],
    example: "大家好，地球是我們共同的家。保護它不一定要做大事，從帶水壺和少用塑膠袋就能開始。"
  }
];

const gradeTargets = {
  lower: { charsPerMinute: 80, connectors: ["因為", "所以", "後來"] },
  middle: { charsPerMinute: 120, connectors: ["首先", "接著", "最後", "因為", "所以"] },
  upper: { charsPerMinute: 150, connectors: ["首先", "此外", "然而", "最後", "因此"] }
};

const elementIds = [
  "grade", "duration", "topicSelect", "customWrap", "customTopic", "activeTopic",
  "speakingPrompts", "randomTopic", "newTip", "readExample", "coachSpeech",
  "phaseLabel", "timer", "timerProgress", "prepareButton", "speakButton",
  "stopButton", "micStatus", "transcript", "evaluateButton", "emptyReport",
  "report", "totalScore", "scoreMessage", "scoreBars", "strengths",
  "improvements", "missionText", "historyList", "clearHistory", "cameraVideo",
  "snapshotCanvas", "cameraPlaceholder", "startCamera", "captureMoment", "stopCamera",
  "cameraStatus", "postureCheck", "eyeCheck", "smileCheck", "gestureCheck",
  "visualEvaluate", "visualReport", "visualScore", "visualBars", "visualAdvice"
];
const els = Object.fromEntries(elementIds.map((id) => [id, document.getElementById(id)]));

let selectedTopic = topics[0];
let timerId = null;
let secondsLeft = Number(els.duration.value);
let phaseDuration = secondsLeft;
let speakingElapsed = 0;
let isSpeaking = false;
let recognition = null;
let finalTranscript = "";
let cameraStream = null;
let faceDetector = null;
let visualTimer = null;
let visualSamples = [];

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));
}

function populateTopics() {
  topics.forEach((topic, index) => {
    const option = document.createElement("option");
    option.value = String(index);
    option.textContent = topic.title;
    els.topicSelect.appendChild(option);
  });
  const customOption = document.createElement("option");
  customOption.value = "custom";
  customOption.textContent = "我想自己出題";
  els.topicSelect.appendChild(customOption);
}

function setTopic(topic) {
  selectedTopic = topic;
  els.activeTopic.textContent = topic.title;
  els.speakingPrompts.innerHTML = topic.prompts.map((prompt) => `<div>${prompt}</div>`).join("");
}

function formatTime(seconds) {
  const safe = Math.max(0, seconds);
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
}

function resetClock() {
  clearInterval(timerId);
  isSpeaking = false;
  secondsLeft = Number(els.duration.value);
  phaseDuration = secondsLeft;
  speakingElapsed = 0;
  els.timer.textContent = formatTime(secondsLeft);
  els.timerProgress.style.width = "0%";
  els.phaseLabel.textContent = "準備好了嗎？";
  els.prepareButton.disabled = false;
  els.speakButton.disabled = false;
  els.stopButton.classList.add("hidden");
  stopRecognition();
}

function runTimer(seconds, label, onComplete) {
  clearInterval(timerId);
  secondsLeft = seconds;
  phaseDuration = seconds;
  els.phaseLabel.textContent = label;
  els.timer.textContent = formatTime(secondsLeft);
  els.timerProgress.style.width = "0%";
  timerId = setInterval(() => {
    secondsLeft -= 1;
    if (isSpeaking) speakingElapsed += 1;
    els.timer.textContent = formatTime(secondsLeft);
    els.timerProgress.style.width = `${((phaseDuration - secondsLeft) / phaseDuration) * 100}%`;
    if (secondsLeft <= 0) {
      clearInterval(timerId);
      onComplete();
    }
  }, 1000);
}

function startPreparation() {
  isSpeaking = false;
  stopRecognition();
  els.prepareButton.disabled = true;
  els.coachSpeech.textContent = "想一想：開頭打招呼，中間說故事，結尾分享收穫。鏡頭中記得站穩、抬頭。";
  runTimer(30, "準備時間：想好三個重點", () => {
    els.phaseLabel.textContent = "準備完成，可以上台了！";
    els.timer.textContent = formatTime(Number(els.duration.value));
    els.timerProgress.style.width = "0%";
    els.speakButton.disabled = false;
    els.coachSpeech.textContent = "深呼吸，肩膀放鬆。按下開始演講就上場囉！";
  });
}

function startSpeech() {
  clearInterval(timerId);
  isSpeaking = true;
  speakingElapsed = 0;
  finalTranscript = els.transcript.value.trim();
  visualSamples = [];
  els.prepareButton.disabled = true;
  els.speakButton.disabled = true;
  els.stopButton.classList.remove("hidden");
  els.coachSpeech.textContent = "我正在仔細聽。面向鏡頭、慢慢說，把故事分享給大家！";
  startRecognition();
  runTimer(Number(els.duration.value), "演講進行中", finishSpeech);
}

function finishSpeech() {
  if (!isSpeaking) return;
  isSpeaking = false;
  clearInterval(timerId);
  stopRecognition();
  els.phaseLabel.textContent = "完成演講，請查看兩份評量！";
  els.stopButton.classList.add("hidden");
  els.prepareButton.disabled = false;
  els.speakButton.disabled = false;
  els.coachSpeech.textContent = "你完成了！現在評量演講內容，也別忘了看看自己的台風。";
}

function setupRecognition() {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) {
    els.micStatus.textContent = "此瀏覽器沒有語音轉文字功能，請輸入或貼上內容後評分。";
    return;
  }
  recognition = new Recognition();
  recognition.lang = "zh-TW";
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.onresult = (event) => {
    let interim = "";
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      if (event.results[i].isFinal) finalTranscript += event.results[i][0].transcript;
      else interim += event.results[i][0].transcript;
    }
    els.transcript.value = `${finalTranscript}${interim}`;
  };
  recognition.onerror = () => {
    els.micStatus.classList.remove("active");
    els.micStatus.textContent = "無法使用麥克風，仍可輸入演講內容完成練習。";
  };
  recognition.onend = () => {
    if (isSpeaking) {
      try { recognition.start(); } catch (error) { els.micStatus.classList.remove("active"); }
    }
  };
}

function startRecognition() {
  if (!recognition) return;
  try {
    recognition.start();
    els.micStatus.classList.add("active");
    els.micStatus.innerHTML = '<span class="dot"></span>正在聽你演講，文字會自動記錄在下方。';
  } catch (error) {
    els.micStatus.textContent = "麥克風正在啟動中，也可以直接輸入內容。";
  }
}

function stopRecognition() {
  if (recognition) recognition.stop();
  els.micStatus.classList.remove("active");
}

function countMatches(text, terms) {
  return terms.filter((term) => text.includes(term)).length;
}

function evaluateSpeech() {
  if (isSpeaking) finishSpeech();
  const text = els.transcript.value.replace(/\s+/g, "").trim();
  if (text.length < 8) {
    els.coachSpeech.textContent = "我還沒聽到足夠的內容。先說一小段，或把講稿輸入框框裡喔！";
    els.transcript.focus();
    return;
  }
  const targetSeconds = Number(els.duration.value);
  const measuredSeconds = speakingElapsed || Math.min(targetSeconds, Math.max(30, Math.round(text.length / 2)));
  const targetChars = gradeTargets[els.grade.value].charsPerMinute * targetSeconds / 60;
  const lengthRatio = text.length / targetChars;
  const hasGreeting = /(大家好|各位老師|各位同學|評審)/.test(text);
  const hasEnding = /(謝謝大家|我的分享|我的演講|以上|謝謝)/.test(text);
  const connectorCount = countMatches(text, gradeTargets[els.grade.value].connectors);
  const detailCount = countMatches(text, ["有一天", "記得", "例如", "當時", "看見", "聽到", "感到", "我覺得", "學到"]);
  const fillerMatches = text.match(/(然後|就是|那個|嗯|呃)/g) || [];
  const timingAccuracy = Math.max(0, 1 - Math.abs(measuredSeconds - targetSeconds) / targetSeconds);
  const content = Math.min(40, Math.round(15 + Math.min(lengthRatio, 1) * 14 + Math.min(detailCount, 3) * 4));
  const structure = Math.min(20, 6 + (hasGreeting ? 4 : 0) + (hasEnding ? 4 : 0) + Math.min(connectorCount, 3) * 2);
  const expression = Math.min(25, Math.max(9, Math.round(18 + Math.min(detailCount, 2) * 3 - Math.min(fillerMatches.length, 4) * 2)));
  const timing = Math.min(15, Math.round(5 + timingAccuracy * 10));
  const total = content + structure + expression + timing;
  const strengths = [];
  const improvements = [];
  if (hasGreeting) strengths.push("你有禮貌地向聽眾開場，大家知道演講開始了。");
  if (detailCount >= 2) strengths.push("內容裡有感受或畫面，聽眾更容易跟著故事走。");
  if (hasEnding) strengths.push("你有完整的結尾，演講聽起來很有收束感。");
  if (timingAccuracy >= 0.75) strengths.push("時間掌握得不錯，已經有比賽節奏了。");
  if (!strengths.length) strengths.push("你願意把想法說出來，這是成為演說家的第一步。");
  if (!hasGreeting) improvements.push("試著用「各位老師、各位同學，大家好」開始演講。");
  if (connectorCount < 2) improvements.push("加入「首先、接著、最後」來整理故事順序。");
  if (!hasEnding) improvements.push("最後說出你的收穫，再用「謝謝大家」漂亮結束。");
  if (lengthRatio < 0.62) improvements.push("內容還可以更豐富，補上一件發生過的小事情。");
  if (fillerMatches.length >= 3) improvements.push("練習停頓和吸氣，減少「然後、就是、嗯」等口頭禪。");
  if (!improvements.length) improvements.push("下一次試著抬頭看聽眾，把重要句子說得更響亮。");
  const lowest = [
    { name: "內容", score: content / 40 }, { name: "結構", score: structure / 20 },
    { name: "表達", score: expression / 25 }, { name: "時間", score: timing / 15 }
  ].sort((a, b) => a.score - b.score)[0].name;
  const missions = {
    內容: "再說一次，加入一個「當時我看到、聽到或感覺到」的細節。",
    結構: "用三張小卡寫下「開始、中間、結尾」，照順序說一次。",
    表達: "對著鏡頭練一次，每句重點後停一秒，讓聲音更穩。",
    時間: "開啟計時再挑戰一次，目標在結束前 10 秒說完結尾。"
  };
  showReport({ total, content, structure, expression, timing, strengths, improvements, mission: missions[lowest] });
  saveHistory(total);
  els.coachSpeech.textContent = total >= 85 ? "太精彩了！再搭配穩定台風，就很有比賽魅力。"
    : "完成小老師任務，再配合台風攝影棚練一次，會更進步。";
}

function showReport(result) {
  els.emptyReport.classList.add("hidden");
  els.report.classList.remove("hidden");
  els.totalScore.textContent = String(result.total);
  els.scoreMessage.textContent = result.total >= 85 ? "掌聲送給你！已經很接近比賽高手。"
    : result.total >= 65 ? "很好的開始，把故事再說清楚一點。" : "你完成挑戰了，下一次一定會更穩。";
  els.scoreBars.innerHTML = renderBars([
    ["內容", result.content, 40], ["結構", result.structure, 20],
    ["表達", result.expression, 25], ["時間", result.timing, 15]
  ]);
  els.strengths.innerHTML = result.strengths.slice(0, 3).map((note) => `<li>${note}</li>`).join("");
  els.improvements.innerHTML = result.improvements.slice(0, 3).map((note) => `<li>${note}</li>`).join("");
  els.missionText.textContent = result.mission;
}

function renderBars(scores) {
  return scores.map(([label, score, maximum]) =>
    `<div class="bar-row"><span>${label}</span><div class="bar-track"><div style="width:${score / maximum * 100}%"></div></div><span>${score}</span></div>`
  ).join("");
}

async function startCamera() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    els.cameraStatus.textContent = "此瀏覽器無法開啟攝影機，你仍可用勾選項目進行台風自評。";
    return;
  }
  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
    els.cameraVideo.srcObject = cameraStream;
    els.cameraPlaceholder.classList.add("hidden");
    els.snapshotCanvas.classList.add("hidden");
    els.cameraVideo.classList.remove("hidden");
    els.startCamera.disabled = true;
    els.captureMoment.disabled = false;
    els.stopCamera.classList.remove("hidden");
    visualSamples = [];
    faceDetector = "FaceDetector" in window ? new FaceDetector({ fastMode: true, maxDetectedFaces: 1 }) : null;
    els.cameraStatus.classList.add("active");
    els.cameraStatus.innerHTML = faceDetector
      ? '<span class="dot"></span>攝影中：練習時會協助檢查是否面向鏡頭、穩定入鏡。'
      : '<span class="dot"></span>攝影中：此裝置提供預覽，請配合下方勾選觀察台風。';
    visualTimer = setInterval(sampleVisualFrame, 1000);
  } catch (error) {
    els.cameraStatus.textContent = "攝影機未開啟。允許鏡頭權限後可再次嘗試，也可直接進行自評。";
  }
}

async function sampleVisualFrame() {
  if (!cameraStream || !faceDetector || !isSpeaking || els.cameraVideo.readyState < 2) return;
  try {
    const faces = await faceDetector.detect(els.cameraVideo);
    if (!faces.length) {
      visualSamples.push({ visible: false });
      return;
    }
    const box = faces[0].boundingBox;
    const centerX = (box.x + box.width / 2) / els.cameraVideo.videoWidth;
    const size = box.height / els.cameraVideo.videoHeight;
    visualSamples.push({
      visible: true,
      centered: centerX > 0.3 && centerX < 0.7,
      suitableDistance: size > 0.2 && size < 0.72,
      centerX
    });
  } catch (error) {
    faceDetector = null;
  }
}

function captureMoment() {
  if (!cameraStream || els.cameraVideo.readyState < 2) return;
  const canvas = els.snapshotCanvas;
  canvas.width = els.cameraVideo.videoWidth;
  canvas.height = els.cameraVideo.videoHeight;
  canvas.getContext("2d").drawImage(els.cameraVideo, 0, 0, canvas.width, canvas.height);
  canvas.classList.remove("hidden");
  els.cameraVideo.classList.add("hidden");
  els.cameraPlaceholder.classList.add("hidden");
  els.cameraStatus.textContent = "姿勢快照完成！看看畫面中的站姿、笑容與視線，再勾選下方項目。";
}

function stopCamera() {
  if (visualTimer) clearInterval(visualTimer);
  visualTimer = null;
  if (cameraStream) cameraStream.getTracks().forEach((track) => track.stop());
  cameraStream = null;
  els.cameraVideo.srcObject = null;
  els.cameraPlaceholder.classList.remove("hidden");
  els.cameraVideo.classList.remove("hidden");
  els.snapshotCanvas.classList.add("hidden");
  els.startCamera.disabled = false;
  els.captureMoment.disabled = true;
  els.stopCamera.classList.add("hidden");
  els.cameraStatus.classList.remove("active");
  els.cameraStatus.innerHTML = '<span class="dot"></span>攝影已關閉。你的影像沒有被上傳。';
}

function evaluateVisualPresence() {
  const checkedCount = [els.postureCheck, els.eyeCheck, els.smileCheck, els.gestureCheck].filter((item) => item.checked).length;
  let posture = 10 + (els.postureCheck.checked ? 12 : 0) + (els.gestureCheck.checked ? 8 : 0);
  let facing = 10 + (els.eyeCheck.checked ? 15 : 0);
  const expression = 10 + (els.smileCheck.checked ? 20 : 0);
  let machineNote = "目前由你和老師依照影片預覽進行觀察。";
  if (visualSamples.length >= 2) {
    const visible = visualSamples.filter((sample) => sample.visible);
    const visibleRate = visible.length / visualSamples.length;
    const centeredRate = visible.length ? visible.filter((sample) => sample.centered).length / visible.length : 0;
    const distanceRate = visible.length ? visible.filter((sample) => sample.suitableDistance).length / visible.length : 0;
    posture = Math.min(30, posture + Math.round(distanceRate * 5));
    facing = Math.min(30, facing + Math.round(visibleRate * 3 + centeredRate * 5));
    machineNote = visibleRate > 0.7
      ? "鏡頭觀察：你大多時間穩定入鏡，可以繼續練習面向聽眾。"
      : "鏡頭觀察：有些時間沒有清楚入鏡，試著站在畫面中央並保持距離。";
  }
  const gesture = els.gestureCheck.checked ? 10 : 5;
  const total = posture + facing + expression + gesture;
  const tips = [];
  if (!els.postureCheck.checked) tips.push("雙腳站穩，肩膀放鬆，讓身體像小樹一樣挺直。");
  if (!els.eyeCheck.checked) tips.push("每說完一個重點，抬頭看向鏡頭兩秒。");
  if (!els.smileCheck.checked) tips.push("開頭問候與結尾致謝時，練習自然微笑。");
  if (!els.gestureCheck.checked) tips.push("雙手先自然放在身前，重要句子再輕輕做手勢。");
  if (!tips.length) tips.push("台風很有精神！下一次試試用眼神輪流照顧不同方向的聽眾。");
  els.visualReport.classList.remove("hidden");
  els.visualScore.textContent = String(total);
  els.visualBars.innerHTML = renderBars([
    ["站姿", posture, 30], ["面向觀眾", facing, 30], ["表情", expression, 30], ["手勢", gesture, 10]
  ]);
  els.visualAdvice.textContent = `${machineNote} ${tips.slice(0, 2).join(" ")}`;
  els.coachSpeech.textContent = checkedCount >= 3
    ? "你的台風觀察很仔細！保持自然笑容和穩定站姿，再挑戰一次。"
    : "找到要進步的地方就是收穫。選一項台風提示，立刻練一次看看！";
}

function saveHistory(score) {
  const history = JSON.parse(localStorage.getItem("speechPracticeHistory") || "[]");
  history.unshift({ topic: selectedTopic.title, score, date: new Date().toLocaleDateString("zh-TW", { month: "numeric", day: "numeric" }) });
  localStorage.setItem("speechPracticeHistory", JSON.stringify(history.slice(0, 5)));
  renderHistory();
}

function renderHistory() {
  const history = JSON.parse(localStorage.getItem("speechPracticeHistory") || "[]");
  els.clearHistory.classList.toggle("hidden", history.length === 0);
  els.historyList.innerHTML = history.length
    ? history.map((item) => `<div class="history-item"><span>${escapeHtml(item.date)}　${escapeHtml(item.topic)}</span><strong>${item.score} 分</strong></div>`).join("")
    : '<p class="muted">還沒有練習紀錄。</p>';
}

function speakExample() {
  if (!("speechSynthesis" in window)) {
    els.coachSpeech.textContent = `示範開頭：${selectedTopic.example}`;
    return;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(selectedTopic.example);
  utterance.lang = "zh-TW";
  utterance.rate = 0.9;
  window.speechSynthesis.speak(utterance);
  els.coachSpeech.textContent = "聽聽看示範如何先點出主題，再帶入故事。";
}

populateTopics();
setTopic(topics[0]);
setupRecognition();
resetClock();
renderHistory();

els.duration.addEventListener("change", resetClock);
els.topicSelect.addEventListener("change", () => {
  const custom = els.topicSelect.value === "custom";
  els.customWrap.classList.toggle("hidden", !custom);
  if (custom) {
    els.customTopic.dispatchEvent(new Event("input"));
    els.customTopic.focus();
  } else setTopic(topics[Number(els.topicSelect.value)]);
});
els.customTopic.addEventListener("input", () => {
  const title = els.customTopic.value.trim() || "我的自訂題目";
  setTopic({
    title,
    prompts: ["為什麼想分享這個題目？", "分享一個具體例子。", "最後想告訴大家什麼？"],
    example: `大家好，今天我要分享的題目是${title}。這個題目對我很特別，因為它讓我想起一件重要的事。`
  });
});
els.randomTopic.addEventListener("click", () => {
  const index = Math.floor(Math.random() * topics.length);
  els.topicSelect.value = String(index);
  els.customWrap.classList.add("hidden");
  setTopic(topics[index]);
  els.coachSpeech.textContent = `抽到「${topics[index].title}」！從自己的生活經驗找一個故事吧。`;
});
els.newTip.addEventListener("click", () => {
  const tips = [
    "上台前深呼吸三次，第一句慢慢說，心情就會穩定下來。",
    "演講不是背書，想像你正在把精彩故事說給朋友聽。",
    "站在鏡頭前練習時，肩膀放鬆，眼睛看著觀眾。",
    "結尾說出收穫並帶著微笑致謝，聽眾會記住你。"
  ];
  els.coachSpeech.textContent = tips[Math.floor(Math.random() * tips.length)];
});
els.readExample.addEventListener("click", speakExample);
els.prepareButton.addEventListener("click", startPreparation);
els.speakButton.addEventListener("click", startSpeech);
els.stopButton.addEventListener("click", finishSpeech);
els.evaluateButton.addEventListener("click", evaluateSpeech);
els.startCamera.addEventListener("click", startCamera);
els.captureMoment.addEventListener("click", captureMoment);
els.stopCamera.addEventListener("click", stopCamera);
els.visualEvaluate.addEventListener("click", evaluateVisualPresence);
els.clearHistory.addEventListener("click", () => {
  localStorage.removeItem("speechPracticeHistory");
  renderHistory();
});
window.addEventListener("beforeunload", stopCamera);
