import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import mongoose from "mongoose";
import { randomBytes } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createSessionToken, hashPassword, readSessionCookie, safeEqualStrings, verifyPassword, verifySessionToken } from "./auth.js";
import { AuctionSettings, Player, Team } from "./models.js";

dotenv.config({ path: resolve(dirname(fileURLToPath(import.meta.url)), "..", ".env") });

const app = express();
const port = Number(process.env.PORT || 4000);
const mongoUri = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/bidroom";
const sessionSigningKey = randomBytes(32).toString("hex");
const sessionCookieName = "cspl_session";
const teamNames = ["Team Alpha", "Team Bravo", "Team Charlie", "Team Delta", "Team Echo", "Team Foxtrot", "Team Gamma", "Team Horizon", "Team Ignite", "Team Jade", "Team Kings", "Team Legend"];

app.use(cors());
app.use(express.json({ limit: "3mb" }));

function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

function validId(id) {
  return mongoose.isValidObjectId(id);
}

function publicTeam(team) {
  const result = team?.toObject ? team.toObject() : { ...team };
  const hasPassword = Boolean(result.passwordHash || result.hasPassword);
  delete result.passwordHash;
  delete result.sessionVersion;
  return { ...result, hasPassword };
}

function setSessionCookie(res, token) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.setHeader("Set-Cookie", `${sessionCookieName}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=28800${secure}`);
}

function clearSessionCookie(res) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.setHeader("Set-Cookie", `${sessionCookieName}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`);
}

const requireSession = asyncRoute(async (req, res, next) => {
  const token = readSessionCookie(req, sessionCookieName);
  req.auth = token ? verifySessionToken(token, sessionSigningKey) : null;
  if (!req.auth) return res.status(401).json({ error: "Please sign in to continue." });
  if (req.auth.role === "team") {
    const team = await Team.findById(req.auth.teamId).select("sessionVersion").lean();
    if (!team || (team.sessionVersion || 0) !== req.auth.sessionVersion) {
      return res.status(401).json({ error: "This team account has changed. Please sign in again." });
    }
  }
  next();
});

function requireAdmin(req, res, next) {
  if (req.auth?.role !== "admin") return res.status(403).json({ error: "Administrator access is required for this action." });
  next();
}

function validLogoDataUrl(value) {
  if (value === "" || value == null) return true;
  if (typeof value !== "string") return false;
  const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  return Boolean(match && Buffer.from(match[2], "base64").length <= 2 * 1024 * 1024);
}

async function auctionIsFinished() {
  const settings = await AuctionSettings.findOne({ key: "current" }).select("finished").lean();
  return Boolean(settings?.finished);
}

async function getAuction() {
  const [teams, players, settings] = await Promise.all([
    Team.find().select("+passwordHash").sort({ createdAt: 1 }).lean(),
    Player.find({ removed: { $ne: true } }).sort({ createdAt: 1 }).lean(),
    AuctionSettings.findOne({ key: "current" }).lean(),
  ]);
  return {
    teams: teams.map(publicTeam),
    players,
    startingPoints: settings?.startingPoints ?? 1000,
    finished: Boolean(settings?.finished),
  };
}

