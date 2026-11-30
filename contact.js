"use strict";

// Set after deploying and testing the Worker; use its full /contact URL.
// Keep empty until GAS and Worker integration tests are complete.
const KAMPUS_CONTACT_API = "https://kampus-contact.key-9629.workers.dev/contact";

document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("kampusContactForm");
  const button = document.getElementById("contactSubmit");
  const status = document.getElementById("contactStatus");
  const notice = document.getElementById("contactNotice");
  const widgetSection = document.getElementById("contactTurnstileSection");
  const widgetContainer = widgetSection?.querySelector(".cf-turnstile");
  let widgetId = null;
  let pending = false;

  if (!KAMPUS_CONTACT_API || !widgetContainer) {
    button.disabled = true;
    return;
  }

  const endpoint = new URL(KAMPUS_CONTACT_API);
  if (endpoint.protocol !== "https:" || endpoint.pathname !== "/contact") {
    button.disabled = true;
    return;
  }

  widgetSection.hidden = false;
  notice.textContent = "現在は接続テスト中です。入力・認証の確認はできますが、お問い合わせはまだ受け付けていません。";
  notice.classList.remove("contact-notice");

  function refreshButton() {
    button.disabled = pending ||
      !window.turnstile ||
      widgetId === null ||
      !window.turnstile.getResponse(widgetId);
  }

  function resetTurnstile() {
    if (window.turnstile && widgetId !== null) {
      window.turnstile.reset(widgetId);
    }
    refreshButton();
  }

  const script = document.createElement("script");
  script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
  script.async = true;
  script.defer = true;
  script.onload = () => {
    try {
      widgetId = window.turnstile.render(widgetContainer, {
        sitekey: widgetContainer.dataset.sitekey,
        action: "kampus_contact",
        callback: refreshButton,
        "expired-callback": refreshButton,
        "error-callback": () => {
          status.textContent = "認証の読み込みに失敗しました。ページを再読み込みしてください。";
          refreshButton();
        },
      });
      refreshButton();
    } catch (_) {
      status.textContent = "認証を開始できませんでした。ページを再読み込みしてください。";
    }
  };
  script.onerror = () => {
    status.textContent = "認証サービスに接続できません。時間をおいてお試しください。";
  };
  document.head.appendChild(script);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (pending || !form.reportValidity()) return;

    const token = widgetId !== null && window.turnstile
      ? window.turnstile.getResponse(widgetId)
      : "";
    if (!token) {
      status.textContent = "ロボット認証を完了してください。";
      return;
    }

    pending = true;
    refreshButton();
    status.textContent = "送信しています…";

    const data = {
      category: document.getElementById("contactCategory").value,
      name: document.getElementById("contactName").value,
      affiliation: document.getElementById("contactAffiliation").value,
      email: document.getElementById("contactEmail").value,
      message: document.getElementById("contactMessage").value,
      consent: document.getElementById("contactConsent").checked,
      website: document.getElementById("contactWebsite").value,
      turnstileToken: token,
    };

    try {
      const response = await fetch(KAMPUS_CONTACT_API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const result = await response.json();
      if (!response.ok || !result.ok || !result.reference) {
        throw new Error(result.error || "送信に失敗しました。");
      }

      form.reset();
      status.textContent = "お問い合わせを受け付けました。受付番号：" + result.reference;
    } catch (error) {
      status.textContent = error instanceof TypeError
        ? "通信結果を確認できませんでした。再送信前に事務局へお問い合わせください。"
        : error.message;
    } finally {
      pending = false;
      resetTurnstile();
    }
  });
});
