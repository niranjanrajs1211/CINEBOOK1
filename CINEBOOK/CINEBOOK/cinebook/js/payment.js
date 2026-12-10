(function (root) {
  "use strict";

  var pendingBooking;
  var show;
  var movie;
  var theatre;
  var activeMethod = "upi";
  var selectedBank = "";
  var coupon = null;
  var ticketPrice = 0;
  var convenienceFee = 0;
  var discount = 0;
  var total = 0;

  function appUrl(path) {
    return root.CineBookUI.appUrl(path);
  }

  function formatMoney(amount) {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0
    }).format(amount);
  }

  function parsePendingValue(value) {
    if (!value) {
      return null;
    }
    if (typeof value === "string") {
      try {
        return JSON.parse(value);
      } catch (error) {
        return null;
      }
    }
    return value;
  }

  function readPendingBooking() {
    var storage = root.CineBookStorage;
    var candidates = [
      storage.getPreference("booking.pending", ""),
      storage.getPreference("booking.pendingBooking", ""),
      root.localStorage.getItem("cinebook.pendingBooking"),
      root.localStorage.getItem("cinebook.booking.pending")
    ];
    var value = null;
    for (var index = 0; index < candidates.length; index += 1) {
      value = parsePendingValue(candidates[index]);
      if (value && typeof value === "object" && !Array.isArray(value)) {
        break;
      }
      value = null;
    }
    if (!value) {
      var showId = storage.getPreference("booking.pendingShow", "");
      var seats = parsePendingValue(storage.getPreference("booking.pendingSeats", "")) ||
        parsePendingValue(storage.getPreference("booking.selectedSeats", ""));
      if (showId && Array.isArray(seats)) {
        value = { showId: showId, seats: seats };
      }
    }
    if (!value) {
      return null;
    }
    var showIdValue = typeof value.showId === "string"
      ? value.showId
      : value.show && typeof value.show.id === "string"
        ? value.show.id
        : "";
    var rawSeats = Array.isArray(value.seats)
      ? value.seats
      : Array.isArray(value.selectedSeats)
        ? value.selectedSeats
        : typeof value.seats === "string"
          ? value.seats.split(",")
          : [];
    var seats = rawSeats.map(function (seat) {
      if (typeof seat === "string") {
        return { id: seat.trim().toUpperCase() };
      }
      if (!seat || typeof seat !== "object") {
        return null;
      }
      var id = seat.id || seat.seatId || seat.label;
      if (typeof id !== "string") {
        return null;
      }
      return {
        id: id.trim().toUpperCase(),
        type: seat.type || seat.seatType || seat.category || "",
        price: seat.price !== undefined && seat.price !== null && seat.price !== "" &&
          Number.isFinite(Number(seat.price)) ? Number(seat.price) : null
      };
    }).filter(function (seat) {
      return seat && /^[A-Z]\d{1,2}$/.test(seat.id);
    });
    if (seats.length !== rawSeats.length) {
      return null;
    }
    var uniqueSeats = [];
    seats.forEach(function (seat) {
      if (!uniqueSeats.some(function (item) { return item.id === seat.id; })) {
        uniqueSeats.push(seat);
      }
    });
    if (!showIdValue || uniqueSeats.length === 0 || uniqueSeats.length > 8) {
      return null;
    }
    return { showId: showIdValue, seats: uniqueSeats };
  }

  function clearPendingBooking() {
    root.CineBookStorage.setPreference("booking.pending", "");
    root.CineBookStorage.setPreference("booking.pendingBooking", "");
    root.CineBookStorage.setPreference("booking.pendingSeats", "");
    root.CineBookStorage.setPreference("booking.selectedSeats", "");
    root.localStorage.removeItem("cinebook.pendingBooking");
    root.localStorage.removeItem("cinebook.booking.pending");
    root.CineBookStorage.setPreference("booking.pendingShow", "");
  }

  function redirectForMissingBooking() {
    var requestedShow = new URLSearchParams(root.location.search).get("show") ||
      root.CineBookStorage.getPreference("booking.pendingShow", "");
    var destination = requestedShow
      ? "pages/seat-selection.html?show=" + encodeURIComponent(requestedShow)
      : "pages/movies.html";
    root.location.replace(appUrl(destination));
  }

  function displayDate(value) {
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
    if (!match) {
      return value || "Date unavailable";
    }
    return new Intl.DateTimeFormat("en-IN", {
      weekday: "short",
      day: "2-digit",
      month: "short",
      year: "numeric"
    }).format(new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12));
  }

  function displayTime(value) {
    var match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value || "");
    if (!match) {
      return value || "Time unavailable";
    }
    var hour = Number(match[1]);
    return (hour % 12 || 12) + ":" + match[2] + (hour < 12 ? " AM" : " PM");
  }

  function sortedPriceTypes() {
    var prices = show.pricesBySeatType || {};
    return Object.keys(prices).map(function (type) {
      return { type: type, price: Number(prices[type]) };
    }).filter(function (item) {
      return Number.isFinite(item.price) && item.price >= 0;
    }).sort(function (left, right) {
      return left.price - right.price;
    });
  }

  function inferredSeatType(seatId) {
    var types = sortedPriceTypes();
    if (!types.length) {
      return null;
    }
    var row = seatId.charCodeAt(0) - 65;
    var index = row <= 2 ? 0 : row <= 6 ? 1 : 2;
    return types[Math.min(index, types.length - 1)];
  }

  function seatPrice(seat) {
    if (Number.isFinite(seat.price) && seat.price >= 0) {
      return seat.price;
    }
    var prices = show.pricesBySeatType || {};
    var requestedType = String(seat.type || "").toLowerCase();
    var aliases = {
      silver: "standard",
      gold: "premium",
      premium: "premium",
      recliner: "recliner",
      standard: "standard"
    };
    var typeKey = aliases[requestedType] || requestedType;
    if (typeKey && Number.isFinite(Number(prices[typeKey]))) {
      return Number(prices[typeKey]);
    }
    var inferred = inferredSeatType(seat.id);
    return inferred ? inferred.price : null;
  }

  function theatreIsAvailable(record) {
    return Boolean(record && String(record.status || "").toLowerCase() === "approved" &&
      record.blocked !== true && record.isBlocked !== true && record.blockedByAdmin !== true);
  }

  function showHasPassed(record) {
    var dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(record.date || "");
    var timeMatch = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(record.time || "");
    if (!dateMatch || !timeMatch) {
      return true;
    }
    var showDate = new Date(Number(dateMatch[1]), Number(dateMatch[2]) - 1, Number(dateMatch[3]),
      Number(timeMatch[1]), Number(timeMatch[2]), 0, 0);
    return showDate.getTime() <= Date.now();
  }

  function showIsSoldOut(record, venue) {
    var screenRecord = Array.isArray(venue.screens)
      ? venue.screens.find(function (item) { return item.id === record.screenId; })
      : null;
    var capacity = Number(screenRecord && screenRecord.capacity || venue.capacity);
    var bookedCount = Array.isArray(record.bookedSeatIds) ? record.bookedSeatIds.length : 0;
    return record.soldOut === true || record.status === "Sold Out" ||
      Number(record.availableSeats) === 0 ||
      (Number.isFinite(capacity) && capacity > 0 && bookedCount >= capacity);
  }

  function renderSummary() {
    document.title = "Payment — " + movie.title + " | CineBook";
    var poster = document.getElementById("order-poster");
    poster.src = movie.poster || "";
    poster.alt = "Poster for " + movie.title;
    document.getElementById("order-movie-title").textContent = movie.title + (show.format ? " (" + show.format + ")" : "");
    document.getElementById("order-theatre").textContent = theatre.name + (theatre.address ? " · " + theatre.address : "");
    document.getElementById("order-date-time").textContent = displayDate(show.date) + " · " + displayTime(show.time);
    document.getElementById("order-seats").textContent = "Seats: " +
      pendingBooking.seats.map(function (seat) { return seat.id; }).join(", ");
    document.getElementById("order-format").textContent = show.format || "Show";
    document.getElementById("ticket-price-label").textContent = "Ticket Price (" + pendingBooking.seats.length +
      (pendingBooking.seats.length === 1 ? " seat)" : " seats)");
    ticketPrice = pendingBooking.seats.reduce(function (sum, seat) {
      return sum + (seatPrice(seat) || 0);
    }, 0);
    convenienceFee = pendingBooking.seats.length * 18;
    updateTotals();
  }

  function updateTotals() {
    var appliedDiscount = coupon
      ? coupon.type === "flat"
        ? Math.min(coupon.value, ticketPrice + convenienceFee)
        : Math.min(Math.round(ticketPrice * coupon.value / 100), ticketPrice + convenienceFee)
      : 0;
    discount = appliedDiscount;
    total = Math.max(0, ticketPrice + convenienceFee - discount);
    document.getElementById("ticket-price").textContent = formatMoney(ticketPrice);
    document.getElementById("convenience-fee").textContent = formatMoney(convenienceFee);
    var discountRow = document.getElementById("discount-row");
    discountRow.hidden = !coupon;
    if (coupon) {
      document.getElementById("discount-label").textContent = "Coupon Discount (" + coupon.code + ")";
      document.getElementById("discount-amount").textContent = "-" + formatMoney(discount);
    }
    document.getElementById("total-payable").textContent = formatMoney(total);
    document.getElementById("pay-label").textContent = "Pay " + formatMoney(total);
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

  function clearPaymentErrors() {
    ["upi-id", "card-number", "card-name", "card-expiry", "card-cvv"].forEach(function (id) {
      setFieldError(id, "");
    });
    var bankError = document.getElementById("bank-error");
    bankError.textContent = "";
    bankError.hidden = true;
  }

  function validUpi(value) {
    return /^[A-Z0-9][A-Z0-9._-]{0,254}@[A-Z][A-Z0-9.-]{1,63}$/i.test(value);
  }

  function validateActiveMethod() {
    clearPaymentErrors();
    if (activeMethod === "upi") {
      var upi = document.getElementById("upi-id").value.trim();
      if (!validUpi(upi)) {
        setFieldError("upi-id", "Enter a valid UPI ID (for example, name@bank).");
        document.getElementById("upi-id").focus();
        return false;
      }
      return true;
    }
    if (activeMethod === "card") {
      var numberInput = document.getElementById("card-number");
      var digits = numberInput.value.replace(/\s|-/g, "");
      var name = document.getElementById("card-name").value.trim();
      var expiry = document.getElementById("card-expiry").value.trim();
      var cvv = document.getElementById("card-cvv").value.trim();
      var firstInvalid = null;
      if (!/^\d{16}$/.test(digits)) {
        setFieldError("card-number", "Enter a 16-digit card number.");
        firstInvalid = firstInvalid || "card-number";
      }
      if (!name) {
        setFieldError("card-name", "Enter the name shown on your card.");
        firstInvalid = firstInvalid || "card-name";
      }
      var expiryMatch = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(expiry);
      if (!expiryMatch) {
        setFieldError("card-expiry", "Enter expiry as MM/YY.");
        firstInvalid = firstInvalid || "card-expiry";
      } else {
        var current = new Date();
        var expiryYear = 2000 + Number(expiryMatch[2]);
        if (expiryYear < current.getFullYear() ||
          (expiryYear === current.getFullYear() && Number(expiryMatch[1]) < current.getMonth() + 1)) {
          setFieldError("card-expiry", "This card has expired.");
          firstInvalid = firstInvalid || "card-expiry";
        }
      }
      if (!/^\d{3,4}$/.test(cvv)) {
        setFieldError("card-cvv", "Enter a 3 or 4 digit CVV.");
        firstInvalid = firstInvalid || "card-cvv";
      }
      if (firstInvalid) {
        document.getElementById(firstInvalid).focus();
        return false;
      }
      return true;
    }
    if (!selectedBank) {
      var bankError = document.getElementById("bank-error");
      bankError.textContent = "Select a bank to continue.";
      bankError.hidden = false;
      return false;
    }
    return true;
  }

  function applyCoupon() {
    var input = document.getElementById("coupon-code");
    var feedback = document.getElementById("coupon-feedback");
    var code = input.value.trim().toUpperCase();
    input.removeAttribute("aria-invalid");
    feedback.classList.remove("is-error");
    if (code === "CINE50") {
      coupon = { code: code, type: "flat", value: 50 };
      feedback.textContent = "Coupon applied: ₹50 off.";
      feedback.hidden = false;
    } else if (code === "FIRST10") {
      coupon = { code: code, type: "percent", value: 10 };
      feedback.textContent = "Coupon applied: 10% off ticket price.";
      feedback.hidden = false;
    } else {
      coupon = null;
      input.setAttribute("aria-invalid", "true");
      feedback.textContent = code ? "That coupon code isn't valid. Try CINE50 or FIRST10." : "Enter a coupon code first.";
      feedback.classList.add("is-error");
      feedback.hidden = false;
    }
    updateTotals();
  }

  function latestShowAndConflict() {
    var latest = root.CineBookStorage.getById("shows", pendingBooking.showId);
    if (!latest) {
      return { conflict: true, reason: "This show is no longer available." };
    }
    var latestTheatre = root.CineBookStorage.getById("theatres", latest.theatreId);
    var latestMovie = root.CineBookStorage.getById("movies", latest.movieId);
    if (!theatreIsAvailable(latestTheatre)) {
      return { conflict: true, reason: "This theatre is no longer approved to accept bookings." };
    }
    if (!latestMovie || String(latestMovie.status || "").toLowerCase() !== "now showing") {
      return { conflict: true, reason: "Tickets for this movie are no longer available." };
    }
    if (showHasPassed(latest)) {
      return { conflict: true, reason: "This showtime has passed. Choose another show to continue." };
    }
    if (showIsSoldOut(latest, latestTheatre)) {
      return { conflict: true, reason: "This show has sold out. Choose another show to continue." };
    }
    var bookedSeats = Array.isArray(latest.bookedSeatIds) ? latest.bookedSeatIds : [];
    var unavailable = pendingBooking.seats.filter(function (seat) {
      return bookedSeats.indexOf(seat.id) !== -1;
    });
    return unavailable.length
      ? { conflict: true, show: latest, seats: unavailable }
      : { conflict: false, show: latest };
  }

  function showSeatConflict(reason) {
    var alert = document.getElementById("seat-conflict");
    var paragraph = alert.querySelector("p");
    paragraph.textContent = reason || "One or more selected seats have just been booked. Choose different seats to continue.";
    var chooseSeats = document.getElementById("choose-seats");
    chooseSeats.href = appUrl("pages/seat-selection.html?show=" + encodeURIComponent(pendingBooking.showId));
    alert.hidden = false;
    document.getElementById("payment-failure").hidden = true;
    document.getElementById("pay-now").disabled = true;
  }

  function createUniqueIds(bookings) {
    var id;
    var reference;
    do {
      var stamp = Date.now().toString(36).toUpperCase();
      var suffix = Math.random().toString(36).slice(2, 8).toUpperCase();
      id = "booking-" + stamp.toLowerCase() + "-" + suffix.toLowerCase();
      reference = "CB-" + stamp.slice(-6) + suffix.slice(0, 4);
    } while (bookings.some(function (booking) {
      return booking.id === id || booking.reference === reference;
    }));
    return { id: id, reference: reference };
  }

  function persistBooking() {
    var latest = latestShowAndConflict();
    if (latest.conflict) {
      showSeatConflict(latest.reason);
      return false;
    }
    var storage = root.CineBookStorage;
    var oldShows = storage.getCollection("shows");
    var bookings = storage.getCollection("bookings");
    var latestIndex = oldShows.findIndex(function (item) { return item.id === pendingBooking.showId; });
    if (latestIndex === -1) {
      showSeatConflict("This show is no longer available.");
      return false;
    }
    var bookedSeatIds = Array.isArray(oldShows[latestIndex].bookedSeatIds)
      ? oldShows[latestIndex].bookedSeatIds
      : [];
    if (pendingBooking.seats.some(function (seat) { return bookedSeatIds.indexOf(seat.id) !== -1; })) {
      showSeatConflict();
      return false;
    }
    var uniqueIds = createUniqueIds(bookings);
    var bookedAt = new Date().toISOString();
    var booking = {
      id: uniqueIds.id,
      reference: uniqueIds.reference,
      userId: root.CineBookAuth.getCurrentUser().id,
      showId: show.id,
      movieId: movie.id,
      theatreId: theatre.id,
      date: show.date,
      time: show.time,
      seats: pendingBooking.seats.map(function (seat) { return seat.id; }),
      ticketPrice: ticketPrice,
      convenienceFee: convenienceFee,
      discount: discount,
      couponCode: coupon ? coupon.code : "",
      totalAmount: total,
      paymentMethod: activeMethod === "netbanking" ? "Net Banking" : activeMethod.toUpperCase(),
      bookedAt: bookedAt,
      paymentStatus: "Paid",
      status: "Confirmed"
    };
    var updatedShow = Object.assign({}, oldShows[latestIndex], {
      bookedSeatIds: (Array.isArray(oldShows[latestIndex].bookedSeatIds)
        ? oldShows[latestIndex].bookedSeatIds
        : []).concat(booking.seats)
    });
    var updatedShows = oldShows.slice();
    updatedShows[latestIndex] = updatedShow;
    storage.saveCollection("shows", updatedShows);
    try {
      storage.saveCollection("bookings", bookings.concat([booking]));
    } catch (error) {
      try {
        storage.saveCollection("shows", oldShows);
      } catch (rollbackError) {
        throw new Error("Booking save failed and seat rollback also failed: " +
          error.message + " " + rollbackError.message);
      }
      throw error;
    }
    try {
      clearPendingBooking();
    } catch (error) {
      root.CineBookUI.showToast("Booking confirmed, but the saved seat selection could not be cleared: " +
        error.message, "error");
    }
    root.location.assign(appUrl("pages/confirmation.html?booking=" + encodeURIComponent(booking.id)));
    return true;
  }

  function paymentWillSucceed() {
    var forcedResult = new URLSearchParams(root.location.search).get("demoResult");
    if (forcedResult === "success") {
      return true;
    }
    if (forcedResult === "failure") {
      return false;
    }
    return Math.random() >= 0.2;
  }

  function processPayment() {
    if (!validateActiveMethod()) {
      return;
    }
    var availability = latestShowAndConflict();
    if (availability.conflict) {
      showSeatConflict(availability.reason);
      return;
    }
    var button = document.getElementById("pay-now");
    var status = document.getElementById("processing-status");
    var label = document.getElementById("pay-label");
    document.getElementById("payment-failure").hidden = true;
    document.getElementById("seat-conflict").hidden = true;
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    label.textContent = "Processing payment…";
    status.textContent = "Please wait while we process your demo payment.";
    status.hidden = false;
    root.setTimeout(function () {
      status.hidden = true;
      button.disabled = false;
      button.removeAttribute("aria-busy");
      label.textContent = "Pay " + formatMoney(total);
      if (!paymentWillSucceed()) {
        document.getElementById("payment-failure").hidden = false;
        return;
      }
      try {
        persistBooking();
      } catch (error) {
        root.CineBookUI.showToast("We couldn't save your booking: " + error.message, "error");
      }
    }, 900);
  }

  function setMethod(method) {
    activeMethod = method;
    document.querySelectorAll(".payment-tab").forEach(function (tab) {
      var selected = tab.dataset.method === method;
      tab.classList.toggle("is-active", selected);
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
    });
    ["upi", "card", "netbanking"].forEach(function (name) {
      document.getElementById("panel-" + name).hidden = name !== method;
    });
    clearPaymentErrors();
  }

  function initializeInteractions() {
    document.querySelectorAll(".payment-tab").forEach(function (tab) {
      tab.addEventListener("click", function () { setMethod(tab.dataset.method); });
    });
    document.querySelectorAll(".bank-option").forEach(function (button) {
      button.addEventListener("click", function () {
        selectedBank = button.dataset.bank;
        document.querySelectorAll(".bank-option").forEach(function (option) {
          option.setAttribute("aria-checked", String(option === button));
        });
        var error = document.getElementById("bank-error");
        error.textContent = "";
        error.hidden = true;
      });
    });
    document.getElementById("verify-upi").addEventListener("click", function () {
      var value = document.getElementById("upi-id").value.trim();
      var status = document.getElementById("upi-status");
      if (!validUpi(value)) {
        status.textContent = "Enter a valid UPI ID (for example, name@bank).";
        status.classList.add("is-error");
        setFieldError("upi-id", "Enter a valid UPI ID.");
      } else {
        setFieldError("upi-id", "");
        status.textContent = "UPI ID format verified for this demo.";
        status.classList.remove("is-error");
      }
    });
    document.getElementById("upi-id").addEventListener("input", function () {
      setFieldError("upi-id", "");
      var status = document.getElementById("upi-status");
      status.textContent = "";
      status.classList.remove("is-error");
    });
    document.getElementById("apply-coupon").addEventListener("click", applyCoupon);
    document.getElementById("coupon-code").addEventListener("keydown", function (event) {
      if (event.key === "Enter") {
        event.preventDefault();
        applyCoupon();
      }
    });
    document.getElementById("pay-now").addEventListener("click", processPayment);
    document.getElementById("try-again").addEventListener("click", function () {
      document.getElementById("payment-failure").hidden = true;
      document.getElementById("pay-now").focus();
    });
    document.getElementById("card-number").addEventListener("input", function (event) {
      var digits = event.target.value.replace(/\D/g, "").slice(0, 16);
      event.target.value = digits.replace(/(\d{4})(?=\d)/g, "$1 ");
    });
    document.getElementById("card-expiry").addEventListener("input", function (event) {
      var digits = event.target.value.replace(/\D/g, "").slice(0, 4);
      event.target.value = digits.length > 2 ? digits.slice(0, 2) + "/" + digits.slice(2) : digits;
    });
    document.getElementById("card-cvv").addEventListener("input", function (event) {
      event.target.value = event.target.value.replace(/\D/g, "").slice(0, 4);
    });
  }

  function initialize() {
    if (!root.CineBookData || !root.CineBookStorage || !root.CineBookAuth || !root.CineBookUI) {
      throw new Error("Load CineBook data, storage, auth, and UI before payment.js.");
    }
    pendingBooking = readPendingBooking();
    if (!pendingBooking) {
      redirectForMissingBooking();
      return;
    }
    var user = root.CineBookAuth.requireRole("customer", "pages/login.html?return=payment");
    if (!user) {
      return;
    }
    show = root.CineBookStorage.getById("shows", pendingBooking.showId);
    movie = show ? root.CineBookStorage.getById("movies", show.movieId) : null;
    theatre = show ? root.CineBookStorage.getById("theatres", show.theatreId) : null;
    if (!show || !movie || !theatre) {
      redirectForMissingBooking();
      return;
    }
    var missingPrice = pendingBooking.seats.some(function (seat) {
      return seatPrice(seat) === null;
    });
    if (missingPrice) {
      redirectForMissingBooking();
      return;
    }
    var seatLink = document.getElementById("back-to-seats");
    seatLink.href = appUrl("pages/seat-selection.html?show=" + encodeURIComponent(show.id));
    document.getElementById("choose-seats").href = seatLink.href;
    renderSummary();
    initializeInteractions();
    var availability = latestShowAndConflict();
    if (availability.conflict) {
      showSeatConflict(availability.reason);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize, { once: true });
  } else {
    initialize();
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
