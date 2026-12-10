(function (root) {
  "use strict";

  var currentAdmin;
  var movies = [];
  var theatres = [];
  var users = [];
  var shows = [];
  var bookings = [];
  var contactMessages = [];
  var editingMovieId = null;
  var posterDataUrl = "";
  var posterProcessing = false;
  var posterProcessingToken = 0;
  var maxPosterBytes = 5 * 1024 * 1024;
  var maxPosterDataLength = 2600000;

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

  function formatCompactMoney(amount) {
    var value = Number(amount) || 0;
    if (value >= 10000000) {
      return "₹" + (value / 10000000).toFixed(value >= 100000000 ? 0 : 1) + "Cr";
    }
    if (value >= 100000) {
      return "₹" + (value / 100000).toFixed(value >= 1000000 ? 0 : 1) + "L";
    }
    if (value >= 1000) {
      return "₹" + (value / 1000).toFixed(value >= 10000 ? 0 : 1) + "k";
    }
    return "₹" + Math.round(value);
  }

  function formatDate(value) {
    if (typeof value !== "string" || !value) {
      return "—";
    }
    var date = new Date(value.length === 10 ? value + "T12:00:00" : value);
    if (Number.isNaN(date.getTime())) {
      return "—";
    }
    return new Intl.DateTimeFormat("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    }).format(date);
  }

  function localDateKey(value) {
    if (typeof value !== "string" || !value) {
      return "";
    }
    var date = new Date(value.length === 10 ? value + "T12:00:00" : value);
    if (Number.isNaN(date.getTime())) {
      return "";
    }
    return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" +
      String(date.getDate()).padStart(2, "0");
  }

  function parseList(value) {
    return value.split(/[;,]/).map(function (item) {
      return item.trim();
    }).filter(Boolean);
  }

  function listValue(value) {
    if (Array.isArray(value)) {
      return value.filter(function (item) { return typeof item === "string" && item.trim(); });
    }
    return typeof value === "string" && value.trim() ? [value.trim()] : [];
  }

  function crewText(crew) {
    if (!crew || typeof crew !== "object") {
      return "";
    }
    return ["director", "writer", "music"].filter(function (role) {
      return typeof crew[role] === "string" && crew[role].trim();
    }).map(function (role) {
      return role.charAt(0).toUpperCase() + role.slice(1) + ": " + crew[role].trim();
    }).join("; ");
  }

  function parseCrew(value) {
    var crew = {};
    var roles = { director: "director", writer: "writer", music: "music" };
    var parts = value.split(/[;,]/).map(function (item) { return item.trim(); }).filter(Boolean);
    parts.forEach(function (part) {
      var match = /^(director|writer|music)\s*:\s*(.+)$/i.exec(part);
      if (match) {
        crew[roles[match[1].toLowerCase()]] = match[2].trim();
      }
    });
    if (!Object.keys(crew).length && parts.length) {
      crew.director = parts[0];
      if (parts[1]) {
        crew.writer = parts[1];
      }
      if (parts[2]) {
        crew.music = parts.slice(2).join(", ");
      }
    }
    return crew;
  }

  function isBlocked(record) {
    var status = record && typeof record.status === "string" ? record.status.toLowerCase() : "";
    return Boolean(record && (record.blocked === true || record.isBlocked === true ||
      record.blockedByAdmin === true || status.indexOf("block") !== -1));
  }

  function theatreStatus(theatre) {
    if (isBlocked(theatre)) {
      return "Blocked";
    }
    var status = String(theatre && theatre.status || "Pending").toLowerCase();
    if (status === "approved") {
      return "Approved";
    }
    return "Pending Approval";
  }

  function movieStatusClass(status) {
    return status === "Now Showing" ? "is-now-showing" : "is-coming-soon";
  }

  function statusBadge(label, modifier) {
    return element("span", "admin-status-badge " + modifier, label);
  }

  function refreshData() {
    var storage = root.CineBookStorage;
    movies = storage.getCollection("movies");
    theatres = storage.getCollection("theatres");
    users = storage.getCollection("users");
    shows = storage.getCollection("shows");
    bookings = storage.getCollection("bookings");
  }

  function renderAdminIdentity() {
    var name = currentAdmin.name || "Administrator";
    document.getElementById("admin-user-name").textContent = name;
    document.getElementById("admin-avatar").textContent = name.trim().charAt(0).toUpperCase() || "A";
  }

  function paidBookings() {
    return bookings.filter(function (booking) {
      return booking.paymentStatus === "Paid" && String(booking.status || "").toLowerCase() !== "cancelled";
    });
  }

  function renderMetrics() {
    document.getElementById("metric-movies").textContent = String(movies.length);
    document.getElementById("metric-theatres").textContent = String(theatres.length);
    document.getElementById("metric-users").textContent = String(users.length);
    document.getElementById("metric-bookings").textContent = String(bookings.length);
    var revenue = paidBookings().reduce(function (total, booking) {
      return total + Math.max(0, Number(booking.totalAmount) || 0);
    }, 0);
    document.getElementById("metric-revenue").textContent = formatCompactMoney(revenue);
    document.getElementById("metric-revenue").setAttribute("aria-label", formatMoney(revenue));
    document.getElementById("revenue-chart-total").textContent = formatMoney(revenue) + " collected";
  }

  function monthStartOffset(now, offset) {
    return new Date(now.getFullYear(), now.getMonth() + offset, 1);
  }

  function revenueForMonth(year, month) {
    return paidBookings().reduce(function (total, booking) {
      var dateValue = booking.bookedAt || booking.createdAt;
      var date = dateValue ? new Date(dateValue) : null;
      if (!date || Number.isNaN(date.getTime()) || date.getFullYear() !== year || date.getMonth() !== month) {
        return total;
      }
      return total + Math.max(0, Number(booking.totalAmount) || 0);
    }, 0);
  }

  function drawRevenueChart() {
    var canvas = document.getElementById("revenue-chart");
    var error = document.getElementById("revenue-chart-error");
    var context = canvas.getContext("2d");
    if (!context) {
      canvas.hidden = true;
      error.hidden = false;
      return;
    }
    canvas.hidden = false;
    error.hidden = true;

    var bounds = canvas.getBoundingClientRect();
    var width = Math.max(520, bounds.width);
    var height = 220;
    var pixelRatio = Math.max(1, Math.min(2, root.devicePixelRatio || 1));
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    context.scale(pixelRatio, pixelRatio);
    context.clearRect(0, 0, width, height);

    var now = new Date();
    var months = [];
    for (var index = -6; index <= 0; index += 1) {
      var date = monthStartOffset(now, index);
      months.push({
        date: date,
        label: new Intl.DateTimeFormat("en-IN", { month: "short" }).format(date),
        value: revenueForMonth(date.getFullYear(), date.getMonth())
      });
    }

    var left = 54;
    var right = width - 18;
    var top = 18;
    var bottom = height - 38;
    var maxValue = Math.max.apply(Math, months.map(function (item) { return item.value; }));
    var scaleMax = maxValue > 0 ? Math.ceil(maxValue * 1.15 / 1000) * 1000 : 1000;
    var plotHeight = bottom - top;
    var points = months.map(function (month, pointIndex) {
      return {
        x: left + (right - left) * pointIndex / (months.length - 1),
        y: bottom - month.value / scaleMax * plotHeight,
        value: month.value
      };
    });

    context.font = "11px Inter, sans-serif";
    context.textBaseline = "middle";
    for (var line = 0; line <= 3; line += 1) {
      var y = top + plotHeight * line / 3;
      context.beginPath();
      context.setLineDash(line === 3 ? [] : [4, 4]);
      context.strokeStyle = line === 3 ? "#2b3040" : "#2b3040";
      context.moveTo(left, y);
      context.lineTo(right, y);
      context.stroke();
      context.fillStyle = "#a8aec0";
      context.textAlign = "left";
      context.fillText(formatCompactMoney(scaleMax * (3 - line) / 3), 2, y);
    }
    context.setLineDash([]);

    context.beginPath();
    context.moveTo(points[0].x, bottom);
    points.forEach(function (point) { context.lineTo(point.x, point.y); });
    context.lineTo(points[points.length - 1].x, bottom);
    context.closePath();
    var gradient = context.createLinearGradient(0, top, 0, bottom);
    gradient.addColorStop(0, "rgba(200, 35, 51, 0.28)");
    gradient.addColorStop(1, "rgba(200, 35, 51, 0)");
    context.fillStyle = gradient;
    context.fill();

    context.beginPath();
    points.forEach(function (point, pointIndex) {
      if (pointIndex === 0) {
        context.moveTo(point.x, point.y);
      } else {
        context.lineTo(point.x, point.y);
      }
    });
    context.strokeStyle = "#c82333";
    context.lineWidth = 3;
    context.lineJoin = "round";
    context.lineCap = "round";
    context.stroke();

    points.forEach(function (point, pointIndex) {
      context.beginPath();
      context.arc(point.x, point.y, pointIndex === points.length - 1 ? 4.5 : 3.5, 0, Math.PI * 2);
      context.fillStyle = "#ffffff";
      context.fill();
      context.lineWidth = 2;
      context.strokeStyle = "#c82333";
      context.stroke();
      context.fillStyle = pointIndex === points.length - 1 ? "#ffffff" : "#a8aec0";
      context.font = pointIndex === points.length - 1 ? "600 11px Inter, sans-serif" : "11px Inter, sans-serif";
      context.textAlign = "center";
      context.fillText(months[pointIndex].label, point.x, height - 14);
    });
    canvas.setAttribute("aria-label", "Monthly paid revenue: " + months.map(function (month) {
      return month.label + " " + formatMoney(month.value);
    }).join(", "));
  }

  function appendCell(row, className, text) {
    var cell = document.createElement("td");
    if (className) {
      cell.className = className;
    }
    cell.textContent = text == null ? "" : String(text);
    row.appendChild(cell);
    return cell;
  }

  function renderMovies() {
    var body = document.getElementById("movies-tbody");
    var empty = document.getElementById("movies-empty");
    body.replaceChildren();
    movies.slice().sort(function (left, right) {
      return String(left.title || "").localeCompare(String(right.title || ""));
    }).forEach(function (movie) {
      var row = document.createElement("tr");
      var posterCell = document.createElement("td");
      var poster = element("img", "admin-poster-thumb");
      poster.src = movie.poster || "";
      poster.alt = "Poster for " + movie.title;
      poster.loading = "lazy";
      posterCell.appendChild(poster);
      row.appendChild(posterCell);

      var titleCell = appendCell(row, "admin-movie-title", movie.title);
      var subTitle = element("small", "", String(movie.duration || "—") + " min · " + (movie.rating || "Unrated"));
      titleCell.appendChild(subTitle);
      appendCell(row, "", movie.language || "—");
      appendCell(row, "", listValue(movie.genre).join(" · ") || "—");
      var statusCell = document.createElement("td");
      statusCell.appendChild(statusBadge(movie.status || "Unspecified", movieStatusClass(movie.status)));
      row.appendChild(statusCell);

      var actionsCell = document.createElement("td");
      var actions = element("div", "admin-row-actions");
      var edit = element("button", "admin-icon-button", "✎");
      edit.type = "button";
      edit.setAttribute("aria-label", "Edit " + movie.title);
      edit.dataset.editMovie = movie.id;
      var remove = element("button", "admin-icon-button", "×");
      remove.type = "button";
      remove.setAttribute("aria-label", "Delete " + movie.title);
      remove.dataset.deleteMovie = movie.id;
      actions.appendChild(edit);
      actions.appendChild(remove);
      actionsCell.appendChild(actions);
      row.appendChild(actionsCell);
      body.appendChild(row);
    });
    empty.hidden = movies.length !== 0;
  }

  function renderTheatres() {
    var body = document.getElementById("theatres-tbody");
    var empty = document.getElementById("theatres-empty");
    body.replaceChildren();
    theatres.slice().sort(function (left, right) {
      return String(left.name || "").localeCompare(String(right.name || ""));
    }).forEach(function (theatre) {
      var status = theatreStatus(theatre);
      var owner = users.find(function (user) { return user.id === theatre.ownerId; });
      var city = root.CineBookData.cities.find(function (item) { return item.id === theatre.cityId; });
      var row = document.createElement("tr");
      appendCell(row, "admin-movie-title", theatre.name || "Unnamed theatre");
      appendCell(row, "", owner ? owner.name : "—");
      appendCell(row, "", city ? city.name : "—");
      var statusCell = document.createElement("td");
      var statusClass = status === "Approved" ? "is-approved" : status === "Blocked" ? "is-blocked" : "is-pending";
      statusCell.appendChild(statusBadge(status, statusClass));
      row.appendChild(statusCell);
      var actionCell = document.createElement("td");
      var action = element("button", "admin-status-action");
      action.type = "button";
      action.dataset.theatreAction = theatre.id;
      action.dataset.nextStatus = status === "Approved" ? "Blocked" : "Approved";
      action.textContent = status === "Approved" ? "Block" : status === "Blocked" ? "Unblock" : "Approve";
      action.classList.toggle("is-primary", status !== "Approved");
      action.classList.toggle("is-danger", status === "Approved");
      actionCell.appendChild(action);
      row.appendChild(actionCell);
      body.appendChild(row);
    });
    empty.hidden = theatres.length !== 0;
  }

  function renderUsers() {
    var body = document.getElementById("users-tbody");
    var empty = document.getElementById("users-empty");
    body.replaceChildren();
    users.slice().sort(function (left, right) {
      return String(left.name || "").localeCompare(String(right.name || ""));
    }).forEach(function (user) {
      var blocked = isBlocked(user);
      var row = document.createElement("tr");
      appendCell(row, "admin-movie-title", user.name || "Unnamed user");
      appendCell(row, "", user.email || "—");
      appendCell(row, "", String(user.role || "customer").replace(/^\w/, function (first) { return first.toUpperCase(); }));
      var statusCell = document.createElement("td");
      statusCell.appendChild(statusBadge(blocked ? "Blocked" : "Active", blocked ? "is-blocked" : "is-active"));
      row.appendChild(statusCell);
      var actionCell = document.createElement("td");
      var action = element("button", "admin-status-action");
      action.type = "button";
      action.dataset.userAction = user.id;
      action.dataset.blocked = String(!blocked);
      action.textContent = blocked ? "Unblock" : "Block";
      action.classList.toggle("is-danger", !blocked);
      action.classList.toggle("is-primary", blocked);
      if (user.id === currentAdmin.id) {
        action.disabled = true;
        action.title = "You cannot block the signed-in administrator.";
      }
      actionCell.appendChild(action);
      row.appendChild(actionCell);
      body.appendChild(row);
    });
    empty.hidden = users.length !== 0;
  }

  function getBookingDetails(booking) {
    var show = shows.find(function (item) { return item.id === booking.showId; });
    var movieId = booking.movieId || (show && show.movieId);
    var theatreId = booking.theatreId || (show && show.theatreId);
    return {
      show: show,
      movie: movies.find(function (item) { return item.id === movieId; }) || null,
      theatre: theatres.find(function (item) { return item.id === theatreId; }) || null,
      user: users.find(function (item) { return item.id === booking.userId; }) || null
    };
  }

  function updateBookingFilters() {
    var movieSelect = document.getElementById("booking-movie-filter");
    var theatreSelect = document.getElementById("booking-theatre-filter");
    var oldMovie = movieSelect.value;
    var oldTheatre = theatreSelect.value;
    movieSelect.replaceChildren(new Option("All Movies", "all"));
    theatreSelect.replaceChildren(new Option("All Theatres", "all"));
    theatres.slice().sort(function (left, right) { return String(left.name || "").localeCompare(String(right.name || "")); })
      .forEach(function (theatre) {
        theatreSelect.appendChild(new Option(theatre.name || "Unnamed theatre", theatre.id));
      });
    movies.slice().sort(function (left, right) { return String(left.title || "").localeCompare(String(right.title || "")); })
      .forEach(function (movie) {
        movieSelect.appendChild(new Option(movie.title || "Untitled movie", movie.id));
      });
    movieSelect.value = movies.some(function (movie) { return movie.id === oldMovie; }) ? oldMovie : "all";
    theatreSelect.value = theatres.some(function (theatre) { return theatre.id === oldTheatre; }) ? oldTheatre : "all";
  }

  function renderBookings() {
    var body = document.getElementById("all-bookings-tbody");
    var empty = document.getElementById("bookings-empty");
    var query = document.getElementById("booking-search").value.trim().toLocaleLowerCase();
    var dateFilter = document.getElementById("booking-date-filter").value;
    var movieFilter = document.getElementById("booking-movie-filter").value;
    var theatreFilter = document.getElementById("booking-theatre-filter").value;
    body.replaceChildren();
    var filteredBookings = bookings.map(function (booking) {
      return { booking: booking, details: getBookingDetails(booking) };
    }).filter(function (entry) {
      var booking = entry.booking;
      var details = entry.details;
      var bookingDate = booking.bookedAt || booking.createdAt || (details.show && details.show.date) || "";
      var dateKey = localDateKey(String(bookingDate));
      var matchesDate = !dateFilter || dateKey === dateFilter;
      var movieId = booking.movieId || (details.show && details.show.movieId) || "";
      var theatreId = booking.theatreId || (details.show && details.show.theatreId) || "";
      var matchesMovie = movieFilter === "all" || movieId === movieFilter;
      var matchesTheatre = theatreFilter === "all" || theatreId === theatreFilter;
      var searchText = [
        booking.id, booking.reference, booking.status, booking.paymentStatus,
        details.user && details.user.name, details.user && details.user.email,
        details.movie && details.movie.title, details.theatre && details.theatre.name
      ].join(" ").toLocaleLowerCase();
      return matchesDate && matchesMovie && matchesTheatre && (!query || searchText.indexOf(query) !== -1);
    }).sort(function (left, right) {
      return String(right.booking.bookedAt || right.booking.createdAt || "")
        .localeCompare(String(left.booking.bookedAt || left.booking.createdAt || ""));
    });

    filteredBookings.forEach(function (entry) {
      var booking = entry.booking;
      var details = entry.details;
      var row = document.createElement("tr");
      appendCell(row, "admin-booking-ref", booking.reference || booking.id || "—");
      appendCell(row, "", details.user ? details.user.name : "—");
      appendCell(row, "", details.movie ? details.movie.title : "Movie unavailable");
      var theatreLabel = details.theatre
        ? details.theatre.name + (root.CineBookData.cities.find(function (city) {
          return city.id === details.theatre.cityId;
        }) ? ", " + root.CineBookData.cities.find(function (city) {
          return city.id === details.theatre.cityId;
        }).name : "")
        : "Theatre unavailable";
      appendCell(row, "", theatreLabel);
      appendCell(row, "admin-booking-amount", formatMoney(booking.totalAmount));
      appendCell(row, "admin-booking-date", formatDate(booking.bookedAt || booking.createdAt || (details.show && details.show.date)));
      body.appendChild(row);
    });
    empty.hidden = filteredBookings.length !== 0;
  }

  function isPermissionDeniedError(error) {
    if (!error) {
      return false;
    }
    if (error.status === 401 || error.status === 403 || error.code === "42501") {
      return true;
    }
    return /row-level security|permission denied|not authorized|unauthorized|forbidden|jwt/i.test(String(error.message || ""));
  }

  function setMessagesNotice(message, isError) {
    var notice = document.getElementById("messages-notice");
    if (!notice) {
      return;
    }
    notice.textContent = message || "";
    notice.classList.toggle("is-error", Boolean(isError));
    notice.setAttribute("role", isError ? "alert" : "status");
    notice.hidden = !message;
  }

  function messageTimestamp(record) {
    return String(record && (record.created_at || record.createdAt || record.date) || "");
  }

  function renderMessages() {
    var body = document.getElementById("messages-tbody");
    var empty = document.getElementById("messages-empty");
    if (!body || !empty) {
      return;
    }
    body.replaceChildren();
    contactMessages.forEach(function (item) {
      var row = document.createElement("tr");
      var nameCell = appendCell(row, "admin-movie-title", item.name || "Unnamed sender");
      if (item.phone) {
        nameCell.appendChild(element("small", "", item.phone));
      }
      appendCell(row, "", item.email || "—");
      var subjectCell = appendCell(row, "admin-message-subject", item.subject || "(No subject)");
      if (item.message) {
        subjectCell.appendChild(element("small", "admin-message-preview", item.message));
      }
      appendCell(row, "admin-booking-date", formatDate(messageTimestamp(item)));

      var actionsCell = document.createElement("td");
      var actions = element("div", "admin-row-actions");
      var view = element("button", "admin-icon-button", "↗");
      view.type = "button";
      view.setAttribute("aria-label", "View message from " + (item.name || "sender"));
      view.dataset.viewMessage = String(item.id);
      var remove = element("button", "admin-icon-button", "×");
      remove.type = "button";
      remove.setAttribute("aria-label", "Delete message from " + (item.name || "sender"));
      remove.dataset.deleteMessage = String(item.id);
      actions.appendChild(view);
      actions.appendChild(remove);
      actionsCell.appendChild(actions);
      row.appendChild(actionsCell);
      body.appendChild(row);
    });
    empty.hidden = contactMessages.length !== 0 || !document.getElementById("messages-notice").hidden;
  }

  function loadMessages() {
    var refreshBtn = document.getElementById("refresh-messages-btn");
    if (!root.CineBookSupabase || typeof root.CineBookSupabase.select !== "function") {
      contactMessages = [];
      setMessagesNotice("Supabase client is unavailable. Unable to load contact messages.", true);
      renderMessages();
      return;
    }
    if (refreshBtn) {
      refreshBtn.disabled = true;
    }
    setMessagesNotice("Loading contact messages…", false);
    document.getElementById("messages-empty").hidden = true;

    root.CineBookSupabase.select("contact_messages", "select=*")
      .then(function (rows) {
        contactMessages = Array.isArray(rows)
          ? rows.slice().sort(function (left, right) {
            return messageTimestamp(right).localeCompare(messageTimestamp(left));
          })
          : [];
        setMessagesNotice("", false);
        renderMessages();
      })
      .catch(function (error) {
        contactMessages = [];
        if (isPermissionDeniedError(error)) {
          setMessagesNotice("Access denied: only authenticated Supabase admins can read contact messages (blocked by Row Level Security).", true);
        } else {
          setMessagesNotice("Could not load contact messages: " + (error && error.message ? error.message : "Unknown error."), true);
        }
        renderMessages();
      })
      .finally(function () {
        if (refreshBtn) {
          refreshBtn.disabled = false;
        }
      });
  }

  function openMessageDialog(messageId) {
    var record = contactMessages.find(function (item) {
      return String(item.id) === String(messageId);
    });
    if (!record) {
      return;
    }
    var detail = element("div", "admin-message-detail");
    var meta = element("div", "admin-message-meta");
    var fromLine = document.createElement("p");
    fromLine.appendChild(element("strong", "", "From: "));
    fromLine.appendChild(document.createTextNode((record.name || "Unnamed") + " (" + (record.email || "No email") + ")"));
    meta.appendChild(fromLine);
    if (record.phone) {
      var phoneLine = document.createElement("p");
      phoneLine.appendChild(element("strong", "", "Phone: "));
      phoneLine.appendChild(document.createTextNode(record.phone));
      meta.appendChild(phoneLine);
    }
    var dateLine = document.createElement("p");
    dateLine.appendChild(element("strong", "", "Date: "));
    dateLine.appendChild(document.createTextNode(formatDate(messageTimestamp(record))));
    meta.appendChild(dateLine);
    detail.appendChild(meta);
    detail.appendChild(element("p", "admin-message-body", record.message || ""));
    root.CineBookUI.openModal(detail, { title: record.subject || "Contact Message" });
  }

  function requestDeleteMessage(messageId) {
    var record = contactMessages.find(function (item) {
      return String(item.id) === String(messageId);
    });
    if (!record) {
      return;
    }
    if (!root.confirm("Delete message from \"" + (record.name || record.email || "this sender") + "\"?")) {
      return;
    }
    if (!root.CineBookSupabase || typeof root.CineBookSupabase.remove !== "function") {
      root.CineBookUI.showToast("Supabase client is unavailable.", "error");
      return;
    }
    root.CineBookSupabase.remove("contact_messages", record.id)
      .then(function (deleted) {
        if (Array.isArray(deleted) && deleted.length === 0) {
          var denied = new Error("Permission denied by Row Level Security.");
          denied.status = 403;
          throw denied;
        }
        contactMessages = contactMessages.filter(function (item) {
          return String(item.id) !== String(record.id);
        });
        renderMessages();
        root.CineBookUI.showToast("Contact message deleted.", "success");
      })
      .catch(function (error) {
        if (isPermissionDeniedError(error)) {
          var msg = "Permission denied: only authenticated Supabase admins can delete contact messages.";
          setMessagesNotice(msg, true);
          root.CineBookUI.showToast(msg, "error", 5000);
        } else {
          root.CineBookUI.showToast("Could not delete message: " + (error && error.message ? error.message : "Unknown error."), "error", 5000);
        }
      });
  }

  function refreshDashboard() {
    refreshData();
    renderMetrics();
    renderMovies();
    renderTheatres();
    renderUsers();
    updateBookingFilters();
    renderBookings();
    drawRevenueChart();
  }

  function clearMovieErrors() {
    document.getElementById("movie-form-error").hidden = true;
    document.getElementById("poster-error").hidden = true;
    document.querySelectorAll("#movie-form [aria-invalid='true']").forEach(function (input) {
      input.removeAttribute("aria-invalid");
    });
  }

  function showMovieError(message, inputId) {
    var error = document.getElementById("movie-form-error");
    error.textContent = message;
    error.hidden = false;
    if (inputId) {
      var input = document.getElementById(inputId);
      if (input) {
        input.setAttribute("aria-invalid", "true");
        input.focus();
      }
    }
  }

  function showPosterError(message) {
    var error = document.getElementById("poster-error");
    error.textContent = message;
    error.hidden = !message;
  }

  function setPosterPreview(value) {
    var preview = document.getElementById("poster-preview");
    var image = document.getElementById("poster-preview-image");
    if (!value) {
      image.removeAttribute("src");
      preview.hidden = true;
      return;
    }
    image.src = value;
    preview.hidden = false;
  }

  function setPosterProcessing(value) {
    posterProcessing = value;
    document.getElementById("save-movie-btn").disabled = value;
    document.getElementById("movie-poster-file").disabled = value;
    document.getElementById("poster-hint").textContent = value
      ? "Optimizing poster…"
      : "PNG, JPG, or WebP up to 5 MB. Images are optimized before local storage.";
  }

  function optimizePoster(file, token) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error("Could not read this image. Choose it again.")); };
      reader.onload = function () {
        var image = new Image();
        image.onerror = function () { reject(new Error("This image could not be decoded. Choose a valid image.")); };
        image.onload = function () {
          var maxDimension = 1800;
          var ratio = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
          var canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
          canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
          var context = canvas.getContext("2d");
          if (!context) {
            reject(new Error("Poster processing is not supported in this browser."));
            return;
          }
          context.fillStyle = "#181b24";
          context.fillRect(0, 0, canvas.width, canvas.height);
          context.drawImage(image, 0, 0, canvas.width, canvas.height);

          var quality = 0.84;
          var attempts = 0;
          function encode() {
            if (token !== posterProcessingToken) {
              reject(new Error("The poster selection changed. Choose the image again."));
              return;
            }
            var dataUrl;
            try {
              dataUrl = canvas.toDataURL("image/jpeg", quality);
            } catch (error) {
              reject(new Error("Could not prepare this poster: " + error.message));
              return;
            }
            if (dataUrl.length <= maxPosterDataLength) {
              resolve(dataUrl);
              return;
            }
            attempts += 1;
            if (attempts < 5) {
              quality = Math.max(0.45, quality - 0.1);
              encode();
              return;
            }
            if (canvas.width > 700 && canvas.height > 400) {
              var smaller = document.createElement("canvas");
              smaller.width = Math.max(1, Math.round(canvas.width * 0.75));
              smaller.height = Math.max(1, Math.round(canvas.height * 0.75));
              var smallerContext = smaller.getContext("2d");
              if (!smallerContext) {
                reject(new Error("Could not resize the poster. Choose a smaller image."));
                return;
              }
              smallerContext.fillStyle = "#181b24";
              smallerContext.fillRect(0, 0, smaller.width, smaller.height);
              smallerContext.drawImage(canvas, 0, 0, smaller.width, smaller.height);
              canvas = smaller;
              quality = 0.72;
              attempts = 0;
              encode();
              return;
            }
            reject(new Error("This poster is too detailed to store. Choose a smaller image."));
          }
          encode();
        };
        image.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
  }

  function processPoster(file) {
    if (!file) {
      return;
    }
    posterProcessingToken += 1;
    var token = posterProcessingToken;
    showPosterError("");
    if (["image/jpeg", "image/png", "image/webp"].indexOf(file.type) === -1) {
      setPosterProcessing(false);
      showPosterError("Choose a PNG, JPG, or WebP poster.");
      return;
    }
    if (file.size > maxPosterBytes) {
      setPosterProcessing(false);
      showPosterError("The poster must be 5 MB or smaller.");
      return;
    }
    setPosterProcessing(true);
    optimizePoster(file, token).then(function (dataUrl) {
      if (token !== posterProcessingToken) {
        return;
      }
      posterDataUrl = dataUrl;
      setPosterPreview(dataUrl);
      setPosterProcessing(false);
    }).catch(function (error) {
      if (token !== posterProcessingToken) {
        return;
      }
      setPosterProcessing(false);
      showPosterError(error.message);
    });
  }

  function placeholderPoster(title) {
    var safeTitle = String(title || "CineBook").replace(/[&<>"']/g, function (character) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[character];
    });
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 900"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#334155"/><stop offset="1" stop-color="#0f1117"/></linearGradient></defs><rect width="600" height="900" fill="url(#bg)"/><circle cx="460" cy="170" r="115" fill="#c82333" opacity=".3"/><path d="M0 690 600 420v480H0z" fill="#c82333" opacity=".2"/><text x="48" y="730" fill="#fff" font-family="Arial,sans-serif" font-size="46" font-weight="700">' + safeTitle + '</text><text x="50" y="785" fill="#d9dce5" font-family="Arial,sans-serif" font-size="18" letter-spacing="5">CINEBOOK ORIGINAL</text></svg>';
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }

  function clearMovieForm() {
    document.getElementById("movie-form").reset();
    clearMovieErrors();
    document.getElementById("movie-status").value = "Coming Soon";
    document.getElementById("movie-rating").value = "Unrated";
    document.getElementById("movie-release-date").value = new Date().toISOString().slice(0, 10);
    document.getElementById("movie-poster-file").value = "";
    posterDataUrl = "";
    posterProcessingToken += 1;
    setPosterProcessing(false);
    setPosterPreview("");
  }

  function openMovieDialog(movie) {
    clearMovieForm();
    editingMovieId = movie ? movie.id : null;
    document.getElementById("movie-dialog-title").textContent = movie ? "Edit Movie" : "Add New Movie";
    document.getElementById("save-movie-btn").textContent = movie ? "Save Changes" : "Save Movie";
    if (movie) {
      document.getElementById("movie-title").value = movie.title || "";
      document.getElementById("movie-language").value = movie.language || "";
      document.getElementById("movie-genre").value = listValue(movie.genre).join(", ");
      document.getElementById("movie-format").value = listValue(movie.format).join(", ");
      document.getElementById("movie-duration").value = movie.duration || "";
      document.getElementById("movie-release-date").value = movie.releaseDate || "";
      document.getElementById("movie-status").value = movie.status || "Coming Soon";
      document.getElementById("movie-rating").value = movie.rating || "Unrated";
      document.getElementById("movie-synopsis").value = movie.synopsis || "";
      document.getElementById("movie-cast").value = listValue(movie.cast).join(", ");
      document.getElementById("movie-crew").value = crewText(movie.crew);
      document.getElementById("movie-trailer").value = movie.trailer || "";
      posterDataUrl = movie.poster || "";
      setPosterPreview(posterDataUrl);
    }
    document.getElementById("movie-dialog").showModal();
    document.getElementById("movie-title").focus();
  }

  function validateMovieForm() {
    clearMovieErrors();
    var values = {
      title: document.getElementById("movie-title").value.trim(),
      language: document.getElementById("movie-language").value.trim(),
      genre: parseList(document.getElementById("movie-genre").value),
      format: parseList(document.getElementById("movie-format").value),
      duration: Number(document.getElementById("movie-duration").value),
      releaseDate: document.getElementById("movie-release-date").value,
      status: document.getElementById("movie-status").value,
      rating: document.getElementById("movie-rating").value,
      synopsis: document.getElementById("movie-synopsis").value.trim(),
      cast: parseList(document.getElementById("movie-cast").value),
      crew: parseCrew(document.getElementById("movie-crew").value.trim()),
      trailer: document.getElementById("movie-trailer").value.trim()
    };
    var requiredFields = [
      ["title", "Enter a movie title."],
      ["language", "Enter the movie language."],
      ["genre", "Enter at least one genre."],
      ["format", "Enter at least one format."],
      ["duration", "Enter a valid duration from 1 to 600 minutes."],
      ["releaseDate", "Choose a release date."],
      ["synopsis", "Enter a movie synopsis."]
    ];
    var firstInvalid = null;
    for (var index = 0; index < requiredFields.length; index += 1) {
      var field = requiredFields[index][0];
      var invalid = field === "genre" || field === "format"
        ? !values[field].length
        : field === "duration"
          ? !Number.isInteger(values.duration) || values.duration < 1 || values.duration > 600
          : !values[field];
      if (invalid) {
        var inputId = {
          title: "movie-title",
          language: "movie-language",
          genre: "movie-genre",
          format: "movie-format",
          duration: "movie-duration",
          releaseDate: "movie-release-date",
          synopsis: "movie-synopsis"
        }[field];
        showMovieError(requiredFields[index][1], inputId);
        firstInvalid = field;
        break;
      }
    }
    if (firstInvalid) {
      return null;
    }
    var dateParts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(values.releaseDate);
    var parsedDate = dateParts
      ? new Date(Number(dateParts[1]), Number(dateParts[2]) - 1, Number(dateParts[3]), 12)
      : null;
    if (!parsedDate || parsedDate.getFullYear() !== Number(dateParts[1]) ||
        parsedDate.getMonth() !== Number(dateParts[2]) - 1 || parsedDate.getDate() !== Number(dateParts[3])) {
      showMovieError("Choose a valid release date.", "movie-release-date");
      return null;
    }
    if (!["Now Showing", "Coming Soon"].includes(values.status)) {
      showMovieError("Choose a valid movie status.", "movie-status");
      return null;
    }
    if (values.trailer) {
      try {
        var trailerUrl = new URL(values.trailer);
        if (trailerUrl.protocol !== "https:") {
          throw new Error("Trailer links must use HTTPS.");
        }
      } catch (error) {
        showMovieError(error.message === "Trailer links must use HTTPS."
          ? error.message
          : "Enter a valid HTTPS trailer link.", "movie-trailer");
        return null;
      }
    }
    var duplicate = movies.some(function (movie) {
      return movie.id !== editingMovieId && String(movie.title || "").toLocaleLowerCase() === values.title.toLocaleLowerCase();
    });
    if (duplicate) {
      showMovieError("A movie with this title already exists.", "movie-title");
      return null;
    }
    if (posterProcessing) {
      showMovieError("Wait for the poster to finish processing before saving.");
      return null;
    }
    if (!posterDataUrl && document.getElementById("poster-error").textContent) {
      showMovieError("Fix the poster upload issue or choose another image.");
      return null;
    }
    return values;
  }

  function saveMovie(event) {
    event.preventDefault();
    var values = validateMovieForm();
    if (!values) {
      return;
    }
    var existing = editingMovieId
      ? root.CineBookStorage.getById("movies", editingMovieId)
      : null;
    if (editingMovieId && !existing) {
      showMovieError("This movie no longer exists. Refresh the dashboard and try again.");
      return;
    }
    var movie = Object.assign({}, existing || {}, values, {
      id: existing ? existing.id : "movie-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8),
      poster: posterDataUrl || (existing && existing.poster) || placeholderPoster(values.title),
      stills: existing && Array.isArray(existing.stills) ? existing.stills : [],
      reviews: existing && Array.isArray(existing.reviews) ? existing.reviews : []
    });
    try {
      root.CineBookStorage.upsert("movies", movie);
      document.getElementById("movie-dialog").close();
      refreshDashboard();
      root.CineBookUI.showToast(existing ? "Movie details updated." : "Movie added to the catalogue.", "success");
    } catch (error) {
      showMovieError("Could not save this movie: " + error.message);
    }
  }

  function requestDeleteMovie(movieId) {
    var movie = movies.find(function (item) { return item.id === movieId; });
    if (!movie) {
      return;
    }
    var linkedShow = shows.some(function (show) { return show.movieId === movieId; });
    var linkedBooking = bookings.some(function (booking) {
      if (booking.movieId === movieId) {
        return true;
      }
      var show = shows.find(function (item) { return item.id === booking.showId; });
      return Boolean(show && show.movieId === movieId);
    });
    if (linkedShow || linkedBooking) {
      root.CineBookUI.showToast("This movie has scheduled shows or booking history and cannot be deleted.", "error", 5000);
      return;
    }
    if (!root.confirm("Delete \"" + movie.title + "\" from the movie catalogue?")) {
      return;
    }
    try {
      root.CineBookStorage.remove("movies", movieId);
      refreshDashboard();
      root.CineBookUI.showToast("Movie deleted from the catalogue.", "success");
    } catch (error) {
      root.CineBookUI.showToast("Could not delete this movie: " + error.message, "error", 5000);
    }
  }

  function toggleTheatre(theatreId, nextStatus) {
    var theatre = root.CineBookStorage.getById("theatres", theatreId);
    if (!theatre) {
      root.CineBookUI.showToast("This theatre no longer exists. Refresh the dashboard.", "error");
      return;
    }
    try {
      var updated = Object.assign({}, theatre, {
        status: nextStatus,
        blocked: false,
        isBlocked: false,
        blockedByAdmin: false
      });
      if (nextStatus === "Blocked") {
        updated.blocked = true;
      }
      root.CineBookStorage.upsert("theatres", updated);
      refreshDashboard();
      root.CineBookUI.showToast(nextStatus === "Approved"
        ? "Theatre approved and visible to customers."
        : "Theatre blocked and hidden from customers.", "success");
    } catch (error) {
      root.CineBookUI.showToast("Could not update this theatre: " + error.message, "error", 5000);
    }
  }

  function toggleUser(userId, shouldBlock) {
    var user = root.CineBookStorage.getById("users", userId);
    if (!user) {
      root.CineBookUI.showToast("This user no longer exists. Refresh the dashboard.", "error");
      return;
    }
    if (user.id === currentAdmin.id) {
      root.CineBookUI.showToast("You cannot block the signed-in administrator.", "error");
      return;
    }
    try {
      var updated = Object.assign({}, user, {
        blocked: shouldBlock,
        isBlocked: false,
        blockedByAdmin: false,
        status: shouldBlock ? "Blocked" : "Active"
      });
      root.CineBookStorage.upsert("users", updated);
      refreshDashboard();
      root.CineBookUI.showToast(shouldBlock ? "User account blocked." : "User account unblocked.", "success");
    } catch (error) {
      root.CineBookUI.showToast("Could not update this user: " + error.message, "error", 5000);
    }
  }

  function bindEvents() {
    document.getElementById("add-movie-btn").addEventListener("click", function () {
      openMovieDialog(null);
    });
    document.getElementById("movies-tbody").addEventListener("click", function (event) {
      var editButton = event.target.closest("[data-edit-movie]");
      if (editButton) {
        var movie = movies.find(function (item) { return item.id === editButton.dataset.editMovie; });
        if (movie) {
          openMovieDialog(movie);
        }
        return;
      }
      var deleteButton = event.target.closest("[data-delete-movie]");
      if (deleteButton) {
        requestDeleteMovie(deleteButton.dataset.deleteMovie);
      }
    });
    document.getElementById("theatres-tbody").addEventListener("click", function (event) {
      var button = event.target.closest("[data-theatre-action]");
      if (button) {
        toggleTheatre(button.dataset.theatreAction, button.dataset.nextStatus);
      }
    });
    document.getElementById("users-tbody").addEventListener("click", function (event) {
      var button = event.target.closest("[data-user-action]");
      if (button) {
        toggleUser(button.dataset.userAction, button.dataset.blocked === "true");
      }
    });
    document.getElementById("movie-form").addEventListener("submit", saveMovie);
    document.getElementById("movie-form").addEventListener("input", function (event) {
      event.target.removeAttribute("aria-invalid");
      document.getElementById("movie-form-error").hidden = true;
    });
    document.getElementById("movie-form").addEventListener("change", function (event) {
      event.target.removeAttribute("aria-invalid");
      if (event.target.id !== "movie-poster-file") {
        document.getElementById("movie-form-error").hidden = true;
      }
    });
    document.getElementById("movie-poster-file").addEventListener("change", function (event) {
      processPoster(event.target.files && event.target.files[0]);
      event.target.value = "";
    });
    document.getElementById("close-movie-dialog").addEventListener("click", function () {
      document.getElementById("movie-dialog").close();
    });
    document.getElementById("cancel-movie-dialog").addEventListener("click", function () {
      document.getElementById("movie-dialog").close();
    });
    document.getElementById("movie-dialog").addEventListener("click", function (event) {
      if (event.target === event.currentTarget) {
        event.currentTarget.close();
      }
    });
    ["booking-search", "booking-date-filter"].forEach(function (id) {
      document.getElementById(id).addEventListener("input", renderBookings);
    });
    ["booking-movie-filter", "booking-theatre-filter"].forEach(function (id) {
      document.getElementById(id).addEventListener("change", renderBookings);
    });
    document.getElementById("clear-booking-filters").addEventListener("click", function () {
      document.getElementById("booking-search").value = "";
      document.getElementById("booking-date-filter").value = "";
      document.getElementById("booking-movie-filter").value = "all";
      document.getElementById("booking-theatre-filter").value = "all";
      renderBookings();
    });
    document.getElementById("mobile-sidebar-btn").addEventListener("click", function () {
      var nav = document.getElementById("mobile-admin-nav");
      var open = nav.hidden;
      nav.hidden = !open;
      this.setAttribute("aria-expanded", String(open));
    });
    document.querySelectorAll(".admin-mobile-nav a").forEach(function (link) {
      link.addEventListener("click", function () {
        document.getElementById("mobile-admin-nav").hidden = true;
        document.getElementById("mobile-sidebar-btn").setAttribute("aria-expanded", "false");
      });
    });
    document.querySelectorAll(".admin-nav-link").forEach(function (link) {
      link.addEventListener("click", function () {
        document.querySelectorAll(".admin-nav-link").forEach(function (navLink) {
          navLink.classList.toggle("is-active", navLink === link);
          if (navLink === link) {
            navLink.setAttribute("aria-current", "page");
          } else {
            navLink.removeAttribute("aria-current");
          }
        });
      });
    });
    document.querySelectorAll("[data-admin-logout]").forEach(function (button) {
      button.addEventListener("click", function () {
        root.CineBookAuth.logout("index.html");
      });
    });
    var refreshMessagesBtn = document.getElementById("refresh-messages-btn");
    if (refreshMessagesBtn) {
      refreshMessagesBtn.addEventListener("click", loadMessages);
    }
    var messagesBody = document.getElementById("messages-tbody");
    if (messagesBody) {
      messagesBody.addEventListener("click", function (event) {
        var viewButton = event.target.closest("[data-view-message]");
        if (viewButton) {
          openMessageDialog(viewButton.dataset.viewMessage);
          return;
        }
        var deleteButton = event.target.closest("[data-delete-message]");
        if (deleteButton) {
          requestDeleteMessage(deleteButton.dataset.deleteMessage);
        }
      });
    }
    root.addEventListener("resize", drawRevenueChart);
  }

  function initialize() {
    if (!root.CineBookData || !root.CineBookStorage || !root.CineBookAuth || !root.CineBookUI) {
      throw new Error("Load CineBook data, storage, auth, and UI before admin-dashboard.js.");
    }
    var user = root.CineBookAuth.getCurrentUser();
    if (!user) {
      root.CineBookAuth.requireRole("admin", "pages/login.html");
      return;
    }
    if (user.role !== "admin") {
      root.CineBookAuth.requireRole("admin", "index.html");
      return;
    }
    currentAdmin = root.CineBookAuth.requireRole("admin", "index.html");
    if (!currentAdmin) {
      return;
    }
    renderAdminIdentity();
    bindEvents();
    refreshDashboard();
    loadMessages();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize, { once: true });
  } else {
    initialize();
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
