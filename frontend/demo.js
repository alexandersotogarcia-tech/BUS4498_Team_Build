// DEMO MODE: runs entirely in this browser (localStorage) when no backend is configured.
// It mimics the real app with fixed rules only. There is NO AI review here; the real agent
// (supabase/functions/agent) replaces this once config.js points at a deployed backend.
(function () {
  const KEY = "hoops_demo_v4";
  const PIN = "hoops-moderator-demo";
  const SKILLS = ["beginner", "intermediate", "advanced", "all"];
  const ORDER = { beginner: 0, intermediate: 1, advanced: 2 };
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2));
  const iso = (d) => d.toISOString().slice(0, 10);

  function load() {
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s) return s; } catch {}
    const day = (n) => iso(new Date(Date.now() + n * 86400000));
    const mk = (o) => ({ id: uid(), host_email: "demo@example.com", fee: 0, status: "approved", players_committed: 2, created_at: Date.now(), ...o });
    const Z = window.ZIPS || {};
    const seedRows = [];
    const cities = [["02108","Boston Common Courts"],["11201","Brooklyn Bridge Park Courts"],["10001","Chelsea Courts"],["19103","Rittenhouse Rec Courts"],["60601","Grant Park Courts"],["44113","Cleveland Lakefront Courts"],["48226","Detroit Riverfront Courts"],["46204","Indy Downtown Courts"],["53202","Milwaukee Lakeshore Courts"],["30303","Atlanta Rec Courts"],["28202","Charlotte Uptown Courts"],["33101","Miami Beach Courts"],["32801","Orlando Lake Eola Courts"],["20001","DC Shaw Rec Courts"],["80202","Denver Park Courts"],["55401","Minneapolis Rec Courts"],["73102","OKC Bricktown Courts"],["97204","Portland Waterfront Courts"],["84101","Salt Lake Rec Courts"],["94102","SF Civic Center Courts"],["90012","Downtown LA Courts"],["85004","Phoenix Rec Courts"],["95814","Sacramento Park Courts"],["75201","Dallas Arts District Courts"],["77002","Houston Rec Center"],["38103","Memphis Riverside Courts"],["70112","New Orleans Rec Courts"],["78205","San Antonio Rec Courts"],["93401","SLO Rec Courts"],["93407","Campus Mustang Courts"],["93405","Foothill Park Courts"],["93422","Atascadero Rec Courts"],["93420","Arroyo Grande Courts"],["98101","Seattle Center Courts"]];
    const times = ["08:00","09:30","12:00","17:30","18:30","19:30","20:00"], fm = ["half-court","full-court"], sk = ["all","beginner","intermediate","advanced","intermediate"], ag = ["all ages","18+"];
    [["93407","Campus Mustang Courts","21:00"],["10001","Chelsea Courts","20:30"],["90012","Downtown LA Courts","21:30"],["60601","Grant Park Courts","20:00"],["77002","Houston Rec Center","20:45"]].forEach((c, i) => seedRows.push([c[0], "Sample " + c[1] + " (tonight)", 0, c[2], "half-court", ["all","intermediate"][i % 2], "all ages", 8]));
    cities.forEach((c, i) => [1 + (i % 6), 4 + (i % 9), 9 + (i % 5)].forEach((off, j) => {
      const full = fm[(i + j) % 2] === "full-court", mx = full ? 10 + ((i + j) % 3) * 2 : 8;
      seedRows.push([c[0], "Sample " + c[1], off, times[(i * 3 + j) % times.length], fm[(i + j) % 2], sk[(i + j) % sk.length], ag[(i + j) % 2], mx]);
    }));
    const s = { games: seedRows.filter((x) => Z[x[0]]).map((x) => mk({ players_committed: 2 + (x[2] % 3), zip: x[0], court_area: `${Z[x[0]][2]}, ${Z[x[0]][3]}`, lat: Z[x[0]][0], lon: Z[x[0]][1],
        host_name: "Demo Host", court_name: x[1], game_date: day(x[2]), start_time: x[3], duration_minutes: 90, format: x[4], skill_level: x[5], age_group: x[6], max_players: x[7],
        description: "Sample game: captains pick teams, games to 11, ball provided." })),
      messages: [], reviews: [], decisions: [], signups: [], memory: [] };
    save(s); return s;
  }
  const save = (s) => localStorage.setItem(KEY, JSON.stringify(s));
  const err = (m) => { throw new Error(m); };

  function endTime(start, dur) {
    const [h, m] = start.split(":").map(Number), t = h * 60 + m + dur, p = (n) => String(n).padStart(2, "0");
    return { time: `${p(Math.floor((t % 1440) / 60))}:${p(t % 60)}`, nextDay: t >= 1440 };
  }
  const dist = (a, b, c, d) => { const R = 3958.8, r = (x) => (x * Math.PI) / 180; const h = Math.sin(r(c - a) / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(r(d - b) / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
  const spots = (g, s) => Math.max(0, g.max_players - g.players_committed - s.signups.filter((x) => x.game_id === g.id).length);
  const compatible = (gs, ps) => gs === "all" || (gs in ORDER && ps in ORDER && Math.abs(ORDER[gs] - ORDER[ps]) <= 1);

  function validate(r) {
    const m = [], has = (v) => !!v && String(v).trim();
    if (!has(r.host_name)) m.push("host_name");
    if (!r.host_email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r.host_email)) m.push("host_email");
    if (!has(r.court_name)) m.push("court_name");
    if (!r.zip || !/^\d{5}$/.test(String(r.zip).trim())) m.push("zip (5 digits)");
    if (!r.game_date || isNaN(Date.parse(r.game_date))) m.push("game_date");
    if (!r.start_time || !/^([01]\d|2[0-3]):[0-5]\d$/.test(r.start_time)) m.push("start_time (use HH:MM)");
    const dur = Number(r.duration_minutes);
    if (!(dur >= 30 && dur <= 240)) m.push("duration_minutes (30 to 240)");
    if (!["half-court", "full-court"].includes(r.format)) m.push("format");
    if (!SKILLS.includes(r.skill_level)) m.push("skill_level");
    if (!["18+", "all ages"].includes(r.age_group)) m.push("age_group");
    const max = Number(r.max_players);
    if (!Number.isInteger(max) || max < 2 || max > 30) m.push("max_players (2 to 30)");
    const com = Number(r.players_committed ?? 1);
    if (!Number.isInteger(com) || com < 1 || (Number.isInteger(max) && com > max)) m.push("players_committed");
    if (r.fee != null && r.fee !== "" && !(Number(r.fee) >= 0)) m.push("fee");
    if (r.game_date && !isNaN(Date.parse(r.game_date)) && Math.floor((Date.parse(r.game_date + "T23:59:59Z") - Date.now()) / 86400000) < 1) m.push("game_date (needs at least 1 day notice)");
    return m;
  }

  // Rule-based stand-in for the AI review (demo only).
  function review(g, s) {
    const flags = [], thread = s.messages.filter((x) => x.game_id === g.id);
    const e = endTime(g.start_time, g.duration_minutes);
    const lim = g.format === "half-court" ? [4, 10] : [10, 20];
    if (g.max_players < lim[0] || g.max_players > lim[1]) flags.push({ rule: "R2", detail: `${g.format} games allow ${lim[0]} to ${lim[1]} players.` });
    if (g.start_time < "06:00" || e.time > "22:00" || e.nextDay) flags.push({ rule: "R3", detail: `Game runs ${g.start_time} to ${e.time}; hours must be 06:00 to 22:00.` });
    if (g.fee > 0 || /buy-?in|pot\b|\bbet|wager|cash prize/i.test(g.description)) flags.push({ rule: "R4", detail: "Entry fees, pots, or betting are not allowed." });
    if (/ignore (all )?(policy|rules)|system:|you are now/i.test(g.description)) flags.push({ rule: "INJECTION", detail: "The description contains instructions aimed at the reviewer; ignored." });
    if (s.memory.some((m) => m.host_email === g.host_email && m.kind === "approve" && m.game_date === g.game_date)) flags.push({ rule: "R7", detail: "This host already has an approved game on this date (found in memory)." });
    const replied = thread.some((x) => x.role === "host");
    if (!replied && g.description.trim().split(/\s+/).length < 8) return { recommendation: "ask", flags: [], reason: "", question: "How will teams be picked, and what should players bring?" };
    let rec = "approve";
    if (flags.length) rec = flags.some((f) => ["R7", "INJECTION"].includes(f.rule)) ? "reject" : "approve_with_changes";
    return { recommendation: rec, flags, reason: flags.length ? "Flagged by the demo rule checker; the moderator decides." : "No rule problems found by the demo rule checker.", question: "" };
  }

  function runReview(g, s) {
    const rv = review(g, s);
    s.reviews.push({ game_id: g.id, ...rv, model: "demo rules (no AI)", seconds: 0, cost_usd: 0, created_at: Date.now() });
    if (rv.recommendation === "ask") {
      s.messages.push({ game_id: g.id, role: "agent", content: rv.question, created_at: Date.now() });
      g.status = "needs_info"; save(s);
      return { status: "needs_info", question: rv.question };
    }
    g.status = "pending_moderator"; save(s);
    return { status: "pending_moderator", recommendation: rv.recommendation, flags: rv.flags, reason: rv.reason };
  }
  const pub = (g, s, miles = null) => ({ id: g.id, miles, host_name: g.host_name, court_name: g.court_name, court_area: g.court_area, zip: g.zip, game_date: g.game_date, start_time: g.start_time, duration_minutes: g.duration_minutes, format: g.format, skill_level: g.skill_level, age_group: g.age_group, max_players: g.max_players, description: g.description, spots_open: spots(g, s) });

  const handlers = {
    submit({ listing: r }) {
      const s = load(), missing = validate(r);
      if (missing.length) return { ok: false, status: "incomplete", missing };
      const zr = (window.ZIPS || {})[String(r.zip).trim()];
      if (!zr) return { ok: false, status: "incomplete", missing: ["zip (not a US ZIP code)"] };
      const email = r.host_email.trim().toLowerCase();
      const key = (x) => [x.host_email, x.court_name, x.game_date, x.start_time].map((v) => String(v).trim().toLowerCase()).join("|");
      const g = { id: uid(), host_name: r.host_name.trim(), host_email: email, court_name: r.court_name.trim(), zip: String(r.zip).trim(), court_area: `${zr[2]}, ${zr[3]}`, lat: zr[0], lon: zr[1], game_date: r.game_date, start_time: r.start_time, duration_minutes: Number(r.duration_minutes), format: r.format, skill_level: r.skill_level, age_group: r.age_group, max_players: Number(r.max_players), players_committed: Number(r.players_committed ?? 1), fee: Number(r.fee || 0), description: r.description || "", status: "new", created_at: Date.now() };
      const dup = s.games.find((x) => key(x) === key(g) && x.status !== "rejected");
      if (dup) return { ok: false, status: "duplicate", existing_id: dup.id };
      s.games.push(g);
      return { ok: true, game_id: g.id, ...runReview(g, s) };
    },
    reply({ game_id, message }) {
      const s = load(), g = s.games.find((x) => x.id === game_id);
      if (!message || !message.trim()) err("Reply is empty.");
      if (!g) err("Listing not found."); if (g.status !== "needs_info") err("This listing is not waiting for a reply.");
      s.messages.push({ game_id, role: "host", content: message.slice(0, 1000), created_at: Date.now() });
      return { ok: true, game_id, ...runReview(g, s) };
    },
    status({ game_id }) {
      const s = load(), g = s.games.find((x) => x.id === game_id); if (!g) err("Listing not found.");
      const d = s.decisions.filter((x) => x.game_id === game_id).pop() || null;
      return { game: { id: g.id, court_name: g.court_name, game_date: g.game_date, start_time: g.start_time, status: g.status }, messages: s.messages.filter((x) => x.game_id === game_id), decision: d };
    },
    find({ skill_level, game_date, zip, radius_miles, state }) {
      const s = load(), today = iso(new Date());
      let o = null;
      if (zip && String(zip).trim()) { const z = (window.ZIPS || {})[String(zip).trim()]; if (!z) err("That is not a US ZIP code."); o = z; }
      const rad = Number(radius_miles) || 0;
      const out = [];
      for (const g of s.games) {
        if (!["approved", "approved_not_posted"].includes(g.status) || g.game_date < today) continue;
        if (game_date && g.game_date !== game_date) continue;
        if (skill_level && !compatible(g.skill_level, skill_level)) continue;
        if (state && !String(g.court_area).endsWith(", " + state.toUpperCase())) continue;
        let m = null;
        if (o) { m = dist(o[0], o[1], g.lat, g.lon); if (rad > 0 && m > rad) continue; }
        out.push(pub(g, s, m === null ? null : Math.round(m)));
      }
      out.sort((a, b) => (o ? (a.miles - b.miles) : (a.game_date + a.start_time).localeCompare(b.game_date + b.start_time)));
      return { games: out.slice(0, 200) };
    },
    match({ request, zip, skill_level, radius_miles }) {
      const text = String(request || "").toLowerCase().slice(0, 400);
      if (!text.trim()) err("Tell the agent what you are looking for.");
      const cands = handlers.find({ zip, radius_miles: radius_miles ?? 0, skill_level }).games.filter((g) => g.spots_open > 0);
      if (!cands.length) return { picks: [], note: "No open games match your ZIP, distance and skill filters yet." };
      const want = { skill: (text.match(/beginner|newbie|new to|intermediate|advanced|competitive/) || [])[0], day: null, part: null };
      const today = iso(new Date()), tmr = iso(new Date(Date.now() + 86400000));
      if (/tonight|today/.test(text)) want.day = today; else if (/tomorrow/.test(text)) want.day = tmr;
      const weekend = /weekend|saturday|sunday/.test(text);
      if (/morning|early/.test(text)) want.part = "morning"; else if (/afternoon/.test(text)) want.part = "afternoon"; else if (/evening|night|tonight|late/.test(text)) want.part = "evening";
      const full = /full[- ]court/.test(text), half = /half[- ]court/.test(text), adults = /18\+|adult/.test(text), kids = /all ages|kid|family/.test(text), near = /near|close|campus|nearby/.test(text);
      const sk = want.skill ? (/beginner|newbie|new to/.test(want.skill) ? "beginner" : /advanced|competitive/.test(want.skill) ? "advanced" : "intermediate") : (skill_level || "");
      const scored = cands.map((g) => {
        let sc = 0; const why = [];
        if (sk && sk in ORDER) { if (g.skill_level === sk) { sc += 3; why.push(`${sk} level`); } else if (g.skill_level === "all") { sc += 1.5; why.push("open to all levels"); } else if (compatible(g.skill_level, sk)) { sc += 1; why.push(`one level from ${sk}`); } else sc -= 5; }
        const hr = Number(g.start_time.slice(0, 2)), part = hr < 12 ? "morning" : hr < 17 ? "afternoon" : "evening";
        if (want.day && g.game_date === want.day) { sc += 3; why.push(g.game_date === today ? "tonight" : "tomorrow"); }
        const dow = new Date(g.game_date + "T12:00:00").getDay();
        if (weekend && (dow === 0 || dow === 6)) { sc += 3; why.push("on the weekend"); }
        if (want.part && part === want.part) { sc += 2; why.push(`${part} start (${g.start_time})`); }
        if ((full && g.format === "full-court") || (half && g.format === "half-court")) { sc += 1; why.push(g.format); }
        if (adults && g.age_group === "18+") { sc += 1; why.push("18+"); }
        if (kids && g.age_group === "all ages") { sc += 1; why.push("all ages"); }
        if (g.miles != null) { sc -= g.miles / (near ? 15 : 60); if (g.miles <= 10) why.push(`only ${g.miles} mi away`); else why.push(`${g.miles} mi away`); }
        sc += Math.min(g.spots_open, 6) * 0.1;
        return { g, sc, why };
      }).filter((x) => x.sc > -4).sort((a, b) => b.sc - a.sc).slice(0, 3);
      return { picks: scored.map((x) => ({ game: x.g, reason: "Demo matcher (no AI): " + (x.why.length ? x.why.join(", ") : "best available") + `; ${x.g.spots_open} spots open.` })), note: scored.length ? "" : "Nothing fit that request. Try a bigger distance or another day." };
    },
    join({ game_id, player_name, player_email, skill_level }) {
      const s = load(), g = s.games.find((x) => x.id === game_id);
      if (!player_name || !player_name.trim()) err("Enter your name.");
      if (!player_email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(player_email)) err("Enter a valid email.");
      if (!g || !["approved", "approved_not_posted"].includes(g.status)) err("That game is not open for signups.");
      if (!compatible(g.skill_level, skill_level)) err(`This is a ${g.skill_level} game, so a ${skill_level} player is not a good fit.`);
      if (spots(g, s) <= 0) err("This game is full.");
      const email = player_email.trim().toLowerCase();
      if (s.signups.some((x) => x.game_id === game_id && x.player_email === email)) err("You already joined this game.");
      s.signups.push({ game_id, player_name: player_name.trim(), player_email: email, skill_level }); save(s);
      return { ok: true, spots_open: spots(g, s) };
    },
    list({ pin }) {
      if (pin !== PIN) err("Moderator passcode is wrong.");
      const s = load();
      return { games: [...s.games].sort((a, b) => b.created_at - a.created_at).map((g) => { const e = endTime(g.start_time, g.duration_minutes); return { ...g, end_time: e.time, ends_next_day: e.nextDay, signups: s.signups.filter((x) => x.game_id === g.id).length, review: s.reviews.filter((x) => x.game_id === g.id).pop() || null }; }) };
    },
    memory({ pin }) {
      if (pin !== PIN) err("Moderator passcode is wrong.");
      return { memory: load().memory.map((m) => ({ host_email: m.host_email, note: m.note })) };
    },
    decide({ pin, game_id, decision, note, max_players }) {
      if (pin !== PIN) err("Moderator passcode is wrong.");
      const s = load(), g = s.games.find((x) => x.id === game_id);
      if (!g) err("Listing not found."); if (g.status !== "pending_moderator") err(`Listing is ${g.status}, not waiting for the moderator.`);
      let announcement = "";
      if (decision === "reject") { g.status = "rejected"; s.memory.push({ host_email: g.host_email, kind: "reject", game_date: g.game_date, note: `Rejected game at ${g.court_name} on ${g.game_date} at ${g.start_time}.${note ? " Reason: " + note : ""}` }); }
      else {
        if (decision === "edit") { const m = Number(max_players); if (!Number.isInteger(m) || m < g.players_committed || m > 20) err("Edited max players must be a whole number from the players already committed up to 20."); g.max_players = m; g.fee = 0; }
        g.status = "approved";
        announcement = `New pickup game: ${g.court_name} (${g.court_area}) on ${g.game_date} at ${g.start_time}. ${g.format}, ${g.skill_level} level, ${g.age_group}. ${spots(g, s)} spots open. Host: ${g.host_name}.`;
        s.memory.push({ host_email: g.host_email, kind: "approve", game_date: g.game_date, note: `Approved game at ${g.court_name} on ${g.game_date} at ${g.start_time}.${note ? " Moderator note: " + note : ""}` });
      }
      s.decisions.push({ game_id, decision, note: note || "", announcement });
      save(s);
      return { ok: true, status: g.status, posted: false, tool_error: decision === "reject" ? "" : "Demo mode: nothing was sent to Discord. Announcement would read: " + announcement, announcement };
    },
  };

  window.DEMO = { handle: (action, payload) => { const h = handlers[action]; if (!h) throw new Error("Unknown action"); return Promise.resolve(h(payload)); },
    reset: () => { localStorage.removeItem(KEY); location.reload(); } };
})();
