import express from "express";
import mongoose from "mongoose";
import User from "./models/User.js";
import jwt from "jsonwebtoken";

const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET || "fallback_secret_do_not_use_in_prod", {
    expiresIn: "30d",
  });
};

const app = express();

// Simple body parsing
app.use(express.json());

// Test registration endpoint
app.post("/api/test-register", async (req, res) => {
  try {
    const { fullName, email, password, phone, role, address, identification } = req.body;
    const userExists = await User.findOne({ email });
    if (userExists) {
      return res.status(400).json({ message: "User already exists" });
    }

    const userData = {
      fullName,
      email,
      password,
      phone,
      role: role || "admin", // Use admin role to bypass identification requirement
      address
    };

    // Add identification if provided
    if (identification) {
      userData.identification = identification;
    }

    // Manually hash password before saving
    const bcrypt = (await import('bcryptjs')).default;
    userData.password = await bcrypt.hash(userData.password, 12);

    const user = await User.collection.insertOne(userData);
    const createdUser = await User.findById(user.insertedId);

    res.status(201).json({
      _id: user._id,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      token: generateToken(user._id),
    });
  } catch (error) {
    console.error("Test register error:", error);
    res.status(500).json({ message: "Server error", error: error.message });
  }
});

// Health check
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", message: "Test server running" });
});

const PORT = 5001;

mongoose.connect("mongodb://127.0.0.1:27017/tsehay_insurance", {
  maxPoolSize: 10,
  serverSelectionTimeoutMS: 5000,
}).then(() => {
  console.log("✅ MongoDB Connected Successfully");
  app.listen(PORT, () => {
    console.log(`🚀 Test server running on port ${PORT}`);
  });
}).catch(err => {
  console.error("MongoDB connection error:", err);
});