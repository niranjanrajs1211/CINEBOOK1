(function (root) {
  "use strict";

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

  function available(theatre) {
    return Boolean(theatre && String(theatre.status || "").toLowerCase() === "approved" &&
      theatre.blocked !== true && theatre.isBlocked !== true && theatre.blockedByAdmin !== true);
  }

  function currentCity() {
    var cityId = root.CineBookStorage.getPreference("city", "chennai");
    return root.CineBookData.cities.find(function (city) { return city.id === cityId; }) ||
      root.CineBookData.cities[0];
  }

  function dateFromString(value) {
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
    return match
      ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12)
      : null;
  }

  function showIsUpcoming(show, now) {
    var date = dateFromString(show.date);
    var time = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(show.time || "");
    if (!date || !time) {
      return false;
    }
    date.setHours(Number(time[1]), Number(time[2]), 0, 0);
    return date.getTime() > now;
  }

  function formatDateTime(show) {
    var date = dateFromString(show.date);
    var time = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(show.time || "");
    if (!date || !time) {
      return "Date and time unavailable";
    }
    date.setHours(Number(time[1]), Number(time[2]), 0, 0);
    return new Intl.DateTimeFormat("en-IN", {
      weekday: "short",
      day: "2-digit",
      month: "short",
      hour: "numeric",
      minute: "2-digit"
    }).format(date);
  }

  function makeIcon() {
    var wrapper = element("span", "theatre-directory-icon");
    wrapper.setAttribute("aria-hidden", "true");
    wrapper.innerHTML = '<svg viewBox="0 0 24 24" fill="none"><path d="M3 20V8l9-5 9 5v12M7 20v-6h10v6M7 9h.01M12 9h.01M17 9h.01" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"></path></svg>';
    return wrapper;
  }

  function showLink(show, movie) {
    var link = element("a", "theatre-show-link");
    link.href = appUrl("pages/showtimes.html?movie=" + encodeURIComponent(movie.id));
    var copy = element("span", "theatre-show-copy");
    copy.appendChild(element("strong", "", movie.title));
    copy.appendChild(element("span", "", formatDateTime(show) + " · " + (show.format || "Show")));
    link.appendChild(copy);
    link.appendChild(element("span", "theatre-show-arrow", "›"));
    link.setAttribute("aria-label", movie.title + ", " + formatDateTime(show) + ", browse showtimes");
    return link;
  }

  function createCard(theatre, movies, shows) {
    var card = element("article", "theatre-directory-card");
    var heading = element("div", "theatre-directory-title");
    heading.appendChild(makeIcon());
    var copy = element("div", "theatre-directory-copy");
    copy.appendChild(element("h2", "", theatre.name));
    copy.appendChild(element("p", "", theatre.address || "Address unavailable"));
    heading.appendChild(copy);
    card.appendChild(heading);

    var capacity = Array.isArray(theatre.screens)
      ? theatre.screens.reduce(function (sum, screen) { return sum + (Number(screen.capacity) || 0); }, 0)
      : Number(theatre.capacity) || 0;
    var meta = element("div", "theatre-directory-meta");
    var screenCount = Array.isArray(theatre.screens) ? theatre.screens.length : 0;
    meta.appendChild(element("span", "", screenCount + (screenCount === 1 ? " screen" : " screens")));
    if (capacity) {
      meta.appendChild(element("span", "", capacity.toLocaleString("en-IN") + " seats"));
    }
    card.appendChild(meta);

    var amenities = Array.isArray(theatre.amenities) ? theatre.amenities.filter(function (item) {
      return typeof item === "string" && item.trim();
    }).slice(0, 5) : [];
    if (amenities.length) {
      var amenityList = element("div", "theatre-directory-amenities");
      amenities.forEach(function (amenity) {
        amenityList.appendChild(element("span", "", amenity));
      });
      card.appendChild(amenityList);
    }

    var upcomingShows = shows.filter(function (show) {
      var movie = movies.find(function (item) {
        return item.id === show.movieId && String(item.status || "").toLowerCase() === "now showing";
      });
      var screen = Array.isArray(theatre.screens)
        ? theatre.screens.find(function (item) { return item.id === show.screenId; })
        : null;
      var capacity = Number(screen && screen.capacity || theatre.capacity);
      var bookedCount = Array.isArray(show.bookedSeatIds) ? show.bookedSeatIds.length : 0;
      var soldOut = show.soldOut === true || show.status === "Sold Out" ||
        Number(show.availableSeats) === 0 || (capacity > 0 && bookedCount >= capacity);
      return show.theatreId === theatre.id && movie && !soldOut && showIsUpcoming(show, Date.now());
    }).sort(function (left, right) {
      return (left.date + "T" + left.time).localeCompare(right.date + "T" + right.time);
    }).slice(0, 3);
    if (upcomingShows.length) {
      var showSection = element("div", "theatre-directory-shows");
      showSection.appendChild(element("h3", "", "Upcoming showtimes"));
      upcomingShows.forEach(function (show) {
        var movie = movies.find(function (item) {
          return item.id === show.movieId && String(item.status || "").toLowerCase() === "now showing";
        });
        if (movie) {
          showSection.appendChild(showLink(show, movie));
        }
      });
      if (showSection.querySelectorAll(".theatre-show-link").length) {
        card.appendChild(showSection);
      } else {
        card.appendChild(element("p", "theatres-no-shows", "Showtimes will be posted soon."));
      }
    } else {
      card.appendChild(element("p", "theatres-no-shows", "Showtimes will be posted soon."));
    }
    return card;
  }

  function render() {
    var city = currentCity();
    var theatres = root.CineBookStorage.getCollection("theatres").filter(function (theatre) {
      return available(theatre) && theatre.cityId === city.id;
    }).sort(function (left, right) {
      return left.name.localeCompare(right.name);
    });
    var movies = root.CineBookStorage.getCollection("movies");
    var shows = root.CineBookStorage.getCollection("shows");
    var target = document.getElementById("theatre-directory");
    target.replaceChildren();
    theatres.forEach(function (theatre) {
      target.appendChild(createCard(theatre, movies, shows));
    });
    document.getElementById("theatres-city").textContent = city.name;
    document.getElementById("theatres-count").replaceChildren(
      document.createTextNode("Showing "),
      element("strong", "", String(theatres.length)),
      document.createTextNode(" approved " + (theatres.length === 1 ? "theatre" : "theatres"))
    );
    document.getElementById("theatres-empty").hidden = theatres.length > 0;
    target.hidden = theatres.length === 0;
    document.title = "Theatres in " + city.name + " — CineBook";
  }

  function initialize() {
    if (!root.CineBookData || !root.CineBookStorage || !root.CineBookUI) {
      throw new Error("Load CineBook data, storage, and UI before theatres.js.");
    }
    render();
    document.addEventListener("cinebook:citychange", render);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize, { once: true });
  } else {
    initialize();
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
