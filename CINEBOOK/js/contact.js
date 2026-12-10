(function (root) {
  "use strict";

  var MIN_MESSAGE_LENGTH = 10;
  var EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  var PHONE_CHAR_PATTERN = /^[+\d\s().-]+$/;

  var fieldIds = ["c-name", "c-phone", "c-email", "c-subject", "c-message"];
  var errorIds = {
    "c-name": "name-error",
    "c-phone": "phone-error",
    "c-email": "email-error",
    "c-subject": "subject-error",
    "c-message": "message-error"
  };

  function setFieldError(inputId, message) {
    var input = document.getElementById(inputId);
    var errorBox = document.getElementById(errorIds[inputId]);
    if (!input || !errorBox) {
      return;
    }
    var textNode = errorBox.querySelector("span");
    if (message) {
      input.setAttribute("aria-invalid", "true");
      if (textNode) {
        textNode.textContent = message;
      }
      errorBox.hidden = false;
    } else {
      input.removeAttribute("aria-invalid");
      if (textNode) {
        textNode.textContent = "";
      }
      errorBox.hidden = true;
    }
  }

  function clearAllFieldErrors() {
    fieldIds.forEach(function (id) {
      setFieldError(id, "");
    });
  }

  function showSuccessBanner() {
    var success = document.getElementById("contact-success");
    var submitError = document.getElementById("contact-submit-error");
    if (submitError) {
      submitError.hidden = true;
    }
    if (success) {
      success.hidden = false;
    }
  }

  function showSubmitError(message) {
    var success = document.getElementById("contact-success");
    var submitError = document.getElementById("contact-submit-error");
    var submitErrorText = document.getElementById("contact-submit-error-text");
    if (success) {
      success.hidden = true;
    }
    if (submitError && submitErrorText) {
      submitErrorText.textContent = message;
      submitError.hidden = false;
    }
  }

  function hideStatusBanners() {
    var success = document.getElementById("contact-success");
    var submitError = document.getElementById("contact-submit-error");
    if (success) {
      success.hidden = true;
    }
    if (submitError) {
      submitError.hidden = true;
    }
  }

  function validateField(inputId) {
    var input = document.getElementById(inputId);
    if (!input) {
      return "";
    }
    var value = input.value.trim();

    if (inputId === "c-name") {
      if (!value) {
        return "Please enter your full name.";
      }
      if (value.length < 2) {
        return "Name must be at least 2 characters.";
      }
      return "";
    }

    if (inputId === "c-phone") {
      if (!value) {
        return "";
      }
      var digits = value.replace(/\D/g, "");
      if (!PHONE_CHAR_PATTERN.test(value) || digits.length < 7 || digits.length > 15) {
        return "Please enter a valid phone number (7 to 15 digits) or leave it blank.";
      }
      return "";
    }

    if (inputId === "c-email") {
      if (!value || !EMAIL_PATTERN.test(value)) {
        return "Please enter a valid email address (e.g. name@domain.com).";
      }
      return "";
    }

    if (inputId === "c-subject") {
      if (!value) {
        return "Please enter a subject.";
      }
      if (value.length < 3) {
        return "Subject must be at least 3 characters.";
      }
      return "";
    }

    if (inputId === "c-message") {
      if (!value) {
        return "Please enter your message.";
      }
      if (value.length < MIN_MESSAGE_LENGTH) {
        return "Message must be at least " + MIN_MESSAGE_LENGTH + " characters.";
      }
      return "";
    }

    return "";
  }

  function validateForm() {
    var firstInvalidInput = null;
    fieldIds.forEach(function (id) {
      var message = validateField(id);
      setFieldError(id, message);
      if (message && !firstInvalidInput) {
        firstInvalidInput = document.getElementById(id);
      }
    });

    if (firstInvalidInput) {
      firstInvalidInput.focus();
      return null;
    }

    var phoneValue = document.getElementById("c-phone").value.trim();
    return {
      name: document.getElementById("c-name").value.trim(),
      email: document.getElementById("c-email").value.trim(),
      phone: phoneValue || null,
      subject: document.getElementById("c-subject").value.trim(),
      message: document.getElementById("c-message").value.trim()
    };
  }

  function setSubmitting(submitting) {
    var button = document.getElementById("send-message-btn");
    var label = document.getElementById("send-message-label");
    if (!button || !label) {
      return;
    }
    button.disabled = submitting;
    button.setAttribute("aria-busy", String(submitting));
    label.textContent = submitting ? "Sending…" : "Send Message";
  }

  function handleSubmit(event) {
    event.preventDefault();
    hideStatusBanners();

    var payload = validateForm();
    if (!payload) {
      return;
    }

    if (!root.CineBookSupabase || typeof root.CineBookSupabase.insert !== "function") {
      showSubmitError("Unable to connect to our messaging service right now. Please try again later.");
      return;
    }

    setSubmitting(true);
    root.CineBookSupabase.insert("contact_messages", payload)
      .then(function () {
        document.getElementById("contact-form").reset();
        clearAllFieldErrors();
        showSuccessBanner();
      })
      .catch(function () {
        showSubmitError("We couldn't send your message right now. Please check your connection and try again.");
      })
      .finally(function () {
        setSubmitting(false);
      });
  }

  function initFaqAccordion() {
    document.querySelectorAll(".faq-trigger").forEach(function (button) {
      button.addEventListener("click", function () {
        var item = button.closest(".faq-item");
        var panelId = button.getAttribute("aria-controls");
        var panel = panelId ? document.getElementById(panelId) : null;
        if (!item || !panel) {
          return;
        }
        var isExpanded = button.getAttribute("aria-expanded") === "true";
        button.setAttribute("aria-expanded", String(!isExpanded));
        panel.hidden = isExpanded;
        item.classList.toggle("is-open", !isExpanded);
      });
    });
  }

  function initialize() {
    var form = document.getElementById("contact-form");
    if (form) {
      form.addEventListener("submit", handleSubmit);
      fieldIds.forEach(function (id) {
        var input = document.getElementById(id);
        if (!input) {
          return;
        }
        input.addEventListener("input", function () {
          if (input.getAttribute("aria-invalid") === "true") {
            setFieldError(id, validateField(id));
          }
        });
      });
    }
    initFaqAccordion();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize, { once: true });
  } else {
    initialize();
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
