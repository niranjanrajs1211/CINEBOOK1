(function (root) {
  "use strict";

  var movie;
  var detailsPage;
  var stickyBooking;
  var selectedRating = 0;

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

  function actionIcon(type) {
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "movie-action-icon");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    var path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", type === "ticket"
      ? "M5 5.5h14v4a2.5 2.5 0 0 0 0 5v4H5v-4a2.5 2.5 0 0 0 0-5v-4Z"
      : "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17Z");
    svg.appendChild(path);
    if (type === "ticket") {
      var perforation = document.createElementNS("http://www.w3.org/2000/svg", "path");
      perforation.setAttribute("d", "M9 8v8m6-8v8");
      perforation.setAttribute("stroke-dasharray", "1.5 2");
      svg.appendChild(perforation);
    } else {
      var play = document.createElementNS("http://www.w3.org/2000/svg", "path");
      play.setAttribute("d", "m10 8 6 4-6 4V8Z");
      play.setAttribute("fill", "currentColor");
      play.setAttribute("stroke", "none");
      svg.appendChild(play);
    }
    return svg;
  }

  function setActionContent(target, iconType, label) {
    target.replaceChildren(actionIcon(iconType), element("span", "", label));
  }

  function appUrl(path) {
    return root.CineBookUI.appUrl(path);
  }

  function list(value) {
    if (Array.isArray(value)) {
      return value.filter(function (item) { return typeof item === "string" && item.trim(); });
    }
    return typeof value === "string" && value.trim() ? [value] : [];
  }

  function safeReviews(item) {
    return Array.isArray(item.reviews) ? item.reviews.filter(function (review) {
      return review && Number.isFinite(Number(review.rating)) &&
        Number(review.rating) >= 1 && Number(review.rating) <= 5 &&
        typeof review.comment === "string";
    }) : [];
  }

  function formatDate(value) {
    var date = new Date(value + "T12:00:00");
    if (Number.isNaN(date.getTime())) {
      return "Date unavailable";
    }
    return new Intl.DateTimeFormat("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric"
    }).format(date);
  }

  function formatDuration(minutes) {
    var duration = Number(minutes);
    if (!Number.isFinite(duration) || duration <= 0) {
      return "Duration unavailable";
    }
    var hours = Math.floor(duration / 60);
    var remainder = duration % 60;
    return hours + "h" + (remainder ? " " + remainder + "m" : "");
  }

  function initials(name) {
    return String(name).trim().split(/\s+/).slice(0, 2).map(function (part) {
      return part.charAt(0).toUpperCase();
    }).join("");
  }

  function appendMetadata(target, values) {
    values.forEach(function (value, index) {
      if (index) {
        target.appendChild(element("span", "movie-metadata-separator", "·"));
      }
      target.appendChild(element("span", "movie-metadata-item", value));
    });
  }

  function renderOverview() {
    var genres = list(movie.genre);
    var formats = list(movie.format);
    var reviews = safeReviews(movie);
    var average = reviews.length
      ? reviews.reduce(function (total, review) { return total + Number(review.rating); }, 0) / reviews.length
      : null;
    var backdrop = document.getElementById("movie-backdrop");
    var poster = document.getElementById("movie-poster");
    backdrop.src = movie.poster || "";
    poster.src = movie.poster || "";
    poster.alt = "Poster for " + movie.title;
    document.getElementById("movie-title").textContent = movie.title;
    document.getElementById("movie-status").textContent = movie.status || "Movie";
    document.getElementById("movie-certificate").textContent = movie.rating || "Unrated";
    document.title = movie.title + " — CineBook";

    var ratingContainer = document.getElementById("movie-rating");
    ratingContainer.replaceChildren();
    var ratingPill = element("span", "movie-rating-pill");
    if (average === null) {
      ratingPill.appendChild(element("span", "", "New"));
      ratingPill.appendChild(element("span", "text-muted", "No reviews yet"));
    } else {
      ratingPill.appendChild(element("span", "movie-rating-star", "★"));
      ratingPill.appendChild(element("strong", "", average.toFixed(1) + " / 5"));
      ratingPill.appendChild(element("span", "text-muted", "(" + reviews.length + (reviews.length === 1 ? " review" : " reviews") + ")"));
    }
    ratingContainer.appendChild(ratingPill);
    if (formats.length) {
      var formatList = element("span", "movie-rating-formats");
      formats.forEach(function (format) {
        formatList.appendChild(element("span", "badge", format));
      });
      ratingContainer.appendChild(formatList);
    }

    var genreContainer = document.getElementById("movie-genres");
    genreContainer.replaceChildren();
    genres.forEach(function (genre) {
      genreContainer.appendChild(element("span", "movie-genre-chip", genre));
    });

    var metadata = document.getElementById("movie-metadata");
    metadata.replaceChildren();
    appendMetadata(metadata, [
      movie.language || "Language unavailable",
      formatDuration(movie.duration),
      (movie.status === "Coming Soon" ? "Releasing " : "Released ") + formatDate(movie.releaseDate)
    ]);

    document.getElementById("movie-synopsis").textContent = movie.synopsis || "A synopsis has not been added yet.";
    renderOverviewActions();
    renderStickyBooking();
  }

  function renderOverviewActions() {
    var actions = document.getElementById("movie-overview-actions");
    actions.replaceChildren();
    if (movie.status === "Coming Soon") {
      actions.appendChild(element("span", "movie-release-notice", "Releasing on " + formatDate(movie.releaseDate)));
    } else {
      var book = element("a", "button");
      book.href = appUrl("pages/showtimes.html") + "?movie=" + encodeURIComponent(movie.id);
      setActionContent(book, "ticket", "Book Tickets");
      actions.appendChild(book);
    }
    var trailerLink = element("a", "button movie-trailer-link");
    trailerLink.href = "#trailer";
    setActionContent(trailerLink, "play", "Watch Trailer");
    actions.appendChild(trailerLink);
  }

  function renderStickyBooking() {
    var title = document.getElementById("sticky-movie-title");
    var meta = document.getElementById("sticky-movie-meta");
    var bookButton = document.getElementById("sticky-book-button");
    title.textContent = movie.title;
    setActionContent(bookButton, "ticket", "Book Tickets");
    meta.textContent = formatDuration(movie.duration) + " · " + (movie.language || "Language unavailable");
    document.body.classList.add("has-movie-booking-sticky");
    if (movie.status === "Coming Soon") {
      bookButton.hidden = true;
      meta.textContent = "Releasing on " + formatDate(movie.releaseDate);
      document.querySelector(".movie-booking-copy").classList.add("movie-booking-release");
    } else {
      bookButton.hidden = false;
      bookButton.href = appUrl("pages/showtimes.html") + "?movie=" + encodeURIComponent(movie.id);
      document.querySelector(".movie-booking-copy").classList.remove("movie-booking-release");
    }
  }

  function renderCastAndCrew() {
    var target = document.getElementById("cast-crew-grid");
    target.replaceChildren();
    var entries = [];
    var crew = movie.crew && typeof movie.crew === "object" ? movie.crew : {};
    ["director", "writer", "music"].forEach(function (role) {
      if (typeof crew[role] === "string" && crew[role].trim()) {
        entries.push({ name: crew[role], role: role.charAt(0).toUpperCase() + role.slice(1), crew: true });
      }
    });
    list(movie.cast).forEach(function (name) {
      entries.push({ name: name, role: "Cast", crew: false });
    });
    if (!entries.length) {
      target.appendChild(element("p", "text-muted", "Cast and crew details are not available yet."));
      return;
    }
    entries.forEach(function (entry) {
      var card = element("article", "cast-crew-card" + (entry.crew ? " is-crew" : ""));
      card.appendChild(element("span", "cast-crew-avatar", initials(entry.name)));
      var details = element("div");
      details.appendChild(element("h3", "cast-crew-name", entry.name));
      details.appendChild(element("p", "cast-crew-role", entry.role));
      card.appendChild(details);
      target.appendChild(card);
    });
  }

  function validTrailerUrl(value) {
    if (typeof value !== "string" || !value.trim()) {
      return null;
    }
    try {
      var url = new URL(value);
      if (url.protocol !== "https:") {
        return null;
      }
      var host = url.hostname.toLowerCase();
      if (host === "example.com" || host.endsWith(".example.com")) {
        return null;
      }
      if (host === "youtu.be") {
        var shortId = url.pathname.split("/").filter(Boolean)[0];
        return shortId ? "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(shortId) : url.href;
      }
      if (host === "youtube.com" || host === "www.youtube.com" || host === "m.youtube.com") {
        var videoId = url.searchParams.get("v");
        if (url.pathname.indexOf("/embed/") === 0) {
          return "https://www.youtube-nocookie.com" + url.pathname;
        }
        return videoId ? "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(videoId) : url.href;
      }
      if (host === "vimeo.com" || host === "www.vimeo.com") {
        var vimeoId = url.pathname.split("/").filter(Boolean)[0];
        return vimeoId && /^\d+$/.test(vimeoId)
          ? "https://player.vimeo.com/video/" + vimeoId
          : url.href;
      }
      return url.href;
    } catch (error) {
      return null;
    }
  }

  function renderTrailer() {
    var container = document.getElementById("trailer-frame");
    container.replaceChildren();
    var embedUrl = validTrailerUrl(movie.trailer);
    if (!embedUrl) {
      var placeholder = element("div", "trailer-placeholder");
      placeholder.appendChild(element("strong", "", "Trailer unavailable"));
      placeholder.appendChild(element("p", "", "A trailer has not been added for this movie yet."));
      container.appendChild(placeholder);
      return;
    }
    var frame = element("iframe");
    frame.src = embedUrl;
    frame.title = movie.title + " trailer";
    frame.loading = "lazy";
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    frame.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
    frame.allowFullscreen = true;
    container.appendChild(frame);
  }

  function renderStills() {
    var target = document.getElementById("stills-grid");
    target.replaceChildren();
    var stills = list(movie.stills);
    if (!stills.length) {
      target.appendChild(element("p", "text-muted", "Movie stills are not available yet."));
      return;
    }
    stills.forEach(function (src, index) {
      var button = element("button", "details-still");
      button.type = "button";
      button.setAttribute("aria-label", "View still " + (index + 1) + " from " + movie.title);
      var image = element("img");
      image.src = src;
      image.alt = "Still " + (index + 1) + " from " + movie.title;
      image.loading = "lazy";
      button.appendChild(image);
      button.appendChild(element("span", "", "Still " + String(index + 1).padStart(2, "0")));
      button.addEventListener("click", function () {
        var lightboxImage = element("img", "movie-lightbox-image");
        lightboxImage.src = src;
        lightboxImage.alt = "Still " + (index + 1) + " from " + movie.title;
        root.CineBookUI.openModal(lightboxImage, { title: movie.title + " · Still " + (index + 1) });
        var dialog = document.querySelector("dialog.modal");
        if (dialog) {
          dialog.classList.add("movie-lightbox");
        }
      });
      target.appendChild(button);
    });
  }

  function ratingDistribution(reviews) {
    var counts = [0, 0, 0, 0, 0];
    reviews.forEach(function (review) {
      var bucket = Math.max(1, Math.min(5, Math.round(Number(review.rating))));
      counts[bucket - 1] += 1;
    });
    return counts;
  }

  function renderRatingSummary(reviews) {
    var target = document.getElementById("rating-summary");
    target.replaceChildren();
    var total = reviews.length;
    var average = total
      ? reviews.reduce(function (sum, review) { return sum + Number(review.rating); }, 0) / total
      : 0;
    var score = element("div", "rating-summary-total");
    var scoreCopy = element("div");
    scoreCopy.appendChild(element("div", "rating-summary-score", total ? average.toFixed(1) : "—"));
    scoreCopy.appendChild(element("div", "rating-summary-out-of", "out of 5.0"));
    score.appendChild(scoreCopy);
    var stars = element("div", "rating-summary-stars");
    stars.setAttribute("aria-label", total ? average.toFixed(1) + " out of 5 stars" : "No ratings yet");
    stars.textContent = total ? "★".repeat(Math.round(average)) + "☆".repeat(5 - Math.round(average)) : "☆☆☆☆☆";
    score.appendChild(stars);
    target.appendChild(score);
    target.appendChild(element("p", "rating-summary-count", total
      ? "Based on " + total + (total === 1 ? " review" : " reviews")
      : "No reviews yet"));

    var distribution = element("div", "rating-distribution");
    var counts = ratingDistribution(reviews);
    for (var rating = 5; rating >= 1; rating -= 1) {
      var count = counts[rating - 1];
      var percent = total ? Math.round((count / total) * 100) : 0;
      var row = element("div", "rating-distribution-row");
      row.appendChild(element("span", "", rating + "★"));
      var bar = element("div", "rating-bar");
      var fill = element("div", "rating-bar-fill");
      fill.style.width = percent + "%";
      bar.appendChild(fill);
      row.appendChild(bar);
      row.appendChild(element("span", "rating-percent", percent + "%"));
      distribution.appendChild(row);
    }
    target.appendChild(distribution);
  }

  function renderReviewCard(review) {
    var card = element("article", "review-card card");
    var header = element("div", "review-card-header");
    var author = element("div", "review-author");
    author.appendChild(element("span", "review-avatar", initials(review.author || "CineBook User")));
    var authorDetails = element("div");
    authorDetails.appendChild(element("h3", "review-author-name", review.author || "CineBook User"));
    authorDetails.appendChild(element("p", "review-date", formatDate(review.date || "")));
    author.appendChild(authorDetails);
    header.appendChild(author);
    var rating = element("span", "review-card-rating");
    rating.appendChild(element("span", "", "★"));
    rating.appendChild(element("span", "", Number(review.rating).toFixed(1)));
    header.appendChild(rating);
    card.appendChild(header);
    card.appendChild(element("p", "review-card-comment", review.comment));
    return card;
  }

  function renderReviewAccess() {
    var form = document.getElementById("review-form");
    var note = document.getElementById("review-access-note");
    var user = root.CineBookAuth.getCurrentUser();
    if (user && user.role === "customer") {
      form.hidden = false;
      note.hidden = true;
      return;
    }
    form.hidden = true;
    note.hidden = false;
    note.replaceChildren();
    if (!user) {
      note.appendChild(document.createTextNode("Sign in as a customer to share your review. "));
      var login = element("a", "", "Log in");
      login.href = appUrl("pages/login.html");
      note.appendChild(login);
      return;
    }
    note.textContent = "Reviews can be added by customer accounts.";
  }

  function renderReviews() {
    var reviews = safeReviews(movie);
    var listNode = document.getElementById("review-list");
    listNode.replaceChildren();
    document.getElementById("reviews-count").textContent = reviews.length
      ? "Based on " + reviews.length + (reviews.length === 1 ? " review" : " reviews")
      : "Be the first to review this movie";
    renderRatingSummary(reviews);
    renderReviewAccess();
    reviews.slice().sort(function (left, right) {
      return String(right.date || "").localeCompare(String(left.date || ""));
    }).forEach(function (review) {
      listNode.appendChild(renderReviewCard(review));
    });
    if (!reviews.length) {
      listNode.appendChild(element("p", "reviews-empty", "No reviews yet. Share your thoughts about this movie."));
    }
  }

  function createStarInput(rating) {
    var label = element("label", "review-star-option");
    var input = element("input");
    input.type = "radio";
    input.name = "review-rating";
    input.value = String(rating);
    input.required = true;
    input.setAttribute("aria-label", rating + (rating === 1 ? " star" : " stars"));
    var star = element("span", "", "★");
    label.appendChild(input);
    label.appendChild(star);
    input.addEventListener("change", function () {
      selectedRating = rating;
      document.querySelectorAll(".review-star-option").forEach(function (option, index) {
        option.classList.toggle("is-selected", index < rating);
      });
    });
    return label;
  }

  function initializeReviewForm() {
    var stars = document.getElementById("review-stars");
    for (var rating = 1; rating <= 5; rating += 1) {
      stars.appendChild(createStarInput(rating));
    }
    var form = document.getElementById("review-form");
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var user = root.CineBookAuth.getCurrentUser();
      var comment = document.getElementById("review-comment").value.trim();
      if (!user || user.role !== "customer") {
        renderReviewAccess();
        return;
      }
      if (!selectedRating || !comment) {
        root.CineBookUI.showToast("Choose a star rating and enter a review.", "error");
        return;
      }
      var review = {
        author: user.name,
        userId: user.id,
        rating: selectedRating,
        comment: comment,
        date: new Date().toISOString().slice(0, 10)
      };
      try {
        movie = root.CineBookStorage.update("movies", movie.id, function (currentMovie) {
          var currentReviews = Array.isArray(currentMovie.reviews) ? currentMovie.reviews.slice() : [];
          currentReviews.push(review);
          return Object.assign({}, currentMovie, { reviews: currentReviews });
        });
      } catch (error) {
        root.CineBookUI.showToast("Your review could not be saved: " + error.message, "error");
        return;
      }
      form.reset();
      selectedRating = 0;
      document.querySelectorAll(".review-star-option").forEach(function (option) {
        option.classList.remove("is-selected");
      });
      renderOverview();
      renderReviews();
      root.CineBookUI.showToast("Your review has been added.", "success");
    });
  }

  function initializeStickyBooking() {
    stickyBooking.hidden = false;
  }

  function renderMovie() {
    detailsPage.hidden = false;
    renderOverview();
    renderCastAndCrew();
    renderTrailer();
    renderStills();
    renderReviews();
    initializeStickyBooking();
  }

  function initialize() {
    if (!root.CineBookStorage || !root.CineBookAuth || !root.CineBookUI) {
      throw new Error("Load CineBook storage, auth, and UI before movie-details.js.");
    }
    detailsPage = document.getElementById("movie-details-page");
    stickyBooking = document.getElementById("movie-booking-sticky");
    initializeReviewForm();
    var movieId = new URLSearchParams(root.location.search).get("id");
    movie = movieId ? root.CineBookStorage.getById("movies", movieId) : null;
    if (!movie) {
      document.title = "Movie not found — CineBook";
      document.getElementById("movie-not-found").hidden = false;
      return;
    }
    renderMovie();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize, { once: true });
  } else {
    initialize();
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
