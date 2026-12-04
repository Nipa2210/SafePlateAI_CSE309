// Load environment variables
require("dotenv").config();

// Import required packages
const express = require("express");
const cors = require("cors");
const path = require("path");
const db = require("./db");

// Initialize Express application
const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Serve frontend files from public folder
app.use(express.static(path.join(__dirname, "public")));

// Test database connection
app.get("/api/health", async (req, res) => {
    try {
        const [result] = await db.query("SELECT 1 AS connected");

        res.json({
            success: true,
            message: "SafePlate AI server and database connected!",
            database: result[0].connected
        });
    } catch (error) {
        console.error("Database connection error:", error.message);

        res.status(500).json({
            success: false,
            message: "Database connection failed."
        });
    }
});

// Start server
app.listen(PORT, () => {
    console.log(`SafePlate AI server running at http://localhost:${PORT}`);
});