(function (root) {
  "use strict";

  var movie;
  var theatres = [];
  var shows = [];
  var selectedDate;
  var activeTime = "all";
  var activeFormat = "all";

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

  function svgIcon(paths, className) {
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", className);
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    paths.forEach(function (pathData) {
      var path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", pathData);
      svg.appendChild(path);
    });
    return svg;
  }

  function amenityIcon(name) {
    var value = name.toLowerCase();
    if (value.indexOf("park") !== -1) {
      return svgIcon(["M7 20V4h5a5 5 0 1 1 0 10H7"], "theatre-amenity-icon");
    }
    if (value.indexOf("food") !== -1 || value.indexOf("cafe") !== -1) {
      return svgIcon(["M6 4v7m4-7v7M8 11v9M17 3v17M17 3c3 2 3 6 0 8"], "theatre-amenity-icon");
    }
    if (value.indexOf("wheel") !== -1 || value.indexOf("access") !== -1) {
      return svgIcon(["M12 4a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z", "M11 7h3l2 5h4", "M11 7 9 14a5 5 0 1 0 8 4"], "theatre-amenity-icon");
    }
    if (value.indexOf("dolby") !== -1 || value.indexOf("atmos") !== -1) {
      return svgIcon(["M3 10v4h3l5 4V6l-5 4H3Z", "M15 9a5 5 0 0 1 0 6", "M18 6a9 9 0 0 1 0 12"], "theatre-amenity-icon");
    }
    if (value.indexOf("reclin") !== -1) {
      return svgIcon(["M6 4v7c0 2 2 3 4 3h7v6", "M6 11h7a3 3 0 0 1 3 3v2"], "theatre-amenity-icon");
    }
    return svgIcon(["M5 12h14", "M12 5v14"], "theatre-amenity-icon");
  }

  function appUrl(path) {
    return root.CineBookUI.appUrl(path);
  }

  function localDateString(date) {
    return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" +
      String(date.getDate()).padStart(2, "0");
  }

  function dateFromString(value) {
    var parts = value.split("-").map(Number);
    return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0, 0);
  }

  function formatDate(value, options) {
    return new Intl.DateTimeFormat("en-IN", options).format(dateFromString(value));
  }

  function movieReviews() {
    return Array.isArray(movie.reviews) ? movie.reviews.filter(function (review) {
      return review && Number.isFinite(Number(review.rating)) && Number(review.rating) > 0;
    }) : [];
  }

  function averageRating() {
    var reviews = movieReviews();
    return reviews.length
      ? reviews.reduce(function (sum, review) { return sum + Number(review.rating); }, 0) / reviews.length
      : null;
  }

  function movieDuration() {
    var minutes = Number(movie.duration);
    return Number.isFinite(minutes) && minutes > 0
      ? Math.floor(minutes / 60) + "h " + (minutes % 60 ? minutes % 60 + "m" : "")
      : "Duration unavailable";
  }

  function renderMovieHeader() {
    var poster = document.getElementById("selected-movie-poster");
    poster.src = movie.poster || "";
    poster.alt = "Poster for " + movie.title;
    document.getElementById("selected-movie-title").textContent = movie.title;
    var rating = averageRating();
    document.getElementById("selected-movie-rating").textContent = rating === null ? "New" : rating.toFixed(1);
    var meta = document.getElementById("selected-movie-meta");
    meta.textContent = [Array.isArray(movie.genre) ? movie.genre.join(" · ") : movie.genre, movie.language, movieDuration()]
      .filter(Boolean).join(" · ");
    document.getElementById("movie-details-link").href =
      appUrl("pages/movie-details.html") + "?id=" + encodeURIComponent(movie.id);
    document.title = movie.title + " Showtimes — CineBook";
    document.getElementById("selected-movie-band").hidden = false;
  }

  function renderDateStrip() {
    var strip = document.getElementById("date-strip");
    strip.replaceChildren();
    var today = new Date();
    today.setHours(12, 0, 0, 0);
    selectedDate = localDateString(today);
    for (var index = 0; index < 7; index += 1) {
      var date = new Date(today);
      date.setDate(today.getDate() + index);
      var value = localDateString(date);
      var button = element("button", "date-pill" + (index === 0 ? " is-selected" : ""));
      button.type = "button";
      button.dataset.date = value;
      button.setAttribute("aria-pressed", String(index === 0));
      button.setAttribute("aria-label", formatDate(value, {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric"
      }) + (index === 0 ? ", today" : ""));
      button.appendChild(element("span", "date-pill-day", index === 0
        ? "Today"
        : formatDate(value, { weekday: "short" })));
      button.appendChild(element("span", "date-pill-date", formatDate(value, {
        day: "2-digit",
        month: "short"
      })));
      button.addEventListener("click", function () {
        selectedDate = this.dataset.date;
        strip.querySelectorAll(".date-pill").forEach(function (pill) {
          var isSelected = pill === this;
          pill.classList.toggle("is-selected", isSelected);
          pill.setAttribute("aria-pressed", String(isSelected));
        }, this);
        renderTheatres();
      });
      strip.appendChild(button);
    }
  }

  function currentCity() {
    var cityId = root.CineBookStorage.getPreference("city", "chennai");
    return root.CineBookData.cities.find(function (city) { return city.id === cityId; }) ||
      root.CineBookData.cities.find(function (city) { return city.id === "chennai"; }) ||
      root.CineBookData.cities[0];
  }

  function timePeriod(time) {
    var hour = Number(time.split(":")[0]);
    if (hour < 12) {
      return "morning";
    }
    if (hour < 17) {
      return "afternoon";
    }
    if (hour < 21) {
      return "evening";
    }
    return "night";
  }

  function timeLabel(time) {
    var parts = time.split(":").map(Number);
    var hour = parts[0];
    return (hour % 12 || 12) + ":" + String(parts[1]).padStart(2, "0") + (hour < 12 ? " AM" : " PM");
  }

  function showPrice(show) {
    var prices = show.pricesBySeatType;
    if (!prices || typeof prices !== "object") {
      return null;
    }
    var values = Object.keys(prices).map(function (key) { return Number(prices[key]); })
      .filter(function (price) { return Number.isFinite(price) && price >= 0; });
    return values.length ? Math.min.apply(Math, values) : null;
  }

  function priceLabel(price) {
    return price === null
      ? "Price unavailable"
      : "From " + new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 0
      }).format(price);
  }

  function findScreen(theatre, show) {
    return Array.isArray(theatre.screens)
      ? theatre.screens.find(function (screen) { return screen.id === show.screenId; }) || null
      : null;
  }

  function theatreIsAvailable(theatre) {
    return Boolean(theatre && String(theatre.status || "").toLowerCase() === "approved" &&
      theatre.blocked !== true && theatre.isBlocked !== true && theatre.blockedByAdmin !== true);
  }

  function isSoldOut(show, theatre) {
    var screen = findScreen(theatre, show);
    var capacity = screen && Number(screen.capacity) > 0 ? Number(screen.capacity) : Number(theatre.capacity);
    var booked = Array.isArray(show.bookedSeatIds) ? show.bookedSeatIds.length : 0;
    return show.soldOut === true || show.status === "Sold Out" ||
      Number(show.availableSeats) === 0 ||
      (Number.isFinite(capacity) && capacity > 0 && booked >= capacity);
  }

  function isPast(show) {
    if (show.date !== localDateString(new Date())) {
      return false;
    }
    var match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(show.time);
    if (!match) {
      return false;
    }
    var startMinutes = Number(match[1]) * 60 + Number(match[2]);
    var now = new Date();
    return startMinutes <= now.getHours() * 60 + now.getMinutes();
  }

  function showMatchesFilters(show) {
    return (activeTime === "all" || timePeriod(show.time) === activeTime) &&
      (activeFormat === "all" || show.format === activeFormat);
  }

  function getTheatreShows(cityId) {
    var theatresById = Object.create(null);
    theatres.forEach(function (theatre) {
      theatresById[theatre.id] = theatre;
    });
    return shows.filter(function (show) {
      var theatre = theatresById[show.theatreId];
      return show.movieId === movie.id &&
        show.date === selectedDate &&
        showMatchesFilters(show) &&
        theatre &&
        theatreIsAvailable(theatre) &&
        theatre.cityId === cityId;
    }).sort(function (left, right) {
      return left.time.localeCompare(right.time);
    }).reduce(function (groups, show) {
      var group = groups.find(function (item) { return item.theatre.id === show.theatreId; });
      if (!group) {
        var theatre = theatresById[show.theatreId];
        group = { theatre: theatre, shows: [] };
        groups.push(group);
      }
      group.shows.push(show);
      return groups;
    }, []);
  }

  function renderAmenities(target, amenities) {
    if (!Array.isArray(amenities)) {
      return;
    }
    amenities.forEach(function (amenity) {
      if (typeof amenity === "string" && amenity.trim()) {
        var item = element("span", "theatre-amenity");
        item.appendChild(amenityIcon(amenity));
        item.appendChild(element("span", "", amenity));
        target.appendChild(item);
      }
    });
  }

  function createShowtimePill(show, theatre) {
    var soldOut = isSoldOut(show, theatre);
    var past = isPast(show);
    var pill = element("button", "showtime-pill");
    pill.type = "button";
    pill.disabled = soldOut || past;
    pill.setAttribute("aria-label", timeLabel(show.time) + ", " + show.format + ", " +
      (soldOut ? "sold out" : past ? "showtime passed" : priceLabel(showPrice(show))));
    pill.appendChild(element("span", "showtime-pill-time", timeLabel(show.time)));
    var details = (show.format || "Format unavailable") + " · ";
    details += soldOut ? "Sold Out" : past ? "Past showtime" : priceLabel(showPrice(show));
    pill.appendChild(element("span", "showtime-pill-details", details));
    if (!pill.disabled) {
      pill.addEventListener("click", function () {
        continueToShow(show);
      });
    }
    return pill;
  }

  function renderTheatreCard(group) {
    var card = element("article", "theatre-card");
    var info = element("div", "theatre-info");
    info.appendChild(element("h2", "theatre-name", group.theatre.name));
    if (group.theatre.address) {
      var address = element("p", "theatre-address");
      address.appendChild(svgIcon([
        "M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z",
        "M12 10a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z"
      ], "theatre-address-icon"));
      address.appendChild(element("span", "", group.theatre.address));
      info.appendChild(address);
    }
    var amenities = element("div", "theatre-amenities");
    renderAmenities(amenities, group.theatre.amenities);
    if (amenities.childElementCount) {
      info.appendChild(amenities);
    }
    var pills = element("div", "showtime-pills");
    group.shows.forEach(function (show) {
      pills.appendChild(createShowtimePill(show, group.theatre));
    });
    card.appendChild(info);
    card.appendChild(pills);
    return card;
  }

  function renderTheatres() {
    var city = currentCity();
    var groups = getTheatreShows(city ? city.id : "");
    var target = document.getElementById("theatre-showtimes-list");
    target.replaceChildren();
    groups.forEach(function (group) {
      target.appendChild(renderTheatreCard(group));
    });

    var summary = document.getElementById("showtimes-summary");
    summary.replaceChildren();
    summary.appendChild(document.createTextNode("Showing "));
    summary.appendChild(element("strong", "", String(groups.length)));
    summary.appendChild(document.createTextNode(" " + (groups.length === 1 ? "theatre" : "theatres") + " in "));
    summary.appendChild(element("strong", "", city ? city.name : "your city"));
    summary.appendChild(document.createTextNode(" for "));
    summary.appendChild(element("strong", "", formatDate(selectedDate, {
      weekday: "short",
      day: "2-digit",
      month: "short"
    })));
    document.getElementById("showtimes-empty").hidden = groups.length !== 0;
  }

  function updateChipGroup(selector, value) {
    document.querySelectorAll(selector).forEach(function (chip) {
      var selected = chip.dataset.time === value || chip.dataset.format === value;
      chip.classList.toggle("is-selected", selected);
      chip.setAttribute("aria-pressed", String(selected));
    });
  }

  function continueToShow(show) {
    var user = root.CineBookAuth.getCurrentUser();
    var destination = appUrl("pages/seat-selection.html") + "?show=" + encodeURIComponent(show.id);
    if (user) {
      root.location.assign(destination);
      return;
    }
    try {
      root.CineBookStorage.setPreference("booking.pendingShow", show.id);
    } catch (error) {
      root.CineBookUI.showToast("We couldn't save your selected show: " + error.message, "error");
      return;
    }
    root.location.assign(appUrl("pages/login.html") + "?show=" + encodeURIComponent(show.id));
  }

  function initializeFilters() {
    document.querySelectorAll("[data-time]").forEach(function (chip) {
      chip.addEventListener("click", function () {
        activeTime = chip.dataset.time;
        updateChipGroup("[data-time]", activeTime);
        renderTheatres();
      });
    });
    document.querySelectorAll("[data-format]").forEach(function (chip) {
      chip.addEventListener("click", function () {
        activeFormat = chip.dataset.format;
        updateChipGroup("[data-format]", activeFormat);
        renderTheatres();
      });
    });
    document.addEventListener("cinebook:citychange", renderTheatres);
  }

  function initialize() {
    if (!root.CineBookStorage || !root.CineBookData || !root.CineBookAuth || !root.CineBookUI) {
      throw new Error("Load CineBook data, storage, auth, and UI before showtimes.js.");
    }
    var movieId = new URLSearchParams(root.location.search).get("movie");
    movie = movieId ? root.CineBookStorage.getById("movies", movieId) : null;
    if (!movie) {
      document.title = "Movie not found — CineBook";
      document.getElementById("movie-not-found").hidden = false;
      return;
    }

    theatres = root.CineBookStorage.getCollection("theatres");
    shows = root.CineBookStorage.getCollection("shows");
    renderMovieHeader();
    renderDateStrip();
    document.getElementById("showtime-controls").hidden = false;
    document.getElementById("theatres-list").hidden = false;
    initializeFilters();
    renderTheatres();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize, { once: true });
  } else {
    initialize();
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
