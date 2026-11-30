/**
 * KaMPUS contact Worker -> GAS JSON endpoint.
 * Add this file to the SAME standalone contact GAS project.
 *
 * Script Properties:
 *   CONTACT_BRIDGE_SECRET: same long random value as Worker BRIDGE_SHARED_SECRET
 *   CONTACT_PUBLIC_ENABLED: "true" only after final verification
 *
 * Never include the secret in GitHub Pages JS or public HTML.
 */
function doPost(e) {
  const json = function(value) {
    return ContentService
      .createTextOutput(JSON.stringify(value))
      .setMimeType(ContentService.MimeType.JSON);
  };

  try {
    const props = PropertiesService.getScriptProperties();

    // Fail closed until the site and backend have been fully verified.
    if (props.getProperty('CONTACT_PUBLIC_ENABLED') !== 'true') {
      return json({ok:false, error:'受付準備中です。'});
    }

    const expected = props.getProperty('CONTACT_BRIDGE_SECRET');
    if (!expected || !e || !e.postData || !e.postData.contents) {
      return json({ok:false, error:'不正なリクエストです。'});
    }

    const request = JSON.parse(e.postData.contents);
    if (!request || typeof request.bridgeSecret !== 'string' ||
        request.bridgeSecret !== expected) {
      return json({ok:false, error:'不正なリクエストです。'});
    }
    if (!request.payload || typeof request.payload !== 'object') {
      return json({ok:false, error:'入力情報が不正です。'});
    }

    // submitContactForm() MUST validate the Turnstile token with Siteverify
    // BEFORE any sheet write or email. Do not remove that verification.
    const result = submitContactForm(request.payload);
    return json({ok:true, reference:result.reference});

  } catch (error) {
    // Do not expose secrets or internal stack traces.
    Logger.log('KaMPUS contact doPost rejected or failed: ' + error.name);
    return json({ok:false, error:'送信を受け付けられませんでした。入力内容と認証を確認してください。'});
  }
}

/**
 * Read-only test. No mail, sheet write, external request, or trigger changes.
 * Keep CONTACT_PUBLIC_ENABLED unset/false at the time of this test.
 */
function testKampusBridgeClosed() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('CONTACT_PUBLIC_ENABLED') === 'true') {
    throw new Error('先に CONTACT_PUBLIC_ENABLED を false に戻してください。');
  }
  const output = doPost({postData:{contents:JSON.stringify({payload:{}})}});
  const result = JSON.parse(output.getContent());
  const ok = result.ok === false && result.error === '受付準備中です。';
  Logger.log(JSON.stringify({
    test:'公開前の受付停止',
    expected:false,
    actual:result.ok,
    result:ok?'PASS':'FAIL'
  }));
  Logger.log('===== テスト結果 ' + (ok?'1/1 PASS':'0/1 FAIL') + ' =====');
}
