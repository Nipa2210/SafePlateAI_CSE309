
// Load environment variables
require("dotenv").config();

// Import required packages
const express = require("express");
const cors = require("cors");
const path = require("path");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const db = require("./db");

// Initialize Express application
const app = express();
const PORT = process.env.PORT || 3000;

// Temporary server-side sessions for this local prototype
const sessions = new Map();

// Middleware
app.use(cors());
app.use(express.json({ limit: "10kb" }));
app.use(express.static(path.join(__dirname, "public")));

// Convert database user into frontend-compatible format
function formatUser(user) {
    return {
        id: user.id,
        name: user.full_name,
        username: user.username,
        roleType: user.role,
        livingType: user.living_setup || "",
        allergy: user.allergy_alert || "None",
        groupId: user.group_id,
        group: user.group_name || "Personal Kitchen"
    };
}

// Create a session token
function createSession(userId) {
    const token = crypto.randomBytes(32).toString("hex");
    sessions.set(token, userId);
    return token;
}

// Authentication middleware
async function authenticate(req, res, next) {
    try {
        const token = req.headers.authorization?.replace("Bearer ", "");

        if (!token || !sessions.has(token)) {
            return res.status(401).json({
                success: false,
                message: "Please log in again."
            });
        }

        const userId = sessions.get(token);

        const [rows] = await db.execute(
            `SELECT u.id, u.full_name, u.username, u.role,
                    u.living_setup, u.allergy_alert, u.group_id,
                    g.group_name
             FROM users u
             LEFT JOIN kitchen_groups g ON u.group_id = g.id
             WHERE u.id = ?`,
            [userId]
        );

        if (rows.length === 0) {
            sessions.delete(token);
            return res.status(401).json({
                success: false,
                message: "User account not found."
            });
        }

        req.user = rows[0];
        req.token = token;
        next();

    } catch (error) {
        console.error("Authentication error:", error.message);
        res.status(500).json({
            success: false,
            message: "Authentication failed."
        });
    }
}

// Test database connection
app.get("/api/health", async (req, res) => {
    try {
        const [result] = await db.execute("SELECT 1 AS connected");

        res.json({
            success: true,
            message: "SafePlate AI server and database connected!",
            database: result[0].connected
        });

    } catch (error) {
        console.error("Database error:", error.message);
        res.status(500).json({
            success: false,
            message: "Database connection failed."
        });
    }
});

// USER REGISTRATION
app.post("/api/register", async (req, res) => {
    const {
        name,
        username,
        password,
        livingType,
        allergy,
        inviteCode
    } = req.body;

    if (!name || !username || !password || !livingType) {
        return res.status(400).json({
            success: false,
            message: "Please fill in all required fields."
        });
    }

    const cleanName = String(name).trim();
    const cleanUsername = String(username).trim().toLowerCase();
    const cleanPassword = String(password);
    const cleanLiving = String(livingType).trim();
    const cleanAllergy = String(allergy || "None").trim();
    const cleanInvite = String(inviteCode || "").trim().toUpperCase();

    if (cleanName.length < 2 || cleanUsername.length < 3 ||
        cleanUsername.length > 50 || cleanPassword.length < 4 ||
        cleanPassword.length > 72) {
        return res.status(400).json({
            success: false,
            message: "Please check your name, username, or password length."
        });
    }

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        // Check whether username already exists
        const [existing] = await connection.execute(
            "SELECT id FROM users WHERE username = ?",
            [cleanUsername]
        );

        if (existing.length > 0) {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                message: "That username is already taken."
            });
        }

        let groupId;

        if (cleanInvite) {
            // Join an existing kitchen group
            const [groups] = await connection.execute(
                "SELECT id FROM kitchen_groups WHERE invite_code = ?",
                [cleanInvite]
            );

            if (groups.length === 0) {
                await connection.rollback();
                return res.status(400).json({
                    success: false,
                    message: "Invalid invitation code."
                });
            }

            groupId = groups[0].id;

        } else {
            // Create a personal kitchen group
            const generatedCode =
                "SP-" + crypto.randomBytes(4).toString("hex").toUpperCase();

            const [groupResult] = await connection.execute(
                `INSERT INTO kitchen_groups (group_name, invite_code)
                 VALUES (?, ?)`,
                [`${cleanName}'s Personal Kitchen`, generatedCode]
            );

            groupId = groupResult.insertId;
        }

        // Hash password before storing it
        const passwordHash = await bcrypt.hash(cleanPassword, 10);

        const [userResult] = await connection.execute(
            `INSERT INTO users
             (full_name, username, password_hash, role,
              living_setup, allergy_alert, group_id)
             VALUES (?, ?, ?, 'member', ?, ?, ?)`,
            [
                cleanName,
                cleanUsername,
                passwordHash,
                cleanLiving,
                cleanAllergy,
                groupId
            ]
        );

        await connection.commit();
        console.log("Registered User ID:", userResult.insertId);
        console.log("Registered Username:", cleanUsername);

        // Retrieve newly created user
        const [newUsers] = await db.execute(
            `SELECT u.id, u.full_name, u.username, u.role,
                    u.living_setup, u.allergy_alert, u.group_id,
                    g.group_name
             FROM users u
             LEFT JOIN kitchen_groups g ON u.group_id = g.id
             WHERE u.id = ?`,
            [userResult.insertId]
        );

        const user = formatUser(newUsers[0]);
        const token = createSession(user.id);

        res.status(201).json({
            success: true,
            message: "Registration successful!",
            token,
            user
        });

    } catch (error) {
        await connection.rollback();
        console.error("Registration error:", error.message);

        res.status(500).json({
            success: false,
            message: "Registration failed."
        });

    } finally {
        connection.release();
    }
});