async function seedDefaultAuction() {
  if (await Team.countDocuments()) return;
  const startingPoints = 1000;
  await Team.insertMany(teamNames.slice(0, 4).map((name) => ({ name, points: startingPoints, startingPoints })));
  await AuctionSettings.findOneAndUpdate(
    { key: "current" },
    { startingPoints, finished: false },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
}

app.get("/api/health", (_req, res) => res.json({ status: "ok" }));

app.post("/api/auth/admin", asyncRoute(async (req, res) => {
  const body = req.body || {};
  const username = typeof body.username === "string" ? body.username : "";
  const password = typeof body.password === "string" ? body.password : "";
  const adminUsername = process.env.ADMIN_USERNAME || "";
  const adminPassword = process.env.ADMIN_PASSWORD || "";
  if (!adminUsername || !adminPassword) {
    return res.status(503).json({ error: "The API cannot read ADMIN_USERNAME and ADMIN_PASSWORD from server/.env. Check those entries and restart the API." });
  }
  if (!safeEqualStrings(username, adminUsername) || !safeEqualStrings(password, adminPassword)) {
    return res.status(401).json({ error: "Invalid administrator username or password." });
  }

  const token = createSessionToken({ role: "admin" }, sessionSigningKey);
  setSessionCookie(res, token);
  res.json({ user: { role: "admin", name: "Auction Admin" } });
}));

app.post("/api/auth/team", asyncRoute(async (req, res) => {
  const body = req.body || {};
  const teamName = typeof body.teamName === "string" ? body.teamName.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const team = teamName ? await Team.findOne({ name: teamName }).select("+passwordHash") : null;
  if (!team?.passwordHash || !(await verifyPassword(password, team.passwordHash))) {
    return res.status(401).json({ error: "Invalid team name or password, or the team login has not been configured." });
  }

  const token = createSessionToken({ role: "team", teamId: String(team._id), sessionVersion: team.sessionVersion || 0 }, sessionSigningKey);
  setSessionCookie(res, token);
  res.json({ user: { role: "team", teamId: String(team._id), name: team.name } });
}));

app.post("/api/auth/logout", (_req, res) => {
  clearSessionCookie(res);
  res.json({ success: true });
});

app.get("/api/auth/me", requireSession, asyncRoute(async (req, res) => {
  if (req.auth.role === "admin") return res.json({ user: { role: "admin", name: "Auction Admin" } });
  const team = await Team.findById(req.auth.teamId).lean();
  if (!team) return res.status(401).json({ error: "This team account no longer exists. Please sign in again." });
  res.json({ user: { role: "team", teamId: String(team._id), name: team.name } });
}));

app.use("/api", requireSession);

app.get("/api/auction", asyncRoute(async (req, res) => {
  const auction = await getAuction();
  if (req.auth.role === "team") {
    const team = auction.teams.find((item) => String(item._id) === req.auth.teamId);
    if (!team) return res.status(401).json({ error: "This team account no longer exists. Please sign in again." });
    const teamDetails = { ...team };
    delete teamDetails.hasPassword;
    const players = auction.players.map((player) => {
      if (String(player.teamId || "") === req.auth.teamId) return player;
      const publicPlayer = { ...player };
      delete publicPlayer.teamId;
      delete publicPlayer.soldPrice;
      if (player.sold) delete publicPlayer.basePrice;
      return publicPlayer;
    });
    return res.json({ ...auction, teams: [teamDetails], players });
  }
  res.json(auction);
}));

app.use("/api", requireAdmin);

app.post("/api/auction/finish", asyncRoute(async (_req, res) => {
  if (await auctionIsFinished()) return res.status(409).json({ error: "The auction is already finished." });
  const settings = await AuctionSettings.findOneAndUpdate(
    { key: "current" },
    { $set: { finished: true }, $setOnInsert: { startingPoints: 1000 } },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  );
  await Player.updateMany(
    { sold: false, unsold: { $ne: true }, removed: { $ne: true } },
    { $set: { unsold: true } },
  );
  res.json({ finished: Boolean(settings.finished) });
}));

app.post("/api/teams", asyncRoute(async (req, res) => {
  const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
  if (!name || name.length > 50) return res.status(400).json({ error: "Enter a team name up to 50 characters long." });
  const password = typeof req.body.password === "string" ? req.body.password : "";
  if (password.length < 8 || password.length > 128) return res.status(400).json({ error: "Set a team password between 8 and 128 characters." });
  const logoDataUrl = req.body.logoDataUrl ?? "";
  if (!validLogoDataUrl(logoDataUrl)) {
    return res.status(400).json({ error: "Upload a PNG, JPEG or WebP logo up to 2 MB." });
  }
  if (await Team.countDocuments() >= 12) return res.status(400).json({ error: "An auction can have no more than 12 teams." });
  if (await Team.exists({ name })) return res.status(409).json({ error: "A team with that name already exists." });

  const settings = await AuctionSettings.findOne({ key: "current" }).lean();
  const startingPoints = settings?.startingPoints ?? 1000;
  const passwordHash = await hashPassword(password);
  const team = await Team.create({ name, passwordHash, points: startingPoints, startingPoints, logoDataUrl });
  res.status(201).json({ team: publicTeam(team) });
}));

app.patch("/api/teams/:teamId", asyncRoute(async (req, res) => {
  if (!validId(req.params.teamId)) return res.status(400).json({ error: "Choose a valid team." });
  const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
  const logoDataUrl = req.body.logoDataUrl ?? "";
  if (!name || name.length > 50) return res.status(400).json({ error: "Enter a team name up to 50 characters long." });
  const passwordProvided = req.body.password !== undefined && req.body.password !== "";
  const password = req.body.password;
  if (passwordProvided && (typeof password !== "string" || password.length < 8 || password.length > 128)) {
    return res.status(400).json({ error: "Set a team password between 8 and 128 characters." });
  }
  if (!validLogoDataUrl(logoDataUrl)) {
    return res.status(400).json({ error: "Upload a PNG, JPEG or WebP logo up to 2 MB." });
  }
  if (await Team.exists({ _id: { $ne: req.params.teamId }, name })) {
    return res.status(409).json({ error: "A team with that name already exists." });
  }

  const update = { name, logoDataUrl };
  if (passwordProvided) update.passwordHash = await hashPassword(password);
  const mongoUpdate = { $set: update };
  if (passwordProvided) mongoUpdate.$inc = { sessionVersion: 1 };
  const team = await Team.findByIdAndUpdate(
    req.params.teamId,
    mongoUpdate,
    { new: true, runValidators: true },
  );
  if (!team) return res.status(404).json({ error: "The selected team no longer exists." });
  res.json({ team: publicTeam(team) });
}));

app.patch("/api/teams/:teamId/leadership", asyncRoute(async (req, res) => {
  if (!validId(req.params.teamId)) return res.status(400).json({ error: "Choose a valid team." });
  const captainPlayerId = req.body.captainPlayerId || null;
  const viceCaptainPlayerId = req.body.viceCaptainPlayerId || null;
  if (captainPlayerId && !validId(captainPlayerId)) return res.status(400).json({ error: "Choose a valid captain." });
  if (viceCaptainPlayerId && !validId(viceCaptainPlayerId)) return res.status(400).json({ error: "Choose a valid vice-captain." });
  if (viceCaptainPlayerId && !captainPlayerId) {
    return res.status(400).json({ error: "Choose a captain before assigning a vice-captain." });
  }
  if (captainPlayerId && captainPlayerId === viceCaptainPlayerId) {
    return res.status(400).json({ error: "Captain and vice-captain must be different players." });
  }

  const team = await Team.findById(req.params.teamId);
  if (!team) return res.status(404).json({ error: "The selected team no longer exists." });
  const teamSquadSize = await Player.countDocuments({
    teamId: team._id,
    removed: { $ne: true },
    $or: [{ sold: true }, { assignedAfterAuction: true }],
  });
  if (teamSquadSize && !captainPlayerId) {
    return res.status(400).json({ error: "Select a captain for this team’s squad." });
  }
  const selectedPlayerIds = [captainPlayerId, viceCaptainPlayerId].filter(Boolean);
  if (selectedPlayerIds.length) {
    const squadMemberCount = await Player.countDocuments({
      _id: { $in: selectedPlayerIds },
      teamId: team._id,
      removed: { $ne: true },
      $or: [{ sold: true }, { assignedAfterAuction: true }],
    });
    if (squadMemberCount !== selectedPlayerIds.length) {
      return res.status(400).json({ error: "Captain and vice-captain must be players in this team’s squad." });
    }
  }

  team.captainPlayerId = captainPlayerId;
  team.viceCaptainPlayerId = viceCaptainPlayerId;
  await team.save();
  res.json({ team });
}));

app.delete("/api/teams/:teamId", asyncRoute(async (req, res) => {
  if (!validId(req.params.teamId)) return res.status(400).json({ error: "Choose a valid team." });
  if (await Team.countDocuments() <= 2) return res.status(400).json({ error: "An auction must keep at least two teams." });

  const team = await Team.findByIdAndDelete(req.params.teamId);
  if (!team) return res.status(404).json({ error: "The selected team no longer exists." });
  await Player.deleteMany({ teamId: team._id });
  res.json({ team });
}));

app.post("/api/auction/setup", asyncRoute(async (req, res) => {
  const teamCount = Number(req.body.teamCount);
  const startingPoints = Number(req.body.startingPoints);
  if (!Number.isInteger(teamCount) || teamCount < 2 || teamCount > 12) {
    return res.status(400).json({ error: "Team count must be between 2 and 12." });
  }
  if (!Number.isSafeInteger(startingPoints) || startingPoints < 1 || startingPoints > 10_000_000) {
    return res.status(400).json({ error: "Starting points must be a whole number between 1 and 10,000,000." });
  }

  await Promise.all([Team.deleteMany({}), Player.deleteMany({})]);
  await Team.insertMany(teamNames.slice(0, teamCount).map((name) => ({ name, points: startingPoints, startingPoints })));
  await AuctionSettings.findOneAndUpdate(
    { key: "current" },
    { startingPoints, finished: false },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  res.json(await getAuction());
}));

app.post("/api/players", asyncRoute(async (req, res) => {
  if (await auctionIsFinished()) return res.status(409).json({ error: "The auction is finished; no more players can be added." });
  const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
  const role = req.body.role;
  const basePrice = Number(req.body.basePrice ?? 0);
  const roles = ["Batter", "Bowler", "All-rounder", "Wicketkeeper", "Other"];
  if (!name || name.length > 70) return res.status(400).json({ error: "Enter a player name up to 70 characters long." });
  if (!roles.includes(role)) return res.status(400).json({ error: "Choose a valid player role." });
  if (!Number.isSafeInteger(basePrice) || basePrice < 0 || basePrice > 10_000_000) {
    return res.status(400).json({ error: "Base price must be a whole number from 0 to 10,000,000." });
  }
  const player = await Player.create({ name, role, basePrice });
  res.status(201).json({ player });
}));

app.post("/api/players/unsold", asyncRoute(async (req, res) => {
  if (await auctionIsFinished()) return res.status(409).json({ error: "The auction is finished; no more players can be marked unsold." });
  const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
  const role = req.body.role;
  const roles = ["Batter", "Bowler", "All-rounder", "Wicketkeeper", "Other"];
  if (!name || name.length > 70) return res.status(400).json({ error: "Enter a player name up to 70 characters long." });
  if (!roles.includes(role)) return res.status(400).json({ error: "Choose a valid player role." });
  const player = await Player.create({ name, role, basePrice: 0, unsold: true });
  res.status(201).json({ player });
}));

app.delete("/api/players/:playerId", asyncRoute(async (req, res) => {
  if (!validId(req.params.playerId)) return res.status(400).json({ error: "Choose a valid player." });

  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      const player = await Player.findOne({
        _id: req.params.playerId,
        removed: { $ne: true },
      }).session(session);
      if (!player) return;

      let team = null;
      let pointsRefunded = 0;
      if (player.sold && !player.teamId) {
        const error = new Error("Cannot remove this sold player because their team is missing.");
        error.statusCode = 409;
        throw error;
      }

      if (player.teamId && (player.sold || player.assignedAfterAuction)) {
        team = await Team.findById(player.teamId).session(session);
        if (player.sold && !team) {
          const error = new Error("Cannot refund points because this player's team no longer exists.");
          error.statusCode = 409;
          throw error;
        }

        if (team) {
          const increments = {};
          const fields = {};
          if (player.sold) {
            pointsRefunded = Number(player.soldPrice);
            if (!Number.isSafeInteger(pointsRefunded) || pointsRefunded <= 0) {
              const error = new Error("Cannot remove this sold player because their winning bid is invalid.");
              error.statusCode = 409;
              throw error;
            }
            increments.points = pointsRefunded;
          }
          if (team.playersBought > 0) increments.playersBought = -1;
          if (String(team.captainPlayerId || "") === String(player._id)) fields.captainPlayerId = null;
          if (String(team.viceCaptainPlayerId || "") === String(player._id)) fields.viceCaptainPlayerId = null;

          const update = {};
          if (Object.keys(increments).length) update.$inc = increments;
          if (Object.keys(fields).length) update.$set = fields;
          if (Object.keys(update).length) {
            team = await Team.findByIdAndUpdate(team._id, update, { new: true, session });
          }
        }
      }

      player.removed = true;
      await player.save({ session });
      result = { player, team, pointsRefunded };
    });
  } finally {
    await session.endSession();
  }

  if (!result) return res.status(404).json({ error: "That player was already removed or no longer exists." });
  res.json(result);
}));

