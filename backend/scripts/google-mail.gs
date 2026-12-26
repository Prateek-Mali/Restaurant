// Paste this in https://script.google.com with the Gmail that should send the emails of the app.
// Then: Deploy, New deployment, Web app. Execute as: Me. Who has access: Anyone.
// Put the Web app URL in Render as MAIL_SCRIPT_URL. The URL is the password: whoever has it can send
// emails from this Gmail, so never share it. If it leaks: Deploy, Manage deployments, Archive.
function doPost(e) {
  try {
    const mail = JSON.parse(e.postData.contents);
    MailApp.sendEmail({
      to: mail.to.join(','),
      subject: mail.subject,
      htmlBody: mail.html,
      name: mail.name,
      attachments: (mail.files || []).map((f) => Utilities.newBlob(Utilities.base64Decode(f.content), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', f.name)),
    });
    return answer({ sent: true });
  } catch (err) {
    return answer({ sent: false, reason: String(err.message || err) });
  }
}

function answer(result) {
  return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
}
