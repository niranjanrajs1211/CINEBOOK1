(function (root) {
  "use strict";

  var currentUser;
  var ownedTheatres = [];
  var selectedTheatre = null;
  var savedTheatre = null;
  var draftTheatre = null;
  var draftImage = "";
  var isDirty = false;
  var editingScreenId = null;
  var removingScreenId = null;
  var maxImageBytes = 5 * 1024 * 1024;
  var maxImageDataUrlLength = 3200000;
  var amenityOptions = [
    "Parking",
    "Food court",
    "Wheelchair access",
    "Accessible seating",
    "Dolby Atmos",
    "Recliner seats",
    "Air conditioning",
    "Cafe"
  ];

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (character) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character];
    });
  }

  function setDirty() {
    isDirty = true;
    document.getElementById("profile-save-status").hidden = true;
    updateCover();
  }

  function isBlocked(theatre) {
    var status = String(theatre && theatre.status || "").toLowerCase();
    return Boolean(theatre && (theatre.blocked === true || theatre.isBlocked === true ||
      theatre.blockedByAdmin === true || status.indexOf("block") !== -1));
  }

  function statusLabel(theatre) {
    if (isBlocked(theatre)) {
      return "Blocked";
    }
    return String(theatre && theatre.status || "").toLowerCase() === "approved"
      ? "Active Listing"
      : "Pending Approval";
  }

  function updateStatusBadge() {
    var status = statusLabel(selectedTheatre);
    var badge = document.getElementById("profile-status");
    var bannerBadge = document.getElementById("banner-status");
    var blocked = status === "Blocked";
    var pending = status === "Pending Approval";
    [badge, bannerBadge].forEach(function (item) {
      item.classList.toggle("is-blocked", blocked);
      item.classList.toggle("is-pending", pending);
    });
    badge.lastChild.textContent = status;
    bannerBadge.textContent = status;
    document.getElementById("cover-kicker").textContent = blocked
      ? "Theatre listing restricted"
      : pending
        ? "Theatre partner application"
        : "Verified Multiplex Partner";
  }

  function formatCapacity(value) {
    return new Intl.NumberFormat("en-IN").format(Number(value) || 0);
  }

  function renderCitySelect(selectedCityId) {
    var select = document.getElementById("theatre-city");
    select.innerHTML = root.CineBookData.cities.map(function (city) {
      return '<option value="' + escapeHtml(city.id) + '">' + escapeHtml(city.name) + '</option>';
    }).join("");
    select.value = selectedCityId || "";
  }

  function renderTheatrePicker() {
    var select = document.getElementById("theatre-select");
    select.innerHTML = ownedTheatres.map(function (theatre) {
      var city = root.CineBookData.cities.find(function (item) { return item.id === theatre.cityId; });
      return '<option value="' + escapeHtml(theatre.id) + '">' +
        escapeHtml(theatre.name + (city ? " · " + city.name : "")) + '</option>';
    }).join("");
    select.disabled = ownedTheatres.length < 2;
    select.value = selectedTheatre ? selectedTheatre.id : "";
  }

  function updateCover() {
    var name = document.getElementById("theatre-name").value.trim() || "Theatre Name";
    var cityId = document.getElementById("theatre-city").value;
    var city = root.CineBookData.cities.find(function (item) { return item.id === cityId; });
    var screens = draftTheatre && Array.isArray(draftTheatre.screens) ? draftTheatre.screens : [];
    var capacity = screens.reduce(function (sum, screen) {
      return sum + (Number(screen.capacity) || 0);
    }, 0);
    document.getElementById("banner-theatre-name").textContent = name;
    document.getElementById("banner-theatre-meta").textContent =
      (city ? city.name : "City not selected") + " · " + screens.length + " " +
      (screens.length === 1 ? "screen" : "screens") + " · " +
      formatCapacity(capacity) + " total seats";
    var image = document.getElementById("theatre-image-preview");
    image.hidden = !draftImage;
    if (draftImage) {
      image.src = draftImage;
    } else {
      image.removeAttribute("src");
    }
  }

  function setProfileField(id, value) {
    document.getElementById(id).value = value == null ? "" : String(value);
  }

  function loadSavedProfile() {
    var latest = root.CineBookStorage.getById("theatres", selectedTheatre.id);
    if (!latest || latest.ownerId !== currentUser.id) {
      throw new Error("This theatre is no longer assigned to your account.");
    }
    selectedTheatre = latest;
    savedTheatre = clone(latest);
    draftTheatre = clone(latest);
    draftImage = latest.imageDataUrl || "";
    setProfileField("theatre-name", latest.name);
    setProfileField("theatre-description", latest.description);
    setProfileField("theatre-address", latest.address);
    setProfileField("theatre-phone", latest.contactNumber || latest.phone);
    setProfileField("theatre-email", latest.contactEmail || latest.email);
    renderCitySelect(latest.cityId);
    renderScreenTable();
    renderAmenities(Array.isArray(latest.amenities) ? latest.amenities : []);
    document.getElementById("theatre-image-input").value = "";
    document.getElementById("upload-error").hidden = true;
    document.getElementById("remove-photo-btn").hidden = !draftImage;
    document.getElementById("profile-save-status").hidden = true;
    isDirty = false;
    updateCover();
    updateStatusBadge();
  }

  function renderOwnerHeader() {
    document.getElementById("welcome-title").textContent = "Welcome, " + currentUser.name;
    document.getElementById("sidebar-owner-name").textContent = currentUser.name;
    document.getElementById("owner-avatar").textContent =
      currentUser.name.trim().charAt(0).toUpperCase() || "O";
  }

  function renderScreenTable() {
    var screens = draftTheatre && Array.isArray(draftTheatre.screens) ? draftTheatre.screens : [];
    var body = document.getElementById("screens-tbody");
    body.innerHTML = screens.map(function (screen) {
      var formats = Array.isArray(screen.format) ? screen.format : [];
      var formatBadges = formats.map(function (format) {
        return '<span class="format-badge">' + escapeHtml(format) + '</span>';
      }).join("");
      return '<tr data-screen-id="' + escapeHtml(screen.id) + '">' +
        '<td class="screen-name-cell">' + escapeHtml(screen.name) + '</td>' +
        '<td><div class="screen-format-list">' + (formatBadges || '<span class="text-muted">None</span>') + '</div></td>' +
        '<td>' + escapeHtml(formatCapacity(screen.capacity)) + '</td>' +
        '<td><div class="screen-actions">' +
        '<button class="icon-button" type="button" data-edit-screen="' + escapeHtml(screen.id) +
        '" aria-label="Edit ' + escapeHtml(screen.name) + '">Edit</button>' +
        '<button class="icon-button delete-action" type="button" data-remove-screen="' + escapeHtml(screen.id) +
        '" aria-label="Remove ' + escapeHtml(screen.name) + '">×</button></div></td>' +
        '</tr>';
    }).join("");
    document.getElementById("screens-empty").hidden = screens.length > 0;
    document.getElementById("add-screen-btn").disabled = !selectedTheatre;
    updateCover();
  }

  function renderAmenities(selectedAmenities) {
    var selected = selectedAmenities.map(function (item) { return String(item).toLowerCase(); });
    var options = amenityOptions.slice();
    selectedAmenities.forEach(function (item) {
      if (!options.some(function (option) { return option.toLowerCase() === String(item).toLowerCase(); })) {
        options.push(String(item));
      }
    });
    document.getElementById("amenity-chips").innerHTML = options.map(function (amenity, index) {
      var checked = selected.indexOf(amenity.toLowerCase()) !== -1;
      return '<label class="amenity-chip' + (checked ? " is-selected" : "") + '">' +
        '<input type="checkbox" value="' + escapeHtml(amenity) + '" id="amenity-' + index + '"' +
        (checked ? " checked" : "") + '><span>' + escapeHtml(amenity) + '</span></label>';
    }).join("");
  }

  function setInputError(id, message) {
    var input = document.getElementById(id);
    var error = document.getElementById(id + "-error");
    input.setAttribute("aria-invalid", message ? "true" : "false");
    error.textContent = message || "";
    error.hidden = !message;
  }

  function clearProfileErrors() {
    ["theatre-name", "theatre-address", "theatre-city", "theatre-phone", "theatre-email"]
      .forEach(function (id) { setInputError(id, ""); });
  }

  function validateProfile() {
    clearProfileErrors();
    var fields = {
      name: document.getElementById("theatre-name"),
      address: document.getElementById("theatre-address"),
      city: document.getElementById("theatre-city"),
      phone: document.getElementById("theatre-phone"),
      email: document.getElementById("theatre-email")
    };
    var name = fields.name.value.trim();
    var description = document.getElementById("theatre-description").value.trim();
    var address = fields.address.value.trim();
    var phone = fields.phone.value.trim();
    var email = fields.email.value.trim();
    var digits = phone.replace(/\D/g, "");
    var emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
    var invalid = null;
    var message = "";
    if (name.length < 2) {
      invalid = fields.name;
      message = "Enter a theatre name with at least 2 characters.";
    } else if (description.length > 600) {
      invalid = document.getElementById("theatre-description");
      message = "Keep the description to 600 characters or fewer.";
    } else if (address.length < 5) {
      invalid = fields.address;
      message = "Enter a complete street address.";
    } else if (!root.CineBookData.cities.some(function (city) { return city.id === fields.city.value; })) {
      invalid = fields.city;
      message = "Choose a city from the list.";
    } else if (!/^[+\d\s().-]+$/.test(phone) || digits.length < 7 || digits.length > 15) {
      invalid = fields.phone;
      message = "Enter a valid contact number with 7 to 15 digits.";
    } else if (!emailValid) {
      invalid = fields.email;
      message = "Enter a valid official email address.";
    }
    if (invalid) {
      var fieldErrorId = invalid.id + "-error";
      if (document.getElementById(fieldErrorId)) {
        setInputError(invalid.id, message);
      } else {
        invalid.setAttribute("aria-invalid", "true");
        root.CineBookUI.showToast(message, "error");
      }
      invalid.focus();
      return null;
    }
    if (!Array.isArray(draftTheatre.screens) || !draftTheatre.screens.length) {
      root.CineBookUI.showToast("Add at least one screen before saving the theatre profile.", "error");
      return null;
    }
    return {
      name: name,
      description: description,
      address: address,
      cityId: fields.city.value,
      contactNumber: phone,
      contactEmail: email,
      amenities: Array.prototype.slice.call(document.querySelectorAll("#amenity-chips input:checked"))
        .map(function (input) { return input.value; }),
      screens: clone(draftTheatre.screens),
      capacity: draftTheatre.screens.reduce(function (sum, screen) {
        return sum + Number(screen.capacity);
      }, 0),
      imageDataUrl: draftImage
    };
  }

  function saveProfile(event) {
    event.preventDefault();
    var values = validateProfile();
    if (!values) {
      return;
    }
    try {
      var latest = root.CineBookStorage.getById("theatres", selectedTheatre.id);
      if (!latest || latest.ownerId !== currentUser.id) {
        throw new Error("This theatre is no longer assigned to your account.");
      }
      var updated = Object.assign({}, latest, values);
      savedTheatre = root.CineBookStorage.upsert("theatres", updated);
      selectedTheatre = savedTheatre;
      draftTheatre = clone(savedTheatre);
      draftImage = savedTheatre.imageDataUrl || "";
      isDirty = false;
      renderTheatrePicker();
      loadSavedProfile();
      document.getElementById("profile-save-status").textContent = "Profile updated";
      document.getElementById("profile-save-status").hidden = false;
      root.CineBookUI.showToast("Theatre profile saved.", "success");
    } catch (error) {
      console.error("Unable to save theatre profile:", error);
      root.CineBookUI.showToast("Profile save failed: " + error.message, "error", 6000);
    }
  }

  function cancelProfileChanges() {
    loadSavedProfile();
    root.CineBookUI.showToast("Unsaved profile changes were discarded.", "info");
  }

  function showScreenError(message, field) {
    document.getElementById("screen-form-error").textContent = message;
    document.getElementById("screen-form-error").hidden = false;
    if (field) {
      field.setAttribute("aria-invalid", "true");
      field.focus();
    }
  }

  function clearScreenError() {
    document.getElementById("screen-form-error").textContent = "";
    document.getElementById("screen-form-error").hidden = true;
    document.querySelectorAll("#screen-form [aria-invalid='true']").forEach(function (field) {
      field.setAttribute("aria-invalid", "false");
    });
  }

  function openScreenDialog(screen) {
    editingScreenId = screen ? screen.id : null;
    clearScreenError();
    document.getElementById("screen-dialog-title").textContent = screen ? "Edit Screen" : "Add Screen";
    document.getElementById("screen-name").value = screen ? screen.name : "";
    document.getElementById("screen-capacity").value = screen ? screen.capacity : 150;
    var formats = screen && Array.isArray(screen.format) ? screen.format : ["2D"];
    document.querySelectorAll('input[name="screen-format"]').forEach(function (input) {
      input.checked = formats.indexOf(input.value) !== -1;
    });
    document.getElementById("screen-dialog").showModal();
    document.getElementById("screen-name").focus();
  }

  function closeScreenDialog() {
    document.getElementById("screen-dialog").close();
    editingScreenId = null;
    clearScreenError();
  }

  function validateScreenForm() {
    clearScreenError();
    var nameInput = document.getElementById("screen-name");
    var capacityInput = document.getElementById("screen-capacity");
    var name = nameInput.value.trim();
    var capacity = Number(capacityInput.value);
    var formats = Array.prototype.slice.call(
      document.querySelectorAll('input[name="screen-format"]:checked')
    ).map(function (input) { return input.value; });
    if (name.length < 2) {
      showScreenError("Enter a screen name with at least 2 characters.", nameInput);
      return null;
    }
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 5000) {
      showScreenError("Enter a whole-number seat capacity between 1 and 5,000.", capacityInput);
      return null;
    }
    if (!formats.length) {
      showScreenError("Choose at least one supported format.");
      return null;
    }
    var duplicate = draftTheatre.screens.some(function (screen) {
      return screen.id !== editingScreenId && screen.name.trim().toLowerCase() === name.toLowerCase();
    });
    if (duplicate) {
      showScreenError("A screen with this name already exists.", nameInput);
      return null;
    }
    if (editingScreenId) {
      var linkedShows = root.CineBookStorage.getCollection("shows").filter(function (show) {
        return show.theatreId === selectedTheatre.id && show.screenId === editingScreenId;
      });
      var incompatibleShow = linkedShows.find(function (show) {
        return formats.indexOf(show.format) === -1 ||
          (Array.isArray(show.bookedSeatIds) && show.bookedSeatIds.length > capacity);
      });
      if (incompatibleShow) {
        showScreenError("This screen has scheduled or booked seats that exceed the selected capacity or use an unselected format.");
        return null;
      }
    }
    return { name: name, capacity: capacity, format: formats };
  }

  function saveScreen(event) {
    event.preventDefault();
    var values = validateScreenForm();
    if (!values) {
      return;
    }
    var currentScreens = draftTheatre.screens.slice();
    if (editingScreenId) {
      draftTheatre.screens = currentScreens.map(function (screen) {
        return screen.id === editingScreenId ? Object.assign({}, screen, values) : screen;
      });
    } else {
      values.id = "screen-" + Date.now().toString(36) + "-" +
        Math.random().toString(36).slice(2, 8);
      draftTheatre.screens = currentScreens.concat([values]);
    }
    draftTheatre.capacity = draftTheatre.screens.reduce(function (sum, screen) {
      return sum + Number(screen.capacity || 0);
    }, 0);
    closeScreenDialog();
    renderScreenTable();
    setDirty();
    root.CineBookUI.showToast("Screen changes are ready to save with the profile.", "info");
  }

  function requestRemoveScreen(screenId) {
    if (!draftTheatre || draftTheatre.screens.length <= 1) {
      root.CineBookUI.showToast("A theatre must have at least one screen.", "error");
      return;
    }
    var screen = draftTheatre.screens.find(function (item) { return item.id === screenId; });
    if (!screen) {
      return;
    }
    var linkedShow = root.CineBookStorage.getCollection("shows").some(function (show) {
      return show.theatreId === selectedTheatre.id && show.screenId === screenId;
    });
    if (linkedShow) {
      root.CineBookUI.showToast("This screen has scheduled shows and cannot be removed.", "error", 5000);
      return;
    }
    document.getElementById("remove-screen-message").textContent =
      "Remove " + screen.name + " (" + formatCapacity(screen.capacity) +
      " seats) from this theatre? Save Changes to persist this removal.";
    removingScreenId = screenId;
    document.getElementById("remove-screen-dialog").showModal();
  }

  function closeRemoveScreenDialog() {
    document.getElementById("remove-screen-dialog").close();
    removingScreenId = null;
  }

  function confirmRemoveScreen() {
    var screenId = removingScreenId;
    closeRemoveScreenDialog();
    if (!screenId || !draftTheatre) {
      return;
    }
    var linkedShow = root.CineBookStorage.getCollection("shows").some(function (show) {
      return show.theatreId === selectedTheatre.id && show.screenId === screenId;
    });
    if (linkedShow || draftTheatre.screens.length <= 1) {
      root.CineBookUI.showToast(linkedShow
        ? "This screen now has scheduled shows and cannot be removed."
        : "A theatre must have at least one screen.", "error");
      return;
    }
    draftTheatre.screens = draftTheatre.screens.filter(function (screen) {
      return screen.id !== screenId;
    });
    draftTheatre.capacity = draftTheatre.screens.reduce(function (sum, screen) {
      return sum + Number(screen.capacity || 0);
    }, 0);
    renderScreenTable();
    setDirty();
  }

  function uploadError(message) {
    var error = document.getElementById("upload-error");
    error.textContent = message;
    error.hidden = false;
  }

  function useUploadedImage(dataUrl, theatreId) {
    if (!selectedTheatre || selectedTheatre.id !== theatreId) {
      root.CineBookUI.showToast("The selected theatre changed before the image was ready. Please try again.", "error");
      return;
    }
    draftImage = dataUrl;
    document.getElementById("remove-photo-btn").hidden = false;
    document.getElementById("upload-error").hidden = true;
    setDirty();
  }

  function optimizeImage(file, theatreId) {
    var reader = new FileReader();
    reader.onerror = function () {
      uploadError("Could not read this image. Try choosing it again.");
    };
    reader.onload = function () {
      var image = new Image();
      image.onerror = function () {
        uploadError("This image could not be decoded. Choose a valid PNG, JPG, or WebP image.");
      };
      image.onload = function () {
        var maxDimension = 1800;
        var ratio = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
        var canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
        var context = canvas.getContext("2d");
        if (!context) {
          uploadError("Image preview is not supported in this browser.");
          return;
        }
        context.fillStyle = "#181b24";
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        var quality = 0.84;
        var attempts = 0;
        function encode() {
          var dataUrl;
          try {
            dataUrl = canvas.toDataURL("image/jpeg", quality);
          } catch (error) {
            uploadError("Could not prepare this image: " + error.message);
            return;
          }
          if (dataUrl.length <= maxImageDataUrlLength) {
            useUploadedImage(dataUrl, theatreId);
            return;
          }
          attempts += 1;
          if (attempts < 5) {
            quality = Math.max(0.45, quality - 0.1);
            encode();
            return;
          }
          if (canvas.width > 700 && canvas.height > 400) {
            var resized = document.createElement("canvas");
            resized.width = Math.max(1, Math.round(canvas.width * 0.75));
            resized.height = Math.max(1, Math.round(canvas.height * 0.75));
            var resizedContext = resized.getContext("2d");
            if (!resizedContext) {
              uploadError("Could not resize this image. Try a smaller file.");
              return;
            }
            resizedContext.fillStyle = "#181b24";
            resizedContext.fillRect(0, 0, resized.width, resized.height);
            resizedContext.drawImage(canvas, 0, 0, resized.width, resized.height);
            canvas = resized;
            quality = 0.72;
            attempts = 0;
            encode();
            return;
          }
          uploadError("This image is too detailed to store. Choose a smaller image.");
        }
        encode();
      };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }

  function processImageFile(file) {
    if (!file) {
      return;
    }
    document.getElementById("upload-error").hidden = true;
    if (["image/jpeg", "image/png", "image/webp"].indexOf(file.type) === -1) {
      uploadError("Choose a PNG, JPG, or WebP image.");
      return;
    }
    if (file.size > maxImageBytes) {
      uploadError("The image must be 5 MB or smaller.");
      return;
    }
    optimizeImage(file, selectedTheatre.id);
  }

  function toggleAmenity(event) {
    if (event.target.matches("#amenity-chips input")) {
      event.target.closest(".amenity-chip").classList.toggle("is-selected", event.target.checked);
      setDirty();
    }
  }

  function selectTheatre(theatreId) {
    if (isDirty && !root.confirm("Discard your unsaved theatre profile changes?")) {
      document.getElementById("theatre-select").value = selectedTheatre.id;
      return;
    }
    var theatre = ownedTheatres.find(function (item) { return item.id === theatreId; });
    if (!theatre) {
      return;
    }
    selectedTheatre = theatre;
    root.CineBookStorage.setPreference("owner.theatreId", theatre.id);
    renderTheatrePicker();
    loadSavedProfile();
  }

  function bindEvents() {
    document.getElementById("theatre-select").addEventListener("change", function (event) {
      selectTheatre(event.target.value);
    });
    document.getElementById("theatre-profile-form").addEventListener("submit", saveProfile);
    document.getElementById("theatre-profile-form").addEventListener("input", function (event) {
      if (event.target.matches("#theatre-name, #theatre-description, #theatre-address, #theatre-city, #theatre-phone, #theatre-email")) {
        setDirty();
        if (event.target.id !== "theatre-description") {
          setInputError(event.target.id, "");
        }
      }
    });
    document.getElementById("theatre-profile-form").addEventListener("change", function (event) {
      if (event.target.matches("#theatre-city")) {
        setDirty();
      }
    });
    document.getElementById("cancel-profile-btn").addEventListener("click", cancelProfileChanges);
    document.getElementById("add-screen-btn").addEventListener("click", function () {
      openScreenDialog(null);
    });
    document.getElementById("screens-tbody").addEventListener("click", function (event) {
      var edit = event.target.closest("[data-edit-screen]");
      if (edit) {
        var screen = draftTheatre.screens.find(function (item) { return item.id === edit.dataset.editScreen; });
        if (screen) {
          openScreenDialog(screen);
        }
        return;
      }
      var remove = event.target.closest("[data-remove-screen]");
      if (remove) {
        requestRemoveScreen(remove.dataset.removeScreen);
      }
    });
    document.getElementById("screen-form").addEventListener("submit", saveScreen);
    document.getElementById("screen-form").addEventListener("input", clearScreenError);
    document.getElementById("screen-form").addEventListener("change", clearScreenError);
    document.getElementById("close-screen-dialog").addEventListener("click", closeScreenDialog);
    document.getElementById("cancel-screen-dialog").addEventListener("click", closeScreenDialog);
    document.getElementById("screen-dialog").addEventListener("click", function (event) {
      if (event.target === event.currentTarget) {
        closeScreenDialog();
      }
    });
    document.getElementById("close-remove-screen").addEventListener("click", closeRemoveScreenDialog);
    document.getElementById("keep-screen").addEventListener("click", closeRemoveScreenDialog);
    document.getElementById("confirm-remove-screen").addEventListener("click", confirmRemoveScreen);
    document.getElementById("remove-screen-dialog").addEventListener("click", function (event) {
      if (event.target === event.currentTarget) {
        closeRemoveScreenDialog();
      }
    });
    document.getElementById("amenity-chips").addEventListener("change", toggleAmenity);
    document.getElementById("choose-photo-btn").addEventListener("click", function () {
      document.getElementById("theatre-image-input").click();
    });
    document.getElementById("theatre-image-input").addEventListener("change", function (event) {
      processImageFile(event.target.files && event.target.files[0]);
      event.target.value = "";
    });
    document.getElementById("remove-photo-btn").addEventListener("click", function () {
      draftImage = "";
      document.getElementById("remove-photo-btn").hidden = true;
      document.getElementById("upload-error").hidden = true;
      setDirty();
    });
    var dropArea = document.getElementById("photo-drop-area");
    dropArea.addEventListener("dragover", function (event) {
      event.preventDefault();
      dropArea.classList.add("is-dragging");
    });
    dropArea.addEventListener("dragleave", function (event) {
      if (!dropArea.contains(event.relatedTarget)) {
        dropArea.classList.remove("is-dragging");
      }
    });
    dropArea.addEventListener("drop", function (event) {
      event.preventDefault();
      dropArea.classList.remove("is-dragging");
      processImageFile(event.dataTransfer.files && event.dataTransfer.files[0]);
    });
    document.getElementById("mobile-sidebar-btn").addEventListener("click", function () {
      var nav = document.getElementById("mobile-owner-nav");
      var open = nav.hidden;
      nav.hidden = !open;
      this.setAttribute("aria-expanded", String(open));
    });
    document.querySelectorAll(".mobile-owner-nav a").forEach(function (link) {
      link.addEventListener("click", function () {
        document.getElementById("mobile-owner-nav").hidden = true;
        document.getElementById("mobile-sidebar-btn").setAttribute("aria-expanded", "false");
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
      throw new Error("Load CineBook data, storage, auth, and UI before theatre-profile.js.");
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
    if (!ownedTheatres.length) {
      root.location.replace(root.CineBookUI.appUrl("pages/owner-dashboard.html"));
      return;
    }
    var savedTheatreId = root.CineBookStorage.getPreference("owner.theatreId", "");
    selectedTheatre = ownedTheatres.find(function (theatre) { return theatre.id === savedTheatreId; }) ||
      ownedTheatres.find(function (theatre) { return String(theatre.status || "").toLowerCase() === "approved"; }) ||
      ownedTheatres[0];
    renderOwnerHeader();
    renderTheatrePicker();
    bindEvents();
    loadSavedProfile();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize, { once: true });
  } else {
    initialize();
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