app.post("/api/auction/sell-new", asyncRoute(async (req, res) => {
  if (await auctionIsFinished()) return res.status(409).json({ error: "The auction is finished; no more sales can be recorded." });
  const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
  const { teamId, role } = req.body;
  const amount = Number(req.body.amount);
  const roles = ["Batter", "Bowler", "All-rounder", "Wicketkeeper", "Other"];
  if (!name || name.length > 70) return res.status(400).json({ error: "Enter a player name up to 70 characters long." });
  if (!roles.includes(role)) return res.status(400).json({ error: "Choose a valid player role." });
  if (!validId(teamId)) return res.status(400).json({ error: "Choose a valid team." });
  if (!Number.isSafeInteger(amount) || amount < 1 || amount > 10_000_000) {
    return res.status(400).json({ error: "Winning bid must be a whole number between 1 and 10,000,000." });
  }

  const team = await Team.findOneAndUpdate(
    { _id: teamId, points: { $gte: amount } },
    { $inc: { points: -amount, playersBought: 1 } },
    { new: true },
  );
  if (!team) {
    const existingTeam = await Team.exists({ _id: teamId });
    return res.status(existingTeam ? 400 : 404).json({
      error: existingTeam ? "That team does not have enough points for this bid." : "The selected team no longer exists.",
    });
  }

  let player;
  try {
    player = await Player.create({
      name,
      role,
      basePrice: amount,
      sold: true,
      soldPrice: amount,
      teamId: team._id,
    });
  } catch (error) {
    await Team.updateOne({ _id: team._id }, { $inc: { points: amount, playersBought: -1 } });
    throw error;
  }

  res.status(201).json({ player, team });
}));