// USER LOGIN
app.post("/api/login", async (req, res) => {
    try {
        const username = String(req.body.username || "")
            .trim().toLowerCase();
        const password = String(req.body.password || "");

        if (!username || !password) {
            return res.status(400).json({
                success: false,
                message: "Enter your username and password."
            });
        }

        const [rows] = await db.execute(
            `SELECT u.id, u.full_name, u.username, u.password_hash,
                    u.role, u.living_setup, u.allergy_alert, u.group_id,
                    g.group_name
             FROM users u
             LEFT JOIN kitchen_groups g ON u.group_id = g.id
             WHERE u.username = ?`,
            [username]
        );

        if (rows.length === 0) {
            return res.status(401).json({
                success: false,
                message: "Invalid username or password."
            });
        }

        const userRecord = rows[0];

        const passwordMatch = await bcrypt.compare(
            password,
            userRecord.password_hash
        );

        if (!passwordMatch) {
            return res.status(401).json({
                success: false,
                message: "Invalid username or password."
            });
        }

        const user = formatUser(userRecord);
        const token = createSession(user.id);

        res.json({
            success: true,
            message: "Login successful!",
            token,
            user
        });

    } catch (error) {
        console.error("Login error:", error.message);
        res.status(500).json({
            success: false,
            message: "Login failed."
        });
    }
});

// RESTORE LOGGED-IN USER
app.get("/api/me", authenticate, (req, res) => {
    res.json({
        success: true,
        user: formatUser(req.user)
    });
});

// USER LOGOUT
app.post("/api/logout", (req, res) => {
    const token = req.headers.authorization?.replace("Bearer ", "");

    if (token) {
        sessions.delete(token);
    }

    res.json({
        success: true,
        message: "Logged out successfully."
    });
});


// ==========================================
// INVENTORY API - ADD AND DISPLAY ITEMS
// ==========================================

