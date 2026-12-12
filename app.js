"use strict";

const config = window.FAMILY_CALENDAR_CONFIG || {};
const SUPABASE_URL = String(config.SUPABASE_URL || "").replace(/\/$/, "");
const SUPABASE_ANON_KEY = String(config.SUPABASE_ANON_KEY || "");
const IS_DEMO =
  !SUPABASE_URL ||
  !SUPABASE_ANON_KEY ||
  SUPABASE_URL.includes("YOUR-PROJECT-REF") ||
  SUPABASE_ANON_KEY.includes("YOUR_SUPABASE");

const SECRET_STORAGE_KEY = "family-calendar-secret-v1";
const DEMO_STORAGE_KEY = "family-calendar-demo-events-v1";
const CATEGORY_CLASS = {
  "가족": "cat-family",
  "약속": "cat-plan",
  "병원": "cat-health",
  "학교/일": "cat-work",
  "생일": "cat-birthday",
  "기타": "cat-etc"
};

const els = {
  status: document.querySelector("#statusBar"),
  secretGate: document.querySelector("#secretGate"),
  secretForm: document.querySelector("#secretForm"),
  secretInput: document.querySelector("#secretInput"),
  monthTitle: document.querySelector("#monthTitle"),
  calendarGrid: document.querySelector("#calendarGrid"),
  prevMonth: document.querySelector("#prevMonth"),
  nextMonth: document.querySelector("#nextMonth"),
  todayBtn: document.querySelector("#todayBtn"),
  dayTitle: document.querySelector("#dayTitle"),
  daySummary: document.querySelector("#daySummary"),
  dayEvents: document.querySelector("#dayEvents"),
  dayEmpty: document.querySelector("#dayEmpty"),
  upcomingEvents: document.querySelector("#upcomingEvents"),
  upcomingEmpty: document.querySelector("#upcomingEmpty"),
  addEventBtn: document.querySelector("#addEventBtn"),
  refreshBtn: document.querySelector("#refreshBtn"),
  dialog: document.querySelector("#eventDialog"),
  form: document.querySelector("#eventForm"),
  dialogTitle: document.querySelector("#dialogTitle"),
  closeDialogBtn: document.querySelector("#closeDialogBtn"),
  cancelDialogBtn: document.querySelector("#cancelDialogBtn"),
  deleteEventBtn: document.querySelector("#deleteEventBtn"),
  formError: document.querySelector("#formError"),
  eventId: document.querySelector("#eventId"),
  eventTitle: document.querySelector("#eventTitle"),
  eventDate: document.querySelector("#eventDate"),
  eventMember: document.querySelector("#eventMember"),
  eventAllDay: document.querySelector("#eventAllDay"),
  timeFields: document.querySelector("#timeFields"),
  eventStart: document.querySelector("#eventStart"),
  eventEnd: document.querySelector("#eventEnd"),
  eventCategory: document.querySelector("#eventCategory"),
  eventMemo: document.querySelector("#eventMemo")
};