app.post("/api/auction/sell", asyncRoute(async (req, res) => {
  if (await auctionIsFinished()) return res.status(409).json({ error: "The auction is finished; no more sales can be recorded." });
  const { playerId, teamId } = req.body;
  const amount = Number(req.body.amount);
  if (!validId(playerId) || !validId(teamId)) return res.status(400).json({ error: "Choose a valid player and team." });
  if (!Number.isSafeInteger(amount) || amount < 1 || amount > 10_000_000) {
    return res.status(400).json({ error: "Sale amount must be a whole number between 1 and 10,000,000." });
  }

  const player = await Player.findOne({
    _id: playerId,
    sold: false,
    unsold: { $ne: true },
    removed: { $ne: true },
  });
  if (!player) return res.status(404).json({ error: "That player is no longer available for sale." });

  const team = await Team.findOneAndUpdate(
    { _id: teamId, points: { $gte: amount } },
    { $inc: { points: -amount, playersBought: 1 } },
    { new: true },
  );
  if (!team) {
    const existingTeam = await Team.exists({ _id: teamId });
    return res.status(existingTeam ? 400 : 404).json({
      error: existingTeam ? "That team does not have enough points for this bid." : "The selected team no longer exists.",
    });
  }

  const soldPlayer = await Player.findOneAndUpdate(
    { _id: playerId, sold: false, unsold: { $ne: true }, removed: { $ne: true } },
    { $set: { sold: true, soldPrice: amount, teamId: team._id } },
    { new: true },
  );
  if (!soldPlayer) {
    await Team.updateOne({ _id: team._id }, { $inc: { points: amount, playersBought: -1 } });
    return res.status(409).json({ error: "That player was just sold. Refresh the auction and try again." });
  }

  res.json({ player: soldPlayer, team });
}));

