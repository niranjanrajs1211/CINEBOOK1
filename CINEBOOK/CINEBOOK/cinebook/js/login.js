(function (root) {
  "use strict";

  var selectedRole = "customer";
  var mode = "login";

  function appUrl(path) {
    return root.CineBookUI.appUrl(path);
  }

  function emailIsValid(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  }

  function setFieldError(inputId, message) {
    var input = document.getElementById(inputId);
    var error = document.getElementById(inputId + "-error");
    if (!input || !error) {
      return;
    }
    input.setAttribute("aria-invalid", message ? "true" : "false");
    error.textContent = message || "";
    error.hidden = !message;
  }

  function clearFormErrors(form) {
    form.querySelectorAll("input").forEach(function (input) {
      input.removeAttribute("aria-invalid");
      var error = document.getElementById(input.id + "-error");
      if (error) {
        error.textContent = "";
        error.hidden = true;
      }
    });
    hideBanner();
  }

  function showBanner(message) {
    var banner = document.getElementById("auth-error-banner");
    banner.textContent = message;
    banner.hidden = false;
  }

  function hideBanner() {
    var banner = document.getElementById("auth-error-banner");
    banner.textContent = "";
    banner.hidden = true;
  }

  function roleName(role) {
    return role === "owner" ? "Theatre Owner" : role.charAt(0).toUpperCase() + role.slice(1);
  }

  function setMode(nextMode) {
    mode = nextMode;
    var loginForm = document.getElementById("login-form");
    var registerForm = document.getElementById("register-form");
    var registerToggle = document.getElementById("register-toggle-row");
    var title = document.getElementById("auth-title");
    var subtitle = document.getElementById("auth-subtitle");
    loginForm.hidden = mode !== "login";
    registerForm.hidden = mode !== "register";
    registerToggle.hidden = selectedRole !== "customer" || mode !== "login";
    title.textContent = mode === "register" ? "Create your account" : "Welcome back";
    subtitle.textContent = mode === "register"
      ? "Create a customer account to book tickets"
      : selectedRole === "customer"
        ? "Sign in to manage bookings and reserve seats"
        : selectedRole === "owner"
          ? "Theatre Owner portal — manage screens and showtimes"
          : "Platform Admin portal — oversee theatres and users";
    clearFormErrors(loginForm);
    clearFormErrors(registerForm);
  }

  function setRole(role, tab) {
    selectedRole = role;
    document.querySelectorAll(".role-tab").forEach(function (roleTab) {
      var isSelected = roleTab === tab;
      roleTab.classList.toggle("is-selected", isSelected);
      roleTab.setAttribute("aria-selected", String(isSelected));
    });
    setMode("login");
  }

  function hasValidPendingShow() {
    var showId = root.CineBookStorage.getPreference("booking.pendingShow", "");
    return Boolean(showId && root.CineBookStorage.getById("shows", showId));
  }

  function redirectAfterLogin(user, pendingShow) {
    if (user.role === "customer" && pendingShow) {
      return;
    }
    var params = new URLSearchParams(root.location.search);
    var returnPage = params.get("return");
    var destination;
    if (user.role === "customer" && returnPage === "payment") {
      destination = "pages/payment.html";
    } else if (user.role === "customer" && returnPage === "confirmation") {
      destination = "pages/confirmation.html?booking=" + encodeURIComponent(params.get("booking") || "");
    } else if (user.role === "customer" && returnPage === "my-bookings") {
      destination = "pages/my-bookings.html";
    } else {
      destination = user.role === "owner"
        ? "pages/owner-dashboard.html"
        : user.role === "admin"
          ? "pages/admin-dashboard.html"
          : "index.html";
    }
    root.location.assign(appUrl(destination));
  }

  function validateLogin() {
    var email = document.getElementById("login-email").value.trim();
    var password = document.getElementById("login-password").value;
    var valid = true;
    setFieldError("login-email", "");
    setFieldError("login-password", "");
    hideBanner();
    if (!email) {
      setFieldError("login-email", "Enter your email address.");
      valid = false;
    } else if (!emailIsValid(email)) {
      setFieldError("login-email", "Enter a valid email address.");
      valid = false;
    }
    if (!password) {
      setFieldError("login-password", "Enter your password.");
      valid = false;
    } else if (password.length < 8) {
      setFieldError("login-password", "Password must be at least 8 characters.");
      valid = false;
    }
    return valid ? { email: email, password: password } : null;
  }

  function handleLogin(event) {
    event.preventDefault();
    var credentials = validateLogin();
    if (!credentials) {
      return;
    }
    var pendingShow = selectedRole === "customer" && hasValidPendingShow();
    try {
      var user = root.CineBookAuth.login(credentials.email, credentials.password, selectedRole);
      redirectAfterLogin(user, pendingShow);
    } catch (error) {
      showBanner(error.message);
    }
  }

  function validateRegistration() {
    var values = {
      name: document.getElementById("reg-name").value.trim(),
      email: document.getElementById("reg-email").value.trim(),
      phone: document.getElementById("reg-phone").value.trim(),
      password: document.getElementById("reg-password").value,
      confirmation: document.getElementById("reg-confirm").value
    };
    var valid = true;
    ["reg-name", "reg-email", "reg-phone", "reg-password", "reg-confirm"].forEach(function (id) {
      setFieldError(id, "");
    });
    hideBanner();
    if (!values.name) {
      setFieldError("reg-name", "Enter your full name.");
      valid = false;
    }
    if (!values.email) {
      setFieldError("reg-email", "Enter your email address.");
      valid = false;
    } else if (!emailIsValid(values.email)) {
      setFieldError("reg-email", "Enter a valid email address.");
      valid = false;
    }
    var digits = values.phone.replace(/\D/g, "");
    if (!values.phone) {
      setFieldError("reg-phone", "Enter your phone number.");
      valid = false;
    } else if (!/^[+\d\s().-]+$/.test(values.phone) || digits.length < 7 || digits.length > 15) {
      setFieldError("reg-phone", "Enter a valid phone number.");
      valid = false;
    }
    if (!values.password) {
      setFieldError("reg-password", "Create a password.");
      valid = false;
    } else if (values.password.length < 8) {
      setFieldError("reg-password", "Password must be at least 8 characters.");
      valid = false;
    }
    if (!values.confirmation) {
      setFieldError("reg-confirm", "Confirm your password.");
      valid = false;
    } else if (values.password !== values.confirmation) {
      setFieldError("reg-confirm", "Passwords do not match.");
      valid = false;
    }
    return valid ? values : null;
  }

  function handleRegistration(event) {
    event.preventDefault();
    if (selectedRole !== "customer") {
      showBanner("Only customer accounts can register.");
      setMode("login");
      return;
    }
    var values = validateRegistration();
    if (!values) {
      return;
    }
    var pendingShow = hasValidPendingShow();
    try {
      var user = root.CineBookAuth.register({
        name: values.name,
        email: values.email,
        phone: values.phone,
        password: values.password
      });
      redirectAfterLogin(user, pendingShow);
    } catch (error) {
      if (/already exists/i.test(error.message)) {
        setFieldError("reg-email", error.message);
      } else {
        showBanner(error.message);
      }
    }
  }

  function initializePasswordToggles() {
    document.querySelectorAll("[data-toggle-password]").forEach(function (button) {
      button.addEventListener("click", function () {
        var input = document.getElementById(button.dataset.togglePassword);
        if (!input) {
          return;
        }
        var visible = input.type === "password";
        input.type = visible ? "text" : "password";
        button.setAttribute("aria-pressed", String(visible));
        button.setAttribute("aria-label", visible ? "Hide password" : "Show password");
      });
    });
  }

  function initialize() {
    if (!root.CineBookAuth || !root.CineBookStorage || !root.CineBookUI) {
      throw new Error("Load CineBook storage, auth, and UI before login.js.");
    }
    document.getElementById("copyright-year").textContent = String(new Date().getFullYear());
    document.querySelectorAll(".role-tab").forEach(function (tab) {
      tab.addEventListener("click", function () {
        setRole(tab.dataset.role, tab);
      });
    });
    document.getElementById("login-form").addEventListener("submit", handleLogin);
    document.getElementById("register-form").addEventListener("submit", handleRegistration);
    document.getElementById("show-register-btn").addEventListener("click", function () {
      if (selectedRole === "customer") {
        setMode("register");
      }
    });
    document.getElementById("show-login-btn").addEventListener("click", function () {
      setMode("login");
    });
    initializePasswordToggles();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize, { once: true });
  } else {
    initialize();
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