const today = startOfDay(new Date());
let viewMonth = new Date(today.getFullYear(), today.getMonth(), 1);
let selectedDate = toDateKey(today);
let events = [];
let familySecret = readSecretFromHashOrStorage();

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}
function pad(value) { return String(value).padStart(2, "0"); }
function toDateKey(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
function parseDateKey(key) {
  const [year, month, day] = String(key).split("-").map(Number);
  return new Date(year, month - 1, day);
}
function addDays(date, days) {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}
function formatKoreanDate(key) {
  const date = parseDateKey(key);
  const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
  return `${date.getFullYear()}년 ${date.getMonth() + 1}월 ${date.getDate()}일 (${weekdays[date.getDay()]})`;
}
function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
function normalizeEvent(row) {
  return {
    id: String(row.id),
    title: String(row.title || ""),
    event_date: String(row.event_date || "").slice(0, 10),
    start_time: row.start_time ? String(row.start_time).slice(0, 5) : "",
    end_time: row.end_time ? String(row.end_time).slice(0, 5) : "",
    all_day: Boolean(row.all_day),
    member_name: String(row.member_name || ""),
    category: CATEGORY_CLASS[row.category] ? row.category : "기타",
    memo: String(row.memo || "")
  };
}
function sortEvents(list) {
  return [...list].sort((a, b) => {
    if (a.event_date !== b.event_date) return a.event_date.localeCompare(b.event_date);
    if (a.all_day !== b.all_day) return a.all_day ? -1 : 1;
    return (a.start_time || "99:99").localeCompare(b.start_time || "99:99") ||
      a.title.localeCompare(b.title, "ko");
  });
}
function setStatus(message, isError = false) {
  els.status.textContent = message || "";
  els.status.classList.toggle("error", Boolean(isError));
}

function readSecretFromHashOrStorage() {
  const hash = window.location.hash.replace(/^#/, "");
  const params = new URLSearchParams(hash);
  const fromHash = params.get("key");
  if (fromHash) {
    localStorage.setItem(SECRET_STORAGE_KEY, fromHash);
    // 비밀키가 주소창과 브라우저 기록에 계속 보이지 않도록 해시만 지웁니다.
    // 카톡방에 고정된 원본 링크는 그대로 동작합니다.
    history.replaceState(null, "", window.location.pathname + window.location.search);
    return fromHash;
  }
  return localStorage.getItem(SECRET_STORAGE_KEY) || "";
}

async function rpc(functionName, body) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${functionName}`, {
    method: "POST",
    headers: {
      "apikey": SUPABASE_ANON_KEY,
      "Authorization": `Bearer ${SUPABASE_ANON_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body)
  });
  const text = await response.text();
  let data = null;
  if (text) {
    try { data = JSON.parse(text); } catch { data = text; }
  }
  if (!response.ok) {
    const message = data && typeof data === "object"
      ? (data.message || data.hint || data.details || "")
      : String(data || "");
    if (/invalid family secret/i.test(message)) {
      throw new Error("가족 비밀키가 맞지 않아요. 카톡방 고정 링크로 다시 들어와주세요.");
    }
    throw new Error(message || `Supabase 요청이 실패했어요. (${response.status})`);
  }
  return data;
}

function demoSeedEvents() {
  return [
    {
      id: crypto.randomUUID(),
      title: "데모 일정: 가족 외식",
      event_date: selectedDate,
      start_time: "18:30",
      end_time: "20:00",
      all_day: false,
      member_name: "가족 모두",
      category: "가족",
      memo: "Supabase를 연결하기 전 미리보기용 일정이에요. 눌러서 수정하거나 삭제할 수 있어요."
    },
    {
      id: crypto.randomUUID(),
      title: "데모 일정: 장보기",
      event_date: toDateKey(addDays(today, 2)),
      start_time: "",
      end_time: "",
      all_day: true,
      member_name: "",
      category: "기타",
      memo: ""
    }
  ];
}
function loadDemoEvents() {
  const raw = localStorage.getItem(DEMO_STORAGE_KEY);
  if (!raw) {
    const seeded = demoSeedEvents();
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(seeded));
    return seeded;
  }
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(normalizeEvent) : [];
  } catch {
    return [];
  }
}
function saveDemoEvents() {
  localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(events));
}

async function loadEvents() {
  if (IS_DEMO) {
    events = sortEvents(loadDemoEvents());
    setStatus("데모 모드예요. 이 기기에만 저장돼요. Supabase 값을 config.js에 넣으면 가족과 공유돼요.");
    render();
    return;
  }
  if (!familySecret) {
    events = [];
    els.secretGate.hidden = false;
    setStatus("가족 비밀키를 입력하면 일정을 불러올게요.");
    render();
    return;
  }
  els.secretGate.hidden = true;
  setStatus("일정을 불러오는 중이에요…");
  try {
    const rows = await rpc("list_events", { p_secret: familySecret });
    events = sortEvents((Array.isArray(rows) ? rows : []).map(normalizeEvent));
    setStatus("가족 캘린더와 연결됐어요.");
  } catch (error) {
    events = [];
    if (/비밀키/.test(error.message)) els.secretGate.hidden = false;
    setStatus(error.message || "일정을 불러오지 못했어요.", true);
  }
  render();
}

async function saveEvent(eventData) {
  if (IS_DEMO) {
    if (eventData.id) {
      events = events.map((item) => item.id === eventData.id ? eventData : item);
    } else {
      events = [...events, { ...eventData, id: crypto.randomUUID() }];
    }
    events = sortEvents(events);
    saveDemoEvents();
    return;
  }
  if (!familySecret) throw new Error("가족 비밀키를 먼저 입력해주세요.");
  await rpc("upsert_event", {
    p_secret: familySecret,
    p_id: eventData.id || null,
    p_title: eventData.title,
    p_event_date: eventData.event_date,
    p_start_time: eventData.all_day || !eventData.start_time ? null : eventData.start_time,
    p_end_time: eventData.all_day || !eventData.end_time ? null : eventData.end_time,
    p_all_day: eventData.all_day,
    p_member_name: eventData.member_name || null,
    p_category: eventData.category,
    p_memo: eventData.memo || null
  });
  await loadEvents();
}