app.post("/api/auction/assign-unsold", asyncRoute(async (req, res) => {
  if (!(await auctionIsFinished())) {
    return res.status(409).json({ error: "Finish the auction before assigning unsold players." });
  }
  const { playerId, teamId } = req.body;
  if (!validId(playerId) || !validId(teamId)) return res.status(400).json({ error: "Choose a valid player and team." });

  const team = await Team.findByIdAndUpdate(
    teamId,
    { $inc: { playersBought: 1 } },
    { new: true },
  );
  if (!team) return res.status(404).json({ error: "The selected team no longer exists." });

  const player = await Player.findOneAndUpdate(
    { _id: playerId, unsold: true, assignedAfterAuction: { $ne: true }, sold: false, teamId: null, removed: { $ne: true } },
    { $set: { assignedAfterAuction: true, teamId: team._id } },
    { new: true },
  );
  if (!player) {
    await Team.updateOne({ _id: team._id }, { $inc: { playersBought: -1 } });
    return res.status(404).json({ error: "That unsold player was already assigned or no longer exists." });
  }

  res.json({ player, team, pointsDeducted: 0 });
}));

if (process.env.NODE_ENV === "production") {
  const clientBuildDirectory = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "client", "dist");
  app.use(express.static(clientBuildDirectory));
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api/")) return next();
    res.sendFile(resolve(clientBuildDirectory, "index.html"), (error) => {
      if (error) next(error);
    });
  });
}

app.use((error, _req, res, _next) => {
  console.error(error);
  if (Number.isInteger(error?.statusCode)) {
    return res.status(error.statusCode).json({ error: error.message });
  }
  if (error?.name === "ValidationError" || error?.name === "CastError") {
    return res.status(400).json({ error: "The submitted auction data is invalid." });
  }
  res.status(500).json({ error: "The server could not complete that request." });
});

mongoose
  .connect(mongoUri)
  .then(async () => {
    await seedDefaultAuction();
    app.listen(port, () => console.log(`Auction API listening on http://localhost:${port}`));
  })
  .catch((error) => {
    console.error(`Could not connect to MongoDB at ${mongoUri}. Start MongoDB or set MONGODB_URI.`, error.message);
    process.exitCode = 1;
  });
