"use strict";
const STORAGE_KEY = "todays-window-v3";
const LEGACY_KEY = "todays-window-v1";
const moods = [
  { emoji: "🌧️", label: "많이 힘들어요", level: 0 },
  { emoji: "☁️", label: "무기력해요", level: 0 },
  { emoji: "🌫️", label: "그럭저럭", level: 1 },
  { emoji: "⛅", label: "조금 괜찮아요", level: 2 },
  { emoji: "☀️", label: "의욕이 있어요", level: 3 },
];
const missions = [
  [["💧", "물 한 모금 마시기", "손 닿는 곳의 물을 한 모금만 마셔요."], ["🧘", "손가락 한 번 펴기", "손가락을 천천히 펴고 힘을 풀어보세요."], ["🌿", "기지개 살짝 켜기", "편안한 만큼만 팔을 뻗어보세요."]],
  [["🪟", "창문 쪽 바라보기", "창문을 열지 않아도 좋아요. 바깥 빛을 잠깐 바라봐요."], ["🥛", "물 한 잔 준비하기", "곁에 두기만 해도 괜찮아요."], ["🌬️", "숨 세 번 고르기", "편한 자세에서 내쉬는 숨을 세 번 느껴보세요."]],
  [["🪟", "창문 1분 열어보기", "가능하다면 창문을 열고 들어오는 공기를 느껴보세요."], ["🌤️", "하늘 사진 한 장", "밖으로 나가지 않아도 돼요. 창문 너머 하늘을 찍어봐요."], ["🧺", "물건 하나 제자리에", "눈에 보이는 물건 하나만 편한 곳으로 옮겨봐요."]],
  [["🚶", "문 밖 공기 만나기", "복도나 집 앞에 잠깐 서보세요. 바로 돌아와도 괜찮아요."], ["🏪", "가까운 곳 다녀오기", "집 앞까지 가볍게 다녀와요. 언제든 돌아와도 좋아요."], ["💬", "안부 한마디 보내기", "편한 사람에게 짧은 인사 하나를 전해봐요."]],
];
const $ = selector => document.querySelector(selector);
const keyFor = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const uid = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const validMood = value => Number.isInteger(value) && value >= 0 && value < moods.length;
const validMission = item => item && Number.isInteger(item.level) && missions[item.level] && Number.isInteger(item.variant) && item.variant >= 0 && validMood(item.before);
let storageWarning = "";
let data = loadData();
let selectedDate = keyFor();
let month = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let renderedToday = keyFor();
let selectedSticker = null;
let selectedAfter = null;
let photoUrl = null;
let proofOpen = false;
let toastTimer;

