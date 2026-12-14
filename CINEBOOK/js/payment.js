(function (root) {
  "use strict";

  var pendingBooking;
  var show;
  var movie;
  var theatre;
  var paymentVerificationInProgress = false;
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

  function persistBooking(payment) {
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
      paymentMethod: "Razorpay",
      razorpayPaymentId: payment.razorpay_payment_id,
      razorpayOrderId: payment.razorpay_order_id,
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

  function requestJson(url, options) {
    return root.fetch(url, options).then(function (response) {
      return response.text().then(function (text) {
        var setupMessage = "The payment API is unavailable. Run npm install, start the app with npm start, and open http://localhost:3000 (not Live Server).";
        if (!text) {
          throw new Error(setupMessage);
        }
        var body;
        try {
          body = JSON.parse(text);
        } catch (error) {
          throw new Error(setupMessage);
        }
        if (!response.ok) {
          throw new Error(body.error || "The payment request failed.");
        }
        if (!body || typeof body !== "object" || Array.isArray(body)) {
          throw new Error("The payment API returned an invalid response.");
        }
        return body;
      });
    }).catch(function (error) {
      if (error instanceof TypeError) {
        throw new Error("Cannot reach the payment API. Run npm start and open http://localhost:3000.");
      }
      throw error;
    });
  }

  function showPaymentError(message) {
    document.getElementById("payment-error-message").textContent = message;
    document.getElementById("payment-failure").hidden = false;
  }

  function setPaymentBusy(busy) {
    var button = document.getElementById("pay-now");
    var status = document.getElementById("processing-status");
    var label = document.getElementById("pay-label");
    button.disabled = busy;
    if (busy) {
      button.setAttribute("aria-busy", "true");
      label.textContent = "Processing payment…";
      status.textContent = "Connecting to Razorpay…";
      status.hidden = false;
      return;
    }
    button.removeAttribute("aria-busy");
    label.textContent = "Pay " + formatMoney(total);
    status.hidden = true;
  }

  function verifyPayment(payment) {
    paymentVerificationInProgress = true;
    document.getElementById("processing-status").textContent = "Verifying your payment…";
    return requestJson("/api/verify-payment", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payment)
    }).then(function (result) {
      if (result.verified !== true) {
        paymentVerificationInProgress = false;
        setPaymentBusy(false);
        showPaymentError("Payment verification failed. Your booking was not confirmed.");
        return;
      }
      paymentVerificationInProgress = false;
      try {
        if (!persistBooking(payment)) {
          setPaymentBusy(false);
          showPaymentError("Payment was verified, but the seats could not be reserved. Contact CineBook support before retrying.");
          document.getElementById("pay-now").disabled = true;
        }
      } catch (error) {
        setPaymentBusy(false);
        showPaymentError("Payment was verified, but we couldn't save your booking. Contact CineBook support before retrying.");
        root.CineBookUI.showToast("We couldn't save your booking: " + error.message, "error");
      }
    }, function (error) {
      paymentVerificationInProgress = false;
      setPaymentBusy(false);
      showPaymentError(error.message || "Payment verification failed. Your booking was not confirmed.");
    });
  }

  function processPayment() {
    var availability = latestShowAndConflict();
    if (availability.conflict) {
      showSeatConflict(availability.reason);
      return;
    }
    var amount = Math.round(total * 100);
    if (!Number.isSafeInteger(amount) || amount < 100) {
      showPaymentError("The payment total must be at least ₹1.00.");
      return;
    }
    document.getElementById("payment-failure").hidden = true;
    document.getElementById("seat-conflict").hidden = true;
    setPaymentBusy(true);

    requestJson("/api/create-order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount: amount })
    }).then(function (order) {
      if (typeof root.Razorpay !== "function") {
        throw new Error("Razorpay Checkout did not load. Check your connection and try again.");
      }
      return requestJson("/api/config").then(function (config) {
        if (!config.key_id || !order.order_id) {
          throw new Error("Razorpay is not configured correctly.");
        }
        var checkout = new root.Razorpay({
          key: config.key_id,
          amount: order.amount,
          currency: order.currency,
          name: "CineBook",
          description: movie.title + " movie tickets",
          order_id: order.order_id,
          handler: function (payment) {
            verifyPayment(payment);
          },
          modal: {
            ondismiss: function () {
              if (paymentVerificationInProgress) {
                return;
              }
              setPaymentBusy(false);
              document.getElementById("processing-status").textContent =
                "Payment cancelled. You can try again when ready.";
              document.getElementById("processing-status").hidden = false;
            }
          }
        });
        checkout.on("payment.failed", function (event) {
          setPaymentBusy(false);
          var description = event && event.error && event.error.description;
          showPaymentError(description || "Payment failed. No booking was confirmed.");
        });
        checkout.open();
      });
    }).catch(function (error) {
      setPaymentBusy(false);
      showPaymentError(error.message || "Unable to start checkout. Please try again.");
    });
  }

  function initializeInteractions() {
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
