const IMPORTED_LABEL = "expense-tracker-imported";
const MAX_THREADS_PER_RUN = 50;
const MAX_BODY_LENGTH = 50000;

function requireScriptProperty(name) {
  const value = PropertiesService.getScriptProperties().getProperty(name);

  if (!value) {
    throw new Error("Missing script property: " + name);
  }

  return value;
}

function getOrCreateImportedLabel() {
  return GmailApp.getUserLabelByName(IMPORTED_LABEL) ||
    GmailApp.createLabel(IMPORTED_LABEL);
}

// Client-side precheck so obvious non-receipts never reach the API. A real
// payment mail carries a currency amount AND a transaction-confirmation word,
// and does not read like a promo blast. Keeps the review queue clean and cuts
// wasted API calls.
var CURRENCY_RE = /\b(?:rp|idr|rupiah)\b|rp\s?\d/i;
var CONFIRMATION_RE =
  /(berhasil|sukses|success|paid|dibayar|lunas|pembayaran|payment|struk|e-?receipt|receipt|invoice|transaksi|transaction|bukti pembayaran|order id|no pesanan)/i;
var MARKETING_RE =
  /(unsubscribe|berhenti berlangganan|flash sale|gratis ongkir|berlaku hingga|syarat dan ketentuan|diskon hingga|voucher|kupon|poin kamu|shop now|belanja sekarang|daftar sekarang|penawaran)/i;

function looksLikeReceipt(message) {
  var text = (
    (message.getSubject() || "") +
    "\n" +
    (message.getPlainBody() || "")
  ).toLowerCase();

  return (
    CURRENCY_RE.test(text) &&
    CONFIRMATION_RE.test(text) &&
    !MARKETING_RE.test(text)
  );
}

function importGmailMessage(message, config) {
  const payload = {
    user_email: config.userEmail,
    external_id: message.getId(),
    subject: message.getSubject() || "",
    from: message.getFrom() || "",
    received_at: message.getDate().toISOString(),
    body_text: (message.getPlainBody() || "").slice(0, MAX_BODY_LENGTH),
  };
  const response = UrlFetchApp.fetch(config.baseUrl + "/api/gmail-import", {
    method: "post",
    contentType: "application/json",
    headers: {
      "x-import-secret": config.importSecret,
    },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true,
  });
  const statusCode = response.getResponseCode();

  if (statusCode < 200 || statusCode >= 300) {
    console.error(
      "Gmail import failed for message " +
        message.getId() +
        " with HTTP " +
        statusCode,
    );
    return false;
  }

  return true;
}

function scanGmailReceipts() {
  const config = {
    baseUrl: requireScriptProperty("APP_BASE_URL").replace(/\/$/, ""),
    importSecret: requireScriptProperty("GMAIL_IMPORT_SECRET"),
    userEmail: requireScriptProperty("DASHBOARD_USER_EMAIL"),
  };
  const label = getOrCreateImportedLabel();
  // Exclude promo/social tabs, require a receipt-intent phrase AND a currency
  // token in the same thread. Gmail treats space as AND and {} as OR, so each
  // parenthesised group must match.
  const query =
    "newer_than:30d" +
    " -label:" + IMPORTED_LABEL +
    " -category:promotions -category:social -category:forums" +
    ' (struk OR invoice OR receipt OR "e-receipt" OR "bukti pembayaran"' +
    ' OR "pembayaran berhasil" OR "transaksi berhasil" OR "payment received"' +
    ' OR "your receipt" OR "payment successful")' +
    " (rp OR idr OR rupiah)";
  const threads = GmailApp.search(query, 0, MAX_THREADS_PER_RUN);

  threads.forEach(function (thread) {
    const messages = thread.getMessages();
    const receiptMessages = messages.filter(looksLikeReceipt);

    if (receiptMessages.length === 0) {
      // Nothing receipt-like in the thread; label it so it is not re-scanned.
      thread.addLabel(label);
      return;
    }

    const imported = receiptMessages.every(function (message) {
      return importGmailMessage(message, config);
    });

    if (imported) {
      thread.addLabel(label);
    }
  });
}

function installHourlyTrigger() {
  ScriptApp.getProjectTriggers()
    .filter(function (trigger) {
      return trigger.getHandlerFunction() === "scanGmailReceipts";
    })
    .forEach(function (trigger) {
      ScriptApp.deleteTrigger(trigger);
    });

  ScriptApp.newTrigger("scanGmailReceipts")
    .timeBased()
    .everyHours(1)
    .create();
}
