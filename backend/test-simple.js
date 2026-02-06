// Simple test to check if authentication works
import express from "express";
import mongoose from "mongoose";
import dotenv from "dotenv";
import cors from "cors";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

// Simple in-memory user store for testing
const users = [];

const generateToken = (id) => {
  return jwt.sign({ id }, "test_secret", { expiresIn: "30d" });
};

// Connect to MongoDB (optional for this test)
mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/tsehay_insurance")
  .then(() => console.log("✅ MongoDB Connected"))
  .catch(err => console.log("⚠️ MongoDB not available, using in-memory store"));

// Simple Registration
app.post("/api/auth/register", async (req, res) => {
  try {
    console.log("Registration request:", req.body);

    const { fullName, email, password, phone, role } = req.body;

    // Check if user exists
    const userExists = users.find(u => u.email === email);
    if (userExists) {
      return res.status(400).json({ message: "User already exists" });
    }

    // Hash password
    const salt = await bcrypt.genSalt(12);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Create user
    const user = {
      _id: Date.now().toString(),
      fullName,
      email,
      password: hashedPassword,
      phone,
      role: role || "customer"
    };

    users.push(user);

    console.log("User created:", user._id);

    res.status(201).json({
      _id: user._id,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      token: generateToken(user._id),
    });
  } catch (error) {
    console.error("Register error:", error);
    res.status(500).json({ message: "Server error", error: error.message });
  }
});

// Simple Login
app.post("/api/auth/login", async (req, res) => {
  try {
    console.log("Login request:", req.body);

    const { email, password } = req.body;

    const user = users.find(u => u.email === email);

    if (user && await bcrypt.compare(password, user.password)) {
      console.log("Login successful for:", user._id);
      res.json({
        _id: user._id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        token: generateToken(user._id),
      });
    } else {
      console.log("Login failed for:", email);
      res.status(401).json({ message: "Invalid email or password" });
    }
  } catch (error) {
    console.error("Login error:", error);
    res.status(500).json({ message: "Server error" });
  }
});

// Health check
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", message: "Simple test server running", users: users.length });
});

const PORT = 5002;
app.listen(PORT, () => {
  console.log(`🚀 Simple Test Server running on port ${PORT}`);
});