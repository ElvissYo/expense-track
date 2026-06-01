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
  const query =
    "newer_than:30d -label:" +
    IMPORTED_LABEL +
    " {receipt invoice struk payment transaksi}";
  const threads = GmailApp.search(query, 0, MAX_THREADS_PER_RUN);

  threads.forEach(function (thread) {
    const imported = thread
      .getMessages()
      .every(function (message) {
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
