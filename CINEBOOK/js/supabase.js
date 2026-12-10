(function (root) {
  "use strict";

  var REST_URL = "https://vmyrnrdfxcefvegjscwf.supabase.co/rest/v1/";
  var PUBLISHABLE_KEY = "sb_publishable_xL2XSQ07KLTZESF27Ikb6Q_QO7r2FL9";

  function buildUrl(table, query) {
    var cleanTable = String(table || "").replace(/^\/+/, "");
    if (!cleanTable) {
      throw new Error("A Supabase table name is required.");
    }
    return REST_URL + cleanTable + (query ? "?" + query.replace(/^\?/, "") : "");
  }

  function request(path, options) {
    var settings = options || {};
    var headers = Object.assign(
      {
        apikey: PUBLISHABLE_KEY,
        "Content-Type": "application/json"
      },
      settings.headers || {}
    );

    return root.fetch(path, {
      method: settings.method || "GET",
      headers: headers,
      body: settings.body
    }).then(function (response) {
      if (!response.ok) {
        return response.text().then(function (text) {
          var message = "Request failed with status " + response.status;
          var code = "";
          try {
            var parsed = text ? JSON.parse(text) : null;
            if (parsed) {
              code = parsed.code || "";
              if (parsed.message || parsed.error_description || parsed.error) {
                message = parsed.message || parsed.error_description || parsed.error;
              }
            }
          } catch (ignore) {
            if (text) {
              message = text;
            }
          }
          var error = new Error(message);
          error.status = response.status;
          error.code = code;
          throw error;
        });
      }

      if (response.status === 204) {
        return null;
      }

      return response.text().then(function (text) {
        if (!text) {
          return null;
        }
        try {
          return JSON.parse(text);
        } catch (ignore) {
          return text;
        }
      });
    });
  }

  function insert(table, row, options) {
    var prefer = options && options.returning ? "return=representation" : "return=minimal";
    return request(buildUrl(table), {
      method: "POST",
      headers: {
        Prefer: prefer
      },
      body: JSON.stringify(row)
    });
  }

  function select(table, query) {
    return request(buildUrl(table, query || "select=*"), {
      method: "GET"
    });
  }

  function remove(table, id) {
    if (id === undefined || id === null || id === "") {
      throw new Error("A record id is required to delete a row.");
    }
    return request(buildUrl(table, "id=eq." + encodeURIComponent(String(id))), {
      method: "DELETE",
      headers: {
        Prefer: "return=representation"
      }
    });
  }

  var api = {
    restUrl: REST_URL,
    publishableKey: PUBLISHABLE_KEY,
    insert: insert,
    select: select,
    remove: remove
  };

  root.CineBookSupabase = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
