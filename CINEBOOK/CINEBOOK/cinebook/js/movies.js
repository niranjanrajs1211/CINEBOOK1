(function (root) {
  "use strict";

  var pageSize = 4;
  var currentPage = 1;
  var movies = [];
  var shows = [];
  var bookings = [];
  var showById = Object.create(null);
  var bookingCountByMovie = Object.create(null);
  var sortSelect;
  var searchInput;
  var filterPanel;
  var moviesGrid;
  var emptyState;
  var pagination;
  var resultCount;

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

  function movieRating(movie) {
    var reviews = Array.isArray(movie.reviews) ? movie.reviews : [];
    if (!reviews.length) {
      return null;
    }
    var total = reviews.reduce(function (sum, review) {
      return sum + Number(review.rating || 0);
    }, 0);
    return total / reviews.length;
  }

  function sortMovies(items) {
    var mode = sortSelect.value;
    return items.slice().sort(function (left, right) {
      if (mode === "rating") {
        return (movieRating(right) || -1) - (movieRating(left) || -1) || left.title.localeCompare(right.title);
      }
      if (mode === "release") {
        return right.releaseDate.localeCompare(left.releaseDate) || left.title.localeCompare(right.title);
      }
      if (mode === "title") {
        return left.title.localeCompare(right.title);
      }
      return (bookingCountByMovie[right.id] || 0) - (bookingCountByMovie[left.id] || 0) ||
        (movieRating(right) || 0) - (movieRating(left) || 0) ||
        left.title.localeCompare(right.title);
    });
  }

  function selectedValues(name) {
    return Array.from(document.querySelectorAll('input[name="' + name + '"]:checked')).map(function (input) {
      return input.value;
    });
  }

  function selectedRating() {
    var input = document.querySelector('input[name="rating"]:checked');
    return input ? Number(input.value) : 0;
  }

  function matchingMovies() {
    var languages = selectedValues("language");
    var genres = selectedValues("genre");
    var formats = selectedValues("format");
    var minRating = selectedRating();
    var query = searchInput.value.trim().toLocaleLowerCase();
    var status = new URLSearchParams(root.location.search).get("status");

    return sortMovies(movies.filter(function (movie) {
      var rating = movieRating(movie);
      var matchesLanguage = !languages.length || languages.indexOf(movie.language) !== -1;
      var matchesGenre = !genres.length || movie.genre.some(function (genre) { return genres.indexOf(genre) !== -1; });
      var movieFormats = Array.isArray(movie.format) ? movie.format : [movie.format];
      var matchesFormat = !formats.length || movieFormats.some(function (format) { return formats.indexOf(format) !== -1; });
      var matchesRating = !minRating || (rating !== null && rating >= minRating);
      var matchesQuery = !query || movie.title.toLocaleLowerCase().indexOf(query) !== -1;
      var matchesStatus = !status || (status === "now-showing" && movie.status === "Now Showing") ||
        (status === "coming-soon" && movie.status === "Coming Soon");
      return matchesLanguage && matchesGenre && matchesFormat && matchesRating && matchesQuery && matchesStatus;
    }));
  }

  function releaseLabel(date) {
    return new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short" }).format(new Date(date + "T12:00:00"));
  }

  function durationLabel(duration) {
    var hours = Math.floor(duration / 60);
    var minutes = duration % 60;
    return hours + "h " + (minutes ? minutes + "m" : "");
  }

  function createMovieCard(movie) {
    var card = element("a", "catalog-card");
    card.href = appUrl("pages/movie-details.html") + "?id=" + encodeURIComponent(movie.id);
    card.setAttribute("aria-label", movie.title + ", " + movie.status.toLowerCase());

    var poster = element("div", "catalog-poster");
    var image = element("img");
    image.src = movie.poster;
    image.alt = "Poster for " + movie.title;
    image.loading = "lazy";
    poster.appendChild(image);
    poster.appendChild(element("span", "catalog-poster-shade"));

    var badges = element("div", "catalog-badges");
    var rating = movieRating(movie);
    var ratingBadge = element("span", "catalog-rating");
    if (rating !== null) {
      ratingBadge.appendChild(element("span", "catalog-rating-star", "★"));
      ratingBadge.appendChild(element("span", "", rating.toFixed(1)));
    } else {
      ratingBadge.textContent = "New";
    }
    badges.appendChild(ratingBadge);
    var formats = Array.isArray(movie.format) ? movie.format : [movie.format];
    if (formats.length) {
      badges.appendChild(element("span", "catalog-format", formats.join(" · ")));
    }
    poster.appendChild(badges);
    poster.appendChild(element("span", "catalog-title-on-poster", movie.title));
    poster.appendChild(element("span", "catalog-details-action", "View Details"));

    var content = element("div", "catalog-card-content");
    var details = element("div");
    details.appendChild(element("h2", "", movie.title));
    details.appendChild(element("p", "", movie.genre.join(" · ")));
    var meta = element("div", "catalog-card-meta");
    meta.appendChild(element("span", "", movie.language));
    meta.appendChild(element("span", "", durationLabel(movie.duration)));
    content.appendChild(details);
    content.appendChild(meta);
    card.appendChild(poster);
    card.appendChild(content);
    return card;
  }

  function render() {
    var matched = matchingMovies();
    var pageCount = Math.ceil(matched.length / pageSize);
    currentPage = Math.min(currentPage, Math.max(pageCount, 1));
    var firstIndex = (currentPage - 1) * pageSize;
    var visible = matched.slice(firstIndex, firstIndex + pageSize);
    moviesGrid.replaceChildren();
    visible.forEach(function (movie) {
      moviesGrid.appendChild(createMovieCard(movie));
    });
    resultCount.textContent = String(matched.length);
    emptyState.hidden = matched.length !== 0;
    renderPagination(pageCount);
    updateActiveFilterCount();
  }

  function renderPagination(pageCount) {
    pagination.replaceChildren();
    pagination.hidden = pageCount <= 1;
    if (pageCount <= 1) {
      return;
    }

    function addButton(label, text, page, disabled, isCurrent) {
      var button = element("button", "movies-page-button", text);
      button.type = "button";
      button.setAttribute("aria-label", label);
      if (disabled) {
        button.disabled = true;
      }
      if (isCurrent) {
        button.setAttribute("aria-current", "page");
      }
      button.addEventListener("click", function () {
        currentPage = page;
        render();
      });
      pagination.appendChild(button);
    }

    addButton("Previous page", "‹", Math.max(currentPage - 1, 1), currentPage === 1, false);
    for (var page = 1; page <= pageCount; page += 1) {
      addButton("Page " + page, String(page), page, false, page === currentPage);
    }
    addButton("Next page", "›", Math.min(currentPage + 1, pageCount), currentPage === pageCount, false);
  }

  function updateActiveFilterCount() {
    var count = document.querySelectorAll("#filter-groups input:checked").length;
    var target = document.getElementById("active-filter-count");
    target.textContent = count ? "(" + count + ")" : "";
  }

  function setQueryParameter(name, value) {
    var params = new URLSearchParams(root.location.search);
    if (value) {
      params.set(name, value);
    } else {
      params.delete(name);
    }
    var query = params.toString();
    root.history.replaceState(null, "", root.location.pathname + (query ? "?" + query : ""));
  }

  function buildFilterGroup(name, label, values, isRadio) {
    var group = element("fieldset", "filter-group");
    var legend = element("legend", "", label);
    group.appendChild(legend);
    values.forEach(function (item, index) {
      var option = element("label", "filter-option");
      var input = element("input");
      input.type = isRadio ? "radio" : "checkbox";
      input.name = name;
      input.value = String(item.value);
      input.id = "filter-" + name + "-" + index;
      input.addEventListener("change", function () {
        currentPage = 1;
        render();
      });
      option.appendChild(input);
      option.appendChild(element("span", "", item.label));
      group.appendChild(option);
    });
    return group;
  }

  function renderFilters() {
    var groups = document.getElementById("filter-groups");
    var languages = Array.from(new Set(movies.map(function (movie) { return movie.language; }))).sort();
    var genres = Array.from(new Set(movies.reduce(function (all, movie) {
      return all.concat(movie.genre);
    }, []))).sort();
    var formats = Array.from(new Set(movies.reduce(function (all, movie) {
      return all.concat(Array.isArray(movie.format) ? movie.format : [movie.format]);
    }, []))).sort();
    var definitions = [
      { name: "language", label: "Language", values: languages.map(function (value) { return { value: value, label: value }; }) },
      { name: "genre", label: "Genre", values: genres.map(function (value) { return { value: value, label: value }; }) },
      { name: "format", label: "Format", values: formats.map(function (value) { return { value: value, label: value }; }) },
      {
        name: "rating",
        label: "Rating",
        radio: true,
        values: [
          { value: 3, label: "3+ Stars" },
          { value: 4, label: "4+ Stars" },
          { value: 4.5, label: "4.5+ Stars" }
        ]
      }
    ];
    groups.replaceChildren();
    definitions.forEach(function (definition) {
      groups.appendChild(buildFilterGroup(definition.name, definition.label, definition.values, definition.radio));
    });
  }

  function initializeSearch() {
    var form = document.querySelector("[data-site-search]");
    searchInput = document.getElementById("cinebook-search");
    if (!form || !searchInput) {
      return;
    }
    var params = new URLSearchParams(root.location.search);
    searchInput.value = params.get("search") || "";
    searchInput.addEventListener("input", function () {
      currentPage = 1;
      setQueryParameter("search", searchInput.value.trim());
      render();
    });
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      currentPage = 1;
      setQueryParameter("search", searchInput.value.trim());
      render();
    });
  }

  function clearFilters() {
    document.querySelectorAll("#filter-groups input").forEach(function (input) {
      input.checked = false;
    });
    searchInput.value = "";
    sortSelect.value = "popularity";
    currentPage = 1;
    var params = new URLSearchParams(root.location.search);
    params.delete("search");
    params.delete("status");
    var query = params.toString();
    root.history.replaceState(null, "", root.location.pathname + (query ? "?" + query : ""));
    render();
  }

  function initialize() {
    if (!root.CineBookStorage || !root.CineBookData) {
      throw new Error("Load CineBook data and storage before movies.js.");
    }
    movies = root.CineBookStorage.getCollection("movies");
    shows = root.CineBookStorage.getCollection("shows");
    bookings = root.CineBookStorage.getCollection("bookings");
    sortSelect = document.getElementById("sort-select");
    filterPanel = document.getElementById("filter-panel");
    moviesGrid = document.getElementById("movies-grid");
    emptyState = document.getElementById("empty-state");
    pagination = document.getElementById("movies-pagination");
    resultCount = document.getElementById("result-count");

    shows.forEach(function (show) {
      showById[show.id] = show;
    });
    bookings.forEach(function (booking) {
      var show = showById[booking.showId];
      if (show) {
        bookingCountByMovie[show.movieId] = (bookingCountByMovie[show.movieId] || 0) + 1;
      }
    });

    renderFilters();
    initializeSearch();
    filterPanel.open = root.matchMedia("(min-width: 821px)").matches;
    sortSelect.addEventListener("change", function () {
      currentPage = 1;
      render();
    });
    document.getElementById("clear-filters").addEventListener("click", clearFilters);
    document.getElementById("empty-reset").addEventListener("click", clearFilters);
    document.addEventListener("cinebook:citychange", function () {
      document.querySelectorAll(".city-label").forEach(function (label) {
        var city = root.CineBookData.cities.find(function (item) {
          return item.id === root.CineBookStorage.getPreference("city", "chennai");
        });
        label.textContent = city ? city.name : "Chennai";
      });
    });
    render();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize, { once: true });
  } else {
    initialize();
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
