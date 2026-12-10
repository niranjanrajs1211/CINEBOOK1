(function (root) {
  "use strict";

  var featuredIds = [
    "movie-midnight-harbour",
    "movie-crimson-skyline",
    "movie-echoes-of-aruvi",
    "movie-neon-monsoon"
  ];
  var featureLabels = ["Featured Premiere", "IMAX 2D · Dolby", "Critics' Pick", "4DX Experience"];
  var slideClasses = ["", "hero-slide--skyline", "hero-slide--aruvi", "hero-slide--monsoon"];
  var currentSlide = 0;
  var autoplayTimer = null;

  function makeElement(tag, className, text) {
    var element = document.createElement(tag);
    if (className) {
      element.className = className;
    }
    if (text !== undefined) {
      element.textContent = text;
    }
    return element;
  }

  function appUrl(path) {
    return root.CineBookUI.appUrl(path);
  }

  function getMovies() {
    if (!root.CineBookStorage || !root.CineBookData) {
      throw new Error("Load CineBook data and storage before home.js.");
    }
    return root.CineBookStorage.getCollection("movies");
  }

  function getShows() {
    return root.CineBookStorage.getCollection("shows");
  }

  function getTheatres() {
    return root.CineBookStorage.getCollection("theatres");
  }

  function startingPrice(movieId) {
    var prices = [];
    var approvedTheatreIds = Object.create(null);
    getTheatres().forEach(function (theatre) {
      var status = String(theatre.status || "").toLowerCase();
      if (status === "approved" && theatre.blocked !== true && theatre.isBlocked !== true &&
          theatre.blockedByAdmin !== true) {
        approvedTheatreIds[theatre.id] = true;
      }
    });
    getShows().filter(function (show) {
      return show.movieId === movieId && approvedTheatreIds[show.theatreId];
    }).forEach(function (show) {
      Object.keys(show.pricesBySeatType || {}).forEach(function (seatType) {
        prices.push(Number(show.pricesBySeatType[seatType]));
      });
    });
    return prices.length ? Math.min.apply(Math, prices) : null;
  }

  function averageRating(movie) {
    var reviews = Array.isArray(movie.reviews) ? movie.reviews : [];
    if (!reviews.length) {
      return "4.6";
    }
    var sum = reviews.reduce(function (total, review) {
      return total + Number(review.rating || 0);
    }, 0);
    return (sum / reviews.length).toFixed(1);
  }

  function durationLabel(duration) {
    var hours = Math.floor(duration / 60);
    var minutes = duration % 60;
    return hours + "h " + (minutes ? minutes + "m" : "");
  }

  function displayDate(date) {
    return new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short" }).format(new Date(date + "T12:00:00"));
  }

  function currentCity() {
    var data = root.CineBookData;
    var selectedId = root.CineBookStorage.getPreference("city", "chennai");
    return data.cities.find(function (city) {
      return city.id === selectedId;
    }) || data.cities[0];
  }

  function setCityLabels() {
    var city = currentCity();
    var theatres = getTheatres().filter(function (theatre) {
      return theatre.cityId === city.id && String(theatre.status || "").toLowerCase() === "approved" &&
        theatre.blocked !== true && theatre.isBlocked !== true && theatre.blockedByAdmin !== true;
    }).length;
    document.querySelectorAll(".city-label").forEach(function (label) {
      label.textContent = city.name;
    });
    document.querySelectorAll(".hero-theatres").forEach(function (label) {
      label.textContent = theatres + " " + (theatres === 1 ? "Theatre" : "Theatres") + " in " + city.name;
    });
  }

  function createHeroSlide(movie, index) {
    var slide = makeElement("article", "hero-slide " + (slideClasses[index] || ""));
    slide.setAttribute("role", "group");
    slide.setAttribute("aria-roledescription", "slide");
    slide.setAttribute("aria-label", (index + 1) + " of " + featuredIds.length);
    slide.dataset.slideIndex = String(index);
    if (index !== 0) {
      slide.hidden = true;
    }

    var copy = makeElement("div", "hero-copy");
    var kickers = makeElement("div", "hero-kickers");
    kickers.appendChild(makeElement("span", "hero-featured", featureLabels[index] || "Featured Movie"));

    var rating = makeElement("span", "hero-rating");
    rating.appendChild(makeElement("span", "hero-rating-star", "★"));
    rating.appendChild(makeElement("span", "", averageRating(movie)));
    kickers.appendChild(rating);

    var price = startingPrice(movie.id);
    if (price !== null) {
      kickers.appendChild(makeElement("span", "hero-price", "Tickets from ₹" + price));
    }

    var title = makeElement(index === 0 ? "h1" : "h2", "hero-title", movie.title);
    var summary = makeElement(
      "p",
      "hero-summary",
      movie.genre.join(" · ") + " · " + movie.language + " · " + durationLabel(movie.duration) + " · " + movie.synopsis
    );
    var actions = makeElement("div", "hero-actions");
    var bookLink = makeElement("a", "button");
    var ticketIcon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    ticketIcon.setAttribute("viewBox", "0 0 24 24");
    ticketIcon.setAttribute("aria-hidden", "true");
    ticketIcon.classList.add("hero-ticket-icon");
    var ticketOutline = document.createElementNS("http://www.w3.org/2000/svg", "path");
    ticketOutline.setAttribute("d", "M4 6.5A1.5 1.5 0 0 1 5.5 5h13A1.5 1.5 0 0 1 20 6.5v2a2.5 2.5 0 0 0 0 5v2a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 15.5v-2a2.5 2.5 0 0 0 0-5v-2Z");
    var ticketPerforation = document.createElementNS("http://www.w3.org/2000/svg", "path");
    ticketPerforation.setAttribute("d", "M13 7.5v1m0 2v1m0 2v1");
    ticketIcon.appendChild(ticketOutline);
    ticketIcon.appendChild(ticketPerforation);
    bookLink.appendChild(ticketIcon);
    bookLink.appendChild(document.createTextNode("Book Tickets"));
    bookLink.href = appUrl("pages/movie-details.html") + "?id=" + encodeURIComponent(movie.id);
    var theatreLabel = makeElement("span", "hero-theatres");
    actions.appendChild(bookLink);
    actions.appendChild(theatreLabel);
    copy.appendChild(kickers);
    copy.appendChild(title);
    copy.appendChild(summary);
    copy.appendChild(actions);
    slide.appendChild(copy);

    var poster = makeElement("img", "hero-art");
    poster.src = movie.poster;
    poster.alt = "";
    poster.setAttribute("aria-hidden", "true");
    slide.appendChild(poster);
    return slide;
  }

  function renderHero(movies) {
    var slidesContainer = document.getElementById("hero-slides");
    var dotsContainer = document.getElementById("hero-dots");
    var featuredMovies = featuredIds.map(function (id) {
      return movies.find(function (item) { return item.id === id; });
    }).filter(Boolean);
    if (!featuredMovies.length) {
      featuredMovies = movies.filter(function (movie) {
        return movie.status === "Now Showing";
      }).slice(0, 4);
    }
    if (!featuredMovies.length) {
      featuredMovies = movies.slice(0, 4);
    }

    slidesContainer.replaceChildren();
    dotsContainer.replaceChildren();
    if (!featuredMovies.length) {
      slidesContainer.appendChild(makeElement("p", "home-empty", "Movie highlights will appear here soon."));
      return;
    }
    featuredMovies.forEach(function (movie, index) {
      slidesContainer.appendChild(createHeroSlide(movie, index));
      var dot = makeElement("button", "hero-dot");
      dot.type = "button";
      dot.dataset.dotIndex = String(index);
      dot.setAttribute("aria-label", "Slide " + (index + 1));
      dot.setAttribute("aria-current", index === 0 ? "true" : "false");
      dot.addEventListener("click", function () {
        showSlide(index);
        restartAutoplay();
      });
      dotsContainer.appendChild(dot);
    });
    setCityLabels();
  }

  function showSlide(index) {
    var slides = Array.from(document.querySelectorAll("#hero-slides > [role='group']"));
    var dots = Array.from(document.querySelectorAll("#hero-dots > button"));
    if (!slides.length) {
      return;
    }
    currentSlide = (index + slides.length) % slides.length;
    slides.forEach(function (slide, position) {
      slide.hidden = position !== currentSlide;
    });
    dots.forEach(function (dot, position) {
      dot.setAttribute("aria-current", position === currentSlide ? "true" : "false");
    });
  }

  function restartAutoplay() {
    root.clearInterval(autoplayTimer);
    if (root.matchMedia("(prefers-reduced-motion: reduce)").matches || document.hidden) {
      return;
    }
    autoplayTimer = root.setInterval(function () {
      showSlide(currentSlide + 1);
    }, 6000);
  }

  function createMovieCard(movie, isComingSoon) {
    var link = makeElement("a", "movie-card");
    link.href = appUrl("pages/movie-details.html") + "?id=" + encodeURIComponent(movie.id);
    link.setAttribute("aria-label", movie.title + (isComingSoon ? ", coming soon" : ", now showing"));

    var poster = makeElement("div", "movie-card-poster");
    var image = makeElement("img");
    image.src = movie.poster;
    image.alt = "";
    image.loading = "lazy";
    image.setAttribute("aria-hidden", "true");
    poster.appendChild(image);
    poster.appendChild(makeElement("span", "movie-poster-shade"));
    poster.appendChild(makeElement("span", "movie-poster-title", movie.title));

    if (isComingSoon) {
      poster.appendChild(makeElement("span", "movie-release", displayDate(movie.releaseDate)));
    } else {
      var rating = makeElement("span", "movie-rating");
      rating.appendChild(makeElement("span", "movie-rating-star", "★"));
      rating.appendChild(makeElement("span", "", averageRating(movie)));
      poster.appendChild(rating);
    }

    var content = makeElement("div", "movie-card-content");
    var details = makeElement("div");
    details.appendChild(makeElement("h3", "movie-card-title", movie.title));
    details.appendChild(makeElement("p", "movie-card-genre", movie.genre.join(" · ")));
    var meta = makeElement("div", "movie-card-meta");
    meta.appendChild(makeElement("span", "", movie.language));
    if (isComingSoon) {
      meta.appendChild(makeElement("span", "movie-card-price", displayDate(movie.releaseDate)));
    } else {
      var price = startingPrice(movie.id);
      meta.appendChild(makeElement("span", "movie-card-price", price === null ? "Showtimes" : "₹" + price));
    }
    content.appendChild(details);
    content.appendChild(meta);
    link.appendChild(poster);
    link.appendChild(content);
    return link;
  }

  function renderMovieRows(movies) {
    var nowShowing = document.getElementById("now-showing-grid");
    var comingSoon = document.getElementById("coming-soon-grid");
    var nowMovies = movies.filter(function (movie) { return movie.status === "Now Showing"; });
    var upcomingMovies = movies.filter(function (movie) { return movie.status === "Coming Soon"; });

    nowShowing.replaceChildren();
    comingSoon.replaceChildren();
    nowMovies.forEach(function (movie) {
      nowShowing.appendChild(createMovieCard(movie, false));
    });
    upcomingMovies.forEach(function (movie) {
      comingSoon.appendChild(createMovieCard(movie, true));
    });

    if (!nowMovies.length) {
      nowShowing.appendChild(makeElement("p", "home-empty", "There are no movies showing right now."));
    }
    if (!upcomingMovies.length) {
      comingSoon.appendChild(makeElement("p", "home-empty", "New premieres will be announced soon."));
    }
  }

  function searchPageUrl(query) {
    return appUrl("pages/movies.html") + "?search=" + encodeURIComponent(query.trim());
  }

  function initSearch() {
    var form = document.querySelector("[data-site-search]");
    var input = document.getElementById("cinebook-search");
    var suggestions = document.getElementById("cinebook-search-suggestions");
    if (!form || !input || !suggestions) {
      return;
    }

    function hideSuggestions() {
      suggestions.hidden = true;
      input.setAttribute("aria-expanded", "false");
    }

    function renderSuggestions() {
      var query = input.value.trim().toLowerCase();
      suggestions.replaceChildren();
      if (!query) {
        hideSuggestions();
        return;
      }
      var matches = getMovies().filter(function (movie) {
        return [movie.title, movie.language].concat(movie.genre).some(function (value) {
          return value.toLowerCase().indexOf(query) !== -1;
        });
      }).slice(0, 5);

      if (!matches.length) {
        suggestions.appendChild(makeElement("div", "search-suggestion search-empty-result", "No matching movies"));
      } else {
        matches.forEach(function (movie) {
          var suggestion = makeElement("a", "search-suggestion");
          suggestion.href = searchPageUrl(movie.title);
          suggestion.setAttribute("role", "option");
          suggestion.setAttribute("aria-selected", "false");
          suggestion.appendChild(makeElement("span", "", movie.title));
          suggestion.appendChild(makeElement("small", "", movie.status));
          suggestions.appendChild(suggestion);
        });
      }
      suggestions.hidden = false;
      input.setAttribute("aria-expanded", "true");
    }

    input.addEventListener("input", renderSuggestions);
    input.addEventListener("focus", renderSuggestions);
    input.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        hideSuggestions();
      }
    });
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var query = input.value.trim();
      if (query) {
        root.location.assign(searchPageUrl(query));
      }
    });
    document.addEventListener("click", function (event) {
      if (!form.contains(event.target)) {
        hideSuggestions();
      }
    });
  }

  function initializeHome() {
    var movies = getMovies();
    renderHero(movies);
    renderMovieRows(movies);
    initSearch();

    document.getElementById("hero-prev").addEventListener("click", function () {
      showSlide(currentSlide - 1);
      restartAutoplay();
    });
    document.getElementById("hero-next").addEventListener("click", function () {
      showSlide(currentSlide + 1);
      restartAutoplay();
    });

    var hero = document.querySelector(".home-hero");
    hero.addEventListener("mouseenter", function () { root.clearInterval(autoplayTimer); });
    hero.addEventListener("mouseleave", restartAutoplay);
    hero.addEventListener("focusin", function () { root.clearInterval(autoplayTimer); });
    hero.addEventListener("focusout", function (event) {
      if (!hero.contains(event.relatedTarget)) {
        restartAutoplay();
      }
    });
    document.addEventListener("visibilitychange", restartAutoplay);
    document.addEventListener("cinebook:citychange", setCityLabels);
    restartAutoplay();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initializeHome, { once: true });
  } else {
    initializeHome();
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
