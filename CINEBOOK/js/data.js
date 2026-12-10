(function (root) {
  "use strict";

  function makeArtwork(title, background, accent) {
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 900"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="' +
      background + '"/><stop offset="1" stop-color="#0f1117"/></linearGradient></defs><rect width="600" height="900" fill="url(#g)"/><circle cx="460" cy="170" r="115" fill="' +
      accent + '" opacity=".25"/><path d="M0 690 600 420v480H0z" fill="' + accent +
      '" opacity=".18"/><text x="48" y="730" fill="#fff" font-family="Arial,sans-serif" font-size="46" font-weight="700">' +
      title.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;") +
      '</text><text x="50" y="785" fill="#d9dce5" font-family="Arial,sans-serif" font-size="18" letter-spacing="5">CINEBOOK ORIGINAL</text></svg>';
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }

  function dateOffset(days) {
    var date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() + days);
    return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" +
      String(date.getDate()).padStart(2, "0");
  }

  var movies = [
    {
      id: "movie-midnight-harbour",
      title: "Midnight Harbour",
      language: "Tamil",
      genre: ["Mystery", "Drama"],
      format: ["2D", "IMAX"],
      rating: "UA 13+",
      duration: 132,
      releaseDate: "2026-11-20",
      status: "Now Showing",
      synopsis: "A night-shift radio host follows a distress call across a sleeping coastal town and uncovers a secret the harbour has kept for decades. A faint signal from a shuttered lighthouse draws her to a vessel beyond the breakwater, where every clue points to a night the town forgot. As the tide rises and the harbour master keeps silent, she must decide whether to broadcast the truth before the signal fades.",
      cast: ["Aadhav Raman", "Meera Iyer", "Sanjay Dev"],
      crew: { director: "K. Aravind", writer: "Leela Narayan", music: "Vikram S." },
      trailer: "https://example.com/trailers/midnight-harbour",
      poster: makeArtwork("Midnight Harbour", "#17465c", "#c82333"),
      stills: [makeArtwork("Midnight Harbour", "#17465c", "#c82333"), makeArtwork("Midnight Harbour", "#412c3f", "#ff784f")],
      reviews: [
        { author: "Ananya R.", rating: 4.5, comment: "A quietly gripping mystery with a wonderful coastal atmosphere.", date: "2026-11-23" },
        { author: "Karthik M.", rating: 4, comment: "Strong performances and a finale that stays with you.", date: "2026-11-25" }
      ]
    },
    {
      id: "movie-last-lantern",
      title: "The Last Lantern",
      language: "Hindi",
      genre: ["Drama", "Family"],
      format: ["2D"],
      rating: "U",
      duration: 118,
      releaseDate: "2026-12-04",
      status: "Now Showing",
      synopsis: "When a hillside village prepares to lose its old lighthouse, a young restorer brings three generations together to save its final winter light.",
      cast: ["Rhea Kapoor", "Dev Malik", "Om Prakash"],
      crew: { director: "Nandita Bose", writer: "Aarav Sen", music: "Sahil Khanna" },
      trailer: "https://example.com/trailers/the-last-lantern",
      poster: makeArtwork("The Last Lantern", "#4a1219", "#c82333"),
      stills: [makeArtwork("The Last Lantern", "#4a1219", "#c82333"), makeArtwork("The Last Lantern", "#2c4b50", "#c82333")],
      reviews: [{ author: "Mira S.", rating: 4.5, comment: "Tender, beautifully paced and perfect for a family watch.", date: "2026-12-05" }]
    },
    {
      id: "movie-crimson-skyline",
      title: "Crimson Skyline",
      language: "Telugu",
      genre: ["Action", "Thriller"],
      format: ["2D", "3D"],
      rating: "UA 16+",
      duration: 146,
      releaseDate: "2026-11-27",
      status: "Now Showing",
      synopsis: "A city engineer races through a blackout to stop a chain of sabotage hidden inside the skyline she helped build.",
      cast: ["Arjun Varma", "Nisha Rao", "Rahul Bose"],
      crew: { director: "V. Teja", writer: "Madhav Reddy", music: "Ritvik Anand" },
      trailer: "https://example.com/trailers/crimson-skyline",
      poster: makeArtwork("Crimson Skyline", "#582b36", "#ff665e"),
      stills: [makeArtwork("Crimson Skyline", "#582b36", "#ff665e"), makeArtwork("Crimson Skyline", "#202944", "#c82333")],
      reviews: [{ author: "Rohan P.", rating: 4, comment: "Big-screen action with a clever central mystery.", date: "2026-11-29" }]
    },
    {
      id: "movie-echoes-of-aruvi",
      title: "Echoes of Aruvi",
      language: "Tamil",
      genre: ["Drama", "Romance"],
      format: ["2D"],
      rating: "UA 13+",
      duration: 124,
      releaseDate: "2026-12-11",
      status: "Now Showing",
      synopsis: "Two estranged siblings return to their river-valley hometown and find an unfinished song that may help them understand their mother's final years.",
      cast: ["Kavin Raj", "Janani Kumar", "R. Parthiban"],
      crew: { director: "M. Yazhini", writer: "M. Yazhini", music: "Naren Prabhu" },
      trailer: "https://example.com/trailers/echoes-of-aruvi",
      poster: makeArtwork("Echoes of Aruvi", "#255950", "#83d4b0"),
      stills: [makeArtwork("Echoes of Aruvi", "#255950", "#83d4b0"), makeArtwork("Echoes of Aruvi", "#2d4155", "#c82333")],
      reviews: [{ author: "Divya L.", rating: 4.5, comment: "A heartfelt story carried by its music and lead performances.", date: "2026-12-12" }]
    },
    {
      id: "movie-paper-tigers",
      title: "Paper Tigers",
      language: "English",
      genre: ["Comedy", "Adventure"],
      format: ["2D"],
      rating: "UA 13+",
      duration: 109,
      releaseDate: "2026-12-18",
      status: "Coming Soon",
      synopsis: "Three former school rivals reunite to build a homemade boat for a river race and rediscover the friendship they thought they had outgrown.",
      cast: ["Maya Chen", "Elliot James", "Priya Nair"],
      crew: { director: "Casey Morgan", writer: "R. Patel", music: "June Park" },
      trailer: "https://example.com/trailers/paper-tigers",
      poster: makeArtwork("Paper Tigers", "#495a39", "#c82333"),
      stills: [makeArtwork("Paper Tigers", "#495a39", "#c82333"), makeArtwork("Paper Tigers", "#4d3658", "#c82333")],
      reviews: []
    },
    {
      id: "movie-neon-monsoon",
      title: "Neon Monsoon",
      language: "Malayalam",
      genre: ["Thriller", "Crime"],
      format: ["2D", "IMAX"],
      rating: "UA 16+",
      duration: 137,
      releaseDate: "2026-12-25",
      status: "Coming Soon",
      synopsis: "During one rain-soaked night in Kochi, a courier discovers that the package entrusted to her could bring down a powerful smuggling ring.",
      cast: ["Fahad Nazeer", "Anjali Menon", "Rohan Mathew"],
      crew: { director: "A. Devika", writer: "Sreejith K.", music: "Nihal George" },
      trailer: "https://example.com/trailers/neon-monsoon",
      poster: makeArtwork("Neon Monsoon", "#263e60", "#59d9e8"),
      stills: [makeArtwork("Neon Monsoon", "#263e60", "#59d9e8"), makeArtwork("Neon Monsoon", "#4b2c5e", "#c82333")],
      reviews: []
    },
    {
      id: "movie-clockmakers-daughter",
      title: "The Clockmaker's Daughter",
      language: "English",
      genre: ["Fantasy", "Family"],
      format: ["2D", "3D"],
      rating: "U",
      duration: 121,
      releaseDate: "2027-01-08",
      status: "Coming Soon",
      synopsis: "A curious apprentice discovers that the clocks in her father's workshop can briefly rewind the small moments people wish they could relive.",
      cast: ["Elena Ward", "Theo Brooks", "Amara Wells"],
      crew: { director: "Lydia Hart", writer: "N. Cole", music: "Milo Greene" },
      trailer: "https://example.com/trailers/the-clockmakers-daughter",
      poster: makeArtwork("The Clockmaker's Daughter", "#4a1219", "#c82333"),
      stills: [makeArtwork("The Clockmaker's Daughter", "#4a1219", "#c82333"), makeArtwork("The Clockmaker's Daughter", "#3b3d58", "#c82333")],
      reviews: []
    },
    {
      id: "movie-orbit-zero",
      title: "Orbit Zero",
      language: "Hindi",
      genre: ["Science Fiction", "Thriller"],
      format: ["2D", "IMAX"],
      rating: "UA 13+",
      duration: 143,
      releaseDate: "2027-01-15",
      status: "Coming Soon",
      synopsis: "The crew of a research station receives a message from Earth that appears to have been sent years before the station launched.",
      cast: ["Ishaan Mehta", "Tara Khanna", "Amit Suri"],
      crew: { director: "R. Bhalla", writer: "Anika Desai", music: "Kunal Arora" },
      trailer: "https://example.com/trailers/orbit-zero",
      poster: makeArtwork("Orbit Zero", "#273956", "#a9c7ff"),
      stills: [makeArtwork("Orbit Zero", "#273956", "#a9c7ff"), makeArtwork("Orbit Zero", "#422d4d", "#c82333")],
      reviews: []
    },
    {
      id: "movie-salt-and-thunder",
      title: "Salt and Thunder",
      language: "Kannada",
      genre: ["Adventure", "Drama"],
      format: ["2D"],
      rating: "UA 13+",
      duration: 128,
      releaseDate: "2027-01-22",
      status: "Coming Soon",
      synopsis: "A young sailor returns to the storm-battered island she left behind to help her community rebuild its fishing fleet.",
      cast: ["Sahana Rao", "Vijay Shetty", "Malavika Hegde"],
      crew: { director: "Pranav Bhat", writer: "Kavya Rao", music: "A. Lokesh" },
      trailer: "https://example.com/trailers/salt-and-thunder",
      poster: makeArtwork("Salt and Thunder", "#31505b", "#c5e3d8"),
      stills: [makeArtwork("Salt and Thunder", "#31505b", "#c5e3d8"), makeArtwork("Salt and Thunder", "#4a1219", "#c82333")],
      reviews: []
    },
    {
      id: "movie-quiet-carnival",
      title: "A Quiet Carnival",
      language: "Bengali",
      genre: ["Drama", "Comedy"],
      format: ["2D"],
      rating: "U",
      duration: 114,
      releaseDate: "2027-02-05",
      status: "Coming Soon",
      synopsis: "A shy sign painter and a travelling performer team up to bring one last celebration to a town that has forgotten how to gather.",
      cast: ["Ira Basu", "Ritwik Das", "Sohini Paul"],
      crew: { director: "M. Chatterjee", writer: "Rupa Sen", music: "Arko Dey" },
      trailer: "https://example.com/trailers/a-quiet-carnival",
      poster: makeArtwork("A Quiet Carnival", "#544057", "#c82333"),
      stills: [makeArtwork("A Quiet Carnival", "#544057", "#c82333"), makeArtwork("A Quiet Carnival", "#35524c", "#c82333")],
      reviews: []
    }
  ];

  var data = {
    movies: movies,
    cities: [
      { id: "chennai", name: "Chennai", state: "Tamil Nadu" },
      { id: "mumbai", name: "Mumbai", state: "Maharashtra" },
      { id: "delhi", name: "Delhi", state: "Delhi" },
      { id: "bengaluru", name: "Bengaluru", state: "Karnataka" },
      { id: "hyderabad", name: "Hyderabad", state: "Telangana" }
    ],
    theatres: [
      {
        id: "theatre-marina-cinemas",
        name: "Marina Cinemas",
        cityId: "chennai",
        address: "21 Beach Road, Mylapore, Chennai",
        screens: [
          { id: "marina-screen-1", name: "Screen 1", format: ["2D"], capacity: 120 },
          { id: "marina-screen-2", name: "Screen 2", format: ["2D", "3D"], capacity: 180 },
          { id: "marina-screen-3", name: "IMAX Hall", format: ["IMAX"], capacity: 240 }
        ],
        capacity: 540,
        amenities: ["Dolby Atmos", "Recliner seats", "Accessible seating", "Parking"],
        ownerId: "user-owner",
        status: "Approved"
      },
      {
        id: "theatre-royal-pictures",
        name: "Royal Pictures",
        cityId: "chennai",
        address: "14 Cathedral Road, Teynampet, Chennai",
        screens: [
          { id: "royal-screen-1", name: "Screen 1", format: ["2D"], capacity: 150 },
          { id: "royal-screen-2", name: "Screen 2", format: ["2D", "3D"], capacity: 210 }
        ],
        capacity: 360,
        amenities: ["Dolby Atmos", "Wheelchair access", "Food court"],
        ownerId: "user-owner",
        status: "Approved"
      },
      {
        id: "theatre-orbit-multiplex",
        name: "Orbit Multiplex",
        cityId: "mumbai",
        address: "88 Linking Road, Bandra West, Mumbai",
        screens: [
          { id: "orbit-screen-1", name: "Screen 1", format: ["2D"], capacity: 160 },
          { id: "orbit-screen-2", name: "IMAX Hall", format: ["IMAX", "3D"], capacity: 280 }
        ],
        capacity: 440,
        amenities: ["IMAX", "Recliner seats", "Parking", "Accessible seating"],
        ownerId: "user-owner",
        status: "Approved"
      },
      {
        id: "theatre-silver-screen",
        name: "Silver Screen Bengaluru",
        cityId: "bengaluru",
        address: "6 Residency Road, Bengaluru",
        screens: [{ id: "silver-screen-1", name: "Screen 1", format: ["2D"], capacity: 140 }],
        capacity: 140,
        amenities: ["Dolby Atmos", "Cafe", "Accessible seating"],
        ownerId: "user-owner",
        status: "Pending"
      }
    ],
    shows: [
      { id: "show-midnight-marina-today-morning", movieId: "movie-midnight-harbour", theatreId: "theatre-marina-cinemas", screenId: "marina-screen-1", date: dateOffset(0), time: "10:30", format: "2D", pricesBySeatType: { standard: 180, premium: 260, recliner: 350 }, bookedSeatIds: [] },
      { id: "show-midnight-marina-today-sold-out", movieId: "movie-midnight-harbour", theatreId: "theatre-marina-cinemas", screenId: "marina-screen-2", date: dateOffset(0), time: "16:00", format: "3D", pricesBySeatType: { standard: 220, premium: 300, recliner: 390 }, bookedSeatIds: [], soldOut: true },
      { id: "show-midnight-marina-today-evening", movieId: "movie-midnight-harbour", theatreId: "theatre-marina-cinemas", screenId: "marina-screen-1", date: dateOffset(0), time: "18:45", format: "2D", pricesBySeatType: { standard: 190, premium: 270, recliner: 360 }, bookedSeatIds: [] },
      { id: "show-midnight-marina-today-late", movieId: "movie-midnight-harbour", theatreId: "theatre-marina-cinemas", screenId: "marina-screen-2", date: dateOffset(0), time: "21:30", format: "3D", pricesBySeatType: { standard: 230, premium: 310, recliner: 400 }, bookedSeatIds: [] },
      { id: "show-midnight-royal-today-evening", movieId: "movie-midnight-harbour", theatreId: "theatre-royal-pictures", screenId: "royal-screen-1", date: dateOffset(0), time: "20:15", format: "2D", pricesBySeatType: { standard: 170, premium: 240, recliner: 330 }, bookedSeatIds: [] },
      { id: "show-midnight-marina-evening", movieId: "movie-midnight-harbour", theatreId: "theatre-marina-cinemas", screenId: "marina-screen-1", date: "2026-12-10", time: "18:30", format: "2D", pricesBySeatType: { standard: 180, premium: 260, recliner: 350 }, bookedSeatIds: ["A1", "A2", "C5"] },
      { id: "show-midnight-marina-late", movieId: "movie-midnight-harbour", theatreId: "theatre-marina-cinemas", screenId: "marina-screen-2", date: "2026-12-10", time: "21:45", format: "3D", pricesBySeatType: { standard: 220, premium: 300, recliner: 390 }, bookedSeatIds: ["B4", "B5"] },
      { id: "show-last-lantern-royal", movieId: "movie-last-lantern", theatreId: "theatre-royal-pictures", screenId: "royal-screen-1", date: "2026-12-10", time: "16:00", format: "2D", pricesBySeatType: { standard: 160, premium: 230, recliner: 320 }, bookedSeatIds: ["A3", "D6"] },
      { id: "show-crimson-orbit", movieId: "movie-crimson-skyline", theatreId: "theatre-orbit-multiplex", screenId: "orbit-screen-2", date: "2026-12-11", time: "19:15", format: "IMAX", pricesBySeatType: { standard: 280, premium: 360, recliner: 480 }, bookedSeatIds: ["C3", "C4", "F8"] },
      { id: "show-echoes-marina", movieId: "movie-echoes-of-aruvi", theatreId: "theatre-marina-cinemas", screenId: "marina-screen-1", date: "2026-12-11", time: "14:30", format: "2D", pricesBySeatType: { standard: 170, premium: 240, recliner: 330 }, bookedSeatIds: ["A2", "A3"] },
      { id: "show-paper-royal", movieId: "movie-paper-tigers", theatreId: "theatre-royal-pictures", screenId: "royal-screen-2", date: "2026-12-18", time: "17:00", format: "2D", pricesBySeatType: { standard: 170, premium: 240, recliner: 330 }, bookedSeatIds: [] }
    ],
    users: [
      { id: "user-customer", name: "Nila Raman", email: "customer@cinebook.demo", password: "CineBook123!", role: "customer", cityId: "chennai", createdAt: "2026-09-10T09:00:00.000Z" },
      { id: "user-owner", name: "Arun Kumar", email: "owner@cinebook.demo", password: "Owner123!", role: "owner", cityId: "chennai", createdAt: "2026-08-02T09:00:00.000Z" },
      { id: "user-admin", name: "CineBook Admin", email: "admin@cinebook.demo", password: "Admin123!", role: "admin", cityId: "chennai", createdAt: "2026-07-01T09:00:00.000Z" }
    ],
    bookings: [
      { id: "booking-cb-20261209-0042", reference: "CB-20261209-0042", userId: "user-customer", showId: "show-midnight-marina-evening", seats: ["A1", "A2"], totalAmount: 360, bookedAt: "2026-12-08T11:24:00.000Z", paymentStatus: "Paid", status: "Confirmed" },
      { id: "booking-cb-20261208-0118", reference: "CB-20261208-0118", userId: "user-customer", showId: "show-last-lantern-royal", seats: ["D5"], totalAmount: 230, bookedAt: "2026-12-07T08:12:00.000Z", paymentStatus: "Paid", status: "Confirmed" },
      { id: "booking-cb-20261122-0201", reference: "CB-20261122-0201", userId: "user-customer", showId: "show-crimson-orbit", seats: ["C3"], totalAmount: 280, bookedAt: "2026-11-20T17:40:00.000Z", paymentStatus: "Paid", status: "Confirmed" }
    ]
  };

  root.CineBookData = data;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = data;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
