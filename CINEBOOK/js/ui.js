(function (root) {
  "use strict";

  function isInsidePages() {
    return Boolean(root.location && /\/pages\//i.test(root.location.pathname));
  }

  function appUrl(path) {
    var cleanPath = String(path || "").replace(/^\/+/, "");
    return isInsidePages() ? "../" + cleanPath : cleanPath;
  }

  function brandMark() {
    return '<span class="brand-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none">' +
      '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5h11A2.5 2.5 0 0 1 20 7.5v2.1a1.9 1.9 0 0 0 0 3.8v2.1a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5v-2.1a1.9 1.9 0 0 0 0-3.8V7.5Z" stroke="currentColor" stroke-width="2"></path>' +
      '<path d="M10 9.5 14.5 12 10 14.5v-5Z" fill="currentColor"></path></svg></span>';
  }

  function isCurrentPage(path) {
    if (!root.location) {
      return false;
    }
    var current = root.location.pathname.replace(/\/index\.html$/i, "").replace(/\/+$/, "");
    var target = new URL(appUrl(path), root.location.href).pathname.replace(/\/index\.html$/i, "").replace(/\/+$/, "");
    if (current === target) {
      return true;
    }
    return /\/pages\/movies\.html$/i.test(target) &&
      /\/pages\/(?:movie-details|showtimes)\.html$/i.test(root.location.pathname);
  }

  function navLink(path, label) {
    return '<a href="' + appUrl(path) + '"' + (isCurrentPage(path) ? ' aria-current="page"' : "") + ">" + label + "</a>";
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (character) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character];
    });
  }

  function getElement(target) {
    return typeof target === "string" ? document.querySelector(target) : target;
  }

  function injectNavbar(target) {
    var container = getElement(target || "[data-cinebook-navbar]");
    if (!container) {
      container = document.createElement("div");
      container.setAttribute("data-cinebook-navbar", "");
      document.body.prepend(container);
    }

    var data = root.CineBookData;
    var cities = data ? data.cities : [];
    var storage = root.CineBookStorage;
    var selectedCity = storage ? storage.getPreference("city", "chennai") : "chennai";
    var user = root.CineBookAuth ? root.CineBookAuth.getCurrentUser() : null;
    var cityOptions = cities.map(function (city) {
      return '<option value="' + escapeHtml(city.id) + '"' + (city.id === selectedCity ? " selected" : "") + ">" +
        escapeHtml(city.name) + "</option>";
    }).join("");
    var accountControl = user
      ? '<span class="nav-greeting">Hi, ' + escapeHtml(user.name) + '</span><button class="button button-secondary nav-account-button" type="button" data-action="logout">Log out</button>'
      : '<a class="button nav-account-button" href="' + appUrl("pages/login.html") + '"><span class="desktop-account-label">Login / Sign Up</span><span class="mobile-account-label">Login</span></a>';

    container.innerHTML = '<header class="navbar"><div class="container navbar-inner">' +
      '<a class="brand" href="' + appUrl("index.html") + '" aria-label="CineBook home">' + brandMark() + '<span>Cine<span class="brand-accent">Book</span></span></a>' +
      '<nav class="nav-links" data-nav-links aria-label="Primary navigation">' +
      navLink("index.html", "Home") + navLink("pages/movies.html", "Movies") + navLink("pages/theatres.html", "Theatres") +
      (user && user.role === "owner" ? navLink("pages/owner-dashboard.html", "Owner") : "") +
      (user && user.role === "admin" ? navLink("pages/admin-dashboard.html", "Admin") : "") +
      '</nav><form class="nav-search" role="search" data-site-search><label class="sr-only" for="cinebook-search">Search movies</label>' +
      '<span class="nav-search-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><circle cx="10.8" cy="10.8" r="6.3"></circle><path d="m15.5 15.5 4.2 4.2"></path></svg></span>' +
      '<input id="cinebook-search" type="search" autocomplete="off" placeholder="Search movies, theatres" aria-controls="cinebook-search-suggestions" aria-expanded="false">' +
      '<button class="nav-search-submit" type="submit" aria-label="Search"><span aria-hidden="true">→</span></button>' +
      '<div class="search-suggestions" id="cinebook-search-suggestions" role="listbox" aria-label="Movie suggestions" hidden></div></form>' +
      '<div class="nav-actions"><label class="sr-only" for="cinebook-city">Select city</label><div class="nav-city-picker">' +
      '<span class="nav-city-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"></path><circle cx="12" cy="10" r="2.5"></circle></svg></span>' +
      '<select class="select" id="cinebook-city" aria-label="Select city">' + cityOptions + '</select></div>' + accountControl +
      '<button class="button button-secondary nav-toggle" type="button" data-action="toggle-nav" aria-expanded="false" aria-label="Toggle navigation">Menu</button>' +
      '</div></div></header>';

    var citySelect = container.querySelector("#cinebook-city");
    if (citySelect && storage) {
      citySelect.addEventListener("change", function () {
        storage.setPreference("city", citySelect.value);
        document.dispatchEvent(new CustomEvent("cinebook:citychange", { detail: { cityId: citySelect.value } }));
      });
    }
    container.onclick = function (event) {
      var action = event.target.closest("[data-action]");
      if (!action) {
        return;
      }
      if (action.dataset.action === "toggle-nav") {
        var nav = container.querySelector("[data-nav-links]");
        var isOpen = nav.classList.toggle("is-open");
        action.setAttribute("aria-expanded", String(isOpen));
      }
      if (action.dataset.action === "logout" && root.CineBookAuth) {
        root.CineBookAuth.logout();
        injectNavbar(container);
        showToast("You have been logged out.", "info");
      }
    };
    var searchForm = container.querySelector("[data-site-search]");
    var searchInput = container.querySelector("#cinebook-search");
    if (searchForm && searchInput) {
      searchForm.addEventListener("submit", function (event) {
        if (document.getElementById("hero-slides") || document.getElementById("movies-grid")) {
          return;
        }
        event.preventDefault();
        var query = searchInput.value.trim();
        var target = appUrl("pages/movies.html") + (query ? "?search=" + encodeURIComponent(query) : "");
        root.location.assign(target);
      });
    }
    return container;
  }

  function injectFooter(target) {
    var container = getElement(target || "[data-cinebook-footer]");
    if (!container) {
      container = document.createElement("div");
      container.setAttribute("data-cinebook-footer", "");
      document.body.appendChild(container);
    }
    container.innerHTML = '<footer class="footer"><div class="container footer-content">' +
      '<div class="footer-main"><div class="footer-about" id="about"><a class="brand" href="' + appUrl("index.html") +
      '">' + brandMark() + '<span>Cine<span class="brand-accent">Book</span></span></a>' +
      '<p>Curated cinema ticketing &amp; theatre management across India.</p></div>' +
      '<nav class="footer-links" aria-label="Footer navigation"><a href="' + appUrl("pages/about.html") +
      '"' + (isCurrentPage("pages/about.html") ? ' aria-current="page"' : "") + '>About</a><a href="' + appUrl("pages/contact.html") +
      '"' + (isCurrentPage("pages/contact.html") ? ' aria-current="page"' : "") + '>Contact</a>' +
      '<span class="footer-socials" aria-hidden="true">' +
      '<span class="footer-social-icon"><svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="5"></rect><circle cx="12" cy="12" r="4"></circle><circle cx="17.5" cy="6.5" r=".6" fill="currentColor"></circle></svg></span>' +
      '<span class="footer-social-icon"><svg viewBox="0 0 24 24"><path d="M5 4l14 16M19 4 5 20"></path></svg></span>' +
      '<span class="footer-social-icon"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="4"></rect><path d="m10 9 5 3-5 3z"></path></svg></span>' +
      '</span></nav></div>' +
      '<div class="footer-bottom"><p>&copy; ' + new Date().getFullYear() + ' CineBook Entertainment Pvt. Ltd. All rights reserved.</p>' +
      '<a href="' + appUrl("pages/login.html") + '">Theatre Owner / Admin Login</a></div></div></footer>';
    var searchForm = container.querySelector("[data-site-search]");
    var searchInput = container.querySelector("#cinebook-search");
    if (searchForm && searchInput) {
      searchForm.addEventListener("submit", function (event) {
        if (document.getElementById("hero-slides") || document.getElementById("movies-grid")) {
          return;
        }
        event.preventDefault();
        var query = searchInput.value.trim();
        var target = appUrl("pages/movies.html") + (query ? "?search=" + encodeURIComponent(query) : "");
        root.location.assign(target);
      });
    }
    return container;
  }

  function showToast(message, type, duration) {
    var region = document.querySelector("[data-toast-region]");
    if (!region) {
      region = document.createElement("div");
      region.className = "toast-region";
      region.dataset.toastRegion = "";
      region.setAttribute("aria-live", "polite");
      region.setAttribute("aria-atomic", "false");
      document.body.appendChild(region);
    }
    var toast = document.createElement("div");
    var variant = ["success", "error", "info"].indexOf(type) === -1 ? "info" : type;
    toast.className = "toast toast-" + variant;
    toast.setAttribute("role", variant === "error" ? "alert" : "status");
    toast.textContent = String(message);
    region.appendChild(toast);
    root.setTimeout(function () {
      toast.remove();
      if (!region.childElementCount) {
        region.remove();
      }
    }, typeof duration === "number" && duration >= 0 ? duration : 3500);
    return toast;
  }

  function openModal(content, options) {
    var settings = options || {};
    var dialog = document.createElement("dialog");
    dialog.className = "modal";
    dialog.setAttribute("aria-label", settings.title || "CineBook dialog");
    var body = document.createElement("div");
    body.className = "modal-content";
    if (settings.title) {
      var heading = document.createElement("div");
      heading.className = "modal-header";
      var title = document.createElement("h2");
      title.textContent = settings.title;
      heading.appendChild(title);
      var closeButton = document.createElement("button");
      closeButton.type = "button";
      closeButton.className = "button button-ghost";
      closeButton.textContent = "Close";
      closeButton.setAttribute("aria-label", "Close dialog");
      closeButton.addEventListener("click", function () { closeModal(dialog); });
      heading.appendChild(closeButton);
      body.appendChild(heading);
    }
    if (content instanceof root.Node) {
      body.appendChild(content);
    } else {
      var text = document.createElement("p");
      text.textContent = String(content == null ? "" : content);
      body.appendChild(text);
    }
    dialog.appendChild(body);
    dialog.addEventListener("click", function (event) {
      if (event.target === dialog) {
        closeModal(dialog);
      }
    });
    dialog.addEventListener("close", function () { dialog.remove(); });
    document.body.appendChild(dialog);
    dialog.showModal();
    if (settings.closeOnEscape !== false) {
      dialog.addEventListener("cancel", function () { closeModal(dialog); });
    } else {
      dialog.addEventListener("cancel", function (event) { event.preventDefault(); });
    }
    return dialog;
  }

  function closeModal(dialog) {
    var target = dialog || document.querySelector("dialog[open]");
    if (target && target.open) {
      target.close();
    }
  }

  function initializeShell() {
    injectNavbar();
    injectFooter();
  }

  var api = {
    injectNavbar: injectNavbar,
    injectFooter: injectFooter,
    showToast: showToast,
    openModal: openModal,
    closeModal: closeModal,
    appUrl: appUrl,
    initializeShell: initializeShell
  };

  root.CineBookUI = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initializeShell, { once: true });
  } else {
    initializeShell();
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
