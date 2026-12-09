"""Read-only live microphone UI test using Chrome's synthetic audio source."""

import os
from playwright.sync_api import sync_playwright

base = os.environ.get("BROWSER_SMOKE_BASE", "https://mrugo.dev").rstrip("/")
if base != "https://mrugo.dev" and not base.startswith("http://127.0.0.1:"):
    raise ValueError("Voice smoke target must be mrugo.dev or loopback")

with sync_playwright() as playwright:
    chrome_args = ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"]
    if os.environ.get("VOICE_CAPTURE_FILE"):
        chrome_args.append("--use-file-for-fake-audio-capture=" + os.environ["VOICE_CAPTURE_FILE"])
    browser = playwright.chromium.launch(
        headless=True,
        executable_path=os.environ.get(
            "BROWSER_SMOKE_CHROME", r"C:\Program Files\Google\Chrome\Application\chrome.exe"
        ),
        args=chrome_args,
    )
    context = browser.new_context(permissions=["microphone"])
    page = context.new_page()
    transcriptions = []
    page.on("request", lambda request: transcriptions.append(request.url) if "bluezo-transcribe" in request.url else None)
    response = page.goto(base + "/", wait_until="domcontentloaded", timeout=30000)
    assert response is not None and response.status == 200
    page.get_by_role("button", name="Open Bluezo AI").click()
    dialog = page.get_by_role("dialog", name="Bluezo Support")
    dialog.get_by_role("button", name="Record voice note").click()
    dialog.get_by_role("status").get_by_text("Listening...").wait_for(timeout=10000)
    if os.environ.get("VOICE_TRANSMIT_TEST") == "1":
        if os.environ.get("VOICE_CAPTURE_FILE"):
            dialog.get_by_text("0:05").wait_for(timeout=10000)
        if os.environ.get("VOICE_CAPTURE_FILE"):
            with page.expect_response(lambda r: "bluezo-chat" in r.url, timeout=60000) as chat_response:
                with page.expect_response(lambda r: "bluezo-transcribe" in r.url, timeout=45000) as captured:
                    dialog.get_by_role("button", name="Stop recording and transcribe").click()
            chat_status = chat_response.value.status
            assert chat_status == 200, f"Chat response returned HTTP {chat_status}"
        else:
            with page.expect_response(lambda r: "bluezo-transcribe" in r.url, timeout=45000) as captured:
                dialog.get_by_role("button", name="Stop recording and transcribe").click()
        result = captured.value
        dialog.get_by_role("button", name="Record voice note").wait_for(timeout=45000)
        if os.environ.get("VOICE_CAPTURE_FILE"):
            transcript = result.json().get("text", "")
            assert "security test" in transcript.lower(), "Synthetic speech was not transcribed as expected"
            print(f"PASS: synthetic speech transcription returned HTTP {result.status}, included the test phrase and chat replied HTTP {chat_status}")
        else:
            print(f"PASS: synthetic-silence transcription returned HTTP {result.status} and the chat returned to ready state")
        assert result.status < 500, "Transcription service returned a server error"
    else:
        dialog.get_by_role("button", name="Delete voice note").click()
        dialog.get_by_role("button", name="Record voice note").wait_for(timeout=10000)
        assert not transcriptions, "Deleting a synthetic recording sent audio to transcription"
        print("PASS: synthetic microphone entered recording state and deletion sent no audio")
    context.close()
    browser.close()
