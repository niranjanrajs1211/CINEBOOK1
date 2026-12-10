(function (root) {
  "use strict";

  var validRoles = ["customer", "owner", "admin"];

  function getStorage() {
    if (!root.CineBookStorage) {
      throw new Error("Load storage.js before auth.js.");
    }
    return root.CineBookStorage;
  }

  function withoutPassword(user) {
    if (!user) {
      return null;
    }
    var safeUser = Object.assign({}, user);
    delete safeUser.password;
    return safeUser;
  }

  function currentUser() {
    var storage = getStorage();
    var id = storage.getSessionUserId();
    return id ? withoutPassword(storage.getById("users", id)) : null;
  }

  function isBlocked(record) {
    var status = record && typeof record.status === "string" ? record.status.toLowerCase() : "";
    return Boolean(record && (record.blocked === true || record.isBlocked === true ||
      record.blockedByAdmin === true || status.indexOf("block") !== -1));
  }

  function blockedTheatreForOwner(user) {
    return getStorage().getCollection("theatres").some(function (theatre) {
      return theatre.ownerId === user.id && isBlocked(theatre);
    });
  }

  function redirectToPendingShow() {
    var storage = getStorage();
    var showId = storage.getPreference("booking.pendingShow", "");
    if (!showId) {
      return false;
    }
    storage.setPreference("booking.pendingShow", "");
    var show = storage.getById("shows", showId);
    if (!show) {
      if (root.CineBookUI) {
        root.CineBookUI.showToast("Your selected show is no longer available.", "error");
      }
      return false;
    }
    if (root.location && typeof root.location.assign === "function") {
      root.location.assign(resolveAppPath("pages/seat-selection.html?show=" + encodeURIComponent(show.id)));
    }
    return true;
  }

  function login(email, password, expectedRole) {
    if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
      throw new TypeError("Enter both your email address and password.");
    }
    if (expectedRole !== undefined && validRoles.indexOf(expectedRole) === -1) {
      throw new TypeError("Role checks must use customer, owner, or admin.");
    }
    var user = getStorage().getCollection("users").find(function (candidate) {
      return candidate.email.toLowerCase() === email.trim().toLowerCase() && candidate.password === password;
    });
    if (!user) {
      throw new Error("The email address or password is incorrect.");
    }
    if (isBlocked(user)) {
      throw new Error("This account has been blocked. Please contact CineBook support.");
    }
    if (user.role === "owner" && blockedTheatreForOwner(user)) {
      throw new Error("This theatre account has been blocked by an administrator. Please contact CineBook support.");
    }
    if (expectedRole && user.role !== expectedRole) {
      throw new Error("This account is registered as " +
        (user.role === "owner" ? "a Theatre Owner" : "a " + user.role.charAt(0).toUpperCase() + user.role.slice(1)) +
        ". Select the matching role to continue.");
    }
    getStorage().setSessionUserId(user.id);
    if (user.role === "customer") {
      redirectToPendingShow();
    }
    return withoutPassword(user);
  }

  function logout(redirectTo) {
    getStorage().clearSession();
    if (redirectTo) {
      root.location.assign(resolveAppPath(redirectTo));
    }
  }

  function register(details) {
    if (!details || typeof details !== "object") {
      throw new TypeError("Registration details are required.");
    }
    var name = typeof details.name === "string" ? details.name.trim() : "";
    var email = typeof details.email === "string" ? details.email.trim().toLowerCase() : "";
    var phone = typeof details.phone === "string" ? details.phone.trim() : "";
    var password = typeof details.password === "string" ? details.password : "";
    if (!name || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error("Enter your name and a valid email address.");
    }
    var phoneDigits = phone.replace(/\D/g, "");
    if (!/^[+\d\s().-]+$/.test(phone) || phoneDigits.length < 7 || phoneDigits.length > 15) {
      throw new Error("Enter a valid phone number.");
    }
    if (password.length < 8) {
      throw new Error("Choose a password with at least 8 characters.");
    }
    var storage = getStorage();
    var duplicate = storage.getCollection("users").some(function (user) {
      return user.email.toLowerCase() === email;
    });
    if (duplicate) {
      throw new Error("An account with that email address already exists.");
    }
    var user = {
      id: "user-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8),
      name: name,
      email: email,
      phone: phone,
      password: password,
      role: "customer",
      cityId: typeof details.cityId === "string" ? details.cityId : "chennai",
      createdAt: new Date().toISOString()
    };
    storage.upsert("users", user);
    storage.setSessionUserId(user.id);
    redirectToPendingShow();
    return withoutPassword(user);
  }

  function resolveAppPath(path) {
    if (!root.location || !root.location.pathname) {
      return path;
    }
    var directory = root.location.pathname.slice(0, root.location.pathname.lastIndexOf("/") + 1);
    if (/\/pages\/$/.test(directory)) {
      directory = directory.slice(0, -"pages/".length);
    }
    return new URL(directory + path.replace(/^\/+/, ""), root.location.origin).href;
  }

  function requireRole(roles, redirectTo) {
    var allowed = Array.isArray(roles) ? roles : [roles];
    if (allowed.some(function (role) { return validRoles.indexOf(role) === -1; })) {
      throw new TypeError("Role checks must use customer, owner, or admin.");
    }
    var user = currentUser();
    if (user && allowed.indexOf(user.role) !== -1) {
      return user;
    }
    var destination = redirectTo || (user ? "index.html" : "pages/login.html");
    if (root.location) {
      root.location.replace(resolveAppPath(destination));
    }
    return null;
  }

  var api = {
    login: login,
    logout: logout,
    register: register,
    getCurrentUser: currentUser,
    hasRole: function (roles) {
      var user = currentUser();
      var allowed = Array.isArray(roles) ? roles : [roles];
      return Boolean(user && allowed.indexOf(user.role) !== -1);
    },
    requireRole: requireRole
  };

  root.CineBookAuth = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