// Get inventory items from the logged-in user's kitchen group
app.get("/api/inventory", authenticate, async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT 
          i.id,
          i.user_id,
          i.group_id,
          i.item_name,
          i.quantity,
          i.days_left,
          i.status,
          i.claimed_by,
          owner.full_name AS owner_name,
          claimer.full_name AS claimed_by_name,
          g.group_name
       FROM inventory i
       JOIN users owner ON i.user_id = owner.id
       LEFT JOIN users claimer ON i.claimed_by = claimer.id
       LEFT JOIN kitchen_groups g ON i.group_id = g.id
       WHERE i.group_id = ?
       ORDER BY i.id DESC`,
      [req.user.group_id]
    );

    const items = rows.map(item => ({
      id: item.id,
      name: item.item_name,
      qty: item.quantity,
      owner: item.owner_name,
      group: item.group_name,
      daysLeft: item.days_left,
      status: item.status,
      claimedBy: item.claimed_by_name,
      ownerId: item.user_id,
      claimedById: item.claimed_by
    }));

    res.json({ success: true, items });

  } catch (error) {
    console.error("Get inventory error:", error.message);
    res.status(500).json({
      success: false,
      message: "Could not load inventory."
    });
  }
});


// Add a new inventory item
app.post("/api/inventory", authenticate, async (req, res) => {
  try {
    const { name, qty, daysLeft } = req.body;

    if (!name || !qty || daysLeft === undefined) {
      return res.status(400).json({
        success: false,
        message: "Please provide all inventory details."
      });
    }

    const [result] = await db.execute(
      `INSERT INTO inventory
       (user_id, group_id, item_name, quantity, days_left, is_shared, status)
       VALUES (?, ?, ?, ?, ?, 0, 'private')`,
      [
        req.user.id,
        req.user.group_id,
        name.trim(),
        String(qty).trim(),
        Number(daysLeft)
      ]
    );

    res.status(201).json({
      success: true,
      message: "Inventory item added successfully.",
      itemId: result.insertId
    });

  } catch (error) {
    console.error("Add inventory error:", error.message);
    res.status(500).json({
      success: false,
      message: "Could not add inventory item."
    });
  }
});

app.patch("/api/inventory/:id/share", authenticate, async (req, res) => {
  try {
    const { id } = req.params;

    const [result] = await db.execute(
      `UPDATE inventory
       SET status = 'available', is_shared = 1
       WHERE id = ? AND user_id = ? AND status = 'private'`,
      [id, req.user.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: "Item not found or cannot be shared."
      });
    }

    res.json({ success: true, message: "Item shared successfully." });

  } catch (error) {
    console.error("Share inventory error:", error.message);
    res.status(500).json({ success: false, message: "Could not share item." });
  }
});

app.patch("/api/inventory/:id/unshare", authenticate, async (req, res) => {
  try {
    const { id } = req.params;

    const [result] = await db.execute(
      `UPDATE inventory
       SET status = 'private', is_shared = 0, claimed_by = NULL
       WHERE id = ? AND user_id = ? AND status = 'available'`,
      [id, req.user.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: "Item not found or cannot be unshared."
      });
    }

    res.json({ success: true, message: "Item unshared successfully." });

  } catch (error) {
    console.error("Unshare inventory error:", error.message);
    res.status(500).json({ success: false, message: "Could not unshare item." });
  }
});

// Claim an available surplus item
app.patch("/api/inventory/:id/claim", authenticate, async (req, res) => {
  try {
    const [result] = await db.execute(
      `UPDATE inventory
       SET status = 'claimed', claimed_by = ?
       WHERE id = ? AND group_id = ? AND status = 'available'`,
      [req.user.id, req.params.id, req.user.group_id]
    );

    if (result.affectedRows === 0) {
      return res.status(400).json({
        success: false,
        message: "This item is no longer available to claim."
      });
    }

    res.json({ success: true, message: "Item claimed successfully." });
  } catch (error) {
    console.error("Claim inventory error:", error);
    res.status(500).json({ success: false, message: "Could not claim item." });
  }
});


// Release a claimed item
app.patch("/api/inventory/:id/release", authenticate, async (req, res) => {
  try {
    const [result] = await db.execute(
      `UPDATE inventory
       SET status = 'available', claimed_by = NULL
       WHERE id = ? AND group_id = ? AND status = 'claimed'
       AND (claimed_by = ? OR user_id = ?)`,
      [req.params.id, req.user.group_id, req.user.id, req.user.id]
    );

    if (result.affectedRows === 0) {
      return res.status(400).json({
        success: false,
        message: "You cannot release this item."
      });
    }

    res.json({ success: true, message: "Item released successfully." });
  } catch (error) {
    console.error("Release inventory error:", error);
    res.status(500).json({ success: false, message: "Could not release item." });
  }
});

// Start server
app.listen(PORT, () => {
    console.log(`SafePlate AI server running at http://localhost:${PORT}`);
});
