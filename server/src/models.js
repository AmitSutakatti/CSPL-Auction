import mongoose from "mongoose";

const teamSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    passwordHash: { type: String, select: false },
    sessionVersion: { type: Number, default: 0 },
    points: { type: Number, required: true, min: 0 },
    startingPoints: { type: Number, required: true, min: 1 },
    playersBought: { type: Number, default: 0, min: 0 },
    logoDataUrl: { type: String, default: "", maxlength: 2_800_000 },
    captainPlayerId: { type: mongoose.Schema.Types.ObjectId, ref: "Player", default: null },
    viceCaptainPlayerId: { type: mongoose.Schema.Types.ObjectId, ref: "Player", default: null },
  },
  { timestamps: true },
);

const playerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 70 },
    role: { type: String, required: true, enum: ["Batter", "Bowler", "All-rounder", "Wicketkeeper", "Other"] },
    basePrice: { type: Number, required: true, min: 0 },
    sold: { type: Boolean, default: false },
    unsold: { type: Boolean, default: false },
    assignedAfterAuction: { type: Boolean, default: false },
    removed: { type: Boolean, default: false },
    soldPrice: { type: Number, default: null },
    teamId: { type: mongoose.Schema.Types.ObjectId, ref: "Team", default: null },
  },
  { timestamps: true },
);

const auctionSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: "current" },
    startingPoints: { type: Number, required: true, min: 1 },
    finished: { type: Boolean, default: false },
  },
  { timestamps: true },
);

export const Team = mongoose.model("Team", teamSchema);
export const Player = mongoose.model("Player", playerSchema);
export const AuctionSettings = mongoose.model("AuctionSettings", auctionSettingsSchema);