async function deleteEvent(id) {
  if (IS_DEMO) {
    events = events.filter((item) => item.id !== id);
    saveDemoEvents();
    render();
    return;
  }
  if (!familySecret) throw new Error("가족 비밀키를 먼저 입력해주세요.");
  await rpc("delete_event", { p_secret: familySecret, p_id: id });
  await loadEvents();
}

function eventsOn(dateKey) {
  return sortEvents(events.filter((event) => event.event_date === dateKey));
}
function timeLabel(event) {
  if (event.all_day) return "하루 종일";
  if (event.start_time && event.end_time) return `${event.start_time}–${event.end_time}`;
  if (event.start_time) return `${event.start_time}부터`;
  if (event.end_time) return `${event.end_time}까지`;
  return "시간 미정";
}
function eventItemHtml(event, showDate) {
  const meta = [
    showDate ? formatKoreanDate(event.event_date) : "",
    timeLabel(event),
    event.member_name,
    event.memo
  ].filter(Boolean).join(" · ");
  return `
    <li>
      <button class="event-item" type="button" data-event-id="${escapeHtml(event.id)}">
        <span class="event-top">
          <span class="event-title"><i class="dot ${CATEGORY_CLASS[event.category]}"></i> ${escapeHtml(event.title)}</span>
          <span class="badge">${escapeHtml(event.category)}</span>
        </span>
        <span class="event-meta">${escapeHtml(meta)}</span>
      </button>
    </li>`;
}

function renderCalendar() {
  const year = viewMonth.getFullYear();
  const month = viewMonth.getMonth();
  els.monthTitle.textContent = `${year}년 ${month + 1}월`;
  const firstDay = new Date(year, month, 1);
  const gridStart = addDays(firstDay, -firstDay.getDay());
  const todayKey = toDateKey(today);
  const cells = [];

  for (let index = 0; index < 42; index += 1) {
    const date = addDays(gridStart, index);
    const key = toDateKey(date);
    const dayEvents = eventsOn(key);
    const dots = dayEvents.slice(0, 4)
      .map((event) => `<i class="dot ${CATEGORY_CLASS[event.category]}"></i>`)
      .join("");
    const classes = [
      "day",
      date.getMonth() !== month ? "other" : "",
      key === todayKey ? "today" : "",
      key === selectedDate ? "selected" : ""
    ].filter(Boolean).join(" ");
    cells.push(`
      <button class="${classes}" type="button" role="gridcell" data-date="${key}"
        aria-label="${escapeHtml(formatKoreanDate(key))}, 일정 ${dayEvents.length}개"
        aria-selected="${key === selectedDate}">
        <span class="day-number">${date.getDate()}</span>
        <span class="dots">${dots}</span>
        ${dayEvents.length ? `<span class="day-count">${dayEvents.length}개</span>` : ""}
      </button>`);
  }
  els.calendarGrid.innerHTML = cells.join("");
}

function renderDay() {
  const dayEvents = eventsOn(selectedDate);
  els.dayTitle.textContent = formatKoreanDate(selectedDate);
  els.daySummary.textContent = dayEvents.length
    ? `일정 ${dayEvents.length}개가 있어요. 눌러서 수정할 수 있어요.`
    : "일정을 추가하려면 오른쪽 버튼을 눌러주세요.";
  els.dayEvents.innerHTML = dayEvents.map((event) => eventItemHtml(event, false)).join("");
  els.dayEmpty.hidden = dayEvents.length > 0;
}

function renderUpcoming() {
  const startKey = toDateKey(today);
  const endKey = toDateKey(addDays(today, 30));
  const upcoming = sortEvents(events.filter(
    (event) => event.event_date >= startKey && event.event_date <= endKey
  ));
  els.upcomingEvents.innerHTML = upcoming.map((event) => eventItemHtml(event, true)).join("");
  els.upcomingEmpty.hidden = upcoming.length > 0;
}

function render() {
  renderCalendar();
  renderDay();
  renderUpcoming();
}

