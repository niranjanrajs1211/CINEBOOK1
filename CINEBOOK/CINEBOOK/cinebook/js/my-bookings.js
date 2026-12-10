(function (root) {
  "use strict";

  var activeTab = "upcoming";
  var currentUser;
  var pendingBookingId = null;
  var dialog;

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (character) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character];
    });
  }

  function bookingStart(booking) {
    var show = booking.showId ? root.CineBookStorage.getById("shows", booking.showId) : null;
    var date = (show && show.date) || booking.date || "";
    var time = (show && show.time) || booking.time || "";
    var dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    var timeMatch = /^(\d{2}):(\d{2})$/.exec(time);
    if (!dateMatch || !timeMatch) {
      return null;
    }
    var start = new Date(
      Number(dateMatch[1]),
      Number(dateMatch[2]) - 1,
      Number(dateMatch[3]),
      Number(timeMatch[1]),
      Number(timeMatch[2])
    );
    if (start.getFullYear() !== Number(dateMatch[1]) ||
        start.getMonth() !== Number(dateMatch[2]) - 1 ||
        start.getDate() !== Number(dateMatch[3]) ||
        start.getHours() !== Number(timeMatch[1]) ||
        start.getMinutes() !== Number(timeMatch[2])) {
      return null;
    }
    return start;
  }

  function isUpcoming(booking, now) {
    var start = bookingStart(booking);
    return Boolean(start && start.getTime() > now);
  }

  function formatDateTime(booking) {
    var start = bookingStart(booking);
    if (!start) {
      return "Date and time unavailable";
    }
    var date = new Intl.DateTimeFormat(undefined, {
      weekday: "short",
      day: "2-digit",
      month: "short",
      year: "numeric"
    }).format(start);
    var time = new Intl.DateTimeFormat(undefined, {
      hour: "numeric",
      minute: "2-digit"
    }).format(start);
    return date + " · " + time;
  }

  function getRecords() {
    var allBookings = root.CineBookStorage.getCollection("bookings")
      .filter(function (booking) { return booking.userId === currentUser.id; });
    var now = Date.now();
    return {
      upcoming: allBookings.filter(function (booking) { return isUpcoming(booking, now); })
        .sort(function (a, b) { return bookingStart(a) - bookingStart(b); }),
      past: allBookings.filter(function (booking) { return !isUpcoming(booking, now); })
        .sort(function (a, b) { return (bookingStart(b) || 0) - (bookingStart(a) || 0); })
    };
  }

  function statusClass(status) {
    var value = String(status || "").toLowerCase();
    if (value.indexOf("cancel") !== -1) {
      return " is-cancelled";
    }
    if (value.indexOf("complete") !== -1 || value.indexOf("past") !== -1) {
      return " is-completed";
    }
    return "";
  }

  function cardMarkup(booking, upcoming) {
    var show = booking.showId ? root.CineBookStorage.getById("shows", booking.showId) : null;
    var movie = root.CineBookStorage.getById("movies", booking.movieId || (show && show.movieId));
    var theatre = root.CineBookStorage.getById("theatres", booking.theatreId || (show && show.theatreId));
    var screen = theatre && Array.isArray(theatre.screens) && show
      ? theatre.screens.find(function (item) { return item.id === show.screenId; })
      : null;
    var movieTitle = movie ? movie.title : "Movie details unavailable";
    var format = (show && show.format) || booking.format || "";
    var theatreName = theatre ? theatre.name : "Theatre details unavailable";
    var location = theatre && theatre.address
      ? theatre.address.split(",").slice(-2).join(",").trim()
      : "";
    var screenLabel = screen ? screen.name : "";
    var theatreLine = [theatreName, location].filter(Boolean).join(", ") +
      (screenLabel ? " · " + screenLabel : "");
    var seats = Array.isArray(booking.seats) && booking.seats.length
      ? booking.seats.join(", ")
      : "Not listed";
    var bookingReference = booking.reference || booking.id;
    var status = booking.status || booking.paymentStatus || "Confirmed";
    var canCancel = upcoming && !/cancel|complete|refund/i.test(String(status));
    var poster = movie && movie.poster ? movie.poster : "";
    var ticketUrl = root.CineBookUI.appUrl("pages/confirmation.html?booking=" +
      encodeURIComponent(booking.id));

    return '<article class="booking-card" data-booking-id="' + escapeHtml(booking.id) + '">' +
      '<div class="booking-card-main">' +
      (poster
        ? '<img class="booking-poster" src="' + escapeHtml(poster) + '" alt="' + escapeHtml(movieTitle) + ' poster">'
        : '<div class="booking-poster" role="img" aria-label="Poster unavailable"></div>') +
      '<div class="booking-copy"><div class="booking-title-line">' +
      '<h2 class="booking-title">' + escapeHtml(movieTitle) +
      (format ? " (" + escapeHtml(format) + ")" : "") + '</h2>' +
      '<span class="booking-status' + statusClass(status) + '">' + escapeHtml(status) + '</span>' +
      '</div><p class="booking-theatre">' + escapeHtml(theatreLine) + '</p>' +
      '<div class="booking-facts"><span>' + escapeHtml(formatDateTime(booking)) + '</span>' +
      '<span>Seats: <strong>' + escapeHtml(seats) + '</strong></span>' +
      '<span class="booking-id">ID: <strong>' + escapeHtml(bookingReference) + '</strong></span>' +
      '</div></div></div><div class="booking-actions">' +
      '<a class="button button-secondary" href="' + escapeHtml(ticketUrl) + '">View Ticket</a>' +
      (canCancel
        ? '<button class="button cancel-button" type="button" data-cancel-booking="' +
          escapeHtml(booking.id) + '">Cancel Booking</button>'
        : "") +
      '</div></article>';
  }

  function setEmptyState(visible, records) {
    var empty = document.getElementById("bookings-empty");
    var list = document.getElementById("booking-list");
    empty.hidden = !visible;
    list.hidden = visible;
    if (!visible) {
      return;
    }
    var allCount = records.upcoming.length + records.past.length;
    document.getElementById("empty-title").textContent = allCount === 0
      ? "No bookings to show"
      : activeTab === "upcoming"
        ? "No upcoming bookings"
        : "No past bookings";
    document.getElementById("empty-description").textContent = allCount === 0
      ? "Explore what's playing and find your next movie night."
      : activeTab === "upcoming"
        ? "You don't have any upcoming movie shows right now."
        : "Your past movie bookings will appear here.";
  }

  function render() {
    var records = getRecords();
    var selected = records[activeTab];
    document.getElementById("upcoming-count").textContent = String(records.upcoming.length);
    document.getElementById("past-count").textContent = String(records.past.length);
    var list = document.getElementById("booking-list");
    list.setAttribute("aria-labelledby", activeTab === "upcoming" ? "tab-upcoming" : "tab-past");
    list.setAttribute("aria-label", activeTab === "upcoming" ? "Upcoming bookings" : "Past bookings");
    list.innerHTML = selected.map(function (booking) {
      return cardMarkup(booking, activeTab === "upcoming");
    }).join("");
    setEmptyState(selected.length === 0, records);
  }

  function selectTab(tab) {
    activeTab = tab;
    document.querySelectorAll(".booking-tab").forEach(function (button) {
      var selected = button.dataset.tab === tab;
      button.classList.toggle("is-active", selected);
      button.setAttribute("aria-selected", String(selected));
      button.tabIndex = selected ? 0 : -1;
    });
    render();
  }

  function showCancelDialog(bookingId) {
    var booking = root.CineBookStorage.getById("bookings", bookingId);
    if (!booking || booking.userId !== currentUser.id || !isUpcoming(booking, Date.now()) ||
        /cancel|complete|refund/i.test(String(booking.status || ""))) {
      root.CineBookUI.showToast("This booking can no longer be cancelled.", "error");
      render();
      return;
    }
    var movie = root.CineBookStorage.getById("movies", booking.movieId ||
      ((booking.showId && root.CineBookStorage.getById("shows", booking.showId) || {}).movieId));
    document.getElementById("cancel-dialog-message").textContent =
      "Cancel " + (movie ? movie.title : "this booking") +
      "? The selected seats will be released.";
    pendingBookingId = bookingId;
    dialog.showModal();
  }

  function saveCancellation(bookingId) {
    var storage = root.CineBookStorage;
    var originalBookings;
    var originalShows;
    try {
      originalBookings = storage.getCollection("bookings");
      var booking = originalBookings.find(function (item) {
        return item.id === bookingId && item.userId === currentUser.id;
      });
      if (!booking || !isUpcoming(booking, Date.now()) ||
          /cancel|complete|refund/i.test(String(booking.status || ""))) {
        root.CineBookUI.showToast("This booking can no longer be cancelled.", "error");
        render();
        return;
      }

      var updatedBooking = Object.assign({}, booking, {
        status: "Cancelled",
        cancelledAt: new Date().toISOString()
      });
      var updatedBookings = originalBookings.map(function (item) {
        return item.id === bookingId ? updatedBooking : item;
      });
      storage.saveCollection("bookings", updatedBookings);

      try {
        originalShows = storage.getCollection("shows");
        var showIndex = originalShows.findIndex(function (item) {
          return item.id === booking.showId;
        });
        if (showIndex !== -1 && Array.isArray(originalShows[showIndex].bookedSeatIds)) {
          var stillReserved = updatedBookings.filter(function (item) {
            return item.id !== bookingId && item.showId === booking.showId &&
              !/cancel|complete|refund/i.test(String(item.status || ""));
          }).reduce(function (seats, item) {
            return seats.concat(Array.isArray(item.seats) ? item.seats : []);
          }, []);
          var seatsToRelease = Array.isArray(booking.seats) ? booking.seats : [];
          var updatedShows = originalShows.slice();
          updatedShows[showIndex] = Object.assign({}, originalShows[showIndex], {
            bookedSeatIds: originalShows[showIndex].bookedSeatIds.filter(function (seatId) {
              return seatsToRelease.indexOf(seatId) === -1 || stillReserved.indexOf(seatId) !== -1;
            })
          });
          storage.saveCollection("shows", updatedShows);
        }
      } catch (showError) {
        try {
          storage.saveCollection("bookings", originalBookings);
        } catch (rollbackError) {
          throw new Error("Seat release failed and the booking rollback also failed: " +
            showError.message + " " + rollbackError.message);
        }
        throw new Error("Could not release the selected seats: " + showError.message);
      }

      root.CineBookUI.showToast("Booking cancelled. Your seats are available again.", "success");
      render();
    } catch (error) {
      console.error("Unable to cancel CineBook booking:", error);
      root.CineBookUI.showToast("Booking cancellation failed: " + error.message, "error", 6000);
    }
  }

  function initialize() {
    if (!root.CineBookData || !root.CineBookStorage || !root.CineBookAuth || !root.CineBookUI) {
      throw new Error("Load CineBook data, storage, auth, and UI before my-bookings.js.");
    }
    currentUser = root.CineBookAuth.requireRole("customer", "pages/login.html?return=my-bookings");
    if (!currentUser) {
      return;
    }

    dialog = document.getElementById("cancel-dialog");
    dialog.addEventListener("click", function (event) {
      if (event.target === dialog) {
        dialog.close();
      }
    });
    dialog.addEventListener("close", function () {
      pendingBookingId = null;
    });
    document.querySelectorAll(".booking-tab").forEach(function (button) {
      button.addEventListener("click", function () {
        selectTab(button.dataset.tab);
      });
      button.addEventListener("keydown", function (event) {
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          var nextTab = button.dataset.tab === "upcoming" ? "past" : "upcoming";
          document.getElementById("tab-" + nextTab).focus();
          selectTab(nextTab);
        }
      });
    });
    document.getElementById("booking-list").addEventListener("click", function (event) {
      var cancelButton = event.target.closest("[data-cancel-booking]");
      if (cancelButton) {
        showCancelDialog(cancelButton.dataset.cancelBooking);
      }
    });
    document.getElementById("keep-booking").addEventListener("click", function () {
      dialog.close();
    });
    document.getElementById("confirm-cancel").addEventListener("click", function () {
      var bookingId = pendingBookingId;
      dialog.close();
      if (bookingId) {
        saveCancellation(bookingId);
      }
    });

    render();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize, { once: true });
  } else {
    initialize();
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
