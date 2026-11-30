"use strict";
// Keep the production page disabled until the GAS deployment is publicly
// accessible, tested, and approved for opening to external visitors.
// Recipient addresses remain in GAS Script Properties, never here.
const KAMPUS_CONTACT_ENDPOINT = "";

document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("kampusContactForm");
  const button = document.getElementById("contactSubmit");
  const status = document.getElementById("contactStatus");
  const notice = document.getElementById("contactNotice");

  if (!KAMPUS_CONTACT_ENDPOINT) {
    button.disabled = true;
    return;
  }

  // GAS google.script.run works within the GAS-hosted iframe, not directly
  // from GitHub Pages. The GAS doGet() must allow framing, and the deployment
  // must permit anonymous access before this endpoint is enabled.
  const frame = document.createElement("iframe");
  frame.src = KAMPUS_CONTACT_ENDPOINT;
  frame.title = "KaMPUS お問い合わせフォーム";
  frame.loading = "eager";
  frame.referrerPolicy = "strict-origin-when-cross-origin";
  frame.style.cssText = "display:block;width:100%;min-height:900px;border:0;background:transparent";
  frame.setAttribute("aria-label", "KaMPUS お問い合わせフォーム");

  const link = document.createElement("a");
  link.href = KAMPUS_CONTACT_ENDPOINT;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = "フォームが表示されない場合は別画面で開く";

  form.hidden = true;
  status.hidden = true;
  notice.textContent = "以下のフォームからお問い合わせください。";
  notice.classList.remove("contact-notice");
  notice.insertAdjacentElement("afterend", frame);
  frame.insertAdjacentElement("afterend", link);
});