function updateTimeFields() {
  els.timeFields.hidden = els.eventAllDay.checked;
}
function openEventDialog(event = null) {
  els.formError.textContent = "";
  els.dialogTitle.textContent = event ? "일정 수정" : "일정 추가";
  els.eventId.value = event?.id || "";
  els.eventTitle.value = event?.title || "";
  els.eventDate.value = event?.event_date || selectedDate;
  els.eventMember.value = event?.member_name || "";
  els.eventAllDay.checked = Boolean(event?.all_day);
  els.eventStart.value = event?.start_time || "";
  els.eventEnd.value = event?.end_time || "";
  els.eventCategory.value = event?.category || "가족";
  els.eventMemo.value = event?.memo || "";
  els.deleteEventBtn.hidden = !event;
  updateTimeFields();
  if (typeof els.dialog.showModal === "function") els.dialog.showModal();
  else els.dialog.setAttribute("open", "");
  els.eventTitle.focus();
}
function closeEventDialog() {
  if (els.dialog.open) els.dialog.close();
  else els.dialog.removeAttribute("open");
}
function findEventFromClick(target) {
  const button = target.closest("[data-event-id]");
  if (!button) return null;
  return events.find((event) => event.id === button.dataset.eventId) || null;
}

els.calendarGrid.addEventListener("click", (event) => {
  const button = event.target.closest("[data-date]");
  if (!button) return;
  selectedDate = button.dataset.date;
  const selected = parseDateKey(selectedDate);
  viewMonth = new Date(selected.getFullYear(), selected.getMonth(), 1);
  render();
});
els.prevMonth.addEventListener("click", () => {
  viewMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1);
  renderCalendar();
});
els.nextMonth.addEventListener("click", () => {
  viewMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1);
  renderCalendar();
});
els.todayBtn.addEventListener("click", () => {
  selectedDate = toDateKey(today);
  viewMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  render();
});
els.addEventBtn.addEventListener("click", () => openEventDialog());
els.refreshBtn.addEventListener("click", loadEvents);
els.dayEvents.addEventListener("click", (event) => {
  const found = findEventFromClick(event.target);
  if (found) openEventDialog(found);
});
els.upcomingEvents.addEventListener("click", (event) => {
  const found = findEventFromClick(event.target);
  if (!found) return;
  selectedDate = found.event_date;
  const selected = parseDateKey(selectedDate);
  viewMonth = new Date(selected.getFullYear(), selected.getMonth(), 1);
  render();
  openEventDialog(found);
});
els.eventAllDay.addEventListener("change", updateTimeFields);
els.closeDialogBtn.addEventListener("click", closeEventDialog);
els.cancelDialogBtn.addEventListener("click", closeEventDialog);

els.secretForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  familySecret = els.secretInput.value.trim();
  if (!familySecret) return;
  localStorage.setItem(SECRET_STORAGE_KEY, familySecret);
  els.secretInput.value = "";
  await loadEvents();
});

els.form.addEventListener("submit", async (event) => {
  event.preventDefault();
  els.formError.textContent = "";
  const title = els.eventTitle.value.trim();
  const date = els.eventDate.value;
  const allDay = els.eventAllDay.checked;
  const start = els.eventStart.value;
  const end = els.eventEnd.value;

  if (!title) { els.formError.textContent = "제목을 입력해주세요."; return; }
  if (!date) { els.formError.textContent = "날짜를 선택해주세요."; return; }
  if (!allDay && start && end && end <= start) {
    els.formError.textContent = "끝 시간은 시작 시간보다 뒤여야 해요.";
    return;
  }

  const payload = normalizeEvent({
    id: els.eventId.value || crypto.randomUUID(),
    title,
    event_date: date,
    start_time: allDay ? "" : start,
    end_time: allDay ? "" : end,
    all_day: allDay,
    member_name: els.eventMember.value.trim(),
    category: els.eventCategory.value,
    memo: els.eventMemo.value.trim()
  });
  // 새 일정은 서버가 id를 만들도록 비워서 보냅니다. 데모 모드에서는 saveEvent가 id를 만듭니다.
  if (!els.eventId.value) payload.id = "";

  try {
    await saveEvent(payload);
    selectedDate = date;
    const selected = parseDateKey(selectedDate);
    viewMonth = new Date(selected.getFullYear(), selected.getMonth(), 1);
    closeEventDialog();
    render();
    setStatus(IS_DEMO ? "데모 모드에 저장했어요." : "일정을 저장했어요.");
  } catch (error) {
    els.formError.textContent = error.message || "저장하지 못했어요.";
  }
});

els.deleteEventBtn.addEventListener("click", async () => {
  const id = els.eventId.value;
  if (!id) return;
  if (!window.confirm("이 일정을 삭제할까요? 가족 모두에게서 사라져요.")) return;
  try {
    await deleteEvent(id);
    closeEventDialog();
    setStatus(IS_DEMO ? "데모 일정을 삭제했어요." : "일정을 삭제했어요.");
  } catch (error) {
    els.formError.textContent = error.message || "삭제하지 못했어요.";
  }
});

render();
loadEvents();
