/* Sample data. Every name, handle and number here is invented for demonstration. */
(function () {
  "use strict";
  window.DD_SAMPLE = function () {
    var D = window.DD, today = D.todayISO();
    function ago(n) { return D.addDays(today, -n); }
    function ahead(n) { return D.addDays(today, n); }

    function cr(name, handle, niche, city, langs, followers, avgViews, avgEng, reel, story, status, checks) {
      return {
        id: D.uid("cr"), sample: true, name: name, handle: handle, niche: niche, city: city, languages: langs,
        followers: followers, avgViews: avgViews, avgEngagements: avgEng, rateReel: reel, rateStory: story, rateStatic: Math.round(reel * 0.6),
        email: handle + "@example.com", phone: "", status: status, checklist: checks || {}, notes: "", createdAt: ago(20)
      };
    }
    var all = { consent: true, contract: true, pan: true, gst: true, bank: true, disclosure: true };
    var creators = [
      cr("Aarohi (sample)", "sample_aarohi", ["food", "lifestyle"], "Jabalpur", ["hindi", "english"], 48000, 21000, 1500, 9000, 1500, "onboarded", all),
      cr("Kabir (sample)", "sample_kabir", ["travel", "lifestyle"], "Jabalpur", ["hindi"], 31000, 14000, 900, 6500, 1200, "onboarded", { consent: true, contract: true, pan: true, gst: true }),
      cr("Meher (sample)", "sample_meher", ["fashion", "beauty"], "Bhopal", ["hindi", "english"], 86000, 38000, 2100, 18000, 3000, "onboarded", all),
      cr("Ritesh (sample)", "sample_ritesh", ["fitness", "health"], "Jabalpur", ["hindi"], 22000, 11000, 800, 5000, 900, "onboarded", { consent: true, contract: true }),
      cr("Tanvi (sample)", "sample_tanvi", ["food", "foodie"], "Indore", ["hindi", "english"], 120000, 52000, 3600, 26000, 4500, "onboarded", all),
      cr("Zoya (sample)", "sample_zoya", ["wedding", "fashion"], "Jabalpur", ["hindi", "urdu"], 37000, 15500, 1100, 8000, 1400, "onboarded", { consent: true, contract: true, pan: true }),
      cr("Dev (sample)", "sample_dev", ["tech", "education"], "Nagpur", ["english"], 54000, 17000, 700, 11000, 2000, "invited", { consent: true }),
      cr("Ishita (sample)", "sample_ishita", ["beauty", "skincare"], "Jabalpur", ["hindi", "english"], 26000, 12500, 1000, 6000, 1000, "invited", { consent: true })
    ];

    function br(name, handle, category, city, band, contactName, signals, signalAgo, stage, lastTouchAgo, nextIn, notes) {
      var b = {
        id: D.uid("br"), sample: true, name: name, handle: handle, category: category, city: city, languages: ["hindi"], budgetBand: band,
        contact: { name: contactName, email: "", phone: "" }, signals: signals, signalDate: ago(signalAgo), stage: stage,
        lastTouch: lastTouchAgo == null ? "" : ago(lastTouchAgo), nextFollowUp: nextIn == null ? "" : D.addDays(today, nextIn),
        history: [], notes: notes || "", createdAt: ago(15)
      };
      if (lastTouchAgo != null) b.history.push(D.stageHistoryEntry("pitched", "First outreach sent.", ago(lastTouchAgo)));
      return b;
    }
    var brands = [
      br("Lakeview Cafe (sample)", "sample_lakeview", "cafe", "Jabalpur", "25k-1L", "Rohit", { newOutlet: true, runningAds: true, hiringMarketing: true, igActive: true }, 4, "lead", null, null, "New branch opening next month."),
      br("Saffron Kitchen (sample)", "sample_saffron", "restaurant", "Jabalpur", "25k-1L", "Neha", { newLaunch: true, festivalSeason: true, igActive: true }, 7, "pitched", 5, -1),
      br("Urban Loom (sample)", "sample_urbanloom", "fashion", "Bhopal", "1L-5L", "Aman", { newLaunch: true, runningAds: true, recentFunding: true }, 10, "replied", 9, 1),
      br("FitFuel Gym (sample)", "sample_fitfuel", "fitness", "Jabalpur", "<25k", "Sandeep", { newOutlet: true, noInfluencerYet: true }, 12, "negotiating", 12, 2),
      br("Glow Studio (sample)", "sample_glow", "beauty", "Jabalpur", "25k-1L", "Pooja", { runningAds: true, festivalSeason: true }, 20, "lead", null, null),
      br("Heritage Stay (sample)", "sample_heritage", "hotel", "Jabalpur", "1L-5L", "Vikram", { hiringMarketing: true, newLaunch: true, noInfluencerYet: true, igActive: true }, 3, "lead", null, null, "Hiring a social media manager."),
      br("Shaadi Square (sample)", "sample_shaadi", "wedding", "Jabalpur", "25k-1L", "", { festivalSeason: true, igActive: true }, 45, "pitched", 20, -5),
      br("CodeNest Academy (sample)", "sample_codenest", "education", "Nagpur", "25k-1L", "Ira", { runningAds: true }, 30, "lead", null, null),
      br("Spice Route (sample)", "sample_spice", "restaurant", "Indore", "25k-1L", "Karan", { newOutlet: true, runningAds: true }, 5, "won", 25, null),
      br("Daily Brew (sample)", "sample_brew", "cafe", "Jabalpur", "<25k", "Mitali", { igActive: true }, 90, "lost", 40, null)
    ];
    brands[8].history.push(D.stageHistoryEntry("won", "Signed 3 Reels with 2 creators.", ago(18)));

    var spice = brands[8];
    var campaigns = [{
      id: D.uid("cp"), sample: true, brandId: spice.id, title: "New outlet launch Reels",
      creatorIds: [creators[0].id, creators[4].id], budget: 35000, start: ago(30), end: ago(12),
      results: { reach: 118000, views: 164000, likes: 7400, comments: 380, saves: 1250, shares: 610, clicks: 940, sales: 0 },
      quote: "", learnings: "Short Reels with a clear first line and a location tag brought the most visits."
    }];
    return { creators: creators, brands: brands, campaigns: campaigns };
  };
})();
