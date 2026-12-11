(() => {
  const $ = (selector) => document.querySelector(selector);
  const storageKey = "northlight-recruit-portal";
  let database = {};
  try { database = JSON.parse(localStorage.getItem(storageKey) || "{}"); } catch { database = {}; }
  if (!database || typeof database !== "object") database = {};

  // Migrate the earlier single-account demo data into the new per-ID account list.
  if (!database.users) {
    const legacy = database;
    database = { users: {}, activeUserId: null };
    if (legacy.loginId) database.users[legacy.loginId] = {
      loginId: legacy.loginId,
      password: legacy.password || "northlight27",
      profile: legacy.profile || null,
      es: legacy.es || null,
      interview: legacy.interview || null,
    };
  }
  if (!database.users || typeof database.users !== "object") database.users = {};
  // Keep account data, but never persist a signed-in session or a remembered login ID.
  let currentUserId = null;

  const makeId = () => {
    let id;
    do { id = `AL-${String(Math.floor(10000000 + Math.random() * 90000000))}`; }
    while (database.users[id]);
    return id;
  };
  const persist = () => {
    delete database.activeUserId;
    localStorage.setItem(storageKey, JSON.stringify(database));
  };
  const account = () => currentUserId ? database.users[currentUserId] : null;

  const dialog = $("#feedback-dialog");
  const openDialog = ({ title, message, detailLabel = "", detail = "", id = "", primaryLabel = "閉じる" }) => {
    $("#dialog-heading").textContent = title;
    $("#dialog-message").textContent = message;
    $("#dialog-detail-label").textContent = detailLabel;
    $("#dialog-detail-text").textContent = detail;
    $("#dialog-detail").classList.toggle("hidden", !detail);
    $("#dialog-id").textContent = id;
    $("#dialog-id-group").classList.toggle("hidden", !id);
    $("#copy-message").textContent = "ログイン時に必要です。忘れずに控えてください。";
    $("#dialog-close").textContent = primaryLabel;
    if (!dialog.open) dialog.showModal();
  };
  $("#dialog-close").addEventListener("click", () => dialog.close());
  $("#dialog-x").addEventListener("click", () => dialog.close());
  $("#copy-id").addEventListener("click", async () => {
    const id = $("#dialog-id").textContent;
    try {
      await navigator.clipboard.writeText(id);
    } catch {
      const helper = document.createElement("textarea");
      helper.value = id;
      helper.style.position = "fixed";
      helper.style.opacity = "0";
      document.body.append(helper);
      helper.select();
      document.execCommand("copy");
      helper.remove();
    }
    $("#copy-message").textContent = "IDをコピーしました。ログイン時にご利用ください。";
  });

  const showMessage = (form, message, isError = false) => {
    const node = form.querySelector(".form-message");
    node.textContent = message;
    node.classList.toggle("error", isError);
  };

  const interviewSlot = $("#interview-slot");
  const weekdays = ["日", "月", "火", "水", "木", "金", "土"];
  for (let day = 1; day <= 10; day++) {
    const date = new Date(2027, 0, day);
    if (date.getDay() === 0 || date.getDay() === 6) continue;
    for (const time of ["10:00", "13:00", "16:00"]) {
      const value = `2027-01-${String(day).padStart(2, "0")}T${time}`;
      const option = document.createElement("option");
      option.value = value;
      option.textContent = date.toLocaleDateString("ja-JP", { year: "numeric", month: "long", day: "numeric", weekday: "short" }) + " " + time;
      interviewSlot.append(option);
    }
  }

  let esConfirmed = false;
  let interviewConfirmed = false;
  const confirmDialog = document.createElement("dialog");
  confirmDialog.className = "feedback-dialog action-confirm-dialog";
  confirmDialog.innerHTML = '<p class="card-kicker">確認</p><h2 id="action-confirm-title"></h2><p id="action-confirm-message" class="muted"></p><div class="action-confirm-buttons"><button id="action-cancel" class="button secondary" type="button">戻る</button><button id="action-accept" class="button primary" type="button">確定する</button></div>';
  document.body.append(confirmDialog);
  let confirmAction = null;
  $("#action-cancel").addEventListener("click", () => confirmDialog.close());
  $("#action-accept").addEventListener("click", () => {
    confirmDialog.close();
    if (confirmAction) confirmAction();
    confirmAction = null;
  });
  const esForm = $("#es-form");
  const interviewForm = $("#interview-form");
  const strength = $("#strength");
  const hydrateAccount = () => {
    const user = account();
    if (!user) return;
    $("#welcome-id").textContent = user.loginId;
    $("#welcome-name").textContent = user.profile?.name || "候補者";

    esForm.reset();
    esForm.classList.remove("hidden");
    $("#es-complete").classList.add("hidden");
    if (user.es) {
      strength.value = user.es.strength || "";
      esForm.classList.add("hidden");
      $("#es-complete").classList.remove("hidden");
    }
    $("#char-count").textContent = strength.value.length;

    interviewForm.reset();
    interviewForm.classList.remove("hidden");
    $("#interview-complete").classList.add("hidden");
    $("#interview-summary").textContent = "";
    if (user.interview?.slot) {
      interviewSlot.value = user.interview.slot;
      interviewForm.classList.add("hidden");
      $("#interview-complete").classList.remove("hidden");
      $("#interview-summary").textContent = interviewSlot.selectedOptions[0]?.textContent || user.interview.slot;
    }
  };
  const showPortal = () => {
    lastActivity = Date.now();
    hydrateAccount();
    $("#login-view").classList.add("hidden");
    $("#login-footer").classList.add("hidden");
    $("#portal-view").classList.remove("hidden");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const switchCard = (card) => {
    $("#login-card").classList.toggle("hidden", card !== "login");
    $("#register-card").classList.toggle("hidden", card !== "register");
  };

  let lastActivity = Date.now();
  let timedOut = false;
  const timeoutView = document.createElement("section");
  timeoutView.className = "login-card hidden";
  timeoutView.setAttribute("role", "alert");
  timeoutView.innerHTML = '<div class="card-kicker">SESSION TIMEOUT</div><h2>タイムアウトしました</h2><p class="muted">もう一度ログインしてください</p><button class="button primary" type="button">ログイン画面に戻る</button>';
  $("main").append(timeoutView);
  timeoutView.querySelector("button").addEventListener("click", () => {
    timeoutView.classList.add("hidden");
    $("#login-view").classList.remove("hidden");
    $("#login-footer").classList.remove("hidden");
    switchCard("login");
    timedOut = false;
    lastActivity = Date.now();
  });
  ["pointerdown", "keydown", "input", "change", "touchstart"].forEach((type) => {
    document.addEventListener(type, (event) => {
      if (!currentUserId || $("#portal-view").classList.contains("hidden") || timedOut) return;
      if (Date.now() - lastActivity >= 300000) {
        event.preventDefault();
        event.stopImmediatePropagation();
        timedOut = true;
        currentUserId = null;
        persist();
        $("#portal-view").classList.add("hidden");
        timeoutView.classList.remove("hidden");
        window.scrollTo(0, 0);
      } else {
        lastActivity = Date.now();
      }
    }, true);
  });

  $("#show-register").addEventListener("click", () => switchCard("register"));
  $("#show-login").addEventListener("click", () => switchCard("login"));

  const registerForm = $("#register-form");
  registerForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(registerForm).entries());
    if (data.password !== data.passwordConfirm) {
      showMessage(registerForm, "パスワードが一致しません。", true);
      return;
    }
    const id = makeId();
    database.users[id] = {
      loginId: id,
      password: data.password,
      profile: { name: data.name, university: data.university, graduationYear: data.graduationYear },
      es: null,
      interview: null,
    };
    currentUserId = id;
    persist();
    showPortal();
    openDialog({ title: "新規登録が完了しました", message: "あなたのログインIDはこちらです。コピーして、大切に保管してください。", id, primaryLabel: "マイページへ進む" });
  });

  $("#login-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const id = $("#login-id").value.trim().toUpperCase();
    const password = $("#password").value;
    const user = database.users[id];
    if (user && password === user.password) {
      currentUserId = id;
      persist();
      $("#login-form").reset();
      showPortal();
    } else {
      showMessage(event.currentTarget, "ログインIDまたはパスワードをご確認ください。", true);
    }
  });

  $("#logout").addEventListener("click", () => {
    currentUserId = null;
    persist();
    $("#portal-view").classList.add("hidden");
    $("#login-view").classList.remove("hidden");
    $("#login-footer").classList.remove("hidden");
    $("#login-form").reset();
    switchCard("login");
  });

  strength.addEventListener("input", () => { $("#char-count").textContent = strength.value.length; });
  esForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!esConfirmed) {
      $("#action-confirm-title").textContent = "ESを提出しますか？";
      $("#action-confirm-message").textContent = "入力した内容を提出してよろしいですか？";
      confirmAction = () => { esConfirmed = true; esForm.requestSubmit(); };
      confirmDialog.showModal();
      return;
    }
    esConfirmed = false;
    const user = account();
    if (!user) return;
    user.es = Object.fromEntries(new FormData(esForm).entries());
    persist();
    esForm.classList.add("hidden");
    $("#es-complete").classList.remove("hidden");
    openDialog({ title: "ESを提出しました", message: "エントリーシートの提出が完了しました。" });
  });

  interviewForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!interviewConfirmed) {
      $("#action-confirm-title").textContent = "面接日程を確定しますか？";
      $("#action-confirm-message").textContent = interviewSlot.selectedOptions[0]?.textContent || "選択した日程を確認してください。";
      confirmAction = () => { interviewConfirmed = true; interviewForm.requestSubmit(); };
      confirmDialog.showModal();
      return;
    }
    interviewConfirmed = false;
    const user = account();
    if (!user) return;
    user.interview = { slot: interviewSlot.value };
    persist();
    interviewForm.classList.add("hidden");
    $("#interview-complete").classList.remove("hidden");
    $("#interview-summary").textContent = interviewSlot.selectedOptions[0].textContent;
    openDialog({ title: "面接日時が決定しました", message: "選択した面接日時を登録しました。", detailLabel: "決定した日時", detail: interviewSlot.selectedOptions[0].textContent });
  });

  $("#show-es").addEventListener("click", () => {
    openDialog({ title: "提出したエントリーシート", message: "学生時代に力を入れたことを教えてください", detailLabel: "提出内容", detail: account()?.es?.strength || "" });
  });
  $("#show-interview").addEventListener("click", () => {
    const selected = interviewSlot.selectedOptions[0];
    openDialog({ title: "決定した面接日時", message: "現在登録されている面接日時です。", detailLabel: "面接日時", detail: selected?.textContent || "日時が登録されていません。" });
  });

  persist();
  if (currentUserId) showPortal();
})();
