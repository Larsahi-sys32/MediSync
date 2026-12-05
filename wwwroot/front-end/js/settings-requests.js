/* ========================================
   SETTINGS: REPORT A BUG + DELETE ACCOUNT REQUEST

   Sends to the same ASP.NET app (same-origin cookie login):
     POST /api/BugReports          multipart: message, image-upload
     POST /api/DeletionRequests    JSON: { reason, feedback }

   The admin site reviews both under /admin.
======================================== */

document.addEventListener("DOMContentLoaded", () => {

  // The API answers with { message }, ASP.NET validation errors, or text
  async function readError(response, fallback) {
    try {
      const data = await response.json();

      if (data && data.message) return data.message;

      if (data && data.errors) {
        const first = Object.values(data.errors).flat()[0];
        if (first) return first;
      }
    } catch (error) {
      // Not JSON. Use the fallback below.
    }

    return fallback;
  }

  function setStatus(element, message, type) {
    if (!element) return;

    element.textContent = message;
    element.classList.remove("error", "success");

    if (type) element.classList.add(type);
  }

  /* ========================================
     REPORT A BUG
  ======================================== */

  const bugForm = document.querySelector("#bugReportForm");

  if (bugForm) {
    const bugStatus = document.querySelector("#bugReportStatus");
    const fileInput = document.querySelector("#image-upload");
    const fileNameText = document.querySelector("#file-name-text");
    const submitButton = bugForm.querySelector(".submit-btn");

    const NO_FILE_TEXT = "No file chosen";

    if (fileInput && fileNameText) {
      fileInput.addEventListener("change", () => {
        fileNameText.textContent = fileInput.files.length
          ? fileInput.files[0].name
          : NO_FILE_TEXT;
      });
    }

    bugForm.addEventListener("submit", async event => {
      event.preventDefault();

      setStatus(bugStatus, "", null);

      const message = bugForm.elements["message"].value.trim();

      if (!message) {
        setStatus(bugStatus, "Please describe the bug.", "error");
        return;
      }

      submitButton.disabled = true;

      try {
        const response = await fetch("/api/BugReports", {
          method: "POST",
          credentials: "same-origin",
          body: new FormData(bugForm)
        });

        if (response.status === 401) {
          setStatus(bugStatus, "Please log in again to send a report.", "error");
          return;
        }

        if (!response.ok) {
          setStatus(
            bugStatus,
            await readError(response, "Unable to send your report."),
            "error"
          );
          return;
        }

        bugForm.reset();

        if (fileNameText) fileNameText.textContent = NO_FILE_TEXT;

        setStatus(bugStatus, "Thank you. Your report was sent.", "success");

      } catch (error) {
        setStatus(bugStatus, "Unable to reach the server.", "error");

      } finally {
        submitButton.disabled = false;
      }
    });
  }

  /* ========================================
     DELETE ACCOUNT (request, reviewed by an admin)
  ======================================== */

  const openButton = document.querySelector("#deleteAccountButton");
  const overlay = document.querySelector("#deleteRequestOverlay");

  if (openButton && overlay) {
    const reasonSelect = document.querySelector("#deleteReason");
    const feedbackInput = document.querySelector("#deleteFeedback");
    const status = document.querySelector("#deleteRequestStatus");
    const cancelButton = document.querySelector("#deleteRequestCancel");
    const sendButton = document.querySelector("#deleteRequestSubmit");

    function openDialog() {
      reasonSelect.value = "";
      feedbackInput.value = "";
      setStatus(status, "", null);
      sendButton.disabled = false;
      sendButton.textContent = "Send request";
      overlay.hidden = false;
      reasonSelect.focus();
    }

    function closeDialog() {
      overlay.hidden = true;
      openButton.focus();
    }

    openButton.addEventListener("click", openDialog);
    cancelButton.addEventListener("click", closeDialog);

    overlay.addEventListener("click", event => {
      if (event.target === overlay) closeDialog();
    });

    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && !overlay.hidden) closeDialog();
    });

    sendButton.addEventListener("click", async () => {
      setStatus(status, "", null);

      if (!reasonSelect.value) {
        setStatus(status, "Please choose a reason.", "error");
        return;
      }

      sendButton.disabled = true;

      try {
        const response = await fetch("/api/DeletionRequests", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            reason: reasonSelect.value,
            feedback: feedbackInput.value.trim()
          })
        });

        if (response.status === 401) {
          setStatus(status, "Please log in again to send a request.", "error");
          sendButton.disabled = false;
          return;
        }

        if (!response.ok) {
          setStatus(
            status,
            await readError(response, "Unable to send your request."),
            "error"
          );
          sendButton.disabled = false;
          return;
        }

        // Stay signed in. The account is only removed after an admin approves.
        setStatus(
          status,
          "Request sent. An administrator will review it.",
          "success"
        );

        sendButton.textContent = "Sent";

      } catch (error) {
        setStatus(status, "Unable to reach the server.", "error");
        sendButton.disabled = false;
      }
    });
  }

});
