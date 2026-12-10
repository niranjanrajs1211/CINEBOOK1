(function (root) {
  "use strict";

  var booking;
  var show;
  var movie;
  var theatre;
  var screen;
  var qrMatrix;

  function appUrl(path) {
    return root.CineBookUI.appUrl(path);
  }

  function formatMoney(amount) {
    var value = Number(amount);
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0
    }).format(Number.isFinite(value) ? value : 0);
  }

  function formatDate(value) {
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
    if (!match) {
      return value || "Date unavailable";
    }
    return new Intl.DateTimeFormat("en-IN", {
      weekday: "short",
      day: "2-digit",
      month: "short"
    }).format(new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12));
  }

  function formatTime(value) {
    var match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value || "");
    if (!match) {
      return value || "Time unavailable";
    }
    var hour = Number(match[1]);
    return (hour % 12 || 12) + ":" + match[2] + (hour < 12 ? " AM" : " PM");
  }

  function dateFromTimestamp(value) {
    var date = new Date(value);
    return Number.isNaN(date.getTime())
      ? ""
      : new Intl.DateTimeFormat("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
      }).format(date);
  }

  function showUnavailable(title, message) {
    document.getElementById("confirmation-status").hidden = true;
    document.getElementById("ticket-card").hidden = true;
    document.getElementById("ticket-actions").hidden = true;
    document.getElementById("unavailable-title").textContent = title;
    document.getElementById("unavailable-message").textContent = message;
    document.getElementById("confirmation-unavailable").hidden = false;
  }

  function buildQrMatrix(value) {
    var size = 21;
    var matrix = Array.from({ length: size }, function () {
      return Array(size).fill(false);
    });
    var reserved = Array.from({ length: size }, function () {
      return Array(size).fill(false);
    });

    function finder(startX, startY) {
      for (var y = 0; y < 7; y += 1) {
        for (var x = 0; x < 7; x += 1) {
          var edge = x === 0 || y === 0 || x === 6 || y === 6;
          var center = x >= 2 && x <= 4 && y >= 2 && y <= 4;
          matrix[startY + y][startX + x] = edge || center;
          reserved[startY + y][startX + x] = true;
        }
      }
      for (var clearY = -1; clearY <= 7; clearY += 1) {
        for (var clearX = -1; clearX <= 7; clearX += 1) {
          var targetX = startX + clearX;
          var targetY = startY + clearY;
          if (targetX >= 0 && targetY >= 0 && targetX < size && targetY < size) {
            reserved[targetY][targetX] = true;
          }
        }
      }
    }

    finder(0, 0);
    finder(size - 7, 0);
    finder(0, size - 7);
    var seed = 2166136261;
    for (var charIndex = 0; charIndex < value.length; charIndex += 1) {
      seed ^= value.charCodeAt(charIndex);
      seed = Math.imul(seed, 16777619) >>> 0;
    }
    for (var row = 0; row < size; row += 1) {
      for (var column = 0; column < size; column += 1) {
        if (reserved[row][column]) {
          continue;
        }
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        matrix[row][column] = (seed >>> 28) % 2 === 1;
      }
    }
    return matrix;
  }

  function renderQr(value) {
    var svg = document.getElementById("ticket-qr");
    var namespace = "http://www.w3.org/2000/svg";
    var background = document.createElementNS(namespace, "rect");
    background.setAttribute("width", "29");
    background.setAttribute("height", "29");
    background.setAttribute("fill", "#ffffff");
    svg.replaceChildren(background);
    qrMatrix = buildQrMatrix(value);
    qrMatrix.forEach(function (row, y) {
      row.forEach(function (isDark, x) {
        if (!isDark) {
          return;
        }
        var cell = document.createElementNS(namespace, "rect");
        cell.setAttribute("x", String(x + 4));
        cell.setAttribute("y", String(y + 4));
        cell.setAttribute("width", "1");
        cell.setAttribute("height", "1");
        cell.setAttribute("fill", "#10131a");
        svg.appendChild(cell);
      });
    });
    svg.setAttribute("aria-label", "QR-style ticket code for booking " + value);
  }

  function renderTicket(user) {
    var reference = booking.reference || booking.id;
    var seats = Array.isArray(booking.seats) ? booking.seats : [];
    var screenName = screen ? screen.name : booking.screenName || "Screen";
    var theatreDetails = theatre.name + (theatre.address ? " · " + theatre.address : "");
    var movieMeta = [movie.language, Array.isArray(movie.genre) ? movie.genre.join(", ") : movie.genre]
      .filter(Boolean).join(" · ");

    document.title = "Booking Confirmed — " + movie.title + " | CineBook";
    document.getElementById("confirmation-status").hidden = false;
    document.getElementById("ticket-card").hidden = false;
    document.getElementById("ticket-actions").hidden = false;
    document.getElementById("booking-reference").textContent = reference;
    document.getElementById("stub-booking-reference").textContent = reference;
    document.getElementById("ticket-poster").src = movie.poster || "";
    document.getElementById("ticket-poster").alt = "Poster for " + movie.title;
    document.getElementById("ticket-movie-title").textContent = movie.title;
    document.getElementById("ticket-format").textContent = show.format || "2D";
    document.getElementById("ticket-movie-meta").textContent = movieMeta ||
      (Number(movie.duration) ? Math.floor(Number(movie.duration) / 60) + "h " + Number(movie.duration) % 60 + "m" : "");
    document.getElementById("ticket-theatre-name").textContent = theatreDetails;
    document.getElementById("ticket-screen").textContent = screenName +
      (Array.isArray(theatre.amenities) && theatre.amenities.length ? " · " + theatre.amenities.slice(0, 2).join(" · ") : "");
    document.getElementById("ticket-date").textContent = formatDate(booking.date || show.date);
    document.getElementById("ticket-time").textContent = formatTime(booking.time || show.time);
    document.getElementById("ticket-seats").textContent = seats.length ? seats.join(", ") : "Not available";
    document.getElementById("ticket-amount").textContent = formatMoney(booking.totalAmount);
    document.getElementById("ticket-payment-status").textContent = booking.paymentStatus || "Paid";
    document.getElementById("ticket-booked-at").textContent = booking.bookedAt
      ? "Booked " + dateFromTimestamp(booking.bookedAt)
      : "Ticket holder: " + user.name;
    renderQr(reference);
    document.getElementById("download-ticket").addEventListener("click", downloadTicket);
    document.getElementById("print-ticket").addEventListener("click", function () {
      root.print();
    });
  }

  function escapeXml(value) {
    return String(value).replace(/[&<>"']/g, function (character) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&apos;"
      }[character];
    });
  }

  function wrapText(value, limit) {
    var words = String(value).split(/\s+/);
    var lines = [];
    var current = "";
    words.forEach(function (word) {
      var next = current ? current + " " + word : word;
      if (next.length > limit && current) {
        lines.push(current);
        current = word;
      } else {
        current = next;
      }
    });
    if (current) {
      lines.push(current);
    }
    return lines;
  }

  function svgText(lines, x, startY, className, step) {
    return lines.map(function (line, index) {
      return '<text class="' + className + '" x="' + x + '" y="' + (startY + index * step) + '">' +
        escapeXml(line) + "</text>";
    }).join("");
  }

  function createDownloadSvg() {
    var reference = booking.reference || booking.id;
    var seats = Array.isArray(booking.seats) ? booking.seats.join(", ") : "";
    var screenName = screen ? screen.name : booking.screenName || "Screen";
    var theatreName = theatre.name + (theatre.address ? " · " + theatre.address : "");
    var theatreLines = wrapText(theatreName, 48);
    var matrix = qrMatrix || buildQrMatrix(reference);
    var modules = [];
    matrix.forEach(function (row, y) {
      row.forEach(function (isDark, x) {
        if (isDark) {
          modules.push('<rect x="' + (x + 4) + '" y="' + (y + 4) + '" width="1" height="1" fill="#111827"/>');
        }
      });
    });
    return '<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="560" viewBox="0 0 1000 560">' +
      '<rect width="1000" height="560" rx="22" fill="#181b24"/>' +
      '<rect x="0" y="0" width="14" height="560" rx="7" fill="#c82333"/>' +
      '<text x="54" y="60" class="brand">CineBook</text>' +
      '<text x="54" y="98" class="title">Booking Confirmed</text>' +
      '<text x="54" y="132" class="muted">Booking ID</text>' +
      '<text x="150" y="132" class="reference">' + escapeXml(reference) + "</text>" +
      '<line x1="54" y1="160" x2="946" y2="160" stroke="#3e455b"/>' +
      '<text x="54" y="207" class="movie">' + escapeXml(movie.title) + " (" + escapeXml(show.format || "2D") + ")</text>" +
      svgText(theatreLines, 54, 247, "detail", 25) +
      '<text x="54" y="' + (274 + theatreLines.length * 25) + '" class="detail">' +
      escapeXml(screenName) + "</text>" +
      '<text x="54" y="356" class="label">DATE &amp; TIME</text>' +
      '<text x="54" y="386" class="detail">' + escapeXml(formatDate(booking.date || show.date)) +
      " · " + escapeXml(formatTime(booking.time || show.time)) + "</text>" +
      '<text x="54" y="434" class="label">SEATS</text>' +
      '<text x="54" y="464" class="detail">' + escapeXml(seats) + "</text>" +
      '<text x="54" y="512" class="label">AMOUNT PAID</text>' +
      '<text x="205" y="512" class="amount">' + escapeXml(formatMoney(booking.totalAmount)) + "</text>" +
      '<line x1="700" y1="32" x2="700" y2="528" stroke="#3e455b" stroke-dasharray="8 8"/>' +
      '<rect x="744" y="150" width="212" height="212" rx="12" fill="#fff"/>' +
      '<svg x="756" y="162" width="188" height="188" viewBox="0 0 29 29">' +
      '<rect width="29" height="29" fill="#fff"/>' + modules.join("") + "</svg>" +
      '<text x="850" y="402" class="reference" text-anchor="middle">' + escapeXml(reference) + "</text>" +
      '<text x="850" y="430" class="muted" text-anchor="middle">QR-style demo ticket</text>' +
      '<text x="850" y="456" class="muted" text-anchor="middle">Show at theatre entrance</text>' +
      '<style>.brand{font:600 24px Arial,sans-serif;fill:#fff}.title{font:600 28px Arial,sans-serif;fill:#fff}' +
      '.movie{font:600 23px Arial,sans-serif;fill:#fff}.reference{font:600 16px Arial,sans-serif;fill:#ffafb7}' +
      '.detail{font:16px Arial,sans-serif;fill:#e2e8f0}.label{font:600 12px Arial,sans-serif;letter-spacing:1.5px;fill:#a8aec0}' +
      '.muted{font:13px Arial,sans-serif;fill:#a8aec0}.amount{font:600 20px Arial,sans-serif;fill:#fff}</style></svg>';
  }

  function showActionMessage(message, isError) {
    var status = document.getElementById("action-status");
    status.textContent = message;
    status.classList.toggle("is-error", Boolean(isError));
    status.hidden = false;
  }

  function downloadTicket() {
    try {
      var blob = new Blob([createDownloadSvg()], { type: "image/svg+xml;charset=utf-8" });
      var url = root.URL.createObjectURL(blob);
      var link = document.createElement("a");
      link.href = url;
      link.download = "cinebook-ticket-" + (booking.reference || booking.id) + ".svg";
      document.body.appendChild(link);
      link.click();
      link.remove();
      root.setTimeout(function () { root.URL.revokeObjectURL(url); }, 1000);
      showActionMessage("Ticket image downloaded. You can also print the ticket or save it as PDF.", false);
    } catch (error) {
      showActionMessage("Ticket download failed: " + error.message, true);
    }
  }

  function initialize() {
    if (!root.CineBookData || !root.CineBookStorage || !root.CineBookAuth || !root.CineBookUI) {
      throw new Error("Load CineBook data, storage, auth, and UI before confirmation.js.");
    }
    var bookingId = new URLSearchParams(root.location.search).get("booking") ||
      new URLSearchParams(root.location.search).get("id");
    var user = root.CineBookAuth.requireRole("customer",
      "pages/login.html?return=confirmation&booking=" + encodeURIComponent(bookingId || ""));
    if (!user) {
      return;
    }
    if (!bookingId) {
      showUnavailable("Booking ID missing", "Open your booking confirmation from the ticket link or My Bookings.");
      return;
    }
    booking = root.CineBookStorage.getById("bookings", bookingId);
    if (!booking) {
      showUnavailable("Booking not found", "This booking ID doesn't match a saved CineBook ticket.");
      return;
    }
    if (booking.userId !== user.id) {
      showUnavailable("Ticket unavailable", "You can only view tickets belonging to your CineBook account.");
      return;
    }
    show = booking.showId ? root.CineBookStorage.getById("shows", booking.showId) : null;
    movie = root.CineBookStorage.getById("movies", booking.movieId || (show && show.movieId));
    theatre = root.CineBookStorage.getById("theatres", booking.theatreId || (show && show.theatreId));
    if (!movie || !theatre) {
      showUnavailable("Ticket details unavailable", "Some details for this booking are no longer available.");
      return;
    }
    if (!show) {
      show = {
        date: booking.date || "",
        time: booking.time || "",
        format: booking.format || "",
        screenId: booking.screenId || ""
      };
    }
    screen = Array.isArray(theatre.screens)
      ? theatre.screens.find(function (item) { return item.id === show.screenId; }) || null
      : null;
    renderTicket(user);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize, { once: true });
  } else {
    initialize();
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
