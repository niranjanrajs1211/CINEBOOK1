(function (root) {
  "use strict";

  var show;
  var movie;
  var theatre;
  var screen;
  var selectedSeats = [];

  function appUrl(path) {
    return root.CineBookUI.appUrl(path);
  }

  function element(tag, className, text) {
    var node = document.createElement(tag);
    if (className) {
      node.className = className;
    }
    if (text !== undefined) {
      node.textContent = text;
    }
    return node;
  }

  function formatMoney(amount) {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0
    }).format(amount);
  }

  function dateFromString(value) {
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
    return match
      ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12)
      : null;
  }

  function formatDate(value) {
    var date = dateFromString(value);
    return date
      ? new Intl.DateTimeFormat("en-IN", {
        weekday: "short",
        day: "2-digit",
        month: "short",
        year: "numeric"
      }).format(date)
      : "Date unavailable";
  }

  function formatTime(value) {
    var match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value || "");
    if (!match) {
      return "Time unavailable";
    }
    var hour = Number(match[1]);
    return (hour % 12 || 12) + ":" + match[2] + (hour < 12 ? " AM" : " PM");
  }

  function currentCity() {
    var city = root.CineBookData.cities.find(function (item) {
      return item.id === root.CineBookStorage.getPreference("city", "chennai");
    });
    return city ? city.name : "";
  }

  function theatreIsAvailable(record) {
    return Boolean(record && String(record.status || "").toLowerCase() === "approved" &&
      record.blocked !== true && record.isBlocked !== true && record.blockedByAdmin !== true);
  }

  function showHasPassed(record) {
    var date = dateFromString(record.date);
    var timeMatch = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(record.time || "");
    if (!date || !timeMatch) {
      return true;
    }
    var now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var showDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    if (showDay < today) {
      return true;
    }
    if (showDay.getTime() === today.getTime()) {
      date.setHours(Number(timeMatch[1]), Number(timeMatch[2]), 0, 0);
      return date.getTime() <= now.getTime();
    }
    return false;
  }

  function seatCount() {
    var capacity = Number(screen && screen.capacity || theatre.capacity);
    return Number.isFinite(capacity) && capacity > 0 ? Math.floor(capacity) : 120;
  }

  function showIsSoldOut(record) {
    var bookedCount = Array.isArray(record.bookedSeatIds) ? record.bookedSeatIds.length : 0;
    return record.soldOut === true || record.status === "Sold Out" ||
      Number(record.availableSeats) === 0 || bookedCount >= seatCount();
  }

  function seatTypeForRow(rowIndex, rowCount) {
    var position = (rowIndex + 0.5) / rowCount;
    return position < 0.6 ? "standard" : position < 0.9 ? "premium" : "recliner";
  }

  function priceForType(type) {
    var prices = show.pricesBySeatType || {};
    if (Number.isFinite(Number(prices[type]))) {
      return Number(prices[type]);
    }
    var available = Object.keys(prices).map(function (key) {
      return { type: key, price: Number(prices[key]) };
    }).filter(function (item) {
      return Number.isFinite(item.price) && item.price >= 0;
    }).sort(function (left, right) {
      return left.price - right.price;
    });
    if (!available.length) {
      return null;
    }
    var fallbackIndex = type === "standard" ? 0 : type === "premium" ? Math.floor((available.length - 1) / 2) : available.length - 1;
    return available[fallbackIndex].price;
  }

  function rowLabel(index) {
    var value = index + 1;
    var label = "";
    while (value > 0) {
      value -= 1;
      label = String.fromCharCode(65 + (value % 26)) + label;
      value = Math.floor(value / 26);
    }
    return label;
  }

  function setUnavailable(title, message, actionText, actionHref) {
    document.getElementById("seat-show-header").hidden = true;
    document.getElementById("seat-booking-grid").hidden = true;
    document.getElementById("seat-unavailable-title").textContent = title;
    document.getElementById("seat-unavailable-message").textContent = message;
    var action = document.getElementById("browse-showtimes");
    action.textContent = actionText || "Browse movies";
    action.href = actionHref || appUrl("pages/movies.html");
    document.getElementById("seat-unavailable").hidden = false;
  }

  function readSavedSelection(showId) {
    var raw = root.CineBookStorage.getPreference("booking.pending", "");
    if (!raw) {
      raw = root.CineBookStorage.getPreference("booking.pendingBooking", "");
    }
    if (!raw) {
      return [];
    }
    try {
      var pending = JSON.parse(raw);
      if (!pending || pending.showId !== showId || !Array.isArray(pending.seats)) {
        return [];
      }
      return pending.seats.filter(function (seat) {
        return seat && typeof seat.id === "string" && /^[A-Z]{1,2}\d{1,2}$/.test(seat.id);
      });
    } catch (error) {
      return [];
    }
  }

  function saveSelection() {
    var storage = root.CineBookStorage;
    var value = JSON.stringify({ showId: show.id, seats: selectedSeats });
    storage.setPreference("booking.pending", value);
    storage.setPreference("booking.pendingBooking", value);
    storage.setPreference("booking.pendingSeats", JSON.stringify(selectedSeats));
    storage.setPreference("booking.selectedSeats", JSON.stringify(selectedSeats));
    storage.setPreference("booking.pendingShow", show.id);
  }

  function updateSummary() {
    var label = document.getElementById("selected-seat-label");
    var seats = selectedSeats.map(function (seat) { return seat.id; });
    label.textContent = seats.length ? seats.join(", ") : "None selected";
    document.getElementById("selected-seat-total").textContent = formatMoney(
      selectedSeats.reduce(function (sum, seat) { return sum + seat.price; }, 0)
    );
    document.getElementById("continue-to-payment").disabled = seats.length === 0;
  }

  function showSeatMessage(message) {
    var target = document.getElementById("seat-map-message");
    target.textContent = message;
    target.hidden = !message;
  }

  function toggleSeat(seat) {
    var message = document.getElementById("seat-selection-error");
    message.textContent = "";
    message.hidden = true;
    showSeatMessage("");

    var existingIndex = selectedSeats.findIndex(function (item) { return item.id === seat.id; });
    if (existingIndex !== -1) {
      selectedSeats.splice(existingIndex, 1);
      seat.button.classList.remove("is-selected");
      seat.button.setAttribute("aria-pressed", "false");
    } else {
      if (selectedSeats.length >= 8) {
        message.textContent = "You can select up to 8 seats per booking.";
        message.hidden = false;
        return;
      }
      selectedSeats.push({ id: seat.id, type: seat.type, price: seat.price });
      selectedSeats.sort(function (left, right) {
        return left.id.localeCompare(right.id, undefined, { numeric: true });
      });
      seat.button.classList.add("is-selected");
      seat.button.setAttribute("aria-pressed", "true");
    }
    updateSummary();
    try {
      if (selectedSeats.length) {
        saveSelection();
      } else {
        root.CineBookStorage.setPreference("booking.pending", "");
        root.CineBookStorage.setPreference("booking.pendingBooking", "");
        root.CineBookStorage.setPreference("booking.pendingSeats", "");
        root.CineBookStorage.setPreference("booking.selectedSeats", "");
      }
    } catch (error) {
      root.CineBookUI.showToast("Your seat selection could not be saved: " + error.message, "error");
    }
  }

  function createSeatButton(id, type, price, unavailable, previouslySelected) {
    var button = element("button", "seat-button seat-" + type, String(id.match(/\d+$/)[0]));
    button.type = "button";
    button.dataset.seatId = id;
    button.setAttribute("aria-pressed", "false");
    button.setAttribute("aria-label", id + ", " + type + ", " +
      (unavailable ? "unavailable" : formatMoney(price)));
    if (unavailable) {
      button.disabled = true;
      button.classList.add("is-booked");
    } else {
      var seat = { id: id, type: type, price: price, button: button };
      button.addEventListener("click", function () { toggleSeat(seat); });
      if (previouslySelected) {
        selectedSeats.push({ id: id, type: type, price: price });
        button.classList.add("is-selected");
        button.setAttribute("aria-pressed", "true");
      }
    }
    return button;
  }

  function renderSeatMap() {
    var map = document.getElementById("seat-map");
    var capacity = seatCount();
    var seatsPerRow = 12;
    var rowCount = Math.ceil(capacity / seatsPerRow);
    var bookedSeatIds = Array.isArray(show.bookedSeatIds) ? show.bookedSeatIds : [];
    var saved = readSavedSelection(show.id);
    var savedIds = saved.map(function (seat) { return seat.id; });
    selectedSeats = [];
    map.replaceChildren();

    for (var rowIndex = 0; rowIndex < rowCount; rowIndex += 1) {
      var row = element("div", "seat-row");
      row.setAttribute("role", "group");
      row.setAttribute("aria-label", "Row " + rowLabel(rowIndex));
      row.appendChild(element("span", "seat-row-label", rowLabel(rowIndex)));
      var seatsInRow = Math.min(seatsPerRow, capacity - rowIndex * seatsPerRow);
      for (var seatIndex = 0; seatIndex < seatsInRow; seatIndex += 1) {
        if (seatIndex === 4 || seatIndex === 8) {
          var aisle = element("span", "seat-aisle");
          aisle.setAttribute("aria-hidden", "true");
          row.appendChild(aisle);
        }
        var id = rowLabel(rowIndex) + String(seatIndex + 1);
        var type = seatTypeForRow(rowIndex, rowCount);
        var price = priceForType(type);
        if (price === null) {
          setUnavailable("Seat prices unavailable", "The theatre has not configured ticket prices for this show.", "Back to showtimes",
            appUrl("pages/showtimes.html?movie=" + encodeURIComponent(movie.id)));
          return;
        }
        var unavailable = bookedSeatIds.indexOf(id) !== -1;
        row.appendChild(createSeatButton(id, type, price, unavailable,
          !unavailable && savedIds.indexOf(id) !== -1));
      }
      row.appendChild(element("span", "seat-row-label", rowLabel(rowIndex)));
      map.appendChild(row);
    }

    if (selectedSeats.length > 8) {
      selectedSeats = selectedSeats.slice(0, 8);
      map.querySelectorAll(".seat-button.is-selected").forEach(function (button, index) {
        if (index >= 8) {
          button.classList.remove("is-selected");
          button.setAttribute("aria-pressed", "false");
        }
      });
    }
    updateSummary();
    var availableCount = capacity - bookedSeatIds.filter(function (id) {
      return /^[A-Z]{1,2}\d{1,2}$/.test(id);
    }).length;
    if (availableCount <= 0 || showIsSoldOut(show)) {
      document.getElementById("continue-to-payment").disabled = true;
      showSeatMessage("This show has sold out.");
    }
  }

  function recheckSelection() {
    var latestShow = root.CineBookStorage.getById("shows", show.id);
    var latestTheatre = root.CineBookStorage.getById("theatres", theatre.id);
    if (!latestShow || !theatreIsAvailable(latestTheatre) || showHasPassed(latestShow) ||
        showIsSoldOut(latestShow)) {
      setUnavailable("Show unavailable", "This show is no longer available for booking.",
        "Browse showtimes", appUrl("pages/showtimes.html?movie=" + encodeURIComponent(movie.id)));
      return false;
    }
    var latestBooked = Array.isArray(latestShow.bookedSeatIds) ? latestShow.bookedSeatIds : [];
    var unavailable = selectedSeats.filter(function (seat) {
      return latestBooked.indexOf(seat.id) !== -1;
    });
    if (unavailable.length) {
      show.bookedSeatIds = latestBooked;
      renderSeatMap();
      showSeatMessage("Seat" + (unavailable.length === 1 ? " " : "s ") +
        unavailable.map(function (seat) { return seat.id; }).join(", ") +
        " just became unavailable. Please choose again.");
      return false;
    }
    show = latestShow;
    theatre = latestTheatre;
    return true;
  }

  function continueToPayment() {
    var error = document.getElementById("seat-selection-error");
    if (!selectedSeats.length) {
      error.textContent = "Select at least one seat to continue.";
      error.hidden = false;
      return;
    }
    if (!recheckSelection()) {
      return;
    }
    try {
      saveSelection();
      root.location.assign(appUrl("pages/payment.html"));
    } catch (saveError) {
      root.CineBookUI.showToast("Your booking details could not be saved: " + saveError.message, "error");
    }
  }

  function initialize() {
    if (!root.CineBookData || !root.CineBookStorage || !root.CineBookAuth || !root.CineBookUI) {
      throw new Error("Load CineBook data, storage, auth, and UI before seat-selection.js.");
    }
    var params = new URLSearchParams(root.location.search);
    var showId = params.get("show");
    show = showId ? root.CineBookStorage.getById("shows", showId) : null;
    if (!show) {
      setUnavailable("Show not found", "Choose a valid showtime before selecting seats.");
      return;
    }
    movie = root.CineBookStorage.getById("movies", show.movieId);
    theatre = root.CineBookStorage.getById("theatres", show.theatreId);
    screen = theatre && Array.isArray(theatre.screens)
      ? theatre.screens.find(function (item) { return item.id === show.screenId; }) || null
      : null;
    if (!movie || !theatre || !screen) {
      setUnavailable("Show details unavailable", "The movie, theatre, or screen for this show could not be found.");
      return;
    }
    if (String(movie.status || "").toLowerCase() !== "now showing") {
      setUnavailable("Tickets are not available", "Tickets for this movie are not on sale yet.",
        "View movie", appUrl("pages/movie-details.html?id=" + encodeURIComponent(movie.id)));
      return;
    }
    if (!theatreIsAvailable(theatre)) {
      setUnavailable("Theatre unavailable", "This theatre is not currently approved to accept bookings.",
        "Browse showtimes", appUrl("pages/showtimes.html?movie=" + encodeURIComponent(movie.id)));
      return;
    }
    if (showHasPassed(show)) {
      setUnavailable("Showtime has passed", "Choose another date or showtime to book tickets.",
        "Browse showtimes", appUrl("pages/showtimes.html?movie=" + encodeURIComponent(movie.id)));
      return;
    }
    if (showIsSoldOut(show)) {
      setUnavailable("Show sold out", "All seats for this show have already been booked.",
        "Browse showtimes", appUrl("pages/showtimes.html?movie=" + encodeURIComponent(movie.id)));
      return;
    }

    var user = root.CineBookAuth.getCurrentUser();
    if (!user) {
      root.CineBookStorage.setPreference("booking.pendingShow", show.id);
      if (!root.CineBookAuth.requireRole("customer",
        "pages/login.html?show=" + encodeURIComponent(show.id))) {
        return;
      }
    } else if (user.role !== "customer") {
      root.location.replace(appUrl("index.html"));
      return;
    }

    document.title = "Select Seats — " + movie.title + " | CineBook";
    document.getElementById("back-to-showtimes").href =
      appUrl("pages/showtimes.html?movie=" + encodeURIComponent(movie.id));
    document.getElementById("seat-movie-poster").src = movie.poster || "";
    document.getElementById("seat-movie-poster").alt = "Poster for " + movie.title;
    document.getElementById("seat-movie-title").textContent = movie.title;
    document.getElementById("seat-show-details").textContent =
      [theatre.name, screen.name, formatDate(show.date) + " · " + formatTime(show.time), show.format]
        .filter(Boolean).join(" · ");
    document.getElementById("screen-label").textContent = screen.name;
    document.getElementById("summary-movie-title").textContent = movie.title + " (" + show.format + ")";
    document.getElementById("summary-theatre").textContent = theatre.name + (currentCity() ? " · " + currentCity() : "");
    document.getElementById("summary-date-time").textContent = formatDate(show.date) + " · " + formatTime(show.time);
    document.getElementById("seat-show-header").hidden = false;
    document.getElementById("seat-booking-grid").hidden = false;
    document.getElementById("continue-to-payment").addEventListener("click", continueToPayment);
    renderSeatMap();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize, { once: true });
  } else {
    initialize();
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
