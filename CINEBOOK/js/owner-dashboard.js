(function (root) {
  "use strict";

  var currentUser;
  var ownedTheatres = [];
  var selectedTheatre = null;
  var theatreShows = [];
  var theatreBookings = [];
  var editingShowId = null;
  var deletingShowId = null;

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (character) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character];
    });
  }

  function appUrl(path) {
    return root.CineBookUI.appUrl(path);
  }

  function formatMoney(amount) {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0
    }).format(Number.isFinite(Number(amount)) ? Number(amount) : 0);
  }

  function formatShortMoney(amount) {
    var value = Number(amount) || 0;
    if (value >= 100000) {
      return "₹" + (value / 100000).toFixed(value >= 1000000 ? 0 : 1) + "L";
    }
    if (value >= 1000) {
      return "₹" + (value / 1000).toFixed(value >= 10000 ? 0 : 1) + "k";
    }
    return "₹" + Math.round(value);
  }

  function theatreIsBlocked(theatre) {
    var status = String(theatre && theatre.status || "").toLowerCase();
    return Boolean(theatre && (theatre.blocked === true || theatre.isBlocked === true ||
      theatre.blockedByAdmin === true || status.indexOf("block") !== -1));
  }

  function theatreIsApproved(theatre) {
    return Boolean(theatre && !theatreIsBlocked(theatre) &&
      String(theatre.status || "").toLowerCase() === "approved");
  }

  function formatDate(value) {
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
    if (!match) {
      return value || "Date unavailable";
    }
    var date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12);
    if (date.getFullYear() !== Number(match[1]) || date.getMonth() !== Number(match[2]) - 1 ||
        date.getDate() !== Number(match[3])) {
      return "Date unavailable";
    }
    return new Intl.DateTimeFormat("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    }).format(date);
  }

  function formatTime(value) {
    var match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value || "");
    if (!match) {
      return value || "Time unavailable";
    }
    var hour = Number(match[1]);
    return (hour % 12 || 12) + ":" + match[2] + (hour < 12 ? " AM" : " PM");
  }

  function getShowStart(show) {
    var dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(show.date || "");
    var timeMatch = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(show.time || "");
    if (!dateMatch || !timeMatch) {
      return null;
    }
    var date = new Date(
      Number(dateMatch[1]),
      Number(dateMatch[2]) - 1,
      Number(dateMatch[3]),
      Number(timeMatch[1]),
      Number(timeMatch[2])
    );
    if (date.getFullYear() !== Number(dateMatch[1]) ||
        date.getMonth() !== Number(dateMatch[2]) - 1 ||
        date.getDate() !== Number(dateMatch[3])) {
      return null;
    }
    return date;
  }

  function screenForShow(show) {
    return selectedTheatre && Array.isArray(selectedTheatre.screens)
      ? selectedTheatre.screens.find(function (screen) { return screen.id === show.screenId; }) || null
      : null;
  }

  function movieForShow(show) {
    return root.CineBookStorage.getById("movies", show.movieId);
  }

  function priceForShow(show) {
    var prices = show.pricesBySeatType || {};
    var values = Object.keys(prices).map(function (key) {
      return Number(prices[key]);
    }).filter(function (price) {
      return Number.isFinite(price) && price > 0;
    });
    return values.length ? Math.min.apply(Math, values) : 0;
  }

  function activeBookings(bookings) {
    return bookings.filter(function (booking) {
      return !/cancel/i.test(String(booking.status || ""));
    });
  }

  function loadScopedData() {
    if (!selectedTheatre) {
      theatreShows = [];
      theatreBookings = [];
      return;
    }
    theatreShows = root.CineBookStorage.getCollection("shows").filter(function (show) {
      return show.theatreId === selectedTheatre.id;
    });
    var showIds = theatreShows.map(function (show) { return show.id; });
    theatreBookings = root.CineBookStorage.getCollection("bookings").filter(function (booking) {
      return showIds.indexOf(booking.showId) !== -1;
    });
  }

  function occupancyFor(show) {
    var screen = screenForShow(show);
    var capacity = Number(screen && screen.capacity || 0);
    var bookedIds = Array.isArray(show.bookedSeatIds) ? Array.from(new Set(show.bookedSeatIds)) : [];
    return {
      seats: bookedIds.length,
      capacity: capacity,
      percent: capacity > 0 ? Math.min(100, Math.round(bookedIds.length / capacity * 100)) : 0
    };
  }

  function showNotice() {
    var notice = document.getElementById("theatre-notice");
    var live = document.getElementById("live-status");
    var title = document.getElementById("notice-title");
    var message = document.getElementById("notice-message");
    notice.hidden = true;
    notice.classList.remove("is-pending");
    live.classList.remove("is-unavailable");

    if (!selectedTheatre) {
      title.textContent = "No theatre linked";
      message.textContent = "This owner account has no theatre assigned. Contact CineBook support to connect one.";
      notice.hidden = false;
      live.classList.add("is-unavailable");
      live.lastChild.textContent = "No Theatre";
      return;
    }
    if (theatreIsBlocked(selectedTheatre)) {
      title.textContent = "Theatre blocked";
      message.textContent = "This theatre has been blocked by an administrator. Show management is unavailable.";
      notice.hidden = false;
      live.classList.add("is-unavailable");
      live.lastChild.textContent = "Blocked";
      return;
    }
    if (!theatreIsApproved(selectedTheatre)) {
      title.textContent = "Pending approval";
      message.textContent = "Your theatre is awaiting admin approval. You can review its schedule, but show changes are disabled until approval.";
      notice.classList.add("is-pending");
      notice.hidden = false;
      live.classList.add("is-unavailable");
      live.lastChild.textContent = "Pending Approval";
      return;
    }
    live.lastChild.textContent = "Live Box Office";
  }

  function renderTheatrePicker() {
    var select = document.getElementById("theatre-select");
    select.innerHTML = ownedTheatres.length
      ? ownedTheatres.map(function (theatre) {
        var city = root.CineBookData.cities.find(function (item) { return item.id === theatre.cityId; });
        var suffix = city ? " · " + city.name : "";
        return '<option value="' + escapeHtml(theatre.id) + '">' +
          escapeHtml(theatre.name + suffix) + '</option>';
      }).join("")
      : '<option value="">No theatres linked</option>';
    select.disabled = ownedTheatres.length < 2;
    if (!selectedTheatre) {
      select.value = "";
      return;
    }
    select.value = selectedTheatre.id;
  }

  function renderWelcome() {
    document.getElementById("welcome-title").textContent = "Welcome, " + currentUser.name;
    document.getElementById("sidebar-owner-name").textContent = currentUser.name;
    document.getElementById("owner-avatar").textContent =
      currentUser.name.trim().charAt(0).toUpperCase() || "O";
    var profile = document.getElementById("theatre-profile-text");
    if (!selectedTheatre) {
      profile.textContent = "No theatre is connected to this account";
      return;
    }
    var screens = Array.isArray(selectedTheatre.screens) ? selectedTheatre.screens.length : 0;
    profile.textContent = selectedTheatre.name +
      (selectedTheatre.address ? " · " + selectedTheatre.address : "") +
      " · " + screens + (screens === 1 ? " screen" : " screens");
  }

  function renderMetrics() {
    var bookings = activeBookings(theatreBookings);
    var revenue = bookings.reduce(function (sum, booking) {
      if (String(booking.paymentStatus || "").toLowerCase() !== "paid") {
        return sum;
      }
      var amount = Number(booking.totalAmount);
      return sum + (Number.isFinite(amount) && amount > 0 ? amount : 0);
    }, 0);
    var capacityTotal = 0;
    var seatTotal = 0;
    theatreShows.forEach(function (show) {
      var occupancy = occupancyFor(show);
      capacityTotal += occupancy.capacity;
      seatTotal += occupancy.seats;
    });
    var averageOccupancy = capacityTotal
      ? Math.min(100, Math.round(seatTotal / capacityTotal * 100))
      : 0;
    document.getElementById("metric-shows").textContent = String(theatreShows.length);
    document.getElementById("metric-bookings").textContent = new Intl.NumberFormat("en-IN").format(bookings.length);
    document.getElementById("metric-revenue").textContent = formatMoney(revenue);
    document.getElementById("metric-occupancy").textContent = averageOccupancy + "%";
  }

  function renderShows() {
    var body = document.getElementById("shows-tbody");
    var empty = document.getElementById("shows-empty");
    var canManage = theatreIsApproved(selectedTheatre);
    var ordered = theatreShows.slice().sort(function (left, right) {
      var leftStart = getShowStart(left);
      var rightStart = getShowStart(right);
      return (leftStart ? leftStart.getTime() : 0) - (rightStart ? rightStart.getTime() : 0);
    });
    body.innerHTML = ordered.map(function (show) {
      var movie = movieForShow(show);
      var screen = screenForShow(show);
      var title = movie ? movie.title : "Movie unavailable";
      var bookingCount = theatreBookings.filter(function (booking) {
        return booking.showId === show.id;
      }).length;
      return '<tr data-show-id="' + escapeHtml(show.id) + '">' +
        '<td class="movie-cell">' + escapeHtml(title) + '<small>' + escapeHtml(show.format || "Format unavailable") + '</small></td>' +
        '<td>' + escapeHtml(screen ? screen.name : "Screen unavailable") + '</td>' +
        '<td class="date-cell">' + escapeHtml(formatDate(show.date)) + '</td>' +
        '<td class="time-cell">' + escapeHtml(formatTime(show.time)) + '</td>' +
        '<td class="amount-cell">' + escapeHtml(formatMoney(priceForShow(show))) + '</td>' +
        '<td><div class="row-actions">' +
        '<button class="icon-button" type="button" data-edit-show="' + escapeHtml(show.id) +
        '" aria-label="Edit ' + escapeHtml(title) + ' show"' + (canManage ? "" : " disabled") + '>Edit</button>' +
        '<button class="icon-button delete-action" type="button" data-delete-show="' + escapeHtml(show.id) +
        '" aria-label="Delete ' + escapeHtml(title) + ' show"' + (canManage ? "" : " disabled") +
        ' data-booking-count="' + bookingCount + '">×</button>' +
        '</div></td></tr>';
    }).join("");
    empty.hidden = ordered.length > 0;
    document.getElementById("add-show-btn").disabled = !canManage;
  }

  function showStatus(booking) {
    var status = String(booking.status || booking.paymentStatus || "Confirmed");
    var lower = status.toLowerCase();
    var className = lower.indexOf("cancel") !== -1
      ? " is-cancelled"
      : lower.indexOf("complete") !== -1
        ? " is-completed"
        : "";
    return '<span class="booking-status' + className + '">' + escapeHtml(status) + '</span>';
  }

  function renderBookings() {
    var query = document.getElementById("booking-search").value.trim().toLowerCase();
    var body = document.getElementById("bookings-tbody");
    var empty = document.getElementById("bookings-empty");
    var users = root.CineBookStorage.getCollection("users");
    var ordered = theatreBookings.slice().sort(function (left, right) {
      return String(right.bookedAt || "").localeCompare(String(left.bookedAt || ""));
    });
    var matches = ordered.filter(function (booking) {
      var show = theatreShows.find(function (item) { return item.id === booking.showId; });
      var movie = show ? movieForShow(show) : null;
      var customer = users.find(function (user) { return user.id === booking.userId; });
      var fields = [
        booking.reference,
        booking.id,
        movie && movie.title,
        customer && customer.name,
        customer && customer.email,
        Array.isArray(booking.seats) ? booking.seats.join(" ") : "",
        booking.status,
        booking.paymentStatus
      ];
      return !query || fields.some(function (value) {
        return String(value || "").toLowerCase().indexOf(query) !== -1;
      });
    });
    body.innerHTML = matches.map(function (booking) {
      var show = theatreShows.find(function (item) { return item.id === booking.showId; });
      var movie = show ? movieForShow(show) : null;
      var customer = users.find(function (user) { return user.id === booking.userId; });
      var title = movie ? movie.title : "Movie unavailable";
      var reference = booking.reference || booking.id;
      var seats = Array.isArray(booking.seats) ? booking.seats.join(", ") : "";
      var amount = Number(booking.totalAmount);
      return '<tr>' +
        '<td class="booking-id-cell">' + escapeHtml(reference) + '</td>' +
        '<td class="movie-cell">' + escapeHtml(title) + (show && show.format
          ? '<small>' + escapeHtml(show.format + " · " + formatDate(show.date) + " · " + formatTime(show.time)) + '</small>'
          : "") + '</td>' +
        '<td>' + escapeHtml(customer ? customer.name : "Customer") + '</td>' +
        '<td>' + escapeHtml(seats || "—") + '</td>' +
        '<td>' + showStatus(booking) + '</td>' +
        '<td class="amount-cell">' + escapeHtml(formatMoney(Number.isFinite(amount) ? amount : 0)) + '</td>' +
        '</tr>';
    }).join("");
    empty.hidden = matches.length > 0;
  }

  function localDateKey(date) {
    return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" +
      String(date.getDate()).padStart(2, "0");
  }

  function renderRevenueChart() {
    var chart = document.getElementById("revenue-chart");
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    var days = [];
    for (var index = 6; index >= 0; index -= 1) {
      var date = new Date(today);
      date.setDate(today.getDate() - index);
      days.push({ key: localDateKey(date), date: date, revenue: 0 });
    }
    var dayByKey = new Map(days.map(function (day) { return [day.key, day]; }));
    activeBookings(theatreBookings).forEach(function (booking) {
      if (String(booking.paymentStatus || "").toLowerCase() !== "paid" || !booking.bookedAt) {
        return;
      }
      var bookedAt = new Date(booking.bookedAt);
      if (!Number.isFinite(bookedAt.getTime())) {
        return;
      }
      var day = dayByKey.get(localDateKey(bookedAt));
      var amount = Number(booking.totalAmount);
      if (day && Number.isFinite(amount) && amount > 0) {
        day.revenue += amount;
      }
    });
    var peak = days.reduce(function (max, day) { return Math.max(max, day.revenue); }, 0);
    document.getElementById("revenue-peak").textContent = "Peak: " + formatMoney(peak);
    var max = Math.max(peak, 1);
    chart.innerHTML = days.map(function (day) {
      var height = day.revenue ? Math.max(4, Math.round(day.revenue / max * 100)) : 2;
      var dayLabel = new Intl.DateTimeFormat("en-IN", { weekday: "short" }).format(day.date);
      return '<div class="revenue-day' + (day.revenue === peak && peak > 0 ? " is-peak" : "") +
        '" aria-label="' + escapeHtml(dayLabel + ", " + formatMoney(day.revenue)) + '">' +
        '<span class="revenue-day-value">' + escapeHtml(formatShortMoney(day.revenue)) + '</span>' +
        '<div class="revenue-bar-track"><div class="revenue-bar" style="height:' + height + '%"></div></div>' +
        '<span class="revenue-day-label">' + escapeHtml(dayLabel) + '</span></div>';
    }).join("");
  }

  function renderOccupancyChart() {
    var chart = document.getElementById("occupancy-chart");
    var ordered = theatreShows.slice().sort(function (left, right) {
      var leftStart = getShowStart(left);
      var rightStart = getShowStart(right);
      return (leftStart ? leftStart.getTime() : 0) - (rightStart ? rightStart.getTime() : 0);
    }).slice(0, 5);
    if (!ordered.length) {
      chart.innerHTML = '<div class="chart-empty">Occupancy data will appear when shows are scheduled.</div>';
      return;
    }
    chart.innerHTML = ordered.map(function (show) {
      var movie = movieForShow(show);
      var occupancy = occupancyFor(show);
      var label = (movie ? movie.title : "Movie unavailable") + " · " + formatTime(show.time);
      return '<div class="occupancy-item"><div class="occupancy-item-heading">' +
        '<strong title="' + escapeHtml(label) + '">' + escapeHtml(label) + '</strong>' +
        '<span>' + occupancy.percent + '%</span></div>' +
        '<div class="occupancy-track" role="progressbar" aria-label="' + escapeHtml(label) +
        ' occupancy" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + occupancy.percent + '">' +
        '<div class="occupancy-fill" style="width:' + occupancy.percent + '%"></div></div></div>';
    }).join("");
  }

  function renderDashboard() {
    loadScopedData();
    renderTheatrePicker();
    renderWelcome();
    showNotice();
    renderMetrics();
    renderShows();
    renderRevenueChart();
    renderOccupancyChart();
    renderBookings();
  }

  function selectTheatre(theatreId) {
    selectedTheatre = ownedTheatres.find(function (theatre) { return theatre.id === theatreId; }) || null;
    if (selectedTheatre) {
      root.CineBookStorage.setPreference("owner.theatreId", selectedTheatre.id);
    }
    renderDashboard();
  }

  function setFieldError(field, message) {
    if (field) {
      field.setAttribute("aria-invalid", message ? "true" : "false");
    }
    var error = document.getElementById("show-form-error");
    error.textContent = message || "";
    error.hidden = !message;
  }

  function clearFormError() {
    document.querySelectorAll("#show-form [aria-invalid='true']").forEach(function (field) {
      field.setAttribute("aria-invalid", "false");
    });
    setFieldError(null, "");
  }

  function screenById(screenId) {
    return selectedTheatre && Array.isArray(selectedTheatre.screens)
      ? selectedTheatre.screens.find(function (screen) { return screen.id === screenId; }) || null
      : null;
  }

  function populateMovieSelect(selectedId) {
    var select = document.getElementById("show-movie");
    select.innerHTML = root.CineBookStorage.getCollection("movies").map(function (movie) {
      return '<option value="' + escapeHtml(movie.id) + '">' + escapeHtml(movie.title) +
        (movie.status === "Coming Soon" ? " · Coming Soon" : "") + '</option>';
    }).join("");
    if (selectedId) {
      select.value = selectedId;
    }
  }

  function populateScreenSelect(selectedId) {
    var select = document.getElementById("show-screen");
    var screens = selectedTheatre && Array.isArray(selectedTheatre.screens)
      ? selectedTheatre.screens
      : [];
    select.innerHTML = screens.map(function (screen) {
      return '<option value="' + escapeHtml(screen.id) + '">' + escapeHtml(screen.name) +
        '</option>';
    }).join("");
    if (selectedId && screens.some(function (screen) { return screen.id === selectedId; })) {
      select.value = selectedId;
    }
    populateFormatSelect();
  }

  function populateFormatSelect(selectedFormat) {
    var select = document.getElementById("show-format");
    var screen = screenById(document.getElementById("show-screen").value);
    var formats = screen && Array.isArray(screen.format) ? screen.format : [];
    select.innerHTML = formats.map(function (format) {
      return '<option value="' + escapeHtml(format) + '">' + escapeHtml(format) + '</option>';
    }).join("");
    if (selectedFormat && formats.indexOf(selectedFormat) !== -1) {
      select.value = selectedFormat;
    }
  }

  function setFormValues(show) {
    populateMovieSelect(show && show.movieId);
    populateScreenSelect(show && show.screenId);
    populateFormatSelect(show && show.format);
    document.getElementById("show-date").value = show && show.date || localDateKey(new Date());
    document.getElementById("show-time").value = show && show.time || "18:30";
    var prices = show && show.pricesBySeatType || {};
    document.getElementById("price-standard").value = prices.standard || 180;
    document.getElementById("price-premium").value = prices.premium || 260;
    document.getElementById("price-recliner").value = prices.recliner || 350;
  }

  function openShowDialog(show) {
    if (!theatreIsApproved(selectedTheatre)) {
      root.CineBookUI.showToast("Show management is available after admin approval.", "error");
      return;
    }
    editingShowId = show ? show.id : null;
    clearFormError();
    document.getElementById("show-dialog-title").textContent = show ? "Edit Show" : "Add Show";
    setFormValues(show || null);
    document.getElementById("show-dialog").showModal();
  }

  function closeShowDialog() {
    document.getElementById("show-dialog").close();
    editingShowId = null;
    clearFormError();
  }

  function validateShowForm() {
    var movieId = document.getElementById("show-movie").value;
    var screenId = document.getElementById("show-screen").value;
    var format = document.getElementById("show-format").value;
    var date = document.getElementById("show-date").value;
    var time = document.getElementById("show-time").value;
    var fields = [
      document.getElementById("show-movie"),
      document.getElementById("show-screen"),
      document.getElementById("show-format"),
      document.getElementById("show-date"),
      document.getElementById("show-time")
    ];
    var prices = [
      document.getElementById("price-standard"),
      document.getElementById("price-premium"),
      document.getElementById("price-recliner")
    ];
    clearFormError();
    var missingField = fields.find(function (field) { return !field.value; });
    if (missingField) {
      setFieldError(missingField, "Complete all required show details.");
      missingField.focus();
      return null;
    }
    var invalidPrice = prices.find(function (field) {
      var value = Number(field.value);
      return !field.value || !Number.isFinite(value) || value <= 0 || !Number.isInteger(value);
    });
    if (invalidPrice) {
      setFieldError(invalidPrice, "Enter a whole-number ticket price greater than ₹0 for each seat type.");
      invalidPrice.focus();
      return null;
    }
    var timeMatch = /^([01]\d|2[0-3]):([0-5]\d)$/.test(time);
    var selectedScreen = screenById(screenId);
    var movie = root.CineBookStorage.getById("movies", movieId);
    if (!movie || !selectedScreen || !date || !timeMatch ||
        !Array.isArray(selectedScreen.format) || selectedScreen.format.indexOf(format) === -1) {
      setFieldError(!movie ? document.getElementById("show-movie") :
        !selectedScreen ? document.getElementById("show-screen") :
          document.getElementById("show-date"), "Choose a valid movie, screen, date, time, and screen-supported format.");
      return null;
    }
    var duplicate = root.CineBookStorage.getCollection("shows").some(function (show) {
      return show.id !== editingShowId && show.theatreId === selectedTheatre.id &&
        show.screenId === screenId && show.date === date && show.time === time;
    });
    if (duplicate) {
      setFieldError(document.getElementById("show-time"),
        "Another show is already scheduled on this screen at this date and time.");
      document.getElementById("show-time").focus();
      return null;
    }
    return {
      movieId: movieId,
      screenId: screenId,
      format: format,
      date: date,
      time: time,
      pricesBySeatType: {
        standard: Number(prices[0].value),
        premium: Number(prices[1].value),
        recliner: Number(prices[2].value)
      }
    };
  }

  function saveShow(event) {
    event.preventDefault();
    if (!theatreIsApproved(selectedTheatre)) {
      root.CineBookUI.showToast("Show management is unavailable until this theatre is approved.", "error");
      closeShowDialog();
      return;
    }
    var values = validateShowForm();
    if (!values) {
      return;
    }
    var existing = editingShowId ? root.CineBookStorage.getById("shows", editingShowId) : null;
    var item = Object.assign({}, existing || {}, values, {
      id: existing ? existing.id : "show-" + Date.now().toString(36) + "-" +
        Math.random().toString(36).slice(2, 8),
      theatreId: selectedTheatre.id,
      bookedSeatIds: existing && Array.isArray(existing.bookedSeatIds)
        ? existing.bookedSeatIds
        : []
    });
    try {
      root.CineBookStorage.upsert("shows", item);
      closeShowDialog();
      renderDashboard();
      root.CineBookUI.showToast(existing ? "Show updated." : "Show added to the schedule.", "success");
    } catch (error) {
      console.error("Unable to save CineBook show:", error);
      setFieldError(null, "Could not save this show: " + error.message);
    }
  }

  function requestDelete(showId) {
    var show = theatreShows.find(function (item) { return item.id === showId; });
    if (!show || !theatreIsApproved(selectedTheatre)) {
      root.CineBookUI.showToast("This show cannot be deleted.", "error");
      return;
    }
    var linkedBookings = root.CineBookStorage.getCollection("bookings").filter(function (booking) {
      return booking.showId === showId;
    });
    if (linkedBookings.length) {
      root.CineBookUI.showToast("This show has bookings and cannot be deleted, so ticket details remain available.", "error", 5000);
      return;
    }
    var movie = movieForShow(show);
    document.getElementById("delete-dialog-message").textContent =
      "Delete " + (movie ? movie.title : "this show") + " on " +
      formatDate(show.date) + " at " + formatTime(show.time) + "? This cannot be undone.";
    deletingShowId = showId;
    document.getElementById("delete-dialog").showModal();
  }

  function closeDeleteDialog() {
    document.getElementById("delete-dialog").close();
    deletingShowId = null;
  }

  function confirmDeleteShow() {
    if (!deletingShowId) {
      closeDeleteDialog();
      return;
    }
    var showId = deletingShowId;
    var latest = root.CineBookStorage.getById("shows", showId);
    var hasBookings = root.CineBookStorage.getCollection("bookings").some(function (booking) {
      return booking.showId === showId;
    });
    if (!latest || latest.theatreId !== (selectedTheatre && selectedTheatre.id) || hasBookings) {
      closeDeleteDialog();
      root.CineBookUI.showToast("This show changed or has new bookings and cannot be deleted.", "error");
      renderDashboard();
      return;
    }
    try {
      root.CineBookStorage.remove("shows", showId);
      closeDeleteDialog();
      renderDashboard();
      root.CineBookUI.showToast("Show deleted.", "success");
    } catch (error) {
      console.error("Unable to delete CineBook show:", error);
      root.CineBookUI.showToast("Show deletion failed: " + error.message, "error", 6000);
    }
  }

  function setMobileNavOpen(open) {
    var nav = document.getElementById("mobile-owner-nav");
    var button = document.getElementById("mobile-sidebar-btn");
    nav.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
  }

  function setActiveNav(link) {
    document.querySelectorAll(".owner-nav-link").forEach(function (item) {
      var active = item.getAttribute("href") === link;
      item.classList.toggle("is-active", active);
      if (active) {
        item.setAttribute("aria-current", "page");
      } else {
        item.removeAttribute("aria-current");
      }
    });
  }

  function bindEvents() {
    document.getElementById("theatre-select").addEventListener("change", function (event) {
      selectTheatre(event.target.value);
    });
    document.getElementById("add-show-btn").addEventListener("click", function () {
      openShowDialog(null);
    });
    document.getElementById("show-form").addEventListener("submit", saveShow);
    document.getElementById("show-screen").addEventListener("change", function () {
      populateFormatSelect();
    });
    document.getElementById("show-form").addEventListener("input", clearFormError);
    document.getElementById("show-form").addEventListener("change", clearFormError);
    document.getElementById("close-show-dialog").addEventListener("click", closeShowDialog);
    document.getElementById("cancel-show-dialog").addEventListener("click", closeShowDialog);
    document.getElementById("show-dialog").addEventListener("click", function (event) {
      if (event.target === event.currentTarget) {
        closeShowDialog();
      }
    });
    document.getElementById("shows-tbody").addEventListener("click", function (event) {
      var edit = event.target.closest("[data-edit-show]");
      if (edit) {
        var show = theatreShows.find(function (item) { return item.id === edit.dataset.editShow; });
        if (show) {
          openShowDialog(show);
        }
        return;
      }
      var remove = event.target.closest("[data-delete-show]");
      if (remove) {
        requestDelete(remove.dataset.deleteShow);
      }
    });
    document.getElementById("close-delete-dialog").addEventListener("click", closeDeleteDialog);
    document.getElementById("cancel-delete").addEventListener("click", closeDeleteDialog);
    document.getElementById("confirm-delete").addEventListener("click", confirmDeleteShow);
    document.getElementById("delete-dialog").addEventListener("click", function (event) {
      if (event.target === event.currentTarget) {
        closeDeleteDialog();
      }
    });
    document.getElementById("booking-search").addEventListener("input", renderBookings);
    document.getElementById("mobile-sidebar-btn").addEventListener("click", function () {
      setMobileNavOpen(document.getElementById("mobile-owner-nav").hidden);
    });
    document.querySelectorAll(".owner-nav-link, .mobile-owner-nav a").forEach(function (link) {
      link.addEventListener("click", function () {
        setActiveNav(link.getAttribute("href"));
        setMobileNavOpen(false);
      });
    });
    document.querySelectorAll("[data-owner-logout]").forEach(function (button) {
      button.addEventListener("click", function () {
        root.CineBookAuth.logout("index.html");
      });
    });
  }

  function initialize() {
    if (!root.CineBookData || !root.CineBookStorage || !root.CineBookAuth || !root.CineBookUI) {
      throw new Error("Load CineBook data, storage, auth, and UI before owner-dashboard.js.");
    }
    var signedInUser = root.CineBookAuth.getCurrentUser();
    if (!signedInUser) {
      root.CineBookAuth.requireRole("owner", "pages/login.html");
      return;
    }
    if (signedInUser.role !== "owner") {
      root.CineBookAuth.requireRole("owner", "index.html");
      return;
    }
    currentUser = root.CineBookAuth.requireRole("owner", "index.html");
    if (!currentUser) {
      return;
    }
    ownedTheatres = root.CineBookStorage.getCollection("theatres").filter(function (theatre) {
      return theatre.ownerId === currentUser.id;
    });
    var savedTheatreId = root.CineBookStorage.getPreference("owner.theatreId", "");
    selectedTheatre = ownedTheatres.find(function (theatre) {
      return theatre.id === savedTheatreId;
    }) || ownedTheatres.find(theatreIsApproved) || ownedTheatres[0] || null;
    bindEvents();
    renderDashboard();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize, { once: true });
  } else {
    initialize();
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
