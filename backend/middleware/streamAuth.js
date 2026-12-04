const jwt = require("jsonwebtoken");
const User = require("../models/User");

// Public media playback: login is optional. If a token is supplied, validate it.
module.exports = async function streamAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : req.query.token;
  if (!token) return next();
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select("-password");
    if (user) req.user = user;
    return next();
  } catch (_) {
    // Expired/stale login tokens must not prevent public playback.
    return next();
  }
};
