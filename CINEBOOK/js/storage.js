(function (root) {
  "use strict";

  var prefix = "cinebook.";
  var collections = ["movies", "cities", "theatres", "shows", "users", "bookings"];

  function assertCollection(name) {
    if (collections.indexOf(name) === -1) {
      throw new Error("Unknown CineBook collection: " + name);
    }
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function initialize() {
    var defaults = root.CineBookData;
    if (!defaults) {
      throw new Error("CineBookData must be loaded before storage.js.");
    }
    collections.forEach(function (name) {
      var key = prefix + name;
      if (root.localStorage.getItem(key) === null) {
        root.localStorage.setItem(key, JSON.stringify(defaults[name]));
      }
    });
  }

  function getCollection(name) {
    assertCollection(name);
    var value = root.localStorage.getItem(prefix + name);
    if (value === null) {
      initialize();
      value = root.localStorage.getItem(prefix + name);
    }
    try {
      var parsed = JSON.parse(value);
      if (!Array.isArray(parsed)) {
        throw new Error("Stored collection is not an array.");
      }
      return parsed;
    } catch (error) {
      throw new Error("Unable to read CineBook collection '" + name + "': " + error.message);
    }
  }

  function saveCollection(name, items) {
    assertCollection(name);
    if (!Array.isArray(items)) {
      throw new TypeError("Collection data must be an array.");
    }
    root.localStorage.setItem(prefix + name, JSON.stringify(items));
    return clone(items);
  }

  function getById(name, id) {
    return getCollection(name).find(function (item) {
      return item.id === id;
    }) || null;
  }

  function upsert(name, item) {
    if (!item || typeof item.id !== "string" || !item.id) {
      throw new TypeError("A collection item must have a non-empty string id.");
    }
    var items = getCollection(name);
    var index = items.findIndex(function (existing) {
      return existing.id === item.id;
    });
    if (index === -1) {
      items.push(clone(item));
    } else {
      items[index] = clone(item);
    }
    saveCollection(name, items);
    return clone(item);
  }

  function update(name, id, changes) {
    var items = getCollection(name);
    var index = items.findIndex(function (item) {
      return item.id === id;
    });
    if (index === -1) {
      throw new Error("No item with id '" + id + "' exists in '" + name + "'.");
    }
    var current = items[index];
    var next = typeof changes === "function"
      ? changes(clone(current))
      : Object.assign({}, current, changes);
    if (!next || typeof next !== "object" || Array.isArray(next)) {
      throw new TypeError("An update must return an item object.");
    }
    next.id = current.id;
    items[index] = clone(next);
    saveCollection(name, items);
    return clone(next);
  }

  function remove(name, id) {
    var items = getCollection(name);
    var remaining = items.filter(function (item) {
      return item.id !== id;
    });
    if (remaining.length === items.length) {
      return false;
    }
    saveCollection(name, remaining);
    return true;
  }

  function getPreference(name, fallback) {
    var value = root.localStorage.getItem(prefix + "preference." + name);
    return value === null ? fallback : value;
  }

  function setPreference(name, value) {
    root.localStorage.setItem(prefix + "preference." + name, String(value));
    return String(value);
  }

  var api = {
    collections: collections.slice(),
    initialize: initialize,
    getCollection: getCollection,
    saveCollection: saveCollection,
    getById: getById,
    upsert: upsert,
    update: update,
    remove: remove,
    getPreference: getPreference,
    setPreference: setPreference,
    getSessionUserId: function () {
      return root.localStorage.getItem(prefix + "session.userId");
    },
    setSessionUserId: function (id) {
      root.localStorage.setItem(prefix + "session.userId", id);
    },
    clearSession: function () {
      root.localStorage.removeItem(prefix + "session.userId");
    }
  };

  root.CineBookStorage = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    initialize();
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