function emptyDay() { return { moods: [], missions: [], rests: [], note: "" }; }
function dayFor(key = keyFor(), create = false) {
  if (!data.days[key] && create) data.days[key] = emptyDay();
  return data.days[key] || emptyDay();
}
function notify(message) {
  $("#app-status").textContent = message;
  $("#app-status").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $("#app-status").hidden = true; }, 5000);
}
function loadData() {
  const fresh = { version: 3, days: {}, settings: { reduceMotion: false } };
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed.version !== 3 || !parsed.days || typeof parsed.days !== "object") throw new Error("invalid data");
      for (const [key, value] of Object.entries(parsed.days)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !value) continue;
        const day = emptyDay();
        day.moods = Array.isArray(value.moods) ? value.moods.filter(item => item && validMood(item.value) && typeof item.at === "string") : [];
        day.missions = Array.isArray(value.missions) ? value.missions.filter(item => validMission(item) && ["active", "done"].includes(item.status) && typeof item.at === "string").map(item => ({ ...item, after: validMood(item.after) ? item.after : null })) : [];
        day.rests = Array.isArray(value.rests) ? value.rests.filter(item => item && typeof item.at === "string") : [];
        day.note = typeof value.note === "string" ? value.note.slice(0, 500) : "";
        fresh.days[key] = day;
      }
      fresh.settings.reduceMotion = parsed.settings?.reduceMotion === true;
      return fresh;
    }
    // Import v2 records once when v3 is served from the same origin. Never delete v2 data.
    const legacy = JSON.parse(localStorage.getItem(LEGACY_KEY) || "{}");
    for (const [key, value] of Object.entries(legacy || {})) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !value || !validMood(value.mood)) continue;
      const day = emptyDay();
      const at = `${key}T12:00:00`;
      day.moods.push({ id: uid(), value: value.mood, at, legacy: true });
      const activity = { id: uid(), level: value.level, variant: value.variant, before: validMood(value.before) ? value.before : value.mood, after: validMood(value.after) ? value.after : null, proof: value.proof, at, legacy: true, status: value.status === "done" ? "done" : "active" };
      if (validMission(activity) && value.status !== "rest") day.missions.push(activity);
      if (value.status === "rest") day.rests.push({ id: uid(), at, legacy: true });
      fresh.days[key] = day;
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
  } catch {
    storageWarning = "저장된 기록을 읽거나 브라우저 저장소를 사용할 수 없어요. 이 화면의 기록은 새로고침하면 사라질 수 있어요. 기존 저장 데이터는 유지됩니다.";
  }
  return fresh;
}
function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); return true; }
  catch { notify("브라우저에 저장하지 못했어요. 나의 공간에서 기록 파일을 내려받아 보관해 주세요."); return false; }
}
function activeMission() { return dayFor().missions.find(item => item.status === "active"); }
function latestMood() { return dayFor().moods.at(-1)?.value; }
function scrollToSection(element, block = "start") {
  const reduce = data.settings.reduceMotion || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  element.scrollIntoView({ behavior: reduce ? "instant" : "smooth", block });
}
function resetProof() {
  selectedSticker = null;
  selectedAfter = null;
  proofOpen = false;
  clearPhoto();
}
function clearPhoto() {
  if (photoUrl) URL.revokeObjectURL(photoUrl);
  photoUrl = null;
  const image = $("#photo-preview");
  if (image) image.removeAttribute("src");
  if ($("#photo-wrap")) $("#photo-wrap").hidden = true;
  if ($("#proof-photo")) $("#proof-photo").value = "";
  if ($("#photo-status")) $("#photo-status").textContent = "";
}
function refreshDate() {
  if (renderedToday === keyFor()) return;
  renderedToday = keyFor();
  resetProof();
  renderToday();
}
function addMood(value) {
  refreshDate();
  const day = dayFor(keyFor(), true);
  day.moods.push({ id: uid(), value, at: new Date().toISOString() });
  const saved = save();
  renderToday();
  $("#checkin-feedback").textContent = saved ? `${moods[value].emoji} 지금의 마음을 남겼어요. 이전 기분과 미션 기록도 그대로 있어요.` : "지금의 마음을 화면에 남겼지만 브라우저에 저장하지 못했어요. 기록 파일로 보관해 주세요.";
}
function startMission() {
  refreshDate();
  if (activeMission()) return;
  const value = latestMood();
  if (!validMood(value)) { scrollToSection($("#checkin")); return; }
  const day = dayFor(keyFor(), true);
  const level = moods[value].level;
  const previous = day.missions.filter(item => item.level === level).at(-1);
  day.missions.push({ id: uid(), level, variant: previous ? (previous.variant + 1) % missions[level].length : 0, before: value, after: null, proof: null, status: "active", at: new Date().toISOString() });
  resetProof(); save(); renderToday();
}
function switchMission(easier) {
  refreshDate();
  const activity = activeMission();
  if (!activity) return;
  if (easier && activity.level > 0) { activity.level -= 1; activity.variant = 0; }
  else activity.variant = (activity.variant + 1) % missions[activity.level].length;
  resetProof(); save(); renderToday();
}
function completeMission(onlyComplete) {
  refreshDate();
  const activity = activeMission();
  if (!activity) return;
  activity.status = "done";
  activity.completedAt = new Date().toISOString();
  activity.after = onlyComplete ? null : selectedAfter;
  activity.proof = onlyComplete ? null : photoUrl ? "photo" : selectedSticker;
  const saved = save();
  resetProof(); renderToday();
  if (saved) notify("작은 시작을 남겼어요. 오늘의 기록에서 다시 볼 수 있어요 🌱");
}
function takeRest() {
  refreshDate();
  const day = dayFor(keyFor(), true);
  if (day.rests.length) { $("#rest-feedback").textContent = "오늘 쉬어 간 마음도 이미 남겨두었어요. 편하게 머물러요."; return; }
  day.rests.push({ id: uid(), at: new Date().toISOString() });
  const saved = save(); renderToday();
  $("#rest-feedback").textContent = saved ? "쉬어 가는 마음을 남겼어요. 진행 중인 미션은 나중에 이어 해도 괜찮아요." : "쉬어 가는 마음을 화면에 남겼지만 브라우저에 저장하지 못했어요.";
}
function renderToday() {
  const now = new Date();
  $("#today-label").textContent = `${now.getMonth() + 1}월 ${now.getDate()}일 · 오늘도, 나의 속도로`;
  const value = latestMood();
  document.body.dataset.weather = validMood(value) ? value : 2;
  $("#weather-caption").textContent = validMood(value) ? `${moods[value].label} · 어떤 날씨여도 괜찮아요` : "마음이 머무는 작은 자리";
  $("#mood-options").innerHTML = moods.map((item, index) => `<button class="mood" data-mood="${index}" aria-pressed="${value === index}"><span class="emoji" aria-hidden="true">${item.emoji}</span>${item.label}</button>`).join("");
  renderMission();
  renderTimeline($("#today-timeline"), keyFor());
}
function renderMission() {
  const activity = activeMission();
  const host = $("#mission-content");
  if (!activity) {
    const done = dayFor().missions.some(item => item.status === "done");
    host.innerHTML = `<p class="muted">${done ? "오늘의 작은 시작을 이미 남겼어요. 원한다면 하나 더 해볼까요? 이전 완료 기록은 그대로 남아요." : "지금 할 수 있는 아주 작은 일 하나. 하지 않아도 괜찮아요."}</p><button class="primary" data-action="start">${validMood(latestMood()) ? done ? "새 미션 시작하기 ＋" : "작은 미션 받아보기 →" : "먼저 마음 날씨 고르기 →"}</button>`;
    return;
  }
  const [icon, name, description] = missions[activity.level][activity.variant % missions[activity.level].length];
  host.innerHTML = `<div class="mission-box"><span class="mission-level">${icon} Lv.${activity.level} · ${["아주 가볍게", "가볍게", "한 걸음", "조금 더"][activity.level]}</span><h3 class="mission-name">${name}</h3><p class="muted">${description}</p></div><div class="actions"><button class="primary" data-action="complete-only">완료만 기록하기</button><button class="secondary" data-action="proof">기분·스티커도 남기기</button></div><div class="actions"><button class="text-button" data-action="different">다른 미션 받기</button><button class="text-button" data-action="easier">더 쉬운 미션 받기</button></div><p class="quiet">기분을 다시 기록해도 진행 중인 미션은 바뀌지 않아요.</p><div id="proof-form" ${proofOpen ? "" : "hidden"}><h3>기억하고 싶은 순간</h3><p class="quiet">모두 선택 사항이에요. 비워두고 완료해도 괜찮아요.</p><div class="sticker-row" role="group" aria-label="스티커">${["🌱", "✨", "🫶"].map((sticker, index) => `<button class="choice" data-sticker="${index}" aria-label="${["해냈어요", "조금 반짝", "나를 응원"][index]}" aria-pressed="${selectedSticker === sticker}">${sticker}</button>`).join("")}</div><label for="proof-photo">사진 한 장 <span class="quiet">선택 사항 · 업로드하거나 저장하지 않아요</span></label><input type="file" id="proof-photo" accept="image/*"><div id="photo-wrap" class="photo-wrap" hidden><img id="photo-preview" alt="선택한 사진 미리보기"><button class="text-button" data-action="remove-photo">사진 선택 취소</button></div><p id="photo-status" class="quiet" role="status"></p><p class="quiet" id="after-label">지금 마음은 어떤가요? (선택)</p><div class="after-row" role="group" aria-labelledby="after-label">${moods.map((item, index) => `<button class="choice" data-after="${index}" aria-label="${item.label}" aria-pressed="${selectedAfter === index}">${item.emoji}</button>`).join("")}</div><button class="primary" data-action="complete">오늘의 기록 남기기</button></div>`;
  if (photoUrl) { $("#photo-preview").src = photoUrl; $("#photo-wrap").hidden = false; }
}
function renderTimeline(host, key) {
  const day = dayFor(key);
  const entries = day.moods.map(item => ({ ...item, icon: moods[item.value].emoji, title: moods[item.value].label, detail: "마음 날씨를 남겼어요" }));
  day.missions.filter(item => item.status === "done").forEach(item => {
    const [icon, name] = missions[item.level][item.variant % missions[item.level].length];
    entries.push({ ...item, at: item.completedAt || item.at, icon, title: name, detail: `${moods[item.before].emoji} ${validMood(item.after) ? `→ ${moods[item.after].emoji}` : "· 이후 기분 미기록"} · 작은 미션 완료` });
  });
  entries.push(...day.rests.map(item => ({ ...item, icon: "☾", title: "쉬어 간 순간", detail: "쉬는 시간도 오늘의 한 부분이에요" })));
  entries.sort((a, b) => new Date(b.at) - new Date(a.at));
  host.innerHTML = entries.length ? entries.map(item => `<div class="timeline-item"><span class="timeline-icon" aria-hidden="true">${item.icon}</span><div class="timeline-content"><strong>${item.title}</strong><p>${item.detail}</p></div><time>${item.legacy ? "이전 기록" : new Date(item.at).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: false })}</time></div>`).join("") : '<p class="empty">아직 남긴 순간이 없어요.<br>비어 있는 날도 괜찮아요.</p>';
}
function renderCalendar() {
  $("#month-label").textContent = `${month.getFullYear()}년 ${month.getMonth() + 1}월`;
  const offset = month.getDay();
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  let html = '<span aria-hidden="true"></span>'.repeat(offset);
  for (let day = 1; day <= count; day++) {
    const key = keyFor(new Date(month.getFullYear(), month.getMonth(), day));
    const record = dayFor(key);
    const value = record.moods.at(-1)?.value;
    const hasActivity = record.missions.some(item => item.status === "done") || record.rests.length || record.note;
    html += `<button class="day ${key === keyFor() ? "today" : ""}" data-date="${key}" aria-pressed="${key === selectedDate}" aria-label="${key}${validMood(value) ? `, ${moods[value].label}` : ", 기분 미기록"}${hasActivity ? ", 활동 또는 메모 있음" : ""}" ${key === keyFor() ? 'aria-current="date"' : ""}><span>${day}</span><span class="day-weather" aria-hidden="true">${validMood(value) ? moods[value].emoji : "·"}</span><span class="dot" aria-hidden="true">${hasActivity ? "●" : ""}</span></button>`;
  }
  $("#calendar-days").innerHTML = html;
  $("#day-title").textContent = `${Number(selectedDate.slice(5, 7))}월 ${Number(selectedDate.slice(8))}일의 마음`;
  renderTimeline($("#day-timeline"), selectedDate);
  $("#day-note").value = dayFor(selectedDate).note;
  $("#note-feedback").textContent = "";
}
function keepNoteDraft() {
  // Preserve unfinished memo edits while navigating dates or menus, without claiming they are saved.
  if (!$("#view-calendar").hidden && $("#day-note").value !== dayFor(selectedDate).note) {
    dayFor(selectedDate, true).note = $("#day-note").value.slice(0, 500);
    const saved = save();
    if (saved) notify("작성 중인 메모를 저장했어요.");
  }
}
function renderSpace() {
  const days = Object.values(data.days);
  $("#stats").innerHTML = `<div><strong>${days.reduce((sum, day) => sum + day.moods.length, 0)}</strong><span>남긴 마음</span></div><div><strong>${days.reduce((sum, day) => sum + day.missions.filter(item => item.status === "done").length, 0)}</strong><span>작은 시작</span></div><div><strong>${days.filter(day => day.rests.length).length}</strong><span>쉬어 간 날</span></div>`;
  $("#reduce-motion").checked = data.settings.reduceMotion;
}
function showView() {
  keepNoteDraft();
  refreshDate();
  const view = ["today", "calendar", "space"].includes(location.hash.slice(1)) ? location.hash.slice(1) : "today";
  for (const name of ["today", "calendar", "space"]) $("#view-" + name).hidden = name !== view;
  document.querySelectorAll("[data-view]").forEach(link => { if (link.dataset.view === view) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current"); });
  if (view === "today") renderToday();
  if (view === "calendar") renderCalendar();
  if (view === "space") renderSpace();
  if (location.hash !== "#checkin") window.scrollTo(0, 0);
}

$("#mood-options").addEventListener("click", event => { const button = event.target.closest("[data-mood]"); if (button) addMood(Number(button.dataset.mood)); });
$("#mission-content").addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.dataset.sticker !== undefined) {
    const sticker = ["🌱", "✨", "🫶"][Number(button.dataset.sticker)];
    selectedSticker = selectedSticker === sticker ? null : sticker;
    document.querySelectorAll("[data-sticker]").forEach(item => item.setAttribute("aria-pressed", String(["🌱", "✨", "🫶"][Number(item.dataset.sticker)] === selectedSticker)));
    return;
  }
  if (button.dataset.after !== undefined) {
    const value = Number(button.dataset.after);
    selectedAfter = selectedAfter === value ? null : value;
    document.querySelectorAll("[data-after]").forEach(item => item.setAttribute("aria-pressed", String(Number(item.dataset.after) === selectedAfter)));
    return;
  }
  switch (button.dataset.action) {
    case "start": startMission(); break;
    case "different": switchMission(false); break;
    case "easier": switchMission(true); break;
    case "complete-only": completeMission(true); break;
    case "complete": completeMission(false); break;
    case "proof": proofOpen = true; $("#proof-form").hidden = false; scrollToSection($("#proof-form"), "nearest"); break;
    case "remove-photo": clearPhoto(); break;
  }
});
$("#mission-content").addEventListener("change", event => {
  if (event.target.id !== "proof-photo") return;
  const file = event.target.files?.[0];
  clearPhoto();
  if (!file) return;
  if (!file.type.startsWith("image/")) { $("#photo-status").textContent = "이미지 파일을 선택해 주세요."; return; }
  photoUrl = URL.createObjectURL(file);
  $("#photo-preview").src = photoUrl;
  $("#photo-wrap").hidden = false;
  $("#photo-status").textContent = `${file.name} · 이 화면에서만 미리 봐요. 완료하면 사진 원본은 남지 않아요.`;
});
$("#rest-button").addEventListener("click", takeRest);
$("#calendar-days").addEventListener("click", event => {
  const button = event.target.closest("[data-date]"); if (!button) return;
  keepNoteDraft(); selectedDate = button.dataset.date; renderCalendar();
});
for (const [id, offset] of [["prev-month", -1], ["next-month", 1]]) $("#" + id).addEventListener("click", () => {
  keepNoteDraft(); month = new Date(month.getFullYear(), month.getMonth() + offset, 1); selectedDate = keyFor(month); renderCalendar();
});
$("#note-form").addEventListener("submit", event => {
  event.preventDefault(); dayFor(selectedDate, true).note = $("#day-note").value.slice(0, 500);
  const saved = save(); renderCalendar(); $("#note-feedback").textContent = saved ? "이날의 메모를 저장했어요." : "브라우저에 저장하지 못했어요. 기록 파일로 보관해 주세요.";
});
$("#reduce-motion").addEventListener("change", event => {
  data.settings.reduceMotion = event.target.checked; document.body.classList.toggle("reduce-motion", event.target.checked); save();
});
$("#export-button").addEventListener("click", () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const anchor = document.createElement("a"); anchor.href = url; anchor.download = `todays-window-v3-${keyFor()}.json`; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
});
window.addEventListener("hashchange", showView);
window.addEventListener("beforeunload", () => { keepNoteDraft(); if (photoUrl) URL.revokeObjectURL(photoUrl); });
document.addEventListener("visibilitychange", () => { if (!document.hidden) { refreshDate(); showView(); } });
document.body.classList.toggle("reduce-motion", data.settings.reduceMotion);
renderToday(); showView();
if (storageWarning) notify(storageWarning);
